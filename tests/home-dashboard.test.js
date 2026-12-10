'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const home=(html.match(/<section id="homePage"[\s\S]*?<\/section>/)||[])[0]||'';

test('لوحة الرئيسية موجودة كصفحة البداية وتحتوي سبع بطاقات أقسام',()=>{
  assert.match(html,/<section id="homePage" class="page active">/);
  assert.equal((home.match(/class="home-tile(?:\s[^"]*)?"/g)||[]).length,7);
  for(const label of ['التحكم بالهاتف','الرؤية والتحليل','محولات الألعاب','إدارة الأدوات','مختبر التحديثات','الصوت العربي','استكشاف Genshin']){
    assert.ok(home.includes(label),`missing dashboard tile: ${label}`);
  }
});

test('كل اختصارات لوحة الرئيسية تشير إلى صفحات وأقسام موجودة',()=>{
  const routes=[...home.matchAll(/showPage\('([^']+)'\)/g)].map(match=>match[1]);
  assert.ok(routes.length>=6);
  for(const route of routes)assert.match(html,new RegExp(`id="${route}Page"`));
  const targets=[...home.matchAll(/getElementById\('([^']+)'\)/g)].map(match=>match[1]);
  for(const target of targets)assert.match(html,new RegExp(`id="${target}"`));
});

test('شريط التنقل يحتوي الرئيسية والألعاب والإحصائيات والمزيد',()=>{
  const nav=(html.match(/<nav class="bottom"[\s\S]*?<\/nav>/)||[])[0]||'';
  for(const page of ['home','games','progress','settings'])assert.match(nav,new RegExp(`data-page="${page}"`));
  assert.equal((nav.match(/class="nav(?: active)?"/g)||[]).length,5);
});

test('لوحة الرئيسية تستخدم أيقونات نصية ولا تتضمن صورة شخصية مضمّنة',()=>{
  assert.doesNotMatch(home,/<img\b/i);
  assert.doesNotMatch(home,/anime|waifu|girl/i);
});


test('اسم التطبيق موحد وفاحص ABI يعرض معماريات النظام وعملية التطبيق',()=>{
  const manifest=fs.readFileSync(path.join(__dirname,'..','android','app','src','main','AndroidManifest.xml'),'utf8');
  const bridge=fs.readFileSync(path.join(__dirname,'..','android','app','src','main','java','ai','gamemind','bridge','GameMindJsBridge.kt'),'utf8');
  const activity=fs.readFileSync(path.join(__dirname,'..','android','app','src','main','java','ai','gamemind','MainActivity.kt'),'utf8');
  assert.ok(html.includes('<title>Game-Mind-Al</title>'));
  assert.ok(manifest.includes('android:label="Game-Mind-Al"'));
  assert.ok(bridge.includes('Build.SUPPORTED_ABIS'));
  assert.ok(bridge.includes('Build.SUPPORTED_64_BIT_ABIS'));
  assert.ok(bridge.includes('Build.SUPPORTED_32_BIT_ABIS'));
  assert.ok(bridge.includes('Process.is64Bit()'));
  assert.ok(html.includes('supported64BitAbis'));
  assert.ok(html.includes('supported32BitAbis'));
  assert.match(activity,/addJavascriptInterface\(object\s*\{[\s\S]*?fun getDeviceRuntimeInfo\(\): String[\s\S]*?\},\s*"GameMindRuntime"\)/);
  const runtimeBridge=(activity.match(/addJavascriptInterface\(object\s*\{([\s\S]*?)\},\s*"GameMindRuntime"\)/)||[])[1]||'';
  assert.ok(runtimeBridge.includes('Build.SUPPORTED_ABIS'));
  assert.ok(runtimeBridge.includes('Process.is64Bit()'));
  assert.doesNotMatch(runtimeBridge,/fun\s+(tap|swipe|launch|install|execute)\s*\(/);
  assert.ok(html.includes('onclick="inspectGameMindDeviceRuntime()"'));
});
