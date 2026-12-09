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

test('calibrates minimap-to-world affine transform with an independent validation anchor',()=>{
  const {calibrateWorldTransform,projectPlayerPosition}=require('../core/genshin-minimap-observation');
  const transform=calibrateWorldTransform({
    mapId:'teyvat-main',region:'Mondstadt',floor:'Ground',
    anchors:[
      {minimap:{x:0,y:0},world:{x:0,y:0}},
      {minimap:{x:1,y:0},world:{x:100,y:0}},
      {minimap:{x:0,y:1},world:{x:0,y:100}},
      {minimap:{x:1,y:1},world:{x:100,y:100}}
    ]
  });
  const rect=rectangle({x:0,y:0},{x:1,y:1});
  const observation=buildObservation({rect,playerMarker:{x:0.25,y:0.75},frameCapturedAtMs:9000,nowMs:9500});
  const projected=projectPlayerPosition(observation,transform,{nowMs:9500});
  assert.equal(projected.available,true);
  assert.equal(projected.x,25);
  assert.equal(projected.y,75);
  assert.equal(projected.verified,false);
  assert.equal(projected.canGuideMovement,false);
});

test('rejects degenerate or inconsistent world calibration anchors',()=>{
  const {calibrateWorldTransform}=require('../core/genshin-minimap-observation');
  assert.throws(()=>calibrateWorldTransform({mapId:'m',region:'A',anchors:[
    {minimap:{x:0,y:0},world:{x:0,y:0}},
    {minimap:{x:0.5,y:0},world:{x:1,y:0}},
    {minimap:{x:1,y:0},world:{x:2,y:0}},
    {minimap:{x:0,y:1},world:{x:0,y:1}}
  ]}),/خط واحد/);
  assert.throws(()=>calibrateWorldTransform({mapId:'m',region:'A',anchors:[
    {minimap:{x:0,y:0},world:{x:0,y:0}},
    {minimap:{x:1,y:0},world:{x:100,y:0}},
    {minimap:{x:0,y:1},world:{x:0,y:100}},
    {minimap:{x:1,y:1},world:{x:150,y:100}}
  ]}),/فشل تحقق/);
});

test('rejects stale minimap observations during world projection',()=>{
  const {calibrateWorldTransform,projectPlayerPosition}=require('../core/genshin-minimap-observation');
  const transform=calibrateWorldTransform({mapId:'m',region:'A',anchors:[
    {minimap:{x:0,y:0},world:{x:0,y:0}},
    {minimap:{x:1,y:0},world:{x:10,y:0}},
    {minimap:{x:0,y:1},world:{x:0,y:10}},
    {minimap:{x:1,y:1},world:{x:10,y:10}}
  ]});
  const observation=buildObservation({rect:rectangle({x:0,y:0},{x:1,y:1}),playerMarker:{x:0.5,y:0.5},frameCapturedAtMs:1000,nowMs:1100});
  const result=projectPlayerPosition(observation,transform,{nowMs:5000});
  assert.equal(result.available,false);
  assert.equal(result.canGuideMovement,false);
});
