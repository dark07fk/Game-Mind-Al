'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRecentFrames}=require('../core/genshin-minimap-capture');

function observationApi(){
  return {
    findBrightMarkerCandidates(_image,{rect}){
      assert.deepEqual(rect,{left:0.7,top:0.05,right:0.95,bottom:0.3});
      return {available:true,ambiguous:false,candidates:[{center:{x:0.82,y:0.17}}],reason:'مرشح واحد',diagnostics:{componentsScanned:2,rejected:{tooSmall:1,tooLarge:0,shape:0,density:0},thresholds:{maxArea:90}}};
    },
    findChromaticMarkerCandidates(){
      return {available:true,ambiguous:false,candidates:[{
        center:{x:0.82,y:0.17},meanColor:{r:210,g:80,b:50},aspectRatio:1.2,pixelArea:12,density:0.75
      }],reason:'مرشح ملون',diagnostics:{componentsScanned:1}};
    },
    analyzeChromaticCandidateSequence(frames,{nowCapturedAtMs,minFrames}){
      assert.equal(frames.length,minFrames);
      assert.deepEqual(frames.map(x=>x.capturedAtMs),[100,200,300]);
      assert.deepEqual(frames.map(x=>[x.imageWidth,x.imageHeight]),[[1,1],[1,1],[1,1]]);
      assert.equal(nowCapturedAtMs,300);
      return {available:true,stable:true,framesObserved:3,maxObservedColorDelta:2,maxObservedAspectDelta:0.1,
        iconTypeRecognized:false,playerIdentityVerified:false,canGuideMovement:false};
    },
    analyzeMarkerFrameSequence(frames,{nowCapturedAtMs,minFrames}){
      assert.equal(frames.length,minFrames);
      assert.deepEqual(frames.map(x=>x.capturedAtMs),[100,200,300]);
      assert.equal(nowCapturedAtMs,300);
      return {available:true,stable:true,ambiguous:false,center:{x:0.82,y:0.17},canGuideMovement:false};
    }
  };
}

test('captures three strictly newer frames and returns a preview without enabling movement',async()=>{
  const stamps=[100,200,300,300];
  const result=await analyzeRecentFrames({
    getFrameSnapshot:async()=>({dataUrl:'data:image/jpeg;base64,AA==',capturedAtMs:stamps.shift()}),
    decodeImageData:async()=>({width:1,height:1,data:new Uint8ClampedArray(4)}),
    rect:{left:0.7,top:0.05,right:0.95,bottom:0.3},
    observationApi:observationApi()
  });
  assert.equal(result.tracking.available,true);
  assert.equal(result.frameCount,3);
  assert.equal(result.diagnostics.length,3);
  assert.equal(result.diagnostics[0].candidateCount,1);
  assert.equal(result.diagnostics[0].detector.rejected.tooSmall,1);
  assert.equal(result.diagnostics[0].reason,'مرشح واحد');
  assert.equal(result.chromaticDiagnostics.length,3);
  assert.equal(result.chromaticDiagnostics[0].candidateCount,2);
  assert.equal(result.chromaticDiagnostics[0].ambiguous,false);
  assert.equal(result.chromaticTracking.available,true);
  assert.equal(result.chromaticTracking.iconTypeRecognized,false);
  assert.equal(result.chromaticTracking.canGuideMovement,false);
  assert.equal(result.previewDataUrl.startsWith('data:image/'),true);
  assert.equal(result.canGuideMovement,false);
});

test('rejects duplicate timestamps instead of reusing a captured frame',async()=>{
  const stamps=[100,100,100,100,100];
  await assert.rejects(()=>analyzeRecentFrames({
    getFrameSnapshot:async()=>({dataUrl:'data:image/jpeg;base64,AA==',capturedAtMs:stamps.shift()}),
    decodeImageData:async()=>({width:1,height:1,data:new Uint8ClampedArray(4)}),
    rect:{left:0.7,top:0.05,right:0.95,bottom:0.3},
    observationApi:observationApi(),
    timeoutMs:5
  }),/إطار شاشة أحدث/);
});


test('rejects frame sequences when captured screen dimensions change',async()=>{
  const stamps=[100,200,300];
  const sizes=[{width:100,height:100},{width:100,height:100},{width:120,height:100}];
  await assert.rejects(()=>analyzeRecentFrames({
    getFrameSnapshot:async()=>({dataUrl:'data:image/jpeg;base64,AA==',capturedAtMs:stamps.shift()}),
    decodeImageData:async()=>({...sizes.shift(),data:new Uint8ClampedArray(4)}),
    rect:{left:0.7,top:0.05,right:0.95,bottom:0.3},
    observationApi:observationApi()
  }),/تغيّر حجم إطارات الشاشة/);
});

test('returns per-frame diagnostics even when no stable marker can be tracked',async()=>{
  const stamps=[100,200,300,300];
  const api={
    findBrightMarkerCandidates(){return {available:false,ambiguous:true,candidates:[],reason:'لم يُعثر على مرشح.',diagnostics:{componentsScanned:4,rejected:{tooSmall:3,tooLarge:1,shape:0,density:0}}};},
    analyzeMarkerFrameSequence(){return {available:false,ambiguous:true,stable:false,reason:'لا يوجد مرشح ثابت.',canGuideMovement:false};}
  };
  const result=await analyzeRecentFrames({
    getFrameSnapshot:async()=>({dataUrl:'data:image/jpeg;base64,AA==',capturedAtMs:stamps.shift()}),
    decodeImageData:async()=>({width:1,height:1,data:new Uint8ClampedArray(4)}),
    rect:{left:0.7,top:0.05,right:0.95,bottom:0.3},
    observationApi:api
  });
  assert.equal(result.tracking.available,false);
  assert.equal(result.diagnostics.length,3);
  assert.equal(result.diagnostics[1].candidateCount,0);
  assert.equal(result.diagnostics[1].detector.rejected.tooLarge,1);
  assert.equal(result.canGuideMovement,false);
});
