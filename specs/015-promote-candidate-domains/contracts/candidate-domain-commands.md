# Contract: Candidate Domain Commands

This contract describes the public runtime command shape for the promoted domains:

- `practice-session`
- `audio-effects`
- `recording`
- `collaboration`

The contract is expressed as browser capability commands on the existing Slopsmith capability runtime. It is not an HTTP API and does not expose provider-private callbacks, handles, media, or payloads.

## Shared Rules

- `list` and `inspect` are prompt-free and side-effect-free.
- Fresh user-affecting starts or audible/sensitive mutations require `authorization: "user-action"` unless the command attaches to an already-active compatible session.
- Provider work remains provider-owned. This host records safe delegated outcomes only.
- Native participants supersede equivalent compatibility participants by `logicalKey`.
- Bridge hits are diagnostics-only and never grant execution authority.
- All commands return safe outcome objects with redacted reasons.

## Shared Participant Commands

### register-participant

Registers or updates a participant for one domain.

**Request**:

```json
{
  "domain": "practice-session",
  "command": "register-participant",
  "source": "plugin_or_core_id",
  "args": {
    "participantId": "stable-id",
    "role": "provider",
    "logicalKey": "optional-shared-key",
    "sourceMode": "native",
    "label": "Safe Label",
    "priority": 0,
    "availability": "available",
    "capabilities": ["start", "inspect"],
    "dependencies": [{ "domain": "playback", "required": true }]
  }
}
```

**Response**:

```json
{
  "status": "handled",
  "participant": {
    "domain": "practice-session",
    "participantId": "stable-id",
    "role": "provider",
    "enabled": true,
    "availability": "available",
    "supersededBy": null
  }
}
```

**Outcomes**: `handled`, `validation-failed`, `unsupported`, `incompatible-version`, `disabled`, `superseded`

### unregister-participant

Removes a participant from visible ownership and future dispatch. Active sessions using that participant move to degraded, fallback, ended, or failed according to the domain policy.

**Request**:

```json
{
  "domain": "audio-effects",
  "command": "unregister-participant",
  "source": "plugin_or_core_id",
  "args": { "participantId": "stable-id" }
}
```

**Outcomes**: `handled`, `no-target`, `stale`

### set-participant-enabled

Enables or disables a participant without deleting diagnostics state.

**Request**:

```json
{
  "domain": "recording",
  "command": "set-participant-enabled",
  "source": "core.ui",
  "args": { "participantId": "recording-provider", "enabled": false }
}
```

**Outcomes**: `handled`, `no-target`, `denied`, `stale`

### list

Returns compact participant summaries for one domain.

**Request**:

```json
{
  "domain": "collaboration",
  "command": "list",
  "source": "capability_inspector",
  "args": { "role": "provider" }
}
```

**Response**:

```json
{
  "status": "handled",
  "participants": [
    {
      "participantId": "provider-id",
      "role": "provider",
      "label": "Safe Label",
      "enabled": true,
      "availability": "available",
      "sourceMode": "native"
    }
  ]
}
```

### inspect

Returns domain state, active sessions/chains, conflicts, bridge summaries, outcomes, and redaction notes.

**Request**:

```json
{
  "domain": "practice-session",
  "command": "inspect",
  "source": "capability_inspector",
  "args": { "includeRecentOutcomes": true }
}
```

**Outcomes**: `handled`

### record-bridge-hit

Records known compatibility behavior.

**Request**:

```json
{
  "domain": "practice-session",
  "command": "record-bridge-hit",
  "source": "core.compat",
  "args": {
    "bridgeId": "practice.legacy-player-hook",
    "ownerId": "practice",
    "logicalKey": "practice-main",
    "expected": true,
    "note": "legacy wrapper observed"
  }
}
```

**Outcomes**: `handled`, `validation-failed`

### Known compatibility bridge inventory

Initial native migration coverage uses these stable bridge IDs. They are diagnostics-only, never execution authority. A bridge marked expected may appear during migration smoke until native coverage supersedes it; an unexpected hit blocks that domain's removal gate. Unsupported or unattributable legacy behavior is recorded as `unsupported-behavior` with a safe reason rather than promoted to native ownership.

