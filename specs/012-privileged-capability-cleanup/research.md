# Research: Privileged Capability Cleanup

## Decision: Implement a core browser capability host named `privileged-capabilities`

**Rationale**: Existing active control-plane slices use source-served browser modules under `static/capabilities/` to register core owners, expose prompt-free inspection commands, normalize outcomes, record compatibility bridge hits, and contribute diagnostics. A dedicated host keeps authorization, inventory, migration gates, and redaction policy in one place while leaving provider-owned implementation private.

**Alternatives considered**:

- Add separate active domains for `backend.routes`, `plugins`, `media-import-export`, `recording`, `external-services`, and `subprocess`: rejected for this slice because the spec needs one cleanup/control surface and shared confirmation policy before specialized domains exist.
- Fold privileged policy into `jobs`: rejected because `jobs` owns long-running execution lifecycle, not route inventory, plugin lifecycle policy, recording consent, or unsupported legacy migration reporting.
- Backend-only middleware: rejected because current capability inspection, plugin runtime participants, user-action confirmation flows, and client diagnostics already live in the browser runtime.

## Decision: Use `jobs` as the execution lifecycle owner for long-running privileged work

**Rationale**: The existing `jobs` domain already provides provider registration, selected-provider persistence, capacity-aware scheduling, progress, retry, cancellation, reload recovery, bridge hits, and redaction-safe diagnostics. The privileged host should authorize and summarize operations, then link to `jobs` when asynchronous execution is required.

**Alternatives considered**:

- Duplicate scheduling and progress in the privileged host: rejected because it would create conflicting lifecycle ownership and duplicate diagnostics.
- Let each surface choose direct execution versus jobs: rejected because long-running behavior would become inconsistent and harder to test.
- Defer the relationship to implementation: rejected because the specification explicitly resolved the boundary during clarification.

## Decision: Keep continuation scopes workflow-bound and in-memory

**Rationale**: Clarification requires continuation scopes to last only for the same visible user workflow and expire on completion, cancellation, or navigation away. That boundary is easiest to test and safest to explain when scopes are transient runtime records, not durable preferences.

**Alternatives considered**:

- Persist approval scopes across reloads: rejected because it would silently authorize repeat privileged work after the visible workflow is gone.
- Fixed time-window approvals: rejected because time does not necessarily match the user's visible workflow context.
- Confirm every single sub-operation: rejected because multi-step imports, updates, and conversions would become unnecessarily noisy after a clear user-approved workflow begins.

## Decision: Persist only safe provider/default selections

**Rationale**: Existing provider-coordinator domains persist selected providers as safe references when browser storage is available, and fall back to memory when storage fails. The privileged host should follow that pattern while excluding raw targets, paths, command lines, URLs, and payloads.

**Alternatives considered**:

- Always auto-select highest priority provider: rejected because privileged work should not silently choose among multiple compatible providers.
- Always require selection with multiple providers: rejected because stored/default selections are a normal local preference and are already used by active control planes.
- Persist full confirmation or target context: rejected by the redaction and continuation-scope clarifications.

## Decision: Normalize risk classes as declared spec vocabulary

**Rationale**: The clarified risk classes `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, and `combined` provide enough precision for prompts, validation, support diagnostics, and migration gates without inventing severity math.

**Alternatives considered**:

- Use only `safe` and `privileged`: rejected because it would hide materially different user expectations.
- Use `low`/`medium`/`high`/`critical`: rejected because severity alone does not explain what kind of local/system effect may occur.
- Surface-owned taxonomies: rejected because confirmation and diagnostics would drift across surfaces.

## Decision: Preserve visible user-triggered unsupported legacy behavior only during migration

**Rationale**: The clarification balances compatibility with safety. Existing visible workflows can continue when user-triggered and confirmed, but background or unconfirmed unsupported legacy privileged behavior is blocked and diagnosed.

**Alternatives considered**:

- Block all unsupported legacy behavior immediately: rejected because it risks breaking current plugin workflows without migration evidence.
- Allow all legacy behavior and diagnose only: rejected because it would preserve silent privileged execution.
- Surface-specific policies: rejected because removal gates would become inconsistent.

## Decision: Reuse existing VM-based Node tests, Playwright smoke, and focused pytest only where backend inventory changes

**Rationale**: Current capability hosts are tested with Node's built-in test runner through VM harnesses, while browser smoke tests catch script-load and console regressions. Backend pytest is appropriate only if plugin loader/server route inventory or diagnostics bundle behavior changes.

**Alternatives considered**:

- Add a new test framework: rejected by project constraints and unnecessary for a source-served vanilla JavaScript host.
- Rely only on browser tests: rejected because authorization boundaries, redaction, and bridge accounting need deterministic unit coverage.
- Rely only on backend tests: rejected because the runtime host and confirmation policy live in browser capability code.
