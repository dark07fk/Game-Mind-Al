(() => {
  'use strict';
  if(!window.GenshinMapCatalog)return;
  const store=window.GenshinMapCatalog.createGenshinMapCatalogStore({storage:window.localStorage});
  const $=id=>document.getElementById(id);
  const status=$('genshinMapCatalogStatus'),summary=$('genshinMapCatalogSummary'),regions=$('genshinMapCatalogRegions');
  function render(){
    const all=store.list(),stats=store.stats();
    summary.textContent='المواقع المحفوظة: '+stats.total+' · المناطق التي تحتوي مواقع: '+new Set(all.map(x=>x.region)).size;
    const counts=new Map();
    all.forEach(item=>counts.set(item.region,(counts.get(item.region)||0)+1));
    regions.textContent=counts.size?[...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([name,count])=>name+': '+count).join(' · '):'لم يُستورد فهرس مواقع بعد.';
  }
  window.importGenshinMapCatalogFile=function(input){
    const file=input&&input.files&&input.files[0];
    if(!file){status.textContent='اختر ملف JSON أولاً.';return;}
    if(file.size>15*1024*1024){status.textContent='حجم الملف يتجاوز 15 ميغابايت.';input.value='';return;}
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const result=store.importData(String(reader.result));
        render();
        status.textContent='تم الاستيراد من '+result.source+': أضيف '+result.added+' موقع، وتُرك '+result.duplicates+' مكرر دون استبدال. الإجمالي '+result.total+'.';
      }catch(error){status.textContent='لم يُستورد الملف: '+(error.message||'صيغة غير صالحة');}
      input.value='';
    };
    reader.onerror=()=>{status.textContent='تعذرت قراءة الملف.';input.value='';};
    reader.readAsText(file);
  };
  try{store.load();render();}catch(error){status.textContent='تعذر تحميل فهرس المواقع: '+error.message;}
})();
