'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GameMindEngine, STORAGE_VERSION } = require('../core/game-mind-core');

function createMemoryStorage(seed = null) {
  const data = new Map();
  if (seed !== null) data.set('game-mind-state-v1', seed);
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, value),
    data
  };
}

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

test('persists game experience locally and restores it in a new engine', () => {
  const storage = createMemoryStorage();
  const first = new GameMindEngine({ storage });
  first.addGame({ id: 'genshin', name: 'Genshin Impact' });
  first.recordSession('genshin', { date: '2026-12-06T10:00:00Z', metrics: { score: 42 }, note: 'وصل إلى المرحلة التالية' });
  const envelope = JSON.parse(storage.getItem('game-mind-state-v1'));
  assert.equal(envelope.version, STORAGE_VERSION);
  const restored = new GameMindEngine({ storage });
  assert.equal(restored.getGame('genshin').sessions[0].metrics.score, 42);
  assert.equal(restored.getPersistenceStatus().status, 'loaded');
});

test('rolls back in-memory changes when local persistence fails', () => {
  const storage = {
    getItem: () => null,
    setItem: () => { throw new Error('storage full'); }
  };
  const engine = new GameMindEngine({ storage });
  assert.throws(() => engine.addGame({ id: 'a', name: 'Game A' }), /storage full/);
  assert.equal(engine.getGame('a'), null);
  assert.equal(engine.getPersistenceStatus().status, 'save-error');
});

test('does not crash on a corrupt local save and reports its state', () => {
  const storage = createMemoryStorage('{not-json');
  const engine = new GameMindEngine({ storage });
  assert.equal(engine.listGames().length, 0);
  assert.equal(engine.getPersistenceStatus().status, 'load-error');
});

test('rejects malformed experience entries during restore', () => {
  const engine = new GameMindEngine();
  assert.throws(() => engine.importState([{ id: 'a', name: 'A', sessions: [{ id: 4, metrics: {} }], proposals: [] }]), /سجل خبرة تالف/);
});

test('migrates the previous raw-array save format without losing sessions', () => {
  const legacy = JSON.stringify([{
    id: 'legacy', name: 'Legacy Game',
    sessions: [{ id: 'session-1', date: '2026-12-05T00:00:00.000Z', metrics: { score: 9 }, note: '' }],
    proposals: []
  }]);
  const storage = createMemoryStorage(legacy);
  const engine = new GameMindEngine({ storage });
  assert.equal(engine.getGame('legacy').sessions[0].metrics.score, 9);
  assert.equal(engine.getPersistenceStatus().status, 'migrated');
  assert.equal(JSON.parse(storage.getItem('game-mind-state-v1')).version, STORAGE_VERSION);
});
