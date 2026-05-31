# Implementation Plan: Specialized UI/UX Hosts

**Branch**: `014-specialized-ui-hosts` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/014-specialized-ui-hosts/spec.md`

## Summary

Promote the remaining specialized UI/UX surfaces into managed browser capability hosts layered over the existing `ui.contributions` substrate and the `ui.navigation`/`ui.plugin-screens` host. The slice covers settings panels, player controls, player panels, player overlays, keyboard shortcuts, command UX, visualization UX, guided tours, and library actions. It preserves legacy behavior through compatibility records, delegates privileged or long-running command/action execution to existing capability hosts, centralizes deterministic placement/lifecycle/conflict rules, enforces baseline accessibility behavior, and exports bounded redaction-safe diagnostics and migration gates.

## Technical Context

**Language/Version**: Source-served vanilla browser JavaScript in `static/`; Python 3.12 backend only for existing smoke/test harnesses if touched  
**Primary Dependencies**: Existing `static/capabilities.js`, `static/capabilities/ui-contributions.js`, `static/capabilities/ui-navigation.js`, `static/app.js`, keyboard shortcut globals, player controls, `audio-mixer.js`, `highway.js`, `tour-engine.js`, Capability Inspector plugin, browser diagnostics namespace, Tailwind/static CSS; no new frontend framework or build step  
**Storage**: In-memory specialized UI registries and bounded histories, with optional `localStorage` only for safe preferences such as disabled ids, selected visualization provider, or ordering choices; no plugin-owned settings values or private action payloads are stored by the host  
**Testing**: Node built-in test runner for `tests/js/*.test.js`; Playwright smoke through `npm test`; focused pytest only if backend plugin inventory, settings export/import, or plugin manifest output changes  
**Target Platform**: Local browser UI served by the self-hosted Slopsmith FastAPI app  
**Project Type**: Single self-hosted web app with vanilla frontend capability hosts and existing Python backend/plugin loader  
**Performance Goals**: Prompt-free register/list/inspect/conflict decisions complete inside the existing 250 ms capability handler budget for normal local plugin counts; diagnostics stay under 100 KB while retaining required critical state  
**Constraints**: No React/Vue/Svelte/TypeScript/build pipeline; no new auth/account/permission model; no browser URL routing or broad visual redesign; no second privileged execution policy system; plugin settings values remain plugin-owned; diagnostics exclude settings values, secrets, user text, local paths, raw selectors beyond safe identifiers, URLs with private data, callback details, live handles, media buffers, recordings, raw song filenames, and plugin-private payloads; hosted interactive surfaces must expose accessible names, deterministic focus/restore behavior, transient close behavior, and reduced-motion-safe tour/overlay behavior  
**Scale/Scope**: Existing Slopsmith single-user plugin set, bundled/first-party UI surfaces, known legacy settings/player/overlay/shortcut/visualization/tour/library entry points, repeated plugin hydration, normal library/settings/player workflows, and migration-readiness smoke for covered surfaces

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**I. Self-Hosted, Single-User, Docker-First**: PASS. The feature coordinates local browser/plugin UI and adds no users, accounts, auth, mandatory paths, or deployment dependencies.

**II. Vanilla Frontend - No Frameworks**: PASS. The plan extends source-served vanilla JavaScript under `static/` and existing globals/capability hosts. No framework, bundler, JSX, TypeScript, or build pipeline is introduced.

**III. Plugins Are the Extension Point - Isolated by `load_sibling`**: PASS. The host manages plugin-declared UI metadata and lifecycle while leaving plugin-owned UI behavior and backend routes inside plugins. Backend sibling import rules are unchanged.

**IV. Backwards-Compatible CDLC Library**: PASS. The feature does not touch DLC files, library scan semantics, PSARC/sloppak formats, arrangement IDs, or highway WebSocket payloads.

**V. Pure-Function Core Libraries, Tested**: PASS. No new `lib/` module is planned. Browser host helpers will have focused Node coverage.

**VI. Observability Over Chattiness**: PASS. The feature adds bounded, redaction-safe diagnostics, migration gates, bridge records, and safe outcomes rather than console-heavy troubleshooting.

**VII. Versioned, Migration-Aware Settings**: PASS. Settings values and import/export mutation remain plugin-owned or existing Settings API responsibilities. The new host records only safe panel metadata and backup/import summaries.

**Gate Result**: PASS. No constitutional violations require complexity tracking.

## Project Structure

### Documentation (this feature)

```text
specs/014-specialized-ui-hosts/
├── plan.md                         # This file (/speckit-plan command output)
├── research.md                     # Phase 0 output (/speckit-plan command)
├── data-model.md                   # Phase 1 output (/speckit-plan command)
├── quickstart.md                   # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── specialized-ui-hosts.md     # Phase 1 command contract
└── tasks.md                        # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
static/
├── capabilities.js                         # Existing runtime; activate specialized UI domains and outcomes as needed
├── capabilities/
│   ├── ui-contributions.js                 # Existing shared placement/lifecycle/diagnostics substrate
│   ├── ui-navigation.js                    # Existing app navigation/plugin-screen host dependency
│   └── ui-specialized-hosts.js             # New shared specialized host module for included UI/UX surfaces
├── app.js                                  # Integrate settings/player/library/tour/shortcut/visualization bridges and host adapters
├── audio-mixer.js                          # Integrate mixer/control compatibility if player-control faders are represented
├── highway.js                              # Read-only context for overlay/visualization compatibility metadata; no renderer rewrite
├── tour-engine.js                          # Integrate tour eligibility/start/stop bridge and native records
├── index.html                              # Load specialized host after ui-navigation and before plugin hydration
└── style.css                               # Only small shared unavailable/accessibility state styles if needed

plugins/capability_inspector/
└── screen.js                               # Render specialized host diagnostics, gates, conflicts, and safe outcomes

tests/js/
├── ui_specialized_test_harness.js          # VM harness layered over capabilities, ui-contributions, and ui-navigation
├── ui_specialized_foundation.test.js       # Owner/list/inspect timing and shared lifecycle coverage
├── ui_specialized_settings.test.js         # Settings panel metadata, legacy bridge, redaction, backup/import summary
├── ui_specialized_player.test.js           # Controls, panels, overlays, lifecycle, conflicts, focus/teardown
├── ui_specialized_commands.test.js         # Keyboard shortcut and command UX scopes, conflicts, help metadata, delegation
├── ui_specialized_accessibility.test.js    # Accessible names, focus restore, escape close, reduced-motion metadata
├── ui_specialized_visualization.test.js    # Picker, auto-match, fallback/revert, legacy visualization globals
├── ui_specialized_guided_library.test.js   # Tours, library actions, eligibility, user-action starts, safe outcomes
├── ui_specialized_diagnostics.test.js      # Snapshot schema, trimming, redaction, migration gates, accessibility records
├── capability_inspector_render.test.js     # Specialized host support panel rendering
├── ui_contributions_*.test.js              # Adjacent regression tests
├── ui_navigation_*.test.js                 # Adjacent dependency regression tests
└── capabilities_*.test.js                  # Runtime active-domain/outcome regression tests if metadata changes

tests/browser/
├── basic-load.spec.ts                      # Existing app load smoke
└── check-errors.spec.ts                    # Settings/player/visualization/tour/library smoke and diagnostics export

docs/
├── capability-domains.md                   # Active specialized domain documentation
├── capability-roadmap.md                   # Mark migrated UI/UX slices and remaining future domains
├── capability-safety-matrix.md             # Safety/ownership rows for activated domains
└── capability-recipes.md                   # Plugin author recipes for settings/player/commands/visualization/tours/library actions
```

**Structure Decision**: Use one source-served vanilla JS specialized-host module that registers the included domain owners and delegates placement records to `ui.contributions` while using `ui.navigation` for screen/current-context awareness. This keeps common validation, conflict resolution, accessibility checks, bridge accounting, migration gates, and diagnostics in one place while allowing per-surface command adapters and tests.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |

## Phase 0: Research

See [research.md](research.md). All technical-context decisions are resolved: layer over `ui.contributions`, use one shared specialized host module with per-surface adapters, keep privileged/long-running execution delegated to existing capability hosts, enforce baseline accessibility in the host contract, keep settings values plugin-owned, preserve legacy behavior through compatibility records, and validate with focused Node VM tests plus Playwright smoke.

## Phase 1: Design & Contracts

See [data-model.md](data-model.md), [contracts/specialized-ui-hosts.md](contracts/specialized-ui-hosts.md), and [quickstart.md](quickstart.md).

## Post-Design Constitution Check

**Gate Result**: PASS. The design artifacts preserve the pre-design result: vanilla browser JavaScript only, no auth/deployment/path changes, no DLC/library behavior changes, no new core `lib/` module, no second privileged execution policy system, settings values remain plugin-owned, and diagnostics remain redaction-first. Complexity tracking remains unnecessary.
