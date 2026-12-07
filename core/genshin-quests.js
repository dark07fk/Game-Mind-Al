'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinQuests=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const TYPES=Object.freeze(['archon','world','story','hangout','commission','unclassified']);
  const STATUSES=Object.freeze(['pending','done','skipped']);
  const DEFAULT_KEY='game-mind-al.genshin-quests.v1';

  function text(value,name,max=180){
    if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new TypeError(name+' غير صالح');
    return value.trim();
  }
  function optionalText(value,name,max=180){
    if(value==null||value==='')return '';
    return text(value,name,max);
  }
  function normalize(record){
    if(!record||typeof record!=='object'||Array.isArray(record))throw new TypeError('سجل المهمة غير صالح');
    if(!TYPES.includes(record.type))throw new TypeError('نوع المهمة غير مدعوم');
    const prerequisites=record.prerequisiteIds==null?[]:record.prerequisiteIds;
    if(!Array.isArray(prerequisites)||prerequisites.some(id=>typeof id!=='string'||!id.trim()))throw new TypeError('قائمة المتطلبات غير صالحة');
    const prerequisiteIds=[...new Set(prerequisites.map(id=>id.trim()))];
    if(prerequisiteIds.length!==prerequisites.length)throw new Error('توجد متطلبات مكررة');
    const status=record.status||'pending';
    if(!STATUSES.includes(status))throw new TypeError('حالة المهمة غير مدعومة');
    const sourceUrl=optionalText(record.sourceUrl,'رابط المصدر',500);
    if(sourceUrl&&!/^https:\/\//i.test(sourceUrl))throw new TypeError('يجب أن يكون رابط المصدر آمناً (HTTPS)');
    return Object.freeze({
      id:text(record.id,'معرّف المهمة',100),
      type:record.type,
      title:text(record.title,'عنوان المهمة'),
      chapter:optionalText(record.chapter,'الفصل'),
      series:optionalText(record.series,'السلسلة'),
      region:optionalText(record.region,'المنطقة',100),
      prerequisiteIds,
      source:text(record.source,'مرجع المصدر',240),
      sourceUrl,
      status
    });
  }

  function createGenshinQuestStore({storage=null,key=DEFAULT_KEY}={}){
    const storageKey=text(key,'مفتاح التخزين',180);
    let records=[];
    function persist(){
      if(!storage)return;
      try{storage.setItem(storageKey,JSON.stringify({version:1,records}));}
      catch(error){throw new Error('تعذر حفظ فهرس المهام محلياً: '+(error&&error.message||'خطأ تخزين'));}
    }
    function commit(next){
      const previous=records;records=next;
      try{persist();}catch(error){records=previous;throw error;}
    }
    function validateGraph(next){
      const ids=new Set(next.map(item=>item.id));
      if(ids.size!==next.length)throw new Error('معرّف المهمة مسجل بالفعل');
      for(const item of next){
        if(item.prerequisiteIds.includes(item.id))throw new Error('لا يمكن أن تكون المهمة متطلباً لنفسها');
        for(const id of item.prerequisiteIds)if(!ids.has(id))throw new Error('المتطلب غير موجود في الفهرس: '+id);
      }
      const byId=new Map(next.map(item=>[item.id,item]));
      const visiting=new Set(),visited=new Set();
      function visit(id){
        if(visiting.has(id))throw new Error('اكتُشفت حلقة في متطلبات المهام');
        if(visited.has(id))return;
        visiting.add(id);
        byId.get(id).prerequisiteIds.forEach(visit);
        visiting.delete(id);visited.add(id);
      }
      next.forEach(item=>visit(item.id));
    }
    function list(filters={}){
      return records.filter(item=>(!filters.type||item.type===filters.type)&&(!filters.status||item.status===filters.status)&&(!filters.region||item.region===filters.region)&&(!filters.chapter||item.chapter===filters.chapter)).map(item=>({...item,prerequisiteIds:[...item.prerequisiteIds]}));
    }
    function add(input){
      const item=normalize(input),next=[...records,item];validateGraph(next);commit(next);
      return list().find(entry=>entry.id===item.id);
    }
    function update(id,patch={}){
      const index=records.findIndex(item=>item.id===id);
      if(index<0)throw new Error('المهمة غير موجودة');
      const current=records[index],nextItem=normalize({...current,...patch,id:current.id});
      const next=records.map((item,i)=>i===index?nextItem:item);validateGraph(next);commit(next);
      return list().find(entry=>entry.id===id);
    }
    function remove(id){
      if(records.some(item=>item.prerequisiteIds.includes(id)))throw new Error('لا يمكن حذف مهمة تعتمد عليها مهام أخرى');
      const next=records.filter(item=>item.id!==id);
      if(next.length===records.length)return false;
      commit(next);return true;
    }
    function stats(filters={}){
      const selected=list(filters),done=selected.filter(item=>item.status==='done').length;
      return {total:selected.length,done,pending:selected.filter(item=>item.status==='pending').length,skipped:selected.filter(item=>item.status==='skipped').length,percent:selected.length?Math.round(done/selected.length*100):0};
    }
    function exportData(){return JSON.stringify({version:1,records},null,2);}
    function importData(raw){
      let parsed;try{parsed=typeof raw==='string'?JSON.parse(raw):raw;}catch(_){throw new Error('ملف المهام ليس JSON صالحاً');}
      if(!parsed||parsed.version!==1||!Array.isArray(parsed.records))throw new Error('صيغة فهرس المهام غير مدعومة');
      const next=parsed.records.map(normalize);validateGraph(next);commit(next);return list();
    }
    function importSourceDataset(raw){
      let parsed;
      try{parsed=typeof raw==='string'?JSON.parse(raw):raw;}
      catch(_){throw new Error('ملف مصدر المهام ليس JSON صالحاً');}
      if(!Array.isArray(parsed)||parsed.length>5000)throw new Error('صيغة المصدر غير مدعومة أو تحتوي عدداً كبيراً من السجلات');
      const known=new Set(records.map(item=>item.id));
      const additions=[];let skipped=0,invalid=0;
      for(const row of parsed){
        if(!row||typeof row!=='object'||Array.isArray(row)||
          (typeof row.id!=='string'&&typeof row.id!=='number')||
          typeof row.name!=='string'||!String(row.id).trim()||!row.name.trim()||row.name.trim().length>180){
          invalid++;continue;
        }
        const id='story-data-'+String(row.id).trim();
        if(known.has(id)){skipped++;continue;}
        try{
          const item=normalize({
            id,type:'unclassified',title:row.name.trim(),source:'genshin-story-data · mission_filtered.json',
            sourceUrl:'https://github.com/hbprotoss/genshin-story-data/blob/master/export/mission_filtered.json',
            prerequisiteIds:[],status:'pending'
          });
          additions.push(item);known.add(id);
        }catch(_){invalid++;}
      }
      if(additions.length){
        const next=[...records,...additions];validateGraph(next);commit(next);
      }
      return {added:additions.length,skipped,invalid,total:parsed.length};
    }
    function load(){
      if(!storage)return list();
      const raw=storage.getItem(storageKey);if(raw===null)return list();
      let parsed;try{parsed=JSON.parse(raw);}catch(_){throw new Error('بيانات فهرس المهام تالفة؛ لم يتم استبدالها تلقائياً');}
      if(!parsed||parsed.version!==1||!Array.isArray(parsed.records))throw new Error('إصدار فهرس المهام غير مدعوم');
      const next=parsed.records.map(normalize);validateGraph(next);records=next;return list();
    }
    return Object.freeze({add,update,remove,list,stats,exportData,importData,importSourceDataset,load});
  }
  return Object.freeze({createGenshinQuestStore,TYPES,STATUSES,DEFAULT_KEY});
});
