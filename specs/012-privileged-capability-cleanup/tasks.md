# Tasks: Privileged Capability Cleanup

**Input**: Design documents from `/specs/012-privileged-capability-cleanup/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/privileged-capabilities.md, quickstart.md
**Tests**: Included because the feature spec and quickstart define independent validation scenarios for each story.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested independently after the shared foundation is complete.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the new source-served capability host and test harness entry points.

- [X] T001 [P] Create privileged capability VM test harness in tests/js/privileged_capabilities_test_harness.js
- [X] T002 [P] Add privileged capability host script loading after jobs in static/index.html
- [X] T003 [P] Add active privileged-capabilities domain review metadata and any missing canonical outcomes in static/capabilities.js

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the host skeleton, safe normalization primitives, diagnostics shell, and documentation baseline that all user stories depend on.

**Critical**: No user story work can begin until this phase is complete.

- [X] T004 Create core privileged capability host skeleton and owner registration in static/capabilities/privileged-capabilities.js
- [X] T005 Define surface, operation class, risk class, lifecycle state, outcome, and bridge constants in static/capabilities/privileged-capabilities.js
- [X] T006 Implement shared safe text, safe id, safe value, hashing, storage fallback, and snapshot-size helpers in static/capabilities/privileged-capabilities.js
- [X] T007 Implement diagnostics contribution shell with schema `slopsmith.privileged_capabilities.diagnostics.v1` in static/capabilities/privileged-capabilities.js
- [X] T008 [P] Document the active privileged-capabilities domain and jobs ownership boundary in docs/capability-domains.md
- [X] T009 [P] Update privileged-capabilities roadmap status and removal-gate language in docs/capability-roadmap.md
- [X] T010 [P] Add privileged-capabilities safety summary to docs/capability-safety-matrix.md

**Checkpoint**: Foundation ready; user story implementation can begin.

---

## Phase 3: User Story 1 - Inventory Privileged Capabilities (Priority: P1) MVP

**Goal**: Users and maintainers can inspect privileged surfaces, participants, operation classes, risk classes, confirmation requirements, and availability without executing privileged behavior.

**Independent Test**: Register representative valid and invalid participants, call `list-capabilities` and `inspect`, and verify safe inventory appears without provider callbacks, file writes, recording, external calls, downloads, or subprocess work.

### Tests for User Story 1

- [X] T011 [P] [US1] Add owner registration and prompt-free inventory tests in tests/js/privileged_capabilities_domain.test.js
- [X] T012 [P] [US1] Add participant declaration validation and unsafe metadata rejection tests in tests/js/privileged_capabilities_validation.test.js
- [X] T013 [P] [US1] Add backend manifest privileged inventory tests in tests/test_plugins.py

### Implementation for User Story 1

- [X] T014 [US1] Implement participant normalization and registration/update/unregistration commands in static/capabilities/privileged-capabilities.js
- [X] T015 [US1] Implement `list-capabilities` and `inspect` commands with side-effect-free behavior in static/capabilities/privileged-capabilities.js
- [X] T016 [US1] Implement participant availability, degraded/rejected metadata, and safe reason summaries in static/capabilities/privileged-capabilities.js
- [X] T017 [US1] Add safe privileged legacy surface metadata for plugin manifests and routes in plugins/__init__.py
- [X] T018 [US1] Register manifest-backed privileged participants from `/api/plugins` inventory in static/capabilities/privileged-capabilities.js
- [X] T019 [US1] Render privileged participant and surface inventory in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 1 is independently functional and testable as the MVP.

---

## Phase 4: User Story 2 - Confirm Privileged Actions Explicitly (Priority: P2)

**Goal**: Fresh privileged execution requires visible user confirmation or a matching workflow-bound continuation scope, while read-only inspection remains prompt-free.

**Independent Test**: Attempt privileged operations with no authorization, denied confirmation, valid user-action approval, expired continuation, mismatched target/risk/provider, and multiple providers; verify only approved matching operations proceed.

### Tests for User Story 2

- [X] T020 [P] [US2] Add confirmation boundary approval, denial, expiration, and mismatch tests in tests/js/privileged_capabilities_confirmation.test.js
- [X] T021 [P] [US2] Add provider selection and stored/default fallback tests in tests/js/privileged_capabilities_provider_selection.test.js
- [X] T022 [P] [US2] Add jobs handoff and safe job-link tests in tests/js/privileged_capabilities_jobs_integration.test.js

### Implementation for User Story 2

- [X] T023 [US2] Implement compatible provider selection and `select-provider` command in static/capabilities/privileged-capabilities.js
- [X] T024 [US2] Implement `request-confirmation`, `capture-approval`, `check-approval-boundary`, and confirmation outcomes in static/capabilities/privileged-capabilities.js
- [X] T025 [US2] Implement workflow-bound continuation scope creation, validation, expiration, and non-persistence in static/capabilities/privileged-capabilities.js
- [X] T026 [US2] Integrate visible user workflow confirmation helpers and workflow expiration hooks in static/app.js
- [X] T027 [US2] Implement `link-job` command and safe `jobs` summary references in static/capabilities/privileged-capabilities.js
- [X] T028 [US2] Surface confirmation status, provider-selection-required, denied, expired, and job-link states in plugins/capability_inspector/screen.js

**Checkpoint**: User Stories 1 and 2 both work independently.

---

## Phase 5: User Story 3 - Preserve Legacy Privileged Workflows During Migration (Priority: P3)

**Goal**: Known legacy privileged behavior remains visible and user-approved during migration, native records supersede equivalent legacy records, and unsupported background/unconfirmed legacy behavior is blocked and diagnosed.

**Independent Test**: Exercise legacy-only, native-only, mixed native-plus-legacy, unsupported visible user-triggered, and unsupported background behaviors; verify bridge hits, supersession, blocking, and migration gates.

### Tests for User Story 3

- [X] T029 [P] [US3] Add legacy bridge hit, supersession, and migration-gate tests in tests/js/privileged_capabilities_compat.test.js
- [X] T030 [P] [US3] Add unsupported legacy visible-vs-background policy tests in tests/js/privileged_capabilities_unsupported_legacy.test.js
- [X] T031 [P] [US3] Add backend legacy route and plugin lifecycle bridge inventory tests in tests/test_plugins.py

### Implementation for User Story 3

- [X] T032 [US3] Implement `record-bridge-hit` with diagnostics-only compatibility shim registration in static/capabilities/privileged-capabilities.js
- [X] T033 [US3] Implement native-over-legacy supersession and duplicate ownership risk tracking in static/capabilities/privileged-capabilities.js
- [X] T034 [US3] Implement unsupported legacy policy for visible user-triggered versus background/unconfirmed behavior in static/capabilities/privileged-capabilities.js
- [X] T035 [US3] Implement `migration-gates` command with native coverage, expected hits, unexpected hits, unsupported hits, and blockers in static/capabilities/privileged-capabilities.js
- [X] T036 [US3] Record privileged legacy bridge metadata for backend route fields, plugin lifecycle fields, and route loading in plugins/__init__.py
- [X] T037 [US3] Render bridge hits, unsupported legacy behavior, supersession, and migration gate status in plugins/capability_inspector/screen.js

**Checkpoint**: User Stories 1, 2, and 3 work independently and together.

---

## Phase 6: User Story 4 - Diagnose Privileged Activity Safely (Priority: P4)

**Goal**: Support tools can inspect current privileged state, confirmation decisions, failures, bridge hits, migration gates, and recent outcomes without exposing sensitive local or provider-private data.

**Independent Test**: Generate diagnostics from active, denied, failed, unavailable, compatibility-backed, unsupported, and high-volume privileged workflows; verify required summaries remain and forbidden data is absent under the 100 KB budget.

### Tests for User Story 4

- [X] T038 [P] [US4] Add privileged diagnostics schema, trimming, and critical-retention tests in tests/js/privileged_capabilities_diagnostics.test.js
- [X] T039 [P] [US4] Add privileged diagnostics redaction tests for paths, URLs, commands, recordings, payloads, and handles in tests/js/privileged_capabilities_diagnostics_redaction.test.js
- [X] T040 [P] [US4] Add backend redaction coverage for command/service/recording strings in tests/test_diagnostics_redact.py

### Implementation for User Story 4

- [X] T041 [US4] Implement full diagnostics snapshot assembly, trimming, limits, notes, and recent critical outcome retention in static/capabilities/privileged-capabilities.js
- [X] T042 [US4] Implement redaction-safe active operation, confirmation, provider selection, job link, bridge, and migration gate summaries in static/capabilities/privileged-capabilities.js
- [X] T043 [US4] Extend diagnostics redaction patterns for privileged command, service, recording, subprocess, and payload strings in lib/diagnostics_redact.py
- [X] T044 [US4] Ensure diagnostics bundle export preserves privileged client contributions without forbidden raw values in lib/diagnostics_bundle.py
- [X] T045 [US4] Render privileged diagnostics size, notes, recent failures, and redaction-safe reasons in plugins/capability_inspector/screen.js

**Checkpoint**: All user stories are independently functional and diagnostically safe.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, smoke coverage, and final validation across all user stories.

- [X] T046 [P] Add privileged-capabilities usage recipes for plugin authors in docs/capability-recipes.md
- [X] T047 [P] Add browser smoke coverage for privileged-capabilities script loading and inspector rendering in tests/browser/check-errors.spec.ts
- [X] T048 [P] Update implementation quickstart command notes after final task decisions in specs/012-privileged-capability-cleanup/quickstart.md
- [X] T049 Verify focused JavaScript test command from specs/012-privileged-capability-cleanup/quickstart.md
- [X] T050 Verify adjacent jobs and capabilities regression test command from specs/012-privileged-capability-cleanup/quickstart.md
- [X] T051 Verify focused pytest command from specs/012-privileged-capability-cleanup/quickstart.md
- [ ] T052 Verify browser smoke command from specs/012-privileged-capability-cleanup/quickstart.md
- [X] T053 Review docs and diagnostics wording for forbidden raw values in specs/012-privileged-capability-cleanup/contracts/privileged-capabilities.md
- [X] T054 [P] [US1] Add 48-participant/120-declaration inventory timing test for the 500 ms target in tests/js/privileged_capabilities_domain.test.js
- [X] T055 [P] [US2] Add confirmation prompt required-field tests for requester, provider/owner, operation, target, effects, risk, and effect categories in tests/js/privileged_capabilities_confirmation.test.js
- [X] T056 [US2] Implement required confirmation prompt field model and rendering before approval in static/app.js
- [X] T057 [P] [US2] Add plugin lifecycle action taxonomy tests for enable, disable, install, update, remove, reload, and dependency actions in tests/js/privileged_capabilities_validation.test.js
- [X] T058 [US2] Implement plugin lifecycle operation-class taxonomy and confirmation mapping in static/capabilities/privileged-capabilities.js
- [X] T059 [P] [US3] Add media import/export, recording, external-service, and subprocess bridge matrix tests in tests/js/privileged_capabilities_compat.test.js
- [X] T060 [P] [US3] Add media import/export, recording, external-service, and subprocess migration-gate smoke tests in tests/js/privileged_capabilities_unsupported_legacy.test.js
- [X] T061 [P] [US4] Add surface-specific diagnostics redaction tests for media, recording, service, and subprocess summaries in tests/js/privileged_capabilities_diagnostics_redaction.test.js
- [X] T062 [US3] Implement bridge metadata registration for media import/export, recording, external-service, and subprocess legacy surfaces in static/capabilities/privileged-capabilities.js
- [X] T063 Update validation fixture size and normal migration smoke workflow definitions in specs/012-privileged-capability-cleanup/quickstart.md
- [X] T064 Update the `[Unreleased]` section for privileged capability cleanup in CHANGELOG.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion; blocks all user stories.
- **User Story 1 (Phase 3)**: Depends on Foundational; delivers MVP inventory.
- **User Story 2 (Phase 4)**: Depends on Foundational and can be implemented after or alongside US1, but inspector display benefits from US1 inventory.
- **User Story 3 (Phase 5)**: Depends on Foundational and bridge constants; native supersession benefits from US1 participant identity.
- **User Story 4 (Phase 6)**: Depends on Foundational; final diagnostics coverage benefits from US1-US3 state.
- **Polish (Phase 7)**: Depends on desired user stories being complete.

### User Story Dependencies

- **US1 Inventory (P1)**: No dependency on other user stories after Foundational.
- **US2 Confirmation (P2)**: Uses foundational host state; independent test can register its own participants/providers.
- **US3 Legacy Migration (P3)**: Uses participant identity and bridge constants; can be tested independently with synthetic native/legacy records.
- **US4 Diagnostics (P4)**: Can start after Foundational with synthetic state, then broaden after US1-US3 are implemented.

### Within Each User Story

- Tests are listed before implementation and should fail before the corresponding implementation task begins.
- Host data normalization before public commands.
- Public commands before inspector rendering.
- Diagnostics summaries before bundle/export validation.
- Story checkpoint must pass before considering that story complete.

---

## Parallel Opportunities

- Setup tasks T001-T003 touch different files and can run in parallel.
- Documentation tasks T008-T010 can run in parallel after host constants are agreed.
- Story test files marked [P] can be authored in parallel because they touch separate files.
- Backend pytest tasks and frontend JS tests in the same story can be prepared in parallel.
- US2 confirmation tests, US3 compatibility tests, and US4 diagnostics tests can be drafted in parallel after Foundational constants exist.
- Polish documentation and browser smoke tasks T046-T048 can run in parallel.
- Analysis remediation tests T054, T055, T057, T059, T060, and T061 can run in parallel after Foundational constants exist.

---

## Parallel Example: User Story 1

```bash
Task: "Add owner registration and prompt-free inventory tests in tests/js/privileged_capabilities_domain.test.js"
Task: "Add participant declaration validation and unsafe metadata rejection tests in tests/js/privileged_capabilities_validation.test.js"
Task: "Add backend manifest privileged inventory tests in tests/test_plugins.py"
```

## Parallel Example: User Story 2

```bash
Task: "Add confirmation boundary approval, denial, expiration, and mismatch tests in tests/js/privileged_capabilities_confirmation.test.js"
Task: "Add provider selection and stored/default fallback tests in tests/js/privileged_capabilities_provider_selection.test.js"
Task: "Add jobs handoff and safe job-link tests in tests/js/privileged_capabilities_jobs_integration.test.js"
```

## Parallel Example: User Story 3

```bash
Task: "Add legacy bridge hit, supersession, and migration-gate tests in tests/js/privileged_capabilities_compat.test.js"
Task: "Add unsupported legacy visible-vs-background policy tests in tests/js/privileged_capabilities_unsupported_legacy.test.js"
Task: "Add backend legacy route and plugin lifecycle bridge inventory tests in tests/test_plugins.py"
```

## Parallel Example: User Story 4

```bash
Task: "Add privileged diagnostics schema, trimming, and critical-retention tests in tests/js/privileged_capabilities_diagnostics.test.js"
Task: "Add privileged diagnostics redaction tests for paths, URLs, commands, recordings, payloads, and handles in tests/js/privileged_capabilities_diagnostics_redaction.test.js"
Task: "Add backend redaction coverage for command/service/recording strings in tests/test_diagnostics_redact.py"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational host skeleton and constants.
3. Complete Phase 3: User Story 1 inventory commands and inspector support.
4. Stop and validate prompt-free inventory independently.
5. Demo safe participant inventory without executing privileged work.

