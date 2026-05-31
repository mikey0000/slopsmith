# Capability Roadmap

This roadmap keeps the first capability PR reviewable while making the future domain plan explicit. PR1 ships the substrate and only the domains whose current behavior is implemented, diagnosed, and tested. Future domains stay planned or reserved until the PR that implements their host workflow also adds runtime registration, compatibility shims when needed, diagnostics, and tests.

[plugin-capability-inventory.md](plugin-capability-inventory.md) is the current plugin evidence pass for this roadmap. It inventories 41 included plugins, confirms that no included manifest currently declares `capabilities`, and maps legacy behavior to recommended future domains. Roadmap entries below should be read together with that inventory: domains listed here are planned names and migration targets, while the inventory explains which real plugins are likely to use or declare them.

## PR1 Domain Set

PR1 should include these delivered domains:

| Domain | Scope | Owner Kind | Safety | Why It Is In PR1 |
|--------|-------|------------|--------|------------------|
| `pipeline` | Core diagnostic surface | diagnostic | diagnostic-only | Exposes capability graph inspection, validation, and participant enablement diagnostics. |
| `diagnostics` | Core diagnostic surface | diagnostic | diagnostic-only | Lets support bundles explain capability state safely. |
| `library` | Core app workflow | provider-coordinator | safe | Models current local and plugin-provided library sources, source selection, and song sync. |

The core/runtime domains in PR1 are intentionally small: diagnostics snapshots, pipeline graph operations, and one concrete app workflow (`library`). Runtime claim and override mechanics are covered by focused behavior tests, but no plugin-owned proving domain is promoted into the runtime graph in PR1.

`diagnostics` and `pipeline` are support domains, not feature workflow domains. `diagnostics` is the read-only snapshot/export facade consumed by support bundles and the Capability Inspector. `pipeline` is the graph operations facade: resolve, inspect, validate, and enable or disable participants.

## PR1 Compatibility Shims

PR1 does not expose expected compatibility shims for `library`. Library is implemented as a native provider-coordinator domain; provider attribution comes from backend `owner_plugin_id` metadata and browser runtime provider participants.

Future domains should not add expected shim entries until their own implementation PR. A domain PR owns its compatibility story.

## Audio Graph/Session Slice

The audio graph/session slice promotes these domains after PR1:

| Domain | Scope | Owner Kind | Safety | Compatibility Bridges |
|--------|-------|------------|--------|-----------------------|
| `audio-mix` | Song volume, fader participants, route summary, analyser bridge accounting | provider-coordinator | safe | `audio-mix.fader-registry`, `audio-mix.song-volume`, `audio-mix.analyser` |
| `audio-input` | Redaction-safe input source registration, selection, open-session lifecycle, channel compatibility, and provider migration diagnostics | provider-coordinator | sensitive | `audio-input.legacy-source` |
| `audio-monitoring` | Monitoring provider selection, explicit user-action start/stop, direct-monitor policy, requester sharing, and audio startup barrier readiness | provider-coordinator | sensitive | `audio-monitoring.audio-barrier`, `audio-monitoring.legacy-start`, `audio-monitoring.legacy-stop`, `audio-monitoring.legacy-direct-monitor` |
| `stems` | Stem automation claims and active provider status | coordinator plus plugin provider | safe | `stems.master-volume`, `stems.private-state` |

`core.audio.session` is the runtime coordinator for all four domains. It owns `audio-mix`, `audio-input`, and `audio-monitoring`; for `stems`, it coordinates the active Stems provider without replacing the Stems plugin as the owner of actual stem playback/state.

The focused audio-mix control-plane slice promotes fader discovery, read/write operations, committed-value events, native-over-legacy duplicate handling, route/analyser inspection, and compatibility removal gates into `audio-mix`. During migration, `window.slopsmith.audio.registerFader(...)` remains available as a compatibility adapter, but the player mixer consumes the audio-mix control plane as its source of truth.

