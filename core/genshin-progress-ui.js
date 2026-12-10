(() => {
  'use strict';
  const TYPE_LABELS = {
    waypoint:'نقطة انتقال', statue:'تمثال السبعة', chest:'صندوق',
    oculus:'Oculus', puzzle:'لغز', world_quest:'مهمة عالمية',
    archon_quest:'مهمة رئيسية', hidden_area:'منطقة مخفية', other:'أخرى'
  };
  const TYPE_ORDER = ['waypoint','statue','chest','oculus','puzzle','world_quest','archon_quest','hidden_area','other'];
  const catalog = window.GenshinRegions ? window.GenshinRegions.all() : [];
  const store = window.GenshinProgress.createGenshinProgressStore({storage:window.localStorage});
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function persistStatus(message){ $('genshinTrackerStatus').textContent = message; }
  function statsText(s){ return s.total ? s.done+' مكتمل · '+s.pending+' متبقٍ · '+s.skipped+' متخطى · '+s.percent+'%' : 'لم تُضف عناصر لهذه المنطقة بعد'; }
  function render(){
    const region=$('genshinRegionFilter').value.trim();
    const entries=store.list(region?{region}:{});
    const customRegions=store.list().map(x=>x.region);
    const regions=[...new Set([...catalog.map(item=>item.id),...customRegions])];
    const labels=new Map(catalog.map(item=>[item.id,item.label+' · '+item.name]));
    const select=$('genshinRegionFilter'), old=select.value;
    select.innerHTML='<option value="">كل المناطق والخرائط</option>'+regions.map(r=>'<option value="'+esc(r)+'">'+esc(labels.get(r)||r)+'</option>').join('');
    select.value=regions.includes(old)?old:'';
    const summary=store.stats(region||undefined);
    $('genshinTrackerSummary').textContent=statsText(summary);
    const byType=store.statsByType(region||undefined);
    $('genshinTypeSummary').innerHTML=byType.length
      ? '<b>التقدم حسب التصنيف</b><div class="manager-actions">'+byType.sort((a,b)=>TYPE_ORDER.indexOf(a.type)-TYPE_ORDER.indexOf(b.type)).map(item=>'<span class="small-btn">'+esc(TYPE_LABELS[item.type]||item.type)+': '+item.done+'/'+item.total+'</span>').join('')+'</div>'
      : 'سيظهر تفصيل التصنيفات بعد تسجيل العناصر.';
    $('genshinTrackerProgress').style.width=summary.percent+'%';
    $('genshinTrackerPercent').textContent=summary.percent+'%';
    const list=$('genshinTrackerList');
    if(!entries.length){list.innerHTML='<div class="empty">لا توجد عناصر هنا بعد. أضف أول عنصر لتبدأ تسجيل الاستكشاف.</div>';return;}
    list.innerHTML=entries.slice().sort((a,b)=>a.region.localeCompare(b.region,'ar')||a.title.localeCompare(b.title,'ar')).map(item=>{
      const status=item.status==='done'?'مكتمل':item.status==='skipped'?'متخطى':'متبقٍ';
      const next=item.status==='pending'?'done':item.status==='done'?'skipped':'pending';
      return '<article class="manager-card"><b>'+esc(item.title)+'</b><p>'+esc(item.region)+' · '+esc(TYPE_LABELS[item.type]||'أخرى')+' · '+status+'</p>'+(item.note?'<p>'+esc(item.note)+'</p>':'')+'<div class="manager-actions"><button class="small-btn" type="button" data-cycle="'+esc(item.id)+'" data-next="'+next+'">تغيير الحالة</button><button class="small-btn reject" type="button" data-remove="'+esc(item.id)+'">حذف</button></div></article>';
    }).join('');
  }
  window.addGenshinTrackerEntry=function(){
    const region=$('genshinRegionInput').value.trim(),title=$('genshinTitleInput').value.trim();
    if(!region||!title){persistStatus('أدخل اسم المنطقة والعنصر أولاً.');return;}
    const id='entry-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
    try{
      store.add({id,region,title,type:$('genshinTypeInput').value,note:$('genshinNoteInput').value.trim()});
      $('genshinTitleInput').value='';$('genshinNoteInput').value='';
      render();$('genshinRegionFilter').value=region;render();
      persistStatus('تمت إضافة العنصر وحفظه محلياً على هذا الجهاز.');
    }catch(error){persistStatus('تعذرت الإضافة: '+error.message);}
  };
  $('genshinTrackerList').addEventListener('click',event=>{
    const cycle=event.target.closest('[data-cycle]'),remove=event.target.closest('[data-remove]');
    try{
      if(cycle){store.update(cycle.dataset.cycle,{status:cycle.dataset.next});persistStatus('تم تحديث الحالة وحفظها.');}
      if(remove){store.remove(remove.dataset.remove);persistStatus('تم حذف العنصر.');}
      render();
    }catch(error){persistStatus('تعذر تحديث العنصر: '+error.message);}
  });
  $('genshinRegionFilter').addEventListener('change',render);
  window.exportGenshinProgress=function(){
    const blob=new Blob([store.exportData()],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='game-mind-genshin-progress.json';a.click();URL.revokeObjectURL(url);
    persistStatus('تم تجهيز نسخة تصدير JSON من تقدمك المحلي.');
  };
  window.importGenshinProgress=function(){
    const input=$('genshinImportFile'),file=input.files&&input.files[0];
    if(!file){persistStatus('اختر ملف JSON أولاً.');return;}
    const reader=new FileReader();
    reader.onload=()=>{try{const result=store.mergeData(String(reader.result));render();persistStatus('تم دمج البيانات محلياً: '+result.added+' عناصر جديدة، '+result.skipped+' معرّفات موجودة مسبقاً تم الاحتفاظ بحالتها الحالية.');}catch(error){persistStatus('فشل الاستيراد: '+error.message);}input.value='';};
    reader.onerror=()=>persistStatus('تعذرت قراءة الملف.');
    reader.readAsText(file);
  };
  const datalist=$('genshinRegions');
  if(datalist)datalist.innerHTML=catalog.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.label)+'</option>').join('');
  try{store.load();render();}catch(error){persistStatus('تعذر تحميل سجل التقدم: '+error.message);}
})();
