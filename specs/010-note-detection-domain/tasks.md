# Tasks: Note Detection Domain

**Input**: Design documents from `/specs/010-note-detection-domain/`
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Test tasks are included because the spec defines independent tests and measurable success criteria, and the testing contract requires focused JS coverage for provider coordination, calibration, consumer lifecycle, diagnostics, and compatibility bridges.

**Organization**: Tasks are grouped by user story so each story can be implemented and validated independently after shared setup/foundation.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other marked tasks in the same phase because it touches different files or independent sections.
- **[Story]**: User story label for traceability; setup, foundational, and polish tasks do not include a story label.
- Every task includes an exact repository-relative file path.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the files and wiring points needed before domain implementation begins.

- [X] T001 Create note-detection capability module skeleton with IIFE, strict mode, event-bus bootstrap, namespace guard, and exported `window.slopsmith.noteDetection` placeholder in `static/capabilities/note-detection.js`
- [X] T002 Register `static/capabilities/note-detection.js` in the browser load order after `static/capabilities/audio-session.js` in `static/index.html`
- [X] T003 [P] Create reusable Node test harness loader for the note-detection domain in `tests/js/note_detection_test_harness.js`
- [X] T004 [P] Create provider coordination test file scaffold in `tests/js/note_detection_domain.test.js`
- [X] T005 [P] Create calibration test file scaffold in `tests/js/note_detection_calibration.test.js`
- [X] T006 [P] Create diagnostics test file scaffold in `tests/js/note_detection_diagnostics.test.js`
- [X] T007 [P] Create compatibility bridge test file scaffold in `tests/js/note_detection_compat.test.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Establish shared domain primitives that every user story depends on.

**CRITICAL**: No user story implementation should begin until these tasks are complete.

- [X] T008 Add `note-detection` active review metadata and remove it from future-domain reservation once implemented in `static/capabilities.js`
- [X] T009 Implement shared constants for commands, lifecycle states, judgment states, outcomes, failure categories, bridge ids, and diagnostics limits in `static/capabilities/note-detection.js`
- [X] T010 Implement shared safe-value normalization, string bounding, id normalization, array normalization, and forbidden-field stripping helpers in `static/capabilities/note-detection.js`
- [X] T011 Implement in-memory state containers for providers, selected provider, current session, consumers, aggregate judgments, calibration, recent outcomes, and bridge hits in `static/capabilities/note-detection.js`
- [X] T012 Implement diagnostics contribution bootstrap with schema `slopsmith.note_detection.diagnostics.v1` and empty safe snapshot in `static/capabilities/note-detection.js`
- [X] T013 Implement test harness helpers for loading the capability runtime, loading note-detection, dispatching commands, capturing events, creating fake providers, and reading diagnostics in `tests/js/note_detection_test_harness.js`
- [X] T014 [P] Document initial active-domain promotion target for `note-detection` in `docs/capability-roadmap.md`
- [X] T015 [P] Add the planned active sensitive provider-coordinator row for `note-detection` in `docs/capability-safety-matrix.md`

**Checkpoint**: The domain module loads, has safe empty diagnostics, and exposes helper/test harness plumbing, but no story behavior is complete yet.

---

## Phase 3: User Story 1 - Coordinate Note Detection Providers (Priority: P1) MVP

**Goal**: Consumers can inspect provider availability, select providers, start authorized detection with one compatible provider, and receive normalized safe note judgments without accessing provider internals.

**Independent Test**: Register fake providers, inspect state without side effects, select or require provider selection, start from user action, emit a normalized judgment, and confirm consumers receive safe provider/session/judgment state.

### Tests for User Story 1

- [X] T016 [US1] Add provider registration, duplicate update, unsafe metadata rejection, and unavailable-provider tests in `tests/js/note_detection_domain.test.js`
- [X] T017 [US1] Add provider selection tests for no provider, one provider auto-selection, multiple provider `provider-selection-required`, and selected provider preference in `tests/js/note_detection_domain.test.js`
- [X] T018 [US1] Add prompt-free `inspect` and `list-providers` tests proving provider start callbacks and audio-input open callbacks are not invoked in `tests/js/note_detection_domain.test.js`
- [X] T019 [US1] Add authorized `start`, same-command audio-input open authorization, background attach-only session reuse, 2-second active/degraded timing, one-frame judgment delivery, and live judgment normalization tests in `tests/js/note_detection_domain.test.js`

### Implementation for User Story 1

- [X] T020 [US1] Implement provider metadata validation, registration, update, unregister, and safe provider summaries in `static/capabilities/note-detection.js`
- [X] T021 [US1] Implement `list-providers`, `select-provider`, and selected-provider persistence fallback behavior in `static/capabilities/note-detection.js`
- [X] T022 [US1] Implement prompt-free `inspect` command returning selected provider, provider summaries, session state, consumers, calibration, aggregate judgments, outcomes, and bridges in `static/capabilities/note-detection.js`
- [X] T023 [US1] Implement provider compatibility resolution for arrangement/instrument context, availability, supported judgments, and provider-selection-required outcomes in `static/capabilities/note-detection.js`
- [X] T024 [US1] Implement user-action-gated `start` command with same-command audio-input `open-source` authorization propagation, safe input binding capture, background attach-only compatible session lookup, and no background input opening in `static/capabilities/note-detection.js`
- [X] T025 [US1] Implement provider operation dispatch for `detection.start`, `detection.stop`, `detection.status`, and provider failure normalization in `static/capabilities/note-detection.js`
- [X] T026 [US1] Implement `record-judgment` validation and normalization to safe chart-note references with state, confidence, timing error, sustain-active, freshness, chart time, and one-frame consumer delivery timing in `static/capabilities/note-detection.js`
- [X] T027 [US1] Emit provider, lifecycle, and judgment events through `window.slopsmith.emit` with active/degraded start timing measurement support in `static/capabilities/note-detection.js`
- [X] T028 [US1] Expose `window.slopsmith.noteDetection` helper methods for provider registration, provider selection, inspection, start, stop, and judgment updates in `static/capabilities/note-detection.js`
- [X] T029 [US1] Add note-detection provider/requester command reference to `docs/capability-domains.md`
- [X] T030 [US1] Add manifest and runtime provider/requester recipes for `note-detection` in `docs/capability-recipes.md`

**Checkpoint**: User Story 1 is independently functional and testable as the MVP.

---

## Phase 4: User Story 2 - Calibrate And Explain Detection Quality (Priority: P2)

**Goal**: Users and maintainers can inspect calibration summaries, stable/inconclusive status, timing direction, confidence thresholds, and safe failure categories.

**Independent Test**: Feed controlled aggregate samples into a running fake session and verify stable, low-confidence, insufficient-samples, and safe failure-category outcomes without raw audio or private recordings.

### Tests for User Story 2

- [X] T031 [US2] Add calibration sample-count, median timing error, spread, and stable recommendation tests in `tests/js/note_detection_calibration.test.js`
- [X] T032 [US2] Add provider-declared threshold, default `0.70`, invalid threshold fallback, low-confidence, and insufficient-samples tests in `tests/js/note_detection_calibration.test.js`
- [X] T033 [US2] Add safe failure category tests for input-unavailable, permission-denied, unsupported-arrangement, unsupported-provider, low-confidence, calibration-insufficient, provider-unavailable, provider-failure, timeout, stale, and unknown in `tests/js/note_detection_calibration.test.js`

### Implementation for User Story 2

- [X] T034 [US2] Implement calibration aggregate update, median/spread summary, sample count, stable/inconclusive status, and recommended adjustment range in `static/capabilities/note-detection.js`
- [X] T035 [US2] Implement provider-declared calibration confidence threshold handling with default `0.70` and invalid threshold safe fallback in `static/capabilities/note-detection.js`
- [X] T036 [US2] Implement failure category normalization and safe reason bounding for detection start, provider operation, input binding, calibration, and stale outcomes in `static/capabilities/note-detection.js`
- [X] T037 [US2] Add calibration summary and failure category rendering data to note-detection diagnostics snapshots in `static/capabilities/note-detection.js`
- [X] T038 [US2] Update calibration and domain-diagnostics guidance for note detection in `docs/note-detect-tuning.md`

**Checkpoint**: User Story 2 can be validated independently using fake calibration updates and failure outcomes.

---

## Phase 5: User Story 3 - Share Detection With Practice And Visualization Consumers (Priority: P3)

**Goal**: Multiple consumers share one active session, receive consistent lifecycle/judgment events, and final consumer detach stops detection automatically.

**Independent Test**: Attach multiple fake consumers to one session, request different judgment detail levels, emit judgments, detach consumers, and confirm only the final detach calls provider stop and emits one stopped terminal outcome.

### Tests for User Story 3

- [X] T039 [US3] Add consumer attach/detach, duplicate consumer update, unsupported detail degradation, and shared-session tests in `tests/js/note_detection_domain.test.js`
- [X] T040 [US3] Add final-consumer auto-stop, non-final detach remains active, provider/user stop, and stopped terminal outcome tests in `tests/js/note_detection_domain.test.js`
- [X] T041 [US3] Add stale judgment cleanup tests for song change, arrangement change, provider stop, provider failure, and session replacement in `tests/js/note_detection_domain.test.js`
- [X] T042 [P] [US3] Add native highway note-state adapter tests for `hit`, `active`, `miss`, alpha passthrough, and clearing on stop/stale in `tests/js/note_detection_compat.test.js`

### Implementation for User Story 3

- [X] T043 [US3] Implement `attach-consumer`, consumer detail negotiation, degraded expectations, and consumer summaries in `static/capabilities/note-detection.js`
- [X] T044 [US3] Implement `detach-consumer`, non-final release, final-consumer provider stop, terminal stopped outcome, and audio-input requester release hook in `static/capabilities/note-detection.js`
- [X] T045 [US3] Implement session lifecycle transitions for active, degraded, stopping, stopped, failed, denied, unavailable, and stale in `static/capabilities/note-detection.js`
- [X] T046 [US3] Implement stale cleanup for song change, arrangement change, provider stop, provider failure, session replacement, and late provider updates in `static/capabilities/note-detection.js`
- [X] T047 [US3] Implement native highway note-state adapter from normalized judgments to `highway.setNoteStateProvider` and clear it on stop/stale/provider replacement in `static/capabilities/note-detection.js`
- [X] T048 [US3] Add compatibility assertions for the existing highway `setNoteStateProvider`, `getNoteStateProvider`, and `getNoteState` contract used by the native adapter in `tests/js/note_detection_compat.test.js`
- [X] T049 [US3] Add consumer and shared-session usage examples to `docs/capability-recipes.md`

**Checkpoint**: User Story 3 can be validated independently with fake consumers and the highway note-state adapter.

---

## Phase 6: User Story 4 - Preserve Privacy In Detection Diagnostics (Priority: P4)

**Goal**: Diagnostics expose bounded provider, session, calibration, aggregate judgment, outcome, and bridge summaries while excluding sensitive audio, device, song, environment, provider-private, live-handle, and per-note data.

**Independent Test**: Generate diagnostics from active, failed, calibrated, and compatibility-backed sessions with sensitive-looking fixture data and confirm the contribution stays under 100 KB, redacts forbidden values, preserves required summaries, and suppresses duplicate native/legacy sessions.

### Tests for User Story 4

- [X] T050 [US4] Add diagnostics schema, required fields, retention, 100 KB limit, and at-least-five terminal outcomes tests in `tests/js/note_detection_diagnostics.test.js`
- [X] T051 [US4] Add redaction tests for raw audio, recordings, samples, waveforms, device labels, stable hardware ids, paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, and per-note judgment lists in `tests/js/note_detection_diagnostics.test.js`
- [X] T052 [P] [US4] Add compatibility bridge tests for legacy start, stop, status, calibration, note-state provider, hit/miss events, no-start authorization, and duplicate suppression in `tests/js/note_detection_compat.test.js`
- [X] T053 [P] [US4] Add Capability Inspector rendering tests for provider count, selected provider, active session, consumers, calibration status, bridge hits, recent outcomes, and forbidden data omissions in `tests/js/capability_inspector_render.test.js`

### Implementation for User Story 4

- [X] T054 [US4] Implement diagnostics snapshot assembly, trimming order, limits, required preserved fields, and `window.slopsmith.diagnostics.contribute('note-detection', ...)` integration in `static/capabilities/note-detection.js`
- [X] T055 [US4] Implement diagnostics redaction and omission rules for forbidden audio, input, song, path, command, secret, provider-private, live-handle, and per-note judgment data in `static/capabilities/note-detection.js`
- [X] T056 [US4] Implement `record-bridge-hit`, expected bridge ids, hit count bounding, superseded native session/provider attribution, and bridge outcome summaries in `static/capabilities/note-detection.js`
- [X] T057 [US4] Implement legacy highway note-state provider bridge-hit accounting without allowing bridge hits to start detection in `static/capabilities/note-detection.js`
- [X] T058 [US4] Update Capability Inspector domain rendering for `note-detection` providers, selected provider, current session, consumers, calibration, bridge hits, and recent outcomes in `plugins/capability_inspector/screen.js`
- [X] T059 [US4] Update diagnostics schema and bridge behavior documentation in `docs/capability-domains.md`
- [X] T060 [US4] Update migration/removal-gate status for `note-detection` in `docs/capability-roadmap.md`

**Checkpoint**: User Story 4 can be validated independently with diagnostics and compatibility fixtures.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final validation, documentation consistency, and cleanup across all stories.

- [X] T061 [P] Update the `[Unreleased]` section for the note-detection capability domain in `CHANGELOG.md`
- [X] T062 [P] Run syntax checks for `static/capabilities.js`, `static/capabilities/note-detection.js`, and `plugins/capability_inspector/screen.js`
- [X] T063 Run focused JS tests for `tests/js/note_detection_*.test.js` and `tests/js/capability_inspector_render.test.js`
- [X] T064 Run broader capability regression tests for `tests/js/capabilities_*.test.js`, `tests/js/audio_session_*.test.js`, `tests/js/playback_*.test.js`, and `tests/js/jobs_*.test.js`
- [X] T065 Run focused pytest diagnostics/plugin runtime checks in `tests/test_diagnostics_bundle.py`, `tests/test_diagnostics_redact.py`, `tests/test_plugin_runtime_idempotence.py`, and `tests/test_plugins.py`
- [X] T066 Run browser smoke check for console errors in `tests/browser/check-errors.spec.ts`
- [X] T067 Verify manual quickstart scenarios and record any deviations in `specs/010-note-detection-domain/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; can start immediately.
- **Foundational (Phase 2)**: Depends on Setup; blocks all user stories.
- **User Story 1 (Phase 3)**: Depends on Foundational; MVP scope.
- **User Story 2 (Phase 4)**: Depends on Foundational and uses the session/provider primitives from US1.
- **User Story 3 (Phase 5)**: Depends on Foundational and uses provider/session primitives from US1.
- **User Story 4 (Phase 6)**: Depends on Foundational and can use fake state, but full validation is strongest after US1-US3.
- **Polish (Phase 7)**: Depends on all desired user stories.

