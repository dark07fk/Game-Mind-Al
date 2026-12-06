# Game-Mind-Al: Autonomous Gameplay Agent

## Product direction
Game-Mind-Al is intended to play a selected Android game on the user's behalf, not merely recommend moves.

## Current pipeline
1. MediaProjection captures the screen after the Android consent dialog.
2. The latest frame is kept as an in-memory JPEG and passed to the local WebView bridge.
3. Bundled ML Kit Latin OCR extracts text lines and normalized bounding boxes.
4. The local GGUF model receives the recognized text and boxes and returns a structured JSON action.
5. The JavaScript runtime validates the action against the OCR boxes and action limits.
6. A normalized tap is dispatched through the Android bridge to AccessibilityService.
7. AccessibilityService accepts the gesture only while the explicitly selected game package is the active window.

## Implemented components
- Android MediaProjection foreground service with a notification action that stops capture and disarms input.
- Android AccessibilityService with bounded tap and swipe primitives and active-package checking.
- JavaScript agent core with observe/perceive/plan/validate/act, pause, resume, stop, and session action limits.
- Latin OCR bridge returning text, pixel boxes, and normalized boxes.
- Native model provider supporting generation, OCR, and guarded action dispatch.
- Gameplay runtime that currently permits taps only inside OCR-detected text boxes and bounded waits.
- Explicit Android start-agent and stop-agent controls.

## Deliberate limitations
- OCR is Latin-script only. Arabic text, icons, visual effects, and non-text controls are not understood.
- The gameplay runtime does not issue swipes yet. Although the native service exposes a bounded swipe primitive, the planner cannot use it until visual perception is expanded.
- No game-specific adapter or game objective/state model has been implemented.
- The local model's reliability, response time, and memory use have not been measured on the target phone.
- Source code presence is not evidence of successful Android compilation or device-level behavior.

## Verification still required
- Wait for and inspect GitHub Actions Node and Android Kotlin compile results for the latest commits.
- Verify OCR output against an actual game screen on the target Android device.
- Verify capture, game-window gating, notification stop, and Accessibility gestures on device.
- Select one specific game and build its state/action adapter.
- Expand perception to icons and visual elements, then decide whether an Arabic OCR engine is required.
- Only after reliable device tests, prepare a test APK with the user's approval.

## Safety boundaries
- Screen capture requires Android's own user consent.
- Accessibility must be enabled manually by the user.
- Gestures are rejected outside the selected active game.
- The user can stop the agent or disarm input; the capture notification also provides an emergency stop.
- Do not bypass game protections, anti-cheat systems, or Android permissions. Do not operate unrelated apps, purchases, messages, or account settings.

## Build policy
No APK is created until the project is sufficiently complete and the user explicitly approves that step.

## Source status update (2026-12-04)

This section supersedes stale statements above where they conflict with current source:

- The Android bridge and local inference connection now exist: after a GGUF model is loaded, `MainActivity` registers `GameMindJsBridge`; its `generate` method calls llama.cpp `InferenceEngine.sendUserPrompt` and returns the result to the JS provider.
- The JS native provider and AI adapter are connected in source. Model output is parsed as JSON and validated into a proposal; this does not mean the model has been run successfully on the target phone.
- The Android bridge exposes bounded normalized tap and swipe dispatchers, with game-window gating delegated to the Accessibility service. Actual device behavior still needs testing.
- Arabic OCR source has advanced beyond the older Latin-only description: the explicit model installer verifies detector, recognizer and YAML files, probes ONNX tensor compatibility, then registers a separate lazy Paddle Arabic backend. ML Kit Latin remains available. The Paddle backend has not yet completed end-to-end screen inference/device validation, so do not claim Arabic OCR is operational on-device.
- Current CI and source integration are not proof of autonomous gameplay. The target game's full visual state model, icon/non-text perception, robust action selection, and on-device reliability remain open.
- No APK has been built; this remains intentional until project completion and explicit user approval.


## Control-loop hardening update (2026-12-06)

- The agent now re-checks pause/stop state after asynchronous action validation and immediately before dispatch. A validator that finishes late cannot release an action after the user has stopped the agent.
- The pause gate is created at the moment pause is requested, avoiding a resume-before-waiter-registration race.
- Regression coverage includes stop during delayed validation, pause during delayed validation, stale-frame re-observation after each action, and stop during delayed planning.
- The latest Node workflow for commit `be67cddd4183ccffa030a1fab522da0dd0b05d40` passed. Android Kotlin compilation for that commit was still running when this note was recorded; no APK was built.
- These are control-loop unit/CI checks only. They do not establish successful gestures or gameplay on the physical phone.


## OCR + multimodal observation update (2026-12-06)

- The runtime now supports an explicit `useVision: true` mode that enriches OCR perception with a bounded local image description from the existing Android `analyzeLatestFrame` bridge.
- In this mode, the runtime checks the captured frame after OCR and again after image inference. If the frame changes at either stage, it retries the complete observation once; if the screen keeps changing, it refuses to plan from mixed observations.
- Vision output is treated as descriptive context only. The planner remains restricted to a clearly OCR-verified interact choice or a bounded wait; movement, combat, and camera actions remain blocked until game-specific perception and action validation are implemented.
- Vision is opt-in at the runtime boundary and is not silently enabled by the app. A compatible GGUF + mmproj pair must be loaded before native image inference can work. The source bridge is present, but target-device model compatibility, inference performance, and visual accuracy are not yet verified.
- Regression tests cover OCR/vision frame consistency, retry after a frame change during vision, and fail-closed behavior when the vision provider is unavailable.
- CI compilation/test results must be checked for the commits that add this change. No APK was built.


- The Android settings page now exposes an explicit opt-in checkbox for using local multimodal vision inside the gameplay agent. It is off by default and its state is session-only. The runtime receives the live toggle and uses the existing native `analyzeLatestFrame` provider only when enabled.
