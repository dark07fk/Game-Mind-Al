# تقييم دمج OCR العربي على Android

تاريخ التحقق: 2026-12-03

## القرار المبدئي

المرشح العملي هو الاستفادة من مشروع Android الرسمي لـ PaddleOCR بدلاً من بناء محرك OCR جديد، واستخدام نموذج التعرف العربي الجاهز `arabic_PP-OCRv5_mobile_rec` مع نموذج كشف النصوص PP-OCRv5 mobile.

هذا تقييم توافق موثق، وليس إعلاناً عن دمج أو تشغيل OCR العربي حتى الآن.

## الأدلة التي تم التحقق منها

1. وثائق PaddleOCR الرسمية تعرض نموذج `arabic_PP-OCRv5_mobile_rec` وتذكر دعمه للعربية، الفارسية، الأويغورية، الأردية، الباشتو، الكردية، السندية، البلوشية والإنجليزية. بطاقة النموذج تعرض دقة 81.27% وفق مقياسها المعلن؛ لا ينبغي تفسيرها على أنها ضمان دقة على واجهة لعبة Genshin.
2. توجد نسخة ONNX رسمية منشورة على Hugging Face باسم `PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx`. حجم ملف `inference.onnx` المنشور يقارب 8 MB، ومعه `inference.yml` الذي يتضمن إعدادات النموذج والقاموس.
3. وثائق PaddleOCR الرسمية تتضمن مثال Android منفصلاً إلى SDK وDemo، ويستخدم ONNX Runtime وOpenCV، ويذكر PP-OCRv5 mobile ضمن النماذج المدعومة. الواجهة العامة تقبل Bitmap أو bytes وتعيد النصوص والمربعات وأزمنة الكشف والتعرف.
4. دليل Android يذكر ONNX Runtime Android 1.21.1 وOpenCV 4.5.3 وJDK 17 وKotlin 2.1.0 وminSdk 26. يجب مطابقة إصدارات SDK مع مشروع Game-Mind-Al قبل إضافة الوحدة.
5. مشروع Android الرسمي يتضمن SDK قابلاً للدمج، وواجهة `PaddleOCR.create(...)` تقبل مسارات ملفات نموذج الكشف والتعرف وملف إعداد التعرف. كما أن `ModelConfig` يقرأ `PostProcess.character_dict` من `inference.yml`، وهو الحقل الموجود فعلاً في ملف إعداد نموذج العربية؛ لذلك لا نحتاج إلى بناء قاموس الأحرف يدوياً. صفحة Android تذكر PP-OCRv5 mobile ضمن النماذج المدعومة، لكن ما زال يلزم اختبار تشغيل زوج الكشف/التعرف على صورنا.

## الروابط المرجعية

- Android deployment الرسمي: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/inference_deployment/cross_platform/android_deployment.en.md
- نموذج التعرف العربي: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec
- نسخة ONNX العربية: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx
- ملفات نموذج ONNX: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/tree/main
- قائمة اللغات ونماذج PP-OCRv5: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.en.md

## ملفات النموذج المقترحة للتشغيل المحلي

تم التحقق من ملفات ONNX المنشورة رسمياً على Hugging Face:

| الدور | الملف | الحجم | SHA-256 |
|---|---|---:|---|
| كشف النص | [PP-OCRv5 mobile detection](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/main/inference.onnx) | 4.83 MB | `a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d` |
| التعرف العربي | [Arabic PP-OCRv5 mobile recognition](https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.onnx) | 8 MB | `799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110` |
| قاموس التعرف | [inference.yml](https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.yml) | نحو 6 KB | يلزم تثبيت hash للنسخة قبل التنزيل التلقائي |

حجم وزني ONNX معاً نحو 12.83 MB، قبل ملفات الإعداد وأي مساحة مؤقتة. يجب التحقق من SHA-256 بعد التنزيل، ورفض الملفات التي لا تطابق القيم المثبتة. الروابط أعلاه HTTPS، لكن التطبيق لم ينفذ التنزيل بعد.

مصدر SDK الذي تمت مراجعته مثبت عند commit `5cf92330404ea5860077b488557bdce2268e980e` من PaddleOCR. إصداراته المعلنة: ONNX Runtime Android 1.21.1 وOpenCV 4.5.3 وKotlin 2.1.0 وminSdk 26. مشروعنا يستخدم Kotlin 2.3.0 وminSdk 33، لذا لا يكفي توافق minSdk وحده لإثبات التوافق الكامل.

## نتائج فحص المصدر الرسمي بالتفصيل

