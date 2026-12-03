'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameMindAgentRuntime, parsePlan } = require('../core/game-agent-runtime');

function makeProvider({ plan = '{"type":"tap","x":0.5,"y":0.5}', accepted = true } = {}) {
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
  const runtime = createGameMindAgentRuntime({ provider, maxActionsPerSession: 1 });
  const result = await runtime.start();
  assert.equal(result.state, 'stopped');
  assert.equal(result.reason, 'action_limit');
  assert.deepEqual(provider.actions, [{ type: 'tap', x: 0.5, y: 0.5 }]);
});

test('rejects a tap outside every recognized OCR box', async () => {
  const provider = makeProvider({ plan: '{"type":"tap","x":0.95,"y":0.95}' });
  const runtime = createGameMindAgentRuntime({ provider });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /غير صالحة/);
  assert.equal(provider.actions.length, 0);
});

test('does not continue if Android refuses to dispatch the selected-game action', async () => {
  const provider = makeProvider({ accepted: false });
  const runtime = createGameMindAgentRuntime({ provider, maxActionsPerSession: 1 });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /رفض Android/);
});

test('stops safely when no current screen frame exists', async () => {
  const provider = makeProvider();
  provider.getLatestFrameDataUrl = () => null;
  const runtime = createGameMindAgentRuntime({ provider });
  const result = await runtime.start();
  assert.equal(result.state, 'error');
  assert.match(result.reason, /لا توجد صورة شاشة/);
});
