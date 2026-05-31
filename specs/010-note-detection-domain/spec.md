# Feature Specification: Note Detection Domain

**Feature Branch**: `010-note-detection-domain`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Let's move on to the next domain: note-detection"

## Clarifications

### Session 2026-05-31

- Q: Should the `note-detection` domain be allowed to request opening instrument input, or only attach to an already-open input session? → A: Note detection may request audio-input open only when the same command carries explicit user-action authorization.
- Q: What level of note-judgment detail may exported diagnostics retain? → A: Export only aggregate judgment summaries; live per-note judgments are not retained in diagnostics.
- Q: How should the system decide whether confidence is high enough for a stable calibration recommendation? → A: Provider declares confidence threshold; default stable threshold is 0.70.
- Q: What should happen when the last detection consumer detaches from an active session? → A: Stop detection automatically when the last consumer detaches.
- Q: What diagnostics size budget should the `note-detection` domain use? → A: Note-detection diagnostics contribution must stay under 100 KB uncompressed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Coordinate Note Detection Providers (Priority: P1)

A player or practice feature can rely on a shared note-detection coordination surface to know whether note detection is available, which provider is active, what instrument input it uses, and whether detected note judgments are ready for player-facing feedback.

**Why this priority**: Without a reliable coordination surface, scoring, visual feedback, and practice features must rely on private plugin state and can disagree about whether note detection is active or trustworthy.

**Independent Test**: Register a representative note-detection provider, select it for the current session, start detection from an explicit user action, and confirm consumers can inspect provider availability, current state, supported judgments, and safe status without accessing private detector internals.

**Acceptance Scenarios**:

1. **Given** no note-detection provider is available, **When** a consumer inspects note detection, **Then** the system reports that detection is unavailable with a safe reason and no provider-private data.
2. **Given** one compatible provider is available, **When** the user enables note detection, **Then** that provider becomes the active detector and consumers can see readiness, input binding, and supported judgment types.
3. **Given** multiple compatible providers are available, **When** no provider has been selected, **Then** the system requires provider selection instead of silently choosing a detector.
4. **Given** a provider is active, **When** the provider reports hit, active sustain, miss, confidence, and timing information for chart notes, **Then** consumers receive normalized note judgments tied to safe note references.

---

### User Story 2 - Calibrate And Explain Detection Quality (Priority: P2)

A player can understand and improve note-detection quality using shared calibration status, timing-error summaries, confidence summaries, and safe diagnostics that explain whether misses are likely caused by timing offset, input level, tuning, provider availability, or unsupported chart content.

**Why this priority**: Note detection is only useful when players and maintainers can distinguish real playing mistakes from setup, latency, or provider issues.

**Independent Test**: Run a controlled detection session with representative hits, misses, timing errors, low-confidence frames, and provider failures, then confirm the system reports actionable calibration summaries and safe failure categories without exposing raw audio or private recordings.

**Acceptance Scenarios**:

1. **Given** a detection session with enough matched notes, **When** calibration is inspected, **Then** the system reports timing-error median, spread, sample count, and whether calibration is considered stable.
2. **Given** timing error is consistently early or late, **When** calibration is inspected, **Then** the system recommends the adjustment direction and magnitude range in user-facing terms.
3. **Given** input quality is poor or confidence is low, **When** diagnostics are inspected, **Then** the system identifies the condition using safe categories and does not include raw audio, device identifiers, paths, or recordings.

---

### User Story 3 - Share Detection With Practice And Visualization Consumers (Priority: P3)

Practice tools, renderers, overlays, and scoring views can subscribe to normalized note-detection state without each one opening audio input or running a separate detector.

**Why this priority**: Shared detection prevents duplicate device prompts, duplicated processing, inconsistent hit/miss state, and confusing feedback across visualizations and practice features.

**Independent Test**: Attach multiple consumers to one active detection session, emit note judgments and lifecycle events, then confirm all consumers see consistent state while only the provider owns live detection work.

**Acceptance Scenarios**:

1. **Given** detection is already active for one consumer, **When** a second compatible consumer requests detection state, **Then** it attaches to the existing session without starting a second detector.
2. **Given** consumers request different judgment detail levels, **When** the provider supports only a subset, **Then** the system reports available detail and degraded expectations clearly.
3. **Given** the active provider stops or becomes unavailable, **When** consumers inspect detection, **Then** they see a single unavailable state, safe reason, and terminal event rather than stale hit/miss data.
4. **Given** an active detection session has attached consumers, **When** the last consumer detaches, **Then** the system stops detection automatically and records a stopped terminal outcome.

---

### User Story 4 - Preserve Privacy In Detection Diagnostics (Priority: P4)

Maintainers can troubleshoot detection behavior from bounded diagnostics that include provider, session, calibration, event, and bridge summaries while excluding sensitive audio, device, song, and environment details.

