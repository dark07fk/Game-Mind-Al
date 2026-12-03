'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLumine2Client } = require('../core/lumine2-client');

const frame = 'data:image/jpeg;base64,AA==';
const systemPrompt = 'Mode: <thinking_mode>\nTask: <instruction>';

function setup(postChatCompletion) {
  const calls = [];
  const client = createLumine2Client({
    model: 'lumine-test',
    systemPrompt,
    transport: {
      postChatCompletion: async payload => {
        calls.push(payload);
        return postChatCompletion ? postChatCompletion(payload) :
          { choices: [{ message: { content: '<|action_start|>0 0 0<|action_sep|><|action_end|>' } }] };
      },
      resetSession: async () => { calls.push('reset'); }
    }
  });
  return { client, calls };
}

test('sends one system prompt and one image frame using the OpenAI chat shape', async () => {
  const { client, calls } = setup();
  const reply = await client.analyzeFrame({ imageDataUrl: frame, instruction: 'Play safely' });
  assert.match(reply, /<\|action_start\|>/);
  assert.equal(calls[0].model, 'lumine-test');
  assert.equal(calls[0].messages.length, 2);
  assert.match(calls[0].messages[0].content, /Adaptive Thinking/);
  assert.match(calls[0].messages[0].content, /Play safely/);
  assert.equal(calls[0].messages[1].content[1].image_url.url, frame);
});

test('rejects invalid frame and empty instruction before transport', async () => {
  const { client, calls } = setup();
  await assert.rejects(client.analyzeFrame({ imageDataUrl: 'file:///screen.png', instruction: 'play' }), /data URL/);
  await assert.rejects(client.analyzeFrame({ imageDataUrl: frame, instruction: ' ' }), /تعليمات اللعبة/);
  assert.equal(calls.length, 0);
});

test('rejects overlapping requests while the first request is pending', async () => {
  let release;
  const { client } = setup(() => new Promise(resolve => { release = resolve; }));
  const first = client.analyzeFrame({ imageDataUrl: frame, instruction: 'play' });
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(client.analyzeFrame({ imageDataUrl: frame, instruction: 'play' }), error => error.code === 'LUMINE2_BUSY');
  release({ choices: [{ message: { content: 'ok' } }] });
  await first;
});

test('stop blocks requests and reset re-enables the client', async () => {
  const { client, calls } = setup();
  client.stop();
  await assert.rejects(client.analyzeFrame({ imageDataUrl: frame, instruction: 'play' }), /متوقف/);
  await client.reset();
  assert.equal(calls[0], 'reset');
  assert.equal(await client.analyzeFrame({ imageDataUrl: frame, instruction: 'play' }), '<|action_start|>0 0 0<|action_sep|><|action_end|>');
});
