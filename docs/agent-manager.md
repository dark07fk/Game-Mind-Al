# Agent manager

The agent manager exposes a per-agent `busy` flag while a command is executing.

## Command lifecycle events

The manager publishes:
- `command-started` immediately after acquiring the per-agent lock.
- The command name (such as `start`, `pause`, `resume`, or `stop`) after successful completion.
- `command-failed` when the command rejects.
- `command-finished` after releasing the lock, whether the command succeeded or failed.

Each event contains an `agent` snapshot with `id`, `name`, `gameId`, current `status`, and `busy`. The final event always reports `busy: false`.

The dashboard uses this state to display when an agent command is still running. A second command for the same agent remains rejected while the lock is held; commands for other agents are independent.

## Safety and scope

- This state is for observability and concurrency control; it does not bypass the existing game-selection, calibration, arming, or Android permission checks.
- Removing an agent remains blocked while a command is running or while the agent is running/paused.
- This does not establish successful runtime behavior on the physical Android device; device validation remains pending.
