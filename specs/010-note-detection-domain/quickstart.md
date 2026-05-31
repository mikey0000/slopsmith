# Quickstart: Note Detection Domain

This guide validates the planned `note-detection` capability domain after implementation. It avoids real hardware for most checks by using test providers and redaction-safe fake input bindings.

## Prerequisites

- Work from the Slopsmith repo root.
- Use a branch for `010-note-detection-domain`.
- Keep `note-detection` implementation in vanilla browser JavaScript; no frontend build step is expected.

## Static Checks

```bash
node --check static/capabilities.js
node --check static/capabilities/note-detection.js
node --check plugins/capability_inspector/screen.js
```

If implementation touches docs or backend diagnostics only, run the relevant focused checks instead of broad unrelated suites.

## Focused JS Tests

```bash
node --test tests/js/note_detection_*.test.js
node --test tests/js/capabilities_*.test.js
```

Expected coverage:

- Provider registration validates safe metadata and rejects unsafe fields.
- Read-only `inspect` and `list-providers` do not start detection, open input, prompt, write files, or call provider start callbacks.
- A fresh `start` without user-action authorization returns `user-action-required` unless it attaches to an already-open compatible input session.
- Multiple compatible providers with no selection return `provider-selection-required`.
- Consumers attach to one shared session and the final detach stops detection automatically.
- Normalized judgments are delivered to attached consumers and stale judgments are ignored after stop, song change, arrangement change, or provider replacement.
- Calibration is stable only with at least 20 matched samples and confidence meeting the provider threshold or default `0.70`.
- Diagnostics stay under 100 KB uncompressed and contain aggregate judgment summaries only.
- Legacy bridge hits do not create duplicate user-visible sessions.

## Diagnostics Validation

Create a fake provider that emits sensitive-looking values in metadata, failure reasons, and provider-private payloads. Export or snapshot diagnostics and confirm the `note-detection` contribution contains:

- `schema: "slopsmith.note_detection.diagnostics.v1"`
- Provider summaries and selected provider.
- Current session and consumers.
- Safe input binding summary.
- Aggregate judgment summaries.
- Calibration summary.
- Recent outcomes and bridge hits.
- `limits.maxBytes: 102400` or equivalent.

Confirm it does not contain:

- Raw audio buffers, samples, waveforms, or recordings.
- Raw device labels, stable hardware ids, browser/native device ids, local paths, raw song filenames, command lines, secrets, URLs with tokens, provider-private payloads, live handles, or per-note judgment lists.

## Manual Browser Smoke

Start the local server if a browser smoke is needed:

```bash
PYTHONPATH=lib:. uv run uvicorn server:app --host 127.0.0.1 --port 8000
```

Then open `http://127.0.0.1:8000` and verify:

1. The app loads without console errors.
2. Capability Inspector shows `note-detection` as an active sensitive provider-coordinator domain after the module loads.
3. A fake/native provider appears with safe provider metadata.
4. Starting detection from an explicit user action reaches `active` or `degraded` within the planned 2 second goal.
5. A background requester can inspect state but cannot silently start fresh live input.
6. The final consumer detach moves the session to `stopped` and records one stopped terminal outcome.
7. Export diagnostics includes the note-detection snapshot and no forbidden data.

## Legacy Bridge Smoke

With a compatibility fixture or legacy plugin path:

1. Register a legacy `highway.setNoteStateProvider` callback.
2. Confirm renderers still receive note state through `highway.getNoteState` / `bundle.getNoteState`.
3. Confirm `note-detection.legacy-note-state-provider` or equivalent bridge hit appears in diagnostics.
4. If a native provider represents the same logical session, confirm the native session owns visible state and the legacy bridge is diagnostics-only.

## Implementation Verification Notes

Verified on 2026-05-31 during implementation:

- Static checks passed for `static/capabilities.js`, `static/capabilities/note-detection.js`, and `plugins/capability_inspector/screen.js`.
- Focused JS checks passed for `tests/js/note_detection_*.test.js` and `tests/js/capability_inspector_render.test.js`.
- Broader capability regression checks passed for capability runtime, audio-session, playback, and jobs JS tests.
- Focused pytest checks passed through `uv run pytest` because `pytest` was not installed directly on PATH.
- Browser smoke passed with `PYTHONPATH=lib:. uv run uvicorn server:app --host 127.0.0.1 --port 8000` and `npx playwright test tests/browser/check-errors.spec.ts`.
- Environment deviation: the Playwright config's default Docker web server could not start because Docker was not available, so the app server was started directly with uvicorn for the same browser smoke scenario.

## Expected Follow-Up Command

After this plan, generate implementation tasks with:

```text
/speckit.tasks
```
