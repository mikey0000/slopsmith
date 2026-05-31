# Tasks: Promote Candidate Domains

**Input**: Design documents from `/specs/015-promote-candidate-domains/`
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/candidate-domain-commands.md](contracts/candidate-domain-commands.md), [quickstart.md](quickstart.md)

**Tests**: Focused tests are included because the specification defines measurable focused validation for each promoted domain and the quickstart requires `node --test tests/js/candidate_domains_*.test.js`.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4, US5)
- Every task includes an exact file path

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the candidate-domain host entry points, load order, and focused test harness skeleton.

- [X] T001 Create candidate-domain VM test harness in tests/js/candidate_domains_test_harness.js
- [X] T002 Add candidate-domain module script loading after adjacent capability hosts in static/index.html
- [X] T003 Register active runtime owner metadata and review metadata for practice-session, audio-effects, recording, and collaboration in static/capabilities.js
- [X] T004 Create candidate-domain host module skeleton, public namespace, domain constants, and IIFE guard in static/capabilities/candidate-domains.js
- [X] T005 Add candidate-domain support panel entry in plugins/capability_inspector/screen.js

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared registry, dispatch, persistence fallback, bridge accounting, diagnostics, and foundation tests that all stories depend on.

**CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 [P] Add foundation tests for active domain registration, public API shape, safe defaults, no-framework load behavior, and 250 ms prompt-free inspection latency in tests/js/candidate_domains_foundation.test.js
- [X] T007 [P] Add shared contract tests for register-participant, unregister-participant, set-participant-enabled, list, inspect, record-bridge-hit, known bridge inventory, and migration-gates in tests/js/candidate_domains_foundation.test.js
- [X] T008 Implement domain constants, canonical outcome vocabulary, safe string/id helpers, and redaction helpers in static/capabilities/candidate-domains.js
- [X] T009 Implement shared participant registry with register, update, unregister, enable, disable, list, inspect, native-over-compatibility supersession, and duplicate update behavior in static/capabilities/candidate-domains.js
- [X] T010 Implement browser storage fallback for participant enabled state and selected/default provider summaries in static/capabilities/candidate-domains.js
- [X] T011 Implement shared command dispatcher, user-action authorization checks, safe delegated outcome summaries, and prompt-free guardrails in static/capabilities/candidate-domains.js
- [X] T012 Implement shared compatibility bridge recording, unsupported legacy recording, migration-gate aggregation, and recent outcome retention in static/capabilities/candidate-domains.js
- [X] T013 Implement shared diagnostics snapshot assembly, 100 KB trimming, diagnostics contribution, and redaction notes in static/capabilities/candidate-domains.js
- [X] T014 Wire candidate-domain host ownership into the existing capability runtime dispatcher in static/capabilities/candidate-domains.js

**Checkpoint**: Shared host can load, register participants, inspect state, record bridges, and contribute bounded diagnostics without any domain-specific session behavior.

---

## Phase 3: User Story 1 - Coordinate Practice Sessions (Priority: P1) MVP

**Goal**: Users can start, inspect, update, pause, resume, and end one practice session per playback session with provider/requester/observer participation and safe progress summaries.

**Independent Test**: Register practice participants, start a user-approved practice session, attach compatible requesters, reject conflicting concurrent starts, update/pause/resume/end, simulate dependency loss, and inspect diagnostics without private scoring data.

### Tests for User Story 1

- [X] T015 [P] [US1] Add practice participant registration, list, inspect, lifecycle, and one-active-session tests in tests/js/candidate_domains_practice.test.js
- [X] T016 [P] [US1] Add practice concurrent start, compatible attach, conflict rejection, and requester/observer tests in tests/js/candidate_domains_practice.test.js
- [X] T017 [P] [US1] Add practice dependency loss, known bridge ID, safe progress summary, and forbidden data redaction tests in tests/js/candidate_domains_practice.test.js

### Implementation for User Story 1

- [X] T018 [US1] Implement Practice Session entity state, playback-session association, participant roles, progress summaries, and lifecycle transitions in static/capabilities/candidate-domains.js
- [X] T019 [US1] Implement practice-session start, update, pause, resume, end, inspect-session, and attach/reject concurrency commands in static/capabilities/candidate-domains.js
- [X] T020 [US1] Integrate safe playback and note-detection dependency summaries for practice sessions in static/capabilities/candidate-domains.js
- [X] T021 [US1] Add practice-session compatibility bridge recording for practice-session.legacy-playback-loop, practice-session.legacy-practice-ui, practice-session.legacy-note-detect-feedback, and unsupported behavior in static/app.js
- [X] T022 [US1] Render active practice session, participants, dependency status, conflicts, bridges, and recent outcomes in plugins/capability_inspector/screen.js
- [X] T023 [US1] Document practice-session active domain contract and migration guidance in docs/capability-domains.md

