# Contract: Note Detection Control Plane

## Domain

`note-detection` is an active sensitive provider-coordinator capability domain. Core owns command normalization, provider registration, selected-provider preference, shared session lifecycle, consumer attachment, normalized live judgments, calibration summaries, compatibility bridge accounting, and diagnostics. Providers own detector algorithms, raw audio processing, model state, and provider-private scoring internals.

## Owner Registration

The core note-detection host registers an owner for `note-detection` with:

- `kind`: `provider-coordinator`
- `ownership`: `multi-provider`
- `safety`: `sensitive`
- `compatibility`: `shim-allowed`
- `commands`: `register-provider`, `unregister-provider`, `list-providers`, `select-provider`, `inspect`, `start`, `stop`, `attach-consumer`, `detach-consumer`, `record-judgment`, `update-calibration`, `record-bridge-hit`
- `events`: `provider-registered`, `provider-unregistered`, `provider-unavailable`, `provider-selection-required`, `starting`, `active`, `degraded`, `stopping`, `stopped`, `failed`, `denied`, `stale`, `consumer-attached`, `consumer-detached`, `judgment`, `calibration-changed`, `bridge-hit`

Canonical outcomes include `handled`, `denied`, `degraded`, `failed`, `stopped`, `unavailable`, `provider-selection-required`, `user-action-required`, `no-owner`, `no-handler`, `no-target`, `unsupported-command`, `unsupported-operation`, `incompatible`, `incompatible-version`, `validation-failed`, `stale`, and `timeout`.

## Provider Declaration

A provider participant describes safe metadata only:

```json
{
  "providerId": "note_detect.native",
  "pluginId": "note_detect",
  "label": "Note Detect",
  "supportedInstruments": ["guitar", "bass"],
  "supportedJudgmentTypes": ["hit", "active", "miss", "timing-error", "confidence", "sustain-active"],
  "inputRequirements": { "channelShape": "mono", "sourceKind": "instrument" },
  "calibrationSupport": { "timing": true, "confidence": true },
  "calibrationConfidenceThreshold": 0.7,
  "availability": "available",
  "sourceMode": "native"
}
```

Rules:

- `providerId` is stable and unique.
- Re-registering the same provider updates metadata.
- Provider metadata must be redaction-safe.
- Unsupported or incompatible providers remain visible in diagnostics but cannot start sessions.
- The confidence threshold defaults to `0.70` when absent.

## Commands

### `register-provider`

Registers or updates a detector provider.

Required args:

```json
{
  "provider": {
    "providerId": "string",
    "pluginId": "string",
    "label": "string",
    "supportedJudgmentTypes": ["hit", "miss"],
    "inputRequirements": { "channelShape": "mono" },
    "operationHandlers": {}
  }
}
```

Outcomes: `handled`, `validation-failed`, `incompatible-version`, `denied`.

### `unregister-provider`

Unregisters a provider and marks any active session for that provider unavailable or stopped.

Required args: `{ "providerId": "string" }`

Outcomes: `handled`, `no-target`, `stopped`, `failed`.

### `list-providers`

Returns prompt-free, redaction-safe provider summaries.

Outcomes: `handled`.

### `select-provider`

Stores the selected/default provider for compatible future starts.

Required args: `{ "providerId": "string", "requester": "string" }`

Rules:

- Selection is safe preference state only.
- Selection must not open input or start detection.
- Unavailable providers may be selected only if the UI wants a remembered preference; starts still return unavailable until provider availability changes.

Outcomes: `handled`, `no-target`, `unavailable`, `validation-failed`.

### `inspect`

Returns current provider, selected provider, session, consumers, calibration, aggregate judgment summary, recent outcomes, and bridge summaries. Prompt-free and side-effect-free.

Outcomes: `handled`.

### `start`

Starts or attaches to a live detection session.

Required args:

```json
{
  "requester": "practice_overlay",
  "consumerId": "practice_overlay.main",
  "authorization": "user-action",
  "providerId": "optional-provider",
  "arrangementRef": { "arrangementId": "lead", "instrument": "guitar" },
  "input": { "openSessionId": "optional-existing-audio-input-session", "requiredChannelShape": "mono" },
  "requestedJudgmentTypes": ["hit", "active", "miss", "confidence"]
}
```

Rules:

- If a compatible session is already active, the consumer attaches without starting duplicate provider work.
- Fresh live detection requires `authorization: "user-action"`.
- Any request to open instrument input through `audio-input` must occur inside the same authorized command.
- Without same-command authorization, the domain may attach only to an already-open compatible input session.
- If exactly one compatible provider exists, it may be selected automatically.
- If multiple compatible providers exist and no explicit/selected/default provider applies, return `provider-selection-required`.

