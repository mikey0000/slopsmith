# Feature Specification: Promote Candidate Domains

**Feature Branch**: `015-promote-candidate-domains`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Continue with the next slice: Promote remaining candidate domains that proved distinct during specialized UI work, especially `practice-session`, `audio-effects`, `recording`, and `collaboration`"

## Clarifications

### Session 2026-05-31

- Q: Which candidate domains should this specification promote? → A: Promote all four domains: `practice-session`, `audio-effects`, `recording`, and `collaboration`.
- Q: Who owns recording media and saved-take references? → A: Recording providers own all media; the domain stores no persistent recording references.
- Q: How many active practice sessions may run at once? → A: One active practice session per playback session.
- Q: How many audio-effects chains may be active at once? → A: One active effects chain per live audio route.
- Q: How should collaboration permissions persist? → A: Session-scoped permissions only; no persistent remote trust.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Coordinate Practice Sessions (Priority: P1)

Players can start, inspect, update, pause, resume, and end one structured practice session per playback session that combines loops, goals, scoring signals, exercises, and progress summaries without each plugin owning a private, conflicting practice state. Plugin authors can participate in practice workflows as providers, requesters, or observers while the app presents one safe session status and support snapshot.

**Why this priority**: Practice workflows are the strongest follow-on from specialized UI work because they combine player UI, playback, note detection, commands, library actions, and progress surfaces. Without a shared session domain, plugins can duplicate loops, compete for controls, or leave stale practice state.

**Independent Test**: Register representative practice participants, start a user-approved practice session, attach observers, update goals and progress, pause/resume/end the session, and inspect diagnostics to verify one active session, safe outcomes, no duplicate state, and no private payload exposure.

**Acceptance Scenarios**:

1. **Given** a user chooses a practice workflow from a visible practice control, **When** the session starts, **Then** the system records the active practice target, mode, goals, requester, lifecycle state, and safe progress summary.
2. **Given** multiple plugins request practice participation for the same song section or exercise, **When** the session is inspected, **Then** the system shows one coordinated session with participant roles and deterministic conflict or sharing decisions.
3. **Given** playback, note detection, or a required practice participant becomes unavailable, **When** the session continues or ends, **Then** the system degrades or stops the session with a safe reason and clears stale practice state.
4. **Given** a legacy practice plugin still uses private player or UI hooks, **When** its behavior is exercised, **Then** the system records compatibility bridge use without granting hidden authority to mutate shared practice state.

---

### User Story 2 - Manage Audio Effects Safely (Priority: P2)

Players can discover, select, bypass, inspect, and coordinate one active audio-effects chain per live audio route, including tone processors, amp simulations, pedal chains, and analysis-driven effect changes through a shared audio-effects control plane. Providers keep their signal processing private, while users and maintainers see safe routing, ownership, availability, conflict, and fallback state.

**Why this priority**: Audio effects proved distinct from generic audio mixing and monitoring because they can change instrument sound, require low-latency ownership decisions, and may depend on privileged or external resources.

**Independent Test**: Register multiple effect providers and effect chain participants, select or bypass an effect path from user action, simulate unavailable/degraded providers, and inspect safe diagnostics that show route summaries and outcomes without exposing audio buffers, model files, local paths, or provider internals.

**Acceptance Scenarios**:

1. **Given** one or more audio effect providers are available, **When** the user opens effect controls, **Then** the system lists safe provider labels, effect categories, availability, bypass state, and selected/default ownership.
2. **Given** two participants want the same exclusive effect slot or route role, **When** the active effect chain is resolved, **Then** the system chooses a deterministic active owner and marks superseded or conflicting participants with safe reasons.
3. **Given** an active effect provider fails, disappears, or becomes incompatible with the current audio route, **When** the failure is detected, **Then** the system falls back to bypass or a safe available provider and records the outcome.
4. **Given** a legacy effect plugin still manages audio effects through private globals or UI-only controls, **When** the user uses it, **Then** bridge records show compatibility usage while native providers supersede equivalent legacy records.

---

### User Story 3 - Coordinate Recording Workflows (Priority: P3)

Users can initiate, monitor, stop, save, discard, and diagnose recordings from a shared recording domain that covers practice takes, input captures, diagnostics recordings, clips, and plugin-provided capture workflows. Recording providers retain private media handling, but the app owns visible consent, lifecycle, availability, storage summaries, and safe outcomes.

