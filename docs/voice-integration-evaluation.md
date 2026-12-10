# Offline voice stack evaluation

Status (2026-12-06): local push-to-talk capture and optional Sherpa Moonshine/Nabra source integrations are implemented and pass CI source/API checks. Model inference and audio behavior remain unverified on the target phone; no APK has been built.

## Recommended existing engine

Use **sherpa-onnx** as the first integration candidate rather than implementing ASR/TTS from scratch.

- Official project: https://github.com/k2-fsa/sherpa-onnx
- Android documentation: https://k2-fsa.github.io/sherpa/onnx/android/index.html
- The project supports local/offline speech recognition and speech synthesis on Android, with Java/Kotlin APIs and Android sample applications.
- Its Android ASR sample uses an explicit microphone permission, Android `AudioRecord`, mono 16 kHz PCM input, and a streaming recognizer. Keep Game-Mind-Al voice capture push-to-talk and user-visible; do not record in the background.
- The upstream TTS Android sample uses `OfflineTts` and `AudioTrack` playback. The TTS app sample currently uses a separate phonemizer dependency for some models.

## Arabic speech-to-text candidate

**Moonshine v2 base Arabic, quantized**:
- Model: `sherpa-onnx-moonshine-base-ar-quantized-2026-02-27`
- Official model page: https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-base-ar-quantized-2026-02-27
- Official docs include a real-time/streaming Android example for this Arabic model.
- Published package size is about 142 MB: decoder 109 MB, encoder 31.3 MB, plus tokens and license files.
- The Arabic model uses the Moonshine Community License (non-commercial terms for non-English models). Keep the project personal/non-commercial and review the full license before any redistribution or public release.
- Evaluate recognition with clear Modern Standard Arabic speech; do not add dialect-specific acceptance criteria.

## Arabic text-to-speech candidate

**Nabra-82M Arabic (MSA), int8, packaged for sherpa-onnx**:
- Sherpa-ONNX model page: https://huggingface.co/csukuangfj/nabra-82m-arabic-int8
- Model card describes an 82M Arabic Modern Standard Arabic model using the Kokoro runtime input signature and provides `model.int4.onnx`, `tokens.txt`, and `voices.bin` in its conversion instructions.
- Sherpa-ONNX's Android TTS APK listing includes an arm64-v8a Arabic Nabra int8 build.
- Upstream Arabic Nabra model card: https://huggingface.co/oddadmix/Nabra-82M-v0.1
- The upstream Nabra card identifies Apache-2.0, MSA-only output, and a single voice; it also warns that pronunciation quality depends on appropriate Arabic diacritics. Verify the exact license and files for the packaged ONNX artifact before bundling it.
- Use Modern Standard Arabic sample phrases when evaluating pronunciation before selecting it as the default voice.

## Integration plan

1. Inspect the exact Sherpa-ONNX Android library packaging for the current release and confirm the phone ABI before adding native libraries. Do not compile or package every ABI blindly.
2. Pin an upstream Sherpa-ONNX release and preserve its Apache-2.0 license and notices.
3. Download ASR/TTS model files only from the selected official model repositories; pin immutable revisions and verify SHA-256 before accepting files.
4. Keep model files in app-private storage with bounded downloads, free-space checks, cancellation, and atomic replacement.
5. Add a microphone permission request and a visible press-to-talk control. Stop capture immediately when the user releases the control or leaves the voice screen.
6. Keep speech recognition local. Send recognized text to the existing local AI adapter only after the user confirms it.
7. Add a separate speak-response control; do not auto-play generated speech without a user action.
8. Validate cold-start time, RAM use, battery/thermal impact, Arabic accuracy, pronunciation, and interruption/stop behavior on the actual phone.

## Current decision

- ASR: Moonshine v2 base Arabic quantized through the optional Sherpa-ONNX v2.0.3 runtime source set.
- TTS: Nabra-82M Arabic MSA int8 through the optional Sherpa-ONNX v2.0.3 runtime source set.
- Engine: pinned Sherpa-ONNX Android API, built as an arm64 static-ONNX experiment for CI.
- Main-source push-to-talk capture, runtime permission flow, transcript review, and explicit local submission are implemented.
- These are source/API integrations only. Model weights are not confirmed installed on the phone, and device inference/audio output remain untested. No APK has been built.

## Android packaging findings (verified against upstream sample)

- The official Android sample is a standalone application module; its app Gradle file does not expose sherpa-onnx as a normal Maven dependency.
- The upstream Android build guide distributes prebuilt native Android libraries in a release archive (documented release example: v2.0.3). The application must package the required native .so files for its supported ABI(s), alongside the Kotlin API sources/dependencies.
- The upstream build guide lists arm64-v8a, armeabi-v7a, x86_64, and x86; it explicitly advises selecting only the ABI(s) actually required. Game-Mind-Al's phone ABI has not been verified, so no Sherpa native library has been added yet.
- The upstream ASR sample requests RECORD_AUDIO and captures mono 16-bit PCM at 16 kHz through AudioRecord. Game-Mind-Al's manifest currently does not declare RECORD_AUDIO; add it only together with a visible, user-initiated push-to-talk feature and its runtime permission flow.
- The current app has minSdk 33 and Java/Kotlin 17, while the upstream sample uses lower SDK/JVM targets. This does not by itself establish integration compatibility; the exact native archive, Kotlin API source compatibility, packaging, and Gradle build must be validated in CI before enabling voice.
- Do not copy the upstream sample's immediate microphone request at activity startup. Request permission only after the user taps the voice control, and stop/release AudioRecord on release, cancellation, screen exit, and lifecycle shutdown.

## Sherpa release artifact review

- The official v2.0.3 GitHub release publishes a prebuilt Android AAR named `sherpa-onnx-2.0.3.aar` (52,411,426 bytes) and a JVM API JAR. The AAR's published SHA-256 is `4c766e2e74c9d33d595338c21fe3b305c73ba45d47e96a235675c33142a2ec50`.
- This is a more maintainable integration candidate than manually copying Kotlin wrappers and native libraries, but its contents and ABI coverage have not yet been inspected in this environment. Do not add it to Gradle until verifying its `classes.jar`, `jni/<abi>/*.so` contents, and any native-library collisions with the app's existing ONNX Runtime Android dependency (used by Paddle Arabic OCR).
- Keep the AAR optional until the Sherpa native runtime and the existing ONNX Runtime dependency are proven compatible. Avoid shipping duplicate/conflicting `libonnxruntime.so` copies or silently changing the PaddleOCR runtime.
- Release reference: https://github.com/k2-fsa/sherpa-onnx/releases/tag/v2.0.3