Outcomes: `handled`, `degraded`, `denied`, `unavailable`, `provider-selection-required`, `user-action-required`, `no-owner`, `no-handler`, `unsupported-operation`, `incompatible`, `incompatible-version`, `validation-failed`, `failed`, `timeout`.

### `stop`

Stops detection for a requester or provider-owned session.

Required args: `{ "sessionId": "string", "requester": "string", "consumerId": "optional-consumer" }`

Rules:

- If other consumers remain attached, only the requester/consumer attachment is released.
- If no consumers remain, provider stop is called and the session reaches `stopped` unless already terminal.
- User/provider stop may stop the full session even with consumers attached; consumers receive the terminal event.

Outcomes: `handled`, `stopped`, `stale`, `unavailable`, `no-target`, `failed`.

### `attach-consumer`

Attaches a consumer to an existing compatible active/degraded session.

Required args: `{ "sessionId": "string", "consumer": { "consumerId": "string", "kind": "renderer" } }`

Outcomes: `handled`, `degraded`, `unavailable`, `no-target`, `stale`, `validation-failed`.

### `detach-consumer`

Detaches a consumer and automatically stops detection when it was the last consumer.

Required args: `{ "sessionId": "string", "consumerId": "string" }`

Outcomes: `handled`, `stopped`, `no-target`, `stale`, `failed`.

### `record-judgment`

Accepts a provider-owned live judgment update after session validation.

Required args:

```json
{
  "sessionId": "string",
  "providerId": "string",
  "judgment": {
    "noteRef": "chart-note-ref",
    "chartTime": 12.34,
    "state": "hit",
    "confidence": 0.92,
    "timingErrorMs": -8,
    "sustainActive": false
  }
}
```

Rules:

- This command is for provider/native bridge updates, not external consumers.
- Stale or invalid judgments are ignored or recorded as stale outcomes.
- Live consumers may receive normalized per-note state; exported diagnostics retain aggregates only.

Outcomes: `handled`, `stale`, `validation-failed`, `no-target`.

### `update-calibration`

Updates aggregate calibration values from provider-owned scoring results.

Required args: `{ "sessionId": "string", "providerId": "string", "calibration": { "sampleCount": 20, "confidenceMedian": 0.81, "timingErrorMedianMs": 24 } }`

Outcomes: `handled`, `degraded`, `stale`, `validation-failed`, `no-target`.

### `record-bridge-hit`

Records legacy note-detection surface usage for diagnostics.

Outcomes: `handled`, `validation-failed`.

## Provider Operations

Provider operation handlers are implementation-owned callbacks. Public commands call these operations only after validation, provider selection, authorization, input coordination, and compatibility checks.

Expected operations:

- `detection.start`
- `detection.stop`
- `detection.status`
- `detection.attach-consumer`
- `detection.detach-consumer`
- `detection.get-calibration`

Provider operation results must use normalized states/outcomes and safe reasons. They must not return raw audio, media handles, device ids, stable hardware ids, local paths, recordings, samples, waveforms, or provider-private payloads.

## Events

Events are emitted as `note-detection:<event>` through `window.slopsmith.emit` and mirrored into diagnostics.

Event payloads use redaction-safe ids and summaries only. They must not contain raw audio, recordings, device labels, stable hardware identifiers, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, or per-note diagnostic lists.

Required events:

- `note-detection:provider-registered`
- `note-detection:provider-unavailable`
- `note-detection:provider-selection-required`
- `note-detection:starting`
- `note-detection:active`
- `note-detection:degraded`
- `note-detection:stopping`
- `note-detection:stopped`
- `note-detection:failed`
- `note-detection:denied`
- `note-detection:stale`
- `note-detection:consumer-attached`
- `note-detection:consumer-detached`
- `note-detection:judgment`
- `note-detection:calibration-changed`
- `note-detection:bridge-hit`

## Highway Note-State Bridge

The native domain may install one active highway note-state provider adapter for the selected session. The adapter translates normalized live judgments into the existing highway contract:

```js
highway.setNoteStateProvider((note, chartTime) => {
  return { state: 'hit', alpha: 1, color: null };
});
```

Rules:

- The bridge clears the highway provider on session stop, stale, provider replacement, song change, or arrangement change.
- Legacy direct calls to `highway.setNoteStateProvider` remain supported and are recorded as bridge hits when observable.
- The bridge does not expose provider-private scoring state to renderers.
