# Feature Specification: Privileged Capability Cleanup

**Feature Branch**: `012-migrate-privileged-capabilities`  
**Created**: 2026-05-31  
**Status**: Draft  
**Input**: User description: "Continue with the next slice: Backend and privileged capability cleanup: migrate routes, plugin lifecycle, media import/export, recording, external services, and subprocess-backed workflows with explicit user confirmation and diagnostics redaction"

## Clarifications

### Session 2026-05-31

- Q: How long may a user approval remain valid for privileged work? → A: Continuation scopes last only for the same visible user workflow and expire when it completes, is cancelled, or the user leaves that workflow.
- Q: How should the system choose among multiple compatible privileged providers? → A: Use a compatible stored or default provider when one applies; otherwise return `provider-selection-required`.
- Q: Which risk classes must privileged operations use? → A: Use explicit risk classes: `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, and `combined`.
- Q: How should this slice relate to long-running privileged work already covered by `jobs`? → A: This slice owns authorization, inventory, bridge accounting, and diagnostics policy; long-running privileged work must execute through `jobs` when asynchronous scheduling, progress, retry, cancellation, or recovery is needed.
- Q: How should unsupported or unattributed legacy privileged behavior be handled during migration? → A: Allow only visible user-triggered legacy behavior during migration; block background or unconfirmed behavior and report unsupported diagnostics.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inventory Privileged Capabilities (Priority: P1)

A user or maintainer can inspect which plugins and core workflows participate in privileged backend or system-affecting capabilities, including backend route participation, plugin lifecycle actions, media import/export, recording, external-service access, and subprocess-backed work. The system reports ownership, intended operations, risk class, confirmation requirements, and availability without executing privileged behavior.

**Why this priority**: A safe inventory is the MVP. Before the system can gate or migrate privileged behavior, users and maintainers need a prompt-free view of what exists, who owns it, and what level of confirmation or redaction is required.

**Independent Test**: Load representative privileged capability declarations and legacy observations, inspect the privileged capability state, and verify that the resulting inventory lists owners, supported operations, confirmation requirements, availability, and safe migration status without starting work, writing files, opening devices, contacting services, or running subprocesses.

**Acceptance Scenarios**:

1. **Given** plugins expose backend routes, import/export tools, recording features, external-service integrations, or subprocess-backed jobs, **When** a user or support tool inspects privileged capabilities, **Then** the system lists each capability surface, owner, operation class, risk class, confirmation requirement, availability, and safe description.
2. **Given** no privileged provider is available for a requested surface, **When** privileged capability state is inspected, **Then** the system reports an empty or unavailable state with a safe reason and no plugin-private payloads.
3. **Given** a plugin declares privileged behavior with missing ownership, unclear operation type, or unsafe metadata, **When** declarations are evaluated, **Then** the system degrades or rejects that declaration and records a safe diagnostic reason.

---

### User Story 2 - Confirm Privileged Actions Explicitly (Priority: P2)

A user can approve or deny privileged actions before they execute, including plugin install/update/enable/disable actions, backend route operations that change data, media import/export, recording start or capture import, external-service requests, downloads, and subprocess-backed workflows. Read-only inspection remains prompt-free, while fresh privileged execution requires a visible user confirmation or an approved continuation scope.

**Why this priority**: Privileged cleanup must prevent silent file writes, network calls, recording, plugin mutation, and subprocess execution while preserving smooth user-approved workflows.

**Independent Test**: Attempt representative privileged actions with no confirmation, with denied confirmation, with valid confirmation, and with expired or mismatched continuation scopes; verify only valid user-approved requests execute and all outcomes are distinct and safe.

**Acceptance Scenarios**:

1. **Given** a plugin requests a fresh privileged action without explicit user confirmation, **When** the request is evaluated, **Then** the system refuses execution with a user-action-required outcome and a safe explanation.
2. **Given** a user approves a privileged action after seeing the affected provider, operation, target summary, expected effects, and risk class, **When** the action is submitted, **Then** the system allows only the approved operation and records the approval boundary.
3. **Given** a user denies confirmation or approval expires, **When** the action is attempted, **Then** no privileged provider work runs and diagnostics record denied or expired status without private payload details.
4. **Given** a read-only inspect/list/status request is made, **When** it is evaluated, **Then** the system returns safe state without prompting or triggering provider work.

---

### User Story 3 - Preserve Legacy Privileged Workflows During Migration (Priority: P3)

Existing plugins and core workflows that still use legacy backend routes, plugin lifecycle hooks, media import/export handlers, recording entry points, external-service calls, or subprocess launch paths continue to work during migration. The system represents known legacy paths as compatibility records, attributes usage to the responsible plugin or core workflow when possible, and reports removal readiness only after normal usage no longer produces unexpected legacy activity.

**Why this priority**: The cleanup cannot break existing workflows that users rely on. Compatibility records let maintainers migrate safely and remove legacy paths only when evidence says they are no longer needed.

**Independent Test**: Exercise legacy-only, native-only, and mixed legacy-plus-native privileged workflows; confirm legacy workflows still complete when user-approved, native workflows supersede equivalent legacy entries, and diagnostics show bridge hits, status, and migration gates without duplicate active ownership.

**Acceptance Scenarios**:

1. **Given** a legacy backend route, plugin lifecycle hook, import/export handler, recording entry point, external-service request, or subprocess-backed workflow is used, **When** the system observes it, **Then** it records a compatibility bridge hit with surface, plugin or owner, operation class, status, and safe reason.
2. **Given** a native privileged capability and a legacy path represent the same logical operation, **When** both are present, **Then** the native capability owns current execution policy and the legacy path remains diagnostics-only or superseded.
3. **Given** a legacy bridge has unexpected activity during normal user workflows, **When** migration readiness is inspected, **Then** the corresponding removal gate remains blocked with a safe explanation.
4. **Given** a legacy path cannot be safely attributed or modeled, **When** it is detected, **Then** the system reports unsupported legacy behavior without treating it as an approved privileged capability.

---

### User Story 4 - Diagnose Privileged Activity Safely (Priority: P4)

Users, maintainers, and support tools can troubleshoot privileged capability state, confirmation decisions, provider availability, operation outcomes, compatibility bridge hits, and migration gates without exposing local paths, filenames, secrets, raw media, recordings, external-service payloads, command lines, environment values, or plugin-private data.

**Why this priority**: Privileged workflows touch sensitive local files, recording devices, network services, and subprocesses. Diagnostics must be useful enough for support while safe enough to share.

**Independent Test**: Generate diagnostics from approved, denied, failed, unavailable, compatibility-backed, and redaction-sensitive privileged workflows, then verify required summaries remain present while forbidden details are absent and the snapshot stays within its size budget.

**Acceptance Scenarios**:

1. **Given** privileged workflows have succeeded, failed, been denied, or been blocked by policy, **When** diagnostics are inspected or exported, **Then** summaries include owner, surface, operation class, confirmation status, lifecycle state, safe target summary, compatibility mode, and bounded outcomes.
2. **Given** diagnostics contain file paths, filenames, URLs, tokens, command lines, subprocess arguments, raw recording/media metadata, or plugin-private payloads, **When** the snapshot is generated, **Then** those values are redacted, omitted, or replaced with stable non-identifying summaries.
3. **Given** privileged workflows produce high event volume, **When** diagnostics reach size limits, **Then** current state, active failures, denied/approved boundaries, active bridges, and recent critical outcomes are preserved while older low-priority history is trimmed.

### Edge Cases

- A plugin declares a privileged operation but no clear owner, operation class, confirmation requirement, or safe description.
- A provider disappears, is disabled, or becomes incompatible after the user approves but before execution begins.
- A user approves one operation, but the provider attempts a different operation, target, or risk class.
- A privileged operation spans multiple risk areas; it uses the `combined` risk class and discloses each included risk area in the user-facing summary.
- A privileged action is retried after denial, cancellation, timeout, provider failure, or stale approval.
- Multiple providers can handle the same privileged operation and no compatible stored or default provider applies.
- A background requester attempts to run work that requires visible user confirmation.
- A continuation scope is valid for one visible user workflow but is reused after workflow completion, cancellation, user navigation away from that workflow, target change, plugin change, or risk escalation.
- A media import/export or recording workflow references missing, unsupported, oversized, or partially processed input.
- A privileged workflow needs asynchronous scheduling, progress, retry, cancellation, or recovery; the privileged capability policy authorizes and summarizes it, while execution lifecycle runs through `jobs`.
- An external service is unavailable, rate-limited, redirects unexpectedly, or returns unsafe data.
- A subprocess-backed workflow exits unsuccessfully, hangs, emits excessive output, or reports a recoverable partial result.
- A legacy route or hook writes data without a native capability record; visible user-triggered behavior may continue under migration policy, but background or unconfirmed behavior is blocked and reported as unsupported legacy behavior.
- Diagnostics approach size limits while active privileged failures and approval decisions must remain visible.
- Browser or local persistence is unavailable for selected provider choices or approval-continuation records.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide privileged capability coordination for backend route participation, plugin lifecycle actions, media import/export, recording workflows, external-service integrations, and subprocess-backed workflows.
- **FR-002**: The system MUST distinguish prompt-free inspection/list/status operations from privileged execution operations that may write files, mutate plugin state, record or import captured data, contact external services, download data, or run subprocess-backed work.
- **FR-003**: Privileged capability participants MUST declare safe metadata including owner identity, operation class, risk class, user-facing summary, confirmation requirement, availability, supported outcomes, compatibility mode, and safe reason when unavailable.
- **FR-003a**: Privileged operation risk class MUST be one of `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, or `combined`; `combined` MUST be used when one operation spans multiple risk areas and MUST disclose the included risk areas in the user-facing summary.
- **FR-004**: The system MUST validate privileged declarations and degrade or reject declarations with missing ownership, unclear operation type, unsafe metadata, incompatible version, unsupported operation class, or ambiguous confirmation boundary.
- **FR-005**: Read-only inspection, listing, status, and migration-gate checks MUST NOT start provider work, write files, open recording/capture sources, contact external services, trigger downloads, run subprocesses, or mutate plugin lifecycle state.
- **FR-006**: Fresh privileged execution MUST require explicit user confirmation unless it is covered by a still-valid approved continuation scope for the same visible user workflow, owner, operation class, target summary, and risk class.
- **FR-007**: Confirmation prompts MUST identify the requester, provider or owner, operation class, safe target summary, expected effect, risk class, and whether external services, file writes, recording/capture, plugin mutation, downloads, or subprocess work may occur.
- **FR-008**: The system MUST record confirmation outcomes distinctly, including approved, denied, expired, cancelled, missing, mismatched, superseded, and user-action-required.
- **FR-009**: Approved continuation scopes MUST be bounded by one visible user workflow, operation class, owner, target summary, risk class, and expiration at workflow completion, cancellation, or user navigation away from that workflow; they MUST NOT silently authorize different targets, different providers, elevated risk, recording, external service access, or subprocess work.
- **FR-010**: The system MUST prevent disabled, unavailable, incompatible, unconfirmed, denied, stale, superseded, or policy-blocked privileged participants from executing privileged work.
- **FR-011**: When multiple providers can handle the same privileged operation, the system MUST use a compatible stored or default provider when one applies; otherwise it MUST return provider-selection-required rather than silently choosing an unsafe provider.
- **FR-011a**: Long-running privileged work that requires asynchronous scheduling, progress reporting, retry, cancellation, or recovery MUST execute through the `jobs` control plane after privileged authorization policy is satisfied.
- **FR-012**: Plugin lifecycle operations MUST distinguish enable, disable, install, update, remove, reload, and dependency-related actions, and MUST require visible confirmation for operations that change installed code, plugin state, or executable behavior.
- **FR-013**: Backend route participation MUST be represented as privileged when it can mutate server-side state, access local files, trigger media processing, contact external services, or launch subprocess-backed work.
- **FR-014**: Media import/export workflows MUST expose safe accepted input/output summaries, operation intent, approval state, completion/failure status, cleanup responsibility, and redaction-safe artifact summaries; when those workflows are long-running, scheduling, progress, retry, cancellation, and recovery state MUST come from `jobs`.
- **FR-015**: Recording workflows MUST distinguish arm, start, stop, import, discard, save, and cleanup states, and MUST require explicit user confirmation before fresh capture or import of captured data.
- **FR-016**: External-service workflows MUST disclose that network or third-party service access may occur, require confirmation for fresh user-affecting calls, and summarize service identity without exposing URLs containing secrets, tokens, or private payloads.
- **FR-017**: Subprocess-backed workflows MUST disclose that local process execution may occur, require confirmation before fresh execution, and report safe lifecycle states without exposing raw command lines, environment values, local paths, secrets, or unbounded output.
- **FR-018**: The system MUST record compatibility bridge hits for known legacy backend route, plugin lifecycle, media import/export, recording, external-service, and subprocess-backed entry points during migration.
- **FR-019**: When a native privileged capability and compatibility-backed legacy path represent the same logical operation, native policy MUST own current execution and the compatibility path MUST remain diagnostics-only or superseded.
- **FR-020**: The system MUST provide migration/removal-gate summaries showing native coverage, expected legacy bridges, unexpected legacy hits, duplicate ownership risks, unsupported legacy behavior, and blockers to removing legacy paths.
- **FR-021**: The system MUST expose lifecycle states for privileged work including unavailable, idle, pending-confirmation, approved, queued, running, paused, cancellation-requested, completed, denied, cancelled, failed, timed-out, stale, orphaned, superseded, and provider-unavailable.
- **FR-022**: The system MUST normalize privileged operation outcomes using safe categories that distinguish handled, queued, completed, denied, user-action-required, provider-selection-required, unavailable, incompatible, unsupported, validation-failed, cancelled, failed, timed-out, stale, orphaned, superseded, and degraded.
- **FR-023**: Diagnostics MUST include privileged capability summaries, providers, selected/default providers when safe, confirmation decisions, active/recent work summaries, compatibility bridge hits, migration gates, lifecycle states, and bounded recent outcomes.
- **FR-023a**: Diagnostics for long-running privileged work MUST include the privileged authorization and redaction-policy summary plus a safe reference to the corresponding `jobs` summary when available, without duplicating job-owned payloads, progress history, recovery references, or provider-private state.
- **FR-024**: Diagnostics MUST redact or omit local paths, raw filenames, raw URLs, secrets, tokens, command lines, environment values, subprocess arguments/output, raw media, recordings, capture data, user-entered values, plugin-private payloads, live handles, and provider-private state.
- **FR-025**: Diagnostics MUST stay within a bounded size budget while preserving current privileged state, active confirmation decisions, active failures, active bridges, blocked migration gates, and at least five recent critical outcomes.
- **FR-026**: The system MUST keep provider-owned implementation details private unless providers expose them as safe summaries or normalized outcomes.
- **FR-027**: The system MUST preserve existing user-approved legacy workflows during migration while ensuring compatibility bridges cannot grant approval by themselves or bypass confirmation policy.
- **FR-027a**: Unsupported or unattributed legacy privileged behavior MAY continue only when it is visible user-triggered behavior during migration and satisfies confirmation policy; background or unconfirmed unsupported legacy behavior MUST be blocked and reported with safe diagnostics.
- **FR-028**: The system MUST provide clear user-facing failure explanations for unavailable provider, missing confirmation, denied confirmation, stale approval, unsupported operation, external-service failure, subprocess failure, recording unavailable, media validation failure, plugin lifecycle conflict, and legacy unsupported behavior.

