'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseOutput, toAndroidActions, splitEvenly } = require('../core/lumine2-protocol');

test('parses a six-slice Lumine 2 action block and preserves totals', () => {
  const parsed = parseOutput('<|thought_start|>move<|thought_end|><|action_start|>11 -5 2<|action_sep|>W LB<|action_sep|>W<|action_sep|><|action_sep|>Space<|action_sep|>F<|action_end|>');
  assert.equal(parsed.slices.length, 6);
  assert.equal(parsed.slices[0].durationMs, 33);
  assert.deepEqual(parsed.total, { dx: 11, dy: -5, wheel: 2 });
  assert.equal(parsed.slices.reduce((sum, slice) => sum + slice.mouse.dx, 0), 11);
  assert.equal(parsed.slices.reduce((sum, slice) => sum + slice.mouse.dy, 0), -5);
  assert.equal(parsed.slices.reduce((sum, slice) => sum + slice.mouse.wheel, 0), 2);
  assert.deepEqual(parsed.slices[0].keys, ['W', 'LB']);
});

test('pads omitted keyboard slices while retaining mouse movement', () => {
  const parsed = parseOutput('<|action_start|>6 0 0<|action_sep|>A<|action_end|>');
  assert.equal(parsed.slices.length, 6);
  assert.deepEqual(parsed.slices.map(slice => slice.keys), [['A'], [], [], [], [], []]);
  assert.equal(parsed.slices.reduce((sum, slice) => sum + slice.mouse.dx, 0), 6);
});

test('rejects incomplete blocks, unknown keys, and unsafe movement values', () => {
  assert.throws(() => parseOutput('<|action_start|>0 0 0<|action_sep|>W'), /مكتملة/);
  assert.throws(() => parseOutput('<|action_start|>0 0 0<|action_sep|>UNKNOWN<|action_end|>'), /مفتاح غير مدعوم/);
  assert.throws(() => parseOutput('<|action_start|>10001 0 0<|action_sep|>W<|action_end|>'), /تتجاوز/);
  assert.throws(() => parseOutput('<|action_start|>0 0 0<|action_sep|>W<|action_sep|>A<|action_sep|>S<|action_sep|>D<|action_sep|>Q<|action_sep|>E<|action_sep|>F<|action_end|>'), /1 إلى 6/);
});

test('rejects desktop keyboard keys rather than guessing Android taps', () => {
  const parsed = parseOutput('<|action_start|>0 0 0<|action_sep|>W LB<|action_sep|>E<|action_sep|>Space<|action_sep|>F<|action_sep|>Q<|action_sep|><|action_end|>');
  const mapped = toAndroidActions(parsed);
  assert.equal(mapped.supported, false);
  assert.equal(mapped.reason, 'desktop_keys_have_no_verified_android_touch_mapping');
  assert.deepEqual(mapped.actions, []);
});

test('rejects relative mouse motion rather than guessing camera touch gestures', () => {
  const parsed = parseOutput('<|action_start|>80 -40 0<|action_sep|><|action_end|>');
  const mapped = toAndroidActions(parsed);
  assert.equal(mapped.supported, false);
  assert.equal(mapped.reason, 'relative_mouse_motion_has_no_verified_android_touch_mapping');
  assert.deepEqual(mapped.actions, []);
});

test('allows only an empty desktop action as a short observation wait', () => {
  const parsed = parseOutput('<|action_start|>0 0 0<|action_sep|><|action_end|>');
  const mapped = toAndroidActions(parsed);
  assert.equal(mapped.supported, true);
  assert.deepEqual(mapped.actions, [{ type: 'wait', durationMs: 198 }]);
});

test('rejects wheel input and malformed parsed data', () => {
  const wheel = parseOutput('<|action_start|>0 0 1<|action_sep|><|action_end|>');
  assert.equal(toAndroidActions(wheel).reason, 'unsupported_mouse_wheel');
  assert.throws(() => toAndroidActions({ slices: [] }), /غير صالحة/);
});

test('splits signed totals exactly across six slices', () => {
  assert.deepEqual(splitEvenly(-5, 6), [-1, -1, -1, -1, -1, 0]);
});
