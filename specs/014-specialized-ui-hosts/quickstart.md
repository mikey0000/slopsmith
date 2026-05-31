# Quickstart: Specialized UI/UX Hosts

## Prerequisites

- Use the existing Slopsmith development environment.
- Do not add a frontend framework, TypeScript, bundler, or build step.
- Keep the shared UI contribution substrate and navigation host loaded before the specialized host.

## Expected Implementation Shape

1. Add the specialized host module under `static/capabilities/`.
2. Load it from `static/index.html` after `ui-navigation.js` and before plugin hydration.
3. Register active capability owners for the included specialized surfaces.
4. Delegate placement records to `window.slopsmith.uiContributions`.
5. Use `window.slopsmith.uiNavigation` for current screen/context awareness where needed.
6. Keep settings values, renderer internals, command payloads, and plugin-private state outside host diagnostics.
7. Delegate privileged or long-running command/library action execution to existing capability hosts and record only safe intent/outcome summaries.
8. Enforce hosted-surface accessibility requirements: accessible names, focus/restore behavior, escape/close behavior, and reduced-motion-safe tours/overlays.

## Focused Validation

Use this timing fixture for SC-001 and T016: create at least 45 synthetic plugin owners, register one valid native contribution per included surface for each owner, add at least 10 mixed conflict/legacy records, perform one warmup inspection, then run five register/list/inspect sweeps. Each sweep must keep prompt-free list/inspect results within 250 ms at p95, expose at least 95% of valid registrations, and produce deterministic counts across repeated runs. The current VM fixture in `tests/js/ui_specialized_foundation.test.js` completes the five-sweep list/inspect pass in roughly 55 ms on a local Node run.

Run focused specialized host tests:

```bash
node --test tests/js/ui_specialized_*.test.js
```

Run adjacent capability regression tests:

```bash
node --test tests/js/ui_contributions_*.test.js tests/js/ui_navigation_*.test.js tests/js/capabilities_*.test.js
```

Run syntax checks for touched browser files:

```bash
node --check static/capabilities/ui-specialized-hosts.js
node --check static/app.js
node --check plugins/capability_inspector/screen.js
node --check static/audio-mixer.js
node --check static/highway.js
node --check static/tour-engine.js
```

Run browser smoke:

```bash
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

If Docker is unavailable locally, start a native temporary server first and rerun the same Playwright command so it reuses `localhost:8000`:

```bash
PYTHONPATH="lib:." HOST=127.0.0.1 PORT=8000 CONFIG_DIR=/tmp/slopsmith-specialized-ui-pw-config DLC_DIR="$PWD/tests/fixtures" SLOPSMITH_DEMO_MODE=1 uv run python main.py
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

Stop the temporary server after the smoke run.

## Optional Backend Validation

Run backend validation only if backend plugin inventory, settings export/import endpoints, or plugin manifest output changes:

```bash
uv run pytest tests/test_plugins.py tests/test_settings_export.py tests/test_settings_api.py -q
```

## Manual Smoke Checklist

- Settings opens with native and compatibility-backed panel summaries.
- Player controls render in deterministic order and conflicts are visible in diagnostics.
- Player panels and overlays hide/teardown cleanly on player exit and plugin disable.
- Shortcut/command help shows active winner and disabled conflicts.
- Visualization picker/auto-match/fallback decisions are inspectable without renderer internals.
- Tours are visible as available but never auto-start.
- Library actions appear only for applicable visible rows and return safe outcomes.
- Accessibility smoke confirms accessible names, focus restore, escape close, and reduced-motion-safe tour/overlay behavior.
- Diagnostics export includes `slopsmith.specialized_ui_hosts.diagnostics.v1`, migration gates, bridge records, and redaction-safe outcomes under 100 KB.
