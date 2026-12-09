'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {suggestRegionFromOcr,confirmRegionSuggestion}=require('../core/genshin-map-identity-observer');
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
