# Implementation Plan: Privileged Capability Cleanup

**Branch**: `012-migrate-privileged-capabilities` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/012-privileged-capability-cleanup/spec.md`

## Summary

Introduce a core `privileged-capabilities` policy host that inventories backend and system-affecting plugin/core workflows, enforces explicit user confirmation for fresh privileged execution, records compatibility bridge hits and migration gates for legacy behavior, and contributes redaction-safe diagnostics. Long-running execution remains owned by the existing `jobs` control plane; this slice authorizes and summarizes such work, then links to safe job summaries instead of duplicating scheduling, progress, retry, cancellation, or recovery state.

## Technical Context

**Language/Version**: Vanilla browser JavaScript in `static/`; Python 3.12/FastAPI only for existing plugin inventory, diagnostics bundle, and route-loader touch points  
**Primary Dependencies**: Existing `static/capabilities.js`, `static/capabilities/jobs.js`, `static/diagnostics.js`, `static/app.js` confirmation patterns, FastAPI plugin loader in `plugins/__init__.py`, diagnostics redaction helpers in `lib/diagnostics_redact.py`; no new frontend framework or build step  
**Storage**: In-memory privileged participant/operation/confirmation registries; safe `localStorage` provider/default selections with memory fallback; workflow-bound continuation scopes are runtime-only and never persisted  
**Testing**: Node built-in test runner for `tests/js/*.test.js`; Playwright browser smoke for app load/console checks; focused pytest for plugin manifest/route inventory or diagnostics bundle changes  
**Target Platform**: Local browser UI and FastAPI backend in the self-hosted Slopsmith container  
**Project Type**: Single self-hosted web app with vanilla frontend capability host and Python backend/plugin infrastructure  
**Performance Goals**: Prompt-free `list-capabilities`, `inspect`, and `migration-gates` remain side-effect-free and complete within the existing capability dispatch timeout budget during normal local plugin counts; valid privileged declarations appear in inspection within 500 ms; diagnostics stay under 100 KB  
**Constraints**: No auth/user model, no new mandatory env/path, no frontend framework/build pipeline, no raw DLC/config path exposure, no persisted approval scopes, no provider-private payload storage, no duplicate job lifecycle ownership, and no compatibility bridge may grant execution approval  
**Scale/Scope**: One core privileged policy domain covering six surface families: backend route participation, plugin lifecycle, media import/export, recording, external-service access, and subprocess-backed workflows; includes native participants, known legacy bridges, unsupported legacy policy, and migration gates

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**I. Self-Hosted, Single-User, Docker-First**: PASS. The plan keeps the trusted local single-user model and adds no accounts, auth middleware, mandatory configuration paths, or external deployment dependencies.

**II. Vanilla Frontend — No Frameworks**: PASS. The host follows existing source-served JavaScript capability modules under `static/capabilities/`; no React, Vue, Svelte, TypeScript, JSX, bundler, or build pipeline is introduced.

**III. Plugins Are the Extension Point — Isolated by `load_sibling`**: PASS. Plugin implementation stays plugin-owned. The host records safe metadata and policy state while backend plugin modules continue to use the existing loader and `load_sibling` rules.

**IV. Backwards-Compatible CDLC Library**: PASS. Prompt-free inspection cannot mutate DLC/config data, and privileged media/import/export operations require explicit user approval before any writes or conversions. PSARC scanning and song wire formats remain untouched.

**V. Pure-Function Core Libraries, Tested**: PASS. No new pure `lib/` module is required. Redaction helpers may receive focused tests if extended; browser policy logic gets deterministic Node tests.

**VI. Observability Over Chattiness**: PASS. The design adds bounded diagnostics, safe outcomes, bridge hits, and migration gates. Backend changes, if any, use existing logging/redaction infrastructure rather than `print()`.

**VII. Versioned, Migration-Aware Settings**: PASS. Provider/default selections are safe references only. Continuation scopes are not persisted, and settings import/export semantics remain owned by existing settings APIs.

**Gate Result**: PASS. No constitutional violations require complexity tracking.

## Project Structure

### Documentation (this feature)

```text
specs/012-privileged-capability-cleanup/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── privileged-capabilities.md
└── tasks.md
```

### Source Code (repository root)

```text
static/
├── capabilities.js                       # Add active domain review metadata/outcomes if needed
├── capabilities/
│   └── privileged-capabilities.js        # New privileged policy host
├── index.html                            # Load privileged host after capabilities/jobs and before app/plugin hydration
├── app.js                                # Reuse/bridge visible confirmation and user workflow boundaries
└── diagnostics.js                        # Existing client diagnostics contribution surface

plugins/
└── __init__.py                           # Only if backend plugin manifest/route inventory metadata is required

plugins/capability_inspector/
└── screen.js                             # Display privileged participants, confirmations, bridges, gates, and job links

lib/
├── diagnostics_redact.py                 # Extend redaction only if existing rules miss command/service/recording cases
└── diagnostics_bundle.py                 # Consume contributed diagnostics through existing bundle path

tests/js/
├── privileged_capabilities_test_harness.js
├── privileged_capabilities_domain.test.js
├── privileged_capabilities_confirmation.test.js
├── privileged_capabilities_jobs_integration.test.js
├── privileged_capabilities_compat.test.js
├── privileged_capabilities_diagnostics.test.js
├── jobs_*.test.js                        # Existing regression coverage must remain green
└── capabilities_*.test.js                # Update active domain expectations if registry metadata changes

tests/browser/
├── basic-load.spec.ts
└── check-errors.spec.ts

tests/
├── test_plugins.py                       # Only if backend plugin inventory changes
├── test_diagnostics_bundle.py            # Only if bundle collection changes
└── test_diagnostics_redact.py            # Only if redaction rules change

docs/
├── capability-domains.md
├── capability-roadmap.md
├── capability-safety-matrix.md
└── capability-recipes.md
```

**Structure Decision**: Use the existing Slopsmith capability runtime pattern: one new vanilla browser host in `static/capabilities/`, VM-based JavaScript tests, optional backend/plugin-loader adjustments only for safe inventory metadata, and docs updates to mark `privileged-capabilities` active while keeping `jobs` as the long-running execution owner.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |

## Phase 0: Research

See [research.md](research.md). Research resolved the main design questions by reusing existing capability host patterns, `jobs` execution ownership, workflow-bound in-memory continuation scopes, safe provider selection persistence, explicit risk classes, and compatibility bridge accounting.

## Phase 1: Design & Contracts

See [data-model.md](data-model.md), [contracts/privileged-capabilities.md](contracts/privileged-capabilities.md), and [quickstart.md](quickstart.md).

## Post-Design Constitution Check

**Gate Result**: PASS. Phase 1 artifacts preserve the pre-design gates: no new framework/build pipeline, no new mandatory deployment dependency, no DLC/library format changes, no persisted approval scopes, no duplicate `jobs` lifecycle ownership, and redaction-first diagnostics. Complexity tracking remains unnecessary.