### User Story Dependencies

- **US1 Coordinate Note Detection Providers (P1)**: Start after Foundational. Delivers MVP and core provider/session/judgment path.
- **US2 Calibrate And Explain Detection Quality (P2)**: Start after Foundational; practically depends on US1 session/provider primitives but remains independently testable with fake sessions.
- **US3 Share Detection With Practice And Visualization Consumers (P3)**: Start after Foundational; depends on US1 session/provider primitives and can be tested with fake providers/consumers.
- **US4 Preserve Privacy In Detection Diagnostics (P4)**: Start after Foundational; can develop diagnostics against fake state, then integrate with US1-US3 outputs.

### Within Each User Story

- Write focused tests first and confirm they fail before implementation.
- Implement domain state/validation before public helper methods.
- Implement command outcomes before inspector/docs updates.
- Keep provider-owned detector algorithms and raw audio processing out of core.
- Complete each checkpoint before moving to the next priority when working sequentially.

---

## Parallel Opportunities

- Setup scaffolds T003-T007 can run in parallel.
- Documentation setup tasks T014-T015 can run in parallel with foundational runtime work after T008-T012 are understood.
- Test tasks within each user story can run in parallel only when marked `[P]`; same-file test batches are intentionally sequential.
- US2, US3, and US4 can be developed in parallel after US1 establishes provider/session primitives, with coordination on `static/capabilities/note-detection.js` edits.
- Documentation tasks touching `docs/capability-domains.md`, `docs/capability-recipes.md`, `docs/capability-roadmap.md`, and `docs/note-detect-tuning.md` can be split by file.

