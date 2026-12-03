'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindLumine2Protocol = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const START = '<|action_start|>';
  const SEP = '<|action_sep|>';
  const END = '<|action_end|>';
  const MAX_MOUSE_DELTA = 10000;
  const MAX_WHEEL_DELTA = 120;
  const KEY_NAMES = new Map();

  const names = [
    'LB','RB','MB','Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine',
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
    ...Array.from({ length: 12 }, (_, i) => 'F' + (i + 1)),
    'Caps','Esc','Alt','Ctrl','Shift','RAlt','RCtrl','RShift','Space','Tab','Backspace','Enter',
    'PrintScreen','Insert','Delete','PageUp','PageDown','End','Home','Left','Up','Right','Down',
    ';','=',',','-','.','/','`','[','\\',']',"'"
  ];
  for (const name of names) KEY_NAMES.set(name.toLowerCase(), name);

  function splitEvenly(total, count) {
    const base = Math.floor(Math.abs(total) / count);
    const remainder = Math.abs(total) % count;
    const sign = total < 0 ? -1 : 1;
    return Array.from({ length: count }, (_, index) => {
      const value = base + (index < remainder ? 1 : 0);
      return value === 0 ? 0 : sign * value;
    });
  }

  function parseKeys(text) {
    const trimmed = text.trim();
    if (!trimmed) return [];
    return trimmed.split(/\s+/).map(raw => {
      const key = KEY_NAMES.get(raw.toLowerCase());
      if (!key) throw new Error('مفتاح غير مدعوم في بروتوكول Lumine 2: ' + raw);
      return key;
    });
  }

  function parseOutput(raw) {
    if (typeof raw !== 'string' || !raw.trim()) throw new TypeError('استجابة Lumine 2 فارغة');
    if (raw.split(START).length !== 2 || raw.split(END).length !== 2) {
      throw new Error('يجب أن تحتوي الاستجابة على كتلة أفعال واحدة مكتملة');
    }
    const [before, afterStart] = raw.split(START);
    const [body, trailing] = afterStart.split(END);
    if (trailing.trim()) throw new Error('يوجد نص غير مسموح بعد كتلة الأفعال');
    const parts = body.split(SEP);
    if (parts.length < 2 || parts.length > 7) {
      throw new Error('يجب أن تحتوي كتلة Lumine 2 على حركة فأرة و1 إلى 6 شرائح مفاتيح');
    }
    const mouse = parts[0].trim().split(/\s+/);
    if (mouse.length !== 3 || mouse.some(value => !/^[+-]?\d+$/.test(value))) {
      throw new Error('حركة الفأرة يجب أن تتكون من dx وdy وwheel كأعداد صحيحة');
    }
    const [dx, dy, wheel] = mouse.map(Number);
    if (![dx, dy, wheel].every(Number.isSafeInteger) ||
        Math.abs(dx) > MAX_MOUSE_DELTA || Math.abs(dy) > MAX_MOUSE_DELTA ||
        Math.abs(wheel) > MAX_WHEEL_DELTA) {
      throw new RangeError('حركة الفأرة تتجاوز حدود بروتوكول Lumine 2');
    }
    const keySlices = parts.slice(1).map(parseKeys);
    const suppliedSliceCount = keySlices.length;
    while (keySlices.length < 6) keySlices.push([]);
    const xSlices = splitEvenly(dx, 6);
    const ySlices = splitEvenly(dy, 6);
    const wheelSlices = splitEvenly(wheel, suppliedSliceCount).concat(
      Array(6 - suppliedSliceCount).fill(0)
    );
    const slices = keySlices.map((keys, index) => ({
      index,
      durationMs: 33,
      mouse: { dx: xSlices[index], dy: ySlices[index], wheel: wheelSlices[index] },
      keys
    }));
    return {
      thought: before.replace(/<think>[\s\S]*?<\/think>/g, '')
        .replace(/<\|thought_start\|>|<\|thought_end\|>|<\|im_start\|>/g, '').trim(),
      total: { dx, dy, wheel },
      slices
    };
  }

  // Conservative mapping for the standard Genshin PC bindings to named
  // Android controls. The caller must still require explicit arming and a
  // completed on-device calibration before dispatching any returned action.
  const KEY_TO_BUTTON = Object.freeze({
    space: 'jump',
    e: 'skill',
    q: 'burst',
    f: 'interact',
    lb: 'attack',
    rb: 'dash'
  });

  function toAndroidActions(parsed, options = {}) {
    if (!parsed || !Array.isArray(parsed.slices) || parsed.slices.length !== 6 ||
        !parsed.slices.every(slice => slice && Array.isArray(slice.keys) &&
          slice.keys.every(key => typeof key === 'string'))) {
      throw new TypeError('نتيجة بروتوكول Lumine 2 غير صالحة');
    }
    const mouseSensitivity = options.mouseSensitivity === undefined ? 400 : options.mouseSensitivity;
    if (!Number.isFinite(mouseSensitivity) || mouseSensitivity < 50 || mouseSensitivity > 2000) {
      throw new RangeError('حساسية تحويل الكاميرا يجب أن تكون بين 50 و2000');
    }
    const allKeys = new Set(parsed.slices.flatMap(slice => slice.keys.map(key => key.toLowerCase())));
    const allowed = new Set(['w','a','s','d', ...Object.keys(KEY_TO_BUTTON)]);
    const unsupported = [...allKeys].filter(key => !allowed.has(key));
    if (unsupported.length) {
      return { supported: false, reason: 'unsupported_pc_keys', unsupported, actions: [], source: parsed };
    }
    if (parsed.total && parsed.total.wheel !== 0) {
      return { supported: false, reason: 'unsupported_mouse_wheel', unsupported: [], actions: [], source: parsed };
    }

    const actions = [];
    const movementKeys = new Set(['w','a','s','d']);
    const directionalSlices = parsed.slices.map(slice => {
      const keys = new Set(slice.keys.map(key => key.toLowerCase()));
      if ((keys.has('a') && keys.has('d')) || (keys.has('w') && keys.has('s'))) return null;
      const x = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      const y = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
      return { x, y };
    });
    if (directionalSlices.some(value => value === null)) {
      return { supported: false, reason: 'conflicting_movement_keys', unsupported: [], actions: [], source: parsed };
    }

    let previousVector = '0,0';
    for (let i = 0; i < directionalSlices.length; i++) {
      const vector = directionalSlices[i];
      const key = vector.x + ',' + vector.y;
      if (key !== previousVector && (vector.x !== 0 || vector.y !== 0)) {
        actions.push({ type: 'move_vector', x: vector.x, y: vector.y, sourceSlice: i });
      }
      previousVector = key;
    }

    const pressed = new Set();
    for (let i = 0; i < parsed.slices.length; i++) {
      const keys = new Set(parsed.slices[i].keys.map(key => key.toLowerCase()));
      for (const [key, button] of Object.entries(KEY_TO_BUTTON)) {
        if (keys.has(key) && !pressed.has(key)) {
          actions.push({ type: 'tap_button', button, sourceSlice: i });
        }
        if (!keys.has(key)) pressed.delete(key);
        else pressed.add(key);
      }
    }

    const dx = parsed.total && parsed.total.dx;
    const dy = parsed.total && parsed.total.dy;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
      throw new TypeError('إجمالي حركة الفأرة غير صالح');
    }
    const cameraX = dx / mouseSensitivity;
    const cameraY = dy / mouseSensitivity;
    if (Math.hypot(cameraX, cameraY) > 1.001) {
      return { supported: false, reason: 'mouse_delta_exceeds_calibrated_range', unsupported: [], actions: [], source: parsed };
    }
    if (cameraX !== 0 || cameraY !== 0) {
      actions.push({ type: 'camera_drag', dx: cameraX, dy: cameraY, durationMs: 200 });
    }
    return {
      supported: true,
      reason: null,
      actions: actions.map(({ sourceSlice, ...action }) => action),
      source: parsed
    };
  }

  return { parseOutput, toAndroidActions, splitEvenly };
});
