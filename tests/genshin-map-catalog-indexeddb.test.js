'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createGenshinMapCatalogIndexedDBStore}=require('../core/genshin-map-catalog-indexeddb');

test('requires IndexedDB instead of silently falling back to localStorage',()=>{
  assert.throws(()=>createGenshinMapCatalogIndexedDBStore({indexedDB:null}),/IndexedDB غير متاح/);
});

test('exposes asynchronous catalog operations when an IndexedDB provider exists',()=>{
  const provider={open(){return {}}};
  const store=createGenshinMapCatalogIndexedDBStore({indexedDB:provider});
  for(const method of ['load','list','importData','stats','exportData']){
    assert.equal(typeof store[method],'function');
  }
});