| Domain | Bridge ID | Legacy surface | Expected during migration | Logical key guidance |
|--------|-----------|----------------|---------------------------|----------------------|
| `practice-session` | `practice-session.legacy-playback-loop` | Legacy playback loop helpers, `window.playSong` wrappers, or player-state hooks used to drive practice loops | yes | Current playback session + practice target |
| `practice-session` | `practice-session.legacy-practice-ui` | Bundled or first-party practice/minigame/theory UI that keeps private practice state | yes | Practice provider or feature id |
| `practice-session` | `practice-session.legacy-note-detect-feedback` | Note-detection practice feedback consumed without native practice-session participation | yes | Note-detection provider + practice target |
| `audio-effects` | `audio-effects.legacy-tone-controls` | Tone or pedal controls that alter audible output outside the native audio-effects chain | yes | Live route + tone/effect slot |
| `audio-effects` | `audio-effects.legacy-nam-routing` | NAM tone or rig routing that owns amp/cab processing through private globals | yes | Live route + amp/cab chain |
| `audio-effects` | `audio-effects.legacy-midi-amp` | MIDI amp or external effect handoff that changes the selected route chain | yes | Live route + external effect role |
| `recording` | `recording.legacy-diagnostics-capture` | Diagnostics capture flows that start or manage recording outside the native recording domain | yes | Recording purpose `diagnostics` |
| `recording` | `recording.legacy-note-detect-tuning` | Note-detection tuning recordings or reference takes with provider-owned media | yes | Recording purpose `input-capture` |
| `recording` | `recording.legacy-practice-take` | Practice or studio take capture flows that keep media references provider-owned | yes | Recording purpose `practice-take` |
| `collaboration` | `collaboration.legacy-multiplayer-room` | Multiplayer room/session lifecycle managed outside the native collaboration domain | yes | Collaboration purpose `multiplayer` |
| `collaboration` | `collaboration.legacy-shared-setlist` | Shared setlist/session presence or invite state exposed through private plugin UI | yes | Collaboration purpose `setlist-share` |
| `collaboration` | `collaboration.legacy-remote-control` | Remote playback/practice/effects intents forwarded without native collaboration permission records | yes | Collaboration purpose `remote-control` |

### migration-gates

Returns readiness summaries for one or all promoted domains.

**Request**:

```json
{
  "domain": "recording",
  "command": "migration-gates",
  "source": "capability_inspector",
  "args": {}
}
```

**Response**:

```json
{
  "status": "handled",
  "gates": [
    {
      "domain": "recording",
      "status": "blocked",
      "nativeCoverage": "partial",
      "unexpectedBridgeHits": 1,
      "unresolvedBlockers": ["legacy recording start without native provider"]
    }
  ]
}
```

## Practice Session Commands

### start

Starts a practice session for the current playback session or attaches to an already-active compatible session.

**Request**:

```json
{
  "domain": "practice-session",
  "command": "start",
  "source": "practice.ui",
  "authorization": "user-action",
  "args": {
    "playbackSessionId": "playback-session-safe-id",
    "target": { "kind": "section", "label": "Verse" },
    "mode": "looped-practice",
    "goals": [{ "kind": "accuracy", "target": "safe-threshold" }],
    "requesterId": "practice-ui"
  }
}
```

**Outcomes**: `handled`, `attached`, `user-action-required`, `provider-selection-required`, `conflict`, `unavailable`, `denied`, `failed`, `timeout`

### update

Updates safe goals or progress summaries for the active session. It cannot mutate unrelated sessions.

**Outcomes**: `handled`, `no-target`, `stale`, `denied`, `validation-failed`

### pause / resume / end

Changes the active practice session lifecycle for the playback session.

**Outcomes**: `handled`, `no-target`, `stale`, `denied`, `failed`

## Audio Effects Commands

### select-chain

Selects the active effect chain for one live audio route.

**Request**:

```json
{
  "domain": "audio-effects",
  "command": "select-chain",
  "source": "effects.ui",
  "authorization": "user-action",
  "args": {
    "routeKey": "instrument-monitor",
    "providerId": "amp-provider",
    "effectCategories": ["amp", "cab"]
  }
}
```

