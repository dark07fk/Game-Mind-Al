# خطة تشغيل النموذج داخل Android

آخر تحديث: 2026-12-03

## القرار المعماري

نستخدم مشروع Android الأصلي الموجود داخل مستودع llama.cpp تحت `examples/llama.android` كنقطة انطلاق، بدلاً من كتابة محرك استدلال من الصفر أو افتراض وجود Termux على الهاتف.

المصدر: https://github.com/ggml-org/llama.cpp/blob/master/docs/android.md

المثال الرسمي يوضح مساراً عملياً:
- اختيار ملف GGUF من مستندات/تخزين الجهاز عبر منتقي الملفات.
- قراءة بيانات GGUF.
- تحميل النموذج من مساحة التطبيق الخاصة.
- تمرير prompt إلى محرك الاستدلال واستقبال الرموز المتولدة كتدفق Kotlin Flow.

ملف المثال: https://github.com/ggml-org/llama.cpp/tree/master/examples/llama.android

## كيف يتصل ذلك بـ Game Mind

المسار المستهدف:

```text
واجهة Game Mind
    |
    v
GameMind AI Adapter
    |
    v
Android LocalModelProvider (Kotlin)
    |
    v
llama.cpp Android InferenceEngine
    |
    v
GGUF model file
```

بعد استلام النص:
1. يحوله المحول إلى اقتراح منظم.
2. يتحقق من title وreason وchange.
3. يخزن GameMindEngine الاقتراح بحالة pending.
4. لا يتحول إلى approved إلا بقرار المستخدم الصريح.

ملف `core/ai-adapter.js` الحالي هو عقد تكامل واختبار من جهة JavaScript فقط؛ لا يوجد جسر JNI/Kotlin متصل به بعد. يجب عدم وصف النموذج بأنه مدمج قبل بناء هذا الجسر.

## نموذج الاختبار الأول

المستودع الرسمي لتحويل GGUF:
https://huggingface.co/ggml-org/Qwen3-1.7B-GGUF

ملف الاختبار المرشح:
- `Qwen3-1.7B-Q4_K_M.gguf`
- الحجم المنشور نحو 1.28 GB (قد يختلف الحجم الفعلي حسب إصدار الملف).
- النموذج الأساسي: Qwen/Qwen3-1.7B.
- الترخيص: Apache-2.0 وفق بطاقة النموذج.

نقطة بداية محافظة للاختبار:
- سياق 2048 token أولاً.
- عدم رفع السياق قبل قياس الذاكرة؛ مخزن KV وحده يضيف تقريباً 224 MiB عند F16 لسياق 2048، ونحو 448 MiB لسياق 4096 وفق بطاقة التحويل.
- إيقاف التوليد عند إغلاق شاشة المحادثة أو خروج التطبيق إلى الخلفية.
- إبقاء تنزيل النموذج منفصلاً عن APK، والسماح للمستخدم باختيار الملف من التخزين.

هذه أرقام تقريبية منشورة وليست قياسات لهاتف المستخدم.

## لماذا لا نبدأ بـ ExecuTorch؟

ExecuTorch يوفر AAR وواجهات Java/Kotlin ويدعم XNNPACK CPU، مع backends إضافية لبعض الأجهزة. لكنه يتطلب تصدير النموذج إلى PTE وتجهيز ملفات التشغيل؛ لهذا نؤجله إلى أن يظهر سبب عملي لتفضيله على GGUF/llama.cpp.

الوثائق:
- https://docs.pytorch.org/executorch/stable/using-executorch-android.html
- https://docs.pytorch.org/executorch/stable/llm/getting-started.html

## متطلبات الدمج التالية

- [ ] فحص إصدار Android ومعمارية ABI الفعلية (المتوقع arm64-v8a، ويجب التحقق).
- [ ] نقل مشروع llama.android إلى هيكل Android الخاص بالمشروع مع الحفاظ على الترخيص والإشعارات.
- [ ] إنشاء واجهة Kotlin موحدة: loadModel(uri), generate(prompt), cancel(), unload().
- [ ] توصيل واجهة Kotlin بطبقة التطبيق، ثم توصيلها بعقد AI Adapter.
- [ ] تحديد سياسة تنزيل/استيراد النموذج ومساحة التخزين وإظهار حجمه قبل التحميل.
- [ ] إضافة اختبارات عربية ومقاييس أداء واستهلاك ذاكرة وحرارة.
- [ ] التأكد من بقاء كل اقتراح pending إلى أن يوافق المستخدم.

## ما لم يتم بعد

لم يتم تنزيل النموذج أو بناء مشروع Android أو قياس الأداء على الهاتف. لم يُنشأ APK. هذه الخطة توثيق هندسي قابل للتنفيذ، وليست ادعاءً بأن المحرك يعمل بالفعل على الجهاز.


## تحديث التنفيذ الفعلي (2026-12-04) — يحل محل فقرة «لم يتم بعد» القديمة

تم توصيل جسر Android/JavaScript بعد أن ينجح تحميل نموذج GGUF:

- `GameMindModelManager.loadFromUri(uri)` يستورد الملف إلى مساحة التطبيق الخاصة، يتحقق من بيانات GGUF، ثم يهيئ محرك llama.cpp ويحمل النموذج.
- `MainActivity.connectJavascriptBridge()` يسجل `GameMindJsBridge` فقط بعد توفر المحرك والصفحة، ويصل callbacks إلى WebView.
- `GameMindJsBridge.generate(prompt, requestId)` يرسل prompt إلى `InferenceEngine.sendUserPrompt` ويعيد النص إلى JavaScript.
- `core/native-model-provider.js` يوفر وعداً غير متزامن مع مهلة وتنظيف الطلبات، و`core/ai-adapter.js` يحول خرج النموذج إلى اقتراح JSON متحقق منه يمر عبر Game Mind Engine.

لذلك لم تعد مهمة إنشاء الجسر أو توصيل generate مفتوحة؛ المهام المتبقية هي التحقق من Kotlin/NDK CI، واختبار تحميل GGUF والاستدلال على الهاتف، وقياس الأداء والذاكرة والحرارة، واختبار إلغاء التوليد ودورة حياة المحرك. وجود الجسر في المصدر لا يثبت أن تشغيله نجح على جهاز فعلي.

**سياسة البناء:** فحوص CI الحالية لا تنشئ APK، ولا يزال إنشاء APK مؤجلاً حتى اكتمال المشروع وموافقة المستخدم.
