'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinOfficialMapAdapter=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const SOURCE_URL='https://github.com/kxxoling/genshin-map-data';
  const LABELS_AR=Object.freeze({
    1:'نقاط الانتقال',2:'تمثال السبعة',3:'نقطة انتقال',154:'نطاق',
    4:'مقتنيات نادرة',5:'عين الريح',6:'عين الأرض',194:'عين البرق',403:'عين الطبيعة',
    508:'عين الماء',626:'عين اللهب',694:'عين القمر',833:'عين الجليد',
    13:'صناديق العالم',17:'صندوق عادي',44:'صندوق متقن',45:'صندوق ثمين',46:'صندوق فاخر',269:'صندوق استثنائي',
    186:'ألغاز وصناديق الألغاز',8:'ضريح أعماق موندشتات',9:'ضريح أعماق ليويه',
    212:'ضريح أعماق إينازوما',411:'ضريح أعماق سوميرو',509:'ضريح أعماق فونتين',
    577:'ضريح أعماق ناتلان',703:'ضريح أعماق المنطقة الحدودية',835:'ضريح أعماق نيفا',
    18:'روح حارسة',70:'نصب العناصر',64:'تحدٍ زمني',71:'آلية المشاعل',77:'لغز صغير',
    79:'هزيمة الأعداء',69:'صندوق مدفون',520:'منطاد',499:'آلية بوسيا',547:'أسطورة محلية',
    67:'آلية ضغط',72:'صخرة ضخمة قابلة للكسر',73:'كومة صخور',155:'جليد قديم',
    65:'آلية طاحونة الهواء',74:'نبات قابل للجمع',68:'فاكهة منتفخة',76:'بذرة صخرية',
    205:'روح البرق',258:'مسبار العاصفة الرعدية',230:'توصيل كهربائي',259:'مقبض سيف',
    83:'حاجز الرياح',66:'سلايم رياح عائم',216:'مكعب آلي',148:'روح دافئة',
    75:'صندوق مقيد',231:'لوح حجري متصل',51:'الاستكشاف',52:'مهمة عالم',
    10:'موارد المناطق',11:'خامات معدنية',50:'الأعداء',60:'مواد الحقيبة',
    113:'أماكن التحقيق',143:'الإرشادات',173:'الأخشاب',232:'الصيد',
    273:'الحيوانات',426:'المعالم'
  });
  function translateLabelPath(label){
    if(!label||!Array.isArray(label.path))return [];
    return label.path.map((name,index)=>{
      const id=label.pathIds&&label.pathIds[index];
      return Object.prototype.hasOwnProperty.call(LABELS_AR,id)?LABELS_AR[id]:name;
    });
  }
  const REGIONS_AR=Object.freeze({
    '蒙德':'موندشتات','璃月':'ليويه','稻妻':'إينازوما','须弥':'سوميرو',
    '枫丹':'فونتين','纳塔':'ناتلان','挪德卡莱':'نود-كراي','至冬':'سنيجنيا',
    '渊下宫':'إنكانوميا','层岩巨渊·地下矿区':'مناجم الصدع السحيق',
    '旧日之海':'بحر العصور الغابرة','远古圣山':'الجبل المقدس القديم',
    '空之神殿':'معبد السماء','霜月':'قمر الصقيع'
  });
  function translateRegionName(name){
    return Object.prototype.hasOwnProperty.call(REGIONS_AR,name)?REGIONS_AR[name]:name;
  }
  function parseRecords(value,label){
    if(Array.isArray(value))return value;
    if(value&&typeof value==='object')return [value];
    if(typeof value!=='string')throw new TypeError(label+' غير صالح');
    const raw=value.trim();
    if(!raw)throw new TypeError(label+' فارغ');
    try{
      const parsed=JSON.parse(raw);
      return Array.isArray(parsed)?parsed:[parsed];
    }catch(error){
      const rows=raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
      try{return rows.map(line=>JSON.parse(line));}
      catch(_){throw new Error(label+' ليس JSON أو JSONL صالحاً');}
    }
  }
  function requiredString(value,label){
    if(typeof value!=='string'||!value.trim())throw new TypeError(label+' مفقود');
    return value.trim();
  }
  function indexLabels(roots){
    const index=new Map();
    function visit(nodes,path,pathIds,rootId){
      for(const node of nodes||[]){
        if(!node||!Number.isInteger(Number(node.id)))continue;
        const next=[...path,String(node.name||('تصنيف '+node.id))];
        const id=Number(node.id),nextIds=[...pathIds,id];
        index.set(id,{path:next,pathIds:nextIds,rootId:rootId===null?id:rootId,name:next[next.length-1]});
        visit(node.children,next,nextIds,rootId===null?id:rootId);
      }
    }
    visit(roots,[],[],null);
    return index;
  }
  function classify(label){
    const joined=label.path.join(' ');
    if(joined.includes('七天神像'))return 'statue';
    if(label.rootId===1||joined.includes('传送点'))return 'waypoint';
    if(joined.includes('解谜')||label.rootId===186)return 'puzzle';
    if(joined.includes('世界任务')||joined.includes('任务点'))return 'world_quest';
    if(joined.includes('秘境入口')||joined.includes('隐藏区域'))return 'hidden_area';
    if(label.rootId===13||joined.includes('宝箱'))return 'chest';
    if(label.rootId===4||joined.includes('神瞳'))return 'oculus';
    return 'other';
  }
  function convertOfficialMap(input){
    if(!input||typeof input!=='object')throw new TypeError('بيانات الخريطة غير صالحة');
    const map=input.map||{};
    const slug=requiredString(map.slug,'معرّف الخريطة');
    const mapName=requiredString(map.name,'اسم الخريطة');
    const allPoints=parseRecords(input.points,'ملف المواقع');
    const labels=parseRecords(input.labels,'ملف التصنيفات');
    const areas=parseRecords(input.areas,'ملف المناطق');
    const floors=input.floors===undefined?[]:parseRecords(input.floors,'ملف الطوابق');
    if(input.areaId!==undefined&&(!Number.isInteger(Number(input.areaId))))throw new Error('معرّف المنطقة غير صالح');
    const labelIndex=indexLabels(labels);
    const mapId=Number(map.id);
    if(!Number.isInteger(mapId))throw new Error('معرّف الخريطة غير صالح');
    const mapAreas=areas.filter(a=>a&&Number(a.mapId)===mapId&&Number.isFinite(Number(a.id)));
    const areaIndex=new Map(mapAreas.map(a=>[Number(a.id),a]));
    if(input.areaId!==undefined&&!areaIndex.has(Number(input.areaId)))throw new Error('المنطقة المطلوبة غير موجودة في ملف المناطق');
    const points=input.areaId===undefined?allPoints:allPoints.filter(point=>Number(point.areaId)===Number(input.areaId));
    if(points.length>50000)throw new Error('هذه الدفعة تتجاوز 50000 موقع؛ اختر منطقة واحدة للاستيراد');
    const floorIndex=new Map();
    floors.forEach(group=>{
      if(group&&Array.isArray(group.floors))group.floors.forEach(f=>floorIndex.set(String(f.id),f.name||f.short||String(f.id)));
      if(group&&group.id!==undefined)floorIndex.set(String(group.id),group.name||String(group.id));
    });
    const ids=new Set();
    const markers=points.map(point=>{
      if(!point||point.id===undefined||point.labelId===undefined)throw new Error('سجل موقع يفتقد المعرّف أو التصنيف');
      const id=slug+':'+String(point.id);
      if(ids.has(id))throw new Error('معرّف موقع مكرر: '+id);
      ids.add(id);
      if(!Number.isFinite(point.x)||!Number.isFinite(point.y))throw new Error('إحداثيات غير صالحة للموقع '+id);
      const label=labelIndex.get(Number(point.labelId));
      const area=areaIndex.get(Number(point.areaId));
      const title=label?translateLabelPath(label).join(' / '):'موقع غير مصنف #'+point.labelId;
      const marker={
        id,
        type:label?classify(label):'other',
        region:area&&area.name?translateRegionName(String(area.name)):translateRegionName(mapName),
        title,
        x:point.x,
        y:point.y
      };
      if(point.floorId!==undefined&&point.floorId!==null){
        marker.floor=String(floorIndex.get(String(point.floorId))||point.floorId);
      }
      if(point.z!==undefined&&Number.isFinite(point.z))marker.note='مستوى عمق: '+point.z;
      return marker;
    });
    return {
      version:1,
      source:{
        name:'Official Genshin map snapshot via genshin-map-data'+(input.areaId===undefined?'':' · area '+input.areaId),
        url:SOURCE_URL,
        license:'بيانات الخريطة ليست مشمولة برخصة MIT للمستودع؛ راجع شروط المصدر قبل إعادة التوزيع',
        retrievedAt:typeof input.retrievedAt==='string'?input.retrievedAt:''
      },
      markers
    };
  }
  return Object.freeze({SOURCE_URL,LABELS_AR,REGIONS_AR,translateLabelPath,translateRegionName,parseRecords,indexLabels,classify,convertOfficialMap});
});
