# Research: UI Navigation And Plugin Screens

## Decision: Layer specialized navigation/screen domains over `ui.contributions`

**Rationale**: The existing `ui.contributions` host already provides stable contribution identity, placement ordering, lifecycle vocabulary, compatibility bridge accounting, diagnostics trimming, and manifest-backed legacy translations for `navigation` and `plugin-screen` surfaces. A smaller specialized host can own current-screen state, navigation transitions, restore fallback, screen-target validation, and migration gates without duplicating the shared contribution registry.

**Alternatives considered**:
- Extend `ui.contributions` directly with all navigation behavior: rejected because current-screen state, back/restore semantics, and screen-target validation are specialized behavior and would make the shared substrate less reusable.
- Replace `showScreen` entirely in one step: rejected because existing plugin wrappers and legacy screens must continue working during migration.
- Keep navigation as app-only globals: rejected because the spec requires prompt-free inspection, compatibility bridge accounting, and redaction-safe diagnostics.

## Decision: Use active domains `ui.navigation` and `ui.plugin-screens` with one core browser host module

**Rationale**: The roadmap identifies navigation and plugin screens as related but distinct specialized UI domains. A single source-served module can register two core owner participants and share internal state where the domains naturally overlap: navigation entries open screen targets, while plugin screens expose lifecycle and availability. Keeping the domain names separate gives diagnostics and future removal gates clearer ownership.

**Alternatives considered**:
- Use one combined `ui.navigation-screens` domain: rejected because it would diverge from the roadmap and make later specialization harder.
- Create two independent modules: rejected for this slice because current-screen state and plugin-screen lifecycle are coupled enough that two modules would need cross-module locking and duplicate diagnostics.

## Decision: Keep browser URL and deep-link routing out of scope

**Rationale**: Current Slopsmith plugin screens are in-app screen targets, not route-addressable pages. Deferring URL/deep-link semantics keeps this slice focused on screen lifecycle, back/restore behavior, and compatibility migration without adding external route synchronization.

**Alternatives considered**:
- Add browser history entries for every plugin screen: rejected because it changes user-visible navigation semantics beyond the specified migration.
- Add full direct deep links: rejected because deep-link target validation, reload hydration, missing plugin handling, and URL compatibility deserve a separate routing slice.

## Decision: Default legacy and unspecified screen lifecycle to mounted-but-hidden

**Rationale**: Existing plugin screens generally assume their DOM remains available after first load. Defaulting legacy/unspecified screens to mounted-but-hidden preserves migration behavior, while native screens can declare a stricter teardown policy when they are safe to unmount.

**Alternatives considered**:
- Always tear down inactive screens: rejected because it risks breaking plugins that rely on retained DOM or module state.
- Always keep every screen mounted: rejected because native screens should be able to opt into cleanup where needed.

## Decision: Restore fallback uses plugin-declared fallback, then core library/home

**Rationale**: Plugin screens may have valid nested flows where a plugin-known fallback is the best recovery target. When no safe fallback exists, core library/home is predictable and avoids returning users to stale or unavailable plugin state.

**Alternatives considered**:
- Always return to the most recent available core screen: rejected because it loses plugin-specific recovery intent.
- Stay on the current failed screen: rejected because it can trap users on unavailable plugin UI.

## Decision: Allow only known core or compatibility-backed legacy unregistered targets

**Rationale**: Migration requires legacy screen targets to remain reachable, and core screens predate the new host. Unknown unregistered targets should be blocked with safe unavailable-target diagnostics so arbitrary ids cannot bypass native validation.

**Alternatives considered**:
- Block every unregistered target: rejected because it would break migration paths before native records exist.
- Allow unknown legacy targets but diagnose unsupported behavior: rejected because it would preserve ambiguous behavior the host cannot safely manage.

## Decision: Test with Node VM harness plus Playwright smoke

**Rationale**: Existing capability hosts use VM-based Node tests for fast deterministic registration, dispatch, diagnostics, and migration behavior. Browser smoke remains useful for verifying script load order, `showScreen` integration, and Capability Inspector rendering.

**Alternatives considered**:
- Test only with Playwright: rejected because navigation conflict, lifecycle, and diagnostics matrices need fast focused unit coverage.
- Add backend pytest as the primary validation: rejected because this slice is browser-hosted; pytest is only needed if backend plugin inventory metadata changes.
