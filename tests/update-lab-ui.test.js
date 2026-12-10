'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const bridge=fs.readFileSync(path.join(__dirname,'..','android','app','src','main','java','ai','gamemind','update','GameMindUpdateJsBridge.kt'),'utf8');

test('واجهة مختبر التحديثات تعرض رفض البيان وتطلب تأكيداً قبل تنفيذه',()=>{
  assert.match(html,/رفض البيان/);
  assert.match(html,/updateLab\.reject\(e\.id,true\)/);
  assert.match(html,/هل تريد رفض البيان/);
});

test('واجهة الملف المنزّل توفر رفضاً يحذف الملف وسجل اعتماده بعد التأكيد',()=>{
  assert.match(html,/discardDownloadedGameMindUpdate/);
  assert.match(html,/discardVerifiedArtifact\(lastNativeVerifiedArtifact\.id,true\)/);
  assert.match(html,/هل تريد رفض الملف وحذف النسخة المنزّلة وسجل اعتمادها/);
});

test('جسر Android يقيّد حذف الملف بمعرّف صالح وموافقة صريحة ومسار خاص بالتطبيق',()=>{
  assert.match(bridge,/fun discardVerifiedArtifact\(id: String, approved: Boolean\): String/);
  assert.match(bridge,/require\(approved\) \{ "يلزم تأكيد رفض الملف صراحة" \}/);
  assert.match(bridge,/artifact\.parentFile == root && approval\.parentFile == root/);
  assert.match(bridge,/artifact\.delete\(\)/);
  assert.match(bridge,/approval\.delete\(\)/);
  assert.match(bridge,/\.put\("installed", false\)/);
  assert.match(bridge,/\.put\("executed", false\)/);
});
