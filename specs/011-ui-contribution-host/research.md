# Research: UI Contribution Host

## Decision: Use one active `ui.contributions` host with surface-specific records

**Rationale**: The specification asks for one shared contribution host across navigation, plugin screens, settings panel metadata, player controls, panels, overlays, shortcuts, and tours. A single capability owner keeps contribution identity, conflict policy, lifecycle state, compatibility bridge accounting, and diagnostics consistent while still grouping records by surface.

**Alternatives considered**: Promote separate active domains (`ui.navigation`, `ui.plugin-screens`, `settings`, `ui.player-controls`, etc.) in one slice. Rejected because it would multiply command contracts and tests before the shared substrate exists. Keep UI surfaces out of the runtime graph. Rejected because diagnostics and migration gates require a visible active contract.

## Decision: Keep the implementation in source-served vanilla JavaScript

**Rationale**: Slopsmith core frontend is plain JavaScript with existing globals and no build pipeline. The host can follow existing modules such as `static/capabilities/playback.js`, `static/capabilities/jobs.js`, and `static/capabilities/note-detection.js`: IIFE, idempotent namespace guard, `capabilities.registerOwner(...)`, command handlers, events, diagnostics contribution, and compatibility shim records.

**Alternatives considered**: Add a frontend framework or typed build layer for richer UI composition. Rejected by the constitution and unnecessary for a control-plane host. Move the host into backend routes. Rejected because the managed surfaces and legacy globals are browser-side.

## Decision: Load the host before plugin hydration

**Rationale**: `static/app.js` currently loads plugin manifest `nav`, screen, settings, script, and tour data during plugin hydration. Loading `static/capabilities/ui-contributions.js` before plugin hydration lets core translate known manifest fields into compatibility-backed contributions and lets plugin scripts replace them with richer native records without duplicate UI.

**Alternatives considered**: Load after all plugins. Rejected because legacy manifest fields would already be rendered before attribution. Load inside `app.js` only. Rejected because previous domains have used focused capability modules for reviewable ownership and tests.

## Decision: Treat settings panels as placement metadata only

**Rationale**: Clarification resolved that settings-facing plugin panels belong in this slice only for placement, visibility, lifecycle, and diagnostics metadata. Settings values, validation, persistence, backup/import, and data migration remain plugin/settings-system responsibilities.

**Alternatives considered**: Exclude settings panels entirely. Rejected because the roadmap's shared UI substrate includes settings placement and diagnostics. Include full settings value lifecycle. Rejected as too broad and constitutionally sensitive.

## Decision: Deterministic conflict resolution by policy priority

**Rationale**: Conflicting contributions in the same region/scope/layer/target should not make the UI unpredictable. The host selects the highest policy-priority active contribution using stable tie-breaking and marks lower-priority conflicts degraded or disabled with diagnostics.

**Alternatives considered**: Let all conflicts remain active. Rejected because it preserves overlap and shortcut ambiguity. Block the whole region. Rejected because one bad plugin would remove unrelated contributions. Ask users at runtime. Rejected because conflict handling should be predictable and prompt-free.

## Decision: Guided tours require user action to start

**Rationale**: Existing tour behavior already distinguishes availability from start. The contribution host should list eligible tours and manage target availability/lifecycle cleanup, but should not surprise users with automatic overlays. User action can be a menu item, button, or prompt click.

**Alternatives considered**: Auto-start every eligible tour. Rejected as intrusive. Auto-start only first-run core tours. Rejected because it complicates the shared policy. Track metadata only and defer lifecycle. Rejected because tours are explicitly part of the requested slice.

## Decision: Bridge only known legacy surfaces and explicit legacy entry points

**Rationale**: Known fields/globals are testable: manifest `nav`, `screen`, `settings`, legacy shortcut registration, known tour registration/start paths, player-control/panel/overlay hooks that core owns or can observe, and compatibility shims surfaced through the capability runtime. Arbitrary direct UI mutation is not reliably attributable or reversible.

**Alternatives considered**: Observe and model arbitrary UI mutation. Rejected as brittle and likely to capture private plugin implementation. Bridge manifest fields only. Rejected because runtime legacy globals such as shortcuts and tours are important migration surfaces. No bridging. Rejected because preserving existing plugin UI is a core user story.

## Decision: Contribution ids are unique per plugin across all surfaces

**Rationale**: Per-plugin global uniqueness makes update/unregister behavior and diagnostics unambiguous. A plugin re-registering the same id updates the same contribution; using the same id for a different surface is rejected or degraded.

**Alternatives considered**: Unique only per plugin and surface. Rejected because the same id could refer to unrelated UI in diagnostics. Globally unique across all plugins. Rejected because plugin id already scopes identity. Allow duplicates with different labels/regions. Rejected because it weakens lifecycle cleanup and conflict reporting.

## Decision: Diagnostics use the existing capability redaction pattern and 64 KB budget

**Rationale**: The capability runtime already caps snapshots at 64 KB and preserves current participants, conflicts, shims, safety notes, and recent decisions. UI contribution diagnostics should follow that pattern: current contribution summaries, active conflicts, active bridges, and at least five critical recent outcomes must survive trimming.

**Alternatives considered**: Larger per-domain diagnostics. Rejected because UI contribution state can grow with plugin count and should stay support-bundle friendly. Export raw contribution payloads. Rejected because callbacks, live UI handles, settings values, local paths, selectors, and plugin-private data are sensitive or noisy.

## Decision: Test primarily with Node VM harnesses plus focused browser smoke

**Rationale**: Existing capability domains use Node's built-in test runner and VM-style harnesses for deterministic command, diagnostics, and compatibility behavior. Browser smoke remains useful for integration with `index.html`, plugin hydration, and console/user-visible error checks.

**Alternatives considered**: Only Playwright tests. Rejected because conflict and diagnostics cases are easier and faster in deterministic unit tests. Only static tests. Rejected because lifecycle cleanup and duplicate-mount behavior need behavior tests.