## AAR source-project inspection (verified; binary still uninspected)

- The upstream repository contains a dedicated Android library module at `android/SherpaOnnxAar/sherpa_onnx`, not just an application sample. Its Gradle module applies the Android library and Kotlin Android plugins, declares minSdk 21, and compiles the Sherpa Kotlin API wrappers into the AAR.
- The upstream README documents building that AAR by copying the release archive's native libraries into `sherpa_onnx/src/main/jniLibs/` for `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`, then running `:sherpa_onnx:assembleRelease`. This confirms the intended AAR packaging layout and that ABI-specific native libraries are a required part of the build.
- The source tree exposes Kotlin APIs in package `com.k2fsa.sherpa.onnx`, including online recognizer and TTS classes. The regular ASR sample imports and uses these APIs directly.
- This source inspection does **not** reveal the actual contents of the published 52.4 MB release AAR or the native dependencies inside its .so files. In particular, whether the release package embeds its own ONNX Runtime and whether that conflicts with PaddleOCR's ONNX Runtime Android 1.21.1 remains unverified. Keep the AAR out of the app until the binary can be inspected or a safe native-runtime coexistence path is demonstrated.
- The Node test workflow for Game-Mind-Al commit `c226e816f5cbc18dbf6ccb386b8f3a1899f11854` completed successfully. The Kotlin compile workflow for the same commit was still running during this inspection; record its final result separately rather than treating it as passed.


## Sherpa AAR module dependency review

- Inspected upstream `android/SherpaOnnxAar/sherpa_onnx/build.gradle.kts`: the module builds a Kotlin Android library with namespace `com.k2fsa.sherpa.onnx`, minSdk 21, and Java/Kotlin bytecode target 1.8. Its declared Gradle dependencies are AndroidX Core KTX, AppCompat, and Material; it does not declare an ONNX Runtime Maven dependency.
- Inspected the upstream AAR README: it instructs maintainers to copy the release archive's ABI-specific `jniLibs/<abi>/*` into the module before assembling the AAR. Therefore native runtime code is supplied through those prebuilt shared libraries, not through the module's declared Gradle dependencies.
- Game-Mind-Al currently uses `com.microsoft.onnxruntime:onnxruntime-android:1.21.1` for PaddleOCR. The absence of a Gradle ONNX Runtime dependency in Sherpa's module is **not** proof that the native .so bundle avoids or duplicates ONNX Runtime. The release archive/AAR binary still needs inspection (for example, listing AAR entries and checking ELF dependencies) before integration. Do not add Sherpa to app dependencies yet.
- Sherpa's `OfflineRecognizer.kt` exposes a file-backed model configuration and native recognizer constructor; this matches the intended app-private downloaded-model approach at API level. Actual selected Moonshine-v2 configuration and audio input path still need to be implemented and tested.


## ONNX Runtime collision analysis (verified against Sherpa v2.0.3 source)

- Fetched the exact `v2.0.3` tag's `build-android-arm64-v8a.sh` and `CMakeLists.txt` from the upstream repository. The arm64 Android build script defaults `BUILD_SHARED_LIBS` to `ON` and defaults Sherpa's ONNX Runtime version to `1.28.2`. In that mode it downloads and packages `libonnxruntime.so` alongside `libsherpa-onnx-jni.so`.
- This differs from Game-Mind-Al's PaddleOCR dependency `onnxruntime-android:1.21.1`. Android packages cannot safely include two different files with the same native soname `libonnxruntime.so`; Gradle `pickFirst` is not a compatibility solution. Upstream Sherpa issue reports and Android linker behavior demonstrate versioned-symbol failures when mismatched ONNX Runtime copies are selected.
- The same v2.0.3 build script documents a supported alternative: set `BUILD_SHARED_LIBS=OFF`. It then downloads the static ONNX Runtime archive and links `libonnxruntime.a` into `libsherpa-onnx-jni.so`, so the JNI library is the only Sherpa native library needed for that runtime path. This is the preferred experiment to avoid shipping a second `libonnxruntime.so` beside PaddleOCR's 1.21.1 runtime.
- This is a source-level coexistence strategy, not yet a proven integration. Before adding Sherpa, build a pinned arm64-only static-runtime AAR, inspect its packaged `jni/<abi>/*.so` entries and ELF `DT_NEEDED` dependencies, verify no external `libonnxruntime.so` dependency remains for Sherpa, then run both Sherpa ASR/TTS and PaddleOCR in the same process on the target phone. Do not use `pickFirst` or silently upgrade PaddleOCR's runtime.
- The app's actual ABI is still unknown. Do not start the arm64-only build until ABI is confirmed from the device/build configuration.
- Exact upstream source: https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.3/build-android-arm64-v8a.sh and https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.3/CMakeLists.txt


## Model-card recheck (2026-12-04)

- The Moonshine Arabic model repository contains a dedicated LICENSE file. Its text explicitly distinguishes English models (MIT) from non-English models, including Arabic, which are under the Moonshine Community License. Treat the Arabic checkpoint as non-commercial unless the license terms are separately reviewed and applicable permission is obtained. The repository's displayed model files total about 142 MB (109 MB decoder + 31.3 MB encoder + tokens/license).
- A separate Sherpa-compatible Nabra package is available at https://huggingface.co/marwanelamami/nabra-82m-sherpa-onnx. Its model card explicitly lists Apache-2.0 and provides INT4 (57 MB), INT8 (83 MB), and FP16 (163 MB) ONNX variants, plus tokens and voice files. It targets Modern Standard Arabic, one voice (af_msa), and 24 kHz mono output; it is the selected Modern Standard Arabic voice.
- The Sherpa package card states that the INT8 variant is intended for clean audio and uses the Kokoro model configuration. A separate upstream Nabra card warns that Arabic pronunciation is best with diacritics and that memory grows with utterance length. Keep speech synthesis sentence-bounded and measure peak memory on-device before enabling it.
- The earlier csukuangfj/nabra-82m-arabic-int8 page describes a conversion workflow and points to the packaged model repository above. For app integration, prefer the packaged Sherpa-compatible repository with its explicit Apache-2.0 metadata over assuming the conversion-source repository is itself the ready-to-load runtime bundle.
- The Moonshine ASR model's Arabic license is more restrictive than the Nabra TTS package's Apache-2.0 license. Record and preserve these licenses separately; do not treat the two voice components as having one shared license.