- واجهة Android الرسمية تستقبل `Bitmap` أو `ByteArray`، وتعيد النصوص والمربعات وأزمنة الكشف والتعرف.
- `RecPreprocessor` يستخدم ارتفاعاً ثابتاً 48 بكسل، ويحافظ على نسبة الأبعاد، ويطبع القيم إلى المجال التقريبي [-1, 1]؛ و`CTCDecoder` يستخدم قائمة الأحرف من ملف الإعداد. هذا يتوافق مبدئياً مع إعداد نموذج العربية المنشور.
- `inference.yml` الخاص بنموذج العربية يحتوي `PostProcess.character_dict`، وهو بالضبط الحقل الذي يبحث عنه محلل إعدادات SDK. تم التحقق من ذلك في بطاقة الملف المنشورة.
- SDK الرسمي يحمل ملفات ONNX من Android assets حالياً. إن أردنا تنزيل النماذج عند أول تشغيل بدلاً من تضمينها داخل APK، فسنحتاج تعديل مسار تحميل الملفات ليقرأ من مجلد التطبيق الخاص، أو استخدام نسخة مكيّفة من SDK.
- اكتُشفت نقطة RTL مهمة: `BoxSorter` في SDK يرتب الأسطر من اليسار إلى اليمين داخل الصف. أُضيف الآن ترتيب تعويضي في `core/ocr-provider.js` لمخرجات `script=arabic`: ترتيب الصفوف من أعلى إلى أسفل، والأسطر داخل الصف من اليمين إلى اليسار، من دون قلب أحرف النص أو تغيير المربعات. أُضيف اختبار وحدات لهذا السلوك. النصوص المختلطة لا تزال تحتاج اختباراً خاصاً.

## خطة الدمج دون تعطيل الموجود

- الإبقاء على `MlKitLatinOcrBackend` الحالي وعدم استبداله.
- إضافة backend مستقل للعربية يطبق `GameMindOcrBackend`، ويستخدم SDK Android الرسمي أو طبقة ONNX Runtime بعد التحقق من توافقها.
- تحويل نتائج OCR إلى `GameMindOcrResult` نفسه، مع إحداثيات normalized محسوبة من أبعاد Bitmap الأصلي.
- اختيار backend وفق لغة النص أو إعداد المستخدم، مع الاحتفاظ بخيار Latin الحالي.
- تنزيل ملفات النماذج إلى مساحة التطبيق الخاصة عند الحاجة بدلاً من تضمين ملفات النموذج الكبيرة داخل المصدر؛ والتحقق من سلامة الملفات قبل التحميل.
- معالجة اتجاه النص العربي (RTL) عند عرض النص فقط؛ لا نعكس إحداثيات مربعات OCR ولا نغير مواقعها.
- عدم استخدام مربعات OCR وحدها لتخمين تحركات أو أفعال لعب. تظل صلاحيات التنفيذ والبوابات الحالية كما هي.

## ما لم يتم إثباته بعد

- لم يتم إدخال SDK PaddleOCR إلى مستودع Game-Mind-Al.
- فحصنا ملف الإصدارات المثبت في llama.cpp submodule: المشروع يستخدم AGP 8.13.2 وKotlin 2.3.0، بينما مثال PaddleOCR يعلن Kotlin 2.1.0 وminSdk 26. مشروعنا minSdk 33؛ هذا يجعل الحد الأدنى مناسباً مبدئياً، لكن نجاح تجميع SDK مع كتالوج إصداراتنا لم يثبت بعد.
- كتالوجنا لا يعرّف مكتبات ONNX Runtime وOpenCV الخاصة بمثال PaddleOCR؛ ستحتاج إضافتها بإصدارات محددة بعد اختبار تعارضاتها.
- تم فحص واجهة SDK ومحلل `inference.yml` ومطابقة حقل قاموس العربية؛ لكن لم يتم تشغيل ملف ONNX فعلياً داخل التطبيق بعد.
- لم يتم تنزيل أو تشغيل النموذج على هاتف المستخدم.
- لم يتم قياس السرعة أو استهلاك RAM أو الحرارة على الهاتف المستهدف.
- لم يتم إثبات جودة التعرف على نصوص واجهة Genshin؛ أرقام بطاقة النموذج لا تعادل اختباراً على اللعبة.
- لا يوجد تغيير في APK أو ملفات Gradle ضمن هذا التقييم.

## بوابة القبول قبل اعتماد الدمج

1. التأكد من أن إصدار Kotlin وGradle في مشروعنا متوافق مع SDK upstream وإصدارات ONNX Runtime/OpenCV.
2. اختيار طريقة تخزين النماذج: assets مضمنة أو تنزيل آمن إلى مجلد التطبيق وتعديل SDK لقراءتها من الملفات.
3. بناء اختبار صغير لوحدة OCR فقط دون إنشاء APK نهائي.
4. اختبار صورة عربية معروفة وصورة من واجهة اللعبة، والتحقق من النص والمربعات وترتيب الأسطر RTL.
5. اختبار إطارات landscape بأبعاد مختلفة، والتأكد من أن normalizedBox تطابق الإطار الأصلي.
6. قياس وقت المعالجة والذاكرة على الهاتف قبل تفعيل OCR العربي تلقائياً.

