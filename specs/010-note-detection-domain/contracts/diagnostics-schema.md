# Contract: Note Detection Diagnostics Schema

## Schema

Note-detection diagnostics use:

```json
{
  "schema": "slopsmith.note_detection.diagnostics.v1",
  "generatedAt": "2026-05-31T00:00:00.000Z",
  "limits": {
    "maxBytes": 102400,
    "maxRecentOutcomes": 20,
    "minTerminalOutcomes": 5,
    "maxBridgeHits": 20
  },
  "providers": [],
  "selectedProvider": null,
  "currentSession": null,
  "consumers": [],
  "aggregateJudgments": null,
  "calibration": null,
  "recentOutcomes": [],
  "bridges": [],
  "notes": []
}
```

The contribution must stay under 100 KB uncompressed.

## Provider Summary

```json
{
  "providerId": "note_detect.native",
  "pluginId": "note_detect",
  "label": "Note Detect",
  "availability": "available",
  "supportedJudgmentTypes": ["hit", "active", "miss", "confidence"],
  "inputRequirements": { "channelShape": "mono", "sourceKind": "instrument" },
  "calibrationSupport": { "timing": true, "confidence": true },
  "calibrationConfidenceThreshold": 0.7,
  "sourceMode": "native",
  "safeReason": null
}
```

## Current Session

```json
{
  "sessionId": "detection-session-01",
  "providerId": "note_detect.native",
  "state": "active",
  "arrangementRef": { "arrangementId": "lead", "instrument": "guitar" },
  "inputBinding": {
    "bindingId": "input-binding-01",
    "sourceRef": "source-01",
    "channelShape": "mono",
    "permissionState": "granted",
    "availability": "available"
  },
  "consumerIds": ["main-highway", "practice-overlay"],
  "startedAt": "2026-05-31T00:00:00.000Z",
  "updatedAt": "2026-05-31T00:00:02.000Z",
  "safeReason": null
}
```

## Consumer Summary

```json
{
  "consumerId": "main-highway",
  "pluginId": "core",
  "kind": "renderer",
  "detailLevel": "state-only",
  "sessionId": "detection-session-01",
  "attachedAt": "2026-05-31T00:00:01.000Z",
  "safeReason": null
}
```

## Aggregate Judgment Summary

```json
{
  "sessionId": "detection-session-01",
  "totals": {
    "hit": 42,
    "active": 11,
    "miss": 5,
    "stale": 2
  },
  "confidence": {
    "count": 58,
    "median": 0.82,
    "lowCount": 6
  },
  "timingErrorMs": {
    "count": 42,
    "median": -12,
    "spread": 28
  },
  "freshness": {
    "ignoredStale": 2,
    "ignoredOutOfWindow": 1
  }
}
```

Rules:

- Exported diagnostics retain only aggregate judgment summaries.
- Live per-note judgment lists, chart-note sequences, raw event logs, and performance traces are forbidden in exported diagnostics.

## Calibration Summary

```json
{
  "sessionId": "detection-session-01",
  "sampleCount": 24,
  "confidenceMedian": 0.78,
  "confidenceThreshold": 0.7,
  "timingErrorMedianMs": 32,
  "timingErrorSpreadMs": 18,
  "status": "stable",
  "stable": true,
  "recommendedAdjustment": {
    "direction": "later",
    "magnitudeRangeMs": [20, 40]
  },
  "updatedAt": "2026-05-31T00:00:03.000Z"
}
```

Rules:

- `stable` is true only when sample count is at least 20 and confidence meets the provider threshold or default `0.70`.
- `recommendedAdjustment` is omitted when status is inconclusive, low-confidence, insufficient-samples, or unavailable.

## Recent Outcome

```json
{
  "operation": "start",
  "outcome": "user-action-required",
  "providerId": "note_detect.native",
  "sessionId": null,
  "consumerId": "practice-overlay",
  "category": "permission-denied",
  "safeReason": "Fresh detection start requires user action",
  "timestamp": "2026-05-31T00:00:00.000Z"
}
```

Failure categories include `input-unavailable`, `permission-denied`, `unsupported-arrangement`, `unsupported-provider`, `low-confidence`, `calibration-insufficient`, `provider-unavailable`, `provider-failure`, `timeout`, `stale`, and `unknown`.

## Bridge Hit

```json
{
  "bridgeId": "note-detection.legacy-note-state-provider",
  "legacySurface": "highway.setNoteStateProvider",
  "operation": "register",
  "providerId": "note_detect.compat",
  "sessionId": "detection-session-01",
  "status": "observed",
  "hitCount": 1,
  "supersededBy": "note_detect.native",
  "lastHitAt": "2026-05-31T00:00:00.000Z",
  "safeReason": "Legacy note-state provider was observed during migration"
}
```

Bridge hits are diagnostics-only. They do not authorize input access and do not start detection.

## Forbidden Data

Diagnostics must not contain:

- Raw audio buffers, samples, waveforms, FFT arrays, recordings, or reference takes.
- Browser/native device labels, stable hardware identifiers, raw device ids, or live audio handles.
- Local paths, raw song filenames, DLC filenames, command lines, environment values, URLs containing secrets, tokens, passwords, API keys, or provider-private payloads.
- `MediaStream`, `AudioNode`, native handles, subprocess handles, DOM nodes, callback functions, or other live objects.
- Live per-note judgment lists or raw event logs.

## Retention And Trimming

The domain trims diagnostics in this order until under 100 KB:

1. Older non-terminal outcomes.
2. Older bridge hits beyond the configured bridge cap.
3. Optional notes and warnings.
4. Aggregate histogram detail, while preserving totals and stable/inconclusive calibration status.

The current session, active consumers, selected provider, current calibration summary, aggregate judgment totals, limits, and at least five recent terminal outcomes must be preserved whenever present.
