# Feature Specification: Specialized UI/UX Hosts

**Feature Branch**: `014-specialized-ui-hosts`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Continue specialized UI/UX host work from the migration path, especially settings, player controls, panels, overlays, visualization UX, and guided/library actions"

## Clarifications

### Session 2026-05-31

- Q: Should keyboard-shortcut and command UX hosting be included in this slice? → A: Include keyboard-shortcut and command UX hosting in this slice alongside the other specialized UI/UX hosts.
- Q: Should command and library action hosting execute privileged or long-running work directly? → A: Delegate privileged or long-running work to existing capability hosts; this host brokers UI action intent and records safe outcomes.
- Q: What accessibility obligations should hosted UI surfaces enforce? → A: Require accessible names, keyboard focus behavior, escape/close behavior for transient UI, and reduced-motion-safe tours/overlays.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Register Settings Panels Safely (Priority: P1)

Plugin authors can declare settings-facing panels as managed UI contributions with safe metadata, placement, visibility, lifecycle, backup/import summary, and support diagnostics. Users can open settings and see available plugin panels without exposing private settings values or requiring each plugin to mutate the settings screen directly.

**Why this priority**: Settings panels are the next specialized UI host after navigation because they already carry user-facing configuration, backup/import expectations, and privacy risk.

**Independent Test**: Register valid, invalid, disabled, legacy-backed, and native settings panel declarations; inspect settings state; open the settings screen; and verify safe placement, deterministic ordering, user-facing unavailable states, and redaction-safe diagnostics without reading or changing plugin-owned values.

**Acceptance Scenarios**:

1. **Given** a plugin declares a valid settings panel, **When** the user opens settings, **Then** the panel appears in a deterministic settings region with safe label, plugin attribution, lifecycle status, and backup/import summary.
2. **Given** a plugin declares malformed settings metadata, unsafe display text, a duplicate panel key, or an unavailable target, **When** the declaration is evaluated, **Then** the system rejects or degrades only that panel and records a safe reason.
3. **Given** a plugin still uses legacy settings panel fields, **When** the app loads, **Then** the system represents the legacy panel as compatibility-backed, keeps it reachable during migration, and reports bridge usage without duplicating an equivalent native panel.
4. **Given** a settings panel contains private setting values, **When** diagnostics are inspected or exported, **Then** the snapshot includes only panel metadata and excludes values, secrets, local paths, and plugin-private payloads.

---

### User Story 2 - Coordinate Player Controls, Panels, Overlays, And Commands (Priority: P2)

Users can rely on player controls, player-side panels, overlays, keyboard shortcuts, and command UX to appear or activate in predictable regions/scopes, compose safely, and clean up when playback state, screen visibility, plugin availability, active panel focus, or renderer compatibility changes. Plugins can contribute these surfaces without directly editing shared player chrome, competing for private layering rules, or registering unmanaged shortcut handlers.

**Why this priority**: Player UI is the highest-traffic surface. Poor coordination causes duplicate controls, stale overlays, broken focus, and confusing playback workflows.

**Independent Test**: Register several player controls, panels, overlays, shortcuts, and command entries with overlapping regions, scopes, priorities, visibility conditions, and compatibility flags; switch between library/player/plugin screens; start and stop playback; and verify ordering, lifecycle cleanup, conflict handling, focus behavior, command help metadata, and diagnostics.

**Acceptance Scenarios**:

1. **Given** multiple plugins contribute player controls to the same region, **When** the player renders, **Then** controls appear in deterministic policy order and conflicting controls are degraded or disabled with safe reasons.
2. **Given** a player panel is active and the user leaves the player, disables a plugin, or switches to an incompatible context, **When** the panel becomes inactive, **Then** the system hides or tears it down according to its policy and restores focus safely.
3. **Given** several overlays target the player or highway area, **When** visibility, layering, or hit-testing policies conflict, **Then** the system chooses deterministic active layers and reports disabled or degraded overlays without leaving stale visible output.
4. **Given** multiple shortcuts or command entries share a key, scope, or active panel context, **When** the relevant context is active, **Then** the system selects the deterministic active command, disables or degrades conflicting entries with safe reasons, and reflects the result in help/inspection state.
5. **Given** a managed panel, overlay, popover, shortcut help surface, or command UI is active, **When** users interact by keyboard or close a transient surface, **Then** accessible names, focus behavior, escape/close handling, and reduced-motion-safe behavior are honored.
6. **Given** a plugin rehydrates during an active player session, **When** it re-registers the same controls, panels, overlays, shortcuts, and commands, **Then** existing records update without duplicate buttons, panels, overlay layers, shortcut handlers, listeners, or timers.

---

### User Story 3 - Manage Visualization UX (Priority: P3)

Users can choose, auto-match, recover, and diagnose visualization experiences through a managed visualization UX host. Renderer providers remain plugin-owned, but picker entries, arrangement matching, per-panel selection, fallback/revert behavior, compatibility records, and support summaries become visible and consistent.

**Why this priority**: Visualization plugins are central to the player experience and already have migration-sensitive behavior such as picker options, auto-match predicates, fallback paths, and per-panel renderer state.

**Independent Test**: Register native and legacy visualization providers, inspect picker state, evaluate auto-match results for representative arrangements, select renderers per context, force a renderer failure, and verify fallback, diagnostics, and compatibility bridge reporting.

**Acceptance Scenarios**:

1. **Given** a visualization provider declares safe picker metadata and arrangement applicability, **When** the player is ready, **Then** users can see the provider as an eligible option with clear availability state and no private renderer internals exposed.
2. **Given** auto-match is enabled and multiple providers are eligible, **When** a song arrangement becomes active, **Then** the system selects a deterministic provider or the built-in fallback and records the decision safely.
3. **Given** a selected visualization fails, becomes unavailable, or is incompatible with the current context, **When** the failure is detected, **Then** the system reverts to a safe fallback, informs the user without leaking internals, and records a support outcome.
4. **Given** legacy visualization globals are still present, **When** the app builds picker state, **Then** compatibility records preserve existing behavior while native provider records supersede equivalent legacy entries.

---

### User Story 4 - Host Guided And Library Actions (Priority: P4)

Users can discover and run plugin-provided guided tours and library actions from predictable, inspectable host surfaces. Guided experiences and library-card actions must declare applicability, target availability, user-action start requirements, cleanup behavior, and safe action outcomes.

**Why this priority**: Guided tours and library actions are visible entry points into plugin workflows. Hosting them centrally prevents hidden DOM injection, accidental auto-starts, and hard-to-debug action failures.

**Independent Test**: Register tours and library actions with different applicability rules, target availability, enabled states, and legacy compatibility paths; inspect state; start a tour from user action; trigger library actions; and verify eligibility, cleanup, results, and diagnostics.

**Acceptance Scenarios**:

1. **Given** a guided tour is eligible but not started, **When** the relevant screen is visible, **Then** the tour may appear as available but does not start until the user explicitly chooses it.
2. **Given** a guided tour target is missing, stale, or blocked by navigation state, **When** the user attempts to start the tour, **Then** the system prevents the start and reports a safe unavailable-target reason.
3. **Given** a plugin contributes a library action for specific songs or library rows, **When** the user views matching library content, **Then** the action appears only where applicable and returns a safe action outcome when selected.
4. **Given** a plugin uses legacy tour or library injection behavior, **When** the behavior is observed, **Then** compatibility bridge records identify the legacy surface without modeling arbitrary private DOM mutations as managed actions.

---

### User Story 5 - Diagnose And Gate UI/UX Migration (Priority: P5)

Maintainers can inspect the readiness of settings, player controls, panels, overlays, visualization UX, guided tours, and library actions from one support view. The system reports native coverage, compatibility bridge hits, conflicts, blocked targets, failures, and removal gates while keeping user data and plugin-private internals out of diagnostics.

