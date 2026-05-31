# Quickstart: UI Contribution Host

## Prerequisites

Use the existing Slopsmith development setup. No new frontend framework, build step, or service dependency is expected for this feature.

## Expected implementation touch points

- `static/capabilities/ui-contributions.js`: core contribution host.
- `static/capabilities.js`: active-domain metadata and diagnostics integration if needed.
- `static/index.html`: load the host before plugin hydration.
- `static/app.js`: adapters for plugin nav/screens/settings, player controls/panels/overlays, and shortcut bridges.
- `static/tour-engine.js`: tour contribution registration and user-action-only start behavior.
- `plugins/capability_inspector/screen.js`: UI contribution and bridge diagnostics rendering.
- `docs/capability-domains.md`, `docs/capability-roadmap.md`, `docs/capability-safety-matrix.md`, `docs/capability-recipes.md`, `CHANGELOG.md`: documentation updates.

## Static checks

```bash
node --check static/capabilities.js
node --check static/capabilities/ui-contributions.js
node --check static/app.js
node --check static/tour-engine.js
node --check plugins/capability_inspector/screen.js
```

If backend manifest behavior changes, also run:

```bash
python -m py_compile server.py plugins/__init__.py
```

## Unit tests

```bash
npm run test:js -- tests/js/ui_contributions_*.test.js
npm run test:js -- tests/js/capabilities_*.test.js tests/js/capability_inspector_render.test.js
npm run test:js -- tests/js/tour_engine.test.js
```

If the package script does not pass file arguments through as expected, run the Node runner directly:

```bash
node --test tests/js/ui_contributions_*.test.js tests/js/capability_inspector_render.test.js tests/js/capabilities_*.test.js tests/js/tour_engine.test.js
```

## Browser smoke

```bash
npm test -- tests/browser/check-errors.spec.ts
```

Run broader browser tests if shortcut or app navigation behavior changes:

```bash
npm test -- tests/browser/keyboard-shortcuts.spec.ts tests/browser/basic-load.spec.ts
```

## Manual validation script

1. Start the app normally and open the local UI.
2. Confirm the Capability Inspector is still reachable from navigation.
3. Confirm legacy plugin `nav`, `screen`, and settings panel entries still appear exactly once after repeated refreshes or repeated plugin hydration.
4. Register sample/native contributions for each surface in a development console or test plugin.
5. Verify `list-contributions` and `inspect` return redaction-safe summaries without prompts.
6. Create two conflicting contributions in the same conflict group and confirm the highest-priority contribution is active while the lower-priority contribution is degraded or disabled with a diagnostic reason.
7. Register and unregister a player panel or overlay contribution and confirm DOM, shortcuts, and visible state are cleaned up on teardown.
8. Confirm guided tours are listed or offered only when eligible and start only after an explicit click/menu action.
9. Confirm diagnostics stay under 64 KB and retain current contributions, active conflicts, active bridges, and at least five critical outcomes.
10. Confirm arbitrary direct DOM mutation by a plugin is not treated as a managed contribution.

## Migration readiness checks

Before removing any legacy UI path, confirm:

- Native contributions supersede normal legacy usage.
- Compatibility bridge hits are expected and counted.
- No duplicate visible UI appears after repeated hydration.
- Capability Inspector shows no unresolved conflicts for the surface.
- Existing plugins still work through either native contribution registration or explicit compatibility bridges.