**Outcomes**: `handled`, `user-action-required`, `provider-selection-required`, `conflict`, `unavailable`, `incompatible`, `failed`

### bypass / restore

Bypasses or restores the active chain for a live audio route.

**Outcomes**: `handled`, `no-target`, `user-action-required`, `unavailable`, `failed`

### inspect-route

Returns safe route association, selected provider, bypass state, conflicts, and fallback state. It must not include raw audio, model paths, impulse responses, command payloads, or handles.

## Recording Commands

### start

Starts a visible user-approved recording. Providers own all media and saved-take references.

**Request**:

```json
{
  "domain": "recording",
  "command": "start",
  "source": "recording.ui",
  "authorization": "user-action",
  "args": {
    "providerId": "recording-provider",
    "purpose": "practice-take",
    "targetSummary": { "kind": "current-practice-session" }
  }
}
```

**Outcomes**: `handled`, `user-action-required`, `provider-selection-required`, `denied`, `unavailable`, `failed`, `timeout`

### status

Returns current recording lifecycle, duration summary, consent state, and non-persistent storage summary.

### stop / save / discard / cancel

Completes or cancels the active recording workflow. Responses include terminal outcomes only, never media references.

**Outcomes**: `completed`, `cancelled`, `denied`, `no-target`, `stale`, `failed`, `timeout`

## Collaboration Commands

### create / join

Creates or joins a user-approved collaboration session with session-scoped permissions.

**Request**:

```json
{
  "domain": "collaboration",
  "command": "create",
  "source": "collaboration.ui",
  "authorization": "user-action",
  "args": {
    "providerId": "collaboration-provider",
    "purpose": "shared-practice",
    "permissionSummary": {
      "allowedActionClasses": ["observe", "suggest-practice-target"]
    }
  }
}
```

**Outcomes**: `handled`, `user-action-required`, `provider-selection-required`, `denied`, `unavailable`, `failed`, `timeout`

### forward-intent

Forwards a safe remote intent to the affected owning domain only when the active collaboration session grants the action class and the target domain's policy allows it.

**Request**:

```json
{
  "domain": "collaboration",
  "command": "forward-intent",
  "source": "collaboration-provider",
  "args": {
    "collaborationId": "session-id",
    "actionClass": "suggest-practice-target",
    "targetDomain": "practice-session",
    "summary": { "kind": "practice-target-suggestion" }
  }
}
```

**Outcomes**: `handled`, `denied`, `user-action-required`, `unsupported`, `stale`, `no-target`, `failed`

### leave

Leaves or ends the collaboration session and expires session-scoped permissions.

**Outcomes**: `handled`, `no-target`, `stale`, `failed`

## Diagnostics Contract

The host contributes one redaction-safe diagnostics payload:

```json
{
  "schema": "slopsmith.candidate_domains.diagnostics.v1",
  "domains": {
    "practice-session": { "participants": 2, "active": true, "conflicts": 0 },
    "audio-effects": { "participants": 1, "activeChains": 1, "conflicts": 0 },
    "recording": { "participants": 1, "active": false, "blockedStarts": 1 },
    "collaboration": { "participants": 1, "active": false, "sessionPermissions": "none" }
  },
  "migrationGates": [],
  "bridges": [],
  "recentOutcomes": [],
  "limits": { "maxBytes": 100000 },
  "redactionNotes": ["media omitted", "paths omitted", "private payloads omitted"]
}
```

The payload must stay under 100 KB and preserve active failures, active conflicts, active bridge hits, blocked gates, and at least five recent critical outcomes per promoted domain.

Reviewed forbidden diagnostics data: candidate-domain snapshots and command payloads must not include raw audio, recordings, samples, waveforms, model files, impulse responses, device labels, stable hardware identifiers, personal identifiers, invite secrets, tokens, network addresses, message contents, local paths, filenames, private URLs, command payloads, callback details, live handles, media buffers, saved-take references, per-note private scoring details, raw song filenames, or plugin-private payloads. The host may retain only redaction-safe summaries such as provider ids, route keys, bounded status strings, aggregate counts, permission action classes, dependency status, and bridge ids.
