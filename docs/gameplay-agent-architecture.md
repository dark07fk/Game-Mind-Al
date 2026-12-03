# Game-Mind-Al: Autonomous Gameplay Agent

## Product direction

Game-Mind-Al is an Android gameplay agent. Its primary job is to play a selected game on the user's behalf, not to learn the user's play style or merely recommend moves.

The core loop is:

1. Observe the selected game's screen.
2. Interpret the current game state and objective.
3. Choose a bounded action or short action sequence.
4. Validate the action against the game adapter and safety limits.
5. Execute it through Android's user-approved input mechanism.
6. Observe the result and repeat.

## Android capabilities and consent

- Screen observation uses Android MediaProjection after the system consent dialog and runs in a foreground service.
- Touch input uses an AccessibilityService that the user must enable manually in Android Settings.
- The Android shell offers an initial picker for launchable apps. The selected package is armed for input, and gestures are accepted only while that package is the active accessibility window.
- The user can open Accessibility Settings and disarm input from the app.
- Keep automation scoped to the game session explicitly selected by the user. Do not inspect or operate unrelated apps, messages, credentials, payment screens, or system settings.
- Provide persistent session status and obvious Pause / Stop controls. Stop immediately when the user requests it, the app loses its authorized session, or a safety boundary is reached.
- Never attempt to bypass Android permission prompts, game protections, anti-cheat systems, or access controls. Respect each game's rules and online-service terms.

## Agent architecture

### 1. Observation
The Android capture service creates a virtual display after user consent, converts the newest frame to an in-memory JPEG, and exposes the newest frame through its local binder. The trusted WebView bridge exposes it as Base64, and the JavaScript provider can return a JPEG Data URL. Frames are not written to disk. A vision/perception layer has not yet been connected.

### 2. Game understanding
Create a game adapter per supported game. It should describe:
- screen regions and UI elements relevant to play;
- current objective and known state;
- available actions and their safe bounds;
- completion, failure, pause, and loading indicators.

Use on-device vision/OCR where practical. A language model alone should not be expected to interpret every frame reliably.

### 3. Planning
`core/game-agent-core.js` now provides a platform-independent small-horizon loop: observe → perceive → plan → validate → act. It supports pause, resume, stop, a per-session action limit, normalized coordinates, and bounded swipe/wait durations. Platform-specific observation, perception, planning, and execution functions must be injected; the module does not itself control Android.

### 4. Input execution
The Android AccessibilityService contains bounded tap and swipe primitives. It checks that the selected game package is the active accessibility window and rejects coordinates outside the display. The app includes initial controls to choose a launchable app, open Android Accessibility Settings, and disarm input. The AccessibilityService must still be enabled manually by the user. The agent loop is not yet connected to these gestures.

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

1. Implement a vision/perception layer for captured frames (OCR plus game-specific visual state).
2. Connect perception and a structured planner to `core/game-agent-core.js`.
3. Connect validated normalized actions to the Android AccessibilityService.
4. Add a deterministic mock-game harness and game-specific adapter tests.
5. Select one supported game and implement its objectives, states, and action map.
6. Verify native compilation, permissions, frame capture, and gestures on the user's Android device.
7. Connect local inference to structured planner output only where it improves decisions; validate every output before input.
8. Only after the above works reliably, prepare a test APK with the user's approval.

## Current implementation status

- Implemented in source: MediaProjection foreground service, system consent launch button, newest-frame in-memory JPEG, WebView Base64/Data URL bridge, launchable-app picker, Accessibility Settings shortcut, disarm control, and bounded tap/swipe primitives gated by the active selected package.
- Implemented in source: generic observe-perceive-plan-validate-act loop with pause/resume/stop and action limits; Node tests were added.
- Not yet wired: captured image into vision/OCR, perception into planner, planner into native input, and a game-specific adapter.
- Not yet verified: compilation of the latest Android changes, NDK/C++ build, actual screen capture on the user's phone, and gesture execution on a selected game.
- Existing GGUF/Kotlin work is infrastructure that may be reused, not proof of a functioning gameplay agent.

Do not mark these capabilities complete until CI compilation and device-level tests succeed.
