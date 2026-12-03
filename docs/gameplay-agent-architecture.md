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

- Screen observation uses Android MediaProjection after the system consent dialog and runs in a foreground service.
- Touch input uses an AccessibilityService that the user must enable manually in Android Settings.
- Input must be armed for one explicitly selected game package and is accepted only while that package is the active accessibility window.
- Keep automation scoped to the game session explicitly selected by the user. Do not inspect or operate unrelated apps, messages, credentials, payment screens, or system settings.
- Provide persistent session status and obvious Pause / Stop controls. Stop immediately when the user requests it, the app loses its authorized session, or a safety boundary is reached.
- Never attempt to bypass Android permission prompts, game protections, anti-cheat systems, or access controls. Respect each game's rules and online-service terms.

## Agent architecture

### 1. Observation
The Android capture service creates a virtual display after user consent, converts the newest frame to an in-memory JPEG, and exposes the newest frame through its local binder. It does not write screenshots to disk. The frame has not yet been connected to the JavaScript agent or a vision model.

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
The Android AccessibilityService currently contains bounded tap and swipe primitives. It checks that the selected game package is the active accessibility window and rejects coordinates outside the display. The user must enable the service manually. The package-selection UI and connection to the agent planner are not implemented yet.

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
4. Connect latest screen frames to an on-device perception layer.
5. Build a deterministic mock-game test harness to validate observe-plan-act-observe behavior.
6. Add one supported game adapter and test it with recorded, non-sensitive sample screens.
7. Connect local inference to structured planner output; validate outputs before any input.
8. Test on the user's Android device after confirming Android version, device ABI, and required permissions.
9. Only after the above works reliably, prepare a test APK with the user's approval.

## Current implementation status

- Implemented in source: MediaProjection foreground service, user consent launch button, latest-frame in-memory JPEG buffer, and basic AccessibilityService tap/swipe primitives gated by the active selected package.
- Not yet wired: frame delivery into the agent/vision pipeline, package-selection and Accessibility Settings UI, planner, game adapters, and the observe-plan-act loop.
- Not yet verified: compilation of the new Android capture/input code, NDK/C++ build, actual screen capture on the user's phone, and gesture execution on a selected game.
- Existing GGUF/Kotlin work is infrastructure that may be reused, not proof of a functioning gameplay agent.

Do not mark these capabilities complete until CI compilation and device-level tests succeed.
