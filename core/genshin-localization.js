'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinLocalization=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  // المفاتيح ثابتة؛ تبقى الأسماء الأصلية كما هي عند غياب ترجمة موثوقة.
  const CATALOG=Object.freeze({
    region:Object.freeze({
      Mondstadt:'موندشتات',Liyue:'ليوِييه',Inazuma:'إينازوما',Sumeru:'سوميرو',
      Fontaine:'فونتين',Natlan:'ناتلان','Nod-Krai':'نود-كراي',Snezhnaya:'سنيجنيا',
      Enkanomiya:'إنكانوميا','The Chasm: Underground Mines':'الهاوية: المناجم تحت الأرض',
      'Sea of Bygone Eras':'بحر العصور الماضية','Ancient Sacred Mountain':'الجبل المقدس القديم',
      'Temple of Space':'معبد الفضاء','Frost Moon':'قمر الصقيع'
    }),
    questType:Object.freeze({
      archon:'مهمة رئيسية',world:'مهمة عالمية',story:'قصة شخصية',
      hangout:'لقاء',commission:'تكليف يومي',unclassified:'غير مصنفة — تحتاج مراجعة'
    }),
    questStatus:Object.freeze({pending:'قيد الانتظار',done:'مكتملة',skipped:'متخطاة'}),
    mapType:Object.freeze({
      waypoint:'نقطة انتقال',statue:'تمثال السبعة',chest:'صندوق',
      oculus:'عين إقليمية',puzzle:'لغز',world_quest:'موقع مهمة عالمية',
      hidden_area:'منطقة مخفية',other:'عنصر استكشاف آخر'
    }),
    character:Object.freeze({}),
    weapon:Object.freeze({}),
    artifact:Object.freeze({}),
    dialogue:Object.freeze({})
  });

  function namespace(name){
    if(typeof name!=='string'||!Object.prototype.hasOwnProperty.call(CATALOG,name))
      throw new TypeError('مساحة التعريب غير معروفة');
    return CATALOG[name];
  }
  function translate(name,key,fallback){
    if(key===null||key===undefined)return fallback==null?'':String(fallback);
    const value=namespace(name)[String(key)];
    return value|| (fallback==null?String(key):String(fallback));
  }
  function coverage(name,keys){
    if(!Array.isArray(keys))throw new TypeError('قائمة مفاتيح التعريب يجب أن تكون مصفوفة');
    const dictionary=namespace(name);
    const unique=[...new Set(keys.map(key=>String(key)))];
    const missing=unique.filter(key=>!Object.prototype.hasOwnProperty.call(dictionary,key));
    const translated=unique.length-missing.length;
    return {namespace:name,total:unique.length,translated,missing:missing.length,
      percent:unique.length?Math.round(translated/unique.length*100):100,missingKeys:missing};
  }
  function namespaces(){return Object.keys(CATALOG);}
  return Object.freeze({translate,coverage,namespaces});
});