Official model references:
- https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-base-ar-quantized-2026-02-27
- https://huggingface.co/csukuangfj2/sherpa-onnx-moonshine-base-ar-quantized-2026-02-27/blob/main/LICENSE
- https://huggingface.co/marwanelamami/nabra-82m-sherpa-onnx
- https://huggingface.co/oddadmix/Nabra-82M-v0.1

## Latest Game-Mind-Al CI checkpoint (2026-12-04)

- Repository head checked: 2a769e3143583d52cff686a3681bce0e6af3c577.
- Node test workflow run 47232669754: completed successfully.
- Android Kotlin/NDK workflow run 47232670161: completed successfully, including the Kotlin and native compile task invocation. The workflow does not build an APK.
- No microphone permission, Sherpa native library, or voice model has been added. Device ABI confirmation and native-runtime coexistence checks remain prerequisites.


## Game-Mind-Al voice session contract (2026-12-05)

- Added `core/voice-session.js` and loaded it from `index.html` as a reusable session controller. It is a safety/lifecycle contract, not a claim that microphone capture or Sherpa inference is integrated.
- The controller requires an explicit microphone-permission grant before push-to-talk; capture starts only on `pressToTalk()` and stops on `release()` or `stop()`.
- Recognized text remains pending until it is presented to the user and `confirmTranscript(true)` is explicitly called. Only then is it passed to the existing local-AI callback.
- Speech synthesis is a separate explicit `speak(text)` action; there is no autoplay. Input/output text is bounded to 1,200 characters.
- Added tests for permission gating, press/release lifecycle, transcript confirmation, bounded input, explicit speech, and stopping an active session.
- No Android microphone permission, AudioRecord capture, Sherpa AAR/JNI library, or model assets were added. Native integration still waits for ABI and ONNX Runtime coexistence verification.


## Latest verification and model-license clarification (2026-12-05)

- Game-Mind-Al head at the start of this checkpoint: `c640ffc905a2527ac469fa2a3e668ed164e507c0`.
- Node test workflow run `47438181733`: completed successfully.
- Android Kotlin compile workflow run `47438181722`: completed successfully. Its final step, “Compile Kotlin sources only (no APK)”, succeeded. No APK was built.
- The Sherpa-ONNX documentation lists an Arabic Moonshine v2 model with an Android streaming-ASR example, and an upstream issue confirms a prebuilt arm64-v8a Arabic Moonshine demo APK. This strengthens the feasibility of Arabic streaming ASR on Android, but it does not prove Game-Mind-Al's AAR/native dependency compatibility or recognition accuracy for Modern Standard Arabic.
- Important license check: the exact selected model repository's own `LICENSE` file says models for languages other than English are under the Moonshine Community License, including Arabic. This model-specific license is the relevant artifact notice; do not infer MIT licensing from a general statement about streaming models elsewhere in the Moonshine documentation. Personal/hobby use is described as non-commercial in the license, but any redistribution or commercial use requires separate review of the full terms.
- The model repository currently has no model card, so the model's metadata and file hashes still need to be pinned from its actual file list before downloading it into the app.
- Sherpa's upstream Android build script explicitly documents `BUILD_SHARED_LIBS=OFF` as statically linking ONNX Runtime into `libsherpa-onnx-jni.so`. This remains the preferred coexistence experiment with PaddleOCR's ONNX Runtime 1.21.1, but it must be built for the confirmed device ABI and inspected at ELF level before integration.
- No Sherpa AAR/JNI library, microphone permission, AudioRecord capture, or voice model assets have been added. The next prerequisites are to obtain the phone's ABI from the in-app read-only device inspection, pin the model revision and license, and validate a static Sherpa native build alongside PaddleOCR. Voice remains unintegrated; push-to-talk and transcript confirmation are still enforced by the existing session contract.



## Target phone identified by user (2026-12-05)

- User identified the target device as **TECNO CAMON 40 Pro 5G**, model code **CM7**.
- TECNO's official specification page lists Android 15 and the MediaTek Dimensity 7300 Ultimate processor. The official product spec lists 8 GB or 12 GB physical RAM configurations (with additional extended RAM marketing figures) and 256 GB storage.
- The Dimensity 7300 platform is an ARM-based 64-bit platform, so `arm64-v8a` is the expected native ABI target. However, the device's installed firmware ABI list must still be read from Android at runtime before packaging a native library; model specifications alone do not prove which ABIs the firmware exposes.
- Next implementation target: test the in-app read-only device inspector on this handset, record `supportedAbis`, `supported32BitAbis`, `supported64BitAbis`, and `is64BitProcess`, then build/inspect only the confirmed ABI variant of Sherpa-ONNX with static ONNX Runtime linkage. Keep the Sherpa integration disabled until the same-process PaddleOCR + Sherpa compatibility test passes.
- Official device specification: https://www.tecno.com/iq-en/phones/tech-specs/techspecs/camon-40-pro-5g/

## Published AAR binary audit (2026-12-05; verified artifact)

- The pinned v2.0.3 AAR SHA-256 was verified by the GitHub Actions audit. The archive contains libonnxruntime.so, libsherpa-onnx-c-api.so, libsherpa-onnx-cxx-api.so, and libsherpa-onnx-jni.so for arm64-v8a, armeabi-v7a, x86, and x86_64.
- ELF inspection confirms that the Sherpa C API, C++ API, and JNI libraries declare a dynamic dependency on libonnxruntime.so. The bundled ONNX Runtime advertises the symbol version namespace VERS_1.28.2; Sherpa native libraries also request that namespace.
- Game-Mind-Al currently pins com.microsoft.onnxruntime:onnxruntime-android:1.21.1. Therefore the published AAR is NOT safe to add as-is: it brings a second native library with the same soname and Sherpa requests ONNX Runtime 1.28.2 symbols. Do not use Gradle pickFirst, and do not replace the PaddleOCR runtime merely to make packaging pass.
- The audit artifact is attached to workflow run 47531386830 and is retained until 2026-12-19. The report includes the full ELF metadata and archive listing.
- Next safe experiment: build a pinned, arm64-only Sherpa AAR from the v2.0.3 source with BUILD_SHARED_LIBS=OFF; inspect the resulting AAR and every ELF DT_NEEDED entry to prove the Sherpa native libraries no longer require an external libonnxruntime.so. The source-level build option is not proof that the produced AAR will be collision-free; keep it out of the app until the resulting artifact is inspected and tested alongside PaddleOCR.
- This audit did not add Sherpa to Gradle, add microphone permission, download speech models, or build an APK.

