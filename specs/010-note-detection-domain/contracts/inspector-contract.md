# Contract: Capability Inspector Note Detection View

## Domain Summary

The Capability Inspector should group `note-detection` with player/audio runtime domains and render it as an active sensitive provider-coordinator once implemented.

The collapsed summary should expose compact, redaction-safe facts:

- Provider count.
- Selected provider status.
- Current session state.
- Attached consumer count.
- Calibration status.
- Bridge hit count.
- Recent failure/outcome count.

## Expanded View

The expanded domain view should show:

- Owner card for the core note-detection host.
- Provider participants with safe provider labels, availability, supported judgment types, calibration support, and input requirement summary.
- Consumer/requester participants with kind and requested detail level.
- Current session summary with state, provider, consumer count, input binding status, and safe reason.
- Calibration summary with sample count, confidence threshold, status, and recommendation only when stable.
- Bridge hit table with bridge id, legacy surface, status, hit count, and superseded native provider/session when applicable.
- Recent outcomes with operation, outcome, category, and safe reason.

## Forbidden Rendering

The inspector must not render:

- Raw audio data, recordings, samples, waveforms, FFT arrays.
- Raw device labels, stable hardware ids, browser/native device ids.
- Raw song filenames, local paths, command lines, secrets, URLs with tokens.
- Provider-private payloads, live handles, functions, DOM nodes, media objects.
- Live per-note judgment lists.

## Empty States

- No providers: show unavailable with a safe reason.
- Multiple providers with no selection: show provider-selection-required guidance.
- Disabled/incompatible provider: show it as non-startable, not hidden.
- Compatibility-only session: show bridge-backed diagnostics while avoiding duplicate active native/session rows.
