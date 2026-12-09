'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GameMindGenshinMinimapObservation=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const VERSION=1;

  function point(value,label){
    if(!value||!Number.isFinite(value.x)||!Number.isFinite(value.y)||
      value.x<0||value.x>1||value.y<0||value.y>1){
      throw new TypeError(label+' غير صالحة؛ يجب أن تكون داخل الصورة.');
    }
    return {x:value.x,y:value.y};
  }

  function rectangle(topLeft,bottomRight){
    const a=point(topLeft,'النقطة العلوية اليسرى');
    const b=point(bottomRight,'النقطة السفلية اليمنى');
    if(b.x-a.x<0.04||b.y-a.y<0.04){
      throw new RangeError('منطقة الخريطة المصغرة صغيرة جداً أو معكوسة.');
    }
    return Object.freeze({left:a.x,top:a.y,right:b.x,bottom:b.y});
  }

  function contains(rect,p){
    return !!rect&&p.x>=rect.left&&p.x<=rect.right&&p.y>=rect.top&&p.y<=rect.bottom;
  }

  function buildObservation({rect,playerMarker,frameCapturedAtMs,nowMs=Date.now(),maxAgeMs=1500}={}){
    const reject=reason=>({available:false,worldPositionVerified:false,canGuideMovement:false,reason});
    if(!rect||![rect.left,rect.top,rect.right,rect.bottom].every(Number.isFinite)||
      rect.left<0||rect.top<0||rect.right>1||rect.bottom>1||
      rect.right-rect.left<0.04||rect.bottom-rect.top<0.04)return reject('معايرة إطار الخريطة المصغرة غير صالحة');
    let marker;
    try{marker=point(playerMarker,'مركز مؤشر اللاعب');}catch(error){return reject(error.message);}
    if(!contains(rect,marker))return reject('مؤشر اللاعب المحدد يقع خارج إطار الخريطة المصغرة');
    if(!Number.isFinite(frameCapturedAtMs)||!Number.isFinite(nowMs)||
      frameCapturedAtMs<=0||nowMs<frameCapturedAtMs||nowMs-frameCapturedAtMs>maxAgeMs){
      return reject('إطار الخريطة المصغرة قديم أو توقيته غير صالح');
    }
    const local={
      x:(marker.x-rect.left)/(rect.right-rect.left),
      y:(marker.y-rect.top)/(rect.bottom-rect.top)
    };
    return Object.freeze({
      available:true,
      source:'manually_calibrated_minimap_pixels',
      frameCapturedAtMs,
      minimapRect:Object.freeze({...rect}),
      playerMarker:Object.freeze({...marker}),
      minimapRelativePoint:Object.freeze(local),
      worldPositionVerified:false,
      canGuideMovement:false,
      reason:'تم تحديد موضع المؤشر داخل صورة الخريطة المصغرة فقط؛ يلزم تحويل جغرافي مستقل قبل استخدام إحداثيات العالم.'
    });
  }

  return {VERSION,point,rectangle,buildObservation};
});
