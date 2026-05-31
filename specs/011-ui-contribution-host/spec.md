# Feature Specification: UI Contribution Host

**Feature Branch**: `011-ui-contribution-host`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Continue with the next slice: UI contribution host: migrate navigation, plugin screens, player controls, player panels, overlays, shortcuts, and guided tours under placement/lifecycle policy"

## Clarifications

### Session 2026-05-31

- Q: Should settings-facing plugin panels be included in this slice or deferred to a later settings host? → A: Include settings-facing plugin panel contributions as metadata/placement only; settings values and backup/import behavior stay out of scope.
- Q: How should the host resolve conflicting contributions in the same region or scope? → A: The highest policy-priority contribution wins deterministically; conflicting lower-priority contributions are degraded or disabled with safe diagnostics.
- Q: How should guided tours start when they become eligible? → A: Guided tours may be eligible and visible, but they must start only from a user action.
- Q: How broad should legacy compatibility bridging be for existing UI integrations? → A: Bridge known legacy surfaces and explicit legacy entry points; arbitrary direct UI mutations are only reported as unsupported if detected.
- Q: How should contribution IDs be scoped for uniqueness? → A: Contribution IDs are unique per plugin across all surfaces.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Register UI Contributions (Priority: P1)

Plugin authors can register navigation items, plugin screens, player controls, player panels, overlays, shortcuts, and guided tours as named UI contributions with a declared placement, priority, lifecycle behavior, and compatibility mode. The host accepts valid contributions, rejects unsafe or ambiguous definitions, and exposes the resulting contribution list for diagnostics and support.

**Why this priority**: A shared contribution registry is the MVP foundation. Without it, each UI surface remains a private integration point and later placement, teardown, and conflict rules have nothing consistent to operate on.

**Independent Test**: Register representative contributions for each supported surface, inspect the host state, and verify that valid contributions appear with stable identity while invalid or duplicate contributions are rejected or degraded with safe reasons.

**Acceptance Scenarios**:

1. **Given** a plugin with valid navigation, screen, control, panel, overlay, shortcut, and tour contributions, **When** the plugin registers them, **Then** the host records each contribution with its plugin identity, surface, placement region, priority, enabled state, and lifecycle policy.
2. **Given** a plugin submits a contribution with missing identity, unsupported surface, unsafe target selector, duplicate identity, or malformed placement data, **When** registration is attempted, **Then** the host refuses or degrades that contribution and records a safe diagnostic outcome without affecting other valid contributions.
3. **Given** no plugin has registered a contribution for a surface, **When** users or support tools inspect that surface, **Then** the host reports an empty but healthy contribution state rather than relying on legacy UI state.

---

### User Story 2 - Place And Manage Contributions Predictably (Priority: P2)

Users see plugin UI in predictable locations, with deterministic ordering and consistent visibility behavior as they move between the library, settings, player, plugin screens, panels, overlays, and guided tours. The host owns mounting, unmounting, focus, visibility, and teardown so repeated plugin hydration or screen changes do not duplicate UI elements or leave stale shortcuts/listeners behind.

**Why this priority**: Once contributions can be registered, the next user-visible value is making plugin UI predictable and resilient during normal navigation and playback workflows.

**Independent Test**: Register multiple contributions with overlapping regions and priorities, switch between app screens and player states, enable/disable contributions, and verify ordering, visibility, focus restoration, and teardown without duplicate mounted UI, shortcut, overlay, or tour artifacts.

**Acceptance Scenarios**:

1. **Given** multiple plugins register contributions for the same region, **When** the host renders that region, **Then** contributions appear in deterministic policy order and any mutually conflicting lower-priority contributions are degraded or disabled with a safe reason.
2. **Given** a user navigates away from a plugin screen or player view, **When** the contribution becomes inactive, **Then** the host runs the declared teardown behavior and removes or hides mounted UI, shortcuts, overlays, panels, and tour state.
3. **Given** a plugin script hydrates more than once, **When** it re-registers the same contribution identities, **Then** the host updates the existing contribution records instead of creating duplicate UI, listeners, shortcuts, panels, overlays, or tour steps.
4. **Given** a contribution is disabled by policy, user action, missing dependency, or plugin unload, **When** the affected region renders, **Then** the contribution is not active and the host reports why it is unavailable.
5. **Given** a guided tour contribution becomes eligible, **When** no user has explicitly started it, **Then** the host may show it as available but does not start the tour automatically.