The focused audio-input control-plane slice promotes source listing, prompt-free selection/inspection, explicit provider enumeration, open/close dispatch, channel-shape compatibility, selected-source persistence, shared requester sessions, and redaction-safe failure diagnostics into `audio-input`. During migration, legacy browser, desktop, or plugin-specific input handoffs should be recorded as `audio-input.legacy-source` bridge hits. Native providers own the visible source when they share a logical source key with a compatibility-backed source; the compatibility source remains diagnostics-only until normal playback shows no unexpected legacy hits.

The focused audio-monitoring control-plane slice promotes monitoring provider registration, selected-provider persistence, explicit user-action live monitoring start, shared requester attachment, final-requester stop, provider disappearance/orphan diagnostics, direct-monitor preference/control summaries, prompt-free status inspection, and redaction-safe failure outcomes into `audio-monitoring`. Fresh monitoring starts from plugins/background code return `user-action-required`; background requesters may attach only to an already-active compatible monitoring session. Native providers own a logical monitoring path when they share it with compatibility-backed startup barrier or legacy monitoring surfaces, and the legacy path remains diagnostics-only until normal playback shows no unexpected bridge hits.

## Playback Control Plane Slice

The playback slice promotes `playback` from a deferred domain to an active exclusive-owner core domain. It owns transport commands (`start`, `pause`, `resume`, `stop`, `seek`, `set-loop`, `clear-loop`, `inspect`), lifecycle events (`playback:requested`, `playback:loading`, `playback:ready`, `playback:started`, `playback:paused`, `playback:resumed`, `playback:seeking`, `playback:seeked`, `playback:ended`, `playback:stopped`, route events, bridge hits, and loop events), and redaction-safe diagnostics for session, target, timing, route, loop, requester, observer, bridge, and recent outcome state.

The implementation deliberately keeps raw transport handles in `static/app.js`: the domain host registers a private adapter and receives sanitized snapshots instead of exposing the `<audio>` element, JUCE player, decoded audio buffers, waveform data, or native route handles. Compatibility bridges currently account for `window.playSong`, `window.slopsmith` transport helpers, legacy song events, loop helpers, media snapshots, route switching, and native-route handoff. Fresh audible starts require `authorization: "user-action"`; background requesters can inspect or control only an existing compatible session according to the command conflict policy.

Playback bridge removal gates are: bundled and first-party plugins use native playback dispatch for normal requester/observer workflows; normal play/pause/seek/loop/route smoke runs show no unexpected bridge hits beyond compatibility-only listeners; playback diagnostics distinguish denied, no-target, stale, cancelled, degraded, unavailable, failed, and stopped outcomes; repeated plugin hydration does not duplicate requesters, observers, wrappers, or bridge entries; and exported support snapshots contain no raw song filenames, paths, URLs, media handles, buffers, waveforms, samples, or recordings.

## Jobs Control Plane Slice

The jobs slice promotes `jobs` from a deferred domain to an active privileged provider-coordinator. It owns provider registration, selected-provider persistence, capacity-aware scheduling, explicit user-approved enqueue/retry gates, prompt-free list/inspect, cancellation/pause/resume/retry coordination, reload recovery for provider-declared recoverable references, compatibility bridge hit accounting, and redaction-safe diagnostics under `slopsmith.jobs.diagnostics.v1`.

Providers keep actual privileged work private. Core stores only safe job summaries, provider metadata, selected/default provider choices, bounded lifecycle history, terminal outcomes, and recovery references. It does not persist raw payloads, active non-recoverable work, DB schemas, paths, filenames, URLs, tokens, command lines, media/artifacts, recordings, live handles, or provider-private values.

Jobs bridge removal gates are: bundled and first-party long-running workflows use native `jobs` provider registration/dispatch; normal conversion/import/update/cache smoke runs show no unexpected legacy bridge hits; diagnostics distinguish queued, denied, user-action-required, provider-selection-required, stale, cancelled, completed, failed, timeout, retry-started, orphaned, and provider-unavailable cases; repeated plugin hydration does not duplicate providers or jobs; and reload recovery restores only provider-declared safe references.

