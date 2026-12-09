'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {suggestRegionFromOcr,suggestFloorFromOcr,compareRegionIdentity,confirmRegionSuggestion,confirmFloorSuggestion,compareFloorIdentity}=require('../core/genshin-map-identity-observer');
const regions=[
 {id:'Mondstadt',name:'Mondstadt',label:'موندشتات',aliases:['City of Freedom']},
 {id:'Liyue',name:'Liyue',label:'ليوِييه'},
 {id:'Enkanomiya',name:'Enkanomiya',label:'إنكانوميا'}
];

test('suggests one region from an explicit OCR label without auto-confirming it',()=>{
 const result=suggestRegionFromOcr({text:'Mondstadt City'},regions);
 assert.equal(result.available,true);
 assert.equal(result.confirmed,false);
 assert.equal(result.candidate.mapId,'Mondstadt');
 assert.equal(confirmRegionSuggestion(result).available,false);
});

test('matches Arabic region labels after normalization',()=>{
 const result=suggestRegionFromOcr('منطقة موندشتات',regions);
 assert.equal(result.available,true);
 assert.equal(result.candidate.region,'Mondstadt');
});

test('rejects ambiguous OCR containing multiple region names',()=>{
 const result=suggestRegionFromOcr('Mondstadt then Liyue',regions);
 assert.equal(result.available,false);
 assert.equal(result.ambiguous,true);
 assert.equal(result.candidates.length,2);
});

test('does not infer floor from region text and requires explicit user confirmation',()=>{
 const result=suggestRegionFromOcr('Enkanomiya',regions);
 const confirmed=confirmRegionSuggestion(result,{userConfirmed:true});
 assert.equal(confirmed.available,true);
 assert.equal(confirmed.floor,null);
 assert.equal(confirmed.confirmed,true);
});

test('rejects missing or unknown OCR identity text',()=>{
 assert.equal(suggestRegionFromOcr('',regions).available,false);
 assert.equal(suggestRegionFromOcr('A random dialogue line',regions).available,false);
});

test('reports a possible region change without mutating the current identity',()=>{
 const suggestion=suggestRegionFromOcr('Liyue Harbor',regions);
 const current={mapId:'Mondstadt',region:'Mondstadt',floor:'Ground'};
 const change=compareRegionIdentity(current,suggestion);
 assert.equal(change.available,true);
 assert.equal(change.changed,true);
 assert.equal(current.region,'Mondstadt');
 assert.equal(current.floor,'Ground');
});

test('reports unchanged region when OCR suggestion matches current identity',()=>{
 const suggestion=suggestRegionFromOcr('Mondstadt',regions);
 const change=compareRegionIdentity({mapId:'Mondstadt',region:'Mondstadt'},suggestion);
 assert.equal(change.changed,false);
});

test('suggests a floor only when OCR matches one imported floor label',()=>{
 const floors=[{name:'Underground'},{name:'Ground'}];
 const result=suggestFloorFromOcr('Underground',floors);
 assert.equal(result.available,true);
 assert.equal(result.confirmed,false);
 assert.equal(result.candidate.floor,'Underground');
 assert.equal(confirmFloorSuggestion(result).available,false);
});

test('rejects ambiguous or absent imported floor labels',()=>{
 assert.equal(suggestFloorFromOcr('Ground and Underground',[{name:'Ground'},{name:'Underground'}]).ambiguous,true);
 assert.equal(suggestFloorFromOcr('A dialogue line',[{name:'Ground'}]).available,false);
 assert.equal(suggestFloorFromOcr('Ground',[]).available,false);
});

test('floor identity is applied only after explicit confirmation',()=>{
 const result=suggestFloorFromOcr('Underground',[{name:'Underground'}]);
 const confirmed=confirmFloorSuggestion(result,{userConfirmed:true});
 assert.equal(confirmed.available,true);
 assert.equal(confirmed.floor,'Underground');
 assert.equal(confirmed.confirmed,true);
});

test('detects a possible floor change without mutating the saved floor',()=>{
 const currentFloor='Ground';
 const suggestion=suggestFloorFromOcr('Underground',[{name:'Ground'},{name:'Underground'}]);
 const comparison=compareFloorIdentity(currentFloor,suggestion);
 assert.equal(comparison.changed,true);
 assert.equal(currentFloor,'Ground');
});
