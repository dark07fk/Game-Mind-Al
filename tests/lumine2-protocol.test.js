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

test('maps supported Genshin PC bindings to named mobile controls', () => {
  const parsed = parseOutput('<|action_start|>0 0 0<|action_sep|>W LB<|action_sep|>W<|action_sep|>E<|action_sep|>Space<|action_sep|>F<|action_sep|>Q<|action_end|>');
  const mapped = toAndroidActions(parsed);
  assert.equal(mapped.supported, true);
  assert.deepEqual(mapped.actions, [
    { type: 'move_vector', x: 0, y: -1 },
    { type: 'tap_button', button: 'attack' },
    { type: 'tap_button', button: 'skill' },
    { type: 'tap_button', button: 'jump' },
    { type: 'tap_button', button: 'interact' },
    { type: 'tap_button', button: 'burst' }
  ]);
});

test('maps mouse movement to a bounded calibrated camera gesture', () => {
  const parsed = parseOutput('<|action_start|>80 -40 0<|action_sep|><|action_end|>');
  const mapped = toAndroidActions(parsed, { mouseSensitivity: 400 });
  assert.equal(mapped.supported, true);
  assert.deepEqual(mapped.actions, [
    { type: 'camera_drag', dx: 0.2, dy: -0.1, durationMs: 200 }
  ]);
});

test('rejects unsupported keys, opposing directions, wheel input, and excessive camera deltas', () => {
  const unknown = parseOutput('<|action_start|>0 0 0<|action_sep|>Ctrl<|action_end|>');
  assert.equal(toAndroidActions(unknown).reason, 'unsupported_pc_keys');
  const opposing = parseOutput('<|action_start|>0 0 0<|action_sep|>W S<|action_end|>');
  assert.equal(toAndroidActions(opposing).reason, 'conflicting_movement_keys');
  const wheel = parseOutput('<|action_start|>0 0 1<|action_sep|><|action_end|>');
  assert.equal(toAndroidActions(wheel).reason, 'unsupported_mouse_wheel');
  const excessive = parseOutput('<|action_start|>1000 0 0<|action_sep|><|action_end|>');
  assert.equal(toAndroidActions(excessive).reason, 'mouse_delta_exceeds_calibrated_range');
});

test('rejects invalid mouse sensitivity configuration', () => {
  const parsed = parseOutput('<|action_start|>0 0 0<|action_sep|>W<|action_end|>');
  assert.throws(() => toAndroidActions(parsed, { mouseSensitivity: 1 }), /حساسية/);
});

test('splits signed totals exactly across six slices', () => {
  assert.deepEqual(splitEvenly(-5, 6), [-1, -1, -1, -1, -1, 0]);
});
