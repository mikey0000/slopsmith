# Migration Notes: Note Detection Domain

## Goal

Move note detection from plugin-private globals and direct highway callbacks into a shared `note-detection` capability domain while preserving current player behavior during migration.

## Native Provider Adoption

A detector provider should declare capability intent in its manifest and register runtime metadata when its script loads.

```json
{
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "note-detection": {
      "roles": ["provider", "observer"],
      "operations": ["detection.start", "detection.stop", "detection.status", "detection.get-calibration"],
      "events": ["active", "degraded", "judgment", "calibration-changed", "stopped", "failed"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "multi-provider",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

Runtime registration supplies redaction-safe metadata and operation callbacks:

```js
window.slopsmith.noteDetection.registerProvider({
  providerId: 'note_detect.native',
  pluginId: 'note_detect',
  label: 'Note Detect',
  supportedJudgmentTypes: ['hit', 'active', 'miss', 'confidence', 'timing-error'],
  inputRequirements: { channelShape: 'mono', sourceKind: 'instrument' },
  calibrationSupport: { timing: true, confidence: true },
  calibrationConfidenceThreshold: 0.7,
  operations: {
    'detection.start': startProviderDetection,
    'detection.stop': stopProviderDetection,
    'detection.status': inspectProviderDetection,
    'detection.get-calibration': getCalibrationSummary,
  },
});
```

Provider callbacks keep raw streams, model state, detector frames, audio buffers, and private scoring structures inside the provider.

## Consumer Adoption

A renderer, overlay, practice tool, or scorer should attach as a consumer instead of starting its own detector.

```js
const api = window.slopsmith.capabilities;
const result = await api.dispatch({
  capability: 'note-detection',
  command: 'start',
  source: 'practice_overlay',
  payload: {
    requester: 'practice_overlay',
    consumerId: 'practice_overlay.main',
    authorization: 'user-action',
    requestedJudgmentTypes: ['hit', 'active', 'miss', 'confidence'],
  },
});
```

Background consumers may inspect or attach to an already-active compatible session, but they may not start fresh live input without a user-action authorization in the same command.

## Highway Bridge

The existing `highway.setNoteStateProvider(fn)` surface remains supported. During migration:

- Native sessions can install a bridge callback that maps normalized judgments to the highway note-state provider contract.
- Legacy direct registrations are recorded as `note-detection.legacy-note-state-provider` bridge hits when observable.
- The bridge is cleared on stop, stale, song change, arrangement change, provider replacement, or capability teardown.
- Native and compatibility-backed views of the same logical session must produce one user-visible active session.

## Audio Input Coupling

Providers/requesters should use `audio-input` for source selection and opening. The note-detection domain records only safe input binding summaries.

Rules:

- `inspect` and `list-providers` do not enumerate or open input.
- Fresh live start may request audio-input open only when the same command carries `authorization: "user-action"`.
- Without same-command authorization, a requester may attach only to an already-open compatible input session.
- Provider-owned streams and nodes are never exposed through note-detection diagnostics.

## Compatibility Bridges

Expected bridge ids for this slice:

- `note-detection.legacy-start`
- `note-detection.legacy-stop`
- `note-detection.legacy-status`
- `note-detection.legacy-calibration`
- `note-detection.legacy-note-state-provider`
- `note-detection.legacy-hit-miss-event`

Bridge records include legacy surface, operation, status, hit count, safe reason, and optional native session/provider that superseded the legacy path.

## Removal Gates

Legacy note-detection bridges can be considered removable only after:

1. Bundled and first-party note-detection providers register native providers.
2. Renderers and practice consumers use `note-detection` start/attach/inspect flows for normal workflows.
3. Normal playback and practice smoke runs show no unexpected legacy bridge hits.
4. Diagnostics distinguish unavailable, denied, unsupported, degraded, stale, failed, timeout, stopped, and handled outcomes.
5. Repeated plugin hydration does not duplicate providers, sessions, consumers, highway note-state callbacks, bridge records, or diagnostics contributors.
6. Exported support snapshots contain no raw audio buffers, recordings, device labels, stable hardware identifiers, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, or per-note judgment lists.

## Out Of Scope

This domain does not define detector algorithms, pitch detection, model training, recording workflows, backend route privilege, audio effects, practice session persistence, or UI overlay placement. Those remain provider-owned or belong to other planned capability domains.
