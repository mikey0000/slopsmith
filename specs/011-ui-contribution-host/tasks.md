# Tasks: UI Contribution Host

**Input**: Design documents from `/specs/011-ui-contribution-host/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-contributions.md, quickstart.md

**Tests**: Included because the specification defines mandatory user scenarios, independent tests, and measurable success criteria for registration, lifecycle, compatibility, diagnostics, and smoke behavior.

**Organization**: Tasks are grouped by user story so each story can be implemented and validated independently after the shared foundation is complete.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel because it touches different files or independent sections after prerequisites are met
- **[Story]**: User story label from spec.md (`US1`, `US2`, `US3`, `US4`)
- Every task includes at least one exact repository path

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the host module, load point, and focused test scaffolds without changing behavior yet.

- [X] T001 Create the UI contribution host module scaffold with an idempotent IIFE and namespace guard in `static/capabilities/ui-contributions.js`
- [X] T002 Load `static/capabilities/ui-contributions.js` after `static/capabilities.js` and before plugin hydration scripts in `static/index.html`
- [X] T003 [P] Create a reusable VM/browser-like host test harness in `tests/js/ui_contributions_test_harness.js`
- [X] T004 [P] Create registration and command test scaffold in `tests/js/ui_contributions_domain.test.js`
- [X] T005 [P] Create lifecycle and placement test scaffold in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T006 [P] Create compatibility bridge test scaffold in `tests/js/ui_contributions_compat.test.js`
- [X] T007 [P] Create diagnostics and redaction test scaffold in `tests/js/ui_contributions_diagnostics.test.js`
- [X] T008 [P] Add the planned `ui.contributions` active-domain documentation placeholder in `docs/capability-domains.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Implement shared primitives required before any user story can safely register, place, bridge, or diagnose contributions.

**Critical**: No user story work should begin until this phase is complete.

- [X] T009 Define supported surfaces, default regions, lifecycle states, bridge statuses, outcome statuses, and diagnostic schema constants in `static/capabilities/ui-contributions.js`
- [X] T010 Implement bounded safe string, id, enum, array, priority, and plain-object normalization helpers in `static/capabilities/ui-contributions.js`
- [X] T011 Implement redaction helpers that omit settings values, secrets, local paths, selectors beyond safe identifiers, callbacks, DOM handles, and plugin-private payloads in `static/capabilities/ui-contributions.js`
- [X] T012 Implement in-memory maps for contributions, regions, conflict groups, compatibility bridges, recent outcomes, and user enablement state in `static/capabilities/ui-contributions.js`
- [X] T013 Implement a `localStorage` adapter with in-memory fallback for contribution enablement and ordering preferences in `static/capabilities/ui-contributions.js`
- [X] T014 Implement event emission helpers for `ui-contributions:*` lifecycle and diagnostics events in `static/capabilities/ui-contributions.js`
- [X] T015 Register the core `ui.contributions` owner and command placeholders with `window.slopsmith.capabilities.registerOwner` in `static/capabilities/ui-contributions.js`
- [X] T016 Expose the native browser namespace `window.slopsmith.uiContributions` with prompt-free command wrapper methods in `static/capabilities/ui-contributions.js`
- [X] T017 Register the `ui.contributions` domain with the capability runtime reserved/active domain metadata in `static/capabilities.js`
- [X] T018 Update `tests/js/capabilities_manifest_runtime.test.js` expectations for the active `ui.contributions` runtime participant
- [X] T019 Verify the new host and runtime metadata load in the harness by adding a smoke assertion in `tests/js/ui_contributions_domain.test.js`

**Checkpoint**: Foundation ready. The host loads, owns the active capability domain, and exposes safe no-op command surfaces.

---

## Phase 3: User Story 1 - Register UI Contributions (Priority: P1) MVP

**Goal**: Plugins can register, update, unregister, enable, disable, list, and inspect safe UI contribution records for every supported surface.

**Independent Test**: Register valid and invalid contributions for all supported surfaces through the host command surface, inspect host state, and verify stable identity plus safe rejection/degradation reasons without rendering UI.

### Tests for User Story 1