**Why this priority**: This feature spans several UI surfaces. Safe, bounded diagnostics and removal gates are required to migrate incrementally without breaking existing plugins.

**Independent Test**: Produce diagnostics from active, disabled, failed, conflicting, legacy-backed, and unsupported contributions across all included surfaces and verify required summaries remain present while forbidden values are absent and snapshots remain bounded.

**Acceptance Scenarios**:

1. **Given** native and compatibility-backed UI/UX records across included surfaces, **When** support state is inspected, **Then** the system shows surface summaries, owners, active state, conflicts, recent outcomes, bridge hits, and migration gates.
2. **Given** diagnostics approach the size limit, **When** the snapshot is generated, **Then** active failures, active conflicts, active bridges, blocked gates, current visible state, and recent critical outcomes are preserved while older low-priority history is trimmed.
3. **Given** a record contains selectors, callbacks, live handles, user text, URLs, local paths, settings values, or plugin-private payloads, **When** diagnostics are generated, **Then** those values are excluded or safely summarized.

### Edge Cases

- A plugin registers the same contribution key across two different specialized surfaces.
- A plugin rehydrates while a settings panel, player panel, overlay, shortcut scope, command entry, visualization provider, tour, or library action is active.
- A surface target exists during registration but disappears before activation.
- A player overlay is compatible with one visualization context but not another.
- A selected visualization provider becomes unavailable while playback is active.
- A guided tour is eligible but its first target is hidden, disabled, or owned by an unavailable plugin.
- A library action applies to a song that is removed, filtered out, or unavailable before the user selects it.
- A command or library action delegates to a privileged or long-running capability host that is unavailable, denied, stale, or already busy.
- A hosted transient surface lacks an accessible name, cannot restore focus, ignores escape/close behavior, or cannot respect reduced-motion-safe operation.
- Native and compatibility-backed records represent the same logical UI surface.
- Multiple plugins request the same player control order, overlay layer, panel slot, shortcut key/scope, command id, tour target, or library action position.
- A plugin unloads, is disabled, or fails during mount, activation, action handling, or cleanup.
- Browser storage or persisted UI preferences are unavailable.
- Diagnostics must trim history while preserving critical failures and blocked migration gates.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide specialized UI/UX hosts for settings panels, player controls, player panels, player overlays, keyboard shortcuts, command UX, visualization UX, guided tours, and library actions while continuing to use shared contribution identity and placement concepts.
- **FR-002**: Plugins MUST be able to register, update, unregister, enable, disable, list, and inspect contributions for each included specialized surface using stable identities scoped to the contributing plugin.
- **FR-003**: Contribution identities MUST be unique per plugin across the included specialized surfaces so one plugin cannot reuse the same key for unrelated settings, player, shortcut, command, visualization, tour, or library records.
- **FR-004**: Each contribution MUST declare a supported surface, safe owner, safe display metadata, placement or applicability, lifecycle policy, availability state, compatibility mode, and ordering or priority metadata where relevant.
- **FR-005**: The system MUST validate contribution declarations and reject or degrade missing, ambiguous, duplicate, unsupported, unsafe, or incompatible records with safe user-facing and diagnostic reasons.
- **FR-006**: Listing and inspection MUST be prompt-free and side-effect-free; inspection MUST NOT open panels, mutate settings, start playback, start tours, switch visualizations, run library actions, or activate plugin-owned behavior.
- **FR-007**: Settings panel records MUST include panel identity, owner, safe label, placement, visibility, lifecycle, availability, backup/import summary, compatibility status, and safe support notes.
- **FR-008**: Settings panel hosting MUST NOT read, persist, validate, export, import, or mutate plugin-owned setting values except when the user explicitly interacts with the plugin-owned panel.
- **FR-009**: Player control records MUST include control identity, owner, region, command intent, enabled state, priority, visibility conditions, conflict status, and safe disabled reasons.
- **FR-010**: Player panel records MUST include panel identity, owner, placement slot, focus policy, visibility policy, lifecycle state, teardown policy, availability, and safe unavailable reasons.
- **FR-011**: Player overlay records MUST include overlay identity, owner, anchor or layer intent, visibility conditions, renderer compatibility summary, hit-testing intent, z-order policy, lifecycle state, and cleanup policy.
- **FR-012**: Player controls, panels, and overlays MUST render, activate, hide, and tear down deterministically as users enter or leave the player, change active context, disable plugins, or encounter unavailable dependencies.
- **FR-013**: Contributions sharing a region, slot, layer, scope, or applicability target MUST resolve conflicts through deterministic policy and MUST mark lower-priority or incompatible records degraded, disabled, or superseded with safe reasons.
- **FR-014**: Re-registering the same contribution identity MUST update the existing record rather than creating duplicate controls, panels, overlays, shortcut handlers, command entries, picker entries, tours, library actions, listeners, timers, or visible UI.
- **FR-015**: Keyboard shortcut records MUST include shortcut identity, owner, key or code summary, scope, active context, priority, conflict status, help metadata, lifecycle state, and safe disabled reasons.
- **FR-016**: Command UX records MUST include command identity, owner, safe label or icon summary, applicability, user-action requirement when the command mutates user-visible state, delegated capability summary when privileged or long-running work is involved, enabled state, conflict status, and safe outcome categories.
- **FR-017**: Keyboard and command hosting MUST coordinate global, screen, player, panel-scoped, and plugin-scoped activation so inactive contexts cannot trigger stale handlers.
- **FR-018**: Visualization UX records MUST include provider identity, safe label, owner, manual eligibility, auto-match applicability summary, current selection state, fallback state, per-context availability, compatibility status, and safe failure outcomes.
- **FR-019**: Visualization UX hosting MUST preserve existing manual selection, auto-match, fallback, and per-panel selection expectations while exposing safe inspection and migration diagnostics.
- **FR-020**: When a selected visualization provider fails, becomes incompatible, or disappears, the system MUST return users to a safe fallback and record a safe outcome.
- **FR-021**: Guided tour records MUST include tour identity, owner, safe title, eligibility, target availability summary, user-action start requirement, active state, cleanup policy, compatibility status, and safe stop/failure outcomes.
- **FR-022**: Guided tours MUST NOT start automatically from registration, eligibility, screen entry, app load, or plugin hydration; a tour start MUST require explicit user action.
- **FR-023**: Library action records MUST include action identity, owner, safe label or icon summary, applicability rule summary, enabled state, placement, user-action requirement, action outcome categories, compatibility status, and safe unavailable reasons.
- **FR-024**: Library actions MUST appear only for applicable visible library content and MUST return safe success, cancelled, unavailable, denied, stale, delegated, failed, or unsupported outcomes when selected.
- **FR-025**: Known legacy settings, player control, player panel, overlay, shortcut, command, visualization, tour, and library action surfaces MUST remain reachable during migration through compatibility-backed records when they can be safely attributed.
- **FR-026**: Commands and library actions that require privileged or long-running work MUST delegate execution to existing capability hosts such as jobs or privileged-capabilities; the specialized UI/UX host MUST NOT become a second privileged execution policy system.
- **FR-027**: Native records MUST supersede equivalent compatibility-backed records for visible placement and activation, while compatibility records remain available for diagnostics and removal gates.
- **FR-028**: Arbitrary private DOM mutations outside known legacy entry points MUST NOT be modeled as managed contributions; when detected, they MAY be reported as unsupported legacy behavior with a safe reason.
- **FR-029**: The system MUST record compatibility bridge hits for covered legacy settings, player control, player panel, overlay, shortcut registration, command/help entry, visualization picker/provider, guided tour, and library action surfaces.
- **FR-030**: The system MUST provide migration/removal-gate reporting per included surface, including native coverage, expected bridge use, unexpected bridge hits, duplicate ownership risks, unsupported behavior, active conflicts, and unresolved blockers.
- **FR-031**: Diagnostics MUST include contribution summaries, active state, placement decisions, lifecycle state, conflicts, disabled/degraded reasons, compatibility bridges, migration gates, and bounded recent outcomes across all included specialized surfaces.
- **FR-032**: Diagnostics MUST exclude settings values, secrets, user-entered text, local paths, raw selectors beyond safe identifiers, URLs with private data, executable callback details, live UI handles, media buffers, recordings, raw song filenames, and plugin-private payloads.
- **FR-033**: Diagnostics MUST remain bounded in size while preserving current visible state, active failures, active conflicts, active compatibility bridges, blocked migration gates, and at least five recent critical outcomes per included surface group.
- **FR-034**: The system MUST expose clear user-facing unavailable states for missing settings panels, disabled controls, conflicting shortcuts, unavailable commands, incompatible overlays, unavailable panels, failed visualization providers, blocked tour targets, stale library actions, and plugin-disabled surfaces.
- **FR-035**: The feature MUST NOT introduce browser URL routing, new account or permission concepts, external publication workflows, or broad visual redesign of the existing screens.
- **FR-036**: The feature MUST preserve existing user-visible legacy UI behavior during migration when it can be safely represented and does not conflict with a native contribution.
- **FR-037**: Hosted interactive surfaces MUST provide accessible names, deterministic keyboard focus behavior, escape or close behavior for transient UI, and reduced-motion-safe behavior for tours and overlays.

