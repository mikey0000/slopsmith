# Data Model: UI Contribution Host

## UI Contribution

A plugin-declared unit of UI participation managed by the host.

**Fields**:
- `contributionId`: Stable id unique within the plugin across all surfaces.
- `pluginId`: Owning plugin id or `core` for core-owned contributions.
- `surface`: One of `navigation`, `plugin-screen`, `settings-panel`, `player-control`, `player-panel`, `player-overlay`, `shortcut`, `tour`.
- `region`: Named placement area within the surface.
- `logicalKey`: Optional migration key used to supersede a compatibility-backed contribution.
- `label`: Safe display label for local UI/diagnostics.
- `icon`: Optional safe icon name or summary; no raw markup required in diagnostics.
- `priority`: Numeric or named policy priority used for deterministic ordering.
- `before` / `after`: Optional contribution ids for relative ordering.
- `lifecyclePolicy`: Mount/unmount/visibility/focus/teardown behavior summary.
- `compatibilityMode`: `native`, `compatibility`, or `superseded`.
- `status`: Current lifecycle state.
- `enabled`: Whether policy/user/plugin state allows activation.
- `capabilities`: Surface-specific safe metadata such as shortcut key/scope, tour screens, overlay layer intent, or panel focus intent.
- `diagnosticSummary`: Redaction-safe summary for support views.

**Validation rules**:
- `contributionId`, `pluginId`, `surface`, and `region` are required.
- `contributionId` is unique per plugin across every surface.
- Unknown surfaces or regions are rejected or degraded with safe reasons.
- Raw UI object handles, callback bodies, settings values, local paths, and arbitrary plugin payloads are not stored in diagnostics.
- Re-registering the same plugin id + contribution id updates an existing contribution only if it represents the same logical contribution.

**Relationships**:
- Belongs to one `Surface` and one `Region`.
- Has one current `Lifecycle State`.
- May participate in one or more `Contribution Outcome` records.
- May supersede or be superseded by a `Compatibility Bridge` record through `logicalKey`.

## Surface

A supported family of UI contribution behavior.

**Allowed values**:
- `navigation`
- `plugin-screen`
- `settings-panel`
- `player-control`
- `player-panel`
- `player-overlay`
- `shortcut`
- `tour`

**Validation rules**:
- Settings panels are metadata/placement only; settings values, validation, persistence, backup, and import are out of scope.
- Tours may become eligible and visible, but starting a tour requires explicit user action.
- Shortcut scopes and panel scopes must resolve to known app contexts or become degraded.
- Overlay/panel contributions must declare layering/focus intent without exporting live UI handles.

## Region

A named placement zone within a surface.

**Fields**:
- `surface`
- `regionId`
- `label`
- `availability`: `available`, `pending`, `unavailable`, or `disabled`.
- `conflictPolicy`: How conflicts are resolved; this feature uses deterministic highest-priority winner selection.
- `activeContributionIds`
- `degradedContributionIds`

**Validation rules**:
- Unknown regions keep contributions pending or degraded instead of failing the whole host.
- Region ordering must be stable across repeated reloads and hydration cycles.

## Placement Policy

Rules that decide order, active winner, and degraded losers.

**Fields**:
- `priority`
- `before` / `after`
- `tieBreakKey`: Stable key derived from plugin id and contribution id.
- `conflictGroup`: Optional scope/layer/target group where only one contribution can be active.
- `winnerContributionId`
- `loserContributionIds`

**Validation rules**:
- Highest policy-priority contribution wins a conflict.
- Ties resolve deterministically by stable tie-break key.
- Lower-priority conflicts are marked degraded or disabled with safe reasons.
- Cyclic before/after constraints produce deterministic fallback ordering and diagnostics.

## Lifecycle State

The current state of a contribution.

