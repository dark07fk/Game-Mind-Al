'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.GameMindAgentManager=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
function createAgentManager({onChange=()=>{}}={}){
 const agents=new Map(),busy=new Set();
 function publish(event,entry){onChange({event,agent:{id:entry.id,name:entry.name,gameId:entry.gameId,status:entry.instance.getStatus(),busy:busy.has(entry.id)}});}
 function add({id,name,gameId,instance}){if(typeof id!=='string'||!id||typeof name!=='string'||!name||typeof gameId!=='string'||!instance||!['start','pause','resume','stop','getStatus'].every(k=>typeof instance[k]==='function'))throw new TypeError('بيانات الوكيل غير مكتملة');if(agents.has(id))throw new Error('الوكيل موجود بالفعل');const e={id,name,gameId,instance};agents.set(id,e);publish('added',e);return id;}
 function get(id){const e=agents.get(id);return e?{id:e.id,name:e.name,gameId:e.gameId,status:e.instance.getStatus(),busy:busy.has(id)}:null;}
 function list(){return [...agents.keys()].map(get);}
 async function command(id,action){const e=agents.get(id);if(!e)throw new Error('الوكيل غير موجود');if(!['start','pause','resume','stop'].includes(action))throw new Error('أمر غير مسموح');if(busy.has(id))throw new Error('هناك أمر آخر قيد التنفيذ لهذا الوكيل');busy.add(id);publish('command-started',e);try{const result=await e.instance[action]();publish(action,e);return result;}catch(error){publish('command-failed',e);throw error;}finally{busy.delete(id);publish('command-finished',e);}}
 function remove(id,approved){const e=agents.get(id);if(!e||approved!==true)return false;if(busy.has(id))throw new Error('انتظر انتهاء أمر الوكيل قبل حذفه');const s=e.instance.getStatus();if(s.state==='running'||s.state==='paused')throw new Error('أوقف الوكيل قبل حذفه');agents.delete(id);publish('removed',e);return true;}
 return Object.freeze({add,get,list,command,remove});
}
return {createAgentManager};
});