## Note Detection Control Plane Slice

The note-detection slice promotes `note-detection` from a deferred domain to an active sensitive provider-coordinator. It owns safe provider registration, selected-provider persistence, prompt-free `inspect`/`list-providers`, explicit user-action live `start`, shared consumer attach/detach, normalized live note judgments, aggregate calibration summaries, highway note-state adapter integration, compatibility bridge hit accounting, and `slopsmith.note_detection.diagnostics.v1` snapshots.

Detector providers keep pitch detection, model state, raw audio, recordings, per-frame buffers, and provider-private scoring internals private. Fresh live starts may ask `audio-input` to open an instrument source only when the same `note-detection.start` command carries `authorization: "user-action"`; background requesters may inspect or attach only to already-active compatible sessions. Diagnostics retain aggregate judgment totals, confidence/timing summaries, calibration state, recent outcomes, and bridge hits while excluding raw audio, device labels, stable hardware ids, local paths, raw song filenames, command lines, secrets, live handles, provider-private payloads, and per-note judgment lists.

Note-detection bridge removal gates are: bundled and first-party detector providers register native providers; renderers and practice tools use `note-detection` start/attach/inspect for normal workflows; normal playback/practice smoke shows no unexpected legacy bridge hits; diagnostics distinguish unavailable, denied, unsupported, degraded, stale, failed, timeout, stopped, and handled outcomes; repeated plugin hydration does not duplicate providers, sessions, consumers, highway callbacks, bridge records, or diagnostics contributors; and support snapshots stay under 100 KB without forbidden data.

## Privileged Capability Cleanup Slice

The privileged cleanup slice promotes `privileged-capabilities` from roadmap item to active core policy host. It covers backend routes, plugin lifecycle, media import/export, recording, external-service, and subprocess-backed workflows with explicit confirmation, provider selection, compatibility bridge accounting, migration gates, and `slopsmith.privileged_capabilities.diagnostics.v1` redaction-safe diagnostics.

The host is deliberately policy-focused. Long-running execution remains in `jobs`, and privileged operations link to jobs with safe references after authorization. Removal gates require native participant coverage for each privileged surface, no unexpected bridge hits in normal migration smoke, no unsupported background/unconfirmed legacy behavior, no duplicate native/legacy ownership risk, and diagnostics that stay under 100 KB without raw paths, filenames, URLs with secrets, command lines, environment values, recordings, media, subprocess args/output, handles, or provider-private payloads.

## UI Navigation And Plugin Screens Slice

The UI navigation/screens slice promotes `ui.navigation` and `ui.plugin-screens` from deferred UI domains to active core-owned hosts. It layers on top of `ui.contributions`: placement records still live in the shared contribution substrate, while the specialized host owns current-screen state, target validation, navigation transitions, restore fallback, screen lifecycle policy, compatibility bridge hits, migration gates, and `slopsmith.ui_navigation.diagnostics.v1` snapshots.

Legacy plugin manifest `nav` and `screen` fields remain reachable through compatibility-backed records during migration. Native runtime registrations supersede equivalent legacy records by logical key. Removal gates require native coverage for normal plugin navigation/screen smoke, no unexpected bridge hits, no duplicate ownership risk, no unsupported unknown targets, and diagnostics that stay under 64 KB without raw selectors, callback details, live handles, user-entered values, local paths, URLs, or plugin-private payloads.

## Specialized UI/UX Host Slice

The specialized UI/UX slice promotes `settings`, `ui.player-controls`, `ui.player-panels`, `ui.player-overlays`, `ui.keyboard-shortcuts`, `ui.commands`, `visualization`, `ui.tours`, and `ui.library-actions` to active runtime domains through [static/capabilities/ui-specialized-hosts.js](../static/capabilities/ui-specialized-hosts.js). It layers on top of `ui.contributions` for placement and uses `ui.navigation`/app context snapshots for screen visibility.

