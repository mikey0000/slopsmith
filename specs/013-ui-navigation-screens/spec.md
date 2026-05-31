# Feature Specification: UI Navigation And Plugin Screens

**Feature Branch**: `013-ui-navigation-screens`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Continue with the next slice"

## Clarifications

### Session 2026-05-31

- Q: What lifecycle behavior should inactive plugin screens use by default? → A: Require a declared lifecycle policy; default legacy/unspecified screens to mounted-but-hidden.
- Q: What should restore/back navigation do when the prior screen is unavailable? → A: Use a plugin-declared fallback when available; otherwise use core library/home.
- Q: Should this slice support browser URL or deep-link routing for plugin screens? → A: In-app navigation state only; browser URL/deep links deferred.
- Q: How should navigation requests to unregistered screen targets behave during migration? → A: Allow known core or compatibility-backed legacy targets; block unknown targets.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Register Navigable Screens (Priority: P1)

Plugin authors can declare navigation entries and plugin screens as named UI contributions with stable identity, safe labels, visibility state, lifecycle expectations, and compatibility status. Users and maintainers can inspect which screens are available without opening them or triggering plugin-owned behavior.

**Why this priority**: Navigation and screen registration is the smallest valuable slice after the shared UI contribution substrate. Without a native inventory, plugin screens remain coupled to legacy manifest fields and screen-switching globals.

**Independent Test**: Register representative navigation entries and plugin screens, inspect the navigation/screen state, and verify valid entries appear with stable identity while malformed or duplicate declarations are rejected or degraded with safe reasons.

**Acceptance Scenarios**:

1. **Given** a plugin declares a valid navigation entry and matching screen, **When** navigation/screen state is inspected, **Then** the system lists the entry and screen with plugin identity, safe label, target screen, visibility, ordering, lifecycle state, and compatibility mode.
2. **Given** a plugin declares a navigation entry with missing identity, missing screen target, duplicate screen ownership, unsupported placement, or unsafe display metadata, **When** registration is evaluated, **Then** the system rejects or degrades only that declaration and records a safe diagnostic reason.
3. **Given** no plugin screens are available, **When** users or support tools inspect navigation/screen state, **Then** the system reports an empty but healthy state without relying on hidden legacy state.

---

### User Story 2 - Navigate And Manage Screen Lifecycle (Priority: P2)

Users can move between library, player, settings, and plugin screens through a central navigation flow that preserves expected back/restore behavior and screen visibility. Plugin screens mount, become visible, hide, focus, blur, and tear down consistently as users navigate or plugins are disabled, reloaded, or unavailable.

**Why this priority**: Once screens are registered, user value comes from predictable navigation. Central lifecycle handling prevents duplicate screen initialization, stale visible panels, and broken back behavior.

**Independent Test**: Register multiple plugin screens, navigate among core screens and plugin screens, use back/restore flows, reload plugin declarations, and verify exactly one active screen, deterministic visibility, focus restoration, and cleanup.

**Acceptance Scenarios**:

1. **Given** a user selects a registered plugin navigation entry, **When** the screen opens, **Then** the system marks that screen active, hides the prior screen appropriately, records the navigation transition, and exposes a safe current-screen summary.
2. **Given** a user leaves a plugin screen, **When** the screen becomes inactive, **Then** the system runs the declared lifecycle transition so the screen is hidden or torn down and no duplicate listeners, mounted content, or stale active state remain.
3. **Given** a plugin screen is re-registered during repeated plugin hydration, **When** the same screen identity appears again, **Then** the system updates the existing screen record rather than creating duplicate navigation entries or screen instances.
4. **Given** a registered screen becomes unavailable because its plugin is disabled, degraded, or missing a dependency, **When** a user attempts to open it, **Then** the system blocks navigation to that screen and shows a clear safe reason.
5. **Given** a user uses back or restore navigation after visiting a plugin screen, **When** the prior target is still available, **Then** the user returns to the expected screen without re-running unrelated plugin initialization.

---

### User Story 3 - Preserve Legacy Navigation During Migration (Priority: P3)

Existing plugins that still use manifest navigation fields, plugin screen fields, direct screen-switch wrappers, or screen-specific globals continue to work during migration. The system represents known legacy navigation and screen behavior as compatibility records so maintainers can see what still depends on old surfaces and remove bridges only when normal usage no longer produces unexpected legacy hits.

