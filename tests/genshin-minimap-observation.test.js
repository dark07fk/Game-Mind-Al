'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {rectangle,buildObservation}=require('../core/genshin-minimap-observation');

test('builds a normalized minimap frame from two manually selected corners',()=>{
  assert.deepEqual(rectangle({x:0.7,y:0.05},{x:0.96,y:0.34}),{
    left:0.7,top:0.05,right:0.96,bottom:0.34
  });
});

test('records player marker only as a pixel-relative observation, never world coordinates',()=>{
  const rect=rectangle({x:0.7,y:0.05},{x:0.96,y:0.34});
  const result=buildObservation({
    rect,playerMarker:{x:0.83,y:0.195},frameCapturedAtMs:9000,nowMs:9500
  });
  assert.equal(result.available,true);
  assert.equal(result.source,'manually_calibrated_minimap_pixels');
  assert.equal(result.worldPositionVerified,false);
  assert.equal(result.canGuideMovement,false);
  assert.ok(Math.abs(result.minimapRelativePoint.x-0.5)<1e-12);
  assert.ok(Math.abs(result.minimapRelativePoint.y-0.5)<1e-12);
  assert.equal('mapId' in result,false);
  assert.equal('worldX' in result,false);
});

test('rejects tiny, inverted, out-of-frame minimap rectangles and marker points',()=>{
  assert.throws(()=>rectangle({x:0.8,y:0.2},{x:0.81,y:0.21}),/صغيرة/);
  assert.throws(()=>rectangle({x:0.9,y:0.2},{x:0.8,y:0.4}),/صغيرة/);
  const rect=rectangle({x:0.7,y:0.05},{x:0.96,y:0.34});
  const outside=buildObservation({rect,playerMarker:{x:0.5,y:0.2},frameCapturedAtMs:9000,nowMs:9500});
  assert.equal(outside.available,false);
  assert.equal(outside.canGuideMovement,false);
});

test('rejects stale or invalid frame timestamps',()=>{
  const rect=rectangle({x:0.7,y:0.05},{x:0.96,y:0.34});
  for(const frameCapturedAtMs of [0,NaN,1000]){
    const result=buildObservation({rect,playerMarker:{x:0.8,y:0.2},frameCapturedAtMs,nowMs:10000});
    assert.equal(result.available,false);
    assert.equal(result.worldPositionVerified,false);
  }
});
