'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createGenshinProgressStore}=require('../core/genshin-progress');

function memoryStorage(){
  const data=new Map();
  return {getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
}

test('يسجل عناصر الاستكشاف ويحسب التقدم حسب المنطقة',()=>{
  const store=createGenshinProgressStore({now:()=>123});
  store.add({id:'mondstadt-waypoint-1',type:'waypoint',region:'Mondstadt',title:'نقطة انتقال 1'});
  store.add({id:'mondstadt-chest-1',type:'chest',region:'Mondstadt',title:'صندوق 1'});
  store.update('mondstadt-waypoint-1',{status:'done'});
  assert.deepEqual(store.stats('Mondstadt'),{region:'Mondstadt',total:2,done:1,pending:1,skipped:0,percent:50});
});

test('يحفظ محلياً ويستعيد الحالة بعد إعادة إنشاء المخزن',()=>{
  const storage=memoryStorage();
  const first=createGenshinProgressStore({storage});
  first.add({id:'quest-1',type:'world_quest',region:'Liyue',title:'مهمة عالمية'});
  first.update('quest-1',{status:'done'});
  const second=createGenshinProgressStore({storage});
  assert.equal(second.load()[0].status,'done');
});

test('يرفض المعرفات المكررة والبيانات التالفة دون إسقاط الحالة',()=>{
  const store=createGenshinProgressStore();
  store.add({id:'x1',region:'Inazuma',title:'عنصر'});
  assert.throws(()=>store.add({id:'x1',region:'Inazuma',title:'مكرر'}),/بالفعل/);
  assert.throws(()=>store.importData('{broken'),/JSON صالح/);
  assert.equal(store.stats().total,1);
});

test('يدعم التصفية والتصدير والاستيراد والحذف',()=>{
  const store=createGenshinProgressStore();
  store.add({id:'a',type:'chest',region:'Sumeru',title:'صندوق'});
  store.add({id:'b',type:'puzzle',region:'Fontaine',title:'لغز'});
  const filtered=store.list({region:'Sumeru',type:'chest'});
  assert.equal(filtered.length,1);
  const copy=createGenshinProgressStore();
  copy.importData(store.exportData());
  assert.equal(copy.stats().total,2);
  assert.equal(copy.remove('a'),true);
  assert.equal(copy.remove('missing'),false);
  assert.equal(copy.stats().total,1);
});

test('يرجع حالة التخزين السابقة إذا فشل حفظ الاستيراد',()=>{
  let fail=false;
  const storage={getItem:()=>null,setItem:()=>{if(fail)throw new Error('full')}};
  const store=createGenshinProgressStore({storage});
  store.add({id:'old',region:'Mondstadt',title:'قديم'});
  fail=true;
  assert.throws(()=>store.importData({version:1,entries:[{id:'new',region:'Liyue',title:'جديد'}]}),/تعذر حفظ/);
  assert.equal(store.list()[0].id,'old');
});

test('لا يغير الذاكرة إذا فشل حفظ الإضافة أو التحديث أو الحذف',()=>{
  let fail=false;
  const storage={
    data:null,
    getItem(){return this.data;},
    setItem(key,value){if(fail)throw new Error('full');this.data=value;}
  };
  const store=createGenshinProgressStore({storage});
  store.add({id:'stable',region:'Mondstadt',title:'عنصر ثابت'});
  fail=true;
  assert.throws(()=>store.add({id:'new',region:'Liyue',title:'عنصر جديد'}),/تعذر حفظ/);
  assert.throws(()=>store.update('stable',{status:'done'}),/تعذر حفظ/);
  assert.throws(()=>store.remove('stable'),/تعذر حفظ/);
  assert.equal(store.stats().total,1);
  assert.equal(store.list()[0].id,'stable');
  assert.equal(store.list()[0].status,'pending');
});

test('يعرض إحصاءات منفصلة لكل تصنيف مع احترام المنطقة والحالة',()=>{
  const store=createGenshinProgressStore();
  store.add({id:'w1',type:'waypoint',region:'Mondstadt',title:'نقطة انتقال'});
  store.add({id:'c1',type:'chest',region:'Mondstadt',title:'صندوق'});
  store.add({id:'c2',type:'chest',region:'Liyue',title:'صندوق آخر'});
  store.update('c1',{status:'done'});
  assert.deepEqual(store.statsByType('Mondstadt'),[
    {type:'waypoint',total:1,done:0,pending:1,skipped:0,percent:0},
    {type:'chest',total:1,done:1,pending:0,skipped:0,percent:100}
  ]);
  assert.deepEqual(store.statsByType().find(item=>item.type==='chest'),{
    type:'chest',total:2,done:1,pending:1,skipped:0,percent:50
  });
});

test('يدمج ملف تقدم دون استبدال السجلات الحالية ويتجاوز المعرفات الموجودة',()=>{
  const store=createGenshinProgressStore();
  store.add({id:'existing',type:'chest',region:'Mondstadt',title:'الحالة الحالية'});
  const result=store.mergeData({version:1,entries:[
    {id:'existing',type:'chest',region:'Mondstadt',title:'نسخة قديمة',status:'done'},
    {id:'imported',type:'oculus',region:'Liyue',title:'عنصر مستورد',status:'done'}
  ]});
  assert.deepEqual(result,{added:1,skipped:1,total:2});
  assert.equal(store.list().find(item=>item.id==='existing').status,'pending');
  assert.equal(store.list().find(item=>item.id==='existing').title,'الحالة الحالية');
  assert.equal(store.list().find(item=>item.id==='imported').status,'done');
});

test('يرفض الدمج غير الصالح دون تغيير سجل الاستكشاف',()=>{
  const store=createGenshinProgressStore();
  store.add({id:'safe',region:'Inazuma',title:'عنصر محفوظ'});
  assert.throws(()=>store.mergeData({version:1,entries:[
    {id:'new',region:'Liyue',title:'جديد'},
    {id:'new',region:'Liyue',title:'مكرر'}
  ]}),/معرّفات مكررة/);
  assert.deepEqual(store.list().map(item=>item.id),['safe']);
});
