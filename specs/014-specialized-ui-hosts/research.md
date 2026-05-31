# Research: Specialized UI/UX Hosts

## Decision: Layer Specialized Hosts Over `ui.contributions`

**Rationale**: `ui.contributions` already provides shared identity, placement, lifecycle vocabulary, compatibility bridge accounting, and diagnostics concepts. The specialized slice needs behavior beyond placement for settings, player surfaces, commands, visualization, tours, and library actions, but it should not duplicate the substrate.

**Alternatives considered**:
- Extend `ui.contributions` directly with all surface-specific behavior: rejected because the shared substrate would become hard to reason about and would mix placement with per-surface policy.
- Build completely separate hosts per surface with no shared module: rejected because conflict handling, bridge accounting, diagnostics redaction, and accessibility rules would drift.

## Decision: Use One Shared Specialized Host Module With Per-Surface Adapters

**Rationale**: One `static/capabilities/ui-specialized-hosts.js` module can share validation, identity rules, conflict policy, lifecycle state, accessibility checks, bridge records, migration gates, and diagnostics while exposing per-surface command adapters for settings panels, player controls, player panels, player overlays, keyboard shortcuts, command UX, visualization UX, guided tours, and library actions.

**Alternatives considered**:
- One file per domain from the start: rejected for the first implementation slice because common behavior would be duplicated before the contract stabilizes.
- A single generic contribution API only: rejected because several surfaces need domain-specific fields such as renderer compatibility, delegated capability summaries, tour target availability, and shortcut scopes.

## Decision: Delegate Privileged And Long-Running Execution

**Rationale**: Commands and library actions may lead to imports, conversions, updates, plugin operations, or other privileged work. Existing `jobs` and `privileged-capabilities` domains already own authorization, job lifecycle, and privileged policy. This host should broker user intent, availability, and safe outcomes rather than become a second execution system.

**Alternatives considered**:
- Execute all commands directly after user action: rejected because it would duplicate existing policy and increase risk.
- Block all privileged/long-running actions: rejected because useful UI actions often need to start existing capability workflows.

## Decision: Keep Settings Values Plugin-Owned

**Rationale**: The settings host should coordinate panel visibility, ordering, lifecycle, backup/import summaries, and safe diagnostics, while the plugin remains responsible for values, validation, persistence, export/import bytes, and schema migration. This matches the existing Settings export/import model.

**Alternatives considered**:
- Centralize all settings values in the host: rejected because it would create a migration-heavy settings rewrite and expand privacy risk.
- Treat settings panels as generic DOM only: rejected because backup/import summaries and redaction class are key support needs.

## Decision: Baseline Accessibility Is Enforced By The Host Contract

**Rationale**: Hosted UI surfaces centralize controls, panels, overlays, tours, and command help. The host needs testable requirements for accessible names, deterministic keyboard focus/restore behavior, escape/close behavior for transient UI, and reduced-motion-safe tours/overlays. Plugin-owned internals can remain private, but hosted shells and contribution metadata must meet the baseline.

**Alternatives considered**:
- Leave accessibility entirely to plugins: rejected because the host would centralize inaccessible controls without a way to detect or explain failures.
- Diagnostics-only accessibility metadata: rejected because users need runtime behavior, not just support metadata.

## Decision: Preserve Legacy Behavior Through Compatibility Records

**Rationale**: Existing plugins use manifest settings fields, direct player control DOM, overlay canvases, shortcut globals, visualization globals, tour registration, and library injection. Compatibility records keep those paths reachable and attributable while native records gradually supersede visible placement and activation.

**Alternatives considered**:
- Remove legacy paths immediately: rejected because it would break existing plugins.
- Model arbitrary DOM mutation as managed UI: rejected because it cannot be safely attributed or lifecycle-managed.

## Decision: Diagnostics Stay Bounded And Redaction-First

**Rationale**: This slice spans many visible surfaces and support workflows. Diagnostics must include current state, conflicts, bridge hits, migration gates, and recent critical outcomes while excluding settings values, user text, local paths, URLs with private data, callbacks, handles, media buffers, recordings, song filenames, and plugin-private payloads.

**Alternatives considered**:
- Include raw contribution payloads for easier debugging: rejected because support bundles are shared and must not leak private data.
- Emit only aggregate counts: rejected because maintainers need enough surface/owner/status context to diagnose migration issues.

## Decision: Validate With Focused Browser-Host Tests Plus Smoke

**Rationale**: Most behavior is browser-side registry, validation, conflict resolution, lifecycle, and diagnostics. Node VM tests can exercise the host deterministically and cheaply, while Playwright smoke verifies integration with settings/player/library/tour surfaces and diagnostics export.

**Alternatives considered**:
- Rely only on Playwright: rejected because conflict and trimming matrices would be slower and less deterministic.
- Add backend pytest by default: rejected unless backend plugin inventory or settings API output changes.
