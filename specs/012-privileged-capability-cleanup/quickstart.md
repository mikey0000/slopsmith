# Quickstart: Privileged Capability Cleanup

This quickstart describes the validation path for the implemented `privileged-capabilities` control plane and its adjacent jobs, plugin manifest, diagnostics, and browser smoke coverage.

## 1. Run the focused JavaScript tests

```bash
node --test tests/js/privileged_capabilities_*.test.js
```

Expected coverage:

- Core owner registration for `privileged-capabilities`.
- Participant registration and validation.
- Inventory timing against a 48-participant / 120-declaration fixture within the 500 ms target.
- Prompt-free list/inspect/migration-gate commands.
- Confirmation boundary approval, denial, expiration, mismatch, required prompt fields, and workflow-bound continuation scopes.
- Provider selection using safe stored/default providers and `provider-selection-required` when needed.
- Risk class validation, including `combined` disclosure.
- Plugin lifecycle action taxonomy for enable, disable, install, update, remove, reload, and dependency-related actions.
- Unsupported legacy behavior policy.
- Surface-specific bridge and migration-gate coverage for media import/export, recording, external-service, and subprocess-backed workflows.
- Redaction-safe diagnostics under `slopsmith.privileged_capabilities.diagnostics.v1`.

The focused suite is split by contract area (`domain`, `validation`, `confirmation`, `provider_selection`, `jobs_integration`, `compat`, `unsupported_legacy`, `diagnostics`, and `diagnostics_redaction`) but is intentionally runnable with the single glob above.

## 2. Run existing adjacent control-plane tests

```bash
node --test tests/js/jobs_*.test.js tests/js/capabilities_*.test.js
```

These tests should remain green because long-running execution lifecycle stays owned by `jobs`, and the privileged host only links to safe job summaries after authorization.

## 3. Run backend tests if route or diagnostics export behavior changes

```bash
pytest tests/test_plugins.py tests/test_diagnostics_bundle.py tests/test_diagnostics_redact.py -q
```

Run broader pytest only when backend route inventory, plugin manifest validation, or diagnostics bundle assembly changes:

```bash
pytest
```

## 4. Run browser smoke tests

```bash
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

Expected smoke behavior:

- App loads without console errors from the new capability script.
- Capability Inspector displays the active `privileged-capabilities` domain and support panel.
- Prompt-free inspection does not show confirmation dialogs or start provider work.

## 5. Validation fixtures

Use these fixture sizes and smoke workflows when implementing the focused tests:

- Inventory timing fixture: 48 participants and 120 privileged declarations across backend route, plugin lifecycle, media import/export, recording, external-service, and subprocess surfaces. The `list-capabilities`/`inspect` validation must complete within 500 ms during normal local test execution.
- Confirmation prompt fixture: every fresh privileged approval prompt must expose requester, provider or owner, operation class, safe target summary, expected effect, risk class, and whether file writes, plugin mutation, recording/capture, external-service access, downloads, or subprocess work may occur before approval can be captured.
- Lifecycle taxonomy fixture: plugin lifecycle coverage must distinguish enable, disable, install, update, remove, reload, dependency install, dependency update, and dependency removal operation classes.
- Normal migration smoke workflows: one visible user-approved workflow each for backend route mutation, plugin lifecycle mutation, media import/export, recording, external-service access, and subprocess-backed execution; one background or unconfirmed unsupported legacy attempt for each privileged surface family; one mixed native-plus-legacy workflow that verifies native-over-legacy supersession.

## 6. Manual workflow checks

Use the local app after implementation and verify:

1. Inspecting privileged capabilities lists surfaces, participants, provider selections, bridges, and migration gates without running work.
2. A fresh privileged execution without user action returns `user-action-required` before provider callbacks run.
3. A visible user approval authorizes only the same workflow, owner/provider, operation class, target summary, and risk class.
4. Leaving or completing the visible workflow expires its continuation scope.
5. Multiple compatible providers use a compatible stored/default provider when one applies; otherwise the result is `provider-selection-required`.
6. Long-running approved work creates or references a `jobs` summary instead of duplicating progress/retry/recovery state.
7. Unsupported legacy background behavior is blocked and diagnosed; visible user-triggered migration behavior can continue only under confirmation policy.
8. Exported diagnostics contain no raw paths, filenames, command lines, URLs with secrets, subprocess args/output, raw media, recordings, or provider-private payloads.
9. Confirmation prompts show all required fields before approval and never rely on a compatibility bridge hit as authorization.
