# Game-Mind-Al — Local Experience Memory

## What it does

The game profile engine can persist structured experience records in the Android WebView's local storage. Each game keeps its own sessions, numeric performance metrics, notes, and improvement proposals. Metrics can be evaluated across recorded sessions to report the latest value, average, and simple trend.

## Persistence behavior

- Uses the existing `game-mind-ai-v1` local-storage key; no account or network service is involved.
- New saves use a versioned envelope (`version: 1`) so future migrations can be explicit.
- Existing installations that stored a raw array of game profiles are migrated in place on first load; their session records and proposals are retained.
- Writes are synchronous and local. If a write fails, the in-memory mutation is rolled back and the UI receives an error rather than silently claiming it was saved.
- A corrupt or unsupported save is reported as a load error; it is not automatically overwritten.
- The engine exposes persistence status so the interface can distinguish memory-only, loaded, migrated, saved, and failed states.

## What it does not do

This is experience logging and trend analysis, not model training. It does not update GGUF weights, learn new skills autonomously, or execute an improvement proposal. Proposals remain pending until the user explicitly approves or rejects them. The app does not store screen images, microphone recordings, or raw audio in this experience store.

## Verification

Node tests cover local save/restore, write failure rollback, corrupt-save handling, malformed record rejection, and migration from the previous raw-array format. Android device persistence still needs confirmation after an APK is eventually approved and built. No APK is built as part of this change.
