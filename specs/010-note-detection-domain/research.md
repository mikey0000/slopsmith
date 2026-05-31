# Research: Note Detection Domain

## Decision: Implement `note-detection` as a sensitive provider-coordinator capability domain

**Rationale**: Note detection is a shared player/runtime concern that may be provided by plugins while consumed by renderers, overlays, practice tools, and scoring views. A provider-coordinator mirrors the established `audio-input`, `audio-monitoring`, `library`, and `jobs` domain pattern: core owns provider registration, public commands, lifecycle state, consumer attachment, normalized judgments, calibration summaries, diagnostics, and compatibility accounting, while detector providers keep algorithms, raw audio processing, and provider-private scoring state.

**Alternatives considered**:
- Exclusive core-owned detector implementation: rejected because detector algorithms and scoring internals are plugin-owned and should not move into core.
- Continue direct `highway.setNoteStateProvider` use only: rejected because consumers and support tooling cannot inspect availability, lifecycle, input binding, calibration, or failure categories consistently.
- Backend-only provider registry: rejected because the current note-state and renderer feedback path is browser-side and needs immediate runtime events and diagnostics.

## Decision: Treat `audio-input` as the permission and live-source boundary

**Rationale**: The clarified spec requires fresh live detection to be started from an explicit user action and requires any request to open instrument input to occur in that same authorized command. The existing audio-session design already owns redaction-safe source identity, open-session sharing, permission-denied handling, and channel-shape compatibility. `note-detection` should request or attach to audio-input sessions through that domain and should store only safe input binding summaries.

**Alternatives considered**:
- Let note-detection providers call browser/device APIs independently: rejected because it duplicates prompts, bypasses shared input diagnostics, and risks exposing device identifiers.
- Require note-detection to open input for every consumer: rejected because multiple practice/rendering consumers should share one active detection session.
- Block detection until every audio-input implementation detail is complete: rejected for planning; the note-detection contract can depend on the existing audio-input command boundary and define safe fallback outcomes when no compatible input session exists.

## Decision: Keep read-only inspection prompt-free and side-effect-free

**Rationale**: Consumers, the Capability Inspector, diagnostics, and support tools need to inspect provider availability, selected provider, current session, consumers, calibration state, recent outcomes, and bridge hits without starting detection, opening input, prompting the user, writing files, or contacting external services. This follows the safety rule used by other sensitive domains.

**Alternatives considered**:
- Auto-enumerate or auto-open input during inspection: rejected because inspection must be safe in diagnostics and background plugin contexts.
- Hide unavailable providers until a start attempt: rejected because provider-selection and failure explanation need prompt-free metadata.

## Decision: Normalize live note judgments separately from exported diagnostics

**Rationale**: Renderers and practice tools need low-latency per-note state during an active session, but exported diagnostics must retain only aggregate judgment summaries. The domain should normalize live judgments to safe chart-note references, state, confidence, timing error, sustain activity, freshness, and chart-relative timestamps, then summarize them for diagnostics using counts and aggregate distributions.

**Alternatives considered**:
- Export recent per-note judgment lists: rejected by clarification because performance traces and chart-note histories can leak user play details.
- Store only aggregate summaries in runtime: rejected because renderers and scorers need per-note live state to light gems and update feedback.

## Decision: Use provider-declared calibration confidence threshold with default 0.70

**Rationale**: Detector confidence scales can vary by provider. A provider-declared threshold lets specialized detectors choose appropriate stability semantics, while the 0.70 default gives a concrete and testable fallback. Stable timing recommendations also require at least 20 matched-note samples.

**Alternatives considered**:
- One fixed 0.80 threshold for all providers: rejected as too strict for detectors whose confidence scales are conservative.
- Provider-only calibration decisions with no default: rejected because tests and fallback behavior would become under-specified.
- Reuse existing note_detect tuning thresholds without domain metadata: rejected because future providers need a safe declaration surface.

## Decision: Stop detection automatically when the last consumer detaches

**Rationale**: Live detection touches sensitive input and consumes local resources. The domain should keep one shared session alive while at least one compatible consumer needs it, then stop provider work and release input when the last consumer detaches. This matches the privacy-first lifecycle clarified in the spec.

**Alternatives considered**:
- Keep detection running until explicit user stop: rejected because it can leave input active after all user-facing consumers are gone.
- Grace-period stop: rejected for v1 because it complicates lifecycle tests and privacy expectations.

## Decision: Bridge existing highway note-state provider behavior during migration

**Rationale**: `highway.setNoteStateProvider` is the established renderer data plane and must continue to work while providers migrate. The note-detection domain should own native provider/consumer state and expose a compatibility bridge for legacy startup, status, calibration, note-state, and hit/miss event surfaces. Native and compatibility-backed surfaces that represent the same logical session must not create duplicate user-visible sessions.

**Alternatives considered**:
- Remove direct highway provider support immediately: rejected because external plugins and current renderer contracts depend on it.
- Treat legacy note-state providers as fully native providers automatically: rejected because legacy callbacks may not supply safe metadata, input binding, or calibration summaries.

## Decision: Bound diagnostics to `slopsmith.note_detection.diagnostics.v1` under 100 KB

**Rationale**: Diagnostics should identify provider, selected provider, current session, consumers, calibration status, aggregate judgment summaries, recent terminal outcomes, bridge hits, limits, and safe notes without retaining raw audio, device identifiers, paths, filenames, provider-private payloads, live handles, or per-note judgment lists. The 100 KB uncompressed domain budget aligns with plugin diagnostics guidance and is enough for aggregate summaries.

**Alternatives considered**:
- Use only the global capability diagnostics snapshot: rejected because note-detection needs domain-specific calibration and aggregate judgment details.
- Allow larger event-history payloads: rejected because tuning logs can grow quickly and support bundles should stay small.

## Decision: Validate through focused Node tests plus existing diagnostics and browser smoke checks

**Rationale**: The feature is primarily a browser capability runtime/domain host. Focused `node --test` coverage can exercise provider registration, provider selection, consumer attach/detach, auto-stop, judgment normalization, calibration thresholds, diagnostics redaction/size limits, and compatibility bridge accounting without requiring real audio input. Existing pytest and Playwright checks remain focused on diagnostics bundle integration and UI smoke when touched.

**Alternatives considered**:
- Manual-only audio validation: rejected because permission and hardware differences make it unreliable as the main regression signal.
- Full browser audio E2E for all scenarios: rejected as too brittle for CI; reserve it for smoke coverage and manual quickstart validation.
