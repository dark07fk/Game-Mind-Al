# On-device vision research

Updated: 2026-12-04

## Current gap

The gameplay runtime currently obtains a screenshot frame and OCR text with normalized text boxes. It does not yet pass the screenshot pixels into the local language model. Therefore it cannot reliably understand game icons, non-text controls, scene objects, or visual state. Do not enable taps on guessed icon locations.

## Existing components already in the project

- Android MediaProjection capture provides the latest frame in memory.
- ML Kit handles Latin OCR; the optional PaddleOCR Arabic backend is integrated in source and has explicit model installation and ONNX compatibility checks.
- `core/game-agent-runtime.js` currently builds a text-only perception object from OCR lines and sends it to the text generation provider.
- The action validator intentionally blocks movement and camera actions in OCR-only mode. Keep this restriction until visual perception is actually wired, tested, and validated.

## Ready-made vision options reviewed

### 1. llama.cpp multimodal runtime (preferred integration direction)

The repository already pins llama.cpp at `d4adfb478e8f217a971686ed37a8cedd7c9cc7dd`. At that exact source revision:

- `tools/mtmd` exists and builds the `mtmd` CMake library target.
- The public `mtmd.h` API can initialize a multimodal projector from a separate `mmproj` GGUF file alongside the text model, create an image bitmap from RGB data, tokenize text/image parts, and encode image chunks.
- `mtmd-helper.h` provides `mtmd_helper_eval_chunks()` to evaluate text and media chunks into a llama context.
- The API header explicitly labels the interface experimental and subject to breaking changes.
- The upstream Android `llama.android` sample currently exposes text-only `InferenceEngine` operations (`loadModel`, `setSystemPrompt`, `sendUserPrompt`); it does not expose an image-input method. The current Game-Mind-Al bridge is based on that text-only API.

This is the best architectural fit because it reuses the existing local GGUF engine rather than introducing another inference runtime. However, it is **not** a drop-in Kotlin feature. It needs a JNI extension that loads and owns the matching mmproj context, accepts a bounded screenshot byte buffer, converts it to RGB, evaluates multimodal chunks in the same llama context, and safely releases the vision context with the text model. The existing text-only chat state and cancellation lifecycle must remain correct.

Official upstream references:
- https://github.com/ggml-org/llama.cpp/blob/d4adfb478e8f217a971686ed37a8cedd7c9cc7dd/tools/mtmd/README.md
- https://github.com/ggml-org/llama.cpp/blob/d4adfb478e8f217a971686ed37a8cedd7c9cc7dd/tools/mtmd/mtmd.h
- https://github.com/ggml-org/llama.cpp/blob/d4adfb478e8f217a971686ed37a8cedd7c9cc7dd/tools/mtmd/mtmd-helper.h
- https://github.com/ggml-org/llama.cpp/blob/d4adfb478e8f217a971686ed37a8cedd7c9cc7dd/examples/llama.android/lib/src/main/java/com/arm/aichat/InferenceEngine.kt

### 2. Small ready-made model for a first smoke test

**SmolVLM-256M-Instruct GGUF** is the smallest official ggml-org candidate found in this review:

- Main Q8_0 GGUF: 175 MB.
- Matching Q8_0 mmproj: 104 MB.
- Both files are required for image input.
- Model card lists Apache-2.0.
- It is a general image-language model, not a Genshin/game-UI specialist. Its ability to locate small game icons or distinguish actionable controls is not established.

Official model and file listing:
- https://huggingface.co/ggml-org/SmolVLM-256M-Instruct-GGUF
- https://huggingface.co/ggml-org/SmolVLM-256M-Instruct-GGUF/tree/main

Decision: use this only as a low-cost initial compatibility/smoke-test candidate after JNI image input exists. Do not treat its answer as permission to tap or move.

### 3. ML Kit Object Detection

Official Android guide: https://developers.google.com/ml-kit/vision/object-detection/android

- On-device object detection and tracking is available for Android.
- General detection returns a small set of generic object regions and optional coarse classifications; it does not provide a Genshin-specific UI/icon vocabulary.
- A custom bundled model can be used with the custom object detector, but a suitable labeled game-UI dataset and trained model are still required.

Assessment: potentially useful as an optional region proposal tool, but not a complete game-screen interpreter. Do not add it as if it solves game understanding.

### 4. MediaPipe Tasks Vision

Official guide: https://developers.google.com/edge/mediapipe/solutions/tasks

- Provides on-device task pipelines with CPU/GPU execution.
- A task file and a model trained for the required labels are still necessary.
- It is not a universal game-screen interpreter.

Assessment: keep as a later alternative if a suitable game-specific detector is identified. Avoid adding a dependency before choosing the model and measuring memory/latency on the target phone.

## Integration plan

1. Keep the current safe OCR-only action gate unchanged.
2. Add optional mmproj file selection/import separately from the text GGUF, with matching-model validation and app-private storage.
3. Extend the existing llama.cpp Android native module with `LLAMA_BUILD_MTMD` and link the `mtmd` target only after confirming the pinned submodule CMake configuration and Android ABI.
4. Add JNI lifecycle methods for loading/unloading the matching vision projector and a bounded image-input method. Reuse the current screen-capture frame; do not persist a screenshot history.
5. Add a Kotlin/JavaScript provider method that passes one selected frame and a structured visual-analysis prompt to the native engine.
6. Return structured observations with confidence and normalized regions. Reject malformed, out-of-bounds, or low-confidence results.
7. Keep all movement, camera, combat, and other non-text actions disabled until a separate game-specific validation layer and user-approved test mode exist.
8. Benchmark image encoding latency, inference latency, peak RAM, thermal behavior, and accuracy on the actual Android phone.
9. Only after the vision path passes device tests, consider adding labeled game-specific UI examples and controlled action mapping.

## Current decision and status

- Preferred engine path: existing llama.cpp plus its `libmtmd` multimodal library.
- First model candidate: official SmolVLM-256M-Instruct Q8_0 with its matching Q8_0 mmproj.
- No vision dependency, mmproj model, or image-input JNI method has been added to Game-Mind-Al yet.
- The current Android JNI bridge remains text-only; the native multimodal API is experimental and requires a careful integration.
- No generic object detector is being added without a suitable game-specific model.
- OCR-only safety restrictions remain in force. No icon-based or guessed-coordinate actions are enabled.
- No APK is built. Android build CI compiles Kotlin/NDK sources only; device-level inference and performance tests remain outstanding.
