'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.GameMindTools=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
const RISK=Object.freeze({READ:'read',CONTROL:'control',NETWORK:'network',FILES:'files'});
function createToolRegistry({onAudit=()=>{}}={}) {
 const tools=new Map(), grants=new Set(), busy=new Set();
 function register(tool){
  if(!tool||typeof tool.id!=='string'||!/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(tool.id))throw new TypeError('معرّف الأداة غير صالح');
  if(typeof tool.name!=='string'||typeof tool.run!=='function'||!Object.values(RISK).includes(tool.permission))throw new TypeError('تعريف الأداة غير مكتمل');
  if(tools.has(tool.id))throw new Error('الأداة مسجلة بالفعل');
  tools.set(tool.id,Object.freeze({id:tool.id,name:tool.name,description:String(tool.description||''),permission:tool.permission,run:tool.run}));
  onAudit({event:'registered',id:tool.id,permission:tool.permission});return tool.id;
 }
 function list(){return [...tools.values()].map(({id,name,description,permission})=>({id,name,description,permission,granted:grants.has(id),busy:busy.has(id)}));}
 function grant(id,approved){if(approved!==true||!tools.has(id))return false;grants.add(id);onAudit({event:'granted',id});return true;}
 function revoke(id){const changed=grants.delete(id);if(changed)onAudit({event:'revoked',id});return changed;}
 async function invoke(id,input,context={}){
  const tool=tools.get(id);if(!tool)throw new Error('الأداة غير موجودة');
  if(!grants.has(id))throw new Error('تتطلب الأداة موافقة المستخدم أولاً');
  if(busy.has(id))throw new Error('هناك عملية أخرى قيد التنفيذ لهذه الأداة');
  busy.add(id);
  try{onAudit({event:'invoked',id,permission:tool.permission});return await tool.run(input,{...context,permission:tool.permission});}
  finally{busy.delete(id);}
 }
 return Object.freeze({register,list,grant,revoke,invoke,has:id=>tools.has(id)});
}
return {createToolRegistry,RISK};
});