## Static arm64 AAR experiment (2026-12-05; binary verified)

- Built the upstream Sherpa-ONNX v2.0.3 Android Kotlin AAR from the pinned source tag with `BUILD_SHARED_LIBS=OFF`, TTS enabled, C API disabled, JNI enabled, and arm64-v8a only.
- GitHub Actions run: https://github.com/dark67fjk-byte/Game-Mind-Al/actions/runs/47534078733 (all build, AAR assembly, native-linkage verification, and artifact upload steps succeeded).
- Artifact: `sherpa-onnx-v2.0.3-arm64-static.aar`, available from that run's artifact `sherpa-onnx-v2.0.3-static-arm64-aar-experiment` until 2026-12-19. The AAR SHA-256 is `f561adff53578940b9b2759d5275855fd8b1f0d9b6d7c7c26e7453acc455dd84`.
- Independently downloaded and inspected the produced artifact. It contains `classes.jar` and exactly one native library: `jni/arm64-v8a/libsherpa-onnx-jni.so` (24,743,144 bytes). There is no packaged `libonnxruntime.so`.
- Independently ran ELF inspection on the JNI library. Its `DT_NEEDED` entries are only Android system libraries (`libandroid.so`, `liblog.so`, `libm.so`, `libdl.so`, and `libc.so`); there is no dynamic dependency on `libonnxruntime.so`. This confirms that Sherpa's ONNX Runtime was statically linked into its JNI library and avoids the duplicate-soname collision with the app's existing ONNX Runtime Android 1.21.1 dependency at the packaging/linker level.
- The AAR exposes Kotlin APIs including `OfflineRecognizer`, `OnlineRecognizer`, and `OfflineTts`; the build enables TTS. The AAR was inspected with `javap` to confirm these API classes exist.
- Node tests, Android Kotlin compile check, and the static AAR experiment all succeeded on commit `791d42293212cd165176da99dd2608564183b076`.
- **Not yet integrated into the app**: the AAR has not been added to the app's Gradle dependencies, no microphone permission or AudioRecord path has been added, and no speech model has been downloaded. The phone's actual supported ABI is still unverified; the arm64 AAR must not be enabled on the device until the app's runtime ABI probe confirms arm64-v8a.
- Next steps: verify the target device ABI, add a reproducible way to supply this pinned AAR to Gradle, compile the app with the AAR, implement explicit push-to-talk and lifecycle-safe AudioRecord capture, then test selected Arabic ASR/TTS models and PaddleOCR together on-device. Do not treat the static-linkage audit as proof of runtime correctness or Modern Standard Arabic recognition accuracy.

## Sherpa static AAR app compile finding (2026-12-05; commit e7d47d7)

- The static arm64 AAR build, AAR assembly, and ELF linkage audit all completed successfully in workflow run 47541186084. The recursive llama.cpp submodule checkout also succeeded and resolved the missing version catalog from the previous attempt.
- The subsequent full app Kotlin compile reached the app sources and failed on two existing multimodal calls:
  - `GameMindJsBridge.kt` calls `InferenceEngine.sendImagePrompt(prompt, image)`.
  - `GameMindModelManager.kt` calls `InferenceEngine.loadVisionProjector(path)`.
- Inspected the exact llama.cpp submodule revision `d4adfb478e8f217a971686ed37a8cedd7c9cc7dd`. Its Android `InferenceEngine` interface exposes text-only `sendUserPrompt(message, predictLength)`, `loadModel(path)`, and lifecycle methods; it does not declare either multimodal method. The API mismatch is therefore real and independent of Sherpa.
- Do not add fake extension methods, remove the vision calls, or mark this compile as passed. The current app's vision path needs a real multimodal backend compatible with the pinned llama.cpp revision (or a deliberate, separately tested native mtmd integration) before full app Kotlin compilation can pass.
- Sherpa AAR native packaging remains verified at the ELF level, but its integration is not yet proven by a successful app compile. The failed full-app compile must not be interpreted as a Sherpa API incompatibility.
- Next: evaluate an actual llama.cpp Android multimodal implementation for the pinned revision and preserve the existing local-only image handling. In parallel, validate Sherpa Kotlin APIs in an isolated compile target so unrelated vision compilation errors do not obscure the speech-library API check. No microphone permission, AudioRecord capture, speech model, or APK has been added/built.

## Sherpa + MTMD compile verification (2026-12-05; commit 2daa68f)

- Fixed the Sherpa integration workflow so its app compile job applies the repository's pinned llama.cpp MTMD patch before compiling. This keeps the image APIs under test instead of hiding the pre-existing multimodal source requirement.
- Added `android.useAndroidX=true` to the isolated Sherpa API probe project; the previous isolated failure was caused by missing AndroidX project configuration, not by the Sherpa API.
- GitHub Actions run `47547194185`: all three jobs completed successfully:
  - `build-static-aar`: built the pinned Sherpa-ONNX v2.0.3 arm64-v8a AAR with static ONNX Runtime, assembled the Kotlin API AAR, verified native linkage, and uploaded the experiment artifact.
  - `app-kotlin-integration-check`: applied the pinned MTMD patch and successfully compiled app Kotlin sources against the just-built Sherpa AAR.
  - `sherpa-api-isolated-check`: successfully compiled the `OfflineRecognizer` and `OfflineTts` API probe in a minimal Android library module.
- Android Kotlin/NDK workflow run `47547194247`: succeeded, including the pinned MTMD patch and `:app:compileDebugKotlin` / native build task.
- Node test workflow run `47547194145`: succeeded.
- The previous isolated Sherpa and app integration compile failures are resolved at compile-check level.
- This is source/API/build validation only. No APK was built; no Sherpa AAR was committed into the app dependencies; no microphone permission, AudioRecord capture, or speech model was added; and no on-device runtime test has been performed.
- Keep the native AAR disabled pending a read-only ABI check on the target TECNO handset and an on-device same-process test with PaddleOCR. Modern Standard Arabic ASR/TTS accuracy remains unmeasured.


## Read-only Android ABI inspector confirmed in source (2026-12-05)

