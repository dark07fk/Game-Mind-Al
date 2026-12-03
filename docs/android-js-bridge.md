# جسر JavaScript إلى محرك Android المحلي

## الملفات المضافة

- `core/native-model-provider.js`: موفر JavaScript يطابق واجهة `generateText(prompt)` التي يتوقعها `createAiAdapter`.
- `android/app/src/main/java/ai/gamemind/bridge/GameMindJsBridge.kt`: جسر Kotlin يستخدم `InferenceEngine.sendUserPrompt` بعد تحميل النموذج.
- `tests/native-model-provider.test.js`: اختبارات تدفق الطلبات والأخطاء وحدود الإدخال والإغلاق.

## مثال تهيئة JavaScript\n\nبعد تحميل ملف الموفر في صفحة التطبيق المحلية، أنشئ كائن الاستدعاءات ثم اربط الجسر:\n\n\`\`\`js\nwindow.GameMindNativeBridge = window.GameMindNativeBridge || {};\nconst nativeProvider = createNativeModelProvider({\n  nativeApi: window.GameMindAndroid,\n  callbackTarget: window.GameMindNativeBridge\n});\nconst adapter = createAiAdapter({\n  generateText: nativeProvider.generateText,\n  engine: gameMindEngine\n});\n\`\`\`\n\nيجب تنفيذ ذلك بعد تسجيل واجهة Kotlin باسم \`GameMindAndroid\` وبعد تحميل النموذج بنجاح.\n\n## عقد الرسائل

1. JavaScript يستدعي `window.GameMindAndroid.generate(prompt, requestId)`.
2. Kotlin يجمع رموز `sendUserPrompt` ويرسل نتيجة واحدة.
3. النتيجة تعود إلى `window.GameMindNativeBridge._resolve(serializedJson)` أو `_reject(serializedJson)`.
4. يحول الموفر النتيجة إلى Promise نصية؛ يمكن تمرير `provider.generateText` مباشرة إلى `createAiAdapter`.

## ترتيب التهيئة المطلوب في Activity

- افتح صفحة Game Mind من أصول التطبيق المحلية فقط.
- حمّل GGUF باستخدام `InferenceEngine.loadModel(path)` وانتظر اكتماله.
- أنشئ `GameMindJsBridge(webView, engine)`.
- أنشئ كائن `window.GameMindNativeBridge` في صفحة الويب قبل بدء الطلبات.
- سجل الجسر باسم `GameMindAndroid` عبر `addJavascriptInterface` بعد تحميل الصفحة المحلية الموثوقة.
- عند إغلاق Activity استدعِ `close()` للجسر ثم حرر المحرك وفق دورة حياة مكتبة llama.android.

## أمان وتشغيل

- لا تسجل الجسر قبل التأكد من أن WebView يعرض ملفات التطبيق المحلية الموثوقة؛ لا تسمح بتصفح مواقع خارجية في WebView هذا.
- لا تعرض الجسر لصفحات HTML أو إطارات غير موثوقة؛ واجهة JavaScript الأصلية ليست بديلاً عن عزل المحتوى.
- حد الطلب 12000 حرف، ومعرف الطلب محصور بأحرف آمنة، والتوليد متسلسل بقفل لتجنب استدعاءات متزامنة غير مدعومة.
- لا يتلقى Kotlin إلا نصاً للتوليد؛ لا توجد دالة تحكم في اللعبة أو تغيير إعدادات الجهاز.
- نتيجة النموذج تمر عبر `ai-adapter.js` والتحقق من JSON وتبقى الاقتراحات pending حتى موافقة المستخدم.

## ما تم اختباره وما لم يتم

اختبارات Node تغطي موفر JavaScript وحده. لم يتم بعد تجميع Kotlin داخل مشروع Android، أو توصيل WebView فعلياً، أو تحميل GGUF، أو قياس الأداء على الهاتف. هذه الملفات خطوة تكامل قابلة للمراجعة وليست إثباتاً أن تطبيق Android يعمل بعد.