**Why this priority**: Recording is sensitive and already appears across diagnostics, note detection tuning, practice, and audio workflows. A shared domain prevents hidden captures, stale media handles, and confusing save/discard behavior.

**Independent Test**: Register recording participants, start a visible user-approved recording, monitor elapsed state, stop/save/discard it, simulate denial or unavailable input, and verify diagnostics include safe recording summaries while excluding raw media, local paths, filenames, device labels, and buffers.

**Acceptance Scenarios**:

1. **Given** a recording provider is available and the user explicitly starts a recording, **When** capture begins, **Then** the system records consent, owner, purpose, lifecycle state, duration summary, and safe target summary.
2. **Given** a plugin attempts to start a fresh recording without visible user action, **When** the request is evaluated, **Then** the system denies or returns user-action-required and records the blocked outcome.
3. **Given** an active recording is stopped, saved, discarded, or fails, **When** the workflow completes, **Then** the system records a terminal outcome and clears live capture state without exposing media data.
4. **Given** a legacy recording path is still used for diagnostics, practice, or note-detection tuning, **When** it runs, **Then** bridge accounting identifies the compatibility path and removal gates show whether native coverage is sufficient.

---

### User Story 4 - Coordinate Collaboration State (Priority: P4)

Users and plugin authors can represent multiplayer, shared practice, remote control, setlist sharing, annotations, session presence, and collaboration invites through a safe collaboration domain with session-scoped permissions only. The system distinguishes visible user-approved collaboration from passive local observation and keeps identities, network details, persistent remote trust, and private payloads out of diagnostics.

**Why this priority**: Collaboration is less central than local practice and audio workflows, but it has clear boundaries around presence, remote actions, permissions, and privacy that should not be hidden inside ad hoc UI or plugin globals.

**Independent Test**: Register collaboration participants, create or join a user-approved collaboration session, attach observers, exchange safe presence/action summaries, simulate remote disconnects or denied permissions, and inspect diagnostics for redacted state and deterministic ownership.

**Acceptance Scenarios**:

1. **Given** a user starts or joins a collaboration workflow, **When** the session becomes active, **Then** the system records safe session purpose, owner, participant count, local role, lifecycle state, and permitted action classes.
2. **Given** a remote or plugin-originated action would affect playback, practice, recording, or audio effects, **When** it is evaluated, **Then** the system requires the appropriate visible approval or existing session permission before forwarding the intent.
3. **Given** a collaboration participant disconnects, becomes stale, or loses permission, **When** the session is inspected, **Then** the system reports safe availability and cleanup outcomes without exposing private identities, addresses, tokens, or message contents.
4. **Given** legacy multiplayer or shared-session behavior is still present, **When** it is used, **Then** compatibility bridge records show the legacy surface and native collaboration records supersede equivalent visible state.

---

### User Story 5 - Diagnose And Gate Candidate Domain Migration (Priority: P5)

Maintainers can inspect migration readiness for `practice-session`, `audio-effects`, `recording`, and `collaboration` in one consistent support view. The system reports native coverage, expected and unexpected bridge hits, conflicts, unavailable providers, blocked user-action boundaries, recent outcomes, and removal gates while preserving privacy and bounded snapshot size.

**Why this priority**: These domains are broad and span multiple user workflows. Safe diagnostics and removal gates are required so each migration can proceed incrementally without breaking legacy plugins or leaking sensitive state.

**Independent Test**: Exercise native, disabled, failed, conflicting, compatibility-backed, and unsupported participants across all four domains, export diagnostics, and verify current state, blockers, bridges, and critical outcomes remain present while forbidden data is absent.

**Acceptance Scenarios**:

1. **Given** native and compatibility-backed participants across the four domains, **When** support state is inspected, **Then** the system shows domain summaries, owners, lifecycle state, active conflicts, bridge hits, recent outcomes, and migration gates.
2. **Given** diagnostics approach the size limit, **When** the snapshot is generated, **Then** current active state, active failures, active conflicts, active bridges, blocked gates, and recent critical outcomes are preserved while low-priority history is trimmed.
3. **Given** participant records include sensitive values, **When** diagnostics are exported, **Then** the snapshot excludes raw audio, recordings, device labels, personal identifiers, network addresses, tokens, local paths, filenames, command payloads, message contents, live handles, and plugin-private data.

### Edge Cases

- A plugin registers native and compatibility-backed participants with the same logical key.
- Multiple providers claim exclusive ownership of the same practice session, effect slot, recording purpose, or collaboration room.
- A required upstream domain such as playback, audio-input, audio-monitoring, note-detection, jobs, or privileged-capabilities is unavailable or denies a request.
- A plugin rehydrates while a practice session, effect route, recording, or collaboration session is active.
- A user disables a plugin that owns or observes an active candidate-domain session.
- A participant becomes unavailable between inspection and user action.
- A user starts a recording or collaboration workflow and then navigates away, stops playback, changes input source, or closes the associated panel.
- A provider times out, returns a stale outcome, or cannot confirm whether work stopped.
- A background requester attempts to start fresh recording, collaboration, practice automation, or effect mutation without visible user action.
- Browser storage or persisted provider choices are unavailable.
- Diagnostics must trim history while preserving critical failures and blocked migration gates.
- Legacy behavior is detected but cannot be safely attributed to a plugin or logical domain participant.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST promote all four candidate domains, `practice-session`, `audio-effects`, `recording`, and `collaboration`, from candidate documentation to active capability domains with clear ownership, lifecycle, compatibility, and diagnostics expectations; none of the four domains are deferred out of this specification.
- **FR-002**: Each promoted domain MUST support participant registration, update, unregister, enable, disable, list, inspect, bridge-hit accounting, lifecycle status, and migration-gate reporting.
- **FR-003**: Listing and inspection for all four domains MUST be prompt-free and side-effect-free; they MUST NOT start playback, open audio input, activate effects, start recording, join collaboration, run provider work, enumerate private resources, or mutate plugin-owned state.
- **FR-004**: Fresh practice session starts, effect mutations that alter audible output, recording starts, and collaboration starts or joins MUST require visible user action unless attaching to an already-active compatible session is explicitly allowed by that domain's policy.
- **FR-005**: The system MUST distinguish provider, requester, and observer roles for each domain so plugins can participate without claiming ownership of state they do not control.
- **FR-006**: Native participants MUST supersede equivalent compatibility-backed participants for visible state and action dispatch while retaining compatibility records for diagnostics and removal gates.
- **FR-007**: The system MUST reject, disable, degrade, or supersede duplicate, malformed, unsupported, unsafe, stale, incompatible, or unavailable participants with safe user-facing and diagnostic reasons.
- **FR-008**: Re-registering the same participant identity MUST update the existing record rather than creating duplicate sessions, routes, recording controls, collaboration participants, listeners, timers, diagnostics contributors, or bridge entries.
- **FR-009**: Practice-session records MUST include safe target summary, playback-session association, mode, goals, lifecycle state, participant roles, progress summary, dependency status, compatibility mode, and recent outcome categories.
- **FR-010**: Practice-session coordination MUST support starting, updating, pausing, resuming, ending, inspecting, and clearing one active practice session per playback session while preventing unrelated plugins from silently mutating the active session.
- **FR-010a**: When a second practice start targets a playback session that already has an active practice session, the system MUST attach the requester to the compatible active session or reject/degrade the new request with a deterministic conflict reason.
- **FR-011**: Practice-session diagnostics MUST summarize loops, exercise goals, scoring availability, progress, and blockers without exposing raw performance event streams, per-note private scoring details, raw song filenames, local paths, or plugin-private payloads.
- **FR-012**: Audio-effects records MUST include provider identity, effect category, live audio route association, route role, bypass state, selected/default state, availability, conflict state, dependency status, compatibility mode, and safe fallback outcomes.
- **FR-013**: Audio-effects coordination MUST support listing providers, selecting or clearing selected providers, bypassing or restoring one active effect chain per live audio route, inspecting route summaries, and recording fallback or degraded outcomes.
- **FR-013a**: When multiple effect participants target the same live audio route and exclusive chain role, the system MUST resolve one deterministic active chain and mark superseded or conflicting participants with safe reasons.
- **FR-014**: Audio-effects diagnostics MUST exclude raw audio buffers, samples, waveforms, model files, impulse responses, local paths, filenames, command payloads, secrets, live handles, and provider-private signal-chain data.
- **FR-015**: Recording records MUST include provider identity, recording purpose, consent state, lifecycle state, duration summary, safe target summary, non-persistent storage summary, compatibility mode, and terminal outcome.
- **FR-016**: Recording coordination MUST support user-approved start, status inspection, stop, save, discard, failure handling, cancellation, and cleanup of stale live capture state.
- **FR-017**: Recording diagnostics MUST exclude raw media, recordings, samples, waveforms, device labels, stable hardware identifiers, local paths, filenames, URLs, live capture handles, saved-take references, and provider-private payloads.
- **FR-017a**: Recording providers MUST own all media persistence and saved-take references; the recording domain MUST store only current lifecycle state, terminal outcomes, and safe non-persistent summaries.
- **FR-018**: Collaboration records MUST include provider identity, session purpose, local role, participant count, session-scoped allowed action classes, lifecycle state, permission summary, compatibility mode, and recent outcome categories.
- **FR-019**: Collaboration coordination MUST support user-approved create/join, attach observer, leave, inspect, permission summary, stale participant cleanup, and safe forwarding of remote intents to the appropriate owning domain.
- **FR-020**: Collaboration diagnostics MUST exclude personal identifiers, invite secrets, tokens, network addresses, message contents, raw remote payloads, local paths, URLs with private data, live handles, and plugin-private state.
- **FR-020a**: Collaboration permissions MUST expire when the collaboration session ends and MUST NOT create persistent trusted-collaborator state, account identity, or remote trust records.
- **FR-021**: Commands or workflows that require privileged or long-running work MUST use the existing privileged or long-running capability boundaries and record only safe delegated summaries in these domains.
- **FR-022**: Remote collaboration intents that affect playback, practice, recording, or audio effects MUST be represented as safe action summaries and MUST respect the approval and ownership policy of the affected domain.
- **FR-023**: Each domain MUST record compatibility bridge hits for known legacy practice, audio effect, recording, and collaboration surfaces that can be safely attributed.
- **FR-024**: Unsupported or unattributable legacy behavior MUST NOT be treated as native ownership; it MAY be reported as unsupported behavior with a safe reason.
- **FR-025**: Migration gates MUST report native coverage, expected bridge use, unexpected bridge hits, duplicate ownership risks, unsupported behavior, active conflicts, unavailable dependencies, user-action boundary violations, and unresolved blockers for each promoted domain.
- **FR-026**: Diagnostics MUST provide bounded snapshots for all four domains that preserve current active state, active failures, active conflicts, active bridge hits, blocked migration gates, and at least five recent critical outcomes per domain.
- **FR-027**: Diagnostics MUST remain redaction-safe and MUST exclude raw audio, recordings, device labels, personal identifiers, network addresses, tokens, local paths, filenames, URLs with private data, command payloads, callback details, live handles, media buffers, message contents, and plugin-private payloads.
- **FR-028**: The system MUST expose clear unavailable, denied, degraded, stale, cancelled, failed, timeout, no-owner, no-handler, unsupported, incompatible, provider-selection-required, user-action-required, and handled/completed outcome categories where relevant.
- **FR-029**: User-visible state MUST remain stable when browser storage is unavailable; persisted provider or session preferences MAY degrade to current-session behavior with a diagnostic note.
- **FR-030**: The feature MUST preserve existing legacy workflows during migration when they can be safely represented and do not conflict with native participants.
- **FR-031**: The feature MUST NOT introduce new account systems, external publication workflows, raw network protocol management, broad visual redesign, or direct ownership of provider-private audio, media, recording, collaboration, or scoring internals.
- **FR-032**: Plugin author guidance MUST describe how to migrate representative practice, audio effect, recording, and collaboration participants without relying on private globals or hidden DOM mutation.

### Key Entities *(include if feature involves data)*

- **Domain Participant**: A plugin or core record that declares provider, requester, or observer intent for one promoted domain with stable identity, owner, role, availability, compatibility mode, lifecycle state, and safe support summary.
- **Practice Session**: A coordinated practice workflow associated with one playback session, safe target summary, mode, goals, active lifecycle state, participant roles, dependency status, progress summary, and recent outcomes. At most one practice session is active per playback session.
- **Audio Effect Provider**: A participant that can provide or coordinate effect categories, live audio route association, route roles, selected/default state, bypass state, conflict status, dependency status, and safe fallback outcomes without exposing processing internals.
- **Audio Effects Chain**: The resolved active set of effect participants for one live audio route. At most one chain is active per live audio route; conflicts are represented as superseded, degraded, or unavailable participants.
- **Recording Session**: A visible user-approved capture workflow with purpose, consent state, lifecycle, duration summary, safe target summary, non-persistent storage summary, and terminal outcome. Recording media and saved-take references remain provider-owned and are not stored by the domain.
- **Collaboration Session**: A user-approved shared workflow with purpose, local role, participant count, session-scoped allowed action classes, lifecycle, permission summary, and safe recent outcomes. Permissions expire when the session ends and do not create persistent remote trust.
- **Compatibility Bridge**: A diagnostics-only mapping from a known legacy practice, audio effect, recording, or collaboration behavior to the promoted domain during migration.
- **Migration Gate**: A readiness summary that determines whether legacy paths can be removed based on native coverage, bridge activity, conflicts, unsupported behavior, dependencies, and unresolved blockers.
- **Delegated Outcome**: A safe summary of work handled by an existing privileged, long-running, playback, audio, note-detection, or UI capability boundary without copying private payloads into the promoted domain.
- **Diagnostic Snapshot**: A bounded, redaction-safe support record containing current state, bridge hits, conflicts, recent outcomes, and migration gates for the four promoted domains.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 95% of valid participant registrations across the four promoted domains appear in prompt-free inspection within 250 ms during normal local app use.
- **SC-002**: Re-registering the same participant identity 10 times results in exactly one active participant record and no duplicate visible state in 100% of focused lifecycle scenarios.
- **SC-003**: Practice-session scenarios for start, concurrent start, compatible attach, conflict rejection, update, pause, resume, end, dependency loss, and legacy bridge use produce deterministic lifecycle and safe outcome summaries in 100% of focused tests.
- **SC-004**: Audio-effects scenarios for provider selection, one-chain-per-route resolution, bypass, conflict resolution, provider disappearance, route incompatibility, and fallback produce deterministic state and safe outcome summaries in 100% of focused tests.
- **SC-005**: Recording scenarios for user-approved start, denied background start, status, stop, save, discard, failure, and cleanup produce correct terminal outcomes in 100% of focused tests.
- **SC-006**: Collaboration scenarios for create, join, observe, leave, session permission expiry, permission denial, stale participant cleanup, and remote intent forwarding produce safe state and permission summaries in 100% of focused tests.
- **SC-007**: Covered legacy practice, audio effect, recording, and collaboration workflows exercised by migration tests produce compatibility bridge records in 100% of covered scenarios.
- **SC-008**: Native participants supersede equivalent compatibility-backed participants without duplicate visible state in 100% of mixed native-plus-legacy validation scenarios.
- **SC-009**: Fresh recording starts and fresh collaboration joins without visible user action are denied or marked user-action-required in 100% of boundary tests.
- **SC-010**: Effect mutations that alter audible output and practice session starts respect visible user-action or compatible active-session rules in 100% of boundary tests.
- **SC-011**: Diagnostics snapshots preserve current state, active failures, active conflicts, active bridges, blocked migration gates, and at least five recent critical outcomes per promoted domain while staying under 100 KB per shared support snapshot.
- **SC-012**: Diagnostics redaction validation finds zero occurrences of raw audio, recordings, device labels, personal identifiers, network addresses, tokens, local paths, filenames, private URLs, command payloads, callback details, live handles, media buffers, message contents, or plugin-private payloads.
- **SC-013**: Normal app smoke testing can start and end a practice session, inspect effect provider state, run a recording consent boundary check, inspect collaboration availability, and export diagnostics without new user-visible capability errors.
- **SC-014**: A plugin author can migrate one representative practice participant, audio effect provider, recording provider, and collaboration participant using documented guidance without relying on private app internals.

## Assumptions

- Existing active domains for playback, audio input, audio monitoring, jobs, note detection, privileged workflows, UI contributions, and specialized UI remain available as adjacent dependencies.
- This feature defines coordination, ownership, lifecycle, migration, and diagnostics contracts for the four candidate domains; provider-private audio processing, media storage, practice scoring internals, and collaboration transport details remain provider-owned.
- User-visible controls for these domains may be exposed through existing UI contribution and specialized UI surfaces rather than a broad visual redesign.
- Fresh sensitive or user-affecting actions require visible user action by default; background requesters may attach only to already-active compatible sessions where the domain policy allows it.
- Collaboration permissions are scoped to the active collaboration session and do not persist trusted remote identities across sessions.
- Compatibility bridging is limited to known legacy behavior that can be safely attributed; arbitrary private DOM or global mutations are not native participant records.
- Diagnostics are intended for local inspection and support export, not as backups or raw event logs.
- Later planning may split delivery into smaller phases, but each user story remains independently testable and valuable.
