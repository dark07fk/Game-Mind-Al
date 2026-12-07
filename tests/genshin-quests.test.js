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

test('يستورد عناوين ومعرّفات مصدر خارجي دون نسخ نصوص الحوارات أو تخمين النوع',()=>{
  const store=createGenshinQuestStore();
  const result=store.importSourceDataset([
    {id:505174,name:'Quest Alpha',text:'dialogue should not be copied',mission:[]},
    {id:505175,name:'Quest Beta',text:'another dialogue',mission:[]},
    {id:505175,name:'Duplicate'}
  ]);
  assert.deepEqual(result,{added:2,skipped:0,invalid:1,total:3});
  const records=store.list();
  assert.equal(records.length,2);
  assert.equal(records[0].type,'unclassified');
  assert.equal(records[0].title,'Quest Alpha');
  assert.equal(records[0].sourceUrl,'https://github.com/hbprotoss/genshin-story-data/blob/master/export/mission_filtered.json');
  assert.equal(Object.hasOwn(records[0],'text'),false);
  assert.equal(store.importSourceDataset([{id:505174,name:'Quest Alpha'}]).skipped,1);
});

test('يرفض صيغة المصدر غير الصالحة ويحافظ على السجلات الحالية',()=>{
  const store=createGenshinQuestStore();
  store.add(quest('existing'));
  assert.throws(()=>store.importSourceDataset('{bad'),/JSON صالح/);
  assert.throws(()=>store.importSourceDataset({records:[]}),/صيغة المصدر/);
  assert.equal(store.stats().total,1);
});

test('يسمح بتصنيف سجل مستورد بعد مراجعته',()=>{
  const store=createGenshinQuestStore();
  store.importSourceDataset([{id:77,name:'Quest To Review'}]);
  const id='story-data-77';
  store.update(id,{type:'world',chapter:'Series Act I',region:'Natlan'});
  assert.equal(store.list({type:'world'})[0].id,id);
});