**Why this priority**: Detection often touches sensitive input devices and performance data, so support bundles must be useful without leaking private recordings, hardware identifiers, or local media details.

**Independent Test**: Generate diagnostics from active, failed, calibrated, and compatibility-backed detection sessions containing sensitive-looking inputs, then confirm exported data is bounded, redacted, and sufficient to identify provider/state/failure category.

**Acceptance Scenarios**:

1. **Given** diagnostics contain provider logs, input references, aggregate note-judgment summaries, calibration values, and failure reasons, **When** the snapshot is exported, **Then** it includes only bounded safe summaries and redacted identifiers.
2. **Given** legacy detection surfaces are used during migration, **When** compatibility bridge hits are recorded, **Then** diagnostics attribute the legacy surface and operation without treating it as a separate active detector.
3. **Given** a provider emits excessive events, **When** diagnostics are generated, **Then** active state and recent terminal summaries are preserved while older event history is trimmed so the note-detection diagnostics contribution stays under 100 KB uncompressed.

### Edge Cases

- Provider disappears while detection is active; consumers see unavailable or stopped state with a safe reason and no stale judgments.
- Audio input is unavailable, denied, incompatible, or already owned by another session; detection reports the condition without prompting from read-only inspection.
- A provider emits judgments for notes outside the active chart window, with missing note references, or after detection stopped; those judgments are ignored or marked stale.
- Timing calibration has too few samples; calibration status remains inconclusive instead of recommending a misleading adjustment.
- Multiple providers support the same arrangement or instrument role; the system requires selection or uses the stored user/default selection.
- Provider confidence, timing error, or input quality falls below usable thresholds; consumers receive degraded state instead of normal hit/miss feedback.
- Legacy compatibility surfaces report the same logical detection session as a native provider; user-visible diagnostics avoid duplicate active sessions.
- The last attached consumer detaches while detection is active; detection stops automatically without waiting for a separate user command.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST promote `note-detection` as an active capability domain for coordinating detector providers, consumers, lifecycle state, calibration summaries, note judgments, compatibility bridges, and diagnostics.
- **FR-002**: System MUST allow detector providers to register safe metadata including provider identity, label, supported instruments or arrangements, supported judgment types, availability, calibration support, calibration confidence threshold, input requirements, and safe reason when unavailable.
- **FR-003**: System MUST distinguish provider roles from consumer roles so visualizations, practice tools, and scoring views can read normalized detection state without owning detector internals.
- **FR-004**: System MUST support selecting a detector provider when multiple compatible providers exist and persist only safe provider-selection preferences.
- **FR-005**: System MUST return `provider-selection-required` when multiple compatible providers exist and no selected/default provider applies.
- **FR-006**: System MUST support read-only inspection of provider, session, calibration, and diagnostic state without starting detection, opening input, prompting the user, writing files, or contacting external services.
- **FR-007**: System MUST require explicit user action before starting a fresh live detection session that uses instrument input, and any request to open instrument input through the input domain MUST be part of the same user-authorized command.
- **FR-008**: System MUST allow compatible consumers to attach to an already-active detection session without requiring a second user action or starting duplicate detection work.
- **FR-009**: System MUST coordinate with the active instrument-input state so detection records safe input binding, channel shape, availability, permission, and degradation status; without same-command user-action authorization it may attach only to an already-open compatible input session.
- **FR-010**: System MUST normalize note judgments into safe chart-note references with judgment state, confidence, timing error, optional sustain-active state, and timestamp relative to the chart.
- **FR-011**: System MUST prevent stale judgments after song change, arrangement change, provider stop, provider failure, or session replacement.
- **FR-012**: System MUST expose lifecycle states for unavailable, idle, starting, active, degraded, stopping, stopped, failed, denied, and stale detection sessions.
- **FR-013**: System MUST expose calibration summaries including sample count, timing-error median, timing-error spread, confidence summary, stability status, and recommended adjustment direction when sufficient evidence exists and confidence meets the provider-declared threshold or the default threshold of 0.70.
- **FR-014**: System MUST mark calibration as inconclusive when there are too few matched notes or confidence is below the provider-declared threshold, falling back to 0.70 when the provider does not declare one.
- **FR-015**: System MUST categorize detection failures using safe categories including input-unavailable, permission-denied, unsupported-arrangement, unsupported-provider, low-confidence, calibration-insufficient, provider-unavailable, provider-failure, timeout, stale, and unknown.
- **FR-016**: System MUST support provider stop and consumer detach flows; shared detection remains active while at least one consumer needs it and MUST stop automatically when the last consumer detaches unless the provider has already stopped or failed.
- **FR-017**: System MUST record compatibility bridge hits for legacy detector startup, status, calibration, note-state, and hit/miss event surfaces without allowing bridge hits to start detection by themselves.
- **FR-018**: System MUST suppress duplicate user-visible sessions when a native provider and a compatibility-backed legacy surface represent the same logical detection session.
- **FR-019**: System MUST contribute diagnostics under a versioned note-detection schema with providers, selected provider, current session, consumers, aggregate judgment summaries, calibration summary, recent outcomes, bridge hits, limits, and notes.
- **FR-020**: System MUST redact or omit raw audio, recordings, samples, waveform data, device labels, stable hardware identifiers, local paths, raw song filenames, URLs containing secrets, command lines, environment values, provider-private payloads, and live handles from diagnostics.
- **FR-021**: System MUST bound diagnostics history while preserving current session state, active consumers, current calibration summary, aggregate judgment summaries, and enough recent terminal outcomes to troubleshoot failures; exported diagnostics MUST NOT retain live per-note judgment lists, and the note-detection diagnostics contribution MUST stay under 100 KB uncompressed.
- **FR-022**: System MUST emit lifecycle and judgment events that consumers can use to update user-facing feedback consistently.
- **FR-023**: System MUST surface unavailable, denied, unsupported, degraded, stale, failed, timeout, and handled outcomes distinctly so support tools can explain why note detection did or did not run.
- **FR-024**: System MUST keep detector algorithms, raw audio processing, and provider-specific scoring methods outside this domain unless they are exposed as safe summaries or normalized judgments.

