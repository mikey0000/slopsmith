# Implementation Plan: Note Detection Domain

**Branch**: `010-note-detection-domain` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/010-note-detection-domain/spec.md`

## Summary

Promote `note-detection` from a reserved future capability into an active sensitive provider-coordinator domain. The implementation approach is to add a vanilla JavaScript domain host that owns provider registration, provider selection, prompt-free inspection, user-action-gated live starts, shared consumer attachment, normalized live judgments, calibration summaries, compatibility bridge accounting, and redaction-safe diagnostics. Detector plugins keep algorithms, raw audio processing, recordings, and provider-private scoring state; the domain coordinates with `audio-input` for live input binding and preserves the existing highway note-state provider path during migration.

## Technical Context

**Language/Version**: Vanilla JavaScript in the source-served frontend; Python 3.12/FastAPI only if existing diagnostics bundle or plugin metadata export surfaces are touched  
**Primary Dependencies**: Existing `window.slopsmith` event bus, `static/capabilities.js` (`capability-pipelines.v1`), `static/capabilities/audio-session.js` for `audio-input` coordination, `static/highway.js` note-state provider contract, browser diagnostics contribution namespace, Capability Inspector, `localStorage` for safe provider selection when available  
**Storage**: In-memory provider registry, selected/default provider preference, active/recent session state, attached consumers, aggregate judgment counters, calibration summary, bounded recent outcomes, and bridge hits; browser persistence is limited to safe selected provider preference; no raw judgments in exported diagnostics and no new database schema  
**Testing**: `node --check`; focused Node JS tests under `tests/js/` for provider registration, selection, user-action gates, consumer lifecycle, judgment normalization, calibration thresholds, diagnostics redaction/limits, compatibility bridges, and inspector rendering; focused pytest diagnostics/plugin tests only if backend bundle/plugin metadata changes; focused Playwright/browser smoke for console errors after runtime wiring  
**Target Platform**: Self-hosted single-user Slopsmith browser app served by Docker or local dev server, with optional desktop/plugin providers reporting detection state through the same safe control plane  
**Project Type**: Vanilla web app with FastAPI backend and plugin runtime  
**Performance Goals**: User-approved detection start with one compatible provider reaches active/degraded state within 2 seconds in at least 95% of normal local sessions; 95% of normalized judgments reach attached consumers within one visual feedback frame or equivalent update interval; prompt-free inspect/list commands settle within the capability runtime's default handler timeout budget (250 ms in `static/capabilities.js`); diagnostics contribution remains under 100 KB uncompressed  
**Constraints**: No frontend framework/build step; no new auth, tenant model, mandatory env var, host path, backend service, or detector algorithm in core; fresh live input requires same-command user-action authorization; read-only inspection cannot start detection, open input, prompt, write files, or contact external services; diagnostics omit raw audio, recordings, device labels, stable hardware ids, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, and per-note judgment lists  
**Scale/Scope**: Single local user, multiple providers/plugins in one browser session, one active note-detection session per compatible provider/arrangement/input binding, multiple attached consumers sharing the session, at least five recent terminal outcomes retained, aggregate-only diagnostics, and compatibility bridges for legacy startup/status/calibration/note-state/hit-miss surfaces

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Result | Notes |
|-----------|--------|-------|
| I. Self-Hosted, Single-User, Docker-First | PASS | No auth, tenant model, mandatory env var, required host path, or deployment dependency is introduced. Detection coordinates local/plugin runtime state only. |
| II. Vanilla Frontend - No Frameworks | PASS | Plan uses source-served JavaScript modules, existing globals, direct DOM/diagnostics surfaces, and no build pipeline. |
| III. Plugins Are the Extension Point | PASS | Detector providers keep algorithms, models, recordings, audio processing, and private scoring state. Core coordinates provider/consumer lifecycle and diagnostics. |
| IV. Backwards-Compatible CDLC Library | PASS | The feature does not mutate DLC files, alter PSARC/sloppak formats, or break highway WebSocket payloads. Chart references are safe runtime identities. |
| V. Pure-Function Core Libraries, Tested | PASS | No new Python core library architecture is required. Any backend helper touched for diagnostics remains focused and covered by existing pytest patterns. |
| VI. Observability Over Chattiness | PASS | The slice improves observability with bounded provider/session/calibration/outcome/bridge diagnostics while excluding sensitive audio/device/per-note data. |
| VII. Versioned, Migration-Aware Settings | PASS | No settings import/export schema change is required. Optional selected-provider preference is safe client state and live sessions do not resume automatically. |

## Project Structure

### Documentation (this feature)

```text
specs/010-note-detection-domain/
|-- plan.md
|-- research.md
|-- data-model.md
|-- quickstart.md
|-- checklists/
|   `-- requirements.md
|-- contracts/
|   |-- audio-input-integration.md
|   |-- bridge-removal-gates.md
|   |-- diagnostics-schema.md
|   |-- inspector-contract.md
|   |-- manifest-runtime-contract.md
|   |-- migration-notes.md
|   |-- note-detection-control-plane.md
|   `-- testing-contract.md
`-- tasks.md              # Created later by /speckit-tasks
```

### Source Code (repository root)

