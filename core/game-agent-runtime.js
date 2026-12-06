'use strict';

(function (root, factory) {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./game-agent-core') : root.GameMindAgent
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindAgentRuntime = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (agentCore) {
  function parsePlan(raw) {
    if (typeof raw !== 'string') throw new Error('استجابة التخطيط فارغة');
    let text = raw.trim().replace(/^\u0060{3}(?:json)?\s*/i, '').replace(/\s*\u0060{3}$/i, '');
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first < 0 || last <= first) throw new Error('لم يُرجع النموذج خطة JSON صالحة');
    return JSON.parse(text.slice(first, last + 1));
  }

  function createGameMindAgentRuntime({
    provider,
    gameName = 'اللعبة المحددة',
    goal = 'افهم واجهة اللعبة وتقدم بحذر نحو الهدف الظاهر',
    onStateChange = () => {},
    maxActionsPerSession = 25,
    touchActions,
    getCalibration = () => null,
    isInputArmed = () => false
  } = {}) {
    if (!touchActions || typeof touchActions.dispatch !== 'function' ||
        typeof getCalibration !== 'function' || typeof isInputArmed !== 'function') {
      throw new TypeError('طبقة اللمس المعاير أو بوابة الموافقة غير متصلة');
    }
    if (!provider || typeof provider.generateText !== 'function' ||
        typeof provider.recognizeLatestFrame !== 'function' ||
        typeof provider.getLatestFrameDataUrl !== 'function' ||
        typeof provider.executeGameAction !== 'function') {
      throw new TypeError('موفر Android لا يدعم متطلبات وكيل اللعب');
    }

    const observe = async () => {
      // OCR and the frame must describe the same captured screen. The native
      // OCR bridge reads the latest frame asynchronously, so compare the frame
      // before and after recognition and retry once if capture advanced.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const frameBefore = provider.getLatestFrameDataUrl();
        if (!frameBefore) throw new Error('لا توجد صورة شاشة؛ ابدأ مراقبة الشاشة أولاً');
        const ocr = await provider.recognizeLatestFrame();
        const frameAfter = provider.getLatestFrameDataUrl();
        if (!frameAfter) throw new Error('اختفت صورة الشاشة أثناء التحليل؛ أعد المحاولة');
        if (frameBefore === frameAfter) return { frame: frameAfter, ocr };
      }
      throw new Error('تغيرت الشاشة أثناء تحليل OCR؛ أعد المحاولة للحصول على قراءة متطابقة');
    };
    const perceive = async observation => {
      const lines = observation.ocr.lines
        .filter(line => line && typeof line.text === 'string' && line.normalizedBox)
        .map(line => ({
          text: line.text,
          box: {
            left: line.normalizedBox.left,
            top: line.normalizedBox.top,
            right: line.normalizedBox.right,
            bottom: line.normalizedBox.bottom
          }
        }));
      return { text: observation.ocr.text || '', lines, script: observation.ocr.script || 'unknown' };
    };
    const plan = async perception => {
      const prompt = [
        'أنت وكيل يتحكم في لعبة على شاشة Android.',
        'حلل النصوص ومربعاتها المكتشفة بواسطة OCR فقط؛ لا تفترض عناصر غير ظاهرة.',
        'أعد كائن JSON واحداً فقط دون Markdown.',
        'الأفعال المتاحة في وضع OCR الحالي: tap_button مع button=interact فقط عند ظهور خيار نصي واضح مثل Play أو Talk أو Continue أو Confirm؛ wait مع durationMs بين 100 و1000؛ أو done:true. لا تصدر هجوماً أو حركة أو تحريك كاميرا دون تحليل بصري متعدد الوسائط.',
        'استخدم فقط الأزرار ومناطق الحركة والكاميرا التي توفرها معايرة الهاتف. لا تُنشئ إحداثيات مطلقة ولا تستخدم لوحة مفاتيح الكمبيوتر.',
        'لا تخمّن اتجاه الحركة أو الكاميرا اعتماداً على OCR وحده. إذا لم يكن الإجراء واضحاً من النصوص المرصودة، أعد wait لمدة 500ms.',
        'اللعبة: ' + gameName,
        'الهدف: ' + goal,
        'حالة OCR: ' + JSON.stringify(perception)
      ].join('\n');
      return parsePlan(await provider.generateText(prompt));
    };
    const execute = async action => {
      if (action.type === 'wait') return;
      if (!isInputArmed()) throw new Error('التحكم غير مسلح بموافقة المستخدم');
      const result = touchActions.dispatch(action, getCalibration(), provider);
      if (!result.accepted) throw new Error('رفض محول اللمس: ' + result.reason);
    };
    const validateAction = async (action, context) => {
      if (!isInputArmed()) return false;
      if (action.type === 'tap_button') {
        if (action.button !== 'interact') return false;
        const visibleChoice = /\b(play|talk|continue|confirm|interact)\b|ابدأ|تحدث|متابعة|تأكيد|تفاعل/i;
        return context.perception.lines.some(line => visibleChoice.test(line.text));
      }
      if (action.type === 'move_vector' || action.type === 'camera_drag') return false;
      if (!touchActions || typeof touchActions.compile !== 'function') return false;
      try {
        const compiled = touchActions.compile(action, getCalibration());
        return compiled.accepted === true;
      } catch (_) {
        return false;
      }
    };

    const agent = agentCore.createGameAgent({
      observe, perceive, plan, execute, validateAction,
      onStateChange, maxActionsPerSession, maxActionDurationMs: 1000
    });

    return {
      start: () => agent.start(),
      pause: () => agent.pause(),
      resume: () => agent.resume(),
      stop: () => agent.stop(),
      getStatus: () => agent.getStatus(),
      getAdapter: () => Object.freeze({ observe, perceive, plan, validateAction, execute })
    };
  }

  return { createGameMindAgentRuntime, parsePlan };
});
