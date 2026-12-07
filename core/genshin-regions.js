'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinRegions=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  // أسماء المناطق مأخوذة من خريطة HoYoverse الرسمية؛ الخرائط المستقلة من خريطة المجتمع.
  const NATIONS=Object.freeze([
    {id:'Mondstadt',name:'Mondstadt',label:'موندشتات'},
    {id:'Liyue',name:'Liyue',label:'ليوِييه'},
    {id:'Inazuma',name:'Inazuma',label:'إينازوما'},
    {id:'Sumeru',name:'Sumeru',label:'سوميرو'},
    {id:'Fontaine',name:'Fontaine',label:'فونتين'},
    {id:'Natlan',name:'Natlan',label:'ناتلان'},
    {id:'Nod-Krai',name:'Nod-Krai',label:'نود-كراي'},
    {id:'Snezhnaya',name:'Snezhnaya',label:'سنيجنایا'}
  ]);
  const SEPARATE_MAPS=Object.freeze([
    {id:'Enkanomiya',name:'Enkanomiya',label:'إنكانوميا'},
    {id:'The Chasm: Underground Mines',name:'The Chasm: Underground Mines',label:'الهاوية: المناجم تحت الأرض'},
    {id:'Sea of Bygone Eras',name:'Sea of Bygone Eras',label:'بحر العصور الماضية'},
    {id:'Ancient Sacred Mountain',name:'Ancient Sacred Mountain',label:'الجبل المقدس القديم'},
    {id:'Temple of Space',name:'Temple of Space',label:'معبد الفضاء'},
    {id:'Frost Moon',name:'Frost Moon',label:'قمر الصقيع'}
  ]);
  return Object.freeze({
    NATIONS,SEPARATE_MAPS,
    all(){return [...NATIONS,...SEPARATE_MAPS].map(item=>({...item}));},
    find(id){const item=[...NATIONS,...SEPARATE_MAPS].find(entry=>entry.id===id);return item?{...item}:null;}
  });
});