---

### User Story 3 - Preserve Legacy UI During Migration (Priority: P3)

Existing plugins that still use known legacy navigation, screen, settings, shortcut, overlay, visualization-adjacent, panel, or tour surfaces continue to work during migration. The host attributes explicit legacy fields and legacy registration/mutation entry points through compatibility records so maintainers can see which plugins still depend on old surfaces and remove bridges only after normal usage shows no unexpected legacy hits.

**Why this priority**: The migration must not break existing plugin UI while the ecosystem adopts native contribution declarations.

**Independent Test**: Load compatibility-backed legacy contributions alongside native contributions, confirm native contributions own visible state when they represent the same logical UI, and verify compatibility bridge hits are diagnostics-only and do not create duplicate visible controls or panels.

**Acceptance Scenarios**:

1. **Given** a legacy plugin declares or mutates navigation/screen/settings/player UI through known supported fields or explicit legacy entry points, **When** the host observes that behavior, **Then** the host represents it as a compatibility-backed contribution and records bridge hit counts.
2. **Given** a native contribution and a legacy contribution represent the same logical UI, **When** both are present, **Then** the native contribution owns the visible placement and the legacy contribution remains diagnostics-only or superseded.
3. **Given** a bridge records legacy use, **When** diagnostics are exported, **Then** bridge entries identify the surface, plugin, status, reason, and hit count without exposing user-private data.

---

### User Story 4 - Diagnose Contribution State Safely (Priority: P4)

Users, maintainers, and support tools can inspect UI contribution state, placement decisions, lifecycle outcomes, conflicts, compatibility bridge hits, and recent failures without receiving raw UI internals, user-entered settings, local paths, secrets, or plugin-private values.

**Why this priority**: UI migrations are hard to debug without a safe diagnostic view, especially when duplicate mounts, missing screens, shortcut conflicts, and overlay layering issues are intermittent.

**Independent Test**: Produce diagnostics from active, disabled, conflicting, legacy-backed, and failed contributions and confirm required summaries remain present while sensitive or oversized values are excluded.

**Acceptance Scenarios**:

1. **Given** active and inactive contributions across all supported surfaces, **When** diagnostics are inspected or exported, **Then** summaries include contribution identity, plugin, surface, region, status, policy outcome, lifecycle state, compatibility mode, and bounded recent outcomes.
2. **Given** conflicting shortcuts, overlapping overlays, missing mount targets, or failed teardown, **When** the host records the outcome, **Then** diagnostics distinguish conflict, unavailable, disabled, stale, failed, unsupported, duplicate, and superseded cases with safe reasons.
3. **Given** a contribution payload contains user-private or plugin-private values, **When** diagnostics are generated, **Then** the snapshot excludes settings values, text entered by the user, secrets, local paths, raw selectors beyond safe identifiers, live UI object handles, executable callback details, and arbitrary plugin payloads.

### Edge Cases

