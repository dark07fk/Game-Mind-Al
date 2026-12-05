'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createToolRegistry, RISK } = require('../core/tool-registry');

function makeTool(run = async input => input, permission = RISK.CONTROL) {
  return { id: 'screen.accessibility.click', name: 'نقر عنصر ظاهر', description: 'نقر عنصر واحد مطابق', permission, run };
}

test('لا يسمح باستدعاء أداة التحكم قبل موافقة صريحة', async () => {
  const registry = createToolRegistry();
  registry.register(makeTool());
  await assert.rejects(
    registry.invoke('screen.accessibility.click', { label: 'متابعة' }),
    /موافقة المستخدم/
  );
  assert.equal(registry.grant('screen.accessibility.click', false), false);
  assert.equal(registry.grant('screen.accessibility.click', true), true);
  assert.deepEqual(
    await registry.invoke('screen.accessibility.click', { label: 'متابعة' }),
    { label: 'متابعة' }
  );
});

test('يسجل منح الصلاحية وسحبها ويرفض التنفيذ بعد السحب', async () => {
  const events = [];
  const registry = createToolRegistry({ onAudit: event => events.push(event) });
  registry.register(makeTool());
  assert.equal(registry.grant('screen.accessibility.click', true), true);
  assert.equal(registry.revoke('screen.accessibility.click'), true);
  await assert.rejects(
    registry.invoke('screen.accessibility.click', {}),
    /موافقة المستخدم/
  );
  assert.deepEqual(events.map(event => event.event), ['registered', 'granted', 'revoked']);
});

test('يمنع تشغيل نسختين متزامنتين من أداة التحكم نفسها', async () => {
  let release;
  let calls = 0;
  const registry = createToolRegistry();
  registry.register(makeTool(() => {
    calls += 1;
    return new Promise(resolve => { release = resolve; });
  }));
  registry.grant('screen.accessibility.click', true);

  const pending = registry.invoke('screen.accessibility.click', {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registry.list()[0].busy, true);
  await assert.rejects(
    registry.invoke('screen.accessibility.click', {}),
    /قيد التنفيذ/
  );
  assert.equal(calls, 1);
  release('done');
  assert.equal(await pending, 'done');
  assert.equal(registry.list()[0].busy, false);
});

test('يفك قفل الانشغال حتى عند فشل الأداة', async () => {
  const registry = createToolRegistry();
  registry.register(makeTool(async () => { throw new Error('native bridge failed'); }));
  registry.grant('screen.accessibility.click', true);

  await assert.rejects(registry.invoke('screen.accessibility.click', {}), /native bridge failed/);
  assert.equal(registry.list()[0].busy, false);
});

test('يرفض تعريف الأداة غير المكتمل والمعرفات المكررة', () => {
  const registry = createToolRegistry();
  assert.throws(() => registry.register({ id: 'bad id', name: 'x', permission: RISK.READ, run() {} }));
  registry.register(makeTool());
  assert.throws(() => registry.register(makeTool()), /مسجلة بالفعل/);
});
