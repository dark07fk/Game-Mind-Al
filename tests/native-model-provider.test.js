'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNativeModelProvider } = require('../core/native-model-provider');


// Multimodal contract tests: the native JNI method is intentionally absent until its lifecycle is implemented.
test('rejects vision requests safely while native image inference is not integrated', async () => {
  const provider = createNativeModelProvider({ nativeApi: { generate: () => {} }, callbackTarget: {} });
  await assert.rejects(provider.analyzeLatestFrame('صف المشهد'), /غير مدمج في Android بعد/);
  await assert.rejects(provider.analyzeLatestFrame('  '), /فارغة/);
  await assert.rejects(provider.analyzeLatestFrame('x'.repeat(6001)), /طويلة/);
  provider.dispose();
});

test('routes a bounded vision request through native bridge and validates callback payload', async () => {
  const callbackTarget = {};
  let sent;
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      analyzeLatestFrame: (prompt, id) => {
        sent = { prompt, id };
        queueMicrotask(() => callbackTarget._resolveVision(JSON.stringify({ id, text: 'المشهد يحتوي على قائمة إعدادات' })));
      }
    },
    callbackTarget,
    createRequestId: () => 'vision-1'
  });
  const result = await provider.analyzeLatestFrame('حلل عناصر الواجهة الظاهرة فقط');
  assert.deepEqual(sent, { prompt: 'حلل عناصر الواجهة الظاهرة فقط', id: 'vision-1' });
  assert.equal(result, 'المشهد يحتوي على قائمة إعدادات');
  provider.dispose();
  assert.equal(callbackTarget._resolveVision, undefined);
});

test('rejects malformed vision responses and settles pending vision work on dispose', async () => {
  const callbackTarget = {};
  const provider = createNativeModelProvider({
    nativeApi: {
      generate: () => {},
      analyzeLatestFrame: (_prompt, id) => queueMicrotask(() =>
        callbackTarget._resolveVision(JSON.stringify({ id, text: 42 })))
    },
    callbackTarget,
    createRequestId: () => 'vision-invalid'
  });
  await assert.rejects(provider.analyzeLatestFrame('حلل الصورة'), /غير صالحة/);
  provider.dispose();

  const pendingTarget = {};
  const pendingProvider = createNativeModelProvider({
    nativeApi: { generate: () => {}, analyzeLatestFrame: () => {} },
    callbackTarget: pendingTarget,
    createRequestId: () => 'vision-pending'
  });
  const pending = pendingProvider.analyzeLatestFrame('حلل الصورة');
  pendingProvider.dispose();
  await assert.rejects(pending, /إغلاق موفر تحليل الرؤية/);
  assert.equal(pendingTarget._resolveVision, undefined);
  assert.equal(pendingTarget._rejectVision, undefined);
});

test('reports vision readiness only when Android confirms a loaded projector', () => {
  const ready = createNativeModelProvider({
    nativeApi: { generate: () => {}, isVisionProjectorReady: () => true },
    callbackTarget: {}
  });
  assert.equal(ready.isVisionReady(), true);
  ready.dispose();

  const notReady = createNativeModelProvider({
    nativeApi: { generate: () => {}, isVisionProjectorReady: () => false },
    callbackTarget: {}
  });
  assert.equal(notReady.isVisionReady(), false);
  notReady.dispose();

  const unavailable = createNativeModelProvider({
    nativeApi: { generate: () => {} },
    callbackTarget: {}
  });
  assert.equal(unavailable.isVisionReady(), false);
  unavailable.dispose();
});

