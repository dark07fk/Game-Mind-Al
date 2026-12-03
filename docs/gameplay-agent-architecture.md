# Game-Mind-Al: Autonomous Gameplay Agent

## Product direction

Game-Mind-Al is an Android gameplay agent. Its primary job is to play a selected game on the user's behalf, not to learn the user's play style or merely recommend moves.

The core loop is:

1. Observe the selected game's screen.
2. Interpret the current game state and objective.
3. Choose a bounded action or short action sequence.
4. Execute it through Android's user-approved input mechanism.
5. Observe the result and repeat.

## Android capabilities and consent

- Screen observation: use Android MediaProjection with the system consent flow and a foreground service. Capture only while the user has started an automation session.
- Touch and button input: use a dedicated AccessibilityService enabled by the user in Android Settings. Do not silently enable it.
- Keep automation scoped to the game session explicitly selected by the user. Do not inspect or operate unrelated apps, messages, credentials, payment screens, or system settings.
- Provide persistent session status and obvious Pause / Stop controls. Stop immediately when the user requests it, the app loses its authorized session, or a safety boundary is reached.
- Never attempt to bypass Android permission prompts, game protections, anti-cheat systems, or access controls. Respect each game's rules and online-service terms.

## Agent architecture

### 1. Observation
Create a screen-observation provider that receives frames from MediaProjection, applies configurable downscaling/cropping, and exposes timestamps and capture status. Avoid retaining screenshots by default.

### 2. Game understanding
Create a game adapter per supported game. It should describe:
- screen regions and UI elements relevant to play;
- current objective and known state;
- available actions and their safe bounds;
- completion, failure, pause, and loading indicators.

Use on-device vision/OCR where practical. A language model alone should not be expected to interpret every frame reliably.

### 3. Planning
A planner converts observations into a small structured action plan. Plans must be validated against the selected game's adapter and action limits before execution. Prefer short action horizons followed by a fresh observation rather than long blind sequences.

### 4. Input execution
Create an input provider backed by the user-enabled AccessibilityService. Initially support only basic taps, bounded holds, and swipes inside the game display. Add gamepad/key input only when there is a verified Android implementation. Every action must be cancellable.

### 5. Control and safety
- Explicit Start, Pause, Resume, and Stop state machine.
- Hard limits on action duration, action count, and retry loops.
- Stop on uncertain screen state, unexpected dialogs, permission prompts, purchases, account/login flows, or navigation outside the selected game.
- No unattended purchases, chat/messages, account changes, or interaction with other users.
- Keep a human override available at all times.

## Reuse from the existing repository

Potentially reusable:
- Android app shell and WebView UI;
- llama.cpp / GGUF model loading and local inference integration;
- JavaScript-to-native bridge patterns, after review;
- model management and existing test infrastructure.

Not the product's core:
- player-session analytics and recommendations. Keep only as optional diagnostics; do not make them the main agent loop.

## Implementation sequence

1. Add explicit product state machine and agent interfaces (observation, perception, planner, input, game adapter).
2. Implement permission-gated MediaProjection capture and lifecycle handling.
3. Implement user-enabled AccessibilityService input with cancellation and strict scope.
4. Build a deterministic mock-game test harness to validate observe-plan-act-observe behavior.
5. Add one supported game adapter and test it with recorded, non-sensitive sample screens.
6. Connect local inference to structured planner output; validate outputs before any input.
7. Test on the user's Android device after confirming Android version, device ABI, and required permissions.
8. Only after the above works reliably, prepare a test APK with the user's approval.

## Current implementation status

This document records the corrected product direction. It does not claim that screen capture, accessibility input, autonomous planning, or gameplay automation has been implemented. Those capabilities must be added and tested separately. Existing GGUF/Kotlin work is infrastructure that may be reused, not proof of a functioning gameplay agent.
