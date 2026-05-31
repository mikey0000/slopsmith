# Data Model: Note Detection Domain

## Note Detection Provider

Represents a participant that can produce normalized note judgments for one or more instrument, arrangement, or chart contexts.

**Fields**:
- `providerId`: stable provider id, unique within `note-detection`.
- `pluginId`: owning plugin id or `core`.
- `label`: redaction-safe display label.
- `supportedInstruments`: optional list such as `guitar`, `bass`, `extended-range`, or provider-defined safe categories.
- `supportedArrangements`: optional safe arrangement roles or compatibility predicates.
- `supportedJudgmentTypes`: subset of `hit`, `active`, `miss`, `timing-error`, `confidence`, `sustain-active`, and `pitch-summary`.
- `inputRequirements`: safe channel shape, source kind, sample-rate preference, or `already-open-compatible-session` requirement.
- `calibrationSupport`: support state for timing summaries and recommendations.
- `calibrationConfidenceThreshold`: provider-declared stable confidence threshold; defaults to `0.70` when absent.
- `availability`: `available`, `unavailable`, `degraded`, `disabled`, or `incompatible`.
- `safeReason`: bounded redaction-safe reason for unavailable, degraded, denied, or incompatible state.
- `sourceMode`: `native` or `compatibility`.
- `lastSeenAt`: timestamp of latest registration/update.

**Validation rules**:
- `providerId` must be stable and unique.
- Re-registering the same provider updates safe metadata instead of creating duplicates.
- Provider metadata must not include raw audio, device labels, stable hardware ids, local paths, command lines, URLs containing secrets, live handles, or provider-private payloads.
- `calibrationConfidenceThreshold`, when present, must be numeric in `0..1`; otherwise the domain uses `0.70`.
- Unavailable, disabled, or incompatible providers remain visible in diagnostics but cannot start new detection sessions.

## Detection Consumer

Represents a visualization, practice tool, scorer, overlay, or support surface attached to normalized note-detection state.

**Fields**:
- `consumerId`: stable consumer id.
- `pluginId`: owning plugin id, `core`, or `user`.
- `kind`: `renderer`, `overlay`, `practice`, `scorer`, `diagnostic`, or `compatibility`.
- `detailLevel`: requested detail such as `state-only`, `timing`, `confidence`, or `calibration`.
- `requiredJudgmentTypes`: judgment types the consumer can use.
- `sessionId`: active session attachment when attached.
- `attachedAt`: timestamp.
- `safeReason`: bounded degraded/unavailable reason when expectations cannot be met.

**Validation rules**:
- A consumer can attach to one compatible active session at a time.
- Consumers requesting unsupported detail receive degraded expectations rather than provider-private data.
- Detaching the last consumer from an active session automatically stops detection.

## Detection Session

Represents one active or recent lifecycle instance that binds a provider, consumers, arrangement context, safe input binding, normalized judgments, calibration, and outcomes.

**Fields**:
- `sessionId`: stable runtime id for this detection session.
- `providerId`: active provider.
- `state`: `unavailable`, `idle`, `starting`, `active`, `degraded`, `stopping`, `stopped`, `failed`, `denied`, or `stale`.
- `arrangementRef`: safe chart/arrangement identity, not a raw filename/path.
- `inputBinding`: redaction-safe `Input Binding` summary when live input is used.
- `consumers`: attached consumer summaries.
- `judgmentSummary`: aggregate live-session counters and distributions.
- `calibrationSummary`: current aggregate calibration state.
- `startedAt`, `updatedAt`, `terminalAt`: timestamps.
- `terminalOutcome`: stopped/failed/denied/stale outcome when terminal.
- `safeReason`: bounded reason for current or terminal state.
- `sourceMode`: `native` or `compatibility`.

**Validation rules**:
- Fresh live starts require `authorization: "user-action"` and any input-open request must be part of the same command.
- Without same-command user-action authorization, the session may only attach to an already-open compatible input session.
- Session state becomes `stale` after song change, arrangement change, provider stop/failure, or session replacement.
- Provider updates after terminal state are ignored or recorded as stale outcomes.
- Active sessions stop automatically when the final consumer detaches.

## Input Binding

Represents redaction-safe information about the instrument input used by a detection session.

**Fields**:
- `bindingId`: per-runtime or per-snapshot pseudonymous id.
- `sourceRef`: safe audio-input source/session reference such as logical source key or open session id.
- `channelShape`: `mono`, `stereo`, `left`, `right`, `multi`, or provider-specific safe summary.
- `permissionState`: `granted`, `denied`, `unavailable`, `unknown`, or `not-requested`.
- `availability`: `available`, `degraded`, `unavailable`, or `incompatible`.
- `safeReason`: bounded reason.

