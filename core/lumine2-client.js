'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindLumine2Client = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createLumine2Client({ transport, model, systemPrompt, onStateChange = () => {} } = {}) {
    if (!transport || typeof transport.postChatCompletion !== 'function' ||
        typeof transport.resetSession !== 'function') {
      throw new TypeError('يلزم موصل نقل آمن يدعم postChatCompletion وresetSession');
    }
    if (typeof model !== 'string' || !model.trim()) {
      throw new TypeError('اسم نموذج Lumine 2 مطلوب');
    }
    if (typeof systemPrompt !== 'string' || !systemPrompt.trim()) {
      throw new TypeError('تعليمات النظام مطلوبة');
    }

    let inFlight = false;
    let stopped = false;

    async function analyzeFrame({ imageDataUrl, instruction, thinkingMode = 'Adaptive Thinking' } = {}) {
      if (stopped) throw new Error('موصل Lumine 2 متوقف');
      if (inFlight) {
        const error = new Error('طلب Lumine 2 آخر قيد التنفيذ؛ لا يسمح بطلبات متزامنة');
        error.code = 'LUMINE2_BUSY';
        throw error;
      }
      if (typeof imageDataUrl !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(imageDataUrl)) {
        throw new TypeError('إطار الشاشة يجب أن يكون data URL لصورة مدعومة');
      }
      if (typeof instruction !== 'string' || !instruction.trim()) {
        throw new TypeError('تعليمات اللعبة مطلوبة');
      }
      if (!['Adaptive Thinking', 'Instant'].includes(thinkingMode)) {
        throw new TypeError('وضع التفكير غير مدعوم');
      }

      const prompt = systemPrompt
        .replace(/<thinking_mode>/g, thinkingMode)
        .replace(/<instruction>/g, instruction.trim());
      const payload = {
        model,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'حلل إطار اللعبة الحالي وحدد الأفعال التالية وفق التعليمات.' },
              { type: 'image_url', image_url: { url: imageDataUrl } }
            ]
          }
        ],
        stream: false
      };

      inFlight = true;
      onStateChange({ state: 'requesting' });
      try {
        const response = await transport.postChatCompletion(payload);
        const content = response && response.choices && response.choices[0] &&
          response.choices[0].message && response.choices[0].message.content;
        if (typeof content !== 'string' || !content.trim()) {
          throw new Error('استجابة خادم Lumine 2 لا تحتوي على نص أفعال');
        }
        onStateChange({ state: 'ready' });
        return content;
      } catch (error) {
        onStateChange({ state: 'error', message: error && error.message ? error.message : 'network_error' });
        throw error;
      } finally {
        inFlight = false;
      }
    }

    async function reset() {
      if (inFlight) throw new Error('لا يمكن إعادة ضبط جلسة Lumine 2 أثناء وجود طلب نشط');
      await transport.resetSession();
      stopped = false;
      onStateChange({ state: 'reset' });
      return true;
    }

    function stop() {
      stopped = true;
      onStateChange({ state: 'stopped' });
      return true;
    }

    return {
      analyzeFrame,
      reset,
      stop,
      getStatus: () => ({ inFlight, stopped })
    };
  }

  return { createLumine2Client };
});
