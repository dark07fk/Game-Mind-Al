'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GameMindEngine } = require('../core/game-mind-core');
const { createAiAdapter, extractJson, validateProposal } = require('../core/ai-adapter');

test('parses a JSON response wrapped in a code fence', () => {
  assert.deepEqual(extractJson('```json\n{"title":"خطة","reason":"تحسن الأداء","change":{"goal":"review"}}\n```'), {
    title: 'خطة', reason: 'تحسن الأداء', change: { goal: 'review' }
  });
});

test('validates required proposal fields', () => {
  assert.throws(() => validateProposal({ title: '', reason: 'سبب', change: {} }), /عنوان/);
  assert.throws(() => validateProposal({ title: 'عنوان', reason: 'سبب' }), /تفاصيل/);
});

test('stores model output as pending and never approves it automatically', async () => {
  const engine = new GameMindEngine();
  engine.addGame({ id: 'g1', name: 'Test Game' });
  let receivedPrompt = '';
  const adapter = createAiAdapter({
    engine,
    generateText: async prompt => {
      receivedPrompt = prompt;
      return JSON.stringify({ title: 'راجع المسار', reason: 'النتائج الأخيرة أبطأ', change: { action: 'review-route' } });
    }
  });
  const proposal = await adapter.createProposal({ gameId: 'g1', gameName: 'Test Game', context: { recentScores: [10, 8] } });
  assert.match(receivedPrompt, /Test Game/);
  assert.equal(proposal.status, 'pending');
  assert.equal(engine.getGame('g1').proposals[0].status, 'pending');
});

test('does not store invalid model output', async () => {
  const engine = new GameMindEngine();
  engine.addGame({ id: 'g1', name: 'Test Game' });
  const adapter = createAiAdapter({ engine, generateText: async () => 'not json' });
  await assert.rejects(() => adapter.createProposal({ gameId: 'g1', gameName: 'Test Game' }));
  assert.equal(engine.getGame('g1').proposals.length, 0);
});
