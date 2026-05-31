# Implementation Plan: UI Navigation And Plugin Screens

**Branch**: `013-ui-navigation-screens` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/013-ui-navigation-screens/spec.md`

## Summary

Promote app navigation and plugin screens into active browser capability domains (`ui.navigation` and `ui.plugin-screens`) layered over the existing `ui.contributions` substrate. The implementation will preserve legacy plugin `nav` and `screen` behavior during migration, centralize current-screen state and restore/fallback behavior, validate screen targets, record screen lifecycle transitions, expose migration gates, and produce redaction-safe diagnostics without adding URL/deep-link routing or a new frontend framework.

## Technical Context

**Language/Version**: Vanilla browser JavaScript in `static/`; Python 3.12 backend only if plugin manifest inventory tests require backend coverage  
**Primary Dependencies**: Existing `static/capabilities.js`, `static/capabilities/ui-contributions.js`, `static/app.js`, Capability Inspector plugin, diagnostics client namespace, Tailwind/static CSS; no new frontend framework or build step  
**Storage**: In-memory navigation/screen registry and current-screen state, with optional `localStorage` only for safe preferences such as last known/restorable screen or disabled ids; no browser URL/deep-link state in this slice  
**Testing**: Node built-in test runner for `tests/js/*.test.js`; Playwright smoke through `npm test`; focused pytest via `uv run pytest` only if backend plugin inventory metadata changes  
**Target Platform**: Local browser UI served by the self-hosted Slopsmith FastAPI app  
**Project Type**: Single self-hosted web app with vanilla frontend capability hosts and existing Python backend/plugin loader  
**Performance Goals**: Prompt-free registration/list/inspect/navigation-policy decisions complete inside the capability runtime's normal 250 ms handler budget for local plugin counts; diagnostics remain under 64 KB while retaining required critical state  
**Constraints**: No React/Vue/Svelte/TypeScript/build pipeline; no auth/user model; no browser URL routing or direct deep-link loading; legacy/unspecified screens default to mounted-but-hidden; unknown unregistered targets are blocked unless known core or compatibility-backed legacy; diagnostics exclude user-entered values, local paths, raw selectors beyond safe ids, callback details, live UI handles, and plugin-private payloads  
**Scale/Scope**: Existing Slopsmith single-user plugin set, known core screens, known legacy manifest `nav`/`screen` fields, supported screen-switch entry points, repeated plugin hydration, and normal app/plugin screen smoke workflows

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**I. Self-Hosted, Single-User, Docker-First**: PASS. The feature is browser-side navigation/screen coordination over existing local plugin UI and adds no accounts, auth, mandatory paths, or deployment dependencies.

**II. Vanilla Frontend — No Frameworks**: PASS. The plan uses source-served vanilla JavaScript under `static/`, existing globals, and existing Node/Playwright tests. No framework, bundler, JSX, TypeScript, or build pipeline is introduced.

**III. Plugins Are the Extension Point — Isolated by `load_sibling`**: PASS. The host coordinates plugin navigation/screen metadata and lifecycle but leaves plugin-owned UI and backend implementation inside plugins. Backend sibling import rules are unaffected.

**IV. Backwards-Compatible CDLC Library**: PASS. The feature does not touch DLC files, library scan behavior, song formats, arrangement IDs, or highway WebSocket payloads.

**V. Pure-Function Core Libraries, Tested**: PASS. No new `lib/` module is planned. Browser host helpers will have focused Node tests.

**VI. Observability Over Chattiness**: PASS. The feature adds bounded, redaction-safe diagnostics, compatibility bridge records, and migration gates rather than console-heavy troubleshooting.

**VII. Versioned, Migration-Aware Settings**: PASS. Optional localStorage use is limited to safe navigation preferences or disabled ids. Settings values, backup/import, and plugin state migration are out of scope.

**Gate Result**: PASS. No constitutional violations require complexity tracking.

## Project Structure

### Documentation (this feature)

```text
specs/013-ui-navigation-screens/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── ui-navigation.md # Phase 1 command contract
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
static/
├── capabilities.js                     # Existing runtime; add active review metadata/outcomes if needed
├── capabilities/
│   ├── ui-contributions.js              # Existing shared substrate for navigation/plugin-screen contribution records
│   └── ui-navigation.js                 # New specialized host for ui.navigation and ui.plugin-screens
├── app.js                               # Integrate showScreen, restore fallback, legacy manifest translation, plugin hydration
├── index.html                           # Load ui-navigation after ui-contributions and before plugin hydration
└── style.css                            # Only if small shared unavailable-state styling is required

plugins/capability_inspector/
└── screen.js                            # Render navigation/screen diagnostics, current screen, bridges, and gates

tests/js/
├── ui_navigation_test_harness.js         # New VM harness layered over ui_contributions harness
├── ui_navigation_domain.test.js          # Owner registration, list/inspect, validation, target policy
├── ui_navigation_lifecycle.test.js       # current screen, mounted-hidden default, teardown, rehydration
├── ui_navigation_restore.test.js         # back/restore fallback and unavailable target cases
├── ui_navigation_compat.test.js          # legacy nav/screen bridges, native supersession, migration gates
├── ui_navigation_diagnostics.test.js     # schema, trimming, redaction, critical retention
├── ui_contributions_*.test.js            # Adjacent regression tests
└── capabilities_*.test.js                # Runtime active-domain/outcome regression tests if metadata changes

tests/browser/
└── check-errors.spec.ts                  # App load, plugin screen open/restore, inspector panel smoke

docs/
├── capability-domains.md
├── capability-roadmap.md
├── capability-safety-matrix.md
└── capability-recipes.md
```

**Structure Decision**: Use the existing vanilla frontend capability-host structure. Add a specialized `static/capabilities/ui-navigation.js` module that registers `ui.navigation` and `ui.plugin-screens`, delegates shared placement records to `ui.contributions`, and integrates with `static/app.js` around `showScreen`, plugin hydration, and legacy manifest translation.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |

## Phase 0: Research

See [research.md](research.md). All technical-context decisions are resolved: build on `ui.contributions`, use separate roadmap domain names with one core module, keep URL/deep-link routing deferred, default legacy lifecycle to mounted-but-hidden, use plugin-declared restore fallback before core library/home, block unknown unregistered targets, and validate with Node VM tests plus Playwright smoke.

## Phase 1: Design & Contracts

See [data-model.md](data-model.md), [contracts/ui-navigation.md](contracts/ui-navigation.md), and [quickstart.md](quickstart.md).

## Post-Design Constitution Check

**Gate Result**: PASS. The design artifacts preserve the pre-design result: source-served vanilla JavaScript only, no deployment/auth/path changes, no DLC/library behavior changes, no new core `lib/` module, no settings-value migration, and redaction-first diagnostics. Complexity tracking remains unnecessary.