- [X] T020 [US1] Add host command tests for valid `register-contribution`, `list-contributions`, `inspect`, `unregister-contribution`, `set-contribution-enabled`, and 250 ms inspection latency flows in `tests/js/ui_contributions_domain.test.js`
- [X] T021 [US1] Add validation tests for missing ids, unknown surfaces, unknown regions, unsafe metadata, duplicate ids across surfaces, and malformed ordering data in `tests/js/ui_contributions_domain.test.js`
- [X] T022 [US1] Add per-surface registration fixture tests for navigation, plugin-screen, settings-panel, player-control, player-panel, player-overlay, shortcut, and tour metadata in `tests/js/ui_contributions_domain.test.js`

### Implementation for User Story 1

- [X] T023 [US1] Implement contribution payload normalization and validation for common fields and surface-specific metadata in `static/capabilities/ui-contributions.js`
- [X] T024 [US1] Implement `register-contribution` create/update behavior with per-plugin global contribution id uniqueness in `static/capabilities/ui-contributions.js`
- [X] T025 [US1] Implement `unregister-contribution` behavior that records final lifecycle outcomes without rendering side effects in `static/capabilities/ui-contributions.js`
- [X] T026 [US1] Implement `set-contribution-enabled` behavior with storage fallback and safe outcome reasons in `static/capabilities/ui-contributions.js`
- [X] T027 [US1] Implement prompt-free `list-contributions` filtering by plugin, surface, region, status, and compatibility mode in `static/capabilities/ui-contributions.js`
- [X] T028 [US1] Implement prompt-free `inspect` for full snapshots, surfaces, regions, and individual contributions in `static/capabilities/ui-contributions.js`
- [X] T029 [US1] Emit registered, updated, unregistered, disabled, degraded, and diagnostics-trimmed events from command handlers in `static/capabilities/ui-contributions.js`
- [X] T030 [US1] Add native namespace API aliases for plugin authors to call register, unregister, list, inspect, and setEnabled in `static/capabilities/ui-contributions.js`
- [X] T031 [US1] Update registration recipes for all supported surfaces in `docs/capability-recipes.md`

**Checkpoint**: User Story 1 is independently testable with command-level registration and inspection only.

---

## Phase 4: User Story 2 - Place And Manage Contributions Predictably (Priority: P2)

**Goal**: Registered contributions are ordered, mounted, shown, hidden, focused, disabled, degraded, and torn down deterministically across app screens, player state, shortcuts, panels, overlays, and tours.

**Independent Test**: Register overlapping contributions, switch app/player contexts, rehydrate plugin scripts, and verify stable ordering, no duplicate mounts, user-action-only tours, cleanup, and conflict outcomes.

### Tests for User Story 2

- [X] T032 [US2] Add deterministic ordering, before/after constraint, cycle fallback, and priority tie-break tests in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T033 [US2] Add conflict winner and degraded-loser tests for shared regions, shortcut scopes, overlay layers, and placement targets in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T034 [US2] Add lifecycle tests for pending, mounted, visible, hidden, disabled, failed, stale, superseded, and unmounted transitions in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T035 [US2] Add repeated hydration tests proving one active record and no duplicate mount handles for ten re-registrations in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T036 [US2] Add shortcut cleanup and help-metadata tests for active context and panel-scoped shortcuts in `tests/js/ui_contributions_lifecycle.test.js`
- [X] T037 [US2] Add tour eligibility tests proving tours list as available but do not start without explicit user action in `tests/js/tour_engine.test.js`

### Implementation for User Story 2

