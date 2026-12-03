'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHttpTransport } = require('../core/lumine2-http-transport');

const ok = data => ({ ok: true, status: 200, json: async () => data });

test('requires HTTPS and a base URL without embedded credentials or API paths', () => {
  assert.throws(() => createHttpTransport({ baseUrl: 'http://example.com' }), /HTTPS/);
  assert.throws(() => createHttpTransport({ baseUrl: 'https://user:pass@example.com' }), /HTTPS/);
  assert.throws(() => createHttpTransport({ baseUrl: 'https://example.com/v1' }), /المسار/);
});

test('posts OpenAI chat payload without cookies and validates response', async () => {
  let request;
  const transport = createHttpTransport({
    baseUrl: 'https://agent.example/',
    token: 'test-token',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return ok({ choices: [{ message: { content: 'action' } }] });
    }
  });
  const payload = { model: 'test', messages: [] };
  const result = await transport.postChatCompletion(payload);
  assert.equal(result.choices[0].message.content, 'action');
  assert.equal(request.url, 'https://agent.example/v1/chat/completions');
  assert.equal(request.options.credentials, 'omit');
  assert.equal(request.options.headers.Authorization, 'Bearer test-token');
  assert.equal(JSON.parse(request.options.body).model, 'test');
});

test('reports server busy distinctly and rejects malformed response', async () => {
  const busy = createHttpTransport({
    baseUrl: 'https://agent.example',
    fetchImpl: async () => ({ ok: false, status: 409 })
  });
  await assert.rejects(busy.postChatCompletion({}), error => error.code === 'LUMINE2_SERVER_BUSY');
  const malformed = createHttpTransport({
    baseUrl: 'https://agent.example',
    fetchImpl: async () => ok({ choices: [] })
  });
  await assert.rejects(malformed.postChatCompletion({}), /لا تطابق/);
});

test('reset uses the documented session endpoint and stop blocks later requests', async () => {
  const urls = [];
  const transport = createHttpTransport({
    baseUrl: 'https://agent.example',
    fetchImpl: async url => { urls.push(url); return ok({}); }
  });
  await transport.resetSession();
  assert.deepEqual(urls, ['https://agent.example/reset']);
  transport.stop();
  await assert.rejects(transport.resetSession(), /متوقف/);
});
