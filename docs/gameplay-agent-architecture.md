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