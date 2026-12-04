'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.GameMindUpdateLab=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
const STATES=Object.freeze({STAGED:'staged',VERIFIED:'verified',APPROVED:'approved',APPLIED:'applied',REJECTED:'rejected'});
function createUpdateLab({verify,apply,onChange=()=>{}}={}){
 if(typeof verify!=='function'||typeof apply!=='function')throw new TypeError('يجب توفير مدقق ومطبق للتحديثات');
 const entries=new Map();
 function snapshot(e){return {id:e.id,version:e.version,source:e.source,sha256:e.sha256,state:e.state,createdAt:e.createdAt,notes:e.notes};}
 function emit(e,event){onChange({event,entry:snapshot(e)});}
 function stage({id,version,source,sha256,payload,notes=''}) {
  if(typeof id!=='string'||!id.trim()||typeof version!=='string'||!version.trim()||typeof source!=='string'||!/^https:\/\//i.test(source)||typeof sha256!=='string'||!/^[a-f0-9]{64}$/i.test(sha256)||payload==null)throw new TypeError('بيانات التحديث غير مكتملة أو غير آمنة');
  if(entries.has(id))throw new Error('يوجد تحديث بهذا المعرّف');
  const e={id,version,source,sha256:sha256.toLowerCase(),payload,state:STATES.STAGED,createdAt:Date.now(),notes:String(notes)};
  entries.set(id,e);emit(e,'staged');return snapshot(e);
 }
 async function verifyEntry(id){const e=entries.get(id);if(!e||e.state!==STATES.STAGED)throw new Error('التحديث ليس في حالة الانتظار');const ok=await verify({payload:e.payload,expectedSha256:e.sha256,source:e.source});if(ok!==true)throw new Error('فشل التحقق من بصمة التحديث');e.state=STATES.VERIFIED;emit(e,'verified');return snapshot(e);}
 function reject(id,approved){const e=entries.get(id);if(!e||approved!==true||![STATES.STAGED,STATES.VERIFIED].includes(e.state))return false;e.state=STATES.REJECTED;emit(e,'rejected');return true;}
 async function approveAndApply(id,approved){const e=entries.get(id);if(!e||approved!==true||e.state!==STATES.VERIFIED)throw new Error('يلزم تحقق ناجح وموافقة صريحة');e.state=STATES.APPROVED;emit(e,'approved');await apply({id:e.id,version:e.version,payload:e.payload,sha256:e.sha256});e.state=STATES.APPLIED;emit(e,'applied');return snapshot(e);}
 return Object.freeze({stage,verify:verifyEntry,reject,approveAndApply,list:()=>[...entries.values()].map(snapshot),get:id=>entries.has(id)?snapshot(entries.get(id)):null,STATES});
}
return {createUpdateLab,STATES};
});