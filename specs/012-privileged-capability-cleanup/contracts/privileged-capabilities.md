# Contract: Privileged Capability Cleanup

## Domain

`privileged-capabilities` is an active core-owned privileged policy domain. It coordinates inventory, authorization, provider selection, compatibility bridge accounting, migration gates, and redaction-safe diagnostics for backend route participation, plugin lifecycle actions, media import/export, recording workflows, external-service integrations, and subprocess-backed workflows.

The host does not own provider implementation. It must not store raw provider payloads, command lines, paths, URLs with secrets, recordings, media buffers, live handles, or plugin-private state. Long-running execution lifecycle is delegated to `jobs` after privileged authorization succeeds.

## Owner Registration

The core host registers one owner participant:

```json
{
  "pluginId": "core.privileged-capabilities",
  "capabilities": {
    "privileged-capabilities": {
      "roles": ["owner", "coordinator"],
      "kind": "privileged",
      "ownership": "privileged",
      "safety": "privileged",
      "compatibility": "shim-allowed",
      "commands": [
        "register-participant",
        "unregister-participant",
        "list-capabilities",
        "inspect",
        "select-provider",
        "request-confirmation",
        "capture-approval",
        "expire-workflow",
        "check-approval-boundary",
        "link-job",
        "record-outcome",
        "record-bridge-hit",
        "migration-gates"
      ],
      "events": [
        "participant-registered",
        "participant-unregistered",
        "confirmation-required",
        "confirmation-approved",
        "confirmation-denied",
        "confirmation-expired",
        "operation-blocked",
        "operation-authorized",
        "job-linked",
        "bridge-hit",
        "migration-gate-changed"
      ]
    }
  }
}
```

Canonical outcomes: `handled`, `approved`, `denied`, `expired`, `cancelled`, `missing`, `mismatched`, `superseded`, `user-action-required`, `provider-selection-required`, `unavailable`, `incompatible`, `unsupported`, `validation-failed`, `failed`, `timed-out`, `stale`, `orphaned`, `queued`, `completed`, and `degraded`.

## Participant Declaration

A privileged participant declares safe metadata only:

```json
{
  "participantId": "sloppak_converter.media-import",
  "pluginId": "sloppak_converter",
  "surface": "media-import-export",
  "roles": ["provider"],
  "operationClasses": ["media.import", "media.export"],
  "riskClasses": ["local-data", "subprocess", "combined"],
  "label": "Sloppak Converter imports",
  "summary": "Imports PSARC files and writes Sloppak packages after user approval.",
  "availability": "available",
  "confirmationRequirement": "required",
  "compatibilityMode": "native",
  "version": 1
}
```

Rules:

- `participantId`, `surface`, role, operation class, risk class, label, and confirmation requirement are required.
- Re-registering the same participant updates safe metadata and availability.
- Incompatible or unsafe participants remain visible only as degraded/incompatible diagnostics and cannot execute privileged work.
- Handler functions, raw paths, raw URLs, command lines, environment values, subprocess args/output, media payloads, recordings, and provider-private objects are not part of participant summaries.

## Commands

### `register-participant`

Registers or updates a participant.

Required args:

```json
{
  "participant": {
    "participantId": "string",
    "pluginId": "string",
    "surface": "backend-route | plugin-lifecycle | media-import-export | recording | external-service | subprocess",
    "roles": ["provider"],
    "operationClasses": ["media.import"],
    "riskClasses": ["local-data"],
    "label": "Safe label",
    "confirmationRequirement": "required"
  }
}
```

Outcomes: `handled`, `validation-failed`, `incompatible`, `degraded`.

### `list-capabilities`

Returns redaction-safe participant and surface summaries. Prompt-free and side-effect-free.

Rules:

- Must not invoke provider callbacks.
- Must not write files, mutate plugin state, open recording/capture sources, contact external services, trigger downloads, or run subprocesses.

Outcomes: `handled`.

### `inspect`

Returns current state for one participant, surface, operation, workflow, confirmation boundary, or migration gate.

Required args are one or more safe references:

```json
{
  "surface": "media-import-export",
  "participantId": "optional",
  "operationId": "optional",
  "workflowId": "optional"
}
```

Outcomes: `handled`, `no-target`, `validation-failed`.

### `select-provider`

Stores or updates a safe default provider for a surface and operation class.

Required args:

```json
{
  "surface": "media-import-export",
  "operationClass": "media.import",
  "providerId": "sloppak_converter.media-import",
  "source": "user"
}
```

Rules:

- Persist only safe ids and operation keys.
- If storage is unavailable, keep memory fallback and report storage status in diagnostics.
- Stored/default selections do not authorize execution.

Outcomes: `handled`, `no-target`, `unavailable`, `validation-failed`.

### `request-confirmation`

Creates a pending confirmation boundary for a fresh privileged operation.

Required args:

```json
{
  "workflowId": "visible-workflow-id",
  "requesterId": "plugin.requester",
  "surface": "subprocess",
  "operationClass": "subprocess.run",
  "targetSummary": "Build preview audio",
  "riskClass": "subprocess",
  "includedRiskClasses": [],
  "expectedEffects": "Runs a local conversion process and writes generated output after approval.",
  "providerId": "optional"
}
```

Rules:

- The command records what must be shown to the user; UI rendering may happen in existing app confirmation surfaces.
- `combined` risk class requires `includedRiskClasses` and safe disclosure text.
- Missing workflow id, unsafe metadata, or unsupported risk class returns `validation-failed`.

