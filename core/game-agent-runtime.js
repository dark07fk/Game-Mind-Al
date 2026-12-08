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
    isInputArmed = () => false,
    useVision = false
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
      // OCR and optional multimodal vision must describe one unchanged frame.
      // Native bridge calls capture the latest frame independently, so check
      // after each asynchronous stage and retry the whole observation once.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const frameBefore = provider.getLatestFrameDataUrl();
        if (!frameBefore) throw new Error('لا توجد صورة شاشة؛ ابدأ مراقبة الشاشة أولاً');
        const ocr = await provider.recognizeLatestFrame();
        const frameAfterOcr = provider.getLatestFrameDataUrl();
        if (!frameAfterOcr) throw new Error('اختفت صورة الشاشة أثناء تحليل OCR؛ أعد المحاولة');
        if (frameBefore !== frameAfterOcr) continue;

        let vision = '';
        let visionReady = false;
        const visionEnabled = typeof useVision === 'function' ? useVision() === true : useVision === true;
        if (visionEnabled) {
          if (typeof provider.isVisionReady !== 'function' || provider.isVisionReady() !== true) {
            throw new Error('الرؤية غير جاهزة: حمّل نموذج الرؤية mmproj المتوافق أولاً');
          }
          visionReady = true;
          if (typeof provider.analyzeLatestFrame !== 'function') {
            throw new Error('تحليل الرؤية متعدد الوسائط غير متاح في الموفر');
          }
          vision = await provider.analyzeLatestFrame(
            'صف عناصر واجهة اللعبة والأيقونات والحالة المرئية بوضوح. لا تخمّن النصوص غير المقروءة ولا تقترح أي إجراء أو ضغط.'
          );
          if (typeof vision !== 'string' || !vision.trim() || vision.length > 20000) {
            throw new Error('نتيجة تحليل الرؤية غير صالحة');
          }
          if (provider.isVisionReady() !== true) {
            throw new Error('فُقدت جاهزية نموذج الرؤية أثناء التحليل؛ أوقف الوكيل وأعد تحميل mmproj');
          }
          const frameAfterVision = provider.getLatestFrameDataUrl();
          if (!frameAfterVision) throw new Error('اختفت صورة الشاشة أثناء تحليل الرؤية؛ أعد المحاولة');
          if (frameAfterOcr !== frameAfterVision) continue;
        }
        return { frame: frameAfterOcr, ocr, vision, visionReady };
      }
      throw new Error('تغيرت الشاشة أثناء تحليل OCR أو الرؤية؛ أعد المحاولة للحصول على قراءة متطابقة');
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
      return {
        text: observation.ocr.text || '',
        lines,
        script: observation.ocr.script || 'unknown',
        visual: typeof observation.vision === 'string' ? observation.vision : '',
        visionReady: observation.visionReady === true
      };
    };
    const plan = async perception => {
      const prompt = [
        'أنت وكيل يتحكم في لعبة على شاشة Android.',
        'استخدم وصف الرؤية متعدد الوسائط إن توفر لفهم الأيقونات وتخطيط المشهد، واستخدم OCR للنصوص ومربعاتها. لا تفترض عناصر غير ظاهرة ولا تتعامل مع وصف الرؤية كدليل على إحداثيات الضغط.',
        'أعد كائن JSON واحداً فقط دون Markdown.',
        'الأفعال المسموحة: tap_button مع interact فقط عند ظهور خيار تفاعل واضح في OCR؛ move_vector للحركة القصيرة؛ camera_drag لتحريك الكاميرا بخطوة قصيرة؛ wait من 100 إلى 1000ms؛ أو done:true.',
        'لا تصدر move_vector أو camera_drag إلا إذا كان وصف الرؤية المرئي غير فارغ. اعتمد على وصف المشهد المرئي لتحديد اتجاه عام آمن، ولا تستنتج إحداثيات لمس مطلقة منه.',
        'الحركة القصيرة: move_vector بقيم x و y بين -0.5 و0.5 وبمحصلة لا تتجاوز 0.5. تحريك الكاميرا: camera_drag بقيم dx و dy بين -0.5 و0.5 ومدة بين 100 و350ms. لا تصدر هجوماً أو مهارة أو انفجاراً أو قفزاً أو اندفاعاً في هذه المرحلة.',
        'استخدم فقط مناطق الحركة والكاميرا والأزرار التي توفرها معايرة الهاتف. لا تنشئ إحداثيات مطلقة ولا تستخدم لوحة مفاتيح الكمبيوتر. إذا لم يكن الاتجاه واضحاً، أعد wait لمدة 500ms.',
        'اللعبة: ' + gameName,
        'الهدف: ' + goal,
        'حالة OCR والرؤية: ' + JSON.stringify(perception)
      ].join('\n');
      return parsePlan(await provider.generateText(prompt));
    };
    const execute = async action => {
      if (action.type === 'wait') return;
      if (!isInputArmed()) throw new Error('التحكم غير مسلح بموافقة المستخدم');
      const result = touchActions.dispatch(action, getCalibration(), provider);
      if (!result.accepted) throw new Error('رفض محول اللمس: ' + result.reason);
    };
    const verifyAction = async action => {
      // Confirm the Android interaction channel remains armed and screen capture
      // is still available after each action. The next loop then re-reads OCR/vision
      // before planning again; this does not claim the in-game objective succeeded.
      if (action.type !== 'wait' && !isInputArmed()) return false;
      const frame = provider.getLatestFrameDataUrl();
      return typeof frame === 'string' && frame.startsWith('data:image/') && frame.length > 32;
    };
    const validateAction = async (action, context) => {
      // Waiting has no device side effect and remains safe while input is disarmed.
      if (action && action.type === 'wait') {
        return Number.isInteger(action.durationMs) && action.durationMs >= 0 && action.durationMs <= 1000;
      }
      if (!isInputArmed()) return false;
      if (action.type === 'tap_button') {
        if (action.button !== 'interact') return false;
        const visibleChoice = /\b(play|talk|continue|confirm|interact)\b|ابدأ|تحدث|متابعة|تأكيد|تفاعل/i;
        return context.perception.lines.some(line => visibleChoice.test(line.text));
      }
      if (action.type === 'move_vector') {
        if (context.perception.visionReady !== true || typeof context.perception.visual !== 'string' || !context.perception.visual.trim()) return false;
        if (!Number.isFinite(action.x) || !Number.isFinite(action.y) ||
            Math.abs(action.x) > 0.5 || Math.abs(action.y) > 0.5 ||
            Math.hypot(action.x, action.y) > 0.5) return false;
      }
      if (action.type === 'camera_drag') {
        if (context.perception.visionReady !== true || typeof context.perception.visual !== 'string' || !context.perception.visual.trim()) return false;
        if (!Number.isFinite(action.dx) || !Number.isFinite(action.dy) ||
            Math.abs(action.dx) > 0.5 || Math.abs(action.dy) > 0.5 ||
            Math.hypot(action.dx, action.dy) > 0.5 ||
            !Number.isInteger(action.durationMs) || action.durationMs < 100 || action.durationMs > 350) return false;
      }
      if (!touchActions || typeof touchActions.compile !== 'function') return false;
      try {
        const compiled = touchActions.compile(action, getCalibration());
        return compiled.accepted === true;
      } catch (_) {
        return false;
      }
    };

    const agent = agentCore.createGameAgent({
      observe, perceive, plan, execute, validateAction, verifyAction,
      onStateChange, maxActionsPerSession, maxActionDurationMs: 1000
    });

    return {
      start: () => agent.start(),
      pause: () => agent.pause(),
      resume: () => agent.resume(),
      stop: () => agent.stop(),
      getStatus: () => agent.getStatus(),
      getAdapter: () => Object.freeze({ observe, perceive, plan, validateAction, verifyAction, execute })
    };
  }

  return { createGameMindAgentRuntime, parsePlan };
});
