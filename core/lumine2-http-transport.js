'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindLumine2Transport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createHttpTransport({
    baseUrl,
    token,
    fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
    timeoutMs = 45000
  } = {}) {
    if (typeof baseUrl !== 'string' || !baseUrl.trim()) {
      throw new TypeError('عنوان خادم Lumine 2 مطلوب');
    }
    let url;
    try { url = new URL(baseUrl); } catch (_) {
      throw new TypeError('عنوان خادم Lumine 2 غير صالح');
    }
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.search || url.hash) {
      throw new Error('يتطلب الاتصال عنوان HTTPS دون بيانات اعتماد مضمنة أو معاملات URL');
    }
    if (url.pathname !== '/' && url.pathname.replace(/\/$/, '') !== '') {
      throw new Error('أدخل عنوان الخادم الأساسي فقط؛ لا تضع المسار أو مسار API');
    }
    if (typeof fetchImpl !== 'function') throw new Error('واجهة Fetch غير متاحة في هذا الجهاز');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) {
      throw new RangeError('مهلة الاتصال يجب أن تكون بين 1000 و120000ms');
    }
    if (token !== undefined && (typeof token !== 'string' || !token.trim() || token.length > 4096)) {
      throw new TypeError('رمز الوصول غير صالح');
    }

    const origin = url.origin;
    let stopped = false;

    async function request(path, body) {
      if (stopped) throw new Error('موصل Lumine 2 متوقف');
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      try {
        const response = await fetchImpl(origin + path, {
          method: 'POST',
          headers,
          body: JSON.stringify(body || {}),
          signal: controller ? controller.signal : undefined,
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error'
        });
        if (response.status === 409) {
          const error = new Error('خادم Lumine 2 مشغول بطلب آخر؛ أعد المحاولة بعد انتهاء الجلسة الحالية');
          error.code = 'LUMINE2_SERVER_BUSY';
          throw error;
        }
        if (!response.ok) {
          const error = new Error('فشل خادم Lumine 2 برمز HTTP ' + response.status);
          error.status = response.status;
          throw error;
        }
        if (path.endsWith('/chat/completions')) {
          const data = await response.json();
          if (!data || !Array.isArray(data.choices) ||
              !data.choices[0] || !data.choices[0].message ||
              typeof data.choices[0].message.content !== 'string') {
            throw new Error('استجابة API من Lumine 2 لا تطابق تنسيق OpenAI Chat Completions');
          }
          return data;
        }
        return true;
      } catch (error) {
        if (error && error.name === 'AbortError') {
          throw new Error('انتهت مهلة الاتصال بخادم Lumine 2');
        }
        throw error;
      } finally {
        if (timer !== null) clearTimeout(timer);
      }
    }

    return {
      postChatCompletion: payload => request('/v1/chat/completions', payload),
      resetSession: () => request('/reset', {}),
      stop: () => { stopped = true; }
    };
  }

  return { createHttpTransport };
});