Outcomes: `user-action-required`, `validation-failed`, `provider-selection-required`, `unavailable`.

### `capture-approval`

Records explicit approval or denial for a pending boundary.

Required args:

```json
{
  "confirmationId": "confirmation-1",
  "decision": "approved | denied | cancelled",
  "workflowId": "visible-workflow-id"
}
```

Rules:

- `approved` creates a workflow-bound continuation scope.
- Scopes expire when the workflow completes, is cancelled, or the user leaves it.
- Scopes are not persisted across reloads.

Outcomes: `approved`, `denied`, `cancelled`, `expired`, `no-target`, `mismatched`.

### `check-approval-boundary`

Validates whether a privileged operation may proceed.

Required args:

```json
{
  "workflowId": "visible-workflow-id",
  "requesterId": "plugin.requester",
  "surface": "external-service",
  "operationClass": "service.request",
  "targetSummary": "Search external catalog",
  "riskClass": "external-service",
  "authorization": "user-action | approved-continuation | none",
  "approvalScopeKey": "optional"
}
```

Rules:

- `user-action` is valid only for the operation being approved.
- `approved-continuation` must match workflow, owner/provider, operation class, target summary, and risk class.
- Background or unconfirmed execution returns `user-action-required` or `denied` before provider work starts.

Outcomes: `approved`, `denied`, `expired`, `missing`, `mismatched`, `user-action-required`, `provider-selection-required`, `unavailable`.

### `link-job`

Associates an authorized privileged operation with a `jobs` execution summary.

Required args:

```json
{
  "operationId": "operation-1",
  "jobId": "job-1",
  "jobType": "conversion.sloppak",
  "providerId": "sloppak_converter.jobs"
}
```

Rules:

- May be called only after authorization succeeds.
- Must store only safe job references and summaries.
- Must not duplicate job-owned payloads, progress history, recovery refs, or provider-private state.

Outcomes: `handled`, `no-target`, `validation-failed`, `stale`.

### `record-outcome`

Records a bounded safe outcome for an operation.

Required args:

```json
{
  "operationId": "operation-1",
  "status": "completed | failed | timed-out | degraded",
  "category": "external-service-failure",
  "safeReason": "Provider returned unavailable"
}
```

Outcomes: `handled`, `validation-failed`, `stale`.

### `record-bridge-hit`

Records known legacy privileged behavior.

Required args:

```json
{
  "bridgeId": "privileged.legacy-backend-route",
  "legacySurface": "plugin-route",
  "surface": "backend-route",
  "pluginId": "legacy_plugin",
  "operationClass": "route.mutate",
  "status": "used | unsupported | blocked | superseded",
  "visibleUserTriggered": true,
  "confirmed": true,
  "safeReason": "Legacy route used during migration"
}
```

Rules:

- Bridge hits are diagnostics-only and never grant approval.
- Unsupported/unattributed legacy behavior may continue only when visible user-triggered and confirmed during migration.
- Background or unconfirmed unsupported legacy behavior must be blocked and diagnosed.

Outcomes: `handled`, `blocked`, `unsupported`, `validation-failed`.

### `migration-gates`

Returns redaction-safe removal readiness summaries by surface and bridge id. Prompt-free and side-effect-free.

Outcomes: `handled`.

## Events

Events are emitted through `window.slopsmith.capabilities.emitEvent('privileged-capabilities', event, payload)` and mirrored into diagnostics.

Payloads must contain safe ids and summaries only.

Required events:

- `participant-registered`
- `participant-unregistered`
- `confirmation-required`
- `confirmation-approved`
- `confirmation-denied`
- `confirmation-expired`
- `operation-blocked`
- `operation-authorized`
- `job-linked`
- `bridge-hit`
- `migration-gate-changed`

## Diagnostics Schema

Diagnostics use schema `slopsmith.privileged_capabilities.diagnostics.v1`.

Snapshot shape:

```json
{
  "schema": "slopsmith.privileged_capabilities.diagnostics.v1",
  "surfaces": [],
  "participants": [],
  "providerSelections": [],
  "confirmations": [],
  "activeOperations": [],
  "recentOperations": [],
  "jobLinks": [],
  "bridgeHits": [],
  "migrationGates": [],
  "recentOutcomes": [],
  "limits": {
    "snapshotBudgetBytes": 102400,
    "recentCriticalRetained": 5
  },
  "notes": []
}
```

Rules:

- Snapshot must stay under 100 KB.
- Preserve current state, active confirmations, active failures, active bridges, blocked migration gates, and at least five recent critical outcomes.
- Redact or omit local paths, raw filenames, raw URLs, secrets, tokens, command lines, environment values, subprocess arguments/output, raw media, recordings, capture data, user-entered values, plugin-private payloads, live handles, and provider-private state.
- Long-running operation diagnostics include authorization/redaction summaries and safe job references, not job-owned raw payloads or progress history.

## Compatibility Bridges

Initial known bridge id families:

- `privileged.legacy-backend-route`
- `privileged.legacy-plugin-lifecycle`
- `privileged.legacy-media-import-export`
- `privileged.legacy-recording`
- `privileged.legacy-external-service`
- `privileged.legacy-subprocess`
- `privileged.unsupported-legacy`

Bridge removal gates require native coverage, no unexpected bridge hits during normal smoke workflows, no duplicate active ownership, no background unsupported legacy execution, and redaction-safe diagnostics for denied/blocked/failure cases.
