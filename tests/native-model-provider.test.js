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


test('OCR يعيد نصوص الشاشة ومواقع الأسطر عبر الجسر', async () => {
  const callbackTarget = {};
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      recognizeLatestFrame: id => queueMicrotask(() => callbackTarget._resolveOCR(JSON.stringify({
        id,
        text: 'PLAY',
        lines: [{ text: 'PLAY', box: { left: 10, top: 20, right: 80, bottom: 50 } }],
        script: 'latin'
      })))
    },
    callbackTarget,
    createRequestId: () => 'ocr-request'
  });
  const result = await provider.recognizeLatestFrame();
  assert.equal(result.text, 'PLAY');
  assert.equal(result.lines[0].box.left, 10);
  assert.equal(result.script, 'latin');
  provider.dispose();
});

test('OCR يرفض الأخطاء ويحرر الطلب عند الإغلاق', async () => {
  const callbackTarget = {};
  const provider = createNativeModelProvider({
    nativeApi: { generate: () => {}, recognizeLatestFrame: id =>
      queueMicrotask(() => callbackTarget._rejectOCR(JSON.stringify({ id, error: 'لا توجد صورة شاشة حديثة' })))
    },
    callbackTarget,
    createRequestId: () => 'ocr-error'
  });
  await assert.rejects(provider.recognizeLatestFrame(), /لا توجد صورة شاشة حديثة/);
  provider.dispose();

  const pendingProvider = createNativeModelProvider({
    nativeApi: { generate: () => {}, recognizeLatestFrame: () => {} },
    callbackTarget: {},
    createRequestId: () => 'ocr-pending'
  });
  const pending = pendingProvider.recognizeLatestFrame();
  pendingProvider.dispose();
  await assert.rejects(pending, /إغلاق موفر تحليل الشاشة/);
});


test('يرسل tap وswipe إلى Android بعد التحقق من الإحداثيات والمدة', () => {
  const calls = [];
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      tap: (x, y) => { calls.push(['tap', x, y]); return true; },
      swipe: (...args) => { calls.push(['swipe', ...args]); return true; }
    },
    callbackTarget: {}
  });
  assert.equal(provider.executeGameAction({ type: 'tap', x: 0.25, y: 0.75 }), true);
  assert.equal(provider.executeGameAction({
    type: 'swipe', startX: 0.1, startY: 0.2, endX: 0.8, endY: 0.9, durationMs: 400
  }), true);
  assert.equal(provider.executeGameAction({ type: 'tap', x: 1.1, y: 0.5 }), false);
  assert.equal(provider.executeGameAction({
    type: 'swipe', startX: 0, startY: 0, endX: 1, endY: 1, durationMs: 4000
  }), false);
  assert.deepEqual(calls, [
    ['tap', 0.25, 0.75],
    ['swipe', 0.1, 0.2, 0.8, 0.9, 400]
  ]);
  provider.dispose();
});

test('لا يرسل إيماءات إذا لم يقدم Android واجهة التحكم', () => {
  const provider = createNativeModelProvider({
    nativeApi: { generate: () => {} },
    callbackTarget: {}
  });
  assert.equal(provider.executeGameAction({ type: 'tap', x: 0.5, y: 0.5 }), false);
  provider.dispose();
});


test('lists native OCR backends and selects only registered backends', () => {
  const calls = [];
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      listOcrBackends: () => JSON.stringify(['mlkit-latin', 'paddle-arabic']),
      selectOcrBackend: name => { calls.push(name); return name === 'paddle-arabic'; }
    },
    callbackTarget: {}
  });
  assert.deepEqual(provider.listOcrBackends(), ['mlkit-latin', 'paddle-arabic']);
  assert.equal(provider.selectOcrBackend('paddle-arabic'), true);
  assert.equal(provider.selectOcrBackend('unknown'), false);
  assert.equal(provider.selectOcrBackend('x'.repeat(81)), false);
  assert.deepEqual(calls, ['paddle-arabic']);
  provider.dispose();
});

test('handles absent or malformed native OCR backend registry safely', () => {
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      listOcrBackends: () => 'not-json'
    },
    callbackTarget: {}
  });
  assert.deepEqual(provider.listOcrBackends(), []);
  assert.equal(provider.selectOcrBackend('paddle-arabic'), false);
  provider.dispose();
});
