'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.GameMindVoiceSession=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
const STATE=Object.freeze({IDLE:'idle',RECORDING:'recording',TRANSCRIPT_PENDING:'transcript_pending',READY:'ready',SPEAKING:'speaking',ERROR:'error'});
const MAX_TRANSCRIPT_CHARS=1200;
function createVoiceSession({onEvent=()=>{},captureStart=()=>{},captureStop=()=>{},submitConfirmedText=()=>{},speakExplicitly=()=>{},stopSpeech=()=>{}}={}){
 let state=STATE.IDLE,permissionGranted=false,transcript='',lastError=null;
 function emit(event,extra={}){onEvent({event,state,...extra});}
 function snapshot(){return Object.freeze({state,permissionGranted,transcript,lastError});}
 function requirePermission(){if(!permissionGranted)throw new Error('إذن الميكروفون غير ممنوح');}
 async function grantPermission(granted){
  permissionGranted=granted===true;
  if(!permissionGranted){
   if(state===STATE.RECORDING){try{await captureStop();}finally{transcript='';state=STATE.IDLE;emit('capture-cancelled',{reason:'permission-revoked'});}}
   else if(state===STATE.TRANSCRIPT_PENDING||state===STATE.READY){transcript='';state=STATE.IDLE;emit('transcript-discarded',{reason:'permission-revoked'});}
  }
  emit('permission',{granted:permissionGranted});return snapshot();
 }
 async function pressToTalk(){requirePermission();if(state!==STATE.IDLE&&state!==STATE.READY)throw new Error('جلسة الصوت مشغولة');transcript='';lastError=null;await captureStart();if(!permissionGranted){await captureStop();state=STATE.IDLE;throw new Error('أُلغي التسجيل لأن إذن الميكروفون سُحب');}state=STATE.RECORDING;emit('capture-started');return snapshot();}
 async function release(){if(state!==STATE.RECORDING)return snapshot();try{await captureStop();state=STATE.TRANSCRIPT_PENDING;emit('capture-stopped');return snapshot();}catch(error){state=STATE.ERROR;lastError=String(error&&error.message||error);emit('capture-error',{message:lastError});throw error;}}
 function receiveTranscript(value){if(state!==STATE.TRANSCRIPT_PENDING)throw new Error('لا توجد جلسة تسجيل تنتظر النص');if(typeof value!=='string'||!value.trim()||value.length>MAX_TRANSCRIPT_CHARS)throw new Error('النص المستخرج فارغ أو يتجاوز الحد المسموح');transcript=value.trim();state=STATE.READY;emit('transcript-ready',{length:transcript.length});return snapshot();}
 async function confirmTranscript(confirmed){requirePermission();if(state!==STATE.READY||confirmed!==true)throw new Error('يجب تأكيد النص قبل إرساله');const approvedText=transcript;await submitConfirmedText(approvedText);transcript='';state=STATE.IDLE;emit('transcript-confirmed');return snapshot();}
 async function speak(text){if(typeof text!=='string'||!text.trim()||text.length>MAX_TRANSCRIPT_CHARS)throw new Error('نص النطق فارغ أو طويل جداً');if(state!==STATE.IDLE&&state!==STATE.READY)throw new Error('لا يمكن بدء النطق أثناء نشاط الصوت');state=STATE.SPEAKING;emit('speech-started');try{await speakExplicitly(text.trim());state=STATE.IDLE;emit('speech-finished');return snapshot();}catch(error){state=STATE.ERROR;lastError=String(error&&error.message||error);emit('speech-error',{message:lastError});throw error;}}
 async function stop(){if(state===STATE.RECORDING)await release();if(state===STATE.SPEAKING)await stopSpeech();transcript='';state=STATE.IDLE;emit('stopped');return snapshot();}
 return Object.freeze({snapshot,grantPermission,pressToTalk,release,receiveTranscript,confirmTranscript,speak,stop,STATE});
}
return {createVoiceSession,STATE,MAX_TRANSCRIPT_CHARS};
});