### Key Entities *(include if feature involves data)*

- **Specialized UI Contribution**: A plugin-declared record for one included UI/UX surface with stable identity, owner, surface, safe display metadata, placement or applicability, status, lifecycle policy, compatibility mode, and support summary.
- **Settings Panel**: A contribution that represents where a plugin-owned settings panel appears and how it is described, shown, hidden, and diagnosed without owning the panel's private values.
- **Player Control**: A contribution that represents a command or control surface in player chrome with region, enabled state, command intent, and conflict policy.
- **Player Panel**: A contribution that represents a visible player-side panel with placement slot, focus behavior, lifecycle, and teardown expectations.
- **Player Overlay**: A contribution that represents layered visual output over player content with visibility, layer, compatibility, hit-testing, and cleanup metadata.
- **Keyboard Shortcut**: A contribution that represents a key or code binding with scope, active context, priority, help metadata, conflict state, and cleanup expectations.
- **Command Entry**: A contribution that represents a user-triggered action exposed through keyboard help, command surfaces, panels, controls, or library content with applicability, user-action requirements, delegated capability summary when needed, and safe outcomes.
- **Visualization UX Provider**: A contribution that represents how a renderer appears in picker, auto-match, fallback, and per-context selection flows without exposing renderer internals.
- **Guided Tour**: A contribution that represents an inspectable, user-started guided workflow with eligibility, target availability, active state, and cleanup behavior.
- **Library Action**: A contribution that represents a user-triggered action attached to applicable library content with visibility, availability, optional delegated capability summary, and safe outcome summaries.
- **Compatibility Bridge**: A diagnostics-only record that maps known legacy UI/UX behavior to a specialized host during migration.
- **Migration Gate**: A readiness summary showing whether a legacy surface can be removed based on native coverage, bridge activity, conflicts, unsupported behavior, and unresolved blockers.
- **Diagnostic Snapshot**: A bounded, redaction-safe support record containing current state, recent outcomes, conflicts, bridge hits, and migration gates for included surfaces.
- **Accessibility Contract**: The required safe metadata and behavior for hosted interactive UI, including accessible names, keyboard focus expectations, transient-surface close behavior, and reduced-motion-safe tour or overlay operation.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 95% of valid specialized UI/UX contribution registrations appear in prompt-free inspection within 250 ms during normal local app use.
- **SC-002**: Re-registering the same contribution identity 10 times results in exactly one active record and no duplicate visible UI in 100% of focused lifecycle scenarios.
- **SC-003**: Settings panel inspections expose placement, lifecycle, compatibility, and backup/import summaries while revealing zero plugin-owned setting values in 100% of redaction tests.
- **SC-004**: Player controls, panels, overlays, shortcuts, and command entries sharing a region, slot, layer, scope, or active context render or activate in deterministic order in 100% of repeated reload and plugin hydration scenarios with the same declarations.
- **SC-005**: Leaving the player, disabling a plugin, or switching to an incompatible context cleans up inactive controls, panels, overlays, shortcut handlers, command entries, listeners, timers, and focus state in 100% of automated lifecycle scenarios.
- **SC-006**: Shortcut and command conflict scenarios select the same active winner, disabled losers, help metadata, and safe reasons in 100% of repeated focused tests.
- **SC-007**: Visualization manual selection, auto-match, failure fallback, and per-context selection scenarios produce deterministic outcomes and safe diagnostics in 100% of focused tests.
- **SC-008**: Guided tours never start without explicit user action in 100% of eligibility, app-load, screen-entry, and plugin-hydration scenarios.
- **SC-009**: Library actions appear only for applicable visible content and return safe outcome categories in 100% of focused stale, unavailable, cancelled, denied, delegated, failed, and successful action scenarios.
- **SC-010**: Covered legacy settings, player, shortcut, command, overlay, visualization, tour, and library surfaces exercised by migration tests produce compatibility bridge records in 100% of covered scenarios.
- **SC-011**: Native records supersede equivalent compatibility-backed records without duplicate visible UI in 100% of mixed native-plus-legacy validation scenarios.
- **SC-012**: Diagnostics snapshots for all included surfaces remain under 100 KB while preserving current state, active failures, active conflicts, active bridges, blocked migration gates, and at least five recent critical outcomes per surface group.
- **SC-013**: Diagnostics redaction validation finds zero occurrences of settings values, secrets, user text, local paths, raw selectors beyond safe identifiers, URLs with private data, callback details, live handles, media buffers, recordings, raw song filenames, or plugin-private payloads.
- **SC-014**: A plugin author can migrate one representative settings panel, player control, player panel, overlay, shortcut, command entry, visualization provider, guided tour, and library action using documented recipes without relying on private app internals.
- **SC-015**: Normal app smoke testing can load settings, enter the player, switch visualization state, open and close a managed panel or overlay, inspect shortcut/command help, inspect a guided/library action, and export diagnostics without new user-visible UI host errors.
- **SC-016**: Accessibility validation confirms hosted controls, panels, overlays, shortcut help, command surfaces, tours, and library actions expose accessible names, deterministic keyboard focus/restore behavior, escape or close behavior for transient UI, and reduced-motion-safe tour/overlay behavior in 100% of focused scenarios.