## تنزيل نماذج OCR إلى مساحة التطبيق

أُضيف `android/app/src/main/java/ai/gamemind/ocr/ArabicOcrModelInstaller.kt` كطبقة تنزيل مستقلة للنموذجين الرسميين:

- عناوين التنزيل ثابتة داخل التطبيق؛ لا يقبل الكلاس عنوان URL يمرره المستخدم أو صفحة الويب.
- HTTPS فقط، مع مهلة اتصال وقراءة، وحد أعلى لحجم كل ملف.
- التحقق من SHA-256 قبل اعتماد الملف، وحفظ مؤقت ثم نقل ذري إلى مجلد التطبيق الخاص `files/ocr/paddle-arabic`.
- يعيد استخدام الملف المحلي إذا طابق البصمة، ويحذف الملف المؤقت عند الفشل أو الإلغاء.
- أُضيف إذن INTERNET اللازم لطلبات HTTPS.

أُضيفت أيضاً واجهة طلب صريح داخل صفحة الإعدادات:
- زر «تنزيل ملفات OCR العربي والتحقق منها» يستدعي الجسر الأصلي بعد اتصال النموذج المحلي.
- تعرض الواجهة نتيجة التحقق والحجم الإجمالي، وتمنع الضغط المتكرر أثناء التنزيل.
- أُضيفت اختبارات JavaScript لمسار النجاح، ورفض النتيجة غير الصالحة، وحالة عدم توفر واجهة التنزيل، وإغلاق الموفر أثناء وجود طلب.
- لا يبدأ أي تنزيل عند فتح التطبيق أو عند الاتصال بالجسر.

هذه خطوة تنزيل وتحقق فقط: لم تُربط بعد بدورة حياة التطبيق أو بمحرك OCR، ولم تُنزّل الملفات فعلياً ولم يُشغّل ONNX Runtime. كما أن ملف قاموس العربية `inference.yml` لم يدخل بعد في عملية التنزيل، وهو مطلوب لإعداد recognizer الرسمي. يجب أن يتم تشغيل التنزيل لاحقاً بطلب صريح من المستخدم، لا تلقائياً عند فتح التطبيق.

## بنية اختيار موفر OCR في Android

أُضيفت الآن واجهة تسجيل واختيار للموفرات الأصلية دون تغيير الموفر الافتراضي:

- `GameMindJsBridge.registerOcrBackend(...)` لتسجيل موفر إضافي من طبقة Android قبل إظهار الجسر إلى WebView.
- `listOcrBackends()` يعيد أسماء الموفرات المسجلة.
- `selectOcrBackend(name)` لا يقبل إلا اسماً مسجلاً.
- النتيجة تعلن اسم الموفر الذي عالج الإطار فعلياً، وليس الاسم الذي قد يكون تم اختياره لاحقاً.
- موفر ML Kit اللاتيني يبقى الافتراضي، ولا يتم إغلاقه إلا عند استبداله أو إغلاق الجسر.

تم ربط هذه الواجهة مع `core/native-model-provider.js` وكشفها من `index.html`. في الوقت الحالي لا يظهر إلا `mlkit-latin` لأن PaddleOCR لم يُسجل بعد. هذا التغيير يجهز نقطة الدمج ولا يعني أن OCR العربي يعمل حالياً.

## عمل برمجي منفذ في طبقة OCR المشتركة

- أضيف ترتيب أسطر RTL عندما يعلن backend أن النص عربي (`script=arabic`).
- يبقى نص كل سطر كما أعاده النموذج؛ لا نعكس ترتيب الحروف.
- يعاد بناء النص المجمع من الأسطر بعد ترتيبها، وتبقى المربعات normalized كما هي.
- اختبار Node لهذا السلوك أضيف إلى `tests/ocr-provider.test.js`.
- أضيفت اختبارات سجل موفرات Android واختيار الموفر والتحقق من رفض الاسم غير المسجل في `tests/native-model-provider.test.js`.
- آخر تشغيل Node للالتزام `f8b349b787ad823951e1cb746023b04140b7c6e5` نجح: 71 اختباراً، دون فشل.


Arabic OCR asset installer now pins immutable upstream revisions for the detector and recognizer and also downloads the exported recognizer `inference.yml` configuration. The configuration is SHA-256 verified before acceptance; it contains the `PostProcess.character_dict` expected by the selected SDK path. This is still an asset-installation step only: it does not initialize ONNX Runtime or make Arabic OCR selectable.
