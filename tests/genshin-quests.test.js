'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createGenshinQuestStore}=require('../core/genshin-quests');

function memoryStorage(){
  const data=new Map();
  return {getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value)};
}
function quest(id,extra={}){
  return {id,type:'world',title:'Quest '+id,source:'مرجع موثق '+id,...extra};
}

test('ينشئ أنواع المهام والفصول والسلاسل مع حالة افتراضية',()=>{
  const store=createGenshinQuestStore();
  store.add(quest('archon-1',{type:'archon',chapter:'الفصل الأول',series:'سلسلة المهام الرئيسية'}));
  assert.deepEqual(store.list()[0],{
    id:'archon-1',type:'archon',title:'Quest archon-1',chapter:'الفصل الأول',
    series:'سلسلة المهام الرئيسية',region:'',prerequisiteIds:[],
    source:'مرجع موثق archon-1',sourceUrl:'',status:'pending'
  });
});

test('يتحقق من وجود المتطلبات ويمنع الحلقات الذاتية والمتبادلة',()=>{
  const store=createGenshinQuestStore();
  assert.throws(()=>store.add(quest('b',{prerequisiteIds:['missing']})),/غير موجود/);
  store.add(quest('a'));
  store.add(quest('b',{prerequisiteIds:['a']}));
  assert.throws(()=>store.update('a',{prerequisiteIds:['b']}),/حلقة/);
  assert.throws(()=>store.update('a',{prerequisiteIds:['a']}),/نفسها/);
  assert.equal(store.list().length,2);
});

test('يمنع حذف مهمة تعتمد عليها مهمة أخرى',()=>{
  const store=createGenshinQuestStore();
  store.add(quest('a'));
  store.add(quest('b',{prerequisiteIds:['a']}));
  assert.throws(()=>store.remove('a'),/تعتمد عليها/);
  assert.equal(store.remove('b'),true);
  assert.equal(store.remove('a'),true);
});

test('يصفّي حسب النوع والفصل والمنطقة ويحسب الإحصاءات',()=>{
  const store=createGenshinQuestStore();
  store.add(quest('a',{type:'archon',chapter:'Chapter I',region:'Mondstadt'}));
  store.add(quest('b',{type:'world',chapter:'Chapter I',region:'Mondstadt'}));
  store.add(quest('c',{type:'story',chapter:'Story Chapter',region:'Liyue'}));
  store.update('a',{status:'done'});
  assert.equal(store.list({chapter:'Chapter I',region:'Mondstadt'}).length,2);
  assert.deepEqual(store.stats({type:'archon'}),{total:1,done:1,pending:0,skipped:0,percent:100});
});

test('يحفظ ويستعيد ويصدر ويستورد فهرس المهام',()=>{
  const storage=memoryStorage(),first=createGenshinQuestStore({storage});
  first.add(quest('a',{type:'hangout'}));
  first.add(quest('b',{type:'commission',prerequisiteIds:['a']}));
  first.update('a',{status:'done'});
  const second=createGenshinQuestStore({storage});
  assert.equal(second.load()[0].status,'done');
  const third=createGenshinQuestStore();
  third.importData(second.exportData());
  assert.equal(third.stats().total,2);
  assert.equal(third.list().find(item=>item.id==='b').prerequisiteIds[0],'a');
});

test('يرفض الروابط غير الآمنة والأنواع والحالات غير المدعومة',()=>{
  const store=createGenshinQuestStore();
  assert.throws(()=>store.add(quest('a',{sourceUrl:'http://example.com'})),/HTTPS/);
  assert.throws(()=>store.add(quest('b',{type:'unknown'})),/نوع المهمة/);
  assert.throws(()=>store.add(quest('c',{status:'finished'})),/حالة المهمة/);
});

test('لا يستبدل الحالة إذا فشل الحفظ',()=>{
  let fail=false;
  const storage={getItem:()=>null,setItem:()=>{if(fail)throw new Error('full')}};
  const store=createGenshinQuestStore({storage});
  store.add(quest('old'));
  fail=true;
  assert.throws(()=>store.add(quest('new')),/تعذر حفظ/);
  assert.deepEqual(store.list().map(item=>item.id),['old']);
});
