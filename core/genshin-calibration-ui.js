'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindGenshinCalibration = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STORAGE_KEY = 'game-mind-genshin-calibration-v1';
  const STEPS = [
    ['attack', 'زر الهجوم'], ['skill', 'المهارة'], ['burst', 'الانفجار'],
    ['jump', 'القفز'], ['interact', 'التفاعل'], ['dash', 'الاندفاع'],
    ['movement-top-left', 'منطقة الحركة: الزاوية العلوية اليسرى'],
    ['movement-bottom-right', 'منطقة الحركة: الزاوية السفلية اليمنى'],
    ['camera-top-left', 'منطقة الكاميرا: الزاوية العلوية اليسرى'],
    ['camera-bottom-right', 'منطقة الكاميرا: الزاوية السفلية اليمنى'],
    ['minimap-top-left', 'الخريطة المصغّرة: الزاوية العلوية اليسرى'],
    ['minimap-bottom-right', 'الخريطة المصغّرة: الزاوية السفلية اليمنى']
  ];

  function pointFromClient(clientX, clientY, rect) {
    if (!rect || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) ||
        rect.width <= 0 || rect.height <= 0) throw new TypeError('مساحة الصورة غير صالحة');
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) throw new RangeError('النقطة خارج الصورة');
    return { x, y };
  }

  function buildCalibration(points, viewportAspectRatio) {
    const controls = {};
    for (const name of ['attack', 'skill', 'burst', 'jump', 'interact', 'dash']) {
      if (!points[name]) throw new Error('لم يتم تحديد جميع الأزرار');
      controls[name] = points[name];
    }
    const zones = {};
    for (const name of ['movement', 'camera', 'minimap']) {
      const a = points[name + '-top-left'];
      const b = points[name + '-bottom-right'];
      if (!a || !b || b.x <= a.x || b.y <= a.y) {
        throw new Error('حدود منطقة ' + name + ' غير صالحة');
      }
      zones[name] = { left: a.x, top: a.y, right: b.x, bottom: b.y };
    }
    return { version: 1, orientation: 'landscape', controls, zones, viewportAspectRatio: Number.isFinite(viewportAspectRatio) && viewportAspectRatio > 1 ? viewportAspectRatio : null, savedAt: new Date().toISOString() };
  }

  function createCalibrationUi({ getFrame, getFrameSnapshot, validateCalibration, onSaved = () => {} } = {}) {
    let overlay = null;
    let points = {};
    let stepIndex = 0;

    function isLandscape() { return window.innerWidth > window.innerHeight; }
    function showMessage(message) {
      const status = overlay && overlay.querySelector('[data-status]');
      if (status) status.textContent = message;
    }
    function currentStep() { return STEPS[stepIndex]; }
    function renderStep() {
      const step = currentStep();
      overlay.querySelector('[data-step]').textContent =
        'الخطوة ' + (stepIndex + 1) + ' من ' + STEPS.length + ': ' + step[1];
      overlay.querySelector('[data-progress]').textContent =
        Object.keys(points).length + ' / ' + STEPS.length + ' نقاط محددة';
    }
    function close() {
      if (overlay) overlay.remove();
      overlay = null;
    }
    function open() {
      if (!isLandscape()) {
        alert('أدر الهاتف إلى الوضع الأفقي أولاً، ثم افتح المعايرة.');
        return false;
      }
      if (typeof getFrame !== 'function') {
        alert('مصدر صورة الشاشة غير متصل.');
        return false;
      }
      const frame = getFrame();
      if (!frame) {
        alert('ابدأ مراقبة الشاشة وارجع إلى المعايرة بعد ظهور إطار.');
        return false;
      }
      points = {};
      stepIndex = 0;
      overlay = document.createElement('div');
      overlay.className = 'gm-calibration-overlay';
      overlay.innerHTML = '<div class="gm-calibration-panel" role="dialog" aria-modal="true">' +
        '<h2>معايرة أزرار Genshin</h2>' +
        '<p>اضغط على مراكز الأزرار وحدود المناطق الظاهرة في صورة لعبتك. لا تستخدم مواقع تقديرية.</p>' +
        '<strong data-step></strong><span data-progress></span>' +
        '<div class="gm-calibration-image-wrap"><img alt="إطار شاشة اللعبة للمعايرة"></div>' +
        '<p data-status aria-live="polite">اضغط النقطة المطلوبة على الصورة.</p>' +
        '<div class="gm-calibration-actions"><button type="button" data-back>السابق</button>' +
        '<button type="button" data-next>التالي</button><button type="button" data-save>حفظ المعايرة</button>' +
        '<button type="button" data-close>إغلاق</button></div></div>';
      document.body.appendChild(overlay);
      const img = overlay.querySelector('img');
      img.src = frame;
      img.addEventListener('click', event => {
        if (!isLandscape()) { showMessage('أعد الهاتف إلى الوضع الأفقي لإكمال المعايرة.'); return; }
        try {
          const point = pointFromClient(event.clientX, event.clientY, img.getBoundingClientRect());
          points[currentStep()[0]] = point;
          showMessage('تم تسجيل النقطة. انتقل إلى الخطوة التالية.');
          renderStep();
        } catch (error) { showMessage(error.message); }
      });
      overlay.querySelector('[data-back]').onclick = () => {
        stepIndex = Math.max(0, stepIndex - 1); renderStep();
      };
      overlay.querySelector('[data-next]').onclick = () => {
        stepIndex = Math.min(STEPS.length - 1, stepIndex + 1); renderStep();
      };
      overlay.querySelector('[data-close]').onclick = close;
      overlay.querySelector('[data-save]').onclick = () => {
        try {
          if (Object.keys(points).length !== STEPS.length) throw new Error('أكمل تحديد النقاط الاثنتي عشرة، بما فيها حدود الخريطة المصغّرة.');
          const calibration = buildCalibration(points, window.innerWidth / window.innerHeight);
          if (typeof validateCalibration === 'function' && !validateCalibration(calibration)) {
            throw new Error('فشل التحقق من بيانات المعايرة.');
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(calibration));
          onSaved(calibration);
          showMessage('حُفظت معايرة الأزرار وحدود الخريطة المصغّرة. لم يتم تحديد مؤشر اللاعب أو تفعيل أي تحكم تلقائي.');
        } catch (error) { showMessage(error.message); }
      };
      renderStep();
      return true;
    }
    function load() {
      try {
        const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        return value && (!validateCalibration || validateCalibration(value)) ? value : null;
      } catch (_) { return null; }
    }
    function clear() { localStorage.removeItem(STORAGE_KEY); }
    return { open, close, load, clear };
  }

  return { STEPS, pointFromClient, buildCalibration, createCalibrationUi };
});
