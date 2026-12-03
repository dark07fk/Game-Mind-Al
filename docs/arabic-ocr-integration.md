# Arabic OCR integration decision

Updated: 2026-12-03

## Decision

Use PaddleOCR's Android SDK as the first Arabic OCR prototype, while retaining the existing ML Kit Latin recognizer as a fallback. Do not register an Arabic provider in the app until the real Android backend and model assets are present and tested.

Official references:
- Android deployment: https://www.paddleocr.ai/latest/en/version3.x/inference_deployment/cross_platform/android_deployment.html
- PP-OCRv5 multilingual model list: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.en.md
- OCR model catalogue: https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/OCR.html

## Selected model family

- Text detector: PP-OCRv5 mobile detection model. The published catalogue lists it at approximately 4.7 MB.
- Text recognizer: `arabic_PP-OCRv5_mobile_rec`. The multilingual model list explicitly includes Arabic, Persian, Uyghur, Urdu, Pashto, Kurdish, Sindhi, and Balochi; the catalogue lists the Arabic recognizer at approximately 7.6 MB.
- The detector and recognizer are separate assets. A recognizer alone cannot locate text in a screenshot.
- Use the Android SDK's configurable detector and recognizer asset paths; do not assume the demo's default model is Arabic.

## Android integration facts

The official Android deployment sample documents:
- ONNX Runtime Android 1.21.1
- OpenCV 4.5.3
- minSdk 26
- JDK 17
- A standalone `ppocr-sdk` module, with either source-module or AAR integration

This app currently uses minSdk 33 and JDK 17, so the documented minimum SDK/JDK requirements do not block integration. They do not prove ABI compatibility or acceptable performance on the target phone.

## Integration contract for Game Mind

The Arabic backend must return the existing normalized OCR shape:
```js
{
  text: "ابدأ",
  script: "arabic",
  lines: [{
    text: "ابدأ",
    normalizedBox: { left: 0.1, top: 0.2, right: 0.5, bottom: 0.3 }
  }]
}
```

Rules:
1. Coordinates must be normalized against the exact captured bitmap width and height, not the WebView size.
2. Reject missing, inverted, non-finite, or out-of-range boxes.
3. Preserve Arabic logical text; do not reverse strings manually. Let Android text rendering and Unicode bidi handling display it.
4. Keep the current Latin provider available as fallback, but report the actual provider/script used.
5. Keep the agent's tap validation restricted to a validated OCR text box. OCR confidence and button semantics should be added before treating every recognized line as tappable.
6. Do not enable swipe or icon taps as a side effect of adding Arabic OCR.

## Work required before enabling

- Inspect the exact model download sources, licenses, checksums, and redistribution terms.
- Confirm the SDK API accepts the PP-OCRv5 Arabic recognition model with the selected mobile detector.
- Inspect the SDK's transitive dependencies and resolve conflicts with this app's Gradle catalog.
- Check arm64-v8a and x86_64 packaging, native library size, and model storage size.
- Add an Android backend behind a narrow Kotlin interface; keep ML Kit as the existing Latin implementation.
- Add tests for Arabic output normalization, right-to-left text preservation, malformed boxes, and provider fallback.
- Benchmark latency and memory on the actual Android phone before enabling it in normal gameplay.

## Current status

Research and integration decision only. No PaddleOCR dependency or model asset has been added, and Arabic OCR is not yet available in the app. The current runtime remains Latin-only. No APK has been built.
