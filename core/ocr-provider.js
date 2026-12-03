'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindOcrProvider = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SUPPORTED_SCRIPTS = new Set(['latin', 'arabic', 'mixed', 'unknown']);

  function normalizeResult(result, providerName) {
    if (!result || typeof result !== 'object' || !Array.isArray(result.lines)) {
      throw new TypeError('نتيجة OCR لا تطابق التنسيق الموحد');
    }
    const lines = result.lines.flatMap(line => {
      if (!line || typeof line.text !== 'string' || !line.text.trim()) return [];
      const box = line.normalizedBox;
      if (!box) return [];
      const values = [box.left, box.top, box.right, box.bottom];
      if (!values.every(Number.isFinite) ||
          box.left < 0 || box.top < 0 || box.right > 1 || box.bottom > 1 ||
          box.right <= box.left || box.bottom <= box.top) return [];
      return [{
        text: line.text.trim(),
        normalizedBox: {
          left: box.left, top: box.top, right: box.right, bottom: box.bottom
        }
      }];
    });
    const script = SUPPORTED_SCRIPTS.has(result.script) ? result.script : 'unknown';
    return {
      text: typeof result.text === 'string' ? result.text : lines.map(line => line.text).join('\n'),
      lines,
      script,
      provider: providerName
    };
  }

  function createOcrProvider({ providers = {}, preferred = 'latin' } = {}) {
    const entries = Object.entries(providers).filter(([, provider]) =>
      provider && typeof provider.recognizeLatestFrame === 'function'
    );
    if (!entries.length) throw new TypeError('لم يتم تسجيل أي موفر OCR صالح');
    if (!entries.some(([name]) => name === preferred)) {
      throw new TypeError('موفر OCR المفضل غير مسجل');
    }
    let preferredName = preferred;

    async function recognizeLatestFrame() {
      const ordered = [
        ...entries.filter(([name]) => name === preferredName),
        ...entries.filter(([name]) => name !== preferredName)
      ];
      let lastError;
      for (const [name, provider] of ordered) {
        try {
          return normalizeResult(await provider.recognizeLatestFrame(), name);
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError || new Error('تعذر تحليل نصوص الشاشة');
    }

    function setPreferred(name) {
      if (!entries.some(([entryName]) => entryName === name)) {
        throw new Error('موفر OCR المطلوب غير متاح');
      }
      preferredName = name;
      return preferredName;
    }

    return {
      recognizeLatestFrame,
      setPreferred,
      getPreferred: () => preferredName,
      listProviders: () => entries.map(([name]) => name)
    };
  }

  return { createOcrProvider, normalizeResult };
});
