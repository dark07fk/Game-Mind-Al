'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GameMindGenshinMinimapCapture=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  async function waitForNewSnapshot(getFrameSnapshot,afterTimestamp,{timeoutMs=4000,pollMs=100}={}){
    if(typeof getFrameSnapshot!=='function'||!Number.isFinite(afterTimestamp))throw new TypeError('مصدر الإطارات أو الطابع الزمني غير صالح.');
    const deadline=Date.now()+timeoutMs;
    while(Date.now()<deadline){
      const snapshot=await getFrameSnapshot();
      if(snapshot&&typeof snapshot.dataUrl==='string'&&snapshot.dataUrl.startsWith('data:image/')&&
        Number.isFinite(snapshot.capturedAtMs)&&snapshot.capturedAtMs>afterTimestamp)return snapshot;
      await new Promise(resolve=>setTimeout(resolve,pollMs));
    }
    throw new Error('لم يصل إطار شاشة أحدث خلال المهلة.');
  }

  const activeSnapshotSources=new WeakSet();

  async function analyzeRecentFrames(options={}){
    const source=options&&options.getFrameSnapshot;
    if(typeof source!=='function')throw new TypeError('مصدر الإطارات غير صالح.');
    if(activeSnapshotSources.has(source))
      throw new Error('يوجد تحليل آخر يستخدم مصدر الإطارات نفسه؛ انتظر اكتماله لتجنب تداخل مجموعات الالتقاط.');
    activeSnapshotSources.add(source);
    try{return await analyzeRecentFramesUnlocked(options);}
    finally{activeSnapshotSources.delete(source);}
  }

  function buildBrightCandidateReferenceSequences(frames,{maxDrift=0.025}={}){
    const reject=reason=>Object.freeze({available:false,ambiguous:true,sequences:Object.freeze([]),reason});
    if(!Array.isArray(frames)||frames.length<3||!Number.isFinite(maxDrift)||maxDrift<=0)
      return reject('يلزم ثلاثة إطارات وحد حركة صالح لبناء مسارات المرشحين.');
    const first=frames[0]?.candidates;
    if(!Array.isArray(first)||first.length===0||first.some(candidate=>
      !candidate?.center||!candidate.shapeDescriptor||!candidate.colorDescriptor))
      return reject('المرشحون الأوائل يفتقدون أوصاف الشكل أو اللون.');
    const tracks=first.map((candidate,index)=>({id:'bright-candidate-'+(index+1),items:[candidate]}));
    for(let fi=1;fi<frames.length;fi++){
      const candidates=frames[fi]?.candidates;
      if(!Array.isArray(candidates)||candidates.length!==tracks.length||
        candidates.some(candidate=>!candidate?.center||!candidate.shapeDescriptor||!candidate.colorDescriptor))
        return reject('تغير عدد المرشحين أو نقصت أوصافهم بين الإطارات؛ رُفض بناء المسارات.');
      const claimed=new Set();
      for(const track of tracks){
        const previous=track.items[track.items.length-1];
        const ranked=candidates.map((candidate,index)=>({candidate,index,
          distance:Math.hypot(candidate.center.x-previous.center.x,candidate.center.y-previous.center.y)}))
          .filter(item=>item.distance<=maxDrift).sort((a,b)=>a.distance-b.distance);
        if(!ranked.length)return reject('اختفى أحد المرشحين بين الإطارات؛ رُفضت جميع المسارات.');
        if(ranked.length>1&&ranked[1].distance-ranked[0].distance<0.0005)
          return reject('توجد مطابقة مكانية متعادلة لأحد المرشحين؛ رُفض الاختيار.');
        if(claimed.has(ranked[0].index))return reject('تتنافس مسارات متعددة على المرشح نفسه؛ رُفض الاختيار.');
        claimed.add(ranked[0].index);track.items.push(ranked[0].candidate);
      }
      if(claimed.size!==candidates.length)return reject('ظهر مرشح جديد غير مرتبط بمسار؛ رُفض الاختيار.');
    }
    const sequences=tracks.map(track=>Object.freeze({id:track.id,frames:Object.freeze(
      track.items.map((candidate,index)=>Object.freeze({frameCapturedAtMs:frames[index].capturedAtMs,
        shapeDescriptor:candidate.shapeDescriptor,colorDescriptor:candidate.colorDescriptor}))
    )}));
    return Object.freeze({available:true,ambiguous:false,sequences:Object.freeze(sequences),
      playerIdentityVerified:false,canGuideMovement:false,
      reason:'تم تتبع جميع المرشحين دون فقد أو تبديل مسار؛ لا يدل ذلك على هوية أيقونة اللاعب.'});
  }

  async function analyzeRecentFramesUnlocked({getFrameSnapshot,decodeImageData,rect,observationApi,minFrames=3,timeoutMs=4000,maxFrameGapMs=750}={}){
    if(typeof decodeImageData!=='function'||!observationApi||
      typeof observationApi.findBrightMarkerCandidates!=='function'||
      typeof observationApi.analyzeMarkerFrameSequence!=='function'||
      !rect||![rect.left,rect.top,rect.right,rect.bottom].every(Number.isFinite)||
      !Number.isFinite(maxFrameGapMs)||maxFrameGapMs<=0)
      throw new TypeError('مدخلات تحليل الخريطة المصغّرة غير مكتملة.');
    const frames=[];
    let previous=-1;
    let restartCount=0;
    while(frames.length<minFrames){
      const snapshot=await waitForNewSnapshot(getFrameSnapshot,previous,{timeoutMs});
      previous=snapshot.capturedAtMs;
      const decodedImageData=await decodeImageData(snapshot.dataUrl);
      if(!decodedImageData||!Number.isInteger(decodedImageData.width)||decodedImageData.width<=0||
        !Number.isInteger(decodedImageData.height)||decodedImageData.height<=0||!decodedImageData.data||
        decodedImageData.data.length!==decodedImageData.width*decodedImageData.height*4)
        throw new Error('أبعاد صورة أحد الإطارات غير صالحة.');
      const imageData={width:decodedImageData.width,height:decodedImageData.height,
        data:new Uint8ClampedArray(decodedImageData.data)};
      const detection=observationApi.findBrightMarkerCandidates(imageData,{rect});
      const chromaticDetection=typeof observationApi.findChromaticMarkerCandidates==='function'
        ?observationApi.findChromaticMarkerCandidates(imageData,{rect}):null;
      const prior=frames[frames.length-1];
      const gapDetected=prior&&snapshot.capturedAtMs-prior.capturedAtMs>maxFrameGapMs;
      const dimensionsChanged=prior&&(prior.imageWidth!==imageData.width||prior.imageHeight!==imageData.height);
      if(gapDetected||dimensionsChanged){
        restartCount++;
        if(restartCount>3)
          throw new Error(gapDetected
            ?'تكررت فجوات الإطارات؛ تعذر تكوين مجموعة حديثة متصلة بعد ثلاث محاولات.'
            :'تكرّر تغيّر أبعاد الصورة؛ تعذر تكوين مجموعة متجانسة بعد ثلاث محاولات.');
        frames.length=0;
      }
      frames.push({...detection,chromaticDetection,imageData,capturedAtMs:snapshot.capturedAtMs,
        imageWidth:imageData.width,imageHeight:imageData.height,dataUrl:snapshot.dataUrl});
    }
    const dimensions=new Set(frames.map(frame=>frame.imageWidth+'x'+frame.imageHeight));
    if(dimensions.size!==1)
      throw new Error('تغيّر حجم إطارات الشاشة أثناء الالتقاط؛ أُلغيت المقارنة لتجنب إحداثيات غير متوافقة.');
    const latest=await getFrameSnapshot();
    const lastCapturedFrame=frames[frames.length-1];
    if(!latest||typeof latest.dataUrl!=='string'||!latest.dataUrl.startsWith('data:image/')||
      !Number.isFinite(latest.capturedAtMs)||latest.capturedAtMs!==previous||
      latest.dataUrl!==lastCapturedFrame.dataUrl)
      throw new Error('وصل إطار أحدث أو تغيّر محتوى الإطار أثناء التحليل؛ أُلغيت النتيجة لتجنب خلط المعاينة بمجموعة الإطارات.');

    const backgroundMotion=typeof observationApi.estimateBackgroundTranslation==='function'
      ?frames.slice(1).map((frame,index)=>Object.freeze({
        fromFrame:index+1,toFrame:index+2,
        fromCapturedAtMs:frames[index].capturedAtMs,toCapturedAtMs:frame.capturedAtMs,
        ...observationApi.estimateBackgroundTranslation(frames[index].imageData,frame.imageData,{rect})
      }))
      :[];
    const backgroundRotation=typeof observationApi.estimateBackgroundRotation==='function'
      ?frames.slice(1).map((frame,index)=>Object.freeze({
        fromFrame:index+1,toFrame:index+2,
        fromCapturedAtMs:frames[index].capturedAtMs,toCapturedAtMs:frame.capturedAtMs,
        ...observationApi.estimateBackgroundRotation(frames[index].imageData,frame.imageData,{rect})
      }))
      :[];
    const backgroundScale=typeof observationApi.estimateBackgroundScale==='function'
      ?frames.slice(1).map((frame,index)=>Object.freeze({
        fromFrame:index+1,toFrame:index+2,
        fromCapturedAtMs:frames[index].capturedAtMs,toCapturedAtMs:frame.capturedAtMs,
        ...observationApi.estimateBackgroundScale(frames[index].imageData,frame.imageData,{rect})
      }))
      :[];
    const markerBackgroundMotion=typeof observationApi.assessMarkerMotionRelativeToBackground==='function'
      ?observationApi.assessMarkerMotionRelativeToBackground(frames.map(frame=>({
        capturedAtMs:frame.capturedAtMs,imageWidth:frame.imageWidth,imageHeight:frame.imageHeight,
        candidates:Array.isArray(frame.candidates)?frame.candidates:[]
      })),backgroundMotion.slice(-(Math.min(3,frames.length)-1)),{
        backgroundRotation:backgroundRotation.slice(-(Math.min(3,frames.length)-1)),
        backgroundScale:backgroundScale.slice(-(Math.min(3,frames.length)-1)),rect,
        minFrames:Math.min(3,frames.length),maxFrameGapMs
      })
      :{available:false,ambiguous:true,stable:false,cameraMotionSeparated:false,
        worldMotionVerified:false,canGuideMovement:false,
        reason:'تحليل حركة المؤشر نسبةً إلى الخلفية غير متاح.'};
    const tracking=observationApi.analyzeMarkerFrameSequence(frames,{nowCapturedAtMs:latest.capturedAtMs,minFrames,maxFrameGapMs});
    const chromaticFrames=frames.map(frame=>({
      candidates:Array.isArray(frame.chromaticDetection?.candidates)?frame.chromaticDetection.candidates:[],
      capturedAtMs:frame.capturedAtMs,imageWidth:frame.imageWidth,imageHeight:frame.imageHeight
    }));
    const chromaticTracking=typeof observationApi.analyzeChromaticCandidateSequence==='function'
      ?observationApi.analyzeChromaticCandidateSequence(chromaticFrames,{nowCapturedAtMs:latest.capturedAtMs,minFrames})
      :{available:false,ambiguous:true,stable:false,canGuideMovement:false,reason:'تحليل استمرارية المرشحات الملونة غير متاح.'};
    const multiCandidateTracking=typeof observationApi.analyzeChromaticCandidateSetAcrossFrames==='function'
      ?observationApi.analyzeChromaticCandidateSetAcrossFrames(chromaticFrames,{minFrames})
      :{available:false,ambiguous:true,tracks:[],canGuideMovement:false,reason:'تتبع مجموعات المرشحات غير متاح.'};
    const detectorCorroboration=frames.map(frame=>observationApi.corroborateMinimapMarkerDetectors
      ?observationApi.corroborateMinimapMarkerDetectors({
        brightResult:frame,chromaticResult:frame.chromaticDetection,
        brightFrameCapturedAtMs:frame.capturedAtMs,chromaticFrameCapturedAtMs:frame.capturedAtMs
      })
      :{available:false,corroborated:false,playerIdentityVerified:false,canGuideMovement:false,
        reason:'المطابقة بين الكاشفين غير متاحة.'});
    const diagnostics=frames.map((frame,index)=>Object.freeze({
      frame:index+1,capturedAtMs:frame.capturedAtMs,available:frame.available===true,
      ambiguous:frame.ambiguous===true,candidateCount:Array.isArray(frame.candidates)?frame.candidates.length:0,
      reason:typeof frame.reason==='string'?frame.reason:'لا يوجد سبب مسجل.',
      detector:frame.diagnostics||null
    }));
    const chromaticDiagnostics=frames.map((frame,index)=>Object.freeze({
      frame:index+1,capturedAtMs:frame.capturedAtMs,
      available:frame.chromaticDetection?.available===true,
      ambiguous:frame.chromaticDetection?.ambiguous===true,
      candidateCount:Array.isArray(frame.chromaticDetection?.candidates)?frame.chromaticDetection.candidates.length:0,
      reason:frame.chromaticDetection?.reason||'كاشف الألوان غير متاح.',
      detector:frame.chromaticDetection?.diagnostics||null
    }));
    const markerReferenceFrames=tracking?.available===true&&tracking.stable===true&&
      frames.every(frame=>Array.isArray(frame.candidates)&&frame.candidates.length===1&&
        frame.candidates[0]?.shapeDescriptor?.version===1&&
        frame.candidates[0]?.colorDescriptor?.version===1)
      ?frames.map(frame=>Object.freeze({frameCapturedAtMs:frame.capturedAtMs,
        shapeDescriptor:Object.freeze({...frame.candidates[0].shapeDescriptor}),
        colorDescriptor:Object.freeze({...frame.candidates[0].colorDescriptor,
          chromaticity:Object.freeze({...frame.candidates[0].colorDescriptor.chromaticity})})})):[];
    const latestChromaticFrame=frames[frames.length-1];
    const latestChromaticCandidates=Array.isArray(latestChromaticFrame?.chromaticDetection?.candidates)
      ?latestChromaticFrame.chromaticDetection.candidates.map((candidate,index)=>Object.freeze({
        index:index+1,center:Object.freeze({...candidate.center}),pixelArea:candidate.pixelArea,
        aspectRatio:candidate.aspectRatio,meanColor:Object.freeze({...candidate.meanColor})
      })): [];
    const latestBrightCandidates=Array.isArray(latestChromaticFrame?.candidates)
      ?latestChromaticFrame.candidates.map((candidate,index)=>Object.freeze({
        index:index+1,center:Object.freeze({...candidate.center}),pixelArea:candidate.pixelArea,
        aspectRatio:candidate.aspectRatio,orientationAxisDegrees:candidate.orientationAxisDegrees,
        orientationAxisConfidence:candidate.orientationAxisConfidence,
        orientationAxisSkewness:candidate.orientationAxisSkewness,
        orientationPolarityHint:candidate.orientationPolarityHint,
        orientationPolarityConfidence:candidate.orientationPolarityConfidence,
        facingDirectionAvailable:false,orientationRequiresVisualReview:true
      })): [];
    const brightOrientationSequence=typeof observationApi.summarizeBrightMarkerOrientationAcrossFrames==='function'
      ?observationApi.summarizeBrightMarkerOrientationAcrossFrames(frames.map(frame=>({
        candidates:Array.isArray(frame.candidates)?frame.candidates:[]
      })),{minFrames:Math.min(3,frames.length)}):{
        available:false,ambiguous:true,stable:false,facingDirectionAvailable:false,
        playerIdentityVerified:false,canGuideMovement:false,
        reason:'تحليل ثبات قطبية المؤشر عبر الإطارات غير متاح.'
      };

    const markerAxisRotationRelation=typeof observationApi.compareMarkerAxisChangesWithBackgroundRotation==='function'
      ?observationApi.compareMarkerAxisChangesWithBackgroundRotation(frames.map(frame=>({
        capturedAtMs:frame.capturedAtMs,candidates:Array.isArray(frame.candidates)?frame.candidates:[]
      })),backgroundRotation.slice(-(Math.min(3,frames.length)-1)),{minFrames:Math.min(3,frames.length),maxFrameGapMs})
      :{available:false,ambiguous:true,stable:false,relation:'indeterminate',
        shapeAxisFacingAvailable:false,cameraRotationVerified:false,canGuideMovement:false,
        requiresVisualReview:true,reason:'مقارنة تغير محور الشكل بدوران الخلفية غير متاحة.'};

    const markerShapeMotionRelation=typeof observationApi.compareMarkerShapeAxisWithRelativeMotion==='function'
      ?observationApi.compareMarkerShapeAxisWithRelativeMotion(brightOrientationSequence,markerBackgroundMotion)
      :{available:false,ambiguous:true,relation:'indeterminate',facingDirectionAvailable:false,
        canGuideMovement:false,requiresVisualReview:true,
        reason:'مقارنة محور شكل المؤشر بالحركة النسبية غير متاحة.'};

    const backgroundStability=typeof observationApi.assessBackgroundTransformStability==='function'
      ?observationApi.assessBackgroundTransformStability(backgroundMotion,backgroundScale,backgroundRotation)
      :Object.freeze({available:false,stable:false,canInferPlayerPosition:false,canGuideMovement:false,
        reason:'تقييم استقرار التحول الهندسي غير متاح.'});
    const rotationValues=backgroundRotation.filter(item=>item.available===true&&Number.isFinite(item.rotationDegrees)).map(item=>item.rotationDegrees).sort((a,b)=>a-b);
    const rotationComplete=backgroundRotation.length===frames.length-1&&rotationValues.length===backgroundRotation.length;
    const rotationMedian=rotationValues.length
      ?(rotationValues.length%2
        ?rotationValues[(rotationValues.length-1)/2]
        :(rotationValues[rotationValues.length/2-1]+rotationValues[rotationValues.length/2])/2)
      :null;
    const rotationAbsoluteDeviations=rotationMedian===null?[]:rotationValues
      .map(value=>Math.abs(value-rotationMedian)).sort((a,b)=>a-b);
    const rotationMad=rotationAbsoluteDeviations.length
      ?(rotationAbsoluteDeviations.length%2
        ?rotationAbsoluteDeviations[(rotationAbsoluteDeviations.length-1)/2]
        :(rotationAbsoluteDeviations[rotationAbsoluteDeviations.length/2-1]+rotationAbsoluteDeviations[rotationAbsoluteDeviations.length/2])/2)
      :null;
    const nonZeroRotationValues=rotationValues.filter(value=>Math.abs(value)>=0.25);
    const dominantDirection=nonZeroRotationValues.length
      ?Math.sign(nonZeroRotationValues.reduce((sum,value)=>sum+Math.sign(value),0)):0;
    const directionAgreement=nonZeroRotationValues.length&&dominantDirection
      ?nonZeroRotationValues.filter(value=>Math.sign(value)===dominantDirection).length/nonZeroRotationValues.length
      :null;
    const backgroundRotationSummary=Object.freeze({
      available:rotationComplete&&rotationValues.length>0,
      medianDegrees:rotationMedian===null?null:Number(rotationMedian.toFixed(2)),
      minDegrees:rotationValues.length?Math.min(...rotationValues):null,
      maxDegrees:rotationValues.length?Math.max(...rotationValues):null,
      medianAbsoluteDeviationDegrees:rotationMad===null?null:Number(rotationMad.toFixed(2)),
      dominantDirection:dominantDirection>0?'positive':dominantDirection<0?'negative':'unclear',
      directionAgreement:directionAgreement===null?null:Number(directionAgreement.toFixed(3)),
      directionConsistent:directionAgreement!==null&&directionAgreement>=0.67,
      pairCount:rotationValues.length,
      stable:rotationComplete&&backgroundStability.available===true&&backgroundStability.stable===true&&
        rotationMad!==null&&rotationMad<=1.25,
      backgroundRotationVerified:false,playerFacingDirectionAvailable:false,
      canInferPlayerPosition:false,canGuideMovement:false,
      reason:rotationComplete
        ?'ملخص إحصائي لدوران الخلفية بين الإطارات؛ الاتساق لا يثبت اتجاه مواجهة الشخصية.'
        :'تعذر تجميع دوران موثوق لكل أزواج الإطارات؛ توجد تقديرات مفقودة أو ملتبسة.'
    });
    const finalSnapshot=await getFrameSnapshot();
    if(!finalSnapshot||typeof finalSnapshot.dataUrl!=='string'||!finalSnapshot.dataUrl.startsWith('data:image/')||
      !Number.isFinite(finalSnapshot.capturedAtMs)||finalSnapshot.capturedAtMs!==previous||
      finalSnapshot.dataUrl!==lastCapturedFrame.dataUrl)
      throw new Error('وصل إطار أحدث أو تغيّر محتوى الإطار أثناء حساب التشخيصات؛ أُلغيت النتيجة قبل اعتماد المعاينة.');
    return Object.freeze({tracking,chromaticTracking,multiCandidateTracking,detectorCorroboration:Object.freeze(detectorCorroboration),backgroundMotion:Object.freeze(backgroundMotion),backgroundScale:Object.freeze(backgroundScale),backgroundRotation:Object.freeze(backgroundRotation),backgroundRotationSummary,backgroundStability,diagnostics,chromaticDiagnostics,
      chromaticFrameCandidates:Object.freeze(latestChromaticCandidates),
      markerReferenceFrames:Object.freeze(markerReferenceFrames),      markerReferenceCandidateSequences:buildBrightCandidateReferenceSequences(frames).sequences,
      brightFrameCandidates:Object.freeze(latestBrightCandidates),
      brightOrientationSequence:Object.freeze(brightOrientationSequence),
      markerBackgroundMotion:Object.freeze(markerBackgroundMotion),
      markerShapeMotionRelation:Object.freeze(markerShapeMotionRelation),
      markerAxisRotationRelation:Object.freeze(markerAxisRotationRelation),
      chromaticFrameCapturedAtMs:latestChromaticFrame?.capturedAtMs??null,
      previewDataUrl:finalSnapshot.dataUrl,latestCapturedAtMs:finalSnapshot.capturedAtMs,
      frameCount:frames.length,captureRestartCount:restartCount,canGuideMovement:false});
  }

  function decodeDataUrlToImageData(dataUrl){
    return new Promise((resolve,reject)=>{
      if(typeof Image==='undefined'||typeof document==='undefined'){reject(new Error('فك الصور يتطلب WebView.'));return;}
      const image=new Image();
      image.onload=()=>{
        try{
          const canvas=document.createElement('canvas');
          canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
          const context=canvas.getContext('2d',{willReadFrequently:true});
          if(!context)throw new Error('تعذر إنشاء مساحة تحليل الصورة.');
          context.drawImage(image,0,0);
          resolve(context.getImageData(0,0,canvas.width,canvas.height));
        }catch(error){reject(error);}
      };
      image.onerror=()=>reject(new Error('تعذر فك صورة إطار الشاشة.'));
      image.src=dataUrl;
    });
  }

  return {waitForNewSnapshot,analyzeRecentFrames,decodeDataUrlToImageData};
});
