# قرار دمج محرك Android

آخر تحديث: 2026-12-03

## ما تم فحصه واعتماده

المصدر الرسمي:
- https://github.com/ggml-org/llama.cpp/tree/master/examples/llama.android

تم التحقق من واجهات `AiChat`, `InferenceEngine`, قارئ GGUF، وإعدادات Android الرسمية. المتطلبات: minSdk 33، compileSdk 36، Java 17، AGP 8.13.2، Kotlin 2.3.0، NDK 29.0.13113456، CMake 3.31.6، وABI الرسمية arm64-v8a وx86_64.

## الملفات التي أضيفت للمستودع

- مشروع Gradle في `android/`.
- Git submodule للمصدر الرسمي في `llama.cpp`.
- ربط وحدة `:llamaRuntime` إلى `examples/llama.android/lib`.
- `MainActivity.kt` مع WebView محلي ومنتقي GGUF.
- `GameMindModelManager.kt` لتحليل الملف وانتظار تهيئة المحرك قبل تحميله.
- `GameMindJsBridge.kt` للجسر المحدود.
- موفر JS ومحول AI مكشوفان في المتصفح، وزر يطلب اقتراحاً من النموذج المحلي.
- Workflow لفحص تجميع Kotlin فقط دون بناء APK.

## حدود الحالة الحالية

- وجود ملفات Gradle وKotlin لا يساوي نجاح التجميع.
- لم يتم حتى الآن تأكيد نتيجة workflow الخاص بـ Android على آخر commit.
- لم يتم بناء C++/NDK، أو تشغيل GGUF، أو تجربة التطبيق على الهاتف.
- ABI الفعلية للهاتف غير مؤكدة.
- لم يتم إنشاء APK، عمداً وفق طلب المستخدم.

## المهام التالية

- [x] ربط مصدر llama.cpp الرسمي كمكوّن فرعي.
- [x] إضافة مشروع Android Gradle وربط وحدة المحرك.
- [x] إنشاء شاشة Android محلية مع منتقي ملف GGUF.
- [x] وصل زر الاقتراح في الواجهة بموفر النموذج ومحول الاقتراحات.
- [x] إضافة اختبار Node لواجهات المتصفح.
- [x] إضافة CI لتجميع Kotlin دون إنشاء APK.
- [ ] التحقق من نجاح Kotlin workflow على آخر commit وإصلاح أخطائه.
- [ ] التحقق من بناء المكتبة الأصلية عبر NDK/CMake.
- [ ] التحقق من ABI الفعلية للهاتف.
- [ ] تجربة ملف GGUF صغير على جهاز Android وقياس الذاكرة والأداء.
- [ ] مراجعة إدارة دورة حياة المحرك والملف بعد اختبار فعلي.

## قاعدة البناء

لا تنفذ `assembleDebug` أو أي مهمة تنشئ APK قبل اكتمال المشروع وموافقة المستخدم. فحص Kotlin الحالي لا ينشئ APK.
