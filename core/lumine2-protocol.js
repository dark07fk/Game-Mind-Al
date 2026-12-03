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

  // Lumine emits desktop keyboard and relative mouse events. These do not
  // encode Android touch intent (tap vs hold, joystick center, camera drag).
  // Refuse to guess; only an empty desktop-action slice is safe to represent
  // as a short observation wait. Touch execution requires a separately
  // validated, user-confirmed mapping layer.
  function toAndroidActions(parsed) {
    if (!parsed || !Array.isArray(parsed.slices) || parsed.slices.length !== 6 ||
        !parsed.slices.every(slice => slice && Array.isArray(slice.keys) &&
          slice.keys.every(key => typeof key === 'string'))) {
      throw new TypeError('نتيجة بروتوكول Lumine 2 غير صالحة');
    }
    const keys = [...new Set(parsed.slices.flatMap(slice => slice.keys))];
    if (keys.length) {
      return {
        supported: false,
        reason: 'desktop_keys_have_no_verified_android_touch_mapping',
        unsupported: keys,
        actions: [],
        source: parsed
      };
    }
    if (!parsed.total || !Number.isFinite(parsed.total.dx) ||
        !Number.isFinite(parsed.total.dy) || !Number.isFinite(parsed.total.wheel)) {
      throw new TypeError('إجمالي حركة Lumine 2 غير صالح');
    }
    if (parsed.total.dx !== 0 || parsed.total.dy !== 0) {
      return {
        supported: false,
        reason: 'relative_mouse_motion_has_no_verified_android_touch_mapping',
        unsupported: [],
        actions: [],
        source: parsed
      };
    }
    if (parsed.total.wheel !== 0) {
      return {
        supported: false,
        reason: 'unsupported_mouse_wheel',
        unsupported: [],
        actions: [],
        source: parsed
      };
    }
    return {
      supported: true,
      reason: null,
      actions: [{ type: 'wait', durationMs: 198 }],
      source: parsed
    };
  }

  return { parseOutput, toAndroidActions, splitEvenly };
});