**Why this priority**: Users should not lose existing plugin navigation while the ecosystem moves to native screen declarations. Compatibility records make the migration visible and reviewable.

**Independent Test**: Load legacy-only, native-only, and mixed legacy-plus-native navigation/screen plugins; verify legacy screens remain reachable, native records supersede equivalent legacy records, and diagnostics identify bridge usage without duplicate visible entries.

**Acceptance Scenarios**:

1. **Given** a legacy plugin provides navigation or plugin screen behavior through known legacy fields or screen-switch entry points, **When** the app loads or the legacy path is used, **Then** the system records a compatibility-backed navigation or screen contribution with plugin attribution where available.
2. **Given** a native screen declaration and a legacy screen declaration represent the same logical screen, **When** both are present, **Then** the native declaration owns visible navigation and the legacy record remains diagnostics-only or superseded.
3. **Given** a legacy screen wrapper changes navigation unexpectedly, **When** migration readiness is inspected, **Then** the relevant removal gate remains blocked with a safe explanation.
4. **Given** a legacy navigation mutation cannot be safely attributed or modeled, **When** it is detected, **Then** the system reports unsupported legacy behavior without treating it as a managed screen.

---

### User Story 4 - Diagnose Navigation And Screen State Safely (Priority: P4)

Users, maintainers, and support tools can inspect navigation entries, plugin screens, current screen state, recent transitions, lifecycle outcomes, conflicts, compatibility bridges, and migration gates without exposing user-entered values, local paths, plugin-private payloads, live UI handles, or executable callback details.

**Why this priority**: Navigation bugs are often intermittent. A safe diagnostic view lets maintainers troubleshoot missing screens, duplicate entries, stale active state, and legacy wrapper interactions without asking users to share private data.

**Independent Test**: Produce diagnostics from active, inactive, disabled, failed, conflicting, legacy-backed, and unsupported navigation/screen states and confirm required summaries remain present while forbidden values are absent and the snapshot remains bounded.

**Acceptance Scenarios**:

1. **Given** active and inactive navigation entries and plugin screens, **When** diagnostics are inspected or exported, **Then** summaries include safe identity, plugin, label, target screen, status, lifecycle state, ordering, compatibility mode, and bounded recent outcomes.
2. **Given** duplicate screen targets, missing mount targets, failed teardown, unavailable plugins, or unsupported legacy behavior, **When** diagnostics are generated, **Then** each issue is categorized with a safe reason and no plugin-private payload.
3. **Given** navigation/screen diagnostics approach the size limit, **When** the snapshot is generated, **Then** current state, active failures, active compatibility bridges, blocked migration gates, and recent critical outcomes are preserved while older low-priority history is trimmed.

### Edge Cases

