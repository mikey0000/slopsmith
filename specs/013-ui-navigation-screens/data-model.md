# Data Model: UI Navigation And Plugin Screens

## Navigation Entry

A safe, inspectable way for users to open a screen.

**Fields**:
- `pluginId`: Core owner id or contributing plugin id.
- `entryId`: Stable navigation identity scoped to `pluginId`.
- `label`: Safe display label or icon summary.
- `targetScreenId`: Screen target opened by the entry.
- `region`: Placement such as `primary-nav.plugins`.
- `priority`: Numeric or normalized ordering priority.
- `before` / `after`: Optional safe ordering constraints.
- `visibilityPolicy`: When the entry should be visible.
- `lifecyclePolicy`: How the target screen behaves when opened/left.
- `compatibilityMode`: `native`, `compatibility`, or `superseded`.
- `status`: `registered`, `visible`, `hidden`, `disabled`, `degraded`, `failed`, `stale`, or `superseded`.
- `safeReason`: Optional safe explanation for degraded/disabled/failed state.

**Relationships**:
- Opens one `Screen Target`.
- May be backed by one `Plugin Screen`.
- May supersede or be superseded by a `Compatibility Bridge` record.

**Validation Rules**:
- `entryId`, `pluginId`, `targetScreenId`, `region`, and safe label/icon summary are required.
- `entryId` is unique per plugin.
- `targetScreenId` must resolve to a registered plugin screen, known core screen, or compatibility-backed legacy screen.
- Unsafe display metadata, callback details, raw selectors, local paths, URLs, or plugin-private payloads are rejected or redacted.

## Plugin Screen

A plugin-owned screen that can become active in the app.

**Fields**:
- `pluginId`: Owning plugin id.
- `screenId`: Stable screen target id.
- `label`: Safe display label.
- `availability`: `available`, `disabled`, `unavailable`, `incompatible`, or `degraded`.
- `lifecyclePolicy`: `mounted-hidden`, `teardown-on-exit`, or a compatible host-normalized policy.
- `lifecycleState`: `registered`, `pending`, `active`, `visible`, `hidden`, `disabled`, `degraded`, `failed`, `stale`, `superseded`, or `unmounted`.
- `fallbackScreenId`: Optional safe restore fallback.
- `openedBy`: Safe navigation entry ids that can open this screen.
- `compatibilityMode`: `native`, `compatibility`, or `superseded`.
- `safeReason`: Optional safe reason for unavailable or failed states.

**Relationships**:
- May be opened by many `Navigation Entry` records.
- May provide one `Restore Fallback`.
- Produces `Navigation Transition` records when entered or left.

**Validation Rules**:
- `screenId`, `pluginId`, availability, and lifecycle policy are required for native screens.
- Legacy or unspecified screens default to `mounted-hidden` lifecycle behavior.
- A screen cannot become active when disabled, unavailable, incompatible, duplicate-owned, failed, or policy-blocked.
- Duplicate ownership of the same non-core `screenId` is degraded or blocked deterministically.

## Screen Target

A safe identifier for navigation, restore, diagnostics, and compatibility checks.

**Fields**:
- `screenId`: Stable safe id.
- `kind`: `core`, `plugin`, `legacy`, or `unknown`.
- `ownerId`: Core or plugin owner when known.
- `registrationState`: `registered`, `known-core`, `compatibility-backed`, or `unknown`.
- `safeReason`: Optional reason when unavailable.

**Validation Rules**:
- Unregistered targets are valid only when they are known core screens or compatibility-backed legacy screens.
- Unknown targets are blocked with `unavailable-target`.
- Browser URL/deep-link route identifiers are out of scope.

## Current Screen State

The host-owned summary of the active in-app screen.

**Fields**:
- `activeScreenId`: Current screen target.
- `ownerId`: Owning plugin/core id when known.
- `previousScreenId`: Most recent restorable screen target when safe.
- `fallbackScreenId`: Selected fallback for unavailable restore target.
- `transitionId`: Last transition id.
- `lifecycleState`: Current lifecycle state.
- `safeReason`: Optional unavailable/failure reason.

