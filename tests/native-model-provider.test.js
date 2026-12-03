'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNativeModelProvider } = require('../core/native-model-provider');

test('يرسل الطلب إلى جسر Android ويعيد النص عند وصول النتيجة', async () => {
  const callbackTarget = {};
  let sent;
  const provider = createNativeModelProvider({
    nativeApi: { generate: (prompt, id) => { sent = { prompt, id }; } },
    callbackTarget,
    createRequestId: () => 'request-1'
  });

  const result = provider.generateText('حلل جلسة اللعب');
  assert.deepEqual(sent, { prompt: 'حلل جلسة اللعب', id: 'request-1' });
  callbackTarget._resolve(JSON.stringify({ id: 'request-1', text: 'اقتراح محسّن' }));
  assert.equal(await result, 'اقتراح محسّن');
  provider.dispose();
});

test('يرفض الطلبات الفارغة والطويلة قبل استدعاء الجسر', async () => {
  let calls = 0;
  const provider = createNativeModelProvider({
    nativeApi: { generate: () => { calls += 1; } },
    callbackTarget: {}
  });
  await assert.rejects(provider.generateText('  '), /فارغ/);
  await assert.rejects(provider.generateText('x'.repeat(12001)), /الحد المسموح/);
  assert.equal(calls, 0);
  provider.dispose();
});

test('يرفض أخطاء المحرك التي يعيدها Android', async () => {
  const callbackTarget = {};
  const provider = createNativeModelProvider({
    nativeApi: { generate: (_prompt, id) => {
      queueMicrotask(() => callbackTarget._reject(JSON.stringify({ id, error: 'تعذر تحميل النموذج' })));
    } },
    callbackTarget,
    createRequestId: () => 'request-error'
  });
  await assert.rejects(provider.generateText('اختبر النموذج'), /تعذر تحميل النموذج/);
  provider.dispose();
});

test('ينهي الطلبات المعلقة عند إغلاق الموفر', async () => {
  const provider = createNativeModelProvider({
    nativeApi: { generate: () => {} },
    callbackTarget: {},
    createRequestId: () => 'request-close'
  });
  const result = provider.generateText('طلب معلّق');
  provider.dispose();
  await assert.rejects(result, /إغلاق موفر/);
});

test('يتوافق مباشرة مع محول Game Mind ويترك الاقتراح بانتظار موافقة المستخدم', async () => {
  const { createAiAdapter } = require('../core/ai-adapter');
  const callbackTarget = {};
  const nativeProvider = createNativeModelProvider({
    nativeApi: { generate: (_prompt, id) => {
      queueMicrotask(() => callbackTarget._resolve(JSON.stringify({
        id,
        text: JSON.stringify({
          title: 'راجع توزيع الموارد',
          reason: 'البيانات تشير إلى فرصة لتحسين التخطيط',
          change: { focus: 'resource-planning' }
        })
      })));
    } },
    callbackTarget,
    createRequestId: () => 'adapter-request'
  });
  const engine = {
    proposeImprovement: (_gameId, proposal) => ({ ...proposal, status: 'pending' })
  };
  const adapter = createAiAdapter({ generateText: nativeProvider.generateText, engine });
  const proposal = await adapter.createProposal({
    gameId: 'game-1',
    gameName: 'لعبة اختبار',
    context: { sessions: 3 }
  });
  assert.equal(proposal.status, 'pending');
  assert.equal(proposal.title, 'راجع توزيع الموارد');
  nativeProvider.dispose();
});


test('يعيد أحدث إطار شاشة محلياً كعنوان JPEG دون حفظه', () => {
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      latestFrameBase64: () => 'ZmFrZS1mcmFtZQ=='
    },
    callbackTarget: {}
  });
  assert.equal(
    provider.getLatestFrameDataUrl(),
    'data:image/jpeg;base64,ZmFrZS1mcmFtZQ=='
  );
  provider.dispose();
});

test('يعيد null عندما لا يتوفر إطار شاشة بعد', () => {
  const provider = createNativeModelProvider({
    nativeApi: { generate: () => {}, latestFrameBase64: () => null },
    callbackTarget: {}
  });
  assert.equal(provider.getLatestFrameDataUrl(), null);
  provider.dispose();
});
