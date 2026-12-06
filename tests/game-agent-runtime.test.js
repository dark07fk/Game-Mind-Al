'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameMindAgentRuntime, parsePlan } = require('../core/game-agent-runtime');
const touchActions = require('../core/genshin-touch-actions');

const calibration = { orientation:'landscape', controls:{attack:{x:0.9,y:0.7},skill:{x:0.82,y:0.56},burst:{x:0.9,y:0.48},jump:{x:0.72,y:0.72},interact:{x:0.5,y:0.5},dash:{x:0.77,y:0.68}}, zones:{movement:{left:0.03,top:0.52,right:0.3,bottom:0.96},camera:{left:0.34,top:0.08,right:0.95,bottom:0.92}} };
function makeProvider({ plan = '{"type":"tap_button","button":"interact"}', accepted = true } = {}) {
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
    analyzeLatestFrame: async () => 'تظهر واجهة اللعبة وأيقوناتها بوضوح',
    executeGameAction: action => {
      actions.push(action);
      return accepted;
    }
  };
}

test('retries observation when the screen changes during OCR and returns a matching frame', async () => {
  const provider = makeProvider();
  const frames = [
    'data:image/jpeg;base64,first',
    'data:image/jpeg;base64,second',
    'data:image/jpeg;base64,second',
    'data:image/jpeg;base64,second'
  ];
  let reads = 0;
  let recognitions = 0;
  provider.getLatestFrameDataUrl = () => frames[reads++] || frames[frames.length - 1];
  provider.recognizeLatestFrame = async () => {
    recognitions += 1;
    return { text: 'PLAY', script: 'latin', lines: [] };
  };
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>false
  });
  const observation = await runtime.getAdapter().observe();
  assert.equal(observation.frame, 'data:image/jpeg;base64,second');
  assert.equal(recognitions, 2);
});

test('rejects an observation if the screen keeps changing during OCR', async () => {
  const provider = makeProvider();
  let frame = 0;
  provider.getLatestFrameDataUrl = () => `data:image/jpeg;base64,frame-${++frame}`;
  provider.recognizeLatestFrame = async () => ({
    text: 'PLAY', script: 'latin', lines: []
  });
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>false
  });
  await assert.rejects(
    runtime.getAdapter().observe(),
    /تغيرت الشاشة أثناء تحليل OCR/
  );
});

test('combines OCR and multimodal vision only when enabled and keeps one matching frame', async () => {
  const provider = makeProvider();
  const frames = [
    'data:image/jpeg;base64,frame-a',
    'data:image/jpeg;base64,frame-a',
    'data:image/jpeg;base64,frame-b',
    'data:image/jpeg;base64,frame-b',
    'data:image/jpeg;base64,frame-b',
    'data:image/jpeg;base64,frame-b'
  ];
  let reads = 0;
  let ocrCalls = 0;
  let visionCalls = 0;
  provider.getLatestFrameDataUrl = () => frames[reads++] || frames[frames.length - 1];
  provider.recognizeLatestFrame = async () => { ocrCalls += 1; return {
    text: 'PLAY', script: 'latin', lines: []
  }; };
  provider.analyzeLatestFrame = async () => {
    visionCalls += 1;
    return 'تظهر أيقونة القائمة في أعلى الشاشة';
  };
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration,
    isInputArmed:()=>false, useVision:true
  });
  const observation = await runtime.getAdapter().observe();
  const perception = await runtime.getAdapter().perceive(observation);
  assert.equal(observation.frame, 'data:image/jpeg;base64,frame-b');
  assert.equal(perception.text, 'PLAY');
  assert.equal(perception.visual, 'تظهر أيقونة القائمة في أعلى الشاشة');
  assert.equal(ocrCalls, 2);
  assert.equal(visionCalls, 2);
});

test('reads the explicit vision toggle for each new observation', async () => {
  const provider = makeProvider();
  let enabled = false;
  let visionCalls = 0;
  provider.analyzeLatestFrame = async () => {
    visionCalls += 1;
    return 'وصف مرئي محلي';
  };
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration,
    isInputArmed:()=>false, useVision:()=>enabled
  });
  const first = await runtime.getAdapter().observe();
  assert.equal(first.vision, '');
  enabled = true;
  const second = await runtime.getAdapter().observe();
  assert.equal(second.vision, 'وصف مرئي محلي');
  assert.equal(visionCalls, 1);
});

test('fails closed when multimodal vision is requested but unavailable', async () => {
  const provider = makeProvider();
  delete provider.analyzeLatestFrame;
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration,
    isInputArmed:()=>false, useVision:true
  });
  await assert.rejects(
    runtime.getAdapter().observe(),
    /تحليل الرؤية متعدد الوسائط غير متاح/
  );
});

test('parses JSON plans including fenced model output', () => {
  assert.deepEqual(parsePlan('```json\n{"type":"wait","durationMs":300}\n```'), {
    type: 'wait',
    durationMs: 300
  });
});

test('allows a calibrated interact tap only when OCR finds a visible choice', async () => {
  const provider = makeProvider();
  const runtime = createGameMindAgentRuntime({ provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true, maxActionsPerSession: 1 });
  const result = await runtime.start();
  assert.equal(result.state, 'stopped');
  assert.equal(result.reason, 'action_limit');
  assert.deepEqual(provider.actions, [{ type: 'tap', x: 0.5, y: 0.5 }]);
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

test('blocks movement vectors until multimodal visual perception is connected', async () => {
  const provider = makeProvider({ plan: '{"type":"move_vector","x":1,"y":0}' });
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true,
    maxActionsPerSession:1
  });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.equal(provider.actions.length, 0);
});

test('blocks combat buttons when OCR-only perception cannot verify the scene', async () => {
  const provider = makeProvider({ plan: '{"type":"tap_button","button":"attack"}' });
  const runtime = createGameMindAgentRuntime({
    provider, touchActions, getCalibration:()=>calibration, isInputArmed:()=>true
  });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.equal(provider.actions.length, 0);
});

test('exposes the active Genshin pipeline through the generic adapter contract', () => {
  const runtime = createGameMindAgentRuntime({
    provider: makeProvider(), touchActions,
    getCalibration:()=>calibration, isInputArmed:()=>false
  });
  const adapter = runtime.getAdapter();
  for (const method of ['observe','perceive','plan','validateAction','execute']) {
    assert.equal(typeof adapter[method], 'function');
  }
  assert.equal(Object.isFrozen(adapter), true);
});
