# Contract: Note Detection And Audio Input Integration

## Boundary

`note-detection` consumes audio-input session summaries; it does not own raw device access. Live streams, nodes, buffers, samples, and device identifiers remain provider-owned or audio-input-owned.

## Prompt-Free Commands

The following note-detection commands must not open or enumerate input:

- `inspect`
- `list-providers`
- `select-provider`
- `attach-consumer` when no compatible active session exists
- diagnostics snapshot/export

## Fresh Live Start

A fresh live detection start may ask `audio-input` to open a source only when the same note-detection command includes explicit user-action authorization.

Required note-detection start payload fields:

```json
{
  "authorization": "user-action",
  "requester": "note_detect",
  "consumerId": "main-highway",
  "input": {
    "requiredChannelShape": "mono",
    "purpose": "note-detection"
  }
}
```

Expected audio-input request shape:

```json
{
  "requesterId": "note-detection:<session-or-consumer>",
  "purpose": "note-detection",
  "requiredChannelShape": "mono",
  "authorization": "user-action"
}
```

The returned note-detection session stores only safe fields from the audio-input result:

- source/open-session pseudonym or logical key.
- channel shape.
- permission state.
- availability/degradation status.
- safe reason.

## Background Attachment

Without same-command user-action authorization, note-detection may attach only to an already-open compatible input session.

Rules:

- Compatibility checks include provider, selected source, channel shape, and arrangement context.
- Background attachment must not call audio-input `source.open`.
- If no compatible session exists, return `user-action-required` or `unavailable` with a safe reason.

## Release

When detection stops after final consumer detach, note-detection releases its audio-input requester reference. The audio-input provider closes the underlying source only when no other requester remains.

## Failure Mapping

Audio-input outcomes map to note-detection failure categories:

| Audio/Input Condition | Note Detection Outcome | Failure Category |
|-----------------------|------------------------|------------------|
| Permission denied | `denied` | `permission-denied` |
| No compatible source | `unavailable` | `input-unavailable` |
| Channel mismatch | `degraded` or `unavailable` | `unsupported-provider` |
| Provider timeout | `timeout` | `timeout` |
| Provider failure | `failed` | `provider-failure` |
| Existing session stale | `stale` | `stale` |

All mapped reasons must be redaction-safe.