The host owns surface-specific metadata, deterministic conflict state, native-over-compatibility supersession, enable/disable persistence, accessibility summaries, user-action boundaries for tours/commands/library actions, delegated `jobs`/`privileged-capabilities` outcome summaries, compatibility bridge accounting, migration gates, and `slopsmith.specialized_ui_hosts.diagnostics.v1` diagnostics capped at 100 KB.

Bridge removal gates are: native records cover normal settings, player, shortcut, command, visualization, tour, and library-action smoke; normal app usage shows no unexpected bridge hits; conflicts and accessibility violations are visible in diagnostics; delegated work uses `jobs` or `privileged-capabilities`; repeated hydration does not duplicate records; and support snapshots contain no settings values, user text, raw selectors, URLs, local paths, callbacks, handles, media, recordings, song filenames, or plugin-private payloads.

## Promoted Candidate Domain Slice

The candidate-domain slice promotes `practice-session`, `audio-effects`, `recording`, and `collaboration` to active runtime domains through [static/capabilities/candidate-domains.js](../static/capabilities/candidate-domains.js). These domains proved distinct during specialized UI work because they coordinate runtime state rather than UI placement: practice sessions, live effects routes, recording workflows, and collaboration permissions.

The host owns shared participant registration, enablement persistence, native-over-compatibility supersession, prompt-free list/inspect, known bridge inventory, migration gates, diagnostics contribution, and `slopsmith.candidate_domains.diagnostics.v1` snapshots capped at 100 KB. Bridge ids are stable and diagnostics-only: practice loop/UI/note-feedback bridges, tone/NAM/MIDI amp bridges, diagnostics/tuning/practice-take recording bridges, and multiplayer/setlist/remote-control collaboration bridges.

Removal gates are: native coverage exists for each domain, normal smoke runs show no unexpected or unsupported bridge hits, duplicate provider ownership is visible and resolved, unavailable dependencies are distinguishable, user-action boundaries block background starts, repeated plugin hydration does not create duplicate participants or bridge records, and support snapshots contain no raw audio, recordings, device labels, identities, network addresses, tokens, local paths, filenames, private URLs, command payloads, callbacks, handles, media buffers, messages, saved-take refs, per-note private scoring data, raw song filenames, or plugin-private payloads.

## UI/UX Migration Path

This is the recommended order for UI/UX capability work only. It excludes audio semantics, backend route execution, media jobs, and plugin install/update behavior except where those systems need a visible contribution point.

| Order | Slice | Domains | Legacy Surfaces To Bridge | Migration Target | Removal Gate |
|-------|-------|---------|---------------------------|------------------|--------------|
| 1 | UI contribution substrate | `ui.contributions` | Manifest `nav`, `screen`, `settings`, direct DOM insertion, screen-specific globals | Shared contribution registry with regions, ordering, mount/unmount, visibility, focus, teardown, diagnostics, and compatibility shim accounting | Every legacy UI field is represented as a contribution in diagnostics, with no duplicate mounts after script rehydration. |
| 2 | App navigation and plugin screens | `ui.navigation`, `ui.plugin-screens` | `window.showScreen` wrappers, plugin nav entries, ad hoc screen initialization | Active screen host that owns navigation events, plugin screen lifecycle, current-screen state, and back/restore behavior | Native screen registrations supersede legacy records; unsupported targets are blocked and diagnostics stay redaction-safe. |
| 3 | Specialized UI/UX hosts | `settings`, `ui.player-controls`, `ui.player-panels`, `ui.player-overlays`, `ui.keyboard-shortcuts`, `ui.commands`, `visualization`, `ui.tours`, `ui.library-actions` | Manifest `settings.html`, player controls, overlays, panels, `window.registerShortcut`, command buttons, visualization picker entries, `window.slopsmithTour`, library-card injections | Shared specialized host with surface metadata, lifecycle/context summaries, accessibility validation, conflicts, native-over-legacy supersession, delegated outcomes, and diagnostics | Native records cover normal UI/UX smoke, delegated work uses active control planes, conflicts and bridge hits are diagnosable, and snapshots stay redaction-safe. |
| 10 | Theme and polish surfaces | `settings` or candidate `ui.theme` | Global theme settings, direct stylesheet/class mutation | Theme contribution metadata for tokens, selected theme, preview/apply/restore lifecycle, and diagnostics without user secrets | Themes are reversible and attributable, and visual changes do not depend on hidden global state. |

