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
5. دليل النشر الطرفي يذكر PP-OCRv5 mobile للكشف والتعرف على النص على Android CPU، لكن تشغيل نسخة الكشف مع نموذج التعرف العربي المحدد يحتاج اختبار توافق فعلي.

## الروابط المرجعية

- Android deployment الرسمي: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/inference_deployment/cross_platform/android_deployment.en.md
- نموذج التعرف العربي: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec
- نسخة ONNX العربية: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx
- ملفات نموذج ONNX: https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/tree/main
- قائمة اللغات ونماذج PP-OCRv5: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.en.md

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
- لم يتم اختبار توافق ONNX العربي مع كود Android SDK المذكور.
- لم يتم تنزيل أو تشغيل النموذج على هاتف المستخدم.
- لم يتم قياس السرعة أو استهلاك RAM أو الحرارة على الهاتف المستهدف.
- لم يتم إثبات جودة التعرف على نصوص واجهة Genshin؛ أرقام بطاقة النموذج لا تعادل اختباراً على اللعبة.
- لا يوجد تغيير في APK أو ملفات Gradle ضمن هذا التقييم.

## بوابة القبول قبل اعتماد الدمج

1. التأكد من أن إصدار Kotlin وGradle في مشروعنا متوافق مع SDK upstream.
2. بناء اختبار صغير لوحدة OCR فقط دون إنشاء APK نهائي.
3. اختبار صورة عربية معروفة وصورة من واجهة اللعبة، والتحقق من النص والمربعات.
4. اختبار إطارات landscape بأبعاد مختلفة، والتأكد من أن normalizedBox تطابق الإطار الأصلي.
5. قياس وقت المعالجة والذاكرة على الهاتف قبل تفعيل OCR العربي تلقائياً.
