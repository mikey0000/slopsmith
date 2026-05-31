# Tasks: Specialized UI/UX Hosts

**Input**: Design documents from `/specs/014-specialized-ui-hosts/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/specialized-ui-hosts.md, quickstart.md
**Tests**: Test tasks are included because the specification and quickstart define focused validation, smoke tests, redaction tests, accessibility tests, and migration coverage.
**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add the new host shell, load order, and test scaffold required by all stories.

- [ ] T001 [P] Create specialized UI VM harness scaffold in tests/js/ui_specialized_test_harness.js
- [ ] T002 Add ui-specialized-hosts script tag after ui-navigation in static/index.html
- [ ] T003 Add active specialized UI domain metadata and terminal outcomes in static/capabilities.js
- [ ] T004 [P] Add specialized UI host documentation placeholder in docs/capability-domains.md
- [ ] T005 [P] Add specialized UI host safety matrix placeholder rows in docs/capability-safety-matrix.md

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core host infrastructure that MUST complete before any user story can be implemented.

**CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T006 Create specialized host module skeleton in static/capabilities/ui-specialized-hosts.js
- [ ] T007 Define surface, status, outcome, bridge, migration gate, accessibility, and diagnostic schema constants in static/capabilities/ui-specialized-hosts.js
- [ ] T008 Implement safe id, safe text, safe value, timestamp, bounded history, and storage fallback helpers in static/capabilities/ui-specialized-hosts.js
- [ ] T009 Implement diagnostics redaction helpers for settings values, user text, selectors, URLs, paths, callbacks, handles, media, recordings, song filenames, and plugin payloads in static/capabilities/ui-specialized-hosts.js
- [ ] T010 Register capability owners, shared command table, events, and diagnostics contribution shell in static/capabilities/ui-specialized-hosts.js
- [ ] T011 Implement shared contribution registry, uniqueness checks, native-over-legacy supersession, and conflict policy helpers in static/capabilities/ui-specialized-hosts.js
- [ ] T012 Implement adapters to window.slopsmith.uiContributions and window.slopsmith.uiNavigation in static/capabilities/ui-specialized-hosts.js
- [ ] T013 Implement shared accessibility validation for accessible names, focus policy, close policy, and reduced-motion metadata in static/capabilities/ui-specialized-hosts.js
- [ ] T014 Add app integration helpers for specialized host lookup, safe unavailable UI state, current context snapshots, and plugin hydration hooks in static/app.js
- [ ] T015 Add Capability Inspector specialized-host panel shell in plugins/capability_inspector/screen.js
- [ ] T016 [P] Add foundational owner/list/inspect/250 ms timing tests using the SC-001 fixture from quickstart.md in tests/js/ui_specialized_foundation.test.js

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel.

---

## Phase 3: User Story 1 - Register Settings Panels Safely (Priority: P1) MVP

**Goal**: Plugins can declare settings panels with safe metadata, visibility, lifecycle, backup/import summary, compatibility records, and redaction-safe inspection without exposing setting values.

**Independent Test**: Register valid, invalid, disabled, legacy-backed, and native settings panel declarations; inspect settings state; open settings; verify deterministic placement, unavailable states, compatibility bridges, and redaction-safe diagnostics without reading or changing plugin-owned values.

### Tests for User Story 1

- [ ] T017 [P] [US1] Add settings panel registration and validation tests in tests/js/ui_specialized_settings.test.js
- [ ] T018 [P] [US1] Add settings legacy bridge and native supersession tests in tests/js/ui_specialized_settings.test.js
- [ ] T019 [P] [US1] Add settings value redaction and backup/import summary tests in tests/js/ui_specialized_settings.test.js

### Implementation for User Story 1

- [ ] T020 [US1] Implement settings-panel surface handlers for register, update, unregister, enable, disable, list, inspect, lifecycle, and set-enabled compatibility in static/capabilities/ui-specialized-hosts.js
- [ ] T021 [US1] Implement settings metadata validation for panel identity, label, region, visibility, lifecycle, backup/import summary, redaction class, and availability in static/capabilities/ui-specialized-hosts.js
- [ ] T022 [US1] Integrate legacy manifest settings and settings panel compatibility bridge records during plugin hydration in static/app.js
- [ ] T023 [US1] Integrate native settings panel summaries into Settings screen rendering without reading plugin-owned values in static/app.js
- [ ] T024 [US1] Render settings panel state, backup/import summaries, bridge hits, and unavailable reasons in plugins/capability_inspector/screen.js
- [ ] T025 [US1] Add plugin author settings panel recipe in docs/capability-recipes.md

**Checkpoint**: User Story 1 is independently testable as the MVP settings host.

---

## Phase 4: User Story 2 - Coordinate Player Controls, Panels, Overlays, And Commands (Priority: P2)

**Goal**: Player controls, panels, overlays, shortcuts, and command entries register through managed host surfaces with deterministic ordering, conflict handling, cleanup, accessibility behavior, command help metadata, and delegated work summaries.

**Independent Test**: Register overlapping controls, panels, overlays, shortcuts, and commands; switch app/player contexts; start and stop playback; verify ordering, lifecycle cleanup, focus restore, escape/close behavior, reduced-motion-safe overlays, shortcut conflict winners, command delegation, and diagnostics.

### Tests for User Story 2

- [ ] T026 [P] [US2] Add player control, panel, and overlay lifecycle/conflict tests in tests/js/ui_specialized_player.test.js
- [ ] T027 [P] [US2] Add keyboard shortcut and command scope/conflict/help metadata tests in tests/js/ui_specialized_commands.test.js
- [ ] T028 [P] [US2] Add accessibility validation tests for names, focus restore, escape close, and reduced-motion overlays in tests/js/ui_specialized_accessibility.test.js
- [ ] T029 [P] [US2] Add command delegation outcome tests for jobs and privileged-capabilities summaries in tests/js/ui_specialized_commands.test.js

### Implementation for User Story 2

- [ ] T030 [US2] Implement player-control, player-panel, and player-overlay surface handlers for register, update, unregister, enable, disable, list, inspect, lifecycle, and conflict state in static/capabilities/ui-specialized-hosts.js
- [ ] T031 [US2] Implement keyboard-shortcut and command surface handlers for register, update, unregister, enable, disable, list, inspect, scope, active context, priority, help metadata, conflict state, and user-action dispatch that delegates privileged or long-running command work to existing jobs or privileged-capabilities hosts in static/capabilities/ui-specialized-hosts.js
- [ ] T032 [US2] Implement player context visibility, lifecycle teardown, focus restore, escape/close, hit-testing, z-order, and reduced-motion policy decisions in static/capabilities/ui-specialized-hosts.js
- [ ] T033 [US2] Integrate player control and command placement with player controls in static/app.js
- [ ] T034 [US2] Integrate mixer/fader player-control compatibility bridge records in static/audio-mixer.js
- [ ] T035 [US2] Integrate player panel and overlay visibility/context bridge records with player lifecycle in static/app.js
- [ ] T036 [US2] Integrate overlay renderer compatibility and highway visibility summaries without exposing renderer handles in static/highway.js
- [ ] T037 [US2] Integrate legacy window.registerShortcut and panel-scoped shortcut helpers with native shortcut records in static/app.js
- [ ] T038 [US2] Render player controls, panels, overlays, shortcuts, commands, conflicts, accessibility violations, and delegated outcomes in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 2 is independently testable with managed player and command UX surfaces.

---

## Phase 5: User Story 3 - Manage Visualization UX (Priority: P3)

**Goal**: Visualization provider picker entries, auto-match decisions, per-context selection, failure fallback, and legacy provider globals become inspectable and migration-aware without exposing renderer internals.

**Independent Test**: Register native and legacy visualization providers; inspect picker state; evaluate auto-match for representative arrangements; select providers per context; force provider failure; verify fallback, compatibility bridge reporting, and diagnostics.

### Tests for User Story 3

- [ ] T039 [P] [US3] Add visualization provider registration and picker inspection tests in tests/js/ui_specialized_visualization.test.js
- [ ] T040 [P] [US3] Add visualization auto-match ordering and per-context selection tests in tests/js/ui_specialized_visualization.test.js
- [ ] T041 [P] [US3] Add visualization failure fallback and legacy global bridge tests in tests/js/ui_specialized_visualization.test.js

### Implementation for User Story 3

- [ ] T042 [US3] Implement visualization provider surface handlers for register, update, unregister, enable, disable, list, inspect, manual eligibility, auto-match summary, current selection, fallback state, context availability, and failure outcomes in static/capabilities/ui-specialized-hosts.js
- [ ] T043 [US3] Integrate visualization picker option records, selection state, and auto-match decisions with player UI in static/app.js
- [ ] T044 [US3] Integrate legacy type visualization and window.slopsmithViz_* compatibility bridge records in static/app.js
- [ ] T045 [US3] Implement safe fallback/revert outcome recording for failed, unavailable, or incompatible visualization providers in static/capabilities/ui-specialized-hosts.js
- [ ] T046 [US3] Render visualization providers, picker state, auto-match decisions, fallback outcomes, and legacy bridges in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 3 is independently testable with managed visualization UX state.

---

## Phase 6: User Story 4 - Host Guided And Library Actions (Priority: P4)

**Goal**: Guided tours and library actions register through managed host surfaces with applicability, target availability, user-action start requirements, cleanup behavior, stale handling, compatibility records, and safe action outcomes.

**Independent Test**: Register tours and library actions with different applicability rules, target availability, enabled states, and legacy paths; inspect state; start a tour from user action; trigger library actions; verify no auto-start, cleanup, stale handling, delegated outcomes, and diagnostics.

### Tests for User Story 4

- [ ] T047 [P] [US4] Add guided tour eligibility, target availability, user-action start, and no auto-start tests in tests/js/ui_specialized_guided_library.test.js
- [ ] T048 [P] [US4] Add library action applicability, stale row, delegated outcome, and user-action tests in tests/js/ui_specialized_guided_library.test.js
- [ ] T049 [P] [US4] Add legacy tour and library injection bridge tests in tests/js/ui_specialized_guided_library.test.js

### Implementation for User Story 4

- [ ] T050 [US4] Implement tour surface handlers for register, update, unregister, enable, disable, list, inspect, eligibility, target availability, active state, cleanup policy, compatibility status, and safe stop/failure outcomes in static/capabilities/ui-specialized-hosts.js
- [ ] T051 [US4] Implement library-action surface handlers for register, update, unregister, enable, disable, list, inspect, applicability, placement, stale checks, delegated capability summary, safe outcomes, and user-action dispatch that delegates privileged or long-running action work to existing jobs or privileged-capabilities hosts in static/capabilities/ui-specialized-hosts.js
- [ ] T052 [US4] Integrate tour registration, target checks, user-action starts, stop-on-navigation, and legacy tour bridge records in static/tour-engine.js
- [ ] T053 [US4] Integrate library action placement, applicability checks, stale row handling, and legacy injection bridge records in static/app.js
- [ ] T054 [US4] Render tour eligibility, target availability, no-auto-start state, library action applicability, delegated outcomes, and bridges in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 4 is independently testable with managed guided and library action surfaces.

---

## Phase 7: User Story 5 - Diagnose And Gate UI/UX Migration (Priority: P5)

**Goal**: Maintainers can inspect specialized UI/UX migration readiness, bridge hits, conflicts, active failures, accessibility violations, and redaction-safe bounded diagnostics across all included surfaces.

**Independent Test**: Produce diagnostics from active, disabled, failed, conflicting, legacy-backed, inaccessible, and unsupported contributions across all included surfaces and verify required summaries remain present while forbidden values are absent and snapshots remain under 100 KB.

### Tests for User Story 5

- [ ] T055 [P] [US5] Add diagnostics schema, size trimming, critical retention, and redaction tests in tests/js/ui_specialized_diagnostics.test.js
- [ ] T056 [P] [US5] Add migration gate tests for native coverage, expected bridges, unexpected hits, duplicate ownership, unsupported behavior, conflicts, and blockers in tests/js/ui_specialized_diagnostics.test.js
- [ ] T057 [P] [US5] Add Capability Inspector rendering tests for specialized host diagnostics in tests/js/capability_inspector_render.test.js
- [ ] T058 [P] [US5] Add browser smoke coverage for settings, player surfaces, visualization, tours, library actions, accessibility, and diagnostics export in tests/browser/check-errors.spec.ts

### Implementation for User Story 5

- [ ] T059 [US5] Implement diagnostics snapshot assembly, schema slopsmith.specialized_ui_hosts.diagnostics.v1, and browser diagnostics contribution in static/capabilities/ui-specialized-hosts.js
- [ ] T060 [US5] Implement diagnostics trimming that preserves current visible state, active failures, active conflicts, active bridges, blocked gates, and five critical outcomes per surface group in static/capabilities/ui-specialized-hosts.js
- [ ] T061 [US5] Implement migration gate summaries for native coverage, expected bridges, unexpected hits, duplicate ownership, unsupported behavior, conflicts, and unresolved blockers in static/capabilities/ui-specialized-hosts.js
- [ ] T062 [US5] Implement redaction-safe recent outcomes and accessibility violation summaries in static/capabilities/ui-specialized-hosts.js
- [ ] T063 [US5] Render specialized host support panel with surfaces, conflicts, bridges, gates, accessibility, redaction notes, and recent outcomes in plugins/capability_inspector/screen.js
- [ ] T064 [US5] Update docs for active specialized UI/UX domains in docs/capability-domains.md
- [ ] T065 [US5] Update safety and ownership rows for specialized UI/UX domains in docs/capability-safety-matrix.md
- [ ] T066 [US5] Update roadmap migration status and removal gates in docs/capability-roadmap.md
- [ ] T067 [US5] Add plugin author recipes for settings, player controls, panels, overlays, shortcuts, commands, visualization, tours, and library actions in docs/capability-recipes.md

**Checkpoint**: User Story 5 is independently testable with diagnostics and migration readiness support.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Cross-story validation, documentation, and release notes.

- [ ] T068 [P] Update quickstart validation notes after implementation decisions in specs/014-specialized-ui-hosts/quickstart.md
- [ ] T069 [P] Update [Unreleased] changelog entry for specialized UI/UX hosts in CHANGELOG.md
- [ ] T070 Run focused JavaScript validation `node --test tests/js/ui_specialized_*.test.js` from specs/014-specialized-ui-hosts/quickstart.md
- [ ] T071 Run adjacent capability validation `node --test tests/js/ui_contributions_*.test.js tests/js/ui_navigation_*.test.js tests/js/capabilities_*.test.js` from specs/014-specialized-ui-hosts/quickstart.md
- [ ] T072 Run syntax checks for static/capabilities/ui-specialized-hosts.js, static/app.js, and plugins/capability_inspector/screen.js from specs/014-specialized-ui-hosts/quickstart.md
- [ ] T073 Run browser smoke `npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts` from specs/014-specialized-ui-hosts/quickstart.md
- [ ] T074 Run focused backend validation `uv run pytest tests/test_plugins.py tests/test_settings_export.py tests/test_settings_api.py -q` only if backend plugin inventory, settings export/import endpoints, or plugin manifest output changed in specs/014-specialized-ui-hosts/quickstart.md
- [ ] T075 Review docs and contracts for raw selectors, callback details, live handles, user text, settings values, local paths, private URLs, media buffers, recordings, song filenames, and plugin-private payloads in specs/014-specialized-ui-hosts/contracts/specialized-ui-hosts.md
- [ ] T076 Validate all task checkboxes, IDs, story labels, and file paths in specs/014-specialized-ui-hosts/tasks.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 Setup**: No dependencies; can start immediately.
- **Phase 2 Foundational**: Depends on Phase 1; blocks all user stories.
- **Phase 3 US1 Settings Panels**: Depends on Phase 2; MVP scope.
- **Phase 4 US2 Player/Commands**: Depends on Phase 2; can run in parallel with US1 after foundation.
- **Phase 5 US3 Visualization UX**: Depends on Phase 2; can run in parallel after foundation.
- **Phase 6 US4 Guided/Library Actions**: Depends on Phase 2; can run in parallel after foundation.
- **Phase 7 US5 Diagnostics/Gates**: Depends on core host behavior from Phase 2 and benefits from at least one implemented surface; final support coverage depends on US1-US4.
- **Phase 8 Polish**: Depends on desired user stories being complete.

### User Story Dependencies

- **US1 (P1)**: Independent after Phase 2 and is the suggested MVP.
- **US2 (P2)**: Independent after Phase 2; shares host helpers only.
- **US3 (P3)**: Independent after Phase 2; depends on player context adapters but not on US1.
- **US4 (P4)**: Independent after Phase 2; depends on navigation context adapters but not on US1-US3.
- **US5 (P5)**: Cross-cutting support story; can begin after Phase 2 with stub data, then complete after US1-US4 provide real surface records.

### Within Each User Story

- Tests should be added before implementation tasks for that story.
- Host surface handlers should be implemented before app integration for the same surface.
- App integration should be completed before Capability Inspector rendering for that story.
- Story checkpoint validation should pass before moving to the next priority story in a sequential workflow.

## Parallel Opportunities

- Setup documentation placeholders T004-T005 can run in parallel with test harness T001.
- Foundational test T016 can run in parallel with app/inspector shell tasks T014-T015 after host constants exist.
- US1 tests T017-T019 can run in parallel because they target independent cases in the same test file before implementation.
- US2 tests T026-T029 can run in parallel across player, command, and accessibility files.
- US3 tests T039-T041 can run in parallel because they cover separate visualization behavior slices.
- US4 tests T047-T049 can run in parallel because tour, library action, and legacy bridge cases are independent.
- US5 tests T055-T058 can run in parallel across diagnostics, inspector, and browser smoke files.
- Documentation tasks T064-T067 and polish docs T068-T069 can run in parallel once implementation behavior is settled.

## Parallel Example: User Story 1

```bash
Task: "Add settings panel registration and validation tests in tests/js/ui_specialized_settings.test.js"
Task: "Add settings legacy bridge and native supersession tests in tests/js/ui_specialized_settings.test.js"
Task: "Add settings value redaction and backup/import summary tests in tests/js/ui_specialized_settings.test.js"
```

## Parallel Example: User Story 2

```bash
Task: "Add player control, panel, and overlay lifecycle/conflict tests in tests/js/ui_specialized_player.test.js"
Task: "Add keyboard shortcut and command scope/conflict/help metadata tests in tests/js/ui_specialized_commands.test.js"
Task: "Add accessibility validation tests for names, focus restore, escape close, and reduced-motion overlays in tests/js/ui_specialized_accessibility.test.js"
Task: "Add command delegation outcome tests for jobs and privileged-capabilities summaries in tests/js/ui_specialized_commands.test.js"
```

## Parallel Example: User Story 5

```bash
Task: "Add diagnostics schema, size trimming, critical retention, and redaction tests in tests/js/ui_specialized_diagnostics.test.js"
Task: "Add migration gate tests for native coverage, expected bridges, unexpected hits, duplicate ownership, unsupported behavior, conflicts, and blockers in tests/js/ui_specialized_diagnostics.test.js"
Task: "Add Capability Inspector rendering tests for specialized host diagnostics in tests/js/capability_inspector_render.test.js"
Task: "Add browser smoke coverage for settings, player surfaces, visualization, tours, library actions, accessibility, and diagnostics export in tests/browser/check-errors.spec.ts"
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 setup.
2. Complete Phase 2 foundational host infrastructure.
3. Complete Phase 3 settings panel host.
4. Stop and validate US1 independently with `node --test tests/js/ui_specialized_settings.test.js` plus focused smoke of the Settings screen.
5. Demo settings panel registration, legacy bridge records, backup/import summaries, and redaction-safe inspection.