The UI contribution substrate is now active as `ui.contributions`. It provides contribution identity, stable regions, deterministic ordering, mount/unmount, visibility, focus, teardown, diagnostics, and compatibility bridge hit accounting for later specialized UI domains. Specialized UI domains should stay small and should only add behavior that the shared substrate cannot express cleanly.

The specialized UI/UX host is now active for the most common first-party UI surfaces. Existing legacy paths continue to work and are recorded as compatibility contributions/bridges while plugin authors migrate to native records.

UI/UX migration preserves current plugin fields during the transition. Core translates manifest `nav`, `screen`, settings panels, visualization entries, shortcuts, and guided tours into compatibility contribution records, then runtime plugins can re-register richer native metadata when their scripts load. The removal gate for each legacy UI API is not just a new command name; it is proof that repeated script hydration, screen switching, player navigation, and plugin disable/enable cycles do not duplicate DOM nodes, wrappers, listeners, shortcuts, canvases, or tours.

## Deferred Domains

These domains are planned but should stay out of the runtime graph until a host workflow exists:

| Domain | Expected Ownership | Expected Safety | Candidate Scope | Implementation Trigger |
|--------|--------------------|-----------------|-----------------|------------------------|
| `ui.contributions` | exclusive-owner | safe | Shared UI contribution registration, placement, lifecycle, bridge accounting, migration gates, and diagnostics. | Active substrate delivered by the UI contribution host slice. |
| `stems` | coordinated plugin provider | safe | Stem mute/restore, ownership claims, manual override events, and requester/observer coordination. | Promoted by the audio graph/session slice as a coordinated provider domain. |
| `audio-mix` | multi-provider | safe | Mixer fader registration and current fader inspection. | Promoted by the audio graph/session slice. |
| `audio-monitoring` | multi-provider | sensitive | Monitoring provider selection, live start/stop lifecycle, shared requester sessions, direct-monitor state, and redacted failure diagnostics. | Promoted by the audio graph/session slice and implemented by the audio-monitoring control-plane slice. |
| `backend.routes` | multi-provider | privileged | Server route/provider participation and route inspection. | Covered as a privileged surface by active `privileged-capabilities`; a specialized backend route domain should wait until route/provider semantics need their own host. |
| `plugins` | exclusive-owner | privileged | Plugin enable/disable/install/update workflows. | Covered as plugin-lifecycle operations by active `privileged-capabilities`; a specialized plugin manager domain should wait until rollback/disable semantics need a separate host. |
| `midi-control` | multi-provider | sensitive | MIDI device providers and control mappings. | Device consent and redacted diagnostics. |
| `audio-input` | multi-provider | sensitive | Audio input device providers, source selection, open/close lifecycle, shared sessions, and redacted failure diagnostics. | Promoted by the audio graph/session slice and implemented by the audio-input control-plane slice. |
| `tempo-clock` | multi-provider | safe | Tempo/clock provider registration and consumers. | A concrete tempo source and consumer workflow. |

Deferred domains may remain documented or reserved, but they should not produce expected shims, inspector links, or runtime handlers before their implementation slice.

## Candidate Domains From Plugin Inventory

These candidate domains were surfaced by the included plugin inventory but are not yet part of the core deferred-domain table. They should be promoted only if a focused spec proves that the boundary is clearer than folding the behavior into an existing domain.