- A plugin declares a navigation entry whose target screen is missing, disabled, or owned by another plugin.
- Multiple plugins request the same visible order or mutually incompatible navigation placement.
- A plugin registers the same screen identity multiple times during repeated hydration.
- A user navigates away while a plugin screen is still mounting, tearing down, or reporting failure.
- The active screen's plugin is disabled, removed, degraded, or becomes unavailable.
- A user attempts to restore a previous screen that no longer exists or is no longer allowed.
- A navigation request targets an unregistered screen id; known core and compatibility-backed legacy targets remain eligible, while unknown targets are blocked with a safe reason.
- A legacy wrapper changes the current screen before native navigation records have finished hydrating.
- A native navigation/screen record supersedes a compatibility-backed legacy record with the same logical key.
- Browser storage or persisted last-screen state is unavailable.
- Diagnostics reach size limits while active failures and compatibility bridges must remain visible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a native navigation and plugin-screen host for app navigation entries and plugin-owned screens.
- **FR-002**: Plugins MUST be able to declare, update, unregister, enable, disable, and inspect navigation entries and plugin screens using stable identities scoped to the contributing plugin.
- **FR-003**: Each navigation entry MUST declare safe identity, plugin owner, display label or icon summary, target screen, placement, ordering metadata, visibility policy, lifecycle policy, and compatibility mode.
- **FR-004**: Each plugin screen MUST declare safe identity, plugin owner, lifecycle policy, availability, current lifecycle state, and the navigation entries or routes that can open it; legacy or unspecified screens MUST default to mounted-but-hidden lifecycle behavior.
- **FR-005**: The system MUST validate navigation and screen metadata and reject or degrade missing, ambiguous, duplicate, unsupported, incompatible, or unsafe declarations with a safe reason.
- **FR-006**: Listing and inspection of navigation/screen state MUST be prompt-free and side-effect-free; inspection MUST NOT open screens, mount plugin UI, change current screen, start tours, or mutate plugin-owned state.
- **FR-007**: The system MUST maintain a single safe current-screen summary that identifies the active screen, owning plugin when applicable, previous restorable screen when safe, and lifecycle state.
- **FR-008**: Opening a plugin screen MUST transition lifecycle state predictably through pending, active, visible, hidden, failed, disabled, stale, superseded, and unmounted states as appropriate.
- **FR-009**: Leaving a plugin screen MUST hide or tear down that screen according to declared lifecycle policy, defaulting to mounted-but-hidden when no explicit policy is available, and MUST avoid duplicate mounted content, duplicate listeners, stale shortcuts, stale focus state, or stale active-screen records.
- **FR-010**: Re-registering the same navigation or screen identity MUST update the existing record rather than creating duplicate navigation entries, screen records, transition listeners, or visible UI.
- **FR-011**: Navigation entries sharing a placement MUST render in deterministic order using placement, priority, declared ordering constraints, and stable tie-breaking.
- **FR-012**: Conflicting navigation entries or screen targets MUST produce deterministic active, degraded, disabled, or superseded outcomes with safe diagnostics.
- **FR-013**: Disabled, unavailable, incompatible, failed, or policy-blocked screens MUST NOT become active and MUST expose a clear user-facing safe reason.
- **FR-014**: Back and restore navigation MUST return users to the expected prior screen when that screen is still available; when it is unavailable, the system MUST use a safe plugin-declared fallback when one exists and otherwise return to the core library/home screen.
- **FR-014a**: Navigation requests to unregistered screen targets MUST be allowed only when the target is a known core screen or compatibility-backed legacy screen; unknown targets MUST be blocked with a safe unavailable-target reason.
- **FR-015**: The system MUST preserve known legacy navigation and plugin-screen behavior during migration through compatibility-backed records for manifest navigation fields, manifest screen fields, supported screen-switch entry points, and host-observed legacy registration points.
- **FR-016**: Compatibility bridge hits MUST be recorded for known legacy navigation entries, plugin screen fields, screen-switch wrappers, screen-specific globals, and unsupported legacy navigation behavior when detected.
- **FR-017**: When a native navigation/screen declaration and a compatibility-backed legacy declaration represent the same logical screen, the native declaration MUST own visible navigation while the compatibility record remains diagnostics-only or superseded.
- **FR-018**: Legacy compatibility records MUST NOT grant screen ownership, bypass validation, or silently override native navigation policy.
- **FR-019**: The system MUST provide migration/removal-gate reporting showing native coverage, expected legacy bridge use, unexpected legacy hits, duplicate ownership risks, unsupported legacy behavior, and blockers to removing legacy screen-switch paths.
- **FR-020**: Diagnostics MUST include navigation entries, plugin screens, current-screen summary, recent transitions, lifecycle outcomes, conflicts, disabled/degraded reasons, compatibility bridge hits, migration gates, and bounded recent failures.
- **FR-021**: Diagnostics MUST exclude user-entered values, local paths, raw selectors beyond safe identifiers, executable callback details, live UI handles, arbitrary plugin payloads, and plugin-private state.
- **FR-022**: Diagnostics MUST stay within a bounded size budget while preserving current navigation/screen state, active failures, active conflicts, active compatibility bridges, blocked migration gates, and at least five recent critical outcomes.
- **FR-023**: The system MUST expose clear user-facing failure states for missing screen target, unavailable plugin, disabled screen, lifecycle failure, duplicate ownership, unsupported legacy behavior, and stale restore target.
- **FR-024**: The navigation/screen host MUST remain scoped to navigation and plugin-screen lifecycle; settings panels, player controls, overlays, panels, shortcuts, visualization picker behavior, and guided tours remain owned by their own specialized slices or the shared contribution substrate.
- **FR-025**: Existing user-visible legacy navigation MUST remain reachable during migration when it can be safely attributed and does not conflict with a native declaration.
- **FR-026**: The navigation/screen host MUST manage in-app navigation state only; browser URL routing, direct deep-link loading, and external route synchronization are out of scope for this slice.

### Key Entities *(include if feature involves data)*

