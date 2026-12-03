'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GameMindEngine } = require('../core/game-mind-core');

test('keeps game profiles isolated', () => {
  const engine = new GameMindEngine();
  engine.addGame({ id: 'a', name: 'Game A' });
  engine.addGame({ id: 'b', name: 'Game B' });
  engine.recordSession('a', { date: '2026-12-03', metrics: { wins: 2 } });
  assert.equal(engine.getGame('b').sessions.length, 0);
});

test('evaluates recorded metrics and trend', () => {
  const engine = new GameMindEngine();
  engine.addGame({ id: 'a', name: 'Game A' });
  engine.recordSession('a', { date: '2026-12-01', metrics: { score: 10 } });
  engine.recordSession('a', { date: '2026-12-02', metrics: { score: 15 } });
  assert.deepEqual(engine.evaluate('a', 'score'), {
    gameId: 'a', metric: 'score', sampleCount: 2, latest: 15, average: 12.5, trend: 'increasing'
  });
});

test('requires explicit approval before a proposal changes state', () => {
  const engine = new GameMindEngine();
  engine.addGame({ id: 'a', name: 'Game A' });
  const proposal = engine.proposeImprovement('a', {
    title: 'Try a new route', reason: 'Recent runs were slower', change: { route: 'B' }
  });
  assert.equal(engine.getGame('a').proposals[0].status, 'pending');
  assert.equal(engine.decideProposal('a', proposal.id, 'approve').status, 'approved');
  assert.throws(() => engine.decideProposal('a', proposal.id, 'reject'), /مسبقاً/);
});

test('rejects invalid sessions and unknown games', () => {
  const engine = new GameMindEngine();
  assert.throws(() => engine.recordSession('missing', {}), /غير مسجلة/);
  engine.addGame({ id: 'a', name: 'Game A' });
  assert.throws(() => engine.recordSession('a', { date: 'not-a-date' }), /غير صالح/);
});


test('exports and restores saved game profiles', () => {
  const original = new GameMindEngine();
  original.addGame({ id: 'persisted', name: 'Saved Game' });
  original.recordSession('persisted', { date: '2026-12-03', metrics: { level: 4 } });
  const restored = new GameMindEngine();
  restored.importState(original.exportState());
  assert.equal(restored.getGame('persisted').sessions[0].metrics.level, 4);
});

test('rejects malformed or duplicate imported profiles', () => {
  const engine = new GameMindEngine();
  assert.throws(() => engine.importState([{ id: 'x', name: 'X', sessions: [], proposals: [] }, { id: 'x', name: 'X', sessions: [], proposals: [] }]));
});