- Inspected the current `main` source rather than assuming the device inspector was missing. The feature is already implemented in `MainActivity.kt` and exposed as the read-only JavaScript interface `GameMindRuntime.getDeviceRuntimeInfo()`, available before a GGUF model is loaded.
- The returned fields are Android release, SDK level, `Build.SUPPORTED_ABIS`, `SUPPORTED_64_BIT_ABIS`, `SUPPORTED_32_BIT_ABIS`, and `Process.is64Bit()`. No device-control method is exposed through this metadata-only interface.
- The settings UI already contains a “فحص معمارية الهاتف” action and renders the ABI lists and app-process bitness. It prefers `GameMindRuntime` and falls back to `GameMindAndroid` after the local model bridge is connected.
- The application asset mapping is intentional: Gradle includes the repository-root `index.html` and `core/**` into the Android assets directory. There is no separate `android/app/src/main/assets/index.html` file to create.
- Source inspection confirms the probe exists and is wired to the UI. It does **not** establish the actual ABI values on the TECNO handset; that still requires opening the app and pressing the inspector button. Until those values are observed, the arm64-only Sherpa AAR remains disabled.
- This check required no code change, no new permission, no APK build, and no device-data upload.


## Voice session CI checkpoint (2026-12-06; commit 8fb4d66cf1f3bb8359f79efe570ee3fadd24d85d)

- Added `tests/voice-session.test.js` to cover the existing JavaScript voice-session contract: push-to-talk gating, transcript confirmation before submission, microphone-permission revocation, stopping capture, and explicit speech playback/stop.
- Node tests workflow run `47567497947`: completed successfully.
- Android Kotlin compile workflow run `47567497904`: completed successfully.
- This commit adds tests only. It does not add Android microphone permission, AudioRecord capture, Sherpa runtime dependency, or speech-model files; no APK was built and no device behavior is claimed.
- The next app-side voice work remains native microphone/ASR/TTS integration. The Sherpa static AAR is compile-tested in CI but is not yet a production app dependency. Its arm64-only packaging remains gated on the target handset's actual ABI and same-process compatibility verification with PaddleOCR; defer those phone-only checks until the APK stage as requested.


## Sherpa v2.0.3 model/API correction (2026-12-06)

- Inspected the pinned v2.0.3 Kotlin API source directly. The selected Arabic Moonshine v2 model is configured under `OfflineRecognizerConfig.modelConfig.moonshine`, not `OnlineRecognizer`. Its official Sherpa preset (model type 60) uses `encoder_model.ort`, `decoder_model_merged.ort`, and `tokens.txt`.
- Therefore the earlier wording describing the selected Moonshine v2 Arabic checkpoint as a streaming recognizer was inaccurate. The correct integration design is push-to-talk audio capture followed by local offline recognition after release; this still preserves the existing explicit confirmation step before text is sent to the local AI.
- The v2.0.3 TTS API exposes `OfflineTtsConfig` with `OfflineTtsKokoroModelConfig` for Kokoro-compatible packages. This matches the selected Sherpa-compatible Nabra package structure at the API/configuration level, but does not yet prove its model files load successfully.
- The native API source was inspected at the pinned upstream tag; no app code, manifest permission, model files, or APK were changed in this checkpoint. Next implementation should use the offline Moonshine configuration and explicit AudioRecord lifecycle rather than assuming a streaming ASR path.


## Static Sherpa AAR repeat-build and app compile checkpoint (2026-12-06; commit d3c55d07)

- Re-ran the pinned Sherpa-ONNX v2.0.3 static arm64-v8a build from the current workflow. GitHub Actions run `47572824817` completed successfully in all three jobs: static AAR build/linkage audit, isolated Sherpa Kotlin API compile, and full app Kotlin compile against the temporary AAR plus the pinned llama.cpp MTMD patch.
- Independently downloaded artifact `15955580769` (`sherpa-onnx-v2.0.3-static-arm64-aar-experiment`) and inspected the archive contents. The ZIP digest is `sha256:3bda930573a81ce78771f7f0940485e4fbd96f692f4f745b6f6e0fe12a54d3e1`; the inner AAR is 9,492,228 bytes with SHA-256 `f561adff53578940b9b2759d5275855fd8b1f0d9b6d7c7c26e7453acc455dd84`.
- The AAR contains `classes.jar` and exactly one native library, `jni/arm64-v8a/libsherpa-onnx-jni.so` (24,743,144 bytes). It does not contain `libonnxruntime.so`.
- Independent ELF inspection confirms the JNI library is AArch64 and its only dynamic dependencies are Android system libraries: `libandroid.so`, `liblog.so`, `libm.so`, `libdl.so`, and `libc.so`. There is no external `libonnxruntime.so` dependency, confirming the static-linkage packaging result and avoiding the duplicate-soname conflict at the ELF dependency level.
- The ordinary Node test workflow run `47572824891` and Android Kotlin compile workflow run `47572824829` also completed successfully on the same commit. The Kotlin workflow's final source-only compile step passed; no APK was built.
- The artifact expires on 2026-12-19. The repeat build confirms reproducibility at the current pinned workflow level, but does not prove runtime model loading, audio capture, ASR/TTS accuracy, thermal behavior, or same-process PaddleOCR + Sherpa execution on the phone.
- No AAR was added to app runtime dependencies, no microphone permission or `AudioRecord` capture was added, and no speech models were downloaded. Keep phone-only runtime checks deferred until the APK stage, as requested.


## Arabic voice model artifact pinning (2026-12-06; source metadata audit)

- Rechecked the actual Hugging Face file records instead of relying on model-card size summaries. The Moonshine Arabic repository is at commit `00c1062f1b70e4da96658486f4fd79552d8bc22b`; its decoder file reports size 109,424,552 bytes and SHA-256 `8f272cb50818e28ad86bbffc21e1450a4d57155e95f099ca6a236f38f4d9eafb`; its encoder reports size 31,326,824 bytes and SHA-256 `68e50ebe0317ce909f098044a5dda2a76e6b86dc882829a317771fbafc5826ae`.
- Moonshine's repository file listing includes `tokens.txt` and a repository-specific LICENSE. Do not infer the token-file digest from the model weights; the exact tokens digest still needs to be recorded before implementing a strict all-files model installer.
- The Nabra Sherpa package identifies Apache-2.0 and contains the required Kokoro files. The INT8 model file reports 83.2 MB and SHA-256 `c7d97415185e473be829a35d8db1c33f5a93a8dca2469c27d1a79afc97379aad`; `voices.bin` reports 522 kB and SHA-256 `129d447a7c9bdce1d5b6cb5ecb789bbfd9f427b7775131a97dfa5638583b3b92`. The `tokens.txt` file is 697 bytes; its digest has not yet been recorded.
- The two model weights alone total approximately 224 MB (Moonshine encoder + decoder + Nabra INT8 model), before tokens, voices, runtime, and temporary download space. Keep downloads optional and user-initiated; never fetch model files silently or send audio off-device.
- These are verified file-level SHA-256 values from the model-hosting file metadata, not a completed download/install test. The installer must still pin immutable repository revisions, verify every file (including tokens and license), use bounded HTTPS downloads and atomic replacement, and retain the original license notices.
- Moonshine's Arabic checkpoint remains under the Moonshine Community License for non-English models; Nabra's Sherpa package states Apache-2.0. Keep their licensing records separate. Nabra is MSA, single voice, 24 kHz; keep evaluation limited to Modern Standard Arabic.
- No model files were downloaded or committed, and no app runtime or permission was changed in this metadata-only checkpoint.