**States**:
- `registered`: Metadata accepted but not yet placed.
- `pending`: Waiting for a region, screen, player state, target, or plugin dependency.
- `mounted`: UI is mounted but not necessarily visible.
- `visible`: UI is active and visible or eligible.
- `hidden`: UI is mounted or known but hidden by current app state.
- `disabled`: User, policy, plugin state, or host validation prevents activation.
- `degraded`: Contribution is present but lower priority, partially supported, or missing optional targets.
- `failed`: Mount, visibility, or teardown failed.
- `stale`: Owner plugin or underlying host target disappeared.
- `superseded`: Native or higher-priority contribution owns visible state.
- `unmounted`: Host completed teardown.

**Transitions**:
- `registered -> pending|mounted|disabled|degraded`
- `pending -> mounted|disabled|stale|failed`
- `mounted -> visible|hidden|unmounted|failed`
- `visible -> hidden|degraded|disabled|unmounted|failed`
- `hidden -> visible|unmounted|disabled|stale`
- `degraded -> visible|disabled|superseded|unmounted`
- `failed -> unmounted|disabled`
- `stale -> unmounted`

## Compatibility Bridge

A diagnostics-only record mapping known legacy UI behavior to the contribution host.

**Fields**:
- `bridgeId`
- `surface`
- `legacySurface`
- `pluginId`
- `source`: Manifest field or explicit legacy entry point.
- `logicalKey`
- `status`: `expected`, `active`, `used`, `superseded`, `unsupported`, or `removed`.
- `hitCount`
- `supersededBy`: Native contribution id when visible state belongs to native contribution.
- `reason`: Bounded safe reason.

**Validation rules**:
- Known manifest fields and explicit legacy entry points may become compatibility-backed contributions.
- Arbitrary direct UI mutation outside known entry points is not modeled as a managed contribution.
- Bridge hits never grant active behavior by themselves.
- Diagnostics must not include raw plugin payloads or live UI handles.

## Contribution Outcome

A bounded safe record of a host decision or failure.

**Fields**:
- `outcomeId`
- `time`
- `pluginId`
- `contributionId`
- `surface`
- `operation`: `register`, `update`, `unregister`, `place`, `mount`, `show`, `hide`, `focus`, `teardown`, `conflict`, `bridge`, `diagnostics`.
- `status`: Canonical outcome such as `handled`, `degraded`, `disabled`, `unsupported`, `duplicate`, `conflict`, `superseded`, `stale`, `failed`, or `timeout`.
- `reason`: Bounded safe reason.

**Validation rules**:
- Retain at least five recent critical outcomes in diagnostics.
- Trim older non-critical outcomes first when diagnostics approach the size limit.

## Diagnostics Snapshot

The redaction-safe exported state for support and Capability Inspector.

**Fields**:
- `schema`: `slopsmith.ui_contributions.diagnostics.v1`.
- `limits`: Includes max bytes and retention policy summary.
- `surfaces`: Summary by surface and region.
- `contributions`: Current contribution summaries.
- `conflicts`: Active conflict decisions and degraded losers.
- `bridges`: Compatibility bridge summaries and hit counts.
- `recentOutcomes`: Bounded recent outcomes.
- `notes`: Safe warnings such as storage unavailable or unsupported direct mutation detected.

**Validation rules**:
- Snapshot stays under 64 KB.
- Preserve current contributions, active conflicts, active bridges, and at least five critical outcomes.
- Exclude settings values, secrets, local paths, live UI object handles, executable callback details, and arbitrary plugin-private payloads.

## Migration Gate

A measurable readiness signal for retiring legacy UI paths.

**Fields**:
- `surface`
- `legacyEntryPoint`
- `nativeCoverage`: Whether native contributions supersede normal usage.
- `unexpectedBridgeHits`: Count of legacy hits outside known compatibility-only listeners.
- `duplicateMountsDetected`
- `readyForRemoval`
- `blockingReasons`

**Validation rules**:
- A legacy entry point is not ready for removal while unexpected bridge hits, duplicate mounts, unresolved conflicts, or unsupported native coverage remain.
