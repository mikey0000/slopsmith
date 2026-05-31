# Implementation Plan: UI Contribution Host

**Branch**: `011-ui-contribution-host` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/011-ui-contribution-host/spec.md`

## Summary

Introduce a single core browser contribution host for plugin-facing UI surfaces: navigation, plugin screens, settings-facing plugin panel placement metadata, player controls, player panels, player overlays, keyboard shortcuts, and guided tours. The host will register and inspect contributions through the capability runtime, apply deterministic placement and lifecycle policy, preserve known legacy UI entry points as compatibility-backed contribution records, expose redaction-safe diagnostics, and keep plugin-owned UI state private.

## Technical Context

**Language/Version**: Vanilla browser JavaScript in `static/`; Python 3.12 backend only for existing plugin manifest/inventory surfaces if tests need backend validation  
**Primary Dependencies**: Existing `static/capabilities.js`, `static/app.js`, `static/tour-engine.js`, Tailwind/static CSS, existing plugin loader; no new frontend framework or build step  
**Storage**: In-memory contribution registry with optional `localStorage` persistence for user-disabled contribution ids and ordering preferences; diagnostics snapshots stay redaction-safe and bounded  
**Testing**: Node built-in test runner for `tests/js/*.test.js`; Playwright browser smoke for app load/console checks; focused pytest only if backend plugin manifest inventory behavior changes  
**Target Platform**: Local browser UI served by the self-hosted Slopsmith FastAPI app  
**Project Type**: Single web app with vanilla frontend host and existing Python backend/plugin inventory  
**Performance Goals**: Prompt-free `register-contribution`, `list-contributions`, and `inspect` settle within the capability runtime default handler timeout budget (250 ms in `static/capabilities.js`) for normal local plugin counts; diagnostics remain under 64 KB  
**Constraints**: No React/Vue/Svelte/TypeScript/build pipeline; no arbitrary direct UI mutation modeling; guided tours require user action to start; settings panel handling is placement metadata only; known legacy surfaces remain compatible during migration; diagnostics exclude settings values, local paths, live UI object handles, executable callback details, and plugin-private payloads  
**Scale/Scope**: One core UI contribution host covering eight surface families, existing bundled plugins, known legacy manifest/globals/tour/shortcut entry points, and compatibility bridge reporting

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**I. Self-Hosted, Single-User, Docker-First**: PASS. The feature is browser-side coordination over existing plugin UI and does not add accounts, auth, mandatory paths, or deployment dependencies.

**II. Vanilla Frontend — No Frameworks**: PASS. The design uses source-served vanilla JavaScript modules under `static/`, existing DOM/app globals, and existing Node/Playwright tests; no framework, bundler, JSX, or TypeScript is introduced.

**III. Plugins Are the Extension Point — Isolated by `load_sibling`**: PASS. The host coordinates plugin UI contribution metadata while leaving plugin-owned implementation and backend routes inside plugins. Backend import rules are unaffected.

**IV. Backwards-Compatible CDLC Library**: PASS. The feature does not touch DLC files, library scanning, song formats, arrangement IDs, or highway WebSocket payloads.

**V. Pure-Function Core Libraries, Tested**: PASS. No new `lib/` module is planned. Shared frontend helpers will have focused Node tests.

**VI. Observability Over Chattiness**: PASS. The host produces bounded, redaction-safe diagnostics and compatibility bridge hits instead of console-heavy behavior.

**VII. Versioned, Migration-Aware Settings**: PASS. Settings-facing plugin panels are metadata/placement only; settings values, persistence semantics, backup/import, and migration remain out of scope.

**Gate Result**: PASS. No constitutional violations require complexity tracking.

## Project Structure

### Documentation (this feature)

```text
specs/011-ui-contribution-host/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
static/
├── capabilities.js                  # Existing runtime; add active review metadata/reservation changes
├── capabilities/
│   └── ui-contributions.js           # New core UI contribution host
├── app.js                            # Existing navigation, plugin loading, shortcuts, player controls integration points
├── tour-engine.js                    # Existing tour registry/start behavior to bridge into host
├── index.html                        # Script load order for new host
└── style.css                         # Only if host needs minimal shared contribution-state styling

plugins/capability_inspector/
└── screen.js                         # Render UI contribution diagnostics/support panel

tests/js/
├── ui_contributions_test_harness.js  # New VM/browser-like harness for host tests
├── ui_contributions_domain.test.js   # Registration, placement, lifecycle, conflict tests
├── ui_contributions_lifecycle.test.js # Placement, conflict, lifecycle, and duplicate-mount tests
├── ui_contributions_compat.test.js   # Known legacy bridge tests
├── ui_contributions_diagnostics.test.js # Redaction/limits/outcome tests
├── tour_engine.test.js               # Extend only if tour behavior changes directly
├── capability_inspector_render.test.js # Add inspector support rendering coverage
└── capabilities_*.test.js            # Update only for active domain/reservation expectations

tests/browser/
└── check-errors.spec.ts              # Browser smoke for console/user-visible errors

docs/
├── capability-domains.md
├── capability-roadmap.md
├── capability-safety-matrix.md
└── capability-recipes.md
```

**Structure Decision**: Use the existing vanilla frontend plus capability runtime structure. The contribution host is a new `static/capabilities/` module loaded after `static/capabilities.js` and before plugin hydration so it can translate manifest-backed legacy fields before plugin scripts register richer native contributions.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |

## Phase 0: Research

See [research.md](research.md). All technical-context unknowns are resolved by existing Slopsmith patterns: source-served vanilla JavaScript, capability runtime owner registration, VM-based Node tests, compatibility shim diagnostics, and existing app/tour/shortcut globals.

## Phase 1: Design & Contracts

See [data-model.md](data-model.md), [contracts/ui-contributions.md](contracts/ui-contributions.md), and [quickstart.md](quickstart.md).

## Post-Design Constitution Check

**Gate Result**: PASS. The design artifacts preserve the original constitution result: no new framework/build step, no backend deployment dependency, no DLC/library changes, no settings value migration, and redaction-first diagnostics. Complexity tracking remains unnecessary.
