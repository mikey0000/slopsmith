# Contract: Note Detection Testing

## Provider Registration

- Registering a valid provider returns `handled` and appears in `list-providers`, `inspect`, capability diagnostics, and the Capability Inspector.
- Re-registering the same `providerId` updates metadata without duplicating the provider.
- Unsafe provider metadata is rejected, redacted, or omitted before diagnostics.
- Incompatible or disabled providers stay visible in diagnostics but cannot start sessions.

## Provider Selection

- With no compatible providers, `start` returns `unavailable` or `no-owner` with a safe reason.
- With one compatible provider, `start` may select it automatically.
- With multiple compatible providers and no explicit/selected/default provider, `start` returns `provider-selection-required`.
- `select-provider` stores only safe preference data and does not start detection or open input.

## Prompt-Free Inspection

- `inspect` and `list-providers` do not call provider `detection.start`, audio-input `source.open`, provider enumeration, file writes, downloads, subprocesses, or external services.
- Read-only inspection works from background requesters and diagnostics surfaces.

## User-Action And Audio Input Boundary

- Fresh live detection without `authorization: "user-action"` returns `user-action-required` before provider start callbacks run.
- A start command with user-action authorization may request audio-input open in the same command.
- A background requester may attach to an already-open compatible input session without a second user action.
- Permission-denied and input-unavailable outcomes are distinct and redaction-safe.

## Consumer Lifecycle

- Multiple consumers attach to one compatible active session without starting duplicate provider work.
- Consumers requesting unsupported detail receive degraded expectations and a safe reason.
- Detaching a non-final consumer keeps the session active.
- Detaching the final consumer stops detection automatically and emits one stopped terminal outcome.
- Provider/user stop notifies all attached consumers and clears live note-state bridges.

## Judgment Normalization

- Provider judgments normalize to safe note references, state, confidence, timing error, sustain state, and chart-relative time.
- Invalid, out-of-window, missing-reference, stopped-session, or stale-session judgments are ignored or recorded as stale outcomes.
- Live consumers receive normalized judgments within one visual feedback frame or equivalent update interval in focused tests.
- Exported diagnostics retain aggregate summaries only, not live per-note lists.

## Calibration

- Calibration remains inconclusive below 20 matched-note samples.
- Calibration remains low-confidence when confidence is below the provider-declared threshold or default `0.70`.
- Stable calibration reports timing direction and safe magnitude range only when sample count and confidence threshold pass.
- Provider thresholds outside `0..1` are rejected or replaced with default `0.70` with a validation outcome.

## State And Staleness

- Song change, arrangement change, provider stop, provider failure, or session replacement marks prior judgments stale and prevents stale note-state feedback.
- Terminal provider updates after stop/failure/stale are ignored or recorded as stale outcomes.
- Lifecycle states distinguish unavailable, idle, starting, active, degraded, stopping, stopped, failed, denied, and stale.

## Diagnostics And Redaction

- Diagnostics schema is `slopsmith.note_detection.diagnostics.v1`.
- The note-detection contribution stays under 100 KB uncompressed.
- Snapshots preserve current session, active consumers, selected provider, calibration summary, aggregate judgment summaries, bridge hits, and at least five recent terminal outcomes.
- Redaction validation finds zero raw audio, recordings, samples, waveforms, device labels, stable hardware identifiers, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, and per-note judgment lists.

## Compatibility Bridges

- Legacy highway note-state provider usage records a `note-detection.legacy-note-state-provider` bridge hit.
- Legacy startup/status/calibration/hit-miss events are attributed when bridged.
- Bridge hits do not start detection or grant audio-input authorization.
- Native and legacy surfaces representing the same logical session produce one user-visible active session and one diagnostics bridge relationship.

## Inspector Rendering

- Capability Inspector groups `note-detection` with player/audio runtime domains.
- It shows provider count, selected provider, active session state, consumer count, calibration status, bridge hits, and recent safe outcomes.
- It does not render raw judgments, audio/source labels, paths, provider-private payloads, or live handles.
