'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinProgress=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const STATUSES=Object.freeze(['pending','done','skipped']);
  const TYPES=Object.freeze(['waypoint','statue','chest','oculus','puzzle','world_quest','archon_quest','hidden_area','other']);
  const DEFAULT_KEY='game-mind-al.genshin-progress.v1';

  function cleanText(value,name,max=160){
    if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new TypeError(name+' غير صالح');
    return value.trim();
  }
  function normalizeEntry(entry){
    if(!entry||typeof entry!=='object'||Array.isArray(entry))throw new TypeError('العنصر غير صالح');
    const id=cleanText(entry.id,'المعرّف',80);
    const type=TYPES.includes(entry.type)?entry.type:'other';
    const status=STATUSES.includes(entry.status)?entry.status:'pending';
    return Object.freeze({
      id,type,status,
      region:cleanText(entry.region,'المنطقة',100),
      title:cleanText(entry.title,'العنوان'),
      note:typeof entry.note==='string'?entry.note.slice(0,1000):'',
      updatedAt:Number.isFinite(entry.updatedAt)?entry.updatedAt:Date.now()
    });
  }
  function createGenshinProgressStore({storage=null,key=DEFAULT_KEY,now=()=>Date.now()}={}){
    const storageKey=cleanText(key,'مفتاح التخزين',180);
    let entries=[];
    function persist(){
      if(!storage)return;
      try{storage.setItem(storageKey,JSON.stringify({version:1,entries}));}
      catch(error){throw new Error('تعذر حفظ تقدم الاستكشاف محلياً: '+(error&&error.message||'خطأ تخزين'));}
    }
    function commit(next){
      const previous=entries;
      entries=next;
      try{persist();}catch(error){entries=previous;throw error;}
    }
    function load(){
      if(!storage)return list();
      const raw=storage.getItem(storageKey);
      if(raw===null)return list();
      let parsed;
      try{parsed=JSON.parse(raw);}catch(_){throw new Error('بيانات تقدم الاستكشاف تالفة؛ لم يتم استبدالها تلقائياً');}
      if(!parsed||parsed.version!==1||!Array.isArray(parsed.entries))throw new Error('إصدار بيانات تقدم الاستكشاف غير مدعوم');
      const next=parsed.entries.map(normalizeEntry);
      if(new Set(next.map(item=>item.id)).size!==next.length)throw new Error('توجد معرّفات مكررة في بيانات التقدم');
      entries=next;
      return list();
    }
    function list(filters={}){
      return entries.filter(item=>(!filters.region||item.region===filters.region)&&(!filters.status||item.status===filters.status)&&(!filters.type||item.type===filters.type)).map(item=>({...item}));
    }
    function add(input){
      const item=normalizeEntry({...input,status:input.status||'pending',updatedAt:now()});
      if(entries.some(existing=>existing.id===item.id))throw new Error('هذا العنصر مسجل بالفعل');
      commit([...entries,item]);return {...item};
    }
    function update(id,patch={}){
      const index=entries.findIndex(item=>item.id===id);
      if(index<0)throw new Error('عنصر التقدم غير موجود');
      const current=entries[index];
      const next=normalizeEntry({...current,...patch,id:current.id,updatedAt:now()});
      commit(entries.map((item,i)=>i===index?next:item));return {...next};
    }
    function remove(id){
      const next=entries.filter(item=>item.id!==id);
      if(next.length===entries.length)return false;
      commit(next);return true;
    }
    function stats(region){
      const selected=entries.filter(item=>!region||item.region===region);
      const done=selected.filter(item=>item.status==='done').length;
      const pending=selected.filter(item=>item.status==='pending').length;
      const skipped=selected.filter(item=>item.status==='skipped').length;
      const total=selected.length;
      return {region:region||null,total,done,pending,skipped,percent:total?Math.round(done/total*100):0};
    }
    function statsByType(region){
      const selected=entries.filter(item=>!region||item.region===region);
      return TYPES.map(type=>{
        const items=selected.filter(item=>item.type===type);
        const done=items.filter(item=>item.status==='done').length;
        const pending=items.filter(item=>item.status==='pending').length;
        const skipped=items.filter(item=>item.status==='skipped').length;
        return {type,total:items.length,done,pending,skipped,percent:items.length?Math.round(done/items.length*100):0};
      }).filter(item=>item.total>0);
    }
    function exportData(){return JSON.stringify({version:1,entries},null,2);}
    function importData(raw){
      let parsed;try{parsed=typeof raw==='string'?JSON.parse(raw):raw;}catch(_){throw new Error('ملف الاستيراد ليس JSON صالحاً');}
      if(!parsed||parsed.version!==1||!Array.isArray(parsed.entries))throw new Error('صيغة ملف التقدم غير مدعومة');
      const next=parsed.entries.map(normalizeEntry);
      if(new Set(next.map(item=>item.id)).size!==next.length)throw new Error('ملف التقدم يحتوي على معرّفات مكررة');
      commit(next);
      return list();
    }
    function mergeData(raw){
      let parsed;
      try{parsed=typeof raw==='string'?JSON.parse(raw):raw;}catch(_){throw new Error('ملف الاستيراد ليس JSON صالحاً');}
      if(!parsed||parsed.version!==1||!Array.isArray(parsed.entries))throw new Error('صيغة ملف التقدم غير مدعومة');
      const incoming=parsed.entries.map(normalizeEntry);
      if(new Set(incoming.map(item=>item.id)).size!==incoming.length)throw new Error('ملف التقدم يحتوي على معرّفات مكررة');
      const existingIds=new Set(entries.map(item=>item.id));
      const additions=incoming.filter(item=>!existingIds.has(item.id));
      const next=[...entries,...additions];
      commit(next);
      return {added:additions.length,skipped:incoming.length-additions.length,total:next.length};
    }
    return Object.freeze({load,list,add,update,remove,stats,statsByType,exportData,importData,mergeData});
  }
  return {createGenshinProgressStore,STATUSES,TYPES,DEFAULT_KEY};
});