- **Navigation Entry**: A plugin or core-declared way for users to open a screen, with safe identity, owner, label/icon summary, target screen, placement, ordering, status, and compatibility mode.
- **Plugin Screen**: A plugin-owned screen that can become active in the app, with owner, screen identity, lifecycle policy, availability, lifecycle state, and safe status summary.
- **Screen Target**: The stable safe identifier used by navigation, restore, and diagnostics to refer to a screen without exposing private implementation details; unregistered targets are valid only when they are known core screens or compatibility-backed legacy screens.
- **Navigation Transition**: A bounded safe record of a requested, completed, blocked, failed, restored, or superseded screen change.
- **Restore Fallback**: A safe plugin-declared target used when a prior screen is unavailable; if absent or unavailable, the system falls back to the core library/home screen.
- **Lifecycle State**: The current state of a navigation entry or plugin screen, including registered, pending, active, visible, hidden, disabled, degraded, failed, stale, superseded, and unmounted.
- **Compatibility Bridge**: A diagnostics-only record that maps known legacy navigation or plugin-screen behavior to the native navigation/screen host during migration.
- **Migration Gate**: A readiness summary showing whether legacy navigation/screen surfaces can be removed based on native coverage, expected bridge use, unexpected bridge hits, duplicate ownership, and unresolved blockers.
- **Diagnostic Entry**: A redaction-safe summary of navigation/screen registration, placement, transition, lifecycle, conflict, bridge, or failure decisions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 95% of valid navigation and plugin-screen declarations appear in prompt-free inspection within 250 ms during normal local app use.
- **SC-002**: Re-registering the same navigation or screen identity 10 times results in exactly one active record and no duplicate visible navigation entry or screen instance in 100% of focused lifecycle scenarios.
- **SC-003**: Opening, leaving, restoring, disabling, and reloading plugin screens leaves exactly one active current-screen summary in 100% of automated navigation scenarios.
- **SC-004**: Navigation entries sharing a placement render in the same deterministic order in 100% of repeated reload and plugin hydration scenarios with the same declarations.
- **SC-005**: Disabled, unavailable, incompatible, duplicate-owned, or failed screens are prevented from becoming active in 100% of validation scenarios and report a safe user-facing reason.
- **SC-006**: Known legacy navigation and plugin-screen surfaces exercised by migration tests produce compatibility bridge records in 100% of covered scenarios.
- **SC-007**: Native navigation/screen declarations supersede equivalent compatibility-backed legacy declarations without duplicate visible entries in 100% of mixed native-plus-legacy validation scenarios.
- **SC-008**: Navigation/screen diagnostics stay under 64 KB while preserving current state, active failures, active conflicts, active bridges, blocked migration gates, and at least five recent critical outcomes.
- **SC-009**: Diagnostics redaction validation finds zero user-entered values, local paths, executable callback details, live UI handles, arbitrary plugin payloads, or plugin-private state in exported navigation/screen diagnostics.
- **SC-010**: Normal app smoke tests can load the app, open a registered plugin screen, return to the prior screen, and export diagnostics without new user-visible navigation errors.

## Assumptions

- The previous UI contribution substrate is available and provides shared contribution identity, ordering, lifecycle terminology, bridge accounting, and diagnostics concepts.
- This slice focuses only on app navigation and plugin-screen lifecycle; deeper settings, player control, overlay, panel, shortcut, visualization, and tour behavior is deferred to later specialized slices.
- Existing legacy navigation and plugin-screen behavior remains available during migration when it can be safely represented and does not conflict with a native declaration.
- Unregistered screen targets are treated as unavailable unless they are known core screens or compatibility-backed legacy screens.
- Compatibility bridge records are diagnostic attribution only; they do not grant ownership or bypass native validation.
- Inspection is intended to be prompt-free and side-effect-free.
- Safe display metadata includes plugin ids, labels, icons, surface names, screen ids, placement names, status, and safe reasons; user-entered values and plugin-private payloads remain private.
- Back/restore behavior uses existing user expectations for returning from plugin screens to the prior core or plugin screen when available, uses a plugin-declared fallback when the prior screen is unavailable, and falls back to the core library/home screen otherwise.
- Browser storage may be unavailable; persisted last-screen or ordering preferences must degrade to in-memory behavior without breaking navigation.
- Plugin screens are expected to declare lifecycle policy where possible; legacy or unspecified screens remain mounted but hidden when inactive unless disabled, failed, superseded, or unloaded.
- Browser URL routing and direct deep-link loading for plugin screens are deferred to a future routing slice; this slice uses safe in-app screen targets only.