## User voice-language decision (2026-12-06)

- User explicitly selected **Modern Standard Arabic (MSA / الفصحى) only** for both speech recognition and speech synthesis. Dialect support is out of scope; do not research, add, or substitute dialect-specific voice models unless the user changes this decision.
- Keep Nabra-82M MSA as the selected TTS candidate. Its single-voice, 24 kHz output remains subject to model-file pinning, local installation, runtime integration, and later device validation.
- Keep Moonshine Arabic as the ASR candidate; evaluate it for clear MSA speech and document actual supported-language/accuracy evidence without making unverified dialect claims.
- Any Arabic sample phrases, prompts, UI labels, and speech tests for this feature should use Modern Standard Arabic. Preserve local-only audio/model handling and explicit push-to-talk/transcript-confirmation controls.
- This is a scope decision only; it does not mean ASR/TTS runtime integration is complete, and it does not authorize downloading models or building an APK.


## Voice token and license checksums verified by CI (2026-12-06)

- Added workflow `.github/workflows/voice-model-artifact-audit.yml` to retrieve the small token/license metadata files from immutable upstream revisions, calculate SHA-256, and retain a short-lived audit report. It does not download the large speech model weights, install anything on the phone, or upload audio.
- Moonshine Arabic repository revision: `00c1062f1b70e4da96658486f4fd79552d8bc22b`.
  - `tokens.txt`: 549,350 bytes; SHA-256 `2870d843e14c1e187bf1913a521562a63b53933814bd7f2145120468f494a049`.
  - `LICENSE`: 13,344 bytes; SHA-256 `6148d7574a6554b7379b633cfd4c4fe5840c3f548d13bc83e00b52dc6fa00abd`.
- Nabra Sherpa repository revision: `7fe12ea85baeb7a38c58d7c5370c87c95b16adb9`.
  - `tokens.txt`: 697 bytes; SHA-256 `edfe98c9dd03d52ed8bd8d3cd906e32983cccd4e53b3ebc38f0bd4911276549d`.
  - The model card declares Apache-2.0; preserve that notice with the downloaded model package.
- Audit workflow run: `47579151970`; artifact `voice-model-token-audit`, SHA-256 `40bd6d9767600c9cfd82776b6849fe5a751fdf329d7957ef08c33dda5d3b2fb8`.
- These checksums complete the previously missing token-file metadata. They do not establish successful model inference or Android runtime integration. The installer must still verify all files locally after the user explicitly requests model installation.


## Latest CI checkpoint (2026-12-06; commit 964273598c6b52408161970aabe8a1b7efa61c44)

- Voice model metadata audit run `47579206432`: completed successfully against the pinned Moonshine and Nabra revisions.
- Node test workflow run `47579206373`: completed successfully.
- Android Kotlin compile workflow run `47579206401`: completed successfully.
- The combined-status endpoint returned no legacy status entries; the three workflow-run records above are the authoritative checks for this commit.
- This checkpoint adds no runtime voice code and makes no claim of microphone capture, ASR/TTS inference, or on-device accuracy. No speech weights were downloaded, no model was installed, and no APK was built.
- Next source-side voice milestone: locate and reuse the existing native verified downloader, then add a user-initiated model-package installer that verifies every model/token/license file against immutable revisions and pinned SHA-256 values, stages atomically, and never downloads automatically. Native audio capture and Sherpa runtime integration remain separate later steps.


## Verified Arabic voice model installer (2026-12-06; source implementation)

- Added `android/app/src/main/java/ai/gamemind/voice/ArabicVoiceModelInstaller.kt`.
- The installer reuses the existing `VerifiedUpdateDownloader`; it does not create a second downloader. Downloads occur only when the caller explicitly invokes `install(context, selectedPackage)`.
- Moonshine ASR package pins the immutable revision `00c1062f1b70e4da96658486f4fd79552d8bc22b` and verifies the encoder, merged decoder, tokens, and exact Moonshine Community License file by SHA-256.
- Nabra MSA TTS package pins `7fe12ea85baeb7a38c58d7c5370c87c95b16adb9` and verifies the INT8 ONNX model, voice vectors, tokens, model-card README, and Apache-2.0 license text by SHA-256. The README and Apache license checksums were audited in CI artifact `15959821675` from run `47583846850`.
- Each artifact is size-bounded by the reused downloader, downloaded to app-private update-lab storage, copied into a staging directory, re-hashed after copying, and the staged model directory is atomically swapped into place only after every file succeeds. Previous installed files are restored if activation of the staged directory fails. Temporary verified download copies are deleted after staging to avoid retaining a duplicate model set.
- This is a source-level installer only. It is not yet exposed through the UI or connected to Sherpa inference; no model weights were downloaded and no APK was built.
- Remaining TTS asset prerequisite: pin and package the matching `espeak-ng-data` required by the Kokoro/Nabra phonemizer path. Native microphone capture, Sherpa runtime integration, and model-load validation remain separate work.
- Language scope remains Modern Standard Arabic only. Moonshine and Nabra licenses are kept distinct; the Moonshine Arabic model is non-commercial under its Community License.


## Voice model installer UI bridge (2026-12-06; source integration)

- Added `GameMindVoiceModelJsBridge.kt` and registered it in `MainActivity` as `GameMindVoiceModels`.
- The bridge accepts only the two pinned package identifiers (Moonshine Arabic ASR and Nabra MSA TTS), starts the existing installer in an IO coroutine, and returns a structured success/failure callback to the WebView. Requests can be cancelled when the Activity is destroyed; no microphone or recording API is exposed.
- Added two explicit buttons to the Settings page in the repository-root `index.html`. Each button initiates only its selected package install; the UI reports verification and installation status separately for ASR and TTS.
- The UI explains the distinct licenses and explicitly warns that installed model files do not mean ASR/TTS inference is available. No permission prompt, audio capture, autoplay, model inference, or automatic download is introduced.
- Commit: `0a867e82aa2e07db6dcd926543e634396ae92766`. Android Kotlin compile check run `47586512968` was queued/in progress immediately after the UI/bridge change; record its final result separately.
- This is source integration only. The model weights remain undownloaded, Sherpa remains outside app runtime dependencies, `espeak-ng-data` is still a TTS prerequisite, and no APK was built.


