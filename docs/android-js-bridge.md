# تكامل النموذج المحلي على Android

## الملفات الموجودة

- `core/native-model-provider.js`: موفر JavaScript بواجهة `generateText(prompt)`.
- `android/app/src/main/java/ai/gamemind/model/GameMindModelManager.kt`: تهيئة محرك llama.android، فحص ترويسة GGUF، ونسخ النموذج المختار إلى مساحة التطبيق الخاصة ثم تحميله.
- `android/app/src/main/java/ai/gamemind/bridge/GameMindJsBridge.kt`: جسر WebView يمرر النص إلى `InferenceEngine.sendUserPrompt` ويعيد النتيجة إلى JavaScript.
- `tests/native-model-provider.test.js`: اختبارات موفر JavaScript وتدفق الطلبات والأخطاء وحدود الإدخال والإغلاق.

## واجهات llama.android التي تم التحقق منها

تمت مراجعة مثال `llama.android` الرسمي في مستودع `ggml-org/llama.cpp`. واجهات المثال المستخدمة هنا هي:

- `AiChat.getInferenceEngine(applicationContext)` لإنشاء المحرك.
- `GgufMetadataReader.create().readStructuredMetadata(inputStream)` لقراءة بيانات ملف GGUF.
- `InferenceEngine.loadModel(modelFile.path)` لتحميل الملف.
- `InferenceEngine.sendUserPrompt(prompt)` لتلقي تدفق النص.
- `InferenceEngine.destroy()` لتحرير المحرك.

المراجع الرسمية:
- [MainActivity.kt](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/app/src/main/java/com/example/llama/MainActivity.kt)
- [إعداد وحدة التطبيق](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/app/build.gradle.kts)
- [إعداد وحدة المحرك الأصلي](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/lib/build.gradle.kts)
- [إصدارات Gradle وKotlin](https://github.com/ggml-org/llama.cpp/blob/master/examples/llama.android/gradle/libs.versions.toml)

## تدفق تحميل النموذج

1. يختار المستخدم ملفاً عبر Android Storage Access Framework باستخدام `OpenDocument`.
2. يمرر الـ Activity قيمة `Uri` إلى `GameMindModelManager.loadFromUri(uri)` ضمن coroutine مرتبطة بدورة حياة الشاشة.
3. يقرأ المدير بيانات GGUF أولاً، ثم ينسخ الملف إلى `filesDir/models` دون طلب إذن تخزين شامل.
4. ينشئ المدير `InferenceEngine` عند الحاجة، ثم يستدعي `loadModel`.
5. بعد اكتمال التحميل فقط، تنشئ الشاشة `GameMindJsBridge(webView, engine)` وتسجل الواجهة باسم `GameMindAndroid`.
6. يربط JavaScript `createNativeModelProvider` مع `createAiAdapter`. تبقى الاقتراحات بحالة `pending` حتى يوافق المستخدم.

مثال الربط في JavaScript:

```js
window.GameMindNativeBridge = window.GameMindNativeBridge || {};
const nativeProvider = createNativeModelProvider({
  nativeApi: window.GameMindAndroid,
  callbackTarget: window.GameMindNativeBridge
});
const adapter = createAiAdapter({
  generateText: nativeProvider.generateText,
  engine: gameMindEngine
});
```

## ضوابط الأمان ودورة الحياة

- افتح ملفات التطبيق المحلية الموثوقة فقط في WebView الذي يسجل الجسر؛ لا تسمح بتصفح مواقع خارجية فيه.
- لا تعرض `JavascriptInterface` لمحتوى أو إطارات غير موثوقة.
- حد الطلب 12000 حرف، ومعرف الطلب محدود بأحرف آمنة، والتوليد متسلسل بقفل.
- لا يوفر الجسر أو مدير النموذج أي دوال للتحكم باللعبة أو تغيير إعدادات الهاتف.
- عند إغلاق الشاشة، أوقف الجسر عبر `close()` ثم حرر المحرك عبر `destroy()`، مع تجنب تحرير المحرك قبل إيقاف مهام التوليد.

## الحالة والاختبارات

- نجحت اختبارات Node الخاصة بموفر JavaScript وتكامله مع محول الذكاء الاصطناعي في GitHub Actions.
- أضيف مدير تحميل GGUF بناءً على واجهات المثال الرسمي.
- لم يتم بعد إنشاء مشروع Android Gradle كامل يضم وحدة llama.cpp الأصلية، ولم يتم تجميع Kotlin، أو تشغيل WebView، أو تحميل نموذج فعلي، أو قياس الأداء على الهاتف.
- هذه الملفات مكونات تكامل وليست APK أو تطبيق Android مكتمل التشغيل.