| Candidate Domain | Expected Ownership | Expected Safety | Candidate Scope | Initial Evidence |
|------------------|--------------------|-----------------|-----------------|------------------|
| `ui.library-card-injection` | exclusive-owner | safe | Library card actions, placement, applicability, enabled/disabled state, and action-result events. | Find More and Sloppak Converter add library-card actions that are separate from browsable library providers. |
| `tours` | exclusive-owner | safe | Guided tour registration, eligibility, target resolution, step lifecycle, and screen/navigation dependencies. | Library/settings tours, tutorials, and guided plugin walkthroughs use tour-specific lifecycle behavior. |
| `keyboard-shortcuts` | exclusive-owner | safe | Shortcut contribution registration, scope, conflict resolution, enable/disable state, and help-panel metadata. | Splitscreen, Step Mode, and practice-style plugins use or imply scoped shortcuts beyond normal UI placement. |
| `media-import-export` | multi-provider | privileged | Upload/import/export/conversion requests, accepted file types, generated artifacts, cleanup, and failure semantics. | Editor, Tab Import, Profile Import, Sloppak Converter, Studio, and Rig Builder all move user files through backend workflows. |
| `recording` | multi-provider | sensitive | Arm/start/stop capture, take upload/import, capture-source binding, latency metadata, and storage cleanup. | Studio and karaoke workflows need capture/session semantics distinct from raw audio input. |
| `audio-effects` | multi-provider | sensitive | Effect-chain registration, model/IR inventory, preset load/save, parameter get/set, bypass, and native bridge availability. | NAM Tone, Tones, Rig Builder, MIDI Amp, and Audio Engine all manipulate effect or tone-processing state. |
| `practice-session` | multi-provider | safe | Practice session lifecycle, goals, score/progress events, chart segment focus, and journal persistence boundaries. | Practice Journal, Minigames, Guitar Theory, Flappy Bend, and Note Detect imply practice/progression state. |
| `collaboration` | multi-provider | sensitive | Room/session lifecycle, participant identity redaction, shared playback sync, conflict policy, and disconnect recovery. | Multiplayer is a distinct real-time coordination surface. |
| `external-services` | diagnostic or privileged metadata | privileged | Network/download/subprocess integration inventory, endpoint attribution, confirmation policy, and failure diagnostics. | Update Manager, Find More, Sloppak Converter, and media jobs reach outside local Slopsmith state. |

`recording`, `audio-effects`, `practice-session`, and `collaboration` are now active runtime domains. The table keeps their original inventory evidence for migration context; new plugins should use the active host contract instead of treating them as speculative names. Candidate domains can also remain as safety metadata on existing domains. For example, `external-services` may be more useful as a cross-cutting review tag than as a dispatchable runtime capability.

## Domain Versioning

PR1 does not add per-domain versioning. The `capability-pipelines.v1` standard versions the overall manifest/runtime/diagnostics contract. Domain evolution follows compatibility rules:

- Adding optional commands, events, diagnostics fields, or participant metadata is non-breaking.
- Removing or renaming commands/events is breaking.
- Changing ownership semantics is breaking.
- Changing command payloads, return payloads, or dispatch outcomes incompatibly is breaking.
- A breaking change requires either a future `capability-pipelines` version or a clearly new domain name if parallel support is needed.

Per-domain versions should wait until Slopsmith has a concrete need for multiple incompatible versions of the same domain to coexist.

## Future Domain PR Checklist

A PR that promotes a deferred domain into the runtime graph should include:

1. User value and included/excluded command scope.
2. Host workflow or provider implementation.
3. Runtime domain review metadata.
4. Manifest and runtime registration path.
5. Compatibility shims only for legacy behavior the PR actually bridges.
6. Diagnostics fields and redaction rules.
7. Inspector behavior and meaningful labels/tooltips.
8. Tests for valid metadata, invalid metadata, unsupported versions, disabled participants, command outcomes, and shim hit accounting.
9. Documentation updates in the safety matrix and capability docs.