## Assumptions

- The shared UI contribution substrate and the native navigation/plugin-screen host are already available from earlier slices.
- This feature focuses on specialized hosting, migration state, lifecycle policy, support diagnostics, and plugin author contracts; it does not redesign every screen visually.
- Settings values, validation, persistence, backup data, and import mutation remain plugin-owned; the host owns only safe panel metadata, placement, visibility, lifecycle, and summaries.
- Player controls, panels, overlays, shortcuts, commands, and visualization providers may have plugin-owned behavior that remains private behind safe contribution metadata and lifecycle outcomes.
- Guided tours and library actions require explicit user action before starting workflows or mutating user-visible state.
- Privileged or long-running command and library action work remains owned by existing capability hosts; this feature owns only UI registration, availability, user-action dispatch, and safe outcome reporting for that work.
- Compatibility bridging is limited to known legacy fields, globals, and registration points that can be safely attributed; arbitrary DOM mutation is not a supported native contribution path.
- Existing legacy UI behavior remains reachable during migration when it can be safely represented and does not conflict with a native record.
- Inspection and diagnostics are intended to be prompt-free and side-effect-free.
- Hosted surfaces are expected to meet baseline accessibility behavior even when the detailed plugin-owned content remains private to the plugin.
- Browser storage may be unavailable; persisted choices or ordering preferences must degrade to in-memory behavior without breaking core UI flows.
- Later planning may split this specification into multiple delivery phases, but each user story remains independently testable and valuable.