**Validation rules**:
- Must not include raw device labels, browser/native device ids, stable hardware ids, `MediaStream`, `AudioNode`, buffers, samples, waveforms, or live handles.
- Pseudonyms used in exported diagnostics are per-bundle only and must not be persisted for cross-bundle tracking.

## Note Judgment

Represents a normalized live-session statement about one chart note or chord note.

**Fields**:
- `noteRef`: safe chart-note reference derived from chart time, string, fret, chord membership, or domain-assigned id.
- `chartTime`: chart-relative time for the note or chord.
- `state`: `hit`, `active`, `miss`, or `stale`.
- `confidence`: normalized value in `0..1` when known.
- `timingErrorMs`: signed timing error when known.
- `sustainActive`: boolean when provider can report held sustain state.
- `freshness`: `fresh`, `fading`, or `stale`.
- `observedAt`: timestamp or chart-relative observation time.

**Validation rules**:
- Live judgments can be delivered to attached consumers but exported diagnostics retain only aggregate summaries.
- Judgments for notes outside the active chart window, missing note references, or stopped/stale sessions are ignored or recorded as stale outcomes.
- Confidence values outside `0..1` are clamped or rejected as validation failures.

## Calibration Summary

Represents aggregate quality data used to explain timing and confidence without exposing raw performance traces.

**Fields**:
- `sampleCount`: number of matched-note samples.
- `confidenceMedian`: aggregate confidence value.
- `confidenceThreshold`: provider-declared threshold or default `0.70`.
- `timingErrorMedianMs`: median timing error for qualifying matched notes.
- `timingErrorSpreadMs`: spread summary such as interquartile range.
- `stable`: boolean.
- `status`: `stable`, `inconclusive`, `low-confidence`, `insufficient-samples`, or `unavailable`.
- `recommendedAdjustment`: safe direction and magnitude range when stable.
- `updatedAt`: timestamp.

**Validation rules**:
- Stable recommendations require at least 20 matched-note samples and confidence at or above the threshold.
- Inconclusive summaries must not recommend timing changes.
- Aggregates must not include raw per-note lists in exported diagnostics.

## Detection Diagnostic Entry

Represents a bounded safe event, recent outcome, warning, or bridge record for support.

**Fields**:
- `entryId`: local sequence id.
- `kind`: `event`, `outcome`, `warning`, `failure`, or `bridge-hit`.
- `operation`: command, provider operation, or legacy surface operation.
- `outcome`: normalized outcome.
- `providerId`: provider id when safe and known.
- `sessionId`: session id when safe and known.
- `consumerId`: consumer id when safe and known.
- `category`: safe failure category.
- `safeReason`: bounded reason.
- `timestamp`: timestamp.

**Validation rules**:
- Export trimming preserves current state, active consumers, calibration summary, aggregate judgment summaries, and at least five recent terminal outcomes while staying under 100 KB uncompressed.
- Entries must be redacted before export and must not contain raw audio, recordings, device labels, stable hardware ids, paths, raw song filenames, secrets, provider-private payloads, or live handles.

## Compatibility Bridge Hit

Represents legacy note-detection behavior observed during migration.

**Fields**:
- `bridgeId`: stable bridge id, such as `note-detection.legacy-note-state-provider`.
- `legacySurface`: `highway.setNoteStateProvider`, legacy detector startup, legacy status, legacy calibration, legacy hit/miss event, or plugin diagnostic export.
- `operation`: observed operation.
- `providerId`: associated native or compatibility provider when known.
- `sessionId`: associated logical session when known.
- `supersededBy`: native provider/session id when duplicate legacy visibility is suppressed.
- `hitCount`: bounded count.
- `lastHitAt`: timestamp.
- `safeReason`: bounded reason.

**Validation rules**:
- Bridge hits are diagnostics-only and must not start detection by themselves.
- Native and compatibility-backed surfaces representing the same logical session produce one user-visible active session.

## State Transitions

```text
idle -> starting
idle -> active        # attach to already-active compatible provider/session
starting -> active
starting -> degraded
starting -> denied
starting -> failed
starting -> unavailable
active -> degraded
active -> stopping
active -> stale
active -> failed
active -> unavailable
degraded -> active
degraded -> stopping
degraded -> stale
degraded -> failed
stopping -> stopped
stopping -> failed
failed -> idle        # after explicit new start or provider reset
stopped -> idle       # after cleanup
stale -> stopped
```

Terminal states are `stopped`, `failed`, `denied`, `stale`, and `unavailable` when no compatible provider/session can continue.
