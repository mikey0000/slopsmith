# Data Model: Specialized UI/UX Hosts

## Specialized UI Contribution

Represents one plugin-owned or compatibility-backed UI/UX participation record for an included surface.

**Fields**:
- `id`: stable contribution id unique within the plugin across all included specialized surfaces
- `pluginId`: safe owner id; `core` for core-owned records
- `surface`: one of `settings-panel`, `player-control`, `player-panel`, `player-overlay`, `keyboard-shortcut`, `command`, `visualization`, `tour`, `library-action`
- `logicalKey`: stable key used for native-over-legacy supersession
- `label`: safe display label or icon summary
- `status`: `registered`, `active`, `visible`, `hidden`, `disabled`, `degraded`, `failed`, `stale`, `superseded`, `unavailable`
- `compatibility`: `native`, `compatibility`, or `core`
- `priority`: deterministic ordering value
- `order`: optional before/after or slot metadata, sanitized to safe ids
- `availability`: safe availability summary
- `lifecyclePolicy`: hide, teardown, retain, or surface-specific policy
- `accessibility`: accessibility contract summary
- `diagnosticSummary`: redaction-safe support summary

**Relationships**:
- May have one surface-specific detail record.
- May supersede or be superseded by a compatibility bridge with the same `logicalKey`.
- Produces contribution outcomes and may affect migration gates.

**Validation rules**:
- `id`, `pluginId`, and `surface` are required.
- `id` is unique per plugin across included surfaces.
- Unsafe display metadata, raw selectors, callbacks, live handles, arbitrary payloads, and private values are rejected or summarized.
- Native records own visible placement over equivalent compatibility records.

## Settings Panel

Represents metadata and lifecycle for a plugin-owned settings panel.

**Fields**:
- `panelId`, `pluginId`, `label`, `region`, `visibility`, `lifecycleState`
- `backupImportSummary`: safe summary of opt-in files or browser storage class, not values
- `redactionClass`: safe category for diagnostics
- `unavailableReason`: safe reason when blocked or disabled

**Validation rules**:
- Host does not read, validate, persist, export, import, or mutate setting values.
- Backup/import summary is metadata only and must not include local paths or values.

## Player Control

Represents a managed control in player chrome.

**Fields**:
- `controlId`, `pluginId`, `region`, `commandIntent`, `enabled`, `visibilityConditions`, `priority`
- `conflictState`, `disabledReason`, `accessibility`

**Validation rules**:
- Must declare an accessible name or safe icon label.
- Mutating commands require user-action metadata.
- Conflicts resolve deterministically by policy priority and stable tie-breaks.

## Player Panel

Represents a managed player-side panel.

**Fields**:
- `panelId`, `pluginId`, `slot`, `focusPolicy`, `visibilityPolicy`, `lifecycleState`, `teardownPolicy`
- `availability`, `unavailableReason`, `accessibility`

**State transitions**:
- `registered` -> `visible` when context and availability match
- `visible` -> `hidden` or `unmounted` on player exit, plugin disable, or incompatible context
- Any state -> `failed` on lifecycle error

## Player Overlay

Represents layered output over player/highway content.

**Fields**:
- `overlayId`, `pluginId`, `anchor`, `layerIntent`, `zOrderPolicy`, `visibilityConditions`
- `rendererCompatibility`, `hitTestingIntent`, `lifecycleState`, `cleanupPolicy`, `accessibility`

**Validation rules**:
- Must declare whether it blocks pointer/keyboard interaction or is visual-only.
- Must declare reduced-motion-safe behavior when animated.
- Renderer compatibility is a safe summary, not a renderer handle.

## Keyboard Shortcut

Represents a key binding and its active context.

**Fields**:
- `shortcutId`, `pluginId`, `keySummary`, `scope`, `activeContext`, `priority`
- `helpLabel`, `conflictState`, `lifecycleState`, `disabledReason`

**Validation rules**:
- Host coordinates global, screen, player, panel-scoped, and plugin-scoped activation.
- Inactive contexts cannot trigger stale handlers.
- Conflicts are deterministic and visible in help/diagnostics.

## Command Entry

Represents a user-triggered command surfaced through controls, panels, shortcut help, or library content.

