# تكامل النموذج المحلي على Android

## مكونات التكامل الحالية

- `android/settings.gradle.kts`: يعرّف وحدة `:llamaRuntime` من مثال `llama.android` داخل Git submodule.
- `android/app/build.gradle.kts`: إعداد تطبيق Android وأصول الواجهة.
- `android/app/src/main/java/ai/gamemind/MainActivity.kt`: Activity، WebView محلي، منتقي ملف GGUF، وحالة الاتصال.
- `android/app/src/main/java/ai/gamemind/model/GameMindModelManager.kt`: قراءة بيانات GGUF، نسخ الملف إلى مساحة التطبيق الخاصة، انتظار تهيئة المحرك، ثم تحميل النموذج.
- `android/app/src/main/java/ai/gamemind/bridge/GameMindJsBridge.kt`: جسر Kotlin محدود لتوليد النص.
- `core/native-model-provider.js`: يحول طلبات JavaScript إلى Promise ويربط callbacks.
- `core/ai-adapter.js`: يحلل مخرجات النموذج ويتحقق من الاقتراح قبل حفظه.
- `index.html`: يحمل ملفات الموفر والمحول، ويعرض زر إنشاء اقتراح بالذكاء الاصطناعي المحلي.
- `tests/browser-runtime.test.js`: يتأكد من تصدير واجهات المتصفح.
- `.github/workflows/android-kotlin.yml`: فحص تجميع Kotlin فقط، من دون إنشاء APK.

## واجهات llama.android التي تم التحقق منها

تمت مراجعة المصدر الرسمي في مستودع `ggml-org/llama.cpp`:

- `AiChat.getInferenceEngine(applicationContext)`
- `GgufMetadataReader.create().readStructuredMetadata(inputStream)`
- `InferenceEngine.state`
- `InferenceEngine.loadModel(path)`
- `InferenceEngine.sendUserPrompt(prompt)`
- `InferenceEngine.cleanUp()` و `destroy()`

المراجع:
- [MainActivity.kt](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/app/src/main/java/com/example/llama/MainActivity.kt)
- [InferenceEngine.kt](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/lib/src/main/java/com/arm/aichat/InferenceEngine.kt)
- [إعداد وحدة المكتبة](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/lib/build.gradle.kts)
- [إصدارات Gradle وKotlin](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/gradle/libs.versions.toml)

## تدفق تشغيل النموذج

1. يختار المستخدم ملفاً عبر `OpenDocument`.
2. يقرأ المدير بيانات GGUF قبل النسخ.
3. ينسخ الملف إلى `filesDir/models` دون إذن تخزين شامل.
4. ينشئ `AiChat` المحرك؛ تهيئة المكتبة الأصلية تتم بشكل غير متزامن، لذلك ينتظر المدير حالة `InferenceEngine.State.Initialized` أو حالة خطأ قبل استدعاء `loadModel`.
5. بعد نجاح التحميل، تسجل Activity الجسر باسم `GameMindAndroid`.
6. تستدعي صفحة الويب `window.connectGameMindModel()` لإنشاء الموفر والمحول.
7. زر «اقتراح بالذكاء الاصطناعي المحلي» يرسل آخر جلسات اللعبة إلى المحول. تحفظ النتيجة كاقتراح `pending`، ولا تنفذ تلقائياً.

## إعداد المشروع الأصلي

- `llama.cpp` مربوط كـ Git submodule.
- `android/settings.gradle.kts` يربط `:llamaRuntime` بمجلد `examples/llama.android/lib` من المصدر الرسمي.
- الإعدادات تتبع المثال الرسمي: JDK 17، AGP 8.13.2، Kotlin 2.3.0، compileSdk 36، minSdk 33، NDK 29.0.13113456، CMake 3.31.6.
- ABI المضمنة في المثال الرسمي: `arm64-v8a` و `x86_64`. لم يتم التحقق بعد من ABI الفعلية لهاتف المستخدم.

## ضوابط الأمان ودورة الحياة

- WebView يحمل ملفات التطبيق المحلية عبر `WebViewAssetLoader` ولا يسمح بالتنقل إلى مضيف خارجي.
- لا تفتح `JavascriptInterface` لمحتوى غير موثوق.
- حد الطلب 12000 حرف ومعرف الطلب محدود بأحرف آمنة.
- الجسر يوفر توليد نص فقط، ولا يملك دوالاً للتحكم باللعبة أو الجهاز.
- الاقتراحات تبقى معلقة حتى يراجعها المستخدم.
- ملفات النموذج محفوظة في مساحة التطبيق الخاصة؛ يحذف المدير الملف النشط عند إغلاقه بشكل طبيعي.

## التحقق وما لم يكتمل

- نجحت اختبارات Node السابقة على commits سابقة، ويضيف التغيير الحالي اختباراً لتصدير واجهات المتصفح.
- تم إعداد workflow لتجميع Kotlin في وحدة التطبيق ووحدة المحرك دون إنشاء APK. نتيجة التشغيل على آخر commit تنتظر التحقق.
- لم يتم حتى الآن إثبات نجاح بناء C++/NDK، أو بناء APK، أو تشغيل النموذج على الهاتف.
- لم يتم اختبار اختيار ملف GGUF كبير، أو قياس RAM/الحرارة/سرعة التوليد على الجهاز.
