'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createGenshinMapCatalogIndexedDBStore,DB_VERSION}=require('../core/genshin-map-catalog-indexeddb');

test('requires IndexedDB instead of silently falling back to localStorage',()=>{
  assert.throws(()=>createGenshinMapCatalogIndexedDBStore({indexedDB:null}),/IndexedDB غير متاح/);
});

test('exposes asynchronous catalog operations when an IndexedDB provider exists',()=>{
  const provider={open(){return {}}};
  const store=createGenshinMapCatalogIndexedDBStore({indexedDB:provider});
  assert.equal(DB_VERSION,2,'existing databases migrate to marker-status schema v2');
  for(const method of ['load','list','importData','findObjectiveCandidates','stats','getMarkerStatuses','getAllMarkerStatuses','setMarkerStatus','statsByRegionType','exportData']){
    assert.equal(typeof store[method],'function');
  }
});

test('map UI exposes a guarded player-position assessment helper',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require('node:path').join(__dirname,'../core/genshin-map-catalog-ui.js'),'utf8');
  assert.match(source,/window\.assessGenshinWaypointFromPlayerPosition=/);
  assert.match(source,/assessPlayerRelativeWaypoint\(candidate,playerPosition,options\)/);
});

test('map UI exposes candidate lookup without treating suggestions as navigation commands',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require('node:path').join(__dirname,'../core/genshin-map-catalog-ui.js'),'utf8');
  assert.match(source,/window\.findGenshinObjectiveMapCandidates=async/);
  assert.match(source,/store\.findObjectiveCandidates\(\{goal,visibleText,region,limit\}\)/);
});


test('releases the cached IndexedDB connection when another context upgrades the database',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require.resolve('../core/genshin-map-catalog-indexeddb'),'utf8');
  assert.ok(source.includes('db.onversionchange=()=>{\n            db.close();\n            if(databasePromise===cachedOpen)databasePromise=null;\n          };'));
});


test('updates imported marker records while keeping progress statuses in a separate store',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require.resolve('../core/genshin-map-catalog-indexeddb'),'utf8');
  assert.match(source,/const known=new Set\(existing\);\s*let added=0,updated=0;/);
  assert.match(source,/if\(known\.has\(marker\.id\)\)updated\+\+;\s*else\{added\+\+;known\.add\(marker\.id\);\}\s*markerStore\.put\(\{\.\.\.marker\}\);/);
  assert.match(source,/return \{added,updated,total:known\.size,source:doc\.source\.name\};/);
  assert.match(source,/const db=await open\(\),tx=db\.transaction\(\[MARKERS,SOURCES\],'readwrite'\)/);
  assert.match(source,/tx\.objectStore\(MARKER_STATUS\)\.put\(\{markerId,status,updatedAt:Date\.now\(\)\}\)/);
});


test('rejects cross-region marker ID collisions before changing any imported records',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require.resolve('../core/genshin-map-catalog-indexeddb'),'utf8');
  assert.match(source,/const existingMarkers=await requestResult\(markerStore\.getAll\(\)\);/);
  assert.match(source,/existingMarker&&existingMarker\.region!==marker\.region/);
  assert.match(source,/tx\.abort\(\);[\s\S]*?تعارض معرّف الموقع بين منطقتين/);
  assert.match(source,/const known=new Set\(existingById\.keys\(\)\);/);
});


test('loads large official map source files sequentially instead of retaining five raw texts together',()=>{
  const fs=require('node:fs');
  const source=fs.readFileSync(require('node:path').join(__dirname,'../core/genshin-map-catalog-ui.js'),'utf8');
  assert.match(source,/for\(const key of keys\)\{\s*const raw=await readFile\(\$\(fileIds\[key\]\)\.files\[0\]\);\s*sourceFiles\[key\]=window\.GenshinOfficialMapAdapter\.parseRecords\(raw,key\);\s*\}/);
  assert.doesNotMatch(source,/Promise\.all\(keys\.map\(key=>readFile/);
});
