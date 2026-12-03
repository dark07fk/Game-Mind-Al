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
  const pendingOcr = new Map();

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

  function settleOcr(serialized, failed) {
    let result;
    try {
      result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
    } catch {
      return;
    }
    if (!result || typeof result.id !== 'string') return;
    const request = pendingOcr.get(result.id);
    if (!request) return;
    pendingOcr.delete(result.id);
    clearTimeout(request.timer);
    if (failed) request.reject(new Error(String(result.error || 'تعذر تحليل صورة الشاشة')));
    else if (typeof result.text === 'string' && Array.isArray(result.lines)) request.resolve(result);
    else request.reject(new Error('نتيجة تحليل الشاشة غير صالحة'));
  }

  callbackTarget._resolveOCR = payload => settleOcr(payload, false);
  callbackTarget._rejectOCR = payload => settleOcr(payload, true);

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

  function recognizeLatestFrame() {
    if (typeof nativeApi.recognizeLatestFrame !== 'function') {
      return Promise.reject(new Error('ميزة تحليل نصوص الشاشة غير متاحة'));
    }
    const id = createRequestId();
    if (typeof id !== 'string' || !id || pendingOcr.has(id) || pending.has(id)) {
      return Promise.reject(new Error('تعذر إنشاء معرف طلب OCR فريد'));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingOcr.delete(id);
        reject(new Error('انتهت مهلة تحليل الشاشة'));
      }, timeoutMs);
      pendingOcr.set(id, { resolve, reject, timer });
      try {
        nativeApi.recognizeLatestFrame(id);
      } catch (error) {
        pendingOcr.delete(id);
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
    for (const request of pendingOcr.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('تم إغلاق موفر تحليل الشاشة'));
    }
    pendingOcr.clear();
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('تم إغلاق موفر النموذج المحلي'));
    }
    pending.clear();
    delete callbackTarget._resolve;
    delete callbackTarget._reject;
    delete callbackTarget._resolveOCR;
    delete callbackTarget._rejectOCR;
  }

  return { generateText, recognizeLatestFrame, getLatestFrameDataUrl, dispose };
}

return { createNativeModelProvider };
});