```text
static/
|-- capabilities.js                       # Runtime metadata/outcomes; promote note-detection active review entry and reserved-domain status as needed
|-- capabilities/
|   |-- audio-session.js                   # Existing audio-input/session boundary consumed by detection starts
|   `-- note-detection.js                 # New provider-coordinator host, session lifecycle, diagnostics, bridge hits
|-- highway.js                            # Existing note-state provider bridge; minimal integration/cleanup if needed
`-- index.html                            # Load note-detection capability after capability runtime/audio-session

plugins/
`-- capability_inspector/screen.js        # Surface providers, selected provider, current session, consumers, calibration, outcomes, bridges

docs/
|-- capability-domains.md                 # Note-detection command/event/provider migration guidance
|-- capability-recipes.md                 # Provider/requester recipes
|-- capability-roadmap.md                 # 010 migration status and bridge removal gates
|-- capability-safety-matrix.md           # Note-detection active sensitive provider-coordinator row
`-- note-detect-tuning.md                 # Domain-level diagnostics/calibration guidance if user-facing tuning docs change

tests/
|-- js/
|   |-- note_detection_domain.test.js
|   |-- note_detection_calibration.test.js
|   |-- note_detection_diagnostics.test.js
|   |-- note_detection_compat.test.js
|   |-- note_detection_test_harness.js
|   `-- capability_inspector_render.test.js
|-- browser/
|   `-- check-errors.spec.ts              # Focused smoke if runtime/inspector wiring changes
`-- test_diagnostics_bundle.py            # Focused only if backend diagnostics export shape changes
```

**Structure Decision**: Add `static/capabilities/note-detection.js` as the domain owner/coordinator and keep detector algorithms/provider internals inside plugins. The host stores safe runtime state, enforces user-action and provider-selection rules, coordinates with `audio-input`, normalizes live judgments for consumers, emits lifecycle events, records bridges, contributes bounded diagnostics, and feeds the Capability Inspector. Backend route privilege, recording/training workflows, audio effects, practice-session persistence, and UI overlay placement remain out of scope except for safe summaries and bridge attribution.

## Complexity Tracking

No constitutional violations are introduced. No complexity exceptions are required.

## Phase 0: Research Summary

See [research.md](research.md). Key decisions:

- Implement `note-detection` as a sensitive provider-coordinator capability domain.
- Treat `audio-input` as the permission and live-source boundary.
- Keep read-only inspection prompt-free and side-effect-free.
- Normalize live note judgments separately from exported aggregate diagnostics.
- Use provider-declared calibration confidence thresholds with default `0.70`.
- Stop detection automatically when the last consumer detaches.
- Bridge existing highway note-state provider behavior during migration.
- Bound diagnostics under `slopsmith.note_detection.diagnostics.v1` to 100 KB uncompressed.

## Phase 1: Design Summary

Design artifacts created:

- [data-model.md](data-model.md) defines providers, consumers, sessions, input bindings, live judgments, calibration summaries, diagnostic entries, bridge hits, validation rules, and lifecycle transitions.
- [contracts/note-detection-control-plane.md](contracts/note-detection-control-plane.md) defines the domain owner metadata, public commands, provider operations, events, outcomes, and highway note-state bridge.
- [contracts/diagnostics-schema.md](contracts/diagnostics-schema.md) defines `slopsmith.note_detection.diagnostics.v1`, retention, redaction, aggregate judgment summaries, calibration summaries, outcomes, and bridge hits.
- [contracts/manifest-runtime-contract.md](contracts/manifest-runtime-contract.md) defines provider/consumer manifest declarations and the runtime convenience namespace.
- [contracts/audio-input-integration.md](contracts/audio-input-integration.md) defines the permission boundary, same-command authorization, background attachment, release behavior, and failure mapping.
- [contracts/migration-notes.md](contracts/migration-notes.md) defines native provider adoption, consumer adoption, highway bridge migration, expected bridge ids, removal gates, and out-of-scope areas.
- [contracts/bridge-removal-gates.md](contracts/bridge-removal-gates.md) defines observable evidence required before legacy note-detection bridges can be removed.
- [contracts/inspector-contract.md](contracts/inspector-contract.md) defines Capability Inspector summaries, expanded view requirements, empty states, and forbidden rendering.
- [contracts/testing-contract.md](contracts/testing-contract.md) defines validation scenarios for provider registration, selection, prompt-free inspection, user-action gates, consumer lifecycle, judgment normalization, calibration, diagnostics, bridges, and inspector rendering.
- [quickstart.md](quickstart.md) defines validation commands and manual smoke scenarios.

## Post-Design Constitution Check

| Principle | Result | Notes |
|-----------|--------|-------|
| I. Self-Hosted, Single-User, Docker-First | PASS | Design remains local/single-user and adds no deployment inputs. |
| II. Vanilla Frontend - No Frameworks | PASS | Runtime and inspector changes stay in source-served JS and existing DOM/CSS. |
| III. Plugins Are the Extension Point | PASS | Plugins/providers own detector algorithms and raw audio work; core owns coordination and diagnostics. |
| IV. Backwards-Compatible CDLC Library | PASS | Song formats, DLC files, highway WebSocket data, and existing renderer note-state behavior remain compatible through migration bridges. |
| V. Pure-Function Core Libraries, Tested | PASS | Planned coverage is focused on JS runtime and diagnostics; no Python core library architecture change is required. |
| VI. Observability Over Chattiness | PASS | Diagnostics distinguish provider, session, consumer, calibration, failure category, bridges, and outcomes without forbidden data. |
| VII. Versioned, Migration-Aware Settings | PASS | No settings schema change; selected-provider preference is safe client state and live sessions are not restored after reload. |