### Key Entities *(include if feature involves data)*

- **Note Detection Provider**: A provider capable of producing note judgments for one or more instrument or arrangement contexts; includes safe identity, supported judgments, availability, calibration support, and input requirements.
- **Detection Consumer**: A visualization, practice tool, scorer, overlay, or support surface that reads normalized detection state or judgments.
- **Detection Session**: The active or recent lifecycle instance that binds a provider, consumers, arrangement context, safe input reference, state, timing, calibration, and outcomes; an active session automatically stops when its last consumer detaches.
- **Input Binding**: A redaction-safe reference to the instrument-input source and channel requirements used by a detection session.
- **Note Judgment**: A normalized live-session statement about a chart note or chord note, including safe note reference, state, confidence, timing error, sustain status, and freshness; exported diagnostics retain only aggregate summaries of judgments.
- **Calibration Summary**: Aggregated quality data that helps users adjust timing and input setup without exposing raw performance data; stable recommendations require enough samples and confidence at or above the provider-declared threshold or the default 0.70 threshold.
- **Detection Diagnostic Entry**: A bounded safe event, outcome, or bridge record used for support and troubleshooting within the note-detection diagnostics contribution's 100 KB uncompressed budget.
- **Compatibility Bridge Hit**: Evidence that a legacy note-detection surface was used during migration, attributed without duplicating active session ownership.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user-approved detection start with one compatible provider reaches active or degraded state within 2 seconds in at least 95% of normal local sessions.
- **SC-002**: Read-only inspection of note-detection state completes without triggering input prompts or provider start work in 100% of validation scenarios.
- **SC-003**: When two or more compatible providers exist, unselected starts return provider-selection-required in 100% of validation scenarios.
- **SC-004**: At least 95% of normalized judgments generated during an active session are delivered to attached consumers within one visual feedback frame or equivalent user-visible update interval.
- **SC-005**: Calibration summaries report stable timing direction only when at least 20 matched-note samples are available and confidence meets the provider-declared threshold or the default 0.70 threshold.
- **SC-006**: Note-detection diagnostics contribution stays under 100 KB uncompressed while retaining current session state, active consumers, calibration summary, aggregate judgment summaries, and at least five recent terminal outcomes.
- **SC-007**: Redaction validation finds zero raw audio buffers, recordings, device labels, stable hardware identifiers, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, or per-note judgment lists in exported diagnostics.
- **SC-008**: Duplicate legacy and native representations of the same logical detection session produce one user-visible active session in 100% of compatibility validation scenarios.
- **SC-009**: Support reviewers can identify provider, session state, calibration status, failure category, and last safe reason from diagnostics for at least 95% of forced failure scenarios.
- **SC-010**: When the last consumer detaches from an active detection session, detection reaches stopped state and emits one stopped terminal outcome in 100% of detach validation scenarios.

## Assumptions

- The feature coordinates note-detection providers and consumers; it does not replace provider-owned detection algorithms or scoring methods.
- Existing instrument-input coordination remains the source of truth for device permission and live input ownership.
- Existing chart/player timing remains the source of truth for note references and chart-relative timestamps.
- A fresh live detection session requires explicit user action because it depends on sensitive instrument input; the note-detection domain may request input opening only inside that same authorized action.
- Browser persistence, when available, is limited to safe provider selection and non-sensitive preferences; live sessions do not resume automatically after reload.
- Legacy note-detection surfaces may continue to exist during migration and should be attributed through compatibility bridge hits.