- [X] T038 [US2] Implement deterministic placement sorting by region, priority, acyclic before/after constraints, and stable tie-break in `static/capabilities/ui-contributions.js`
- [X] T039 [US2] Implement conflict-group evaluation and winner/loser lifecycle updates in `static/capabilities/ui-contributions.js`
- [X] T040 [US2] Implement mount, unmount, show, hide, focus, blur, stale, failed, and teardown lifecycle helpers in `static/capabilities/ui-contributions.js`
- [X] T041 [US2] Implement duplicate re-registration suppression that updates existing mount handles and listener cleanup records in `static/capabilities/ui-contributions.js`
- [X] T042 [US2] Add app screen and player-state adapter hooks that notify contribution visibility changes from `showScreen`, player start/stop, and settings/player navigation in `static/app.js`
- [X] T043 [US2] Route navigation, plugin-screen, and settings-panel placement through the host while preserving existing rendered DOM structure in `static/app.js`
- [X] T044 [US2] Route player-control placement and disabled state through host regions without changing existing control bar layout in `static/app.js`
- [X] T045 [US2] Route player-panel and player-overlay visibility, z-order intent, and teardown through host lifecycle helpers in `static/app.js`
- [X] T046 [US2] Route shortcut registration, conflict detection, active context, panel scope, help metadata, and cleanup through host lifecycle helpers in `static/app.js`
- [X] T047 [US2] Route guided tour eligibility, target availability, explicit user-action start, stop, and cleanup through host lifecycle helpers in `static/tour-engine.js`
- [X] T048 [US2] Add shared CSS classes for disabled, degraded, unavailable, and failed contribution affordances in mounted app surfaces in `static/style.css`

**Checkpoint**: User Story 2 is independently testable by driving contexts and mounted UI behavior with native registrations.

---

## Phase 5: User Story 3 - Preserve Legacy UI During Migration (Priority: P3)

**Goal**: Existing known legacy UI entry points continue to work while compatibility records explain bridge usage, native supersedence, duplicate suppression, and removal readiness.

**Independent Test**: Load legacy manifest fields and explicit legacy globals alongside native contributions, verify visible UI is not duplicated, and confirm bridge hits remain diagnostics-only.

### Tests for User Story 3

- [X] T049 [US3] Add compatibility tests for manifest `nav`, `screen`, and `settings.html` bridge registration and bridge-hit accounting in `tests/js/ui_contributions_compat.test.js`
- [X] T050 [US3] Add compatibility tests for legacy shortcut globals and panel-scoped shortcut helpers in `tests/js/ui_contributions_compat.test.js`
- [X] T051 [US3] Add compatibility tests for tour registration, tour start/listing entry points, and user-action attribution in `tests/js/ui_contributions_compat.test.js`
- [X] T052 [US3] Add compatibility tests for known player control, player panel, and player overlay bridge records in `tests/js/ui_contributions_compat.test.js`
- [X] T053 [US3] Add native-supersedes-legacy tests for shared logical keys and no duplicate visible nav, screen, settings, shortcut, panel, overlay, or tour UI in `tests/js/ui_contributions_compat.test.js`
- [X] T054 [US3] Add unsupported direct DOM mutation diagnostic tests that do not model arbitrary mutation as managed UI in `tests/js/ui_contributions_compat.test.js`

### Implementation for User Story 3

- [X] T055 [US3] Implement compatibility bridge registration, hit counting, superseded status, expected status, unsupported status, and removal-gate fields in `static/capabilities/ui-contributions.js`
- [X] T056 [US3] Translate legacy plugin manifest `nav`, `screen`, and settings panel metadata into compatibility-backed contributions during plugin hydration in `static/app.js`
- [X] T057 [US3] Mark native contributions as visible owners when they share a logical key with compatibility-backed manifest contributions in `static/capabilities/ui-contributions.js`
- [X] T058 [US3] Wrap legacy shortcut globals with bridge-hit recording while preserving `window.registerShortcut`, `window.unregisterShortcut`, `window.createShortcutPanel`, and `window.setActiveShortcutPanel` behavior in `static/app.js`
- [X] T059 [US3] Record tour bridge hits for legacy `window.slopsmithTour.register`, menu listing, and explicit start entry points in `static/tour-engine.js`
- [X] T060 [US3] Record known player-control, player-panel, and player-overlay bridge hits at migrated core-owned integration points in `static/app.js`
- [X] T061 [US3] Implement migration gate summaries for each covered legacy surface in `static/capabilities/ui-contributions.js`
- [X] T062 [US3] Update compatibility bridge inventory and removal gates for UI surfaces in `docs/capability-roadmap.md`
- [X] T063 [US3] Update legacy-to-native UI contribution migration notes in `docs/capability-domains.md`

