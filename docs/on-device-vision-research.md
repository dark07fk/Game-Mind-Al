# On-device vision research

Updated: 2026-12-03

## Current gap

The current gameplay runtime only receives Latin-script OCR lines and their normalized bounding boxes. That is useful for text buttons, but it does not understand icons, non-text controls, scene objects, or Arabic text. Do not enable taps on guessed icon locations.

## Candidate components

### 1. ML Kit Object Detection

Official Android guide: https://developers.google.com/ml-kit/vision/object-detection/android

- On-device object detection and tracking is available for Android.
- The general detector returns up to five objects per image and can assign tracking IDs in stream mode.
- Its built-in classification is coarse and is not a game-UI/icon vocabulary.
- Custom classification models can be used with the custom object detector; a bundled local model works offline and avoids a Firebase dependency.
- Official custom-model guide currently documents `com.google.mlkit:object-detection-custom:17.0.2`.

Assessment: useful as an optional generic visual-region detector, but insufficient by itself to identify game-specific buttons, icons, or actions. Do not add it as if it solved game understanding.

### 2. MediaPipe Tasks Vision

Official guide: https://developers.google.com/edge/mediapipe/solutions/tasks

- Provides on-device task pipelines and hardware-accelerated CPU/GPU execution.
- Android tasks load a `.task`, `.tflite`, or compatible model bundle.
- The task API is not a universal game-screen interpreter: a suitable trained model and labels are still required.
- Synchronous inference must run off the UI thread.

Assessment: a candidate runtime if a suitable icon/object model is selected later. Avoid adding a task dependency before choosing the model and measuring memory/latency on the target phone.

### 3. PaddleOCR mobile for Arabic OCR

Official Android deployment guide: https://www.paddleocr.ai/latest/en/version3.x/inference_deployment/cross_platform/android_deployment.html

Language list: https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.en.md

- PP-OCRv5 multi-language recognition explicitly lists Arabic, Persian, Uyghur, Urdu, Pashto, Kurdish, Sindhi, and Balochi.
- The Android deployment example uses an offline-capable local model pipeline with ONNX Runtime; its documented sample stack includes ONNX Runtime Android 1.21.1 and OpenCV 4.5.3, with minSdk 26.
- It requires detector and recognizer model assets, so model size, APK/app storage impact, and inference latency must be measured before integration.

Assessment: strongest researched candidate for Arabic text recognition in this project. Keep ML Kit Latin OCR as the current path and treat PaddleOCR Arabic as a separate optional backend until the exact mobile model assets, licenses, ABI compatibility, and performance are verified.

## Recommended staged approach

1. Keep the current safe OCR-only tap gate unchanged.
2. Add an OCR provider interface so Latin ML Kit and an Arabic-capable provider can coexist without changing the agent core.
3. Prototype Arabic OCR with a small set of representative game screenshots; record text accuracy, bounding-box quality, latency, and memory.
4. Add generic object detection only as region proposals. Never map generic labels directly to game actions.
5. For icon interaction, require a game-specific labeled detector/classifier and confidence threshold, then validate its boxes and action type before input.
6. Benchmark on the actual Android device before enabling any non-text interaction.

## Current decision

No vision dependency or model asset is added in this research commit. This avoids increasing app size or build risk while Android CI is still queued. No APK is built.
