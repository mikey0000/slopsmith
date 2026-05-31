# Contract: Note Detection Manifest And Runtime Declarations

## Manifest Declaration

A provider should declare its capability intent using `capability-pipelines.v1`.

```json
{
  "id": "note_detect",
  "name": "Note Detect",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "note-detection": {
      "roles": ["provider", "observer"],
      "operations": ["detection.start", "detection.stop", "detection.status", "detection.get-calibration"],
      "events": ["active", "degraded", "judgment", "calibration-changed", "stopped", "failed"],
      "description": "Provides normalized live note judgments and calibration summaries.",
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "multi-provider",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

A consumer should declare requester/observer intent.

```json
{
  "capabilities": {
    "note-detection": {
      "roles": ["requester", "observer"],
      "requests": ["inspect", "start", "stop", "attach-consumer", "detach-consumer"],
      "observes": ["active", "degraded", "judgment", "calibration-changed", "stopped", "failed"],
      "mode": "active",
      "compatibility": "none",
      "ownership": "requester-only",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

## Runtime Namespace

The implementation should expose a small convenience namespace on `window.slopsmith.noteDetection` backed by capability dispatch.

Expected helpers:

- `registerProvider(provider)`
- `unregisterProvider(providerId)`
- `listProviders()`
- `selectProvider(providerId, options)`
- `inspect(options)`
- `start(options)`
- `stop(options)`
- `attachConsumer(options)`
- `detachConsumer(options)`
- `recordJudgment(sessionId, judgment)`
- `updateCalibration(sessionId, calibration)`
- `recordBridgeHit(hit)`

Helpers return the same normalized outcomes as `window.slopsmith.capabilities.dispatch`.

## Runtime Domain Metadata

Core should register review metadata for `note-detection` as an active sensitive provider-coordinator domain:

```js
{
  lifecycle: 'active',
  label: 'Active contract',
  tone: 'clean',
  summary: 'Sensitive provider-coordinator for live note judgments, calibration summaries, shared consumers, audio-input binding, bridges, and redaction-safe diagnostics.'
}
```

The reserved-domain entry should be removed only when the host workflow is implemented and tested.