**Checkpoint**: User Story 3 is independently testable with legacy-only, native-only, and mixed native-plus-legacy fixtures.

---

## Phase 6: User Story 4 - Diagnose Contribution State Safely (Priority: P4)

**Goal**: Users and maintainers can inspect contribution state, placement decisions, conflicts, bridge hits, lifecycle outcomes, and failures without exposing private values or oversized payloads.

**Independent Test**: Generate diagnostics from active, disabled, conflicting, legacy-backed, and failed contributions and verify required summaries remain while forbidden data is absent.

### Tests for User Story 4

- [X] T064 [US4] Add diagnostics snapshot tests for contribution summaries, surfaces, regions, conflicts, bridges, lifecycle states, and recent outcomes in `tests/js/ui_contributions_diagnostics.test.js`
- [X] T065 [US4] Add redaction tests for settings values, secrets, local paths, raw selectors beyond safe identifiers, DOM handles, callback details, and plugin-private payloads in `tests/js/ui_contributions_diagnostics.test.js`
- [X] T066 [US4] Add 64 KB trimming tests that preserve current contributions, active conflicts, active bridges, and five critical outcomes in `tests/js/ui_contributions_diagnostics.test.js`
- [X] T067 [US4] Add Capability Inspector rendering tests for the `ui.contributions` domain, contribution counts, bridge hits, conflicts, and migration gates in `tests/js/capability_inspector_render.test.js`

### Implementation for User Story 4

- [X] T068 [US4] Implement `snapshotDiagnostics` for schema `slopsmith.ui_contributions.diagnostics.v1` in `static/capabilities/ui-contributions.js`
- [X] T069 [US4] Implement diagnostics trimming that preserves required current state and critical outcomes under 64 KB in `static/capabilities/ui-contributions.js`
- [X] T070 [US4] Register UI contribution diagnostics with the core capability diagnostics snapshot in `static/capabilities.js`
- [X] T071 [US4] Add `ui.contributions` domain rendering, summary cards, participant graph support, bridge rows, conflict rows, and migration gate rows in `plugins/capability_inspector/screen.js`
- [X] T072 [US4] Add safe user-facing failure state labels and app-surface status descriptors for unavailable, disabled, stale, failed, unsupported, duplicate, superseded, and conflict cases in `static/capabilities/ui-contributions.js`
- [X] T073 [US4] Document diagnostics schema, redaction exclusions, size policy, and support workflow in `docs/capability-domains.md`

**Checkpoint**: User Story 4 is independently testable by inspecting redaction-safe diagnostics without mounting additional UI.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, validation, smoke testing, and cleanup across the completed feature.

