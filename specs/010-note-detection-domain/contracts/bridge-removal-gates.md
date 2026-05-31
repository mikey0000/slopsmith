# Contract: Note Detection Bridge Removal Gates

This document defines the observable evidence required before legacy note-detection compatibility surfaces can be removed.

## Expected Bridges

| Bridge ID | Legacy Surface | Purpose |
|-----------|----------------|---------|
| `note-detection.legacy-start` | Plugin-private detection start controls | Attribute starts that bypass native dispatch during migration. |
| `note-detection.legacy-stop` | Plugin-private stop controls | Attribute stops that bypass native dispatch during migration. |
| `note-detection.legacy-status` | Plugin-private availability/session state | Attribute status reads while native inspect adoption lands. |
| `note-detection.legacy-calibration` | Plugin-private calibration summaries | Attribute calibration reads while native summaries land. |
| `note-detection.legacy-note-state-provider` | `highway.setNoteStateProvider` direct callback | Preserve renderer note lighting while native provider bridge lands. |
| `note-detection.legacy-hit-miss-event` | Plugin-private hit/miss event flows | Attribute event listeners during migration. |

## Removal Gate Checklist

A bridge may be removed only when all of the following are true for the bridge's normal workflow:

1. Native provider/requester declarations exist for the bundled or first-party workflow.
2. The normal user path uses `note-detection` dispatch or `window.slopsmith.noteDetection` helpers.
3. Capability Inspector shows the native provider/session/consumer state without relying on bridge-only data.
4. Diagnostics from normal playback/practice smoke show no unexpected bridge hits.
5. Repeated plugin hydration does not duplicate native participants or legacy bridge records.
6. User-visible behavior remains equivalent: renderers still light notes, practice tools receive state, calibration remains explainable, and final consumer detach stops live detection.
7. Redaction tests pass with zero forbidden data in exported diagnostics.

## Duplicate Suppression

When a native provider and a legacy bridge represent the same logical session:

- Native session owns visible state.
- Bridge hit remains diagnostics-only with `supersededBy` pointing to the native session/provider.
- Consumers see one active session.
- Diagnostics show one current session plus a bridge relationship, not two active providers.
