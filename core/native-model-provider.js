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
  const pendingOcrInstall = new Map();
  const pendingVision = new Map();
  let disposed = false;

  function rejectIfDisposed() {
    return disposed ? Promise.reject(new Error('موفر النموذج المحلي مغلق')) : null;
  }

  function settle(serialized, failed) {
    let result;
    try { result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized; } catch { return; }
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
    try { result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized; } catch { return; }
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

  function settleArabicOcrInstall(serialized, failed) {
    let result;
    try { result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized; } catch { return; }
    if (!result || typeof result.id !== 'string') return;
    const request = pendingOcrInstall.get(result.id);
    if (!request) return;
    pendingOcrInstall.delete(result.id);
    clearTimeout(request.timer);
    if (failed) request.reject(new Error(String(result.error || 'تعذر تنزيل ملفات OCR العربي')));
    else if (result.verified === true && result.compatible === true &&
        Array.isArray(result.recognizerOutputShape) && result.recognizerOutputShape.length === 3 &&
        result.recognizerOutputShape.every(value => Number.isSafeInteger(value)) &&
        Number.isSafeInteger(result.detectorBytes) && result.detectorBytes > 0 &&
        Number.isSafeInteger(result.recognizerBytes) && result.recognizerBytes > 0 &&
        Number.isSafeInteger(result.configurationBytes) && result.configurationBytes > 0) {
      request.resolve({ verified: true, detectorBytes: result.detectorBytes,
        recognizerBytes: result.recognizerBytes, configurationBytes: result.configurationBytes,
        recognizerOutputShape: result.recognizerOutputShape });
    } else request.reject(new Error('نتيجة تنزيل ملفات OCR العربي غير صالحة'));
  }
  callbackTarget._resolveArabicOcrInstall = payload => settleArabicOcrInstall(payload, false);
  callbackTarget._rejectArabicOcrInstall = payload => settleArabicOcrInstall(payload, true);

  function settleVision(serialized, failed) {
    let result;
    try { result = typeof serialized === 'string' ? JSON.parse(serialized) : serialized; } catch { return; }
    if (!result || typeof result.id !== 'string') return;
    const request = pendingVision.get(result.id);
    if (!request) return;
    pendingVision.delete(result.id);
    clearTimeout(request.timer);
    if (failed) request.reject(new Error(String(result.error || 'تعذر تحليل الصورة بالنموذج المحلي')));
    else if (typeof result.text === 'string' && result.text.length <= 20000) request.resolve(result.text);
    else request.reject(new Error('استجابة تحليل الرؤية غير صالحة'));
  }
  callbackTarget._resolveVision = payload => settleVision(payload, false);
  callbackTarget._rejectVision = payload => settleVision(payload, true);

  function createId(activeMaps) {
    const id = createRequestId();
    if (typeof id !== 'string' || !id || activeMaps.some(map => map.has(id))) {
      throw new Error('تعذر إنشاء معرف طلب فريد');
    }
    return id;
  }

  function generateText(prompt) {
    const closed = rejectIfDisposed();
    if (closed) return closed;
    if (typeof prompt !== 'string' || !prompt.trim()) return Promise.reject(new TypeError('النص المطلوب توليده فارغ'));
    if (prompt.length > 12000) return Promise.reject(new RangeError('تجاوز الطلب الحد المسموح به'));
    let id;
    try { id = createId([pending, pendingOcr, pendingOcrInstall, pendingVision]); } catch (error) { return Promise.reject(error); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('انتهت مهلة النموذج المحلي')); }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try { nativeApi.generate(prompt, id); } catch (error) { pending.delete(id); clearTimeout(timer); reject(error); }
    });
  }

  function recognizeLatestFrame() {
    const closed = rejectIfDisposed();
    if (closed) return closed;
    if (typeof nativeApi.recognizeLatestFrame !== 'function') return Promise.reject(new Error('ميزة تحليل نصوص الشاشة غير متاحة'));
    let id;
    try { id = createId([pending, pendingOcr, pendingOcrInstall, pendingVision]); } catch (error) { return Promise.reject(error); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pendingOcr.delete(id); reject(new Error('انتهت مهلة تحليل الشاشة')); }, timeoutMs);
      pendingOcr.set(id, { resolve, reject, timer });
      try { nativeApi.recognizeLatestFrame(id); } catch (error) { pendingOcr.delete(id); clearTimeout(timer); reject(error); }
    });
  }

  function analyzeLatestFrame(prompt) {
    const closed = rejectIfDisposed();
    if (closed) return closed;
    if (typeof prompt !== 'string' || !prompt.trim()) return Promise.reject(new TypeError('تعليمات تحليل الصورة فارغة'));
    if (prompt.length > 6000) return Promise.reject(new RangeError('تعليمات تحليل الصورة طويلة أكثر من الحد المسموح'));
    if (typeof nativeApi.analyzeLatestFrame !== 'function') return Promise.reject(new Error('مسار الرؤية متعدد الوسائط غير مدمج في Android بعد'));
    let id;
    try { id = createId([pending, pendingOcr, pendingOcrInstall, pendingVision]); } catch (error) { return Promise.reject(error); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pendingVision.delete(id); reject(new Error('انتهت مهلة تحليل الصورة')); }, Math.max(timeoutMs, 180000));
      pendingVision.set(id, { resolve, reject, timer });
      try { nativeApi.analyzeLatestFrame(prompt, id); } catch (error) { pendingVision.delete(id); clearTimeout(timer); reject(error); }
    });
  }

  function installArabicOcrModels() {
    const closed = rejectIfDisposed();
    if (closed) return closed;
    if (typeof nativeApi.installArabicOcrModels !== 'function') return Promise.reject(new Error('تنزيل نماذج OCR العربي غير متاح'));
    let id;
    try { id = createId([pending, pendingOcr, pendingOcrInstall, pendingVision]); } catch (error) { return Promise.reject(error); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pendingOcrInstall.delete(id); reject(new Error('انتهت مهلة تنزيل ملفات OCR العربي')); }, Math.max(timeoutMs, 300000));
      pendingOcrInstall.set(id, { resolve, reject, timer });
      try { nativeApi.installArabicOcrModels(id); } catch (error) { pendingOcrInstall.delete(id); clearTimeout(timer); reject(error); }
    });
  }

  function listOcrBackends() {
    if (disposed) return [];
    if (typeof nativeApi.listOcrBackends !== 'function') return [];
    try { const names = JSON.parse(nativeApi.listOcrBackends()); return Array.isArray(names) && names.every(name => typeof name === 'string' && name.length > 0 && name.length <= 80) ? names : []; } catch { return []; }
  }
  function selectOcrBackend(name) {
    if (disposed) return false;
    if (typeof name !== 'string' || !name || name.length > 80 || typeof nativeApi.selectOcrBackend !== 'function' || !listOcrBackends().includes(name)) return false;
    return nativeApi.selectOcrBackend(name) === true;
  }
  function executeGameAction(action) {
    if (disposed) return false;
    if (!action || typeof action !== 'object') return false;
    if (action.type === 'wait') return Number.isInteger(action.durationMs) && action.durationMs >= 0 && action.durationMs <= 1000;
    if (action.type === 'tap') {
      if (![action.x, action.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return false;
      return typeof nativeApi.tap === 'function' && nativeApi.tap(action.x, action.y) === true;
    }
    if (action.type === 'swipe') {
      const values = [action.startX, action.startY, action.endX, action.endY];
      if (!values.every(value => Number.isFinite(value) && value >= 0 && value <= 1) || !Number.isInteger(action.durationMs) || action.durationMs < 100 || action.durationMs > 1000) return false;
      return typeof nativeApi.swipe === 'function' && nativeApi.swipe(action.startX, action.startY, action.endX, action.endY, action.durationMs) === true;
    }
    return false;
  }
  function isVisionReady() {
    if (disposed) return false;
    if (typeof nativeApi.isVisionProjectorReady !== 'function') return false;
    try { return nativeApi.isVisionProjectorReady() === true; } catch { return false; }
  }

  function getLatestFrameDataUrl() {
    if (disposed) return null;
    if (typeof nativeApi.latestFrameBase64 !== 'function') return null;
    const encoded = nativeApi.latestFrameBase64();
    return typeof encoded === 'string' && encoded ? `data:image/jpeg;base64,${encoded}` : null;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    const groups = [
      [pendingOcr, 'تم إغلاق موفر تحليل الشاشة'],
      [pendingOcrInstall, 'تم إغلاق موفر تنزيل OCR العربي'],
      [pendingVision, 'تم إغلاق موفر تحليل الرؤية'],
      [pending, 'تم إغلاق موفر النموذج المحلي']
    ];
    for (const [map, message] of groups) {
      for (const request of map.values()) { clearTimeout(request.timer); request.reject(new Error(message)); }
      map.clear();
    }
    for (const name of ['_resolve','_reject','_resolveOCR','_rejectOCR','_resolveArabicOcrInstall','_rejectArabicOcrInstall','_resolveVision','_rejectVision']) delete callbackTarget[name];
  }

  return { generateText, recognizeLatestFrame, analyzeLatestFrame, installArabicOcrModels,
    listOcrBackends, selectOcrBackend, executeGameAction, getLatestFrameDataUrl, isVisionReady, dispose };
}
return { createNativeModelProvider };
});
