'use strict';

(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.GenshinArabicPatch=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  // هذا سجل تكامل خارجي؛ لا ينسخ ملفات التعريب أو يثبتها داخل التطبيق.
  const PATCH=Object.freeze({
    id:'asmar-genshin-arabic-android',
    game:'Genshin Impact',
    team:'فريق أسمر للتعريب',
    language:'العربية الفصحى',
    platform:'Android',
    version:'v2026.12.05.1',
    updatedAt:'2026-12-05',
    price:'مجاني بحسب صفحة الفريق',
    distribution:'external-launcher',
    pageUrl:'https://asmar-ar.com/games/genshin-impact-mobile/',
    sourceUrl:'https://asmar-ar.com/?g=genshin-impact-mobile',
    catalogUrl:'https://muarrab.com/patches/genshin-impact/',
    catalogReportedTextCount:763000,
    catalogReportedScope:Object.freeze(['الحوارات','المهام','القوائم','ملفات الشخصيات']),
    catalogReportedMethod:'آلية',
    includesTranslationFiles:false,
    bundledInGameMind:false,
    notes:Object.freeze([
      'التعريب حزمة خارجية مستقلة للعبة، وليس قاعدة نصوص قابلة للاستيراد إلى Game-Mind-Al.',
      'لم ينشر المصدر العام الذي فُحص ملفات الترجمة الخام أو ترخيصاً يجيز إعادة توزيعها داخل هذا المشروع.',
      'صفحة الفريق تذكر دعماً لأندرويد وخيار استعادة ملفات اللعبة الأصلية.',
      'دليل معرب المستقل يذكر أكثر من 763 ألف نص ونطاقاً يشمل الحوارات والمهام والقوائم وملفات الشخصيات؛ هذه معلومة من الدليل وليست تدقيقاً مستقلاً لعدد النصوص أو جودتها.',
      'أي تعديل غير رسمي للعبة يبقى خاضعاً لسياسات HoYoverse وتحديثاتها؛ لا يوجد ضمان بعدم حدوث تعارض أو حظر.'
    ])
  });

  function getPatch(){return PATCH;}
  function isAvailableOn(platform){return String(platform||'').toLowerCase()==='android';}
  function hasBundledTranslation(){return PATCH.includesTranslationFiles&&PATCH.bundledInGame;}

  return Object.freeze({getPatch,isAvailableOn,hasBundledTranslation});
});
