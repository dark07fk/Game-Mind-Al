'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindNativeProvider = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
function createNativeModelProvider({
  nativeApi,
  callbackTarget = {},
  timeoutMs = 120000,
  createRequestId = () => `gm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
} = {}) {
  if (!nativeApi || typeof nativeApi.generate !== 'function') {
    throw new TypeError('واجهة Android الأصلية غير متاحة');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('مهلة الانتظار غير صالحة');
  }

  const pending = new Map();

  function settle(serialized, failed) {
    let result;
    try {
      result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
    } catch {
      return;
    }
    if (!result || typeof result.id !== 'string') return;
    const request = pending.get(result.id);
    if (!request) return;
    pending.delete(result.id);
    clearTimeout(request.timer);
    if (failed) request.reject(new Error(String(result.error || 'فشل تشغيل النموذج المحلي')));
    else if (typeof result.text === 'string') request.resolve(result.text);
    else request.reject(new Error('استجابة النموذج المحلي غير صالحة'));
  }

  callbackTarget._resolve = payload => settle(payload, false);
  callbackTarget._reject = payload => settle(payload, true);

  function generateText(prompt) {
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return Promise.reject(new TypeError('النص المطلوب توليده فارغ'));
    }
    if (prompt.length > 12000) {
      return Promise.reject(new RangeError('تجاوز الطلب الحد المسموح به'));
    }

    const id = createRequestId();
    if (typeof id !== 'string' || !id || pending.has(id)) {
      return Promise.reject(new Error('تعذر إنشاء معرف طلب فريد'));
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('انتهت مهلة النموذج المحلي'));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        nativeApi.generate(prompt, id);
      } catch (error) {
        pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  function getLatestFrameDataUrl() {
    if (typeof nativeApi.latestFrameBase64 !== 'function') return null;
    const encoded = nativeApi.latestFrameBase64();
    if (typeof encoded !== 'string' || !encoded) return null;
    return `data:image/jpeg;base64,${encoded}`;
  }

  function dispose() {
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('تم إغلاق موفر النموذج المحلي'));
    }
    pending.clear();
    delete callbackTarget._resolve;
    delete callbackTarget._reject;
  }

  return { generateText, getLatestFrameDataUrl, dispose };
}

return { createNativeModelProvider };
});
