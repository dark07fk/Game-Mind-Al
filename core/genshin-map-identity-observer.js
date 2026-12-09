'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinMapIdentityObserver=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  function normalize(value){
    return String(value||'').normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g,'')
      .replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
  }
  function suggestRegionFromOcr(ocrResult,regions){
    const text=normalize(typeof ocrResult==='string'?ocrResult:ocrResult&&ocrResult.text);
    if(!text)return {available:false,ambiguous:false,reason:'لم يُستخرج نص OCR صالح.'};
    if(!Array.isArray(regions)||!regions.length)return {available:false,ambiguous:false,reason:'قائمة المناطق غير متاحة.'};
    const matches=[];
    for(const item of regions){
      if(!item||typeof item.id!=='string'||!item.id.trim())continue;
      const aliases=[item.id,item.name,item.label,...(Array.isArray(item.aliases)?item.aliases:[])]
        .filter(value=>typeof value==='string'&&value.trim()).map(normalize).filter(Boolean);
      const found=aliases.find(alias=>(' '+text+' ').includes(' '+alias+' '));
      if(found)matches.push({mapId:item.id,region:item.id,matchedAlias:found});
    }
    const unique=[...new Map(matches.map(item=>[item.mapId,item])).values()];
    if(unique.length!==1)return {
      available:false,ambiguous:unique.length>1,
      candidates:unique,
      reason:unique.length?'ظهر أكثر من اسم منطقة؛ يلزم اختيار يدوي.':'لم يظهر اسم منطقة معروف بوضوح في نص OCR.'
    };
    return {available:true,confirmed:false,candidate:unique[0],
      reason:'اقتراح مستخرج من نص OCR فقط؛ يجب أن يؤكده المستخدم، ولا يحدد الطابق.'};
  }
  function suggestFloorFromOcr(ocrResult,floorRecords){
    const text=normalize(typeof ocrResult==='string'?ocrResult:ocrResult&&ocrResult.text);
    if(!text)return {available:false,ambiguous:false,reason:'لم يُستخرج نص OCR صالح للطابق.'};
    if(!Array.isArray(floorRecords)||!floorRecords.length)
      return {available:false,ambiguous:false,reason:'لا توجد بيانات طوابق مستوردة لهذه المنطقة.'};
    const matches=[];
    for(const record of floorRecords){
      if(!record||typeof record.name!=='string'||!record.name.trim())continue;
      const aliases=[record.name,...(Array.isArray(record.aliases)?record.aliases:[])]
        .filter(value=>typeof value==='string'&&value.trim()).map(normalize).filter(Boolean);
      const matchedAlias=aliases.find(alias=>(' '+text+' ').includes(' '+alias+' '));
      if(matchedAlias)matches.push({floor:record.name,matchedAlias});
    }
    const unique=[...new Map(matches.map(item=>[item.floor,item])).values()];
    if(unique.length!==1)return {available:false,ambiguous:unique.length>1,candidates:unique,
      reason:unique.length?'ظهر أكثر من طابق في نص OCR؛ يلزم اختيار يدوي.':'لم يظهر اسم طابق مستورد بوضوح في نص OCR.'};
    return {available:true,confirmed:false,candidate:unique[0],
      reason:'اقتراح الطابق مستخرج من بيانات المواقع المستوردة وOCR؛ يحتاج تأكيد المستخدم.'};
  }
  function compareFloorIdentity(currentFloor,suggestion){
    if(!suggestion||suggestion.available!==true||!suggestion.candidate)
      return {available:false,changed:false,reason:'لا يوجد اقتراح طابق للمقارنة.'};
    const current=typeof currentFloor==='string'?currentFloor.trim():'';
    if(!current)return {available:true,changed:false,firstDetection:true,candidate:suggestion.candidate};
    const changed=current!==suggestion.candidate.floor;
    return {available:true,changed,firstDetection:false,candidate:suggestion.candidate,
      reason:changed?'اقتراح OCR يختلف عن الطابق الحالي؛ لا تغيّره قبل التأكيد.':'اقتراح OCR يطابق الطابق الحالي.'};
  }
  function confirmFloorSuggestion(suggestion,{userConfirmed=false}={}){
    if(!suggestion||suggestion.available!==true||!suggestion.candidate)
      return {available:false,reason:'لا يوجد اقتراح طابق وحيد صالح.'};
    if(userConfirmed!==true)return {available:false,reason:'يلزم تأكيد المستخدم الصريح للطابق.'};
    return {available:true,confirmed:true,floor:suggestion.candidate.floor,
      source:'user_confirmed_imported_catalog_ocr'};
  }

  function compareRegionIdentity(currentIdentity,suggestion){
    if(!suggestion||suggestion.available!==true||!suggestion.candidate)
      return {available:false,changed:false,reason:'لا توجد هوية OCR مرشحة للمقارنة.'};
    const currentMap=typeof currentIdentity?.mapId==='string'?currentIdentity.mapId.trim():'';
    const currentRegion=typeof currentIdentity?.region==='string'?currentIdentity.region.trim():'';
    if(!currentMap&&!currentRegion)return {available:true,changed:false,firstDetection:true,
      candidate:suggestion.candidate,reason:'هذا أول اقتراح؛ لا توجد هوية سابقة للمقارنة.'};
    const changed=currentMap!==suggestion.candidate.mapId||currentRegion!==suggestion.candidate.region;
    return {available:true,changed,firstDetection:false,candidate:suggestion.candidate,
      reason:changed?'اكتُشف اختلاف بين اقتراح OCR وهوية المنطقة الحالية؛ لا تُحدّث الهوية قبل التأكيد.':'اقتراح OCR يطابق هوية المنطقة الحالية.'};
  }

  function confirmRegionSuggestion(suggestion,{userConfirmed=false}={}){
    if(!suggestion||suggestion.available!==true||!suggestion.candidate)
      return {available:false,reason:'لا يوجد اقتراح وحيد صالح لتأكيده.'};
    if(userConfirmed!==true)return {available:false,reason:'يلزم تأكيد المستخدم الصريح.'};
    return {available:true,confirmed:true,mapId:suggestion.candidate.mapId,
      region:suggestion.candidate.region,floor:null,
      source:'user_confirmed_ocr_region_suggestion'};
  }
  return {normalize,suggestRegionFromOcr,suggestFloorFromOcr,compareRegionIdentity,confirmRegionSuggestion,confirmFloorSuggestion,compareFloorIdentity};
});