- A plugin registers two contributions with the same contribution id but different surfaces or regions; the host treats the second registration as an update only when it represents the same contribution, otherwise it rejects or degrades it as a duplicate.
- Two plugins request the same order slot or mutually incompatible before/after ordering.
- A contribution targets a screen, player state, panel, overlay anchor, or tour target that is not currently available.
- A contribution is registered before the host surface exists and later becomes mountable.
- A plugin unloads, is disabled, or fails halfway through mounting or teardown.
- A user switches screens while an overlay, guided tour, shortcut panel, or player panel is active.
- A native contribution supersedes a legacy contribution with the same logical key.
- A plugin directly mutates UI outside known legacy entry points; the host may report unsupported legacy behavior if detected but does not model it as a managed contribution.
- Browser storage or persisted ordering preferences are unavailable.
- Diagnostics reach size limits while preserving current contribution state and recent critical failures.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a single contribution host for navigation entries, plugin screens, settings-facing plugin panels, player controls, player panels, player overlays, keyboard shortcuts, and guided tours.
- **FR-002**: Plugins MUST be able to register, update, unregister, enable, disable, and inspect UI contributions using stable contribution identities scoped to the contributing plugin.
- **FR-003**: Each contribution MUST declare a supported surface, placement region, safe display label or icon summary, lifecycle policy, compatibility mode, and ordering metadata.
- **FR-004**: The host MUST validate contribution metadata and reject or degrade malformed, ambiguous, unsupported, duplicate, or unsafe contributions with a safe diagnostic reason.
- **FR-005**: The host MUST render or expose contributions in deterministic order using region, priority, before/after constraints, and stable tie-breaking rules.
- **FR-006**: The host MUST keep contribution lifecycle state explicit, including registered, pending, mounted, visible, hidden, disabled, degraded, failed, stale, unmounted, and superseded states.
- **FR-007**: The host MUST mount, unmount, hide, show, focus, blur, and tear down contributions according to the active app screen, player state, plugin state, and declared lifecycle policy.
- **FR-008**: Re-registering the same contribution identity MUST update the existing contribution rather than creating duplicate UI elements, shortcut handlers, overlay layers, panel instances, tour steps, listeners, or timers.
- **FR-009**: The host MUST support prompt-free listing and inspection of contribution state without mounting new UI, starting tours, opening panels, changing screens, or mutating plugin-owned settings.
- **FR-010**: The host MUST prevent disabled, unavailable, incompatible, or failed contributions from executing active UI behavior while preserving enough state to explain the decision.
- **FR-011**: The host MUST coordinate shortcut contributions by scope and active context, including conflict detection, panel-scoped activation, help-panel metadata, and cleanup when the owning contribution deactivates.
- **FR-012**: The host MUST coordinate overlay and panel contributions with visibility, layering, focus, z-order, hit-testing intent, and teardown policies so multiple contributions can coexist predictably.
- **FR-013**: The host MUST coordinate guided tour contributions with eligibility, target availability, current screen, start/stop lifecycle, and cleanup when the user navigates or the contributing plugin unloads.
- **FR-014**: The host MUST preserve known legacy UI behavior through compatibility-backed contribution records during migration, limited to explicit legacy manifest fields, supported legacy globals, and host-observed legacy registration points.
- **FR-015**: When a native contribution and compatibility-backed contribution represent the same logical UI, the native contribution MUST own visible placement while the compatibility record remains available for diagnostics.
- **FR-016**: The host MUST record compatibility bridge hits for legacy navigation, screen, settings, player control, player panel, overlay, shortcut, and tour surfaces.
- **FR-017**: Diagnostics MUST include contribution summaries, placement decisions, lifecycle states, conflicts, disabled/degraded reasons, compatibility bridge hits, and bounded recent outcomes.
- **FR-018**: Diagnostics MUST exclude user-entered setting values, secrets, local paths, arbitrary plugin payloads, live UI object handles, executable callback details, and plugin-private state.
- **FR-019**: Diagnostics MUST remain bounded in size while preserving current contribution state, active conflicts, active compatibility bridges, and recent critical failures.
- **FR-020**: The host MUST provide migration/removal-gate reporting that shows which legacy surfaces are still active, which native contributions supersede them, and whether normal usage still produces unexpected bridge hits.
- **FR-021**: The host MUST expose clear user-facing failure states for contributions that cannot appear because of missing targets, unsupported screen/player state, disabled plugin state, policy conflict, or host validation failure.
- **FR-022**: The host MUST avoid changing plugin-owned settings or private UI state except through explicit contribution lifecycle actions requested by the plugin or user.
- **FR-023**: Settings-facing plugin panel contributions MUST be limited to placement, visibility, lifecycle, and diagnostics metadata; settings values, validation, persistence, backup, and import behavior are out of scope for this slice.
- **FR-024**: When contributions conflict in the same region, scope, layer, or placement target, the host MUST select the highest policy-priority contribution as the active winner using stable tie-breaking and MUST mark conflicting lower-priority contributions degraded or disabled with safe diagnostics.
- **FR-025**: Guided tour contributions MUST be eligible, inspectable, and visible as available without auto-starting; the host MUST start a guided tour only after an explicit user action.
- **FR-026**: Arbitrary direct UI mutations outside known legacy entry points MUST NOT be modeled as managed contributions; when detected, they MAY be reported as unsupported legacy behavior with a safe diagnostic reason.
- **FR-027**: Contribution IDs MUST be unique per plugin across all supported surfaces; a plugin MUST NOT use the same contribution ID for different navigation, screen, settings, control, panel, overlay, shortcut, or tour contributions.

