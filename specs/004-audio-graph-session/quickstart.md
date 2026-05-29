# Quickstart: Audio Graph/Session Capability Slice

Use this guide to validate the planned implementation before moving to `/speckit-tasks` and again before PR review.

## 1. Read The Governing Artifacts

- [spec.md](spec.md)
- [plan.md](plan.md)
- [research.md](research.md)
- [data-model.md](data-model.md)
- [legacy-inventory.md](legacy-inventory.md)
- [checklists/domain-migration.md](checklists/domain-migration.md)
- [contracts/audio-domain-contract.md](contracts/audio-domain-contract.md)
- [contracts/migration-notes.md](contracts/migration-notes.md)
- [specs/003-migrate-capability-domains/spec.md](../003-migrate-capability-domains/spec.md)

## 2. Implementation Order

1. Add the core audio session host for each active player/song.
2. Register native runtime owners/coordinators for `audio-mix`, `audio-input`, and `audio-monitoring`; coordinate `stems` as an exclusive-owner domain.
3. Bridge the existing fader registry and song-volume behavior into `audio-mix` diagnostics.
4. Bridge current stem master/analyser behavior and automation requests into `stems` and `audio-mix` diagnostics.
5. Bridge monitoring/input handshakes with redacted source identity and per-bundle pseudonyms.
6. Update Capability Inspector and docs so active audio domains show owners, participants, bridge hits, and outcomes.
7. Add tests for native paths, compatibility paths, missing/disabled/incompatible participants, redaction, and no-net-legacy-growth evidence.

## 3. Representative Validation Scenarios

### Route And Mix Consistency

- Play a PSARC song and set the Song fader.
- Play a sloppak/stem-backed song and confirm the same visible fader intent applies.
- If optional desktop/JUCE audio is active, confirm fallback/degraded outcomes are diagnosable.

Expected result: PSARC and stem-backed paths respect the same visible choice or report a clear degraded route/fader outcome.

### Stem Automation And Manual Override

- Start a requester that asks to mute or duck a stem.
- Manually unmute or adjust the stem while automation is active.
- Release or restore the requester claim.

Expected result: manual user action wins, automation is marked `overridden`, and no requester reads or writes private stem state through the native path.

### Analyser Compatibility

- Enable a bundled analyser consumer such as 3D Highway audio reactivity.
- Switch between PSARC and sloppak/stem-backed songs.
- Inspect diagnostics after a route switch.

Expected result: analyser source is attributed as native or bridged, and singleton/Web Audio conflicts are reported as unavailable/conflict states or redaction-safe reasons.

### Input And Monitoring Privacy

- Attempt monitoring with an available source.
- Attempt monitoring with permission denied or source unavailable.
- Export diagnostics.

Expected result: permission-denied outcomes, unavailable source statuses, active monitoring, and failed monitoring are distinct; source/device identity is redacted or represented only by per-bundle pseudonyms.

### Compatibility Bridge Accounting

- Exercise legacy `registerFader`, Stems master volume, analyser access, and monitoring barrier behavior.
- Open Capability Inspector or inspect diagnostics.

Expected result: each legacy hit is attributed to a bridge and domain; bridge failures are distinguishable from native capability failures.

## 4. Suggested Automated Checks

From the repository root:

```bash
node --check static/capabilities.js
node --check static/capabilities/library.js
node --check static/capabilities/audio-session.js
node --check static/audio-mixer.js
node --check static/highway.js
node --check plugins/capability_inspector/screen.js
node --test tests/js/*.test.js
pytest tests/test_diagnostics_bundle.py tests/test_plugin_runtime_idempotence.py tests/test_plugins.py -q
```

If the implementation does not yet add `static/capabilities/audio-session.js`, omit that `node --check` line until the file exists.

## 5. Review Gates

Before `/speckit-tasks` output is considered implementation-ready, confirm:

- The per-domain migration checklist is still complete.
- The legacy inventory still shows no net increase in legacy-only integration points.
- Each compatibility bridge has diagnostics and a migration note.
- Sensitive audio-input and monitoring diagnostics use per-bundle pseudonyms only.
- Playback/transport and note-detection responsibilities remain out of this slice except as consumers of audio-session facts.
