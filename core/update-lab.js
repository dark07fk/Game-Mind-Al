'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.GameMindUpdateLab=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
const STATES=Object.freeze({STAGED:'staged',VERIFIED:'verified',APPROVED:'approved',APPLIED:'applied',REJECTED:'rejected'});
function createUpdateLab({verify,apply,onChange=()=>{}}={}){
 if(typeof verify!=='function'||typeof apply!=='function')throw new TypeError('يجب توفير مدقق ومطبق للتحديثات');
 const entries=new Map(),busy=new Set();
 function snapshot(e){return {id:e.id,version:e.version,source:e.source,sha256:e.sha256,state:e.state,createdAt:e.createdAt,notes:e.notes,busy:busy.has(e.id)};}
 function emit(e,event){onChange({event,entry:snapshot(e)});}
 function stage({id,version,source,sha256,payload,notes=''}) {
  if(typeof id!=='string'||!id.trim()||typeof version!=='string'||!version.trim()||typeof source!=='string'||!/^https:\/\//i.test(source)||typeof sha256!=='string'||!/^[a-f0-9]{64}$/i.test(sha256)||typeof payload!=='string')throw new TypeError('بيانات التحديث غير مكتملة أو غير آمنة');
  if(entries.has(id))throw new Error('يوجد تحديث بهذا المعرّف');
  const e={id,version,source,sha256:sha256.toLowerCase(),payload,state:STATES.STAGED,createdAt:Date.now(),notes:String(notes)};
  entries.set(id,e);emit(e,'staged');return snapshot(e);
 }
 async function verifyEntry(id){const e=entries.get(id);if(!e||e.state!==STATES.STAGED)throw new Error('التحديث ليس في حالة الانتظار');if(busy.has(id))throw new Error('هناك عملية تحقق أو موافقة جارية لهذا التحديث');busy.add(id);try{const ok=await verify({payload:e.payload,expectedSha256:e.sha256,source:e.source});if(ok!==true)throw new Error('فشل التحقق من بصمة التحديث');e.state=STATES.VERIFIED;emit(e,'verified');return snapshot(e);}finally{busy.delete(id);}}
 function reject(id,approved){const e=entries.get(id);if(!e||approved!==true||busy.has(id)||![STATES.STAGED,STATES.VERIFIED].includes(e.state))return false;e.state=STATES.REJECTED;emit(e,'rejected');return true;}
 function approveForReview(id,approved){const e=entries.get(id);if(!e||approved!==true||busy.has(id)||e.state!==STATES.VERIFIED)throw new Error('يلزم تحقق ناجح وموافقة صريحة');e.state=STATES.APPROVED;emit(e,'approved-for-review');return snapshot(e);}
 async function approveAndApply(id,approved){const e=entries.get(id);if(!e||approved!==true||e.state!==STATES.VERIFIED)throw new Error('يلزم تحقق ناجح وموافقة صريحة');if(busy.has(id))throw new Error('هناك عملية أخرى جارية لهذا التحديث');busy.add(id);try{e.state=STATES.APPROVED;emit(e,'approved');await apply({id:e.id,version:e.version,payload:e.payload,sha256:e.sha256});e.state=STATES.APPLIED;emit(e,'applied');return snapshot(e);}catch(error){e.state=STATES.VERIFIED;emit(e,'apply-failed');throw error;}finally{busy.delete(id);}}
 function exportPending(){return [...entries.values()].filter(e=>[STATES.STAGED,STATES.VERIFIED,STATES.APPROVED].includes(e.state)).map(e=>({id:e.id,version:e.version,source:e.source,sha256:e.sha256,payload:e.payload,notes:e.notes}));}
 function restorePending(records){
  if(!Array.isArray(records))throw new TypeError('سجل التحديثات المحفوظ غير صالح');
  const restored=records.map(record=>{
   if(!record||typeof record!=='object'||Array.isArray(record)||typeof record.id!=='string'||!record.id.trim()||typeof record.version!=='string'||!record.version.trim()||typeof record.source!=='string'||!/^https:\/\//i.test(record.source)||typeof record.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(record.sha256)||typeof record.payload!=='string')throw new TypeError('بيانات تحديث محفوظ غير آمنة أو ناقصة');
   return {id:record.id,version:record.version,source:record.source,sha256:record.sha256.toLowerCase(),payload:record.payload,notes:String(record.notes||'')};
  });
  const ids=new Set();
  for(const e of restored){if(ids.has(e.id)||entries.has(e.id))throw new Error('معرّف تحديث محفوظ مكرر أو موجود مسبقاً');ids.add(e.id);}
  const now=Date.now();
  for(const e of restored){const entry={...e,state:STATES.STAGED,createdAt:now};entries.set(entry.id,entry);emit(entry,'restored');}
  return restored.length;
 }
 return Object.freeze({stage,verify:verifyEntry,reject,approveForReview,approveAndApply,exportPending,restorePending,list:()=>[...entries.values()].map(snapshot),get:id=>entries.has(id)?snapshot(entries.get(id)):null,STATES});
}
return {createUpdateLab,STATES};
});