**Checkpoint**: User Story 1 is independently functional and testable as the MVP.

---

## Phase 4: User Story 2 - Manage Audio Effects Safely (Priority: P2)

**Goal**: Users can discover, select, bypass, inspect, and recover one active audio-effects chain per live audio route while providers keep processing internals private.

**Independent Test**: Register effect providers for one route, select a chain from user action, resolve route conflicts, bypass/restore, simulate provider disappearance, and inspect diagnostics without raw audio/model/IR data.

### Tests for User Story 2

- [X] T024 [P] [US2] Add audio-effects provider registration, route association, selected/default state, and list/inspect tests in tests/js/candidate_domains_audio_effects.test.js
- [X] T025 [P] [US2] Add one-chain-per-route, exclusive role conflict, native supersession, bypass, restore, and fallback tests in tests/js/candidate_domains_audio_effects.test.js
- [X] T026 [P] [US2] Add audio-effects user-action boundary, route incompatibility, known bridge ID, and forbidden signal-chain redaction tests in tests/js/candidate_domains_audio_effects.test.js

### Implementation for User Story 2

- [X] T027 [US2] Implement Audio Effects Chain entity state, live route association, selected/default provider summaries, bypass state, and conflict summaries in static/capabilities/candidate-domains.js
- [X] T028 [US2] Implement audio-effects select-chain, bypass, restore, inspect-route, fallback, and route conflict resolution commands in static/capabilities/candidate-domains.js
- [X] T029 [US2] Integrate safe audio-session route dependency summaries and delegated jobs/privileged outcome summaries for audio effects in static/capabilities/candidate-domains.js
- [X] T030 [US2] Add audio-effects compatibility bridge recording for audio-effects.legacy-tone-controls, audio-effects.legacy-nam-routing, audio-effects.legacy-midi-amp, and unsupported behavior in static/app.js
- [X] T031 [US2] Render audio-effects chains, route summaries, selected providers, bypass state, conflicts, fallback outcomes, and bridges in plugins/capability_inspector/screen.js
- [X] T032 [US2] Document audio-effects active domain contract and migration guidance in docs/capability-domains.md

**Checkpoint**: User Story 2 works independently after the foundational host, without requiring practice-session UI behavior.

---

## Phase 5: User Story 3 - Coordinate Recording Workflows (Priority: P3)

**Goal**: Users can run visible user-approved recording workflows while recording media and saved-take references remain provider-owned and diagnostics stay redaction-safe.

**Independent Test**: Register recording participants, deny background fresh starts, start from user action, status/stop/save/discard/cancel, simulate unavailable input, and verify diagnostics contain no media or saved-take references.

### Tests for User Story 3

- [X] T033 [P] [US3] Add recording participant registration, consent state, lifecycle, status, stop, save, discard, cancel, and terminal outcome tests in tests/js/candidate_domains_recording.test.js
- [X] T034 [P] [US3] Add recording user-action-required, provider-owned media, no persistent saved-take references, and stale cleanup tests in tests/js/candidate_domains_recording.test.js
- [X] T035 [P] [US3] Add recording known bridge ID, audio dependency denial, and forbidden media/path/device redaction tests in tests/js/candidate_domains_recording.test.js

### Implementation for User Story 3

- [X] T036 [US3] Implement Recording Session entity state, consent state, duration summary, non-persistent storage summary, and terminal outcomes in static/capabilities/candidate-domains.js
- [X] T037 [US3] Implement recording start, status, stop, save, discard, cancel, failure, stale cleanup, and provider-owned media guardrails in static/capabilities/candidate-domains.js
- [X] T038 [US3] Integrate safe audio-input, audio-monitoring, jobs, and privileged-capabilities delegated summaries for recording workflows in static/capabilities/candidate-domains.js
- [X] T039 [US3] Add recording compatibility bridge recording for recording.legacy-diagnostics-capture, recording.legacy-note-detect-tuning, recording.legacy-practice-take, and unsupported behavior in static/app.js
- [X] T040 [US3] Render recording provider state, active recording lifecycle, consent state, terminal outcomes, blocked starts, bridges, and redaction notes in plugins/capability_inspector/screen.js
- [X] T041 [US3] Document recording active domain contract and provider-owned media guidance in docs/capability-domains.md

**Checkpoint**: User Story 3 works independently after the foundational host and does not persist media or saved-take references.

---

## Phase 6: User Story 4 - Coordinate Collaboration State (Priority: P4)

**Goal**: Users can create, join, inspect, leave, and safely forward collaboration intents with session-scoped permissions and no persistent remote trust.

**Independent Test**: Register collaboration participants, create/join from user action, attach observers, forward permitted and denied remote intents, expire permissions on leave, simulate stale participants, and inspect diagnostics without identities/tokens/messages/network addresses.

### Tests for User Story 4

- [X] T042 [P] [US4] Add collaboration participant registration, create, join, observe, leave, state inspection, and permission summary tests in tests/js/candidate_domains_collaboration.test.js
- [X] T043 [P] [US4] Add collaboration session permission expiry, remote intent forwarding, denied action, stale participant cleanup, and no persistent trust tests in tests/js/candidate_domains_collaboration.test.js
- [X] T044 [P] [US4] Add collaboration known bridge ID and forbidden identity/token/network/message redaction tests in tests/js/candidate_domains_collaboration.test.js

### Implementation for User Story 4

- [X] T045 [US4] Implement Collaboration Session entity state, local role, participant count, presence summary, session-scoped permissions, and permission expiry in static/capabilities/candidate-domains.js
- [X] T046 [US4] Implement collaboration create, join, observe, forward-intent, leave, inspect-session, and stale participant cleanup commands in static/capabilities/candidate-domains.js
- [X] T047 [US4] Integrate safe remote intent forwarding to playback, practice-session, recording, audio-effects, jobs, privileged-capabilities, and UI command owners in static/capabilities/candidate-domains.js
- [X] T048 [US4] Add collaboration compatibility bridge recording for collaboration.legacy-multiplayer-room, collaboration.legacy-shared-setlist, collaboration.legacy-remote-control, and unsupported behavior in static/app.js
- [X] T049 [US4] Render collaboration session state, permission summaries, participant counts, remote intent outcomes, stale cleanup, and bridges in plugins/capability_inspector/screen.js
- [X] T050 [US4] Document collaboration active domain contract and session-scoped permission guidance in docs/capability-domains.md

**Checkpoint**: User Story 4 works independently after the foundational host and expires all collaboration permissions when sessions end.

---

## Phase 7: User Story 5 - Diagnose And Gate Candidate Domain Migration (Priority: P5)

**Goal**: Maintainers can inspect migration readiness, diagnostics, conflicts, bridges, redaction status, and removal gates for all four promoted domains from one support surface.

**Independent Test**: Exercise native, disabled, failed, conflicting, compatibility-backed, and unsupported participants across all domains; export diagnostics; verify critical state is retained under 100 KB and forbidden values are absent.

### Tests for User Story 5

- [X] T051 [P] [US5] Add shared diagnostics schema, redaction, size trimming, critical retention, and browser contribution tests in tests/js/candidate_domains_diagnostics.test.js
- [X] T052 [P] [US5] Add migration gate and edge-case tests for native coverage, expected bridges, unexpected hits, duplicate ownership, unsupported behavior, conflicts, unavailable dependencies, plugin rehydration, participant disable, stale inspection-to-action state, timeout/uncertain-stop outcomes, and blockers in tests/js/candidate_domains_diagnostics.test.js
- [X] T053 [P] [US5] Add active review metadata and diagnostics expectations for promoted domains in tests/js/capabilities_diagnostics.test.js
- [X] T054 [P] [US5] Add Capability Inspector rendering tests for candidate-domain support panels in tests/js/capability_inspector_render.test.js

### Implementation for User Story 5

- [X] T055 [US5] Finalize candidate-domain diagnostics snapshot schema slopsmith.candidate_domains.diagnostics.v1, redaction notes, domain summaries, and recent critical outcome retention in static/capabilities/candidate-domains.js
- [X] T056 [US5] Finalize migration gate status calculation for all four domains in static/capabilities/candidate-domains.js
- [X] T057 [US5] Register browser diagnostics contribution and safe snapshot fallback behavior in static/capabilities/candidate-domains.js
- [X] T058 [US5] Render candidate-domain overview, participants, active sessions/chains, migration gates, bridge records, conflicts, unavailable dependencies, and redaction notes in plugins/capability_inspector/screen.js
- [X] T059 [US5] Promote practice-session, audio-effects, recording, and collaboration to active domain docs in docs/capability-domains.md
- [X] T060 [US5] Add safety matrix rows for practice-session, audio-effects, recording, and collaboration in docs/capability-safety-matrix.md
- [X] T061 [US5] Update roadmap status, removal gates, and deferred-domain cleanup for promoted candidate domains in docs/capability-roadmap.md
- [X] T062 [US5] Add plugin author recipes for practice participants, audio effect providers, recording providers, and collaboration participants in docs/capability-recipes.md

**Checkpoint**: User Story 5 provides complete support visibility and migration gates for all promoted domains.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Final documentation, validation, and release hygiene across all stories.

- [X] T063 [P] Update [Unreleased] changelog entry for promoted candidate domains in CHANGELOG.md
- [X] T064 [P] Update implementation notes and validation details after final decisions in specs/015-promote-candidate-domains/quickstart.md
- [X] T065 Review contracts for forbidden raw audio, recordings, device labels, personal identifiers, network addresses, tokens, local paths, filenames, private URLs, command payloads, callbacks, live handles, media buffers, message contents, saved-take references, and plugin-private payloads in specs/015-promote-candidate-domains/contracts/candidate-domain-commands.md
- [X] T066 Run focused validation `node --test tests/js/candidate_domains_*.test.js` from specs/015-promote-candidate-domains/quickstart.md
- [X] T067 Run adjacent validation `node --test tests/js/capabilities_*.test.js tests/js/audio_session_*.test.js tests/js/playback_*.test.js tests/js/note_detection_*.test.js tests/js/privileged_capabilities_*.test.js tests/js/ui_specialized_*.test.js tests/js/capability_inspector_render.test.js` from specs/015-promote-candidate-domains/quickstart.md
- [X] T068 Run syntax checks for static/capabilities/candidate-domains.js, static/capabilities.js, and plugins/capability_inspector/screen.js from specs/015-promote-candidate-domains/quickstart.md
- [X] T069 Run browser smoke `npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts` plus the candidate-domain smoke scenario from specs/015-promote-candidate-domains/quickstart.md if visible app wiring changed, recording the result in specs/015-promote-candidate-domains/quickstart.md
- [X] T070 Run backend validation `uv run pytest tests/test_plugins.py tests/test_settings_export.py tests/test_settings_api.py -q` only if backend plugin inventory, settings export/import endpoints, plugin manifest output, or diagnostics bundle backend behavior changed, recording the decision in specs/015-promote-candidate-domains/quickstart.md
- [X] T071 Validate all task checkboxes, sequential IDs, story labels, [P] markers, and file paths in specs/015-promote-candidate-domains/tasks.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; can start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1; blocks all user story implementation.
- **User Stories (Phase 3+)**: Depend on Phase 2. After the shared host foundation exists, stories can proceed independently or in priority order.
- **Polish (Phase 8)**: Depends on selected story phases being complete.

### User Story Dependencies

- **US1 Practice Sessions (P1)**: Starts after Phase 2; MVP and no dependency on US2-US5.
- **US2 Audio Effects (P2)**: Starts after Phase 2; independent from US1 except shared host helpers.
- **US3 Recording (P3)**: Starts after Phase 2; independent from US1/US2 except shared host helpers and adjacent audio capability summaries.
- **US4 Collaboration (P4)**: Starts after Phase 2; independent from US1-US3 but can forward safe intents to domains that exist.
- **US5 Diagnostics & Gates (P5)**: Starts after Phase 2 but reaches full value after US1-US4 populate domain-specific state.

### Within Each User Story

- Tests should be written first and fail before implementation.
- Domain entity state before command handlers.
- Command handlers before app/legacy bridge hooks.
- Bridge hooks before Capability Inspector rendering.
- Story docs after behavior and diagnostics are stable.

### Parallel Opportunities

- Setup tasks T001-T005 touch different files and can be split, except T002/T003 should land before browser smoke.
- Foundation tests T006-T007 can be written while implementation tasks T008-T014 are designed, but must fail before implementation is accepted.
- US1 test tasks T015-T017 are parallelizable.
- US2 test tasks T024-T026 are parallelizable.
- US3 test tasks T033-T035 are parallelizable.
- US4 test tasks T042-T044 are parallelizable.
- US5 test tasks T051-T054 are parallelizable.
- Docs tasks T059-T064 can be parallelized after domain behavior names settle.

---

## Parallel Example: User Story 1