- [X] T074 [P] Update the UI/UX migration path to show `ui.contributions` as the active substrate delivered by this slice in `docs/capability-roadmap.md`
- [X] T075 [P] Add `ui.contributions` safety classification, owner kind, redaction rules, and compatibility bridges in `docs/capability-safety-matrix.md`
- [X] T076 [P] Add plugin-author examples for native navigation, screen, settings-panel metadata, player-control, player-panel, shortcut, overlay, and tour contributions in `docs/capability-recipes.md`
- [X] T077 [P] Update the `[Unreleased]` section for UI contribution host work in `CHANGELOG.md`
- [X] T078 Run syntax checks for `static/capabilities.js`, `static/capabilities/ui-contributions.js`, `static/app.js`, `static/tour-engine.js`, and `plugins/capability_inspector/screen.js`
- [X] T079 Run focused Node tests for UI contribution host behavior in `tests/js/ui_contributions_domain.test.js`, `tests/js/ui_contributions_lifecycle.test.js`, `tests/js/ui_contributions_compat.test.js`, and `tests/js/ui_contributions_diagnostics.test.js`
- [X] T080 Run capability regression tests for runtime and inspector behavior in `tests/js/capabilities_manifest_runtime.test.js` and `tests/js/capability_inspector_render.test.js`
- [X] T081 Run guided tour regression tests in `tests/js/tour_engine.test.js`
- [ ] T082 Run browser smoke tests for app load and console/user-visible errors in `tests/browser/check-errors.spec.ts`
- [ ] T083 Run broader browser checks for navigation and shortcuts in `tests/browser/basic-load.spec.ts` and `tests/browser/keyboard-shortcuts.spec.ts`
- [ ] T084 Validate task quickstart commands and manual smoke checklist results in `specs/011-ui-contribution-host/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1: Setup** has no prerequisites and can start immediately.
- **Phase 2: Foundational** depends on Phase 1 and blocks all user stories.
- **Phase 3: User Story 1** depends on Phase 2 and is the MVP.
- **Phase 4: User Story 2** depends on Phase 2 and can use native registration from US1 when delivered sequentially.
- **Phase 5: User Story 3** depends on Phase 2 and benefits from US1 logical-key handling, but can be tested with compatibility-only fixtures.
- **Phase 6: User Story 4** depends on Phase 2 and can be developed in parallel with US2/US3 after the shared diagnostic state exists.
- **Phase 7: Polish** depends on whichever stories are included in the delivery increment.

### User Story Dependencies

- **US1 (P1) Register UI Contributions**: Start after Phase 2. No dependency on other stories. Suggested MVP.
- **US2 (P2) Place And Manage Contributions Predictably**: Start after Phase 2. Uses registered records and can be delivered after US1 for lowest risk.
- **US3 (P3) Preserve Legacy UI During Migration**: Start after Phase 2. Native supersedence paths depend on US1 logical keys; compatibility-only bridge tests can proceed independently.
- **US4 (P4) Diagnose Contribution State Safely**: Start after Phase 2. Best delivered after each preceding story has state to expose, but diagnostics tests can be developed with direct fixtures.

### Within Each User Story

- Write story tests first and confirm they fail before implementation.
- Implement host behavior in `static/capabilities/ui-contributions.js` before wiring app/tour adapters.
- Wire `static/app.js` and `static/tour-engine.js` after host lifecycle/bridge helpers exist.
- Update docs after behavior and tests are stable.

---

## Parallel Execution Examples

### User Story 1

```text
Task T020: Add host command tests in `tests/js/ui_contributions_domain.test.js`
Task T023: Implement contribution payload normalization in `static/capabilities/ui-contributions.js`
Task T031: Update registration recipes in `docs/capability-recipes.md`
```

### User Story 2

```text
Task T032: Add deterministic ordering tests in `tests/js/ui_contributions_lifecycle.test.js`
Task T037: Add tour eligibility tests in `tests/js/tour_engine.test.js`
Task T048: Add minimal shared CSS only if required in `static/style.css`
```

### User Story 3

```text
Task T049: Add manifest bridge tests in `tests/js/ui_contributions_compat.test.js`
Task T059: Record tour bridge hits in `static/tour-engine.js`
Task T062: Update UI bridge removal gates in `docs/capability-roadmap.md`
```

### User Story 4

```text
Task T064: Add diagnostics snapshot tests in `tests/js/ui_contributions_diagnostics.test.js`
Task T067: Add Capability Inspector rendering tests in `tests/js/capability_inspector_render.test.js`
Task T073: Document diagnostics schema in `docs/capability-domains.md`
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 setup.
2. Complete Phase 2 foundation.
3. Complete Phase 3 registration, command, validation, list, and inspect behavior.
4. Stop and validate `tests/js/ui_contributions_domain.test.js` plus syntax checks from quickstart.md.
5. Demo prompt-free registration and inspection for all supported surfaces without rendering changes.

### Incremental Delivery

1. Deliver US1 for native registration and inspection.
2. Add US2 for deterministic placement, lifecycle, shortcuts, panels, overlays, and tours.
3. Add US3 for compatibility-backed legacy migration and bridge removal gates.
4. Add US4 for redaction-safe diagnostics and Capability Inspector support.
5. Run Phase 7 checks and update docs before review.

### Parallel Team Strategy

1. One developer completes the shared foundation in `static/capabilities/ui-contributions.js` with harness support.
2. After Phase 2, developers split by story: registration commands, placement lifecycle, compatibility bridges, and diagnostics/inspector.
3. Keep `static/app.js` adapter work coordinated because US2 and US3 both touch it.
4. Merge story increments only after their independent tests and quickstart checks pass.
