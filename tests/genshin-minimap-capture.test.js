'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRecentFrames}=require('../core/genshin-minimap-capture');

function observationApi(){
  return {
    findBrightMarkerCandidates(_image,{rect}){
      assert.deepEqual(rect,{left:0.7,top:0.05,right:0.95,bottom:0.3});
      return {available:true,ambiguous:false,candidates:[{center:{x:0.82,y:0.17}}]};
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
