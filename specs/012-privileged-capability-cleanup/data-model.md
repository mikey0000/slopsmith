# Data Model: Privileged Capability Cleanup

## Privileged Capability Surface

Represents a category of privileged behavior coordinated by the cleanup host.

**Fields**:

- `surfaceId`: stable enum value: `backend-route`, `plugin-lifecycle`, `media-import-export`, `recording`, `external-service`, `subprocess`.
- `label`: redaction-safe user-facing surface label.
- `riskClasses`: allowed risk classes for the surface.
- `defaultConfirmationRequirement`: whether fresh execution requires explicit user action.
- `legacyBridgeIds`: known legacy bridge ids for migration accounting.

**Validation rules**:

- Unknown surfaces are rejected or degraded as `unsupported`.
- Surface metadata must not contain local paths, filenames, URLs with secrets, command lines, or provider-private payloads.

**Relationships**:

- Has many `Privileged Participant` records.
- Has many `Compatibility Bridge Hit` records.
- Contributes to `Migration Gate` summaries.

## Privileged Participant

A plugin or core workflow that provides, requests, observes, or coordinates privileged behavior.

**Fields**:

- `participantId`: stable id unique within the host.
- `pluginId`: contributing plugin id or core owner id.
- `surfaceId`: privileged surface enum.
- `roles`: one or more of owner, provider, requester, observer, handler, validator.
- `operationClasses`: supported operation class ids.
- `riskClasses`: allowed risk classes for participant operations.
- `safeLabel`: bounded user-facing label.
- `safeSummary`: bounded user-facing description.
- `availability`: `available`, `degraded`, `unavailable`, `disabled`, or `incompatible`.
- `confirmationRequirement`: `required`, `not-required-for-inspection`, or `covered-by-workflow-scope`.
- `compatibilityMode`: `native`, `compatibility`, `superseded`, or `unsupported-legacy`.
- `safeReason`: bounded reason when unavailable, degraded, rejected, or blocked.
- `registeredAt`, `updatedAt`: timestamps.

**Validation rules**:

- `participantId`, `surfaceId`, at least one role, at least one operation class, safe label, and confirmation requirement are required.
- Operation classes and risk classes must be recognized by the host.
- Unsupported versions or unsafe metadata are degraded or rejected before provider callbacks can run.
- Provider-owned handlers, raw payloads, live handles, paths, command lines, URLs with secrets, and environment values are never stored in summaries or diagnostics.

**Relationships**:

- Owns or handles many `Privileged Operation` records.
- May be selected by `Provider Selection`.
- May supersede compatibility-backed participants with the same logical operation key.

## Privileged Operation

A normalized request for privileged behavior.

**Fields**:

- `operationId`: generated stable runtime id.
- `operationClass`: bounded operation class such as `route.mutate`, `plugin.enable`, `plugin.update`, `media.import`, `media.export`, `recording.start`, `service.request`, or `subprocess.run`.
- `surfaceId`: surface enum.
- `requesterId`: safe requester id.
- `participantId`: selected participant/provider id when resolved.
- `providerId`: selected provider id when different from participant id.
- `targetSummary`: safe target summary or pseudonymous target reference.
- `riskClass`: one of `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, `combined`.
- `includedRiskClasses`: required when `riskClass` is `combined`.
- `authorization`: `none`, `user-action`, or `approved-continuation`.
- `confirmationStatus`: current confirmation boundary status.
- `lifecycleState`: current privileged operation state.
- `outcome`: normalized outcome when available.
- `safeReason`: bounded human-readable reason.
- `jobRef`: safe reference to a `jobs` summary when execution is long-running.
- `createdAt`, `updatedAt`, `terminalAt`: timestamps.

**Validation rules**:

- Prompt-free operations must be read-only and cannot start provider work, writes, recording, downloads, external calls, or subprocesses.
- Fresh privileged execution requires `user-action` unless a matching workflow-bound continuation scope is still valid.
- `combined` requires at least two included risk areas and must disclose them in prompt/diagnostic summaries.
- Provider mismatch, target mismatch, workflow mismatch, risk escalation, or expired continuation scope blocks execution.
- Long-running operations requiring scheduling, progress, retry, cancellation, or recovery must link to `jobs` after authorization succeeds.

**State transitions**:

```text
idle -> pending-confirmation -> approved -> queued -> running -> completed
idle -> pending-confirmation -> denied
approved -> stale
approved -> provider-unavailable
queued/running -> cancellation-requested -> cancelled
queued/running -> failed | timed-out | orphaned | superseded
any non-terminal -> degraded
```

`queued`, `running`, `paused`, `cancellation-requested`, retry, progress, and recovery details are job-owned when `jobRef` is present.

## Risk Class

The user-facing safety category for privileged execution.

**Values**:

- `local-data`: writes, deletes, imports, exports, or transforms local user/config/media data.
- `plugin-mutation`: changes installed plugin code, plugin enablement, dependencies, or executable behavior.
- `recording`: starts, imports, saves, discards, or cleans up captured user performance data.
- `external-service`: contacts a network or third-party service, downloads data, or sends a service request.
- `subprocess`: launches or coordinates local process execution.
- `combined`: one operation spans multiple risk areas.

**Validation rules**:

- Unsupported risk classes are rejected or degraded.
- `combined` must include the component risk classes in safe prompt and diagnostic summaries.

## Confirmation Boundary

The user-visible approval or denial record for one privileged operation or workflow continuation.

**Fields**:

- `confirmationId`: runtime id.
- `workflowId`: visible user workflow id.
- `operationId`: operation id or logical operation key.
- `requesterId`, `participantId`, `providerId`: safe ids.
- `operationClass`, `targetSummary`, `riskClass`, `includedRiskClasses`.
- `status`: `approved`, `denied`, `expired`, `cancelled`, `missing`, `mismatched`, `superseded`, or `user-action-required`.
- `expectedEffects`: bounded summary shown to user.
- `createdAt`, `expiresAt`, `resolvedAt`.
- `safeReason`.

**Validation rules**:

- Approval is valid only for the same visible workflow, owner/provider, operation class, target summary, and risk class.
- Approval expires when the visible workflow completes, is cancelled, or the user leaves it.
- Confirmation records must not persist beyond the workflow that created them.

## Continuation Scope

A transient approval reference for subsequent operations in the same visible workflow.

**Fields**:

- `scopeKey`: safe composite of workflow id, owner/provider, operation class, target summary reference, and risk class.
- `workflowId`: visible workflow id.
- `participantId`, `providerId`, `operationClass`, `targetSummary`, `riskClass`.
- `status`: `active`, `expired`, `cancelled`, or `superseded`.
- `createdAt`, `expiresAt`.

**Validation rules**:

- Scope is in-memory/runtime-only.
- Reuse after workflow completion, cancellation, navigation away, target change, provider change, or risk escalation returns `denied`, `expired`, or `mismatched`.

## Provider Selection

Selected/default provider decision for a privileged surface and operation class.

**Fields**:

- `surfaceId`, `operationClass`, `providerId`.
- `source`: `stored`, `default`, or `explicit`.
- `storageStatus`: `available`, `memory-fallback`, or `unavailable`.
- `updatedAt`.

**Validation rules**:

- Only safe provider ids and operation keys are persisted.
- If multiple compatible providers exist and no compatible stored/default provider applies, the operation returns `provider-selection-required`.
- Stored selections that point to unavailable, disabled, or incompatible providers are ignored and diagnosed.

## Long-Running Privileged Work

A privileged operation that needs asynchronous scheduling, progress, retry, cancellation, or recovery.

**Fields**:

- `operationId`: privileged operation id.
- `jobRef`: safe job id or target reference from `jobs`.
- `jobType`: safe job type.
- `providerId`: selected jobs provider id.
- `authorizationSummary`: safe summary of the privileged approval boundary.
- `redactionPolicySummary`: safe summary of forbidden payload categories.

**Validation rules**:

- The privileged host must not duplicate job-owned payloads, progress history, recovery refs, or provider-private state.
- A long-running operation must create or reference a job summary only after privileged authorization succeeds.

## Compatibility Bridge Hit

Evidence that a known legacy privileged entry point was used.

**Fields**:

- `bridgeId`: stable id.
- `surfaceId`: surface enum.
- `legacySurface`: safe legacy surface id.
- `pluginId` or `ownerId`.
- `operationClass`.
- `status`: `used`, `expected`, `unexpected`, `superseded`, `unsupported`, or `blocked`.
- `hitCount`: bounded count.
- `diagnosticsOnly`: boolean.
- `safeReason`: bounded reason.
- `lastHitAt`.

**Validation rules**:

- Bridge hits never authorize execution.
- Native records supersede equivalent compatibility-backed records for visible execution policy.
- Unsupported or unattributed legacy behavior may continue only when visible user-triggered and confirmed; background or unconfirmed behavior is blocked.

## Migration Gate

Readiness summary for removing legacy privileged paths.

**Fields**:

- `gateId`: surface or bridge-specific id.
- `surfaceId`.
- `nativeCoverage`: `none`, `partial`, or `complete`.
- `expectedBridgeHits`, `unexpectedBridgeHits`, `unsupportedLegacyHits`.
- `duplicateOwnershipRisk`: boolean.
- `status`: `blocked`, `watching`, or `ready`.
- `blockers`: bounded safe reasons.
- `updatedAt`.

**Validation rules**:

- Any unexpected bridge hit, unsupported background legacy behavior, missing native coverage, or duplicate active ownership blocks removal.
- Gate summaries must not include raw payloads, local paths, command lines, URLs, recordings, or plugin-private data.

## Privileged Diagnostic Entry

Bounded support record for privileged state and recent outcomes.

**Fields**:

- `entryId`, `timestamp`, `kind`.
- `surfaceId`, `operationClass`, `participantId`, `providerId`, `requesterId`.
- `status`, `category`, `safeReason`.
- `jobRef` when relevant.

**Validation rules**:

- Diagnostics schema is versioned.
- Snapshot is capped at 100 KB.
- Preserve current state, active confirmation decisions, active failures, active bridges, blocked migration gates, and at least five recent critical outcomes.
- Redact or omit local paths, raw filenames, raw URLs, secrets, tokens, command lines, environment values, subprocess args/output, raw media, recordings, capture data, user-entered values, plugin-private payloads, live handles, and provider-private state.