### Key Entities *(include if feature involves data)*

- **Privileged Capability Surface**: A category of privileged behavior such as backend route participation, plugin lifecycle, media import/export, recording, external-service integration, or subprocess-backed workflow.
- **Privileged Participant**: A plugin or core workflow that provides, requests, observes, or coordinates a privileged capability surface with safe metadata and declared operation classes.
- **Privileged Operation**: A requested action with owner, requester, operation class, risk class, target summary, confirmation requirement, lifecycle state, and safe outcome.
- **Risk Class**: The user-facing safety category for a privileged operation: `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, or `combined` when multiple risk areas apply.
- **Confirmation Boundary**: The user-visible approval or denial record that authorizes a specific privileged operation or bounded continuation scope.
- **Continuation Scope**: A workflow-bounded approval reference limited to one visible user workflow, owner, operation class, target summary, and risk class; it expires when that workflow completes, is cancelled, or the user leaves it.
- **Provider Selection**: The selected/default provider decision for a privileged surface when more than one compatible provider can handle the operation; if no compatible stored/default provider applies, the operation requires provider selection.
- **Long-Running Privileged Work**: A privileged operation that needs asynchronous scheduling, progress, retry, cancellation, or recovery; authorization and diagnostics policy are owned by this slice, while execution lifecycle is owned by `jobs`.
- **Compatibility Bridge Hit**: Evidence that a known legacy privileged entry point was used during migration, recorded for diagnostics and removal readiness without granting approval.
- **Unsupported Legacy Privileged Behavior**: Legacy privileged behavior that cannot be safely modeled or attributed as a native capability; during migration, only visible user-triggered behavior may continue under confirmation policy, while background or unconfirmed behavior is blocked and diagnosed.
- **Migration Gate**: A readiness summary showing whether legacy privileged paths can be removed based on native coverage, expected bridge use, unexpected bridge hits, duplicate ownership, and unresolved blockers.
- **Privileged Diagnostic Entry**: A bounded, redaction-safe summary of provider availability, confirmation decision, lifecycle transition, operation outcome, bridge hit, or migration blocker.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Prompt-free inspection of privileged capability inventory completes without executing provider work in 100% of validation scenarios.
- **SC-002**: Fresh privileged operations without valid confirmation return user-action-required or denied in 100% of validation scenarios and perform no file write, plugin mutation, recording/capture, external-service call, download, or subprocess work.
- **SC-003**: Approved privileged operations execute only the approved owner, operation class, target summary, and risk class in 100% of confirmation-boundary validation scenarios.
- **SC-003a**: Privileged declaration validation rejects or degrades unsupported risk classes in 100% of validation scenarios, and `combined` operations disclose all included risk areas in 100% of prompt and diagnostics validation scenarios.
- **SC-004**: At least 95% of valid privileged capability declarations appear in inventory inspection within 500 ms during normal local app use.
- **SC-005**: When multiple compatible providers exist and no compatible stored/default provider applies, the system returns provider-selection-required in 100% of validation scenarios; when one applies, it is used consistently in 100% of repeated validation scenarios.
- **SC-005a**: Long-running privileged operations that require asynchronous scheduling, progress, retry, cancellation, or recovery create or reference a `jobs` execution summary in 100% of validation scenarios after privileged authorization succeeds.
- **SC-006**: Compatibility bridge hits are recorded for 100% of covered legacy backend route, plugin lifecycle, media import/export, recording, external-service, and subprocess-backed entry points exercised by migration tests.
- **SC-007**: Native privileged capability records supersede equivalent compatibility-backed legacy records without duplicate active ownership in 100% of mixed native-plus-legacy validation scenarios.
- **SC-008**: Privileged diagnostics stay under 100 KB while preserving current state, active confirmation decisions, active failures, active bridges, blocked migration gates, and at least five recent critical outcomes.
- **SC-009**: Redaction validation finds zero raw local paths, raw filenames, secret-bearing URLs, tokens, command lines, environment values, subprocess arguments/output, raw media, recordings, user-entered values, live handles, or plugin-private payloads in exported diagnostics.
- **SC-010**: Support reviewers can identify owner, surface, operation class, confirmation status, lifecycle state, failure category, and last safe reason for at least 95% of forced privileged failure scenarios.
- **SC-011**: Existing user-approved legacy workflows covered by compatibility bridges continue to complete successfully in normal migration smoke tests while unconfirmed legacy execution remains blocked or reported.
- **SC-011a**: Unsupported or unattributed legacy privileged behavior is allowed only for visible user-triggered migration workflows in 100% of validation scenarios; background or unconfirmed unsupported legacy behavior is blocked and safely diagnosed in 100% of validation scenarios.

## Assumptions

- This slice coordinates privileged capability policy, confirmation, migration accounting, and diagnostics; it does not replace provider-owned implementation of route logic, media processing, recording, external-service clients, subprocess wrappers, or plugin package management.
- The existing `jobs` control plane remains the execution lifecycle owner for long-running privileged work that needs asynchronous scheduling, progress, retry, cancellation, or recovery.
- Existing capability runtime, diagnostics export, jobs coordination, and UI contribution concepts remain available as supporting infrastructure, but this specification stays focused on user-visible behavior and safety outcomes.
- Read-only status and inspection are always prompt-free and side-effect-free.
- Any workflow that can mutate installed plugins, write/delete/import/export local data, record or import captured data, contact external services, download content, or run subprocess-backed work is treated as privileged.
- Existing legacy workflows remain available during migration when they are visible user-triggered, user-approved, and covered by compatibility policy.
- Unsupported or unattributed legacy privileged behavior is a migration exception for visible user-triggered workflows only; background and unconfirmed legacy privileged behavior is not preserved.
- Compatibility bridge hits are diagnostic attribution only; they never authorize privileged execution by themselves.
- Providers are responsible for their internal data migration, cleanup, retries, and rollback details unless exposed through safe lifecycle or outcome summaries.
- Diagnostics must be useful for maintainers while safe to share in support contexts; sensitive values are redacted by default.
- Provider selection may be persisted only as safe references, not as raw targets, secrets, paths, command lines, or payloads. Approved continuation scopes are workflow-bound and do not persist beyond the visible user workflow that created them.
