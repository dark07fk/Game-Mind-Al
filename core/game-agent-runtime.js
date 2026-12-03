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

    const agent = agentCore.createGameAgent({
      observe: async () => {
        const frame = provider.getLatestFrameDataUrl();
        if (!frame) throw new Error('لا توجد صورة شاشة؛ ابدأ مراقبة الشاشة أولاً');
        const ocr = await provider.recognizeLatestFrame();
        return { frame, ocr };
      },
      perceive: async observation => {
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
      },
      plan: async perception => {
        const prompt = [
          'أنت وكيل يتحكم في لعبة على شاشة Android.',
          'حلل النصوص ومربعاتها المكتشفة بواسطة OCR فقط؛ لا تفترض عناصر غير ظاهرة.',
          'أعد كائن JSON واحداً فقط دون Markdown.',
          'الأفعال المتاحة: tap_button مع button من attack, skill, burst, jump, interact, dash؛ move_vector مع x وy بين -1 و1؛ camera_drag مع dx وdy بين -1 و1 وdurationMs بين 100 و800؛ wait مع durationMs بين 100 و3000؛ أو done:true.',
          'استخدم فقط الأزرار ومناطق الحركة والكاميرا التي توفرها معايرة الهاتف. لا تُنشئ إحداثيات مطلقة ولا تستخدم لوحة مفاتيح الكمبيوتر.',
          'لا تخمّن اتجاه الحركة أو الكاميرا اعتماداً على OCR وحده. إذا لم يكن الإجراء واضحاً من النصوص المرصودة، أعد wait لمدة 500ms.',
          'اللعبة: ' + gameName,
          'الهدف: ' + goal,
          'حالة OCR: ' + JSON.stringify(perception)
        ].join('\n');
        return parsePlan(await provider.generateText(prompt));
      },
      execute: async action => {
        if (action.type === 'wait') return;
        if (!isInputArmed()) throw new Error('التحكم غير مسلح بموافقة المستخدم');
        const result = touchActions.dispatch(action, getCalibration(), provider);
        if (!result.accepted) throw new Error('رفض محول اللمس: ' + result.reason);
      },
      validateAction: async action => {
        if (action.type === 'wait') return true;
        if (!isInputArmed()) return false;
        if (!touchActions || typeof touchActions.compile !== 'function') return false;
        try {
          const compiled = touchActions.compile(action, getCalibration());
          return compiled.accepted === true;
        } catch (_) {
          return false;
        }
      },
      onStateChange,
      maxActionsPerSession,
      maxActionDurationMs: 1000
    });

    return {
      start: () => agent.start(),
      pause: () => agent.pause(),
      resume: () => agent.resume(),
      stop: () => agent.stop(),
      getStatus: () => agent.getStatus()
    };
  }

  return { createGameMindAgentRuntime, parsePlan };
});
