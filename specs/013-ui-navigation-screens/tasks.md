# Tasks: UI Navigation And Plugin Screens

**Input**: Design documents from `/specs/013-ui-navigation-screens/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-navigation.md, quickstart.md

**Tests**: Test tasks are included because the plan and quickstart define focused JavaScript, adjacent capability, browser smoke, and optional backend validation commands for this capability-host slice.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Include exact file paths in descriptions

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the source files, script load path, and baseline documentation hooks needed by all stories.

- [ ] T001 [P] Create UI navigation VM test harness scaffold in tests/js/ui_navigation_test_harness.js
- [ ] T002 Add ui-navigation script tag after ui-contributions in static/index.html
- [ ] T003 Add active `ui.navigation` and `ui.plugin-screens` review metadata and needed terminal outcomes in static/capabilities.js
- [ ] T004 [P] Add UI navigation/screen roadmap placeholder updates in docs/capability-domains.md
- [ ] T005 [P] Add UI navigation/screen safety matrix row updates in docs/capability-safety-matrix.md

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the shared host skeleton and app adapter that every user story depends on.

**CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T006 Create core host skeleton for `ui.navigation` and `ui.plugin-screens` in static/capabilities/ui-navigation.js
- [ ] T007 Define navigation entry, plugin screen, screen target, lifecycle, bridge, migration gate, and diagnostic constants in static/capabilities/ui-navigation.js
- [ ] T008 Implement safe id, safe text, safe value, redaction, bounded history, timestamp, and storage fallback helpers in static/capabilities/ui-navigation.js
- [ ] T009 Register capability owners, command table, event names, and diagnostics contribution shell in static/capabilities/ui-navigation.js
- [ ] T010 Implement adapter helpers that safely call `window.slopsmith.uiContributions` for navigation and plugin-screen placement records in static/capabilities/ui-navigation.js
- [ ] T011 Add app integration helpers for current screen notification, host lookup, and safe unavailable-screen rendering in static/app.js

**Checkpoint**: Host skeleton loads, registers both domains, and can contribute an empty diagnostics snapshot without changing screens.

---

## Phase 3: User Story 1 - Register Navigable Screens (Priority: P1) MVP

**Goal**: Plugin authors and maintainers can register, list, and inspect safe navigation entries and plugin screens without opening screens or triggering plugin-owned behavior.

**Independent Test**: Register valid and invalid navigation/screen declarations, call prompt-free list/inspect, and verify stable identity, ordering metadata, safe reasons, and degraded/rejected records without screen changes.

### Tests for User Story 1

- [ ] T012 [P] [US1] Add owner registration and empty-state list/inspect tests in tests/js/ui_navigation_domain.test.js
- [ ] T013 [P] [US1] Add navigation entry and plugin screen validation tests in tests/js/ui_navigation_validation.test.js
- [ ] T014 [US1] Add ui-contributions delegation tests and 250 ms normal plugin-count list/inspect timing fixture in tests/js/ui_navigation_domain.test.js

### Implementation for User Story 1

- [ ] T015 [US1] Implement `register-entry`, `unregister-entry`, `list-entries`, and entry inspection in static/capabilities/ui-navigation.js
- [ ] T016 [US1] Implement `register-screen`, `unregister-screen`, `list-screens`, and screen inspection in static/capabilities/ui-navigation.js
- [ ] T017 [US1] Implement screen target registry for registered screens, known core screens, and compatibility-backed legacy screens in static/capabilities/ui-navigation.js
- [ ] T018 [US1] Implement declaration validation, duplicate handling, degraded records, and safe reason summaries in static/capabilities/ui-navigation.js
- [ ] T019 [US1] Wire plugin hydration to prefer native runtime navigation/screen declarations while keeping manifest nav/screen fields compatibility-backed in static/app.js
- [ ] T020 [US1] Expose prompt-free UI navigation list/inspect support in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 1 is independently functional: inventory and inspection work without navigation side effects.

---

## Phase 4: User Story 2 - Navigate And Manage Screen Lifecycle (Priority: P2)

**Goal**: Users can open plugin screens, leave them, restore prior/fallback screens, and avoid stale or duplicated lifecycle state.

**Independent Test**: Register screens, navigate among core and plugin targets, restore from unavailable targets, rehydrate plugins, and verify exactly one current-screen summary with mounted-hidden default behavior.

### Tests for User Story 2

- [ ] T021 [P] [US2] Add navigation command and current-screen lifecycle tests in tests/js/ui_navigation_lifecycle.test.js
- [ ] T022 [P] [US2] Add restore fallback and unavailable prior-screen tests in tests/js/ui_navigation_restore.test.js
- [ ] T023 [US2] Add repeated plugin hydration and duplicate lifecycle tests in tests/js/ui_navigation_lifecycle.test.js

### Implementation for User Story 2

- [ ] T024 [US2] Implement `navigate`, current-screen state, transition records, and safe target validation in static/capabilities/ui-navigation.js
- [ ] T025 [US2] Implement `restore` with prior screen, plugin-declared fallback, and core library/home fallback in static/capabilities/ui-navigation.js
- [ ] T026 [US2] Implement `record-lifecycle`, mounted-hidden default lifecycle policy, teardown-on-exit policy, and lifecycle idempotence in static/capabilities/ui-navigation.js
- [ ] T027 [US2] Integrate showScreen entry/exit notifications and host lifecycle updates in static/app.js
- [ ] T028 [US2] Route nav click handlers through the UI navigation host while preserving legacy direct `showScreen` behavior in static/app.js
- [ ] T029 [US2] Render safe unavailable-target, disabled-screen, lifecycle-failure, and stale-restore user-facing states in static/app.js
- [ ] T030 [US2] Display current screen, previous screen, fallback, and lifecycle state in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 2 is independently functional: navigation and restore flows work with one current-screen summary and no duplicate visible screen records.

---

## Phase 5: User Story 3 - Preserve Legacy Navigation During Migration (Priority: P3)

**Goal**: Legacy plugin navigation and screen behavior remains reachable when safe, while native declarations supersede equivalent legacy records and migration gates show removal readiness.

**Independent Test**: Load legacy-only, native-only, and mixed plugins, exercise legacy screen-switch entry points, and verify compatibility bridges, native supersession, unsupported-target blocking, and migration gate status.

### Tests for User Story 3

- [ ] T031 [P] [US3] Add legacy manifest nav/screen bridge tests in tests/js/ui_navigation_compat.test.js
- [ ] T032 [US3] Add native-over-legacy supersession and duplicate ownership tests in tests/js/ui_navigation_compat.test.js
- [ ] T033 [US3] Add unsupported unknown target and migration gate tests in tests/js/ui_navigation_compat.test.js

### Implementation for User Story 3

- [ ] T034 [US3] Implement `record-bridge-hit` for legacy manifest nav, manifest screen, showScreen wrappers, screen globals, and unsupported targets in static/capabilities/ui-navigation.js
- [ ] T035 [US3] Implement native-over-legacy supersession by logical key for navigation entries and plugin screens in static/capabilities/ui-navigation.js
- [ ] T036 [US3] Implement migration gate summaries for native coverage, unexpected hits, duplicate ownership risk, unsupported legacy, and blockers in static/capabilities/ui-navigation.js
- [ ] T037 [US3] Update legacy plugin UI contribution translation to also register UI navigation bridge records in static/app.js
- [ ] T038 [US3] Preserve known core and compatibility-backed legacy targets while blocking unknown unregistered targets in static/app.js
- [ ] T039 [US3] Render bridge hits, superseded legacy records, unsupported targets, and migration gate status in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 3 is independently functional: covered legacy navigation still works during migration and unsupported unknown targets are blocked safely.

---

## Phase 6: User Story 4 - Diagnose Navigation And Screen State Safely (Priority: P4)

**Goal**: Maintainers can inspect current screen state, navigation entries, plugin screens, transitions, failures, bridges, and gates without private data leakage.

**Independent Test**: Generate diagnostics for active, disabled, failed, legacy-backed, conflicting, unsupported, and high-volume navigation states; verify required summaries remain while forbidden values are absent and snapshot size stays bounded.

### Tests for User Story 4

- [ ] T040 [P] [US4] Add diagnostics schema, size trimming, and critical retention tests in tests/js/ui_navigation_diagnostics.test.js
- [ ] T041 [US4] Add diagnostics contribution/export inclusion and redaction tests for selectors, callbacks, handles, paths, user text, URLs, and plugin payloads in tests/js/ui_navigation_diagnostics.test.js
- [ ] T042 [P] [US4] Add Capability Inspector navigation panel rendering tests in tests/js/capability_inspector_render.test.js

### Implementation for User Story 4

- [ ] T043 [US4] Implement diagnostics snapshot assembly for current screen, entries, screens, transitions, bridges, gates, outcomes, limits, and notes in static/capabilities/ui-navigation.js
- [ ] T044 [US4] Implement diagnostics trimming that preserves active failures, active conflicts, active bridges, blocked gates, and five critical outcomes in static/capabilities/ui-navigation.js
- [ ] T045 [US4] Implement diagnostics redaction for user-entered values, local paths, raw selectors, callback details, live handles, URLs, and plugin-private payloads in static/capabilities/ui-navigation.js
- [ ] T046 [US4] Contribute `slopsmith.ui_navigation.diagnostics.v1` snapshots through the browser diagnostics namespace in static/capabilities/ui-navigation.js
- [ ] T047 [US4] Render diagnostics size, notes, recent failures, redaction-safe reasons, and support summaries in plugins/capability_inspector/screen.js

**Checkpoint**: User Story 4 is independently functional: navigation/screen diagnostics are useful, bounded, and redaction-safe.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, smoke coverage, and final validation that cut across all stories.

- [ ] T048 [P] Add UI navigation/screen plugin author recipe examples in docs/capability-recipes.md
- [ ] T049 [P] Update roadmap status and removal-gate wording for UI navigation/screens in docs/capability-roadmap.md
- [ ] T050 [P] Add browser smoke for UI navigation host load, plugin screen open/restore, diagnostics export, and inspector panel in tests/browser/check-errors.spec.ts
- [ ] T051 [P] Update quickstart validation notes after implementation decisions in specs/013-ui-navigation-screens/quickstart.md
- [ ] T052 [P] Update `[Unreleased]` changelog entry for UI navigation/screens in CHANGELOG.md
- [ ] T053 Run focused JavaScript validation `node --test tests/js/ui_navigation_*.test.js` from specs/013-ui-navigation-screens/quickstart.md
- [ ] T054 Run adjacent capability validation `node --test tests/js/ui_contributions_*.test.js tests/js/capabilities_*.test.js` from specs/013-ui-navigation-screens/quickstart.md
- [ ] T055 Run browser smoke `npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts` from specs/013-ui-navigation-screens/quickstart.md
- [ ] T056 Run focused backend validation `uv run pytest tests/test_plugins.py -q` only if plugin manifest inventory output changed in plugins/__init__.py
- [ ] T057 Review docs and contracts for raw selectors, callback details, live handles, user-entered values, local paths, URLs, and plugin-private payloads in specs/013-ui-navigation-screens/contracts/ui-navigation.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion; blocks all user stories.
- **User Stories (Phase 3+)**: All depend on Foundational completion.
- **Polish (Phase 7)**: Depends on all desired stories being complete.

### User Story Dependencies

- **User Story 1 (P1)**: Depends on Foundational only; MVP inventory and prompt-free inspection.
- **User Story 2 (P2)**: Depends on Foundational and uses US1 screen/entry registration; independently testable with registered fixture screens.
- **User Story 3 (P3)**: Depends on Foundational and benefits from US1 registration; independently testable with legacy/native fixture records.
- **User Story 4 (P4)**: Depends on Foundational and can use fixture state from US1-US3; independently testable with synthetic diagnostics state.

### Within Each User Story

- Tests should be added before implementation and should fail before the story implementation is completed.
- Host constants and validation precede command implementation.
- Command implementation precedes app integration.
- App integration precedes Capability Inspector rendering.
- Each story reaches its checkpoint before moving to the next priority story.

### Parallel Opportunities

- Setup docs tasks T004-T005 can run in parallel with harness creation T001.
- US1 test tasks T012 and T013 can run in parallel; T014 follows T012 in the same file.
- US2 test tasks T021 and T022 can run in parallel; T023 follows T021 in the same file.
- US3 compatibility tests share one file and should be added sequentially.
- US4 test tasks T040-T042 can run in parallel.
- Polish docs/smoke update tasks T048-T052 can run in parallel after story implementation stabilizes.

---

## Parallel Example: User Story 1

```bash
Task: "Add owner registration and empty-state list/inspect tests in tests/js/ui_navigation_domain.test.js"
Task: "Add navigation entry and plugin screen validation tests in tests/js/ui_navigation_validation.test.js"
```

---

## Parallel Example: User Story 2

```bash
Task: "Add navigation command and current-screen lifecycle tests in tests/js/ui_navigation_lifecycle.test.js"
Task: "Add restore fallback and unavailable prior-screen tests in tests/js/ui_navigation_restore.test.js"
```

---

## Execution Note: User Story 3

```bash
Task: "Add legacy manifest nav/screen bridge tests in tests/js/ui_navigation_compat.test.js"
# Remaining US3 compatibility tests share tests/js/ui_navigation_compat.test.js and should be added sequentially.
```

---

## Parallel Example: User Story 4

```bash
Task: "Add diagnostics schema, size trimming, and critical retention tests in tests/js/ui_navigation_diagnostics.test.js"
Task: "Add Capability Inspector navigation panel rendering tests in tests/js/capability_inspector_render.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup.
2. Complete Phase 2: Foundational host skeleton and app adapter.
3. Complete Phase 3: User Story 1.
4. Stop and validate prompt-free registration/list/inspect independently.
5. Demo inventory in Capability Inspector before adding navigation execution.

### Incremental Delivery

1. Setup + Foundational creates a loadable no-op host.
2. US1 adds safe inventory and inspection.
3. US2 adds navigation, current-screen state, lifecycle, and restore fallback.
4. US3 adds legacy compatibility, supersession, unsupported target policy, and gates.
5. US4 adds bounded redaction-safe diagnostics.
6. Polish runs focused, adjacent, and browser validation commands.

### Parallel Team Strategy

1. Complete Setup and Foundational together.
2. Build US1 first as MVP because later stories need registration fixtures.
3. After US1, split US2 lifecycle work and US3 compatibility work across developers.
4. Build US4 diagnostics with synthetic fixture state while US2/US3 app integrations settle.
5. Merge through quickstart validation and browser smoke.

## Notes

- [P] tasks use different files or independent test/doc files.
- [US1]-[US4] labels map directly to prioritized stories in spec.md.
- Tasks avoid backend changes unless plugin manifest inventory output changes.
- Browser URL routing and direct deep-link loading remain out of scope.
- Keep legacy direct `showScreen` behavior working during migration.