**Fields**:
- `commandId`, `pluginId`, `label`, `applicability`, `userActionRequired`, `enabled`
- `delegatedCapability`: safe name/summary when delegated to jobs, privileged-capabilities, or another host
- `outcomeCategories`: safe terminal outcomes
- `conflictState`, `accessibility`

**Validation rules**:
- Privileged or long-running commands delegate execution to existing capability hosts.
- Host records intent and safe outcomes, not raw payloads or execution handles.

## Visualization UX Provider

Represents renderer provider metadata for picker, auto-match, fallback, and per-context selection.

**Fields**:
- `providerId`, `pluginId`, `label`, `manualEligibility`, `autoMatchSummary`
- `currentSelection`, `fallbackState`, `contextAvailability`, `compatibility`, `failureOutcome`

**State transitions**:
- `available` -> `selected` by user selection or auto-match
- `selected` -> `fallback` when provider fails, disappears, or is incompatible
- Compatibility record -> `superseded` when equivalent native record exists

## Guided Tour

Represents an inspectable, user-started guided workflow.

**Fields**:
- `tourId`, `pluginId`, `title`, `eligibility`, `targetAvailability`, `userActionRequired`
- `activeState`, `cleanupPolicy`, `compatibility`, `stopOutcome`, `accessibility`

**Validation rules**:
- Tours never start automatically from registration, app load, screen entry, eligibility, or plugin hydration.
- Missing or blocked targets prevent start with a safe reason.
- Animated tours must support reduced-motion-safe behavior.

## Library Action

Represents a user-triggered action attached to applicable library content.

**Fields**:
- `actionId`, `pluginId`, `label`, `applicabilityRuleSummary`, `enabled`, `placement`
- `userActionRequired`, `delegatedCapability`, `outcomeCategories`, `compatibility`, `unavailableReason`, `accessibility`

**Validation rules**:
- Appears only for applicable visible library content.
- Must handle stale song/library row state before activation.
- Privileged or long-running actions delegate execution to existing capability hosts.

## Compatibility Bridge

Diagnostics-only record for known legacy UI/UX behavior.

**Fields**:
- `bridgeId`, `surface`, `pluginId`, `legacySurface`, `logicalKey`, `status`
- `hitCount`, `lastHit`, `reason`, `supersededBy`

**Validation rules**:
- Known legacy fields and globals may become compatibility records when safely attributed.
- Arbitrary private DOM mutation is not modeled as managed UI and may be reported as unsupported.

## Migration Gate

Readiness summary for removing or retaining legacy surfaces.

**Fields**:
- `surface`, `nativeCoverage`, `expectedBridgeHits`, `unexpectedBridgeHits`, `duplicateOwnershipRisk`
- `unsupportedBehavior`, `activeConflicts`, `blockers`, `status`

**Validation rules**:
- A gate is ready only when native coverage exists, normal smoke has no unexpected bridge hits, duplicate ownership risk is clear, and diagnostics remain redaction-safe.

## Diagnostic Snapshot

Bounded support payload for all included specialized UI/UX surfaces.

**Fields**:
- `schema`: `slopsmith.specialized_ui_hosts.diagnostics.v1`
- `generatedAt`, `surfaces`, `currentVisibleState`, `activeConflicts`, `bridges`, `migrationGates`, `recentOutcomes`, `notes`, `limits`

**Validation rules**:
- Must stay under 100 KB.
- Must preserve current visible state, active failures, active conflicts, active bridges, blocked gates, and at least five recent critical outcomes per surface group.
- Must exclude settings values, secrets, user text, local paths, raw selectors beyond safe identifiers, private URLs, callbacks, handles, media buffers, recordings, raw song filenames, and plugin-private payloads.

## Accessibility Contract

Required safe metadata and behavior for hosted interactive surfaces.

**Fields**:
- `accessibleName`: safe label or label reference summary
- `focusPolicy`: focus target, restore behavior, or non-focusable summary
- `closePolicy`: escape/close behavior for transient UI
- `reducedMotion`: reduced-motion-safe behavior summary for tours and overlays
- `violations`: safe validation reasons

**Validation rules**:
- Interactive hosted surfaces require an accessible name.
- Transient surfaces require close/escape behavior and focus restore where focus is moved.
- Tours and animated overlays require reduced-motion-safe behavior.