### Incremental Delivery

1. Setup + Foundational -> core host loads safely.
2. US1 -> prompt-free privileged inventory MVP.
3. US2 -> explicit confirmation, provider selection, workflow-bound continuation, and jobs links.
4. US3 -> legacy bridge accounting, unsupported legacy policy, and removal gates.
5. US4 -> bounded redaction-safe diagnostics and support visibility.
6. Polish -> docs, smoke tests, and quickstart validation.

### Parallel Team Strategy

1. One developer builds host skeleton/constants while another prepares docs and harness.
2. After Foundational, developers can split by story: inventory, confirmation/jobs handoff, legacy migration, and diagnostics.
3. Inspector rendering should integrate after each story's host state is available.
4. Final validation should run the quickstart commands and existing adjacent `jobs`/`capabilities` regression tests.

## Notes

- [P] tasks touch different files or are independent enough to start concurrently.
- [US1]-[US4] labels map directly to the prioritized stories in spec.md.
- Compatibility bridge hits are diagnostics-only and must never grant execution approval.
- Long-running privileged work must link to `jobs` instead of duplicating job-owned lifecycle state.
- Avoid storing raw local paths, filenames, URLs with secrets, command lines, environment values, subprocess args/output, recordings, raw media, live handles, or plugin-private payloads.
- The normal validation fixture is 48 participants and 120 declarations; inventory inspection must meet the 500 ms target against that fixture.
- Normal migration smoke covers one approved workflow each for media import/export, recording, external-service, and subprocess-backed surfaces, plus backend route and plugin lifecycle bridges.