**State Transitions**:
- `idle -> pending` when navigation is requested.
- `pending -> active -> visible` when target validates and opens.
- `visible -> hidden` when another screen becomes active and lifecycle policy retains DOM.
- `visible -> unmounted` when lifecycle policy requires teardown.
- `pending|active|visible -> failed|stale|disabled` when target becomes unavailable.
- `failed|stale|disabled -> pending` when restore fallback is selected.

## Navigation Transition

A bounded, safe record of a screen-change attempt or result.

**Fields**:
- `transitionId`: Monotonic safe id.
- `fromScreenId`: Previous safe target when known.
- `toScreenId`: Requested safe target.
- `resolvedScreenId`: Actual target after fallback/supersession.
- `requesterId`: Core/plugin/user-safe requester id.
- `status`: `requested`, `completed`, `blocked`, `failed`, `restored`, `superseded`, or `stale`.
- `reason`: Safe reason category.
- `timestamp`: ISO timestamp.

**Validation Rules**:
- Must not include DOM handles, callback bodies, user-entered values, raw selectors, local paths, URLs, or plugin-private payloads.
- Recent transition history is bounded and trimmed while preserving current failures and critical outcomes.

## Restore Fallback

A safe target used when the prior screen is unavailable.

**Fields**:
- `pluginId`: Plugin that declared the fallback.
- `screenId`: Screen that owns the fallback rule.
- `fallbackScreenId`: Safe fallback target.
- `status`: `available`, `unavailable`, or `invalid`.
- `safeReason`: Optional reason.

**Validation Rules**:
- Fallback target must resolve to a registered screen, known core screen, or compatibility-backed legacy screen.
- If fallback is absent or unavailable, the host uses core library/home.

## Compatibility Bridge

Diagnostics-only record for known legacy navigation or plugin-screen behavior.

**Fields**:
- `bridgeId`: Stable bridge id.
- `pluginId`: Attributed plugin when known.
- `surface`: `navigation` or `plugin-screen`.
- `legacySurface`: Manifest field or legacy entry point.
- `logicalKey`: Safe logical identity for supersession.
- `status`: `expected`, `used`, `superseded`, `unsupported`, or `blocked`.
- `hitCount`: Bounded count.
- `safeReason`: Safe explanation.

**Validation Rules**:
- Bridge records never grant native screen ownership or bypass validation.
- Native records supersede equivalent compatibility-backed records.
- Unsupported or unknown legacy targets are diagnosed but not modeled as managed screens.

## Migration Gate

Readiness summary for removing legacy navigation/screen paths.

**Fields**:
- `gateId`: Stable gate id.
- `surface`: `navigation` or `plugin-screen`.
- `bridgeId`: Related compatibility bridge.
- `nativeCoverage`: `covered`, `partial`, or `missing`.
- `unexpectedHits`: Count or boolean summary.
- `duplicateOwnershipRisk`: Boolean.
- `unsupportedLegacy`: Boolean.
- `status`: `ready`, `blocked`, or `watching`.
- `safeReason`: Safe explanation.

**Validation Rules**:
- A gate cannot be `ready` while unexpected hits, duplicate ownership risk, unsupported legacy behavior, or missing native coverage remains.
- Gate diagnostics must remain redaction-safe and bounded.

## Diagnostic Snapshot

Support-safe summary of navigation/screen state.

**Fields**:
- `schema`: Versioned diagnostics schema.
- `currentScreen`: `Current Screen State` summary.
- `navigationEntries`: Redaction-safe entry summaries.
- `pluginScreens`: Redaction-safe screen summaries.
- `recentTransitions`: Bounded transition history.
- `compatibilityBridges`: Active bridge summaries.
- `migrationGates`: Gate summaries.
- `recentOutcomes`: Bounded critical outcomes.
- `limits`: Snapshot budget and retention policy.
- `notes`: Safe notes such as trimming notices.

**Validation Rules**:
- Snapshot target budget is 64 KB.
- Preserve current state, active failures, active conflicts, active bridges, blocked gates, and at least five recent critical outcomes.
- Exclude user-entered values, local paths, raw selectors beyond safe identifiers, callback details, live UI handles, arbitrary plugin payloads, and plugin-private state.