## Nabra Arabic phonemizer data pinned (2026-12-06)

- Confirmed the selected Nabra package requires an `espeak-ng-data` directory for Arabic grapheme-to-phoneme conversion; its model card's Kokoro configuration explicitly supplies `data_dir="espeak-ng-data"`.
- Reused the official Sherpa-ONNX release asset `espeak-ng-data.tar.bz2` rather than recreating phoneme data. The immutable release URL is `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/espeak-ng-data.tar.bz2`.
- CI downloaded and audited the archive: 7,252,012 bytes; SHA-256 `4135ccf82e1f40613491c0874d4945ae9e9c7840933d8e25a6f9e003d9ebf533`. The extracted directory measured 17,991,651 bytes and contains both `ar_dict` and `phontab`.
- Added the pinned archive to the Nabra install package. Android now uses Apache Commons Compress to decode BZip2/TAR and extracts only regular files/directories under the expected `espeak-ng-data/` root. It rejects absolute/traversal paths, links, duplicate entries, unexpected entry types, missing Arabic phoneme files, and expansions over 64 MiB. The downloader verifies the compressed archive SHA-256 before extraction.
- This adds data preparation only; it does not yet call Sherpa TTS, generate speech, or request microphone permission. The archive extraction and Android compile must still pass the latest CI run before this is considered validated.


## Voice installer follow-up verification (2026-12-06; commit 6ddffe8)

- The Nabra installer now pins and extracts the required `espeak-ng-data` archive with SHA-256 verification and constrained TAR extraction; this resolves the earlier phonemizer-data prerequisite noted above.
- The UI status count is described as installed items, not files, because the installer result includes both regular files and the extracted `espeak-ng-data` directory.
- On commit `6ddffe8d08a17224d81499688b71c56fa47acf6e`, GitHub Actions Node tests and Android Kotlin source compilation both completed successfully (runs `47591637307` and `47591637256`).
- The update and voice JavaScript interfaces are registered when the WebView is created and remain registered while the local model bridge is connected. Both bridges are closed and removed in `onDestroy()`.
- Remaining: integrate the pinned Sherpa static AAR into a reproducible app build path only after the target ABI is verified; implement offline Moonshine recognition and Nabra TTS; add explicit push-to-talk microphone lifecycle and local playback; test both engines with PaddleOCR in one process. No microphone permission, model weights, or APK have been added/built.


## Arabic Kokoro configuration correction (2026-12-06)

- Review of the Nabra-82M model card and Sherpa-ONNX Arabic TTS issue confirmed the model uses Arabic phonemization (`ar`), not the English `en-us` setting used by the earlier API compile probes.
- Updated both Sherpa Kotlin compile probes in `.github/workflows/sherpa-static-aar.yml` to set `lang = "ar"`. This makes the compile-time configuration match the Arabic model metadata; it does not claim that runtime synthesis has been tested.
- The Sherpa AAR remains an experimental CI artifact and is not yet an app runtime dependency. Before runtime integration, verify the Kotlin API's phoneme/data-directory configuration against the pinned v2.0.3 API and add Arabic sentence smoke tests. Sherpa-ONNX issue #4057 documents an Arabic Nabra tokenization edge case, so input normalization must be covered rather than assuming arbitrary Arabic text is safe.
- No microphone permission, audio recording, playback, APK, or model-weight download was added.


## Arabic phonemizer for Sherpa-ONNX v2.x

The v2.0.3 Kotlin Kokoro config marks `dataDir` deprecated and ignored. Sherpa's v2.x Android path uses the separate Piper phonemizer instead: the upstream Android TTS app initializes it from the Android context, reads the model language, phonemizes text, and passes the returned phoneme codepoints to `GenerationConfig`. The Piper Android AAR embeds its own eSpeak-NG data and supports the Arabic language code `ar`.

Game-Mind-Al now includes the pinned Android artifact `com.github.csukuangfj.piper-phonemize:piper-phonemize:v1.6.1` and a lazy local Arabic phonemizer wrapper. The old separately downloaded eSpeak archive was removed from the Nabra model package because this Android phonemizer supplies its own embedded data. This reduces duplicate storage and avoids passing the deprecated Sherpa `dataDir` field.

Important limits:
- This adds a text-to-phoneme frontend only; it does not yet create audio or activate microphone capture.
- Nabra's model-specific phoneme behavior still needs a runtime smoke test. Sherpa issue #4057 documents token-boundary and internal-dot observations on v1.13.8; those observations are not yet proven fixed or unchanged on v2.0.3.
- The wrapper rejects oversized phoneme sentences before they reach the model, but this preflight is not a substitute for an actual Nabra synthesis test.
- Piper's embedded eSpeak data is used only for phonemization. All voice processing remains local.


## Nabra TTS runtime source integration (2026-12-06)

- Added a Sherpa-only Android source set, enabled with Gradle property `withSherpaRuntime=true`. The regular app source compile remains independent of the experimental arm64-only Sherpa AAR; the Sherpa CI integration job supplies the temporary AAR and enables this source set.
- Added `SherpaArabicNabraEngine`: it loads only the already-installed Nabra package from app-private storage, configures Sherpa-ONNX v2.0.3 Kokoro for Arabic, obtains phoneme codepoints from the local Piper phonemizer, requests speaker 0 at 24 kHz, converts generated float samples to PCM16, and plays them through Android `AudioTrack`.
- Added a WebView bridge with explicit speak/stop methods and a short user-triggered Arabic MSA test phrase in Settings. No microphone permission, audio recording, automatic speech, remote audio service, or automatic model download was introduced.
- The runtime implementation is intentionally in `src/sherpa/java` and is excluded from the normal source set until the Sherpa AAR can be bundled for the target ABI. The current experimental AAR is arm64-v8a only; actual device ABI and same-process ONNX Runtime compatibility with OCR remain unverified.
- CI now compiles the app with `-PwithSherpaRuntime=true` against the temporary static AAR. This is a source/API compile check, not an APK build or proof of successful Nabra model loading/audio output.
- Nabra issue #4057's Arabic tokenization edge case remains an explicit runtime acceptance test. The 480-codepoint preflight limit is conservative, not a verified model maximum. The engine serializes TTS requests, caps text length, supports explicit stop, and avoids freeing the JNI TTS pointer while generation may be active.


