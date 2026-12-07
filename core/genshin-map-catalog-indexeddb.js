'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinMapCatalogIndexedDB=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const DB_VERSION=1;
  const DEFAULT_DB='game-mind-al.genshin-map-catalog';
  const MARKERS='markers', SOURCES='sources';

  function requestResult(request){
    return new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('فشل طلب قاعدة البيانات'));
    });
  }
  function transactionDone(transaction){
    return new Promise((resolve,reject)=>{
      transaction.oncomplete=()=>resolve();
      transaction.onabort=()=>reject(transaction.error||new Error('أُلغيت معاملة قاعدة البيانات'));
      transaction.onerror=()=>reject(transaction.error||new Error('فشلت معاملة قاعدة البيانات'));
    });
  }
  function createGenshinMapCatalogIndexedDBStore({indexedDB=root&&root.indexedDB,name=DEFAULT_DB}={}){
    if(!indexedDB||typeof indexedDB.open!=='function')throw new Error('IndexedDB غير متاح في هذا المتصفح');
    let databasePromise=null;
    function open(){
      if(databasePromise)return databasePromise;
      databasePromise=new Promise((resolve,reject)=>{
        const request=indexedDB.open(name,DB_VERSION);
        request.onupgradeneeded=()=>{
          const db=request.result;
          if(!db.objectStoreNames.contains(MARKERS))db.createObjectStore(MARKERS,{keyPath:'id'});
          if(!db.objectStoreNames.contains(SOURCES))db.createObjectStore(SOURCES,{keyPath:'key'});
        };
        request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db);};
        request.onerror=()=>reject(request.error||new Error('تعذر فتح قاعدة بيانات الخرائط'));
        request.onblocked=()=>reject(new Error('قاعدة بيانات الخرائط محجوبة من تبويب آخر'));
      }).catch(error=>{databasePromise=null;throw error;});
      return databasePromise;
    }
    async function load(){
      const db=await open(),tx=db.transaction([MARKERS,SOURCES],'readonly');
      const done=transactionDone(tx);
      const [markers,sources]=await Promise.all([
        requestResult(tx.objectStore(MARKERS).getAll()),
        requestResult(tx.objectStore(SOURCES).getAll())
      ]);
      await done;
      return {total:markers.length,sources:sources.map(s=>s.source)};
    }
    async function list(filters={}){
      const db=await open(),tx=db.transaction(MARKERS,'readonly'),done=transactionDone(tx);
      const rows=await requestResult(tx.objectStore(MARKERS).getAll());
      await done;
      return rows.filter(m=>(!filters.region||m.region===filters.region)&&(!filters.type||m.type===filters.type));
    }
    async function importData(raw){
      if(!root.GenshinMapCatalog)throw new Error('وحدة التحقق من فهرس الخرائط غير محملة');
      const doc=root.GenshinMapCatalog.normalizeDocument(raw);
      const db=await open(),tx=db.transaction([MARKERS,SOURCES],'readwrite');
      const done=transactionDone(tx),markerStore=tx.objectStore(MARKERS),sourceStore=tx.objectStore(SOURCES);
      const existing=await requestResult(markerStore.getAllKeys());
      const known=new Set(existing),additions=doc.markers.filter(m=>!known.has(m.id));
      for(const marker of additions)markerStore.put({...marker});
      const sourceKey=doc.source.name+'|'+doc.source.url;
      const sourceExists=await requestResult(sourceStore.get(sourceKey));
      if(!sourceExists)sourceStore.put({key:sourceKey,source:doc.source});
      await done;
      return {added:additions.length,duplicates:doc.markers.length-additions.length,total:existing.length+additions.length,source:doc.source.name};
    }
    async function stats(region){
      const markers=await list(region?{region}:{});
      const types=root.GenshinMapCatalog.TYPES;
      return {region:region||null,total:markers.length,byType:types.map(type=>({type,count:markers.filter(m=>m.type===type).length})).filter(x=>x.count)};
    }
    async function exportData(){
      const markers=await list();
      return JSON.stringify({version:root.GenshinMapCatalog.VERSION,source:{name:'Game-Mind-Al local catalog',url:'',license:'user-managed'},markers},null,2);
    }
    return Object.freeze({load,list,importData,stats,exportData});
  }
  return Object.freeze({DB_VERSION,DEFAULT_DB,createGenshinMapCatalogIndexedDBStore});
});