### Incremental Delivery

1. Deliver Setup + Foundational host skeleton.
2. Deliver US1 settings panels as MVP.
3. Deliver US2 player controls/panels/overlays/shortcuts/commands.
4. Deliver US3 visualization UX.
5. Deliver US4 guided tours and library actions.
6. Deliver US5 diagnostics/gates once real records exist across included surfaces.
7. Run Phase 8 validation and update docs/changelog.

### Parallel Team Strategy

After Phase 2, split by surface area:

1. Developer A: US1 settings panels.
2. Developer B: US2 player surfaces and commands.
3. Developer C: US3 visualization UX.
4. Developer D: US4 tours/library actions.
5. Developer E: US5 diagnostics/gates and inspector support, integrating records as each surface lands.

## Notes

- `[P]` tasks are parallelizable when they touch different files or independent sections with no dependency on incomplete tasks.
- `[US#]` labels map tasks to specific user stories from spec.md.
- Every story is independently testable after Phase 2, but US5 reaches full value after US1-US4 emit real surface records.
- Avoid adding a frontend framework, TypeScript, bundler, browser URL routing, new auth/account model, or second privileged execution policy system.
- Preserve existing legacy UI behavior during migration whenever it can be safely attributed and does not conflict with a native record.
- Keep diagnostics redaction-first and bounded under 100 KB.
