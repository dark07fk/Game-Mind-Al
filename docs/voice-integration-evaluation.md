# Offline voice stack evaluation

Status: selected upstream candidates; Android integration and device validation are still pending.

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
- Test Iraqi-accent speech separately; the model is labelled Arabic, but this does not establish Iraqi-dialect accuracy.

## Arabic text-to-speech candidate

**Nabra-82M Arabic (MSA), int8, packaged for sherpa-onnx**:
- Sherpa-ONNX model page: https://huggingface.co/csukuangfj/nabra-82m-arabic-int8
- Model card describes an 82M Arabic Modern Standard Arabic model using the Kokoro runtime input signature and provides `model.int4.onnx`, `tokens.txt`, and `voices.bin` in its conversion instructions.
- Sherpa-ONNX's Android TTS APK listing includes an arm64-v8a Arabic Nabra int8 build.
- Upstream Arabic Nabra model card: https://huggingface.co/oddadmix/Nabra-82M-v0.1
- The upstream Nabra card identifies Apache-2.0, MSA-only output, and a single voice; it also warns that pronunciation quality depends on appropriate Arabic diacritics. Verify the exact license and files for the packaged ONNX artifact before bundling it.
- Do not assume it speaks Iraqi dialect naturally; evaluate it with sample phrases before selecting it as the default voice.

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

- ASR candidate: Moonshine v2 base Arabic quantized via sherpa-onnx.
- TTS candidate: Nabra-82M Arabic MSA int8 via sherpa-onnx.
- Engine candidate: official sherpa-onnx Android Java/Kotlin API.
- Not yet integrated, downloaded, or tested in Game-Mind-Al. No APK has been built.
