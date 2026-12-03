'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameMindAgentRuntime, parsePlan } = require('../core/game-agent-runtime');
const touchActions = require('../core/genshin-touch-actions');

const calibration = { orientation:'landscape', controls:{attack:{x:0.9,y:0.7},skill:{x:0.82,y:0.56},burst:{x:0.9,y:0.48},jump:{x:0.72,y:0.72},interact:{x:0.5,y:0.5},dash:{x:0.77,y:0.68}}, zones:{movement:{left:0.03,top:0.52,right:0.3,bottom:0.96},camera:{left:0.34,top:0.08,right:0.95,bottom:0.92}} };
function makeProvider({ plan = '{"type":"tap_button","button":"attack"}', accepted = true } = {}) {
  const actions = [];
  return {
    actions,
    getLatestFrameDataUrl: () => 'data:image/jpeg;base64,ZmFrZQ==',
    recognizeLatestFrame: async () => ({
      text: 'PLAY',
      script: 'latin',
      lines: [{
        text: 'PLAY',
        normalizedBox: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 }
      }]
    }),
    generateText: async () => plan,
    executeGameAction: action => {
      actions.push(action);
      return accepted;
    }
  };
}

test('parses JSON plans including fenced model output', () => {
  assert.deepEqual(parsePlan('```json\n{"type":"wait","durationMs":300}\n```'), {
    type: 'wait',
    durationMs: 300
  });
});

test('connects OCR, model planning and a validated tap', async () => {
  const provider = makeProvider();
  const runtime = createGameMindAgentRuntime({ provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true, maxActionsPerSession: 1 });
  const result = await runtime.start();
  assert.equal(result.state, 'stopped');
  assert.equal(result.reason, 'action_limit');
  assert.deepEqual(provider.actions, [{ type: 'tap', x: 0.9, y: 0.7 }]);
});

test('rejects a tap outside every recognized OCR box', async () => {
  const provider = makeProvider({ plan: '{"type":"move_vector","x":4,"y":0}' });
  const runtime = createGameMindAgentRuntime({ provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /غير صالحة/);
  assert.equal(provider.actions.length, 0);
});

test('does not continue if Android refuses to dispatch the selected-game action', async () => {
  const provider = makeProvider({ accepted: false });
  const runtime = createGameMindAgentRuntime({ provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true, maxActionsPerSession: 1 });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /رفض محول اللمس/);
});

test('stops safely when no current screen frame exists', async () => {
  const provider = makeProvider();
  provider.getLatestFrameDataUrl = () => null;
  const runtime = createGameMindAgentRuntime({ provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /لا توجد صورة شاشة/);
});

test('refuses calibrated input when the explicit arming gate is closed', async () => {
  const provider = makeProvider();
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>false
  });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /غير صالحة/);
  assert.equal(provider.actions.length, 0);
});

test('refuses to dispatch when calibration is missing', async () => {
  const provider = makeProvider();
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>null, isInputArmed:()=>true, maxActionsPerSession:1
  });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.equal(provider.actions.length, 0);
});

test('routes movement vectors through the calibrated joystick zone', async () => {
  const provider = makeProvider({ plan: '{"type":"move_vector","x":1,"y":0}' });
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true,
    maxActionsPerSession:1
  });
  const result = await runtime.start();
  assert.equal(result.reason, 'action_limit');
  assert.equal(provider.actions.length, 1);
  assert.equal(provider.actions[0].type, 'swipe');
  assert.ok(provider.actions[0].startX >= calibration.zones.movement.left);
  assert.ok(provider.actions[0].endX <= calibration.zones.movement.right);
});
