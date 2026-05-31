# Quickstart: UI Navigation And Plugin Screens

## Scope

This slice promotes app navigation and plugin screens into active capability domains layered over the existing `ui.contributions` substrate. It owns in-app navigation state only; browser URL routing and direct deep links are deferred.

## Expected Implementation Shape

- Add a source-served browser host module for `ui.navigation` and `ui.plugin-screens`.
- Load it after `static/capabilities/ui-contributions.js` and before plugin hydration.
- Keep shared placement records in `ui.contributions` for `navigation` and `plugin-screen` surfaces.
- Integrate with `showScreen` so navigation transitions and screen lifecycle are recorded without breaking legacy wrappers.
- Translate manifest `nav` and `screen` behavior into compatibility bridge records during migration.
- Render navigation/screen support state in Capability Inspector.

## Validation Commands

Focused JavaScript host tests:

```bash
node --test tests/js/ui_navigation_*.test.js
```

Adjacent capability regressions:

```bash
node --test tests/js/ui_contributions_*.test.js tests/js/capabilities_*.test.js
```

Browser smoke for app load, plugin screen open/restore, diagnostics contribution/export inclusion, and inspector rendering:

```bash
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

Focused backend tests are needed only if plugin manifest inventory output changes:

```bash
uv run pytest tests/test_plugins.py -q
```

## Manual Smoke Workflow

1. Start Slopsmith through the normal Docker-backed app flow.
2. Open the app and confirm core navigation still reaches Library, Settings, and Player as before.
3. Open a plugin nav entry and verify the plugin screen appears once.
4. Leave the plugin screen and return through back/restore behavior.
5. Reload or rehydrate plugins and verify the same plugin screen does not duplicate its nav entry or active screen record.
6. Open Capability Inspector and inspect navigation/screen state, compatibility bridges, and migration gates.
7. Export diagnostics and confirm navigation/screen data is present without raw selectors, callback details, live UI handles, user-entered values, paths, or plugin-private payloads.

## Migration Expectations

- Legacy manifest `nav` entries and plugin `screen` fields remain reachable when safely attributed.
- Native navigation/screen declarations supersede equivalent compatibility records for visible placement.
- Unknown unregistered screen targets are blocked with an unavailable-target reason.
- Legacy or unspecified screens default to mounted-but-hidden when inactive.
- Plugin-declared restore fallback is used when safe; otherwise restore falls back to core library/home.

## Done Signals

- Prompt-free list/inspect returns ordered navigation entries and plugin screen summaries within 250 ms for normal local plugin counts.
- Re-registering a navigation entry or screen 10 times leaves one active record and one visible UI entry.
- Automated navigation scenarios leave exactly one current-screen summary.
- Compatibility bridge records are emitted for all covered legacy navigation/screen surfaces exercised by tests.
- Diagnostics stay under 64 KB while retaining current state, active failures, active bridges, blocked gates, and at least five critical outcomes.