## Sequential Test Batch: User Story 1

```bash
Task: "T016 [US1] Add provider registration tests in tests/js/note_detection_domain.test.js"
Task: "T017 [US1] Add provider selection tests in tests/js/note_detection_domain.test.js"
Task: "T018 [US1] Add prompt-free inspect/list tests in tests/js/note_detection_domain.test.js"
Task: "T019 [US1] Add authorized start and judgment normalization tests in tests/js/note_detection_domain.test.js"
```

## Sequential Test Batch: User Story 2

```bash
Task: "T031 [US2] Add calibration stability tests in tests/js/note_detection_calibration.test.js"
Task: "T032 [US2] Add threshold/default tests in tests/js/note_detection_calibration.test.js"
Task: "T033 [US2] Add failure category tests in tests/js/note_detection_calibration.test.js"
```

## Sequential Test Batch: User Story 3

```bash
Task: "T039 [US3] Add consumer attach/detach tests in tests/js/note_detection_domain.test.js"
Task: "T040 [US3] Add final-consumer auto-stop tests in tests/js/note_detection_domain.test.js"
Task: "T041 [US3] Add stale cleanup tests in tests/js/note_detection_domain.test.js"

Parallel task touching a separate file:
Task: "T042 [P] [US3] Add highway adapter tests in tests/js/note_detection_compat.test.js"
```