```bash
# Launch US1 test authoring in parallel:
Task: "T015 Add practice participant registration, list, inspect, lifecycle, and one-active-session tests in tests/js/candidate_domains_practice.test.js"
Task: "T016 Add practice concurrent start, compatible attach, conflict rejection, and requester/observer tests in tests/js/candidate_domains_practice.test.js"
Task: "T017 Add practice dependency loss, legacy bridge, safe progress summary, and forbidden data redaction tests in tests/js/candidate_domains_practice.test.js"
```

## Parallel Example: User Story 2

```bash
# Launch US2 test authoring in parallel:
Task: "T024 Add audio-effects provider registration, route association, selected/default state, and list/inspect tests in tests/js/candidate_domains_audio_effects.test.js"
Task: "T025 Add one-chain-per-route, exclusive role conflict, native supersession, bypass, restore, and fallback tests in tests/js/candidate_domains_audio_effects.test.js"
Task: "T026 Add audio-effects user-action boundary, route incompatibility, legacy bridge, and forbidden signal-chain redaction tests in tests/js/candidate_domains_audio_effects.test.js"
```

## Parallel Example: User Story 3

```bash
# Launch US3 test authoring in parallel:
Task: "T033 Add recording participant registration, consent state, lifecycle, status, stop, save, discard, cancel, and terminal outcome tests in tests/js/candidate_domains_recording.test.js"
Task: "T034 Add recording user-action-required, provider-owned media, no persistent saved-take references, and stale cleanup tests in tests/js/candidate_domains_recording.test.js"
Task: "T035 Add recording legacy bridge, audio dependency denial, and forbidden media/path/device redaction tests in tests/js/candidate_domains_recording.test.js"
```

## Parallel Example: User Story 4

```bash
# Launch US4 test authoring in parallel:
Task: "T042 Add collaboration participant registration, create, join, observe, leave, state inspection, and permission summary tests in tests/js/candidate_domains_collaboration.test.js"
Task: "T043 Add collaboration session permission expiry, remote intent forwarding, denied action, stale participant cleanup, and no persistent trust tests in tests/js/candidate_domains_collaboration.test.js"
Task: "T044 Add collaboration legacy bridge and forbidden identity/token/network/message redaction tests in tests/js/candidate_domains_collaboration.test.js"
```

## Parallel Example: User Story 5

```bash
# Launch US5 test authoring in parallel:
Task: "T051 Add shared diagnostics schema, redaction, size trimming, critical retention, and browser contribution tests in tests/js/candidate_domains_diagnostics.test.js"
Task: "T052 Add migration gate tests for native coverage, expected bridges, unexpected hits, duplicate ownership, unsupported behavior, conflicts, unavailable dependencies, and blockers in tests/js/candidate_domains_diagnostics.test.js"
Task: "T053 Add active review metadata and diagnostics expectations for promoted domains in tests/js/capabilities_diagnostics.test.js"
Task: "T054 Add Capability Inspector rendering tests for candidate-domain support panels in tests/js/capability_inspector_render.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational shared host.
3. Complete Phase 3: User Story 1 practice sessions.
4. Stop and validate US1 independently with `node --test tests/js/candidate_domains_foundation.test.js tests/js/candidate_domains_practice.test.js`.
5. Demo one active practice session per playback session with safe diagnostics.

### Incremental Delivery

1. Complete Setup + Foundational host.
2. Add US1 Practice Sessions and validate independently.
3. Add US2 Audio Effects and validate independently.
4. Add US3 Recording and validate independently.
5. Add US4 Collaboration and validate independently.
6. Add US5 Diagnostics & Gates and validate full support visibility.
7. Complete polish validation and docs.

### Parallel Team Strategy

1. One developer completes shared host tasks T008-T014 while test authors write T006-T007.
2. After Phase 2, domain story teams can work in parallel:
   - Developer A: US1 practice sessions.
   - Developer B: US2 audio effects.
   - Developer C: US3 recording.
   - Developer D: US4 collaboration.
   - Developer E: US5 diagnostics and docs once state shapes stabilize.
3. Integrate by running focused and adjacent validation from quickstart.

## Notes

- [P] tasks touch different files or independent sections and can be parallelized.
- [US1]-[US5] labels map directly to the prioritized user stories in spec.md.
- Avoid raw provider data in diagnostics: no media, recordings, paths, filenames, tokens, network addresses, callbacks, live handles, message contents, saved-take references, or plugin-private payloads.
- Backend validation is required only if backend/plugin inventory/settings/diagnostics bundle behavior changes.