## Game-Mind-Al integration verification (2026-12-06)

- The optional Sherpa static arm64 AAR experiment completed successfully: AAR assembly, native-linkage audit, isolated Sherpa Kotlin API compile, and full app Kotlin integration compile against the temporary AAR all passed on commit `0af0c5ea8fdd73f18b9202af0a1ac23b711e9b8f`.
- The normal Android Kotlin compile and Node test workflow also passed on that commit.
- This verifies source/API/build integration only. It does not verify model inference, Arabic pronunciation, audio output, RAM/thermal behavior, or compatibility on the user's phone. No APK was built.
- The TTS JavaScript bridge now serializes request admission and stop handling to prevent concurrent JavaScript calls from racing past the single-active-request check.
- ASR model files may be installed only through the explicit installer control. AudioRecord capture, RECORD_AUDIO permission, and ASR inference remain unimplemented and must be added together behind a visible push-to-talk action and runtime permission request.


## Game-Mind-Al implementation update (2026-12-06)

- Added `SherpaArabicMoonshineEngine.kt` in the optional Sherpa source set. It configures Moonshine v2 with the pinned encoder, merged decoder, and token filenames used by the installer; checks the installed manifest identity/revision and required files; accepts only finite mono Float32 PCM at 16 kHz with a 1–20 second bound; serializes recognition and release; and releases each native stream in a `finally` block.
- The engine does not access the microphone, request permission, persist audio, or use network access. The caller must provide an already-authorized audio buffer and clear it after use.
- On commit `0efcd3d0bb1d5252bb164df354eef3b008073d79`, Node tests passed, the Sherpa static arm64 AAR build passed, Sherpa API isolated check passed, and Android Kotlin integration compile passed.
- This is source/API compile validation only. No microphone capture, runtime permission flow, transcription UI, model inference, Arabic accuracy, or device performance has been validated. Keep `RECORD_AUDIO` absent until the explicit push-to-talk flow is implemented.
- Moonshine's non-English model terms remain applicable; review the pinned model license before any redistribution or public release.



## Voice regression-guard verification (2026-12-06)

- Corrected the test source assertion after a JavaScript regular-expression syntax issue in the guard test itself.
- On commit `0dd3619d146bd92e14f69c141884865d5683d04d`, GitHub Actions Node tests (run `47665800777`) and Android Kotlin source compilation (run `47665800938`) both completed successfully.
- The regression guard confirms the UI does not claim recording is ready, the Moonshine engine remains isolated in the optional Sherpa source set, and `RECORD_AUDIO` remains absent until the complete explicit capture flow is implemented.
- This is not microphone or ASR runtime validation. No APK was built.


## Explicit local push-to-talk integration (2026-12-06)

This section supersedes earlier notes that microphone capture and the permission flow were still pending.

- Added GameMindLocalPcmRecorder in the main Android source set. It captures mono PCM16 at 16 kHz into a bounded in-memory Float32 buffer, caps capture at 20 seconds, requires the caller to have already received RECORD_AUDIO, and clears its internal sample buffer and temporary short buffer on stop/cancel.
- Added the GameMindAsrProvider contract in the main source set and SherpaArabicMoonshineProvider in the optional Sherpa source set. The normal build does not directly reference the optional implementation; MainActivity discovers it reflectively.
- Added a WebView capture bridge. A user click starts the permission flow; only after permission is granted does AudioRecord start. Stop transfers the bounded PCM buffer to the optional local Moonshine recognizer; the sample array is cleared in a finally block. Cancel discards the recording. Leaving the Activity cancels active capture and any in-flight transcription.
- Added a 20-second auto-stop guard, transcript review/edit UI, and a separate explicit confirmation action that calls the already-connected local model provider. No text is submitted to the model before that confirmation action.
- Added RECORD_AUDIO to the manifest as part of the same integrated UI/permission implementation. No background recording, audio file persistence, or remote audio upload was added.
- Added regression tests for the explicit UI, runtime permission request, optional provider boundary, bounded in-memory recorder, and local submission confirmation. Node test run 47674264011 passed after updating the guards.
- Android Kotlin compile and Sherpa static AAR integration checks were started for the integrated source. Their final results must be recorded separately; source integration is not device runtime validation.
- Still unverified: actual microphone behavior on device, Moonshine model inference and Arabic transcription quality, permission denial/revocation behavior on the target Android build, and device memory/thermal performance. No APK was built.


## Final source-build verification for explicit push-to-talk (2026-12-06; commit 317d77375f93608d0de8dd49fda9fd1303209535)

- Node test workflow run `47674579965`: completed successfully.
- Android Kotlin source compile workflow run `47674579878`: completed successfully; the job compiles Kotlin sources only and does not build an APK.
- Sherpa static arm64 AAR workflow run `47674579876`: completed successfully, including static ONNX Runtime build, AAR assembly, native-linkage audit, isolated Sherpa API compile, and full app Kotlin integration compile against the temporary AAR.
- This confirms source/API integration and native packaging checks in CI. It does not prove microphone operation, Moonshine inference, Arabic transcription quality, Nabra playback, or runtime coexistence/performance on the target phone. No model weights were downloaded to the phone and no APK was built.


## Current consolidated status (2026-12-06; commit e138e88881270bc2b69fd051bfee3a3e4ddc8836)

This section supersedes older pending-status notes above where they conflict with the later implementation entries.

- Main-source local push-to-talk capture is implemented with runtime microphone permission, a 20-second bound, in-memory PCM handling, cancellation, lifecycle cleanup, transcript review, and explicit confirmation before local-model submission.
- The optional Sherpa source set contains Moonshine Arabic ASR and Nabra Arabic MSA TTS integrations. Both depend on the optional Sherpa runtime/AAR path; the normal app source set does not directly link those implementations.
- Voice model installation is explicit and uses the app-private model directory. This does not mean model weights are already installed on the user's phone.
- Node test workflow for this commit: run 47693326965, completed successfully.
- Android Kotlin compile workflow for this commit: run 47693327009, completed successfully.
- These checks validate automated tests and source/API compilation. They do not validate real microphone capture, Moonshine inference, Arabic transcription accuracy, Nabra synthesis/playback, same-process OCR/Sherpa runtime compatibility, or device performance.
- No APK was built. Do not claim on-device voice functionality until a later user-approved APK has been installed and tested.
