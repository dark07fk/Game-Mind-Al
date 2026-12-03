'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameAgent, validateActionShape, STATES } = require('../core/game-agent-core');

test('ينفذ حلقة الملاحظة والتخطيط والتنفيذ حتى يعلن المخطط اكتمال الهدف', async () => {
  let plans = 0;
  const executed = [];
  const agent = createGameAgent({
    observe: async () => ({ frame: 'sample' }),
    perceive: async observation => ({ visible: Boolean(observation.frame) }),
    plan: async () => (++plans <= 2 ? { type: 'tap', x: 0.5, y: 0.6 } : { done: true }),
    execute: async action => executed.push(action)
  });

  const result = await agent.start();
  assert.deepEqual(executed, [
    { type: 'tap', x: 0.5, y: 0.6 },
    { type: 'tap', x: 0.5, y: 0.6 }
  ]);
  assert.equal(result.state, STATES.STOPPED);
  assert.equal(result.reason, 'goal_reached');
  assert.equal(result.actionCount, 2);
});

test('يرفض الإحداثيات أو مدد الإيماءات خارج الحدود قبل التنفيذ', async () => {
  let executed = false;
  const agent = createGameAgent({
    observe: async () => ({}),
    perceive: async () => ({}),
    plan: async () => ({ type: 'tap', x: 1.2, y: 0.4 }),
    execute: async () => { executed = true; }
  });

  const result = await agent.start();
  assert.equal(executed, false);
  assert.equal(result.state, STATES.ERROR);
  assert.match(result.reason, /غير صالحة/);
  assert.equal(validateActionShape({ type: 'swipe', startX: 0, startY: 0, endX: 1, endY: 1, durationMs: 900 }, 1000), true);
  assert.equal(validateActionShape({ type: 'swipe', startX: 0, startY: 0, endX: 1, endY: 1, durationMs: 5000 }, 1000), false);
});

test('الإيقاف المؤقت يمنع تنفيذ الخطة حتى استئناف المستخدم', async () => {
  let releasePlan;
  let plans = 0;
  const executed = [];
  const agent = createGameAgent({
    observe: async () => ({}),
    perceive: async () => ({}),
    plan: async () => {
      plans += 1;
      if (plans === 1) return new Promise(resolve => { releasePlan = resolve; });
      return { done: true };
    },
    execute: async action => executed.push(action)
  });

  const completion = agent.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(agent.pause(), true);
  releasePlan({ type: 'tap', x: 0.2, y: 0.2 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(executed.length, 0);
  assert.equal(agent.getStatus().state, STATES.PAUSED);

  assert.equal(agent.resume(), true);
  const result = await completion;
  assert.equal(result.state, STATES.STOPPED);
  assert.equal(result.actionCount, 1);
  assert.equal(executed.length, 1);
});

test('حد الجلسة يوقف الوكيل تلقائياً', async () => {
  let executions = 0;
  const agent = createGameAgent({
    observe: async () => ({}),
    perceive: async () => ({}),
    plan: async () => ({ type: 'tap', x: 0.5, y: 0.5 }),
    execute: async () => { executions += 1; },
    maxActionsPerSession: 3
  });

  const result = await agent.start();
  assert.equal(executions, 3);
  assert.equal(result.reason, 'action_limit');
  assert.equal(result.state, STATES.STOPPED);
});
