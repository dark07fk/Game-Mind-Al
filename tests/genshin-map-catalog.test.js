'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createGenshinMapCatalogStore}=require('../core/genshin-map-catalog');

function storage(){
  const values=new Map();
  return {getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v)};
}
const doc=(markers)=>({version:1,source:{name:'Test source',url:'https://example.test/map',license:'CC0'},markers});

test('imports validated markers and filters them by region and type',()=>{
  const store=createGenshinMapCatalogStore();
  const result=store.importData(doc([
    {id:'m-1',type:'chest',region:'Mondstadt',title:'صندوق',x:12.5,y:-8},
    {id:'l-1',type:'oculus',region:'Liyue',title:'Oculus',x:2,y:3}
  ]));
  assert.equal(result.added,2);
  assert.equal(store.list({region:'Mondstadt',type:'chest'})[0].x,12.5);
  assert.deepEqual(store.stats('Liyue'),{region:'Liyue',total:1,byType:[{type:'oculus',count:1}]});
});

test('merges without replacing existing IDs and records source once',()=>{
  const store=createGenshinMapCatalogStore();
  store.importData(doc([{id:'same',region:'Mondstadt',title:'الاسم الأصلي'}]));
  const result=store.importData(doc([
    {id:'same',region:'Mondstadt',title:'اسم بديل',status:'done'},
    {id:'new',region:'Liyue',title:'موقع جديد'}
  ]));
  assert.deepEqual({added:result.added,duplicates:result.duplicates,total:result.total},{added:1,duplicates:1,total:2});
  assert.equal(store.list().find(x=>x.id==='same').title,'الاسم الأصلي');
});

test('rejects missing provenance, duplicate IDs, malformed coordinates and bad JSON',()=>{
  const store=createGenshinMapCatalogStore();
  assert.throws(()=>store.importData('{broken'),/JSON صالح/);
  assert.throws(()=>store.importData({version:1,markers:[]}),/مصدر المواقع/);
  assert.throws(()=>store.importData(doc([{id:'x',region:'A',title:'1'},{id:'x',region:'A',title:'2'}])),/معرّفات مكررة/);
  assert.throws(()=>store.importData(doc([{id:'x',region:'A',title:'1',x:Infinity,y:0}])),/إحداثيات/);
  assert.equal(store.list().length,0);
});

test('persists and restores catalog entries',()=>{
  const s=storage(),first=createGenshinMapCatalogStore({storage:s});
  first.importData(doc([{id:'saved',region:'Fontaine',title:'محفوظ'}]));
  const second=createGenshinMapCatalogStore({storage:s});
  assert.equal(second.load()[0].id,'saved');
});

test('rolls back in-memory changes when persistence fails',()=>{
  let fail=false;
  const s={value:null,getItem(){return this.value;},setItem(k,v){if(fail)throw new Error('disk full');this.value=v;}};
  const store=createGenshinMapCatalogStore({storage:s});
  store.importData(doc([{id:'safe',region:'Inazuma',title:'موجود'}]));
  fail=true;
  assert.throws(()=>store.importData(doc([{id:'extra',region:'Liyue',title:'جديد'}])),/تعذر حفظ/);
  assert.deepEqual(store.list().map(x=>x.id),['safe']);
});
