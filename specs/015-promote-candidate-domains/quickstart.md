# Quickstart: Promote Candidate Domains

## Prerequisites

- Keep core frontend code vanilla JavaScript under `static/`; do not add a framework, TypeScript, bundler, or build step.
- Use the existing capability runtime and adjacent active hosts for playback, audio session, note detection, jobs, privileged-capabilities, UI contributions, and specialized UI.
- Keep provider-private practice scoring, effect processing, recording media, collaboration transport, and plugin payloads outside the promoted-domain host.

## Expected Implementation Shape

1. Add a shared candidate-domain host module under `static/capabilities/` for `practice-session`, `audio-effects`, `recording`, and `collaboration`.
2. Load the module from `static/index.html` after its adjacent capability dependencies.
3. Register active runtime owners and review metadata for all four promoted domains in `static/capabilities.js`.
4. Implement shared participant registration, update, unregister, enable/disable, list, inspect, bridge accounting, and migration-gate helpers.
5. Implement domain-specific state policies:
   - one active practice session per playback session
   - one active audio-effects chain per live audio route
   - provider-owned recording media with no persistent recording references in the host
   - session-scoped collaboration permissions with no persistent remote trust
6. Delegate privileged, long-running, playback, audio, note-detection, and visible UI work to existing active capability hosts and store only safe summaries.
7. Add redaction-safe diagnostics using schema `slopsmith.candidate_domains.diagnostics.v1`, capped at 100 KB.
8. Render local support state in the Capability Inspector.
9. Update capability docs, safety matrix, roadmap, recipes, and changelog.

## Focused Validation

Run focused candidate-domain tests:

```bash
node --test tests/js/candidate_domains_*.test.js
```

Focused tests must include a local latency assertion that prompt-free `list`/`inspect` exposes at least 95% of valid participant registrations across the four promoted domains within 250 ms. The assertion should use the VM harness and avoid browser, network, or provider work so failures point to the candidate-domain host itself.

Run adjacent capability regression tests:

```bash
node --test tests/js/capabilities_*.test.js tests/js/audio_session_*.test.js tests/js/playback_*.test.js tests/js/note_detection_*.test.js tests/js/privileged_capabilities_*.test.js tests/js/ui_specialized_*.test.js tests/js/capability_inspector_render.test.js
```

Run syntax checks for touched browser files:

```bash
node --check static/capabilities/candidate-domains.js
node --check static/capabilities.js
node --check plugins/capability_inspector/screen.js
```

If visible app wiring changes, run browser smoke:

```bash
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

The app smoke result must also cover this candidate-domain scenario, either through an added Playwright spec or a recorded manual run:

1. Start and end a user-approved practice session.
2. Inspect audio-effects provider/route state.
3. Attempt a background recording start and confirm `user-action-required`.
4. Inspect collaboration availability without creating persistent trust.
5. Export diagnostics and confirm `slopsmith.candidate_domains.diagnostics.v1` is present without user-visible capability errors.

If Docker is unavailable locally, start the native server first and rerun the same Playwright command against `localhost:8000`:

```bash
PYTHONPATH="lib:." HOST=127.0.0.1 PORT=8000 CONFIG_DIR=/tmp/slopsmith-candidate-domains-pw-config DLC_DIR="$PWD/tests/fixtures" SLOPSMITH_DEMO_MODE=1 uv run python main.py
npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts
```

Stop the temporary server after the smoke run.

## Optional Backend Validation

Run backend validation only if backend plugin inventory, settings export/import endpoints, plugin manifest output, or diagnostics bundle backend behavior changes:

```bash
uv run pytest tests/test_plugins.py tests/test_settings_export.py tests/test_settings_api.py -q
```

## Implementation Validation Results

- Focused validation passed: `node --test tests/js/candidate_domains_*.test.js` (15 tests).
- Adjacent validation passed: `node --test tests/js/capabilities_*.test.js tests/js/audio_session_*.test.js tests/js/playback_*.test.js tests/js/note_detection_*.test.js tests/js/privileged_capabilities_*.test.js tests/js/ui_specialized_*.test.js tests/js/capability_inspector_render.test.js` (170 tests).
- Syntax checks passed for `static/capabilities/candidate-domains.js`, `static/capabilities.js`, `plugins/capability_inspector/screen.js`, and the touched bridge hook file `static/app.js`.
- Browser smoke: Docker was unavailable locally (`docker: command not found`), so the native fallback server was started with `PYTHONPATH="lib:." HOST=127.0.0.1 PORT=8000 CONFIG_DIR=/tmp/slopsmith-candidate-domains-pw-config DLC_DIR="$PWD/tests/fixtures" SLOPSMITH_DEMO_MODE=1 uv run python main.py`; then `npm test -- --project=chromium tests/browser/basic-load.spec.ts tests/browser/check-errors.spec.ts` passed (7 tests), including the candidate-domain smoke scenario and Capability Inspector panel check.
- Backend validation skipped: this slice did not change backend plugin inventory, settings export/import endpoints, plugin manifest output, or diagnostics bundle backend behavior.

## Manual Smoke Checklist

- Practice: start a user-approved practice session, attempt a concurrent start for the same playback session, verify compatible attach or deterministic conflict, pause/resume/end, and inspect safe progress summaries.
- Audio effects: register two providers for one live route, select a chain, toggle bypass/restore, simulate provider disappearance, verify fallback or conflict state.
- Recording: attempt a background fresh start and confirm `user-action-required`; start from visible user action; stop/save/discard; verify no media or saved-take reference appears in diagnostics.
- Collaboration: create or join a session from user action, inspect session-scoped permissions, forward a safe remote intent, leave the session, and verify permissions expire.
- Compatibility: exercise known legacy surfaces and confirm bridge records are diagnostics-only and native participants supersede equivalent compatibility records.
- Compatibility bridge IDs: cover `practice-session.legacy-playback-loop`, `practice-session.legacy-practice-ui`, `practice-session.legacy-note-detect-feedback`, `audio-effects.legacy-tone-controls`, `audio-effects.legacy-nam-routing`, `audio-effects.legacy-midi-amp`, `recording.legacy-diagnostics-capture`, `recording.legacy-note-detect-tuning`, `recording.legacy-practice-take`, `collaboration.legacy-multiplayer-room`, `collaboration.legacy-shared-setlist`, and `collaboration.legacy-remote-control` as the initial expected migration inventory.
- Diagnostics: export support state and confirm `slopsmith.candidate_domains.diagnostics.v1`, migration gates, bridge records, active failures/conflicts, redaction notes, and snapshot size under 100 KB.
- Edge cases: exercise plugin rehydration while active state exists, disabling an owner or observer, stale inspection-to-action state, and provider timeout or uncertain-stop outcomes across the promoted domains.

## Forbidden Diagnostics Data

Do not include raw audio, recordings, samples, waveforms, model files, impulse responses, device labels, stable hardware ids, personal identifiers, invite secrets, tokens, network addresses, message contents, local paths, filenames, private URLs, command payloads, callback details, live handles, media buffers, saved-take references, per-note private scoring details, raw song filenames, or plugin-private payloads.