### Key Entities *(include if feature involves data)*

- **UI Contribution**: A plugin-declared unit of UI participation with a contribution id unique within the plugin across all surfaces, plugin id, surface, region, label/icon summary, ordering metadata, lifecycle policy, compatibility mode, enabled state, and safe diagnostics summary.
- **Surface**: A supported UI area such as navigation, plugin screen, settings panel, player control, player panel, player overlay, shortcut, or guided tour.
- **Region**: A named placement zone within a surface, such as primary navigation, plugin screens, settings plugin panels, player control bar, player panel area, overlay layer, shortcut scope, or tour registry.
- **Placement Policy**: The ordering and conflict rules that decide where and whether a contribution appears.
- **Lifecycle State**: The current state of a contribution from registration through pending, mounted, visible, hidden, disabled, degraded, failed, stale, superseded, and unmounted.
- **Compatibility Bridge**: A diagnostics-only record that maps observed legacy UI behavior to the new contribution host during migration.
- **Contribution Outcome**: A bounded safe record of registration, placement, mount, visibility, teardown, conflict, bridge, or failure decisions.
- **Migration Gate**: A measurable readiness signal showing whether a legacy UI surface can be removed or kept based on native coverage and bridge-hit activity.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 95% of valid contribution registrations across supported surfaces are visible in host inspection within 250 ms during normal local app use.
- **SC-002**: Re-registering the same contribution identity 10 times results in exactly one active contribution record and no duplicate visible UI for that identity.
- **SC-003**: Screen changes, player navigation, and plugin disable/unload flows clean up inactive contributions with no duplicate shortcuts, panels, overlays, tours, or visible controls in 100% of automated lifecycle scenarios.
- **SC-004**: Contributions sharing a region render in deterministic order in 100% of repeated reloads and hydration cycles using the same input declarations.
- **SC-005**: Shortcut, overlay, panel, and placement conflicts select the same winner and report the same degraded or disabled losers in 100% of repeated focused conflict scenarios.
- **SC-006**: Compatibility-backed legacy UI usage is represented in diagnostics with bridge hit counts for 100% of covered legacy surfaces exercised by migration tests.
- **SC-007**: Exported diagnostics for contribution state stay under 64 KB while preserving current active contributions, active conflicts, active bridges, and at least the five most recent critical outcomes.
- **SC-008**: Diagnostics redaction tests find zero occurrences of user-entered setting values, secrets, local paths, live UI object handles, executable callback details, or arbitrary plugin-private payloads.
- **SC-009**: A plugin author can migrate a simple navigation entry, plugin screen, player control, shortcut, overlay, and tour contribution using documented recipes without relying on private app internals.
- **SC-010**: In app smoke testing, the app loads with the contribution host enabled and no new user-visible errors from empty contribution state or compatibility-backed legacy UI.

## Assumptions

- The first slice defines a shared contribution substrate and core host behavior for the listed UI surfaces; deeper visual redesign of each surface is out of scope.
- Settings-facing plugin panels are included only as contribution metadata and placement surfaces; settings value handling, backup/import policy, and settings data migration remain out of scope.
- Guided tours participate in registration, eligibility, target availability, lifecycle cleanup, and diagnostics, but they do not auto-start when eligibility conditions become true.
- Compatibility bridging is limited to known legacy surfaces and explicit legacy entry points; arbitrary direct UI mutation is not a supported migration path for managed contributions.
- Existing legacy plugin UI paths remain available during migration and are represented as compatibility-backed contributions rather than removed immediately.
- Native contribution metadata is safe to display locally when it contains labels, icons, surface names, regions, status, and plugin ids; user-entered settings and plugin-private payloads remain private.
- Contribution inspection is intended to be prompt-free and side-effect-free.
- The host can use existing app navigation, player, shortcut, overlay, and tour concepts as the source of current screen/player state while keeping plugin-owned implementation details private.
- A later implementation plan may split the work into narrower domain modules, but this specification treats the UI contribution host as one user-facing migration slice.