## Sequential And Parallel Test Batch: User Story 4

```bash
Task: "T050 [US4] Add diagnostics schema/retention tests in tests/js/note_detection_diagnostics.test.js"
Task: "T051 [US4] Add diagnostics redaction tests in tests/js/note_detection_diagnostics.test.js"

Parallel tasks touching separate files:
Task: "T052 [P] [US4] Add compatibility bridge tests in tests/js/note_detection_compat.test.js"
Task: "T053 [P] [US4] Add inspector rendering tests in tests/js/capability_inspector_render.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational.
3. Complete Phase 3: US1 Coordinate Note Detection Providers.
4. Stop and validate provider registration, provider selection, prompt-free inspect, authorized start, and normalized judgments with `tests/js/note_detection_domain.test.js`.
5. Demo MVP through Capability Inspector and fake provider workflow.

### Incremental Delivery

1. Setup + Foundational -> domain shell, diagnostics shell, and harness are ready.
2. US1 -> provider coordination MVP.
3. US2 -> calibration and failure explanation.
4. US3 -> shared consumers, auto-stop, stale cleanup, highway adapter.
5. US4 -> privacy diagnostics, bridge accounting, inspector view.
6. Polish -> docs, validation, changelog, smoke.

### Parallel Team Strategy

With multiple developers:

1. Pair on Setup + Foundational to avoid runtime shape drift.
2. After US1 primitives land, split work:
   - Developer A: US2 calibration and failure categories.
   - Developer B: US3 consumer lifecycle and highway adapter.
   - Developer C: US4 diagnostics, bridge accounting, and inspector rendering.
3. Rejoin for cross-story validation and docs consistency.

---

## Independent Test Criteria Summary

- **US1**: Fake providers can register/select/start, prompt-free inspect has no side effects, and normalized live judgments reach consumers through safe note references.
- **US2**: Fake calibration samples produce stable or inconclusive summaries according to sample count and threshold rules, with safe failure categories.
- **US3**: Multiple consumers share one session, unsupported detail degrades clearly, stale updates are ignored, and final consumer detach stops detection.
- **US4**: Diagnostics stay under 100 KB, include required summaries, exclude forbidden data and per-note lists, and attribute legacy bridges without duplicate sessions.

## Suggested MVP Scope

MVP is Phase 1 + Phase 2 + Phase 3 only: enough to promote the active domain, register/select providers, start from explicit user action, inspect state safely, and deliver normalized judgments to consumers.

## Format Validation Notes

All task items use the required checklist format: `- [ ] T### [P?] [US?] Description with file path`. Setup, foundational, and polish tasks omit story labels; user story tasks include `[US1]`, `[US2]`, `[US3]`, or `[US4]`.
