# Capability Domains

Capability domains are Slopsmith-wide coordination surfaces for core, bundled first-party plugins, external plugins, and future adapters. Plugins declare the runtime surfaces they use in `plugin.json`; core declares and owns host workflows directly in the runtime. These declarations let diagnostics and support tools reason about behavior without relying on private globals.

## Standards

Migrated plugins should declare standards explicitly:

```json
{
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"]
}
```

Only declare `plugin-runtime-idempotent.v1` when repeated script hydration cannot duplicate wrappers, listeners, timers, DOM roots, diagnostics contributors, jobs, media nodes, or capability participants.

## UI Contributions

`ui.contributions` is the active core-owned substrate for plugin UI placement, lifecycle, compatibility bridge accounting, migration gates, and redaction-safe diagnostics. Legacy `nav`, `screen`, `settings`, visualization picker entries, shortcuts, overlays, player panels, and guided tours continue to work, but core records them as compatibility contributions while native plugin metadata moves toward shared contribution records plus specialized hosts where a surface needs behavior beyond placement.

The public command surface is `register-contribution`, `unregister-contribution`, `list-contributions`, `inspect`, `set-contribution-enabled`, and `record-bridge-hit`. The supported surfaces are `navigation`, `plugin-screen`, `settings-panel`, `player-control`, `player-panel`, `player-overlay`, `shortcut`, and `tour`. Contribution ids must be unique per plugin across all surfaces.

Native declarations should use one contribution list with explicit surface and region metadata:

```json
{
  "ui": [
    { "id": "my-plugin-nav", "surface": "navigation", "region": "primary-nav.plugins", "label": "My Plugin" },
    { "id": "my-plugin-screen", "surface": "plugin-screen", "region": "screens.plugins", "label": "My Plugin" },
    { "id": "my-plugin-settings", "surface": "settings-panel", "region": "settings.plugins", "label": "My Plugin" }
  ]
}
```

Core continues to load legacy UI fields normally. Bridge hits such as `legacy-nav`, `legacy-plugin-screen`, `legacy-settings-panel`, `legacy-shortcut`, and `legacy-tour` are diagnostics-only attribution and never grant placement privileges by themselves. Removal gates require native coverage, no unexpected bridge hits, no duplicate mounts after repeated hydration, and no user-visible degradation.

Diagnostics use schema `slopsmith.ui_contributions.diagnostics.v1` and are capped at 64 KB. Snapshots include surface/region summaries, contribution summaries, conflicts, compatibility bridges, migration gates, and recent outcomes. They deliberately exclude settings values, secrets, local paths, raw selectors beyond safe identifiers, DOM handles, callbacks, function bodies, and plugin-private payloads. Maintainers should use the Capability Inspector for local debugging and support bundles for redacted sharing.

## UI Navigation And Plugin Screens

`ui.navigation` and `ui.plugin-screens` are active core-owned domains layered over `ui.contributions`. The shared contribution host still owns placement records for `navigation` and `plugin-screen`; the specialized navigation host owns target validation, current-screen state, restore fallback, plugin-screen lifecycle policy, compatibility bridge records, migration gates, and `slopsmith.ui_navigation.diagnostics.v1` snapshots.

Use `window.slopsmith.uiNavigation.registerScreen(...)` before registering entries that target plugin screens. Native screens must declare a lifecycle policy; legacy or unspecified screens default to `mounted-hidden`. Safe targets are registered plugin screens, known core screens (`home`, `favorites`, `settings`, `player`, and the library/home fallback), or compatibility-backed legacy screens. Unknown targets are blocked with an `unavailable-target` outcome and recorded in diagnostics.

Legacy manifest `nav` and `screen` fields remain supported. Core translates them into compatibility-backed records during plugin hydration and records bridge hits such as `ui.navigation.legacy-manifest-nav` and `ui.plugin-screens.legacy-manifest-screen`. Native records with the same logical key supersede compatibility records for visible placement, while the compatibility records remain available for removal-gate diagnostics.

Navigation diagnostics are capped at 64 KB and include current screen, entries, screens, recent transitions, bridges, gates, bounded recent outcomes, limits, and notes. They exclude user-entered values, local paths, raw selectors beyond safe ids, callback details, live UI handles, URLs, arbitrary plugin payloads, and plugin-private state. The Capability Inspector renders the local support panel and Settings diagnostics export receives the same redaction-safe contribution.

## Specialized UI/UX Hosts

`settings`, `ui.player-controls`, `ui.player-panels`, `ui.player-overlays`, `ui.keyboard-shortcuts`, `ui.commands`, `visualization`, `ui.tours`, and `ui.library-actions` are active specialized UI domains layered over `ui.contributions` and, where screen context matters, `ui.navigation`. The shared contribution host still owns generic placement records; the specialized host owns surface-specific metadata, deterministic conflicts, lifecycle/context summaries, accessibility checks, compatibility bridge accounting, delegated command/action outcomes, migration gates, and `slopsmith.specialized_ui_hosts.diagnostics.v1` snapshots.

The common public command surface is `register`, `update`, `unregister`, `enable`, `disable`, `set-enabled`, `list`, `inspect`, `lifecycle`, `dispatch`/`run`/`start`/`activate`, `record-bridge-hit`, and `migration-gates`. `list` and `inspect` are prompt-free and side-effect-free. Commands, library actions, and tours that execute work require a visible user action; privileged or long-running work is delegated to `privileged-capabilities` or `jobs` and the specialized host stores only safe delegated outcome summaries.

Diagnostics are capped at 100 KB and include surface summaries, contributions, conflicts, bridge hits, accessibility violations, migration gates, context state, and bounded recent outcomes. They omit settings values, user text, raw selectors, URLs, local paths, callbacks, DOM handles, media buffers, recordings, song filenames, and plugin-private payloads.

## Runtime Domains

Declare non-UI runtime surfaces under `domains` or `runtime_domains`:

```json
{
  "domains": {
    "library": { "role": "provider" }
  }
}
```

If a plugin still uses `routes`, the backend loader continues to load `routes.py` normally. PR1 does not expose that legacy surface as `backend.routes`; the backend route domain is deferred until a future PR has a concrete route/provider workflow and privilege review.

Plugins that call `context["register_library_provider"](...)` are attributed to the loading plugin id in `/api/library/providers` as `owner_plugin_id`. The browser library capability module at [static/capabilities/library.js](../static/capabilities/library.js) owns the `library` domain as a `provider-coordinator`: it refreshes `/api/library/providers`, registers the built-in `local` provider as `core.library.local`, and registers plugin-backed providers under their `owner_plugin_id` when one is known. Provider manifests should still declare the `library` capability so diagnostics and the bundled inspector can show intended relationships before the backend route code runs.

Route-only external plugins that participate in library workflows without registering a browsable provider should declare requester/observer intent instead of provider ownership when they adopt this contract in their own repositories. This PR documents the generic shape only: such plugins use `library` requester/observer `requests` and `observes` declarations and do not appear as providers, owners, or separate `backend.routes` domains.

```json
{
  "capabilities": {
    "library": {
      "roles": ["provider"],
      "operations": ["query-page", "query-artists", "query-stats", "tuning-names", "get-art", "sync-song"],
      "description": "Adds a browsable library source and optional song sync.",
      "mode": "active",
      "compatibility": "none",
      "safety": "safe"
    }
  }
}
```

The frontend exposes the current source list through `window.slopsmith.capabilities.command('library', 'list-providers')`. Public owner commands (`list-providers`, `refresh-providers`, `get-current`, `select-provider`, `sync-song`, `inspect`) are distinct from provider operations (`query-page`, `query-artists`, `query-stats`, `tuning-names`, `get-art`, `sync-song`). The app-owned handler delegates to the existing provider registry and source selector, so plugins should not scrape the `#lib-provider` dropdown.

Capability declarations may include a short `description`. The bundled Capability Inspector shows that text on expanded domain owner cards; when it is omitted, the inspector falls back to a compact generated owner summary.

## Audio Graph/Session Domains

The audio graph/session slice promotes four player-audio domains into the runtime graph: `audio-mix`, `audio-input`, `audio-monitoring`, and `stems`. The browser module at [static/capabilities/audio-session.js](../static/capabilities/audio-session.js) owns the active session boundary, contributes diagnostics under `slopsmith.audio_session.diagnostics.v1`, and records compatibility bridge hits for legacy audio surfaces.

`audio-mix`, `audio-input`, and `audio-monitoring` are core-owned provider-coordinator domains. They expose bounded inspect/register/start/stop style commands, redaction-safe diagnostics, and bridge accounting for legacy fader, analyser, input, and monitoring handshakes.

For `audio-mix`, native fader providers register mix participants with stable `participantId`, `kind`, `sourceMode`, optional `logicalFaderKey`, and `fader` metadata. The public command surface is `inspect`, `list-faders`, `get-fader-value`, `set-fader-value`, `inspect-route`, `inspect-analyser`, `register-participant`, and `unregister-participant`; provider operations are `fader.get-value`, `fader.set-value`, `route.get-current`, and `analyser.get-summary`. Providers own persistence for plugin faders and must return committed values from set operations so the player mixer can display the value that actually applied.

Legacy `window.slopsmith.audio.registerFader(...)` remains supported as an audio-mix compatibility bridge. The bridge registers a compatibility-backed participant, wraps legacy `getValue`/`setValue` callbacks as provider operations, and preserves `window.slopsmith.audio.getFaders()` for external callers. If a native participant and a legacy fader share the same logical fader key, the native participant owns the visible control; the legacy participant is retained for diagnostics with `supersededBy` and an `overshadowed` bridge hit. Removal gates for the bridge are: native providers cover bundled mixer integrations, diagnostics show no unexpected legacy hits in normal playback, and repeated plugin hydration does not create duplicate faders.

Audio-mix diagnostics live under `slopsmith.audio_session.diagnostics.v1`. The `audio-mix` domain snapshot includes session state, participants, visible fader summaries, required participant-kind coverage, route summary, analyser summary, bridge hits, and bounded recent outcomes. Fader outcomes include operation name, participant id, fader id, status such as `committed`, `normalized`, `unavailable`, or `timeout`, and a bounded reason. Diagnostics must not include raw audio buffers, FFT arrays, device labels, stable hardware identifiers, secrets, or unredacted local paths; route/analyser payloads are summaries only.

For `audio-input`, native providers register source summaries with `sourceId`, `providerId`, `logicalSourceKey`, `kind`, redaction-safe label/pseudonym, `availability`, `channelSummary`, `sourceMode`, and provider operations. The public command surface is `inspect`, `list-sources`, `register-source`, `unregister-source`, `select-source`, `open-source`, and `close-source`; provider operations are `source.enumerate`, `source.describe`, `source.open`, and `source.close`. `inspect`, `list-sources`, and `select-source` are prompt-free and never open live input or call enumeration. `source.enumerate` runs only when explicitly requested by provider/user discovery. `open-source` is the permission boundary: it routes to `source.open`, attributes the requester, checks the selected source and requested channel shape, and records `handled`, `denied`, `degraded`, `failed`, `no-owner`, `no-handler`, `unsupported-command`, or `incompatible-version` outcomes.

Selected input is persisted by `logicalSourceKey` when browser storage is available. If storage is unavailable, the in-memory selection remains usable for the current session and diagnostics report the storage status. Start/stop/song switches preserve selected input independently of playback transport while clearing live open sessions. Compatible requesters share one open session per logical source and channel shape; requester references are released via `close-source`, and the provider receives `source.close` only after the last requester releases.

Compatibility-backed input sources should record `sourceMode: "compatibility"` plus `compatibilitySource` and, when applicable, an `audio-input.legacy-source` bridge hit. If a native provider and a compatibility-backed source share the same logical source key, the native source owns the visible source list and the compatibility source is retained in diagnostics with `supersededBy`. Removal gates for input bridges are: native providers cover bundled source discovery/open flows, diagnostics show no unexpected compatibility hits in normal playback, denied/unavailable/failure outcomes are distinguishable, repeated hydration does not create duplicate sources, and support snapshots contain no raw device labels, hardware ids, paths, secrets, live handles, buffers, samples, or waveform data.

For `audio-monitoring`, native providers register monitoring summaries with `providerId`, `logicalMonitoringKey`, redaction-safe label/pseudonym, `availability`, `sourceMode`, provider operations, `directMonitor`, and `latencySummary`. The public command surface is `inspect`, `list-providers`, `register-provider`, `unregister-provider`, `select-provider`, `start`, `stop`, and `set-direct-monitor`; provider operations are `monitoring.start`, `monitoring.stop`, `monitoring.status`, and `monitoring.set-direct-monitor`. `inspect`, `list-providers`, `select-provider`, and `monitoring.status` are prompt-free and must not open audio input or start monitoring.

Fresh monitoring start is a user-action boundary. A requester that calls `start` without `authorization: "user-action"` receives `user-action-required` unless it can attach to an already-active compatible monitoring session. Start dispatch opens the selected audio-input source through the `audio-input` domain, checks the requested channel shape, and then calls the provider's `monitoring.start` with a redaction-safe `sourceRef`, requester id, required channel shape, direct-monitor preference, and optional requester requirement. Outcomes distinguish `handled`, `degraded`, `denied`, `unavailable`, `failed`, `no-owner`, `no-handler`, `unsupported-command`, `incompatible`, `incompatible-version`, `provider-selection-required`, and `user-action-required`.

Monitoring sessions are keyed by provider, selected source, required channel shape, and direct-monitor policy. Compatible requesters share an active session without re-calling `monitoring.start`; each requester later calls `stop`, and the provider receives `monitoring.stop` only after the final requester releases it. Song switches and playback stops preserve active monitoring sessions for the current browser runtime, while page reload restores only the selected provider and direct-monitor preference; live monitoring stays stopped until a new explicit start.

Direct-monitor state is user-authoritative. `set-direct-monitor` updates the user's/default preference and applies provider control to active sessions only when the provider supports it. Requester `directMonitorRequirement` values are advisory constraints: when they conflict with the user's preference or provider support, the requester/session is marked degraded or unsupported, but the stored user/default preference is not changed.

Compatibility-backed monitoring providers should record `sourceMode: "compatibility"` plus `compatibilitySource` and, when applicable, `audio-monitoring.audio-barrier`, `audio-monitoring.legacy-start`, `audio-monitoring.legacy-stop`, or `audio-monitoring.legacy-direct-monitor` bridge hits. If a native provider and compatibility-backed provider share a logical monitoring key, the native provider owns the visible provider list and the compatibility provider is retained in diagnostics with `supersededBy`. Removal gates for monitoring bridges are: native providers cover bundled start/stop/status/direct-monitor flows, normal playback shows no unexpected legacy hits, background requesters cannot silently start live monitoring, repeated hydration does not duplicate providers or sessions, and support snapshots contain no raw device labels, hardware ids, paths, secrets, live handles, buffers, samples, waveform data, recordings, or provider-private payloads.

`stems` is different: `core.audio.session` is a coordinator, not the semantic owner of stem playback. The Stems plugin, or another active stem provider, remains the provider/owner of actual stem state, mute/restore mechanics, and per-song availability. The session coordinator records the active provider via `registerStemOwner(...)`, brokers claim/override/orphan diagnostics, and returns `no-owner` when no stem provider is available.

New bundled audio code should use the session host or native capability dispatch instead of adding new globals, private stem-state reads, direct analyser ownership, or plugin-specific handshakes. Existing legacy paths remain supported through named compatibility bridges until their migration notes and removal gates are satisfied.

## Playback Control Plane

The playback slice promotes `playback` as a core-owned command domain implemented by [static/capabilities/playback.js](../static/capabilities/playback.js). The public command surface is `inspect`, `start`, `pause`, `resume`, `stop`, `seek`, `set-loop`, `clear-loop`, `register-requester`, and `register-observer`. The domain emits `playback:*` lifecycle events for requests, loading, ready/start/pause/resume/seek/stop/end, route transitions, loop changes, failures/degraded states, superseded sessions, and compatibility bridge hits.

`static/app.js` remains the transport data plane. It registers a private playback adapter that can start songs, pause/resume/stop, seek, and manage loops, but the capability snapshot never exposes the `<audio>` element, JUCE player object, raw audio buffers, native route handles, samples, waveforms, recordings, local file paths, or URL payloads. Exported diagnostics use pseudonymous `target-*` ids; the local Capability Inspector may show visible title, artist, and arrangement labels for the active song.

Legacy playback surfaces remain supported during migration and are attributed through bridges such as `playback.window-play-song`, `playback.song-events`, `playback.window-slopsmith-transport`, `playback.loop-api`, and native route handoff records. Fresh audible `start` commands require `authorization: "user-action"`; background requesters may inspect or control an existing session, but user-priority pause/stop decisions block lower-priority automation until a user action resumes or starts a new session.

## Jobs Control Plane

The jobs slice promotes `jobs` as a privileged core provider-coordinator implemented by [static/capabilities/jobs.js](../static/capabilities/jobs.js). It coordinates long-running plugin work such as conversion, import, cache-building, update, preview, and studio-style background tasks while providers keep the actual file writes, subprocesses, downloads, and private payloads inside their own code.

The public command surface is `register-provider`, `unregister-provider`, `list-providers`, `enqueue`, `list`, `inspect`, `cancel`, `pause`, `resume`, `retry`, and `record-bridge-hit`. Provider operations are `job.enqueue`, `job.status`, `job.cancel`, `job.pause`, `job.resume`, `job.retry`, and `job.recover`. `list` and `inspect` are prompt-free and side-effect-free: they never trigger provider work, writes, downloads, subprocesses, or external calls. Fresh privileged `enqueue` and `retry` requests require an explicit `authorization: "user-action"` or a matching approved-continuation scope before provider callbacks run.

Jobs are scheduled by provider capacity and priority (`user-approved-interactive` before `background-maintenance`). State transitions are explicit (`queued`, `running`, `paused`, `cancellation-requested`, terminal cancelled/completed/failed/provider-unavailable/orphaned), and outcomes use the shared canonical vocabulary: `handled`, `queued`, `denied`, `user-action-required`, `unavailable`, `no-owner`, `no-handler`, `no-target`, `unsupported-command`, `unsupported-operation`, `incompatible`, `incompatible-version`, `provider-selection-required`, `validation-failed`, `stale`, `cancelled`, `completed`, `failed`, `timeout`, and `retry-started`.

Diagnostics live under `slopsmith.jobs.diagnostics.v1`. Snapshots include provider summaries, selected/default providers, active/queued/paused/recent-terminal jobs, bounded per-job history, recent outcomes, bridge hits, limits, and notes. Browser persistence is limited to selected provider choices and provider-declared recoverable job references; it does not store raw payloads, non-recoverable active job state, file paths, command lines, URLs, tokens, media buffers, recordings, live handles, or provider-private data. On reload, only provider-declared recoverable jobs are restored; the rest become orphaned or provider-unavailable with a safe reason.

Compatibility bridge hits such as `jobs.legacy-plugin-queue`, `jobs.legacy-status-screen`, `jobs.legacy-backend-route`, `jobs.legacy-progress-poll`, and `jobs.legacy-update-flow` are diagnostics-only attribution. They never grant approval or execute queued work by themselves.

## Privileged Capabilities Control Plane

The privileged cleanup slice promotes `privileged-capabilities` as an active core-owned policy host implemented by [static/capabilities/privileged-capabilities.js](../static/capabilities/privileged-capabilities.js). It does not replace `jobs`: long-running execution, progress, retry, and recovery stay owned by `jobs`. The privileged host owns inventory, provider selection, explicit confirmation, same-workflow continuation scopes, compatibility bridge accounting, migration gates, and redaction-safe diagnostics for backend routes, plugin lifecycle, media import/export, recording, external services, and subprocess-backed workflows.

The public command surface is `register-participant`, `unregister-participant`, `list-capabilities`, `inspect`, `select-provider`, `request-confirmation`, `capture-approval`, `expire-workflow`, `check-approval-boundary`, `link-job`, `record-outcome`, `record-bridge-hit`, and `migration-gates`. `list-capabilities`, `inspect`, prompt model construction, and migration gate inspection are prompt-free and side-effect-free: they must not call providers, enumerate files, start recordings, make external requests, download assets, or spawn subprocesses.

Fresh privileged execution requires either explicit `authorization: "user-action"` from a visible workflow or a matching approved-continuation scope for the same workflow, provider/owner, operation class, target summary, and risk class. Multiple compatible providers require a stored/default provider selection or the command returns `provider-selection-required`. Long-running privileged work should first pass the privileged authorization boundary, then call `link-job` with a safe job id/type reference after enqueueing through `jobs`.

Supported privileged surfaces are `backend-route`, `plugin-lifecycle`, `media-import-export`, `recording`, `external-service`, and `subprocess`. Supported risk classes are `local-data`, `plugin-mutation`, `recording`, `external-service`, `subprocess`, and `combined`; combined operations must list the included risk classes so confirmation prompts can show the effect categories. Plugin lifecycle operations include enable, disable, install, update, remove, reload, and dependency install/update/removal.

Compatibility bridges are diagnostics-only: `privileged.legacy-backend-route`, `privileged.legacy-plugin-lifecycle`, `privileged.legacy-media-import-export`, `privileged.legacy-recording`, `privileged.legacy-external-service`, `privileged.legacy-subprocess`, and `privileged.unsupported-legacy`. Native participants supersede equivalent compatibility participants. Unsupported legacy behavior is allowed only when it is visible, user-triggered, and confirmed; background or unconfirmed unsupported behavior is blocked and recorded.

Diagnostics use schema `slopsmith.privileged_capabilities.diagnostics.v1` and are capped at 100 KB. Snapshots include surface summaries, participants, provider selections, confirmations, active/recent operations, safe job links, bridge hits, migration gates, and bounded recent outcomes. They omit raw local paths, filenames, command lines, subprocess arguments/output, URLs with secrets, environment values, recordings/raw media, live handles, and provider-private payloads.

## Note Detection Control Plane

The note-detection slice promotes `note-detection` as an active sensitive provider-coordinator implemented by [static/capabilities/note-detection.js](../static/capabilities/note-detection.js). It coordinates detector provider metadata, selected provider preference, prompt-free inspection, explicit live starts, shared consumers, normalized live note judgments, aggregate calibration summaries, highway note-state adapter integration, compatibility bridge hits, and bounded diagnostics.

The public command surface is `register-provider`, `unregister-provider`, `list-providers`, `select-provider`, `inspect`, `start`, `stop`, `attach-consumer`, `detach-consumer`, `record-judgment`, `update-calibration`, and `record-bridge-hit`. Provider operations are `detection.start`, `detection.stop`, `detection.status`, `detection.attach-consumer`, `detection.detach-consumer`, and `detection.get-calibration`. `inspect`, `list-providers`, and `select-provider` are prompt-free and must not start providers, open audio input, enumerate devices, write files, or call external services.

Fresh live detection is a user-action boundary. A `start` that opens instrument input through `audio-input` must carry `authorization: "user-action"` in the same command. Background requesters may attach only to an already-active compatible detection/input session; otherwise they receive `user-action-required` or `unavailable` with a safe reason. Multiple consumers share one compatible active session, unsupported detail requests degrade with a safe reason, and detaching the final consumer stops provider work and releases the audio-input requester reference.

Live judgments normalize to safe chart-note references, state (`hit`, `active`, `miss`, or `stale`), confidence, timing error, sustain state, freshness, and chart-relative time. Renderers can keep using the existing `highway.setNoteStateProvider` contract while native providers migrate; the domain installs an adapter for native sessions and records legacy `highway.setNoteStateProvider`, start/stop/status/calibration, and hit/miss event use as diagnostics-only bridge hits. Bridge hits never authorize input access and never start detection.

Diagnostics live under `slopsmith.note_detection.diagnostics.v1`. Snapshots include provider summaries, selected provider, current session, consumers, aggregate judgment totals, calibration summary, recent outcomes, bridge hits, and limits. The contribution is capped at 100 KB uncompressed and must not include raw audio, recordings, samples, waveforms, device labels, stable hardware ids, local paths, raw song filenames, command lines, secrets, provider-private payloads, live handles, or per-note judgment lists.

## Promoted Candidate Domains

`practice-session`, `audio-effects`, `recording`, and `collaboration` are active domains implemented by [static/capabilities/candidate-domains.js](../static/capabilities/candidate-domains.js). The host shares registration, native-over-compatibility supersession, participant enablement persistence, compatibility bridge accounting, migration gates, prompt-free `list`/`inspect`, and `slopsmith.candidate_domains.diagnostics.v1` snapshots capped at 100 KB.

`practice-session` is a safe provider/requester/observer domain for one active practice session per playback session. Fresh starts require a visible user action; compatible requesters can attach to an already-active session. Session state includes provider id, playback-session id, mode, requester/observer counts, bounded progress summaries, and safe dependency status for playback and note detection. It does not expose private scoring internals, per-note private judgments, raw song filenames, or provider payloads. Legacy bridge ids are `practice-session.legacy-playback-loop`, `practice-session.legacy-practice-ui`, and `practice-session.legacy-note-detect-feedback`.

`audio-effects` is a sensitive provider-coordinator for one active effects chain per live audio route. Native providers supersede compatibility-backed providers with the same logical route key. Selecting, bypassing, or restoring a chain requires visible user action, while `inspect-route` is prompt-free. Providers keep model, IR, preset, node, and signal-chain internals private; diagnostics retain only route key, provider id, bypass/fallback state, conflicts, delegated outcome summaries, and bridge hits. Legacy bridge ids are `audio-effects.legacy-tone-controls`, `audio-effects.legacy-nam-routing`, and `audio-effects.legacy-midi-amp`.

`recording` is a sensitive provider-coordinator for visible user-approved recording workflows. Recording media, saved-take references, paths, filenames, device labels, buffers, and handles remain provider-owned and are not persisted by the host. The host stores only consent state, safe purpose, duration summary, non-persistent storage summary, dependency status, terminal outcomes, and bridge hits. Fresh starts require visible user action; status inspection is prompt-free. Legacy bridge ids are `recording.legacy-diagnostics-capture`, `recording.legacy-note-detect-tuning`, and `recording.legacy-practice-take`.

`collaboration` is a sensitive provider-coordinator for session-scoped collaboration permissions and remote intent forwarding. Create/join require visible user action; observer attach and inspect are prompt-free. Permissions expire when the session ends, and forwarded intents are allowed only when their action class is in the active session permission summary. Diagnostics retain participant counts, local role, permission class names, safe intent outcomes, stale cleanup, and bridge hits while excluding identities, tokens, private URLs, network addresses, message contents, and persistent remote trust. Legacy bridge ids are `collaboration.legacy-multiplayer-room`, `collaboration.legacy-shared-setlist`, and `collaboration.legacy-remote-control`.

Removal gates for all four promoted domains require native coverage, no unexpected or unsupported legacy bridge hits in normal smoke runs, no duplicate native ownership risks, distinguishable denied/unavailable/blocked/timeout outcomes, no unavailable dependencies, repeated plugin hydration without duplicate records, and redaction-safe diagnostics under the 100 KB cap.

## Capability Roles

Use capability declarations for provider/requester/observer relationships:

```json
{
  "capabilities": {
    "library": {
      "roles": ["requester", "observer"],
      "requests": ["list-providers", "get-current", "inspect"],
      "observes": ["providers-refreshed", "source-changed"],
      "mode": "active",
      "compatibility": "none"
    }
  }
}
```

Future app-level workflows can then express intent through capability domains instead of hard-coding plugin-private implementation details.

Core registers manifest capability declarations from `/api/plugins` before plugin scripts hydrate. Runtime owners can then re-register the same participant with command handlers, event handlers, and current availability state. The merged participant view is visible through `window.slopsmith.capabilities.snapshotDiagnostics()` and `getDiagnostics()`.

Core domains include review metadata in diagnostics:

- `active`: wired to current Slopsmith behavior and expected to work as an integration point.
- `diagnostic`: support/inspection-only runtime surfaces.

PR1 includes only the delivered domains listed in [capability-roadmap.md](capability-roadmap.md): `pipeline`, `diagnostics`, and `library`. The follow-up audio graph/session slice promotes `audio-mix`, `audio-input`, `audio-monitoring`, and a coordinated `stems` surface. The playback slice promotes `playback` as an active transport control plane. The jobs slice promotes `jobs` as a privileged provider-coordinator for long-running work. The note-detection slice promotes `note-detection` as a sensitive provider-coordinator for live judgments and calibration. The privileged cleanup slice promotes `privileged-capabilities` as the confirmation and diagnostics policy host for backend route, plugin lifecycle, media, recording, service, and subprocess surfaces. The UI navigation/screens slice promotes `ui.navigation` and `ui.plugin-screens` as active in-app screen coordination domains. The candidate-domain slice promotes `practice-session`, `audio-effects`, `recording`, and `collaboration` as active coordination domains. Settings, visualization, and other hardware-facing domains remain documented in the roadmap and safety matrix until their own host workflow/provider slice exists.

Capability metadata is versioned by the `capability-pipelines.v1` standard. Invalid roles, commands, operations, requests, observes, emits, events, owner kinds, compatibility modes, ownership policies, safety classes, or version fields are excluded from the capability graph and surfaced through `capability_validation_warnings`; legacy plugin fields continue to load through their existing app paths. Plugins that declare a future `capability-pipelines` version are reported through `capability_unsupported_versions` and their runtime handlers are marked incompatible.

`diagnostics` and `pipeline` are adjacent support domains. `diagnostics` is the read-only snapshot/export surface: `snapshot` returns the redaction-safe state used by support bundles and the Capability Inspector. `pipeline` is the graph operations surface: `inspect`, `validate`, and `participant.set-enabled` operate on the capability graph itself and emit graph lifecycle events such as `resolved`, `runtime.validated`, and `participant.state-changed`.

Requesters should use the public claim/dispatch/release flow instead of mutating another plugin's globals:

```js
const api = window.slopsmith.capabilities;
const releaseClaim = api.claim({ capability: 'example.plugin-domain', claimId: 'example.automation-active', requester: 'example_requester' });
await api.dispatch({
  capability: 'example.plugin-domain',
  command: 'apply',
  source: 'example_requester',
  claim: { claimId: 'example.automation-active' },
  args: { target: { kind: 'example-target' } },
});
releaseClaim();
```

The claim owner is inferred from the active owner participant for the capability, so requesters should identify themselves with `requester` or `source` instead of passing an `owner` field. `release` only needs the `claimId` and, when useful for disambiguation, the `capability`.

Manual user actions win over matching automation claims. When an owner records a user override for the same capability target, the registry reports the command as `overridden` and skips re-applying automation for that target. Owners keep restore snapshots for their own surfaces so requesters do not need to read private state.

When a requester disappears, the registry releases its active claims and clears restore snapshot references. When an owner or live handler disappears, matching claims become `orphaned` and non-dispatchable until the user or owning plugin resolves them. Runtime enable/disable state is lifecycle metadata, not a manual override.

## Owner Kinds And Dispatch Outcomes

Owner participants use a `kind` that describes how the domain is coordinated:

- `command`: one active owner handles public commands.
- `provider-coordinator`: one owner coordinates provider participants through provider operations.
- `event`: the owner primarily emits or coordinates events.
- `diagnostic`: read-only support and inspector surfaces.
- `privileged`: command execution needs an explicit enforcement plan before shipping.

Legacy `ownership` remains accepted in manifests for compatibility and diagnostics, but new domains should prefer `kind` plus participant roles. Ownership is derived for core owners where possible: `provider-coordinator` behaves like a multi-provider domain, diagnostics are diagnostic-only, privileged owners are privileged, and command/event owners are exclusive by default.

The compatibility ownership vocabulary remains:

- `exclusive-owner`: at most one active owner; duplicate owners produce a conflict and dispatch degrades.
- `multi-provider`: multiple providers may participate, but ordering must be deterministic through fixed priority or `before`/`after` constraints.
- `observer-only`: participants listen for events and should not handle commands.
- `requester-only`: participants request commands from another owner.
- `privileged`: command execution needs an explicit enforcement plan before shipping.
- `diagnostic-only`: read-only support and inspector surfaces.

Dispatch results use explicit outcomes: `handled`, `transformed`, `approved`, `denied`, `failed`, `degraded`, `short-circuited`, `overridden`, `no-owner`, `no-handler`, `no-target`, `unsupported-command`, `unsupported-operation`, `unsupported`, `incompatible`, `incompatible-version`, `unavailable`, `provider-selection-required`, `user-action-required`, `stale`, `queued`, `validation-failed`, `cancelled`, `completed`, `timeout`, `timed-out`, `retry-started`, `stopped`, `expired`, `missing`, `mismatched`, `superseded`, `blocked`, and `provider-unavailable`. No-owner, no-handler, no-target, unsupported-command, unsupported-operation, unsupported, incompatible, incompatible-version, provider-selection-required, user-action-required, stale, queued, validation-failed, cancelled, completed, timeout, timed-out, expired, mismatched, blocked, and retry-started decisions are recorded in diagnostics so support bundles explain what happened.

## Deferred Core Adapters

UI placement, settings contributions, and visualization are real Slopsmith surfaces, but they are not PR1 capability contracts. Audio mixer/session domains are active as of the audio graph/session slice, playback is active as of the playback control-plane slice, jobs are active as of the jobs control-plane slice, note-detection is active as of the note-detection control-plane slice, and privileged-capabilities is active as of the privileged cleanup slice; plugins should keep using current documented APIs for remaining areas until the corresponding domain PR ships the host workflow, command/event contract, compatibility shims, diagnostics fields, and tests.

The library provider workflow is the PR1 core adapter and is implemented natively as the `library` capability module. Provider refresh, selection, and sync run through `library` owner commands; backend provider registration remains the way providers enter the library registry, and the browser module turns that registry into provider participants. The app event bus continues to dispatch local `window.slopsmith` events for legacy listeners; playback now mirrors song transport, route, seek, and loop lifecycle into `playback`, while navigation, note, visualization, route-only, and highway rendering surfaces remain outside capability domains until their own slices land.

The direct `window.highway` object remains the renderer data plane. Per-frame reads such as notes, chords, beats, and renderer hooks should not be moved behind asynchronous capability commands until there is a dedicated chart/render facade.

## First-Party Management Plugins

Large management surfaces should prefer plugin-owned UI over crowding normal Settings. First-party management plugins can contribute screens and settings panels while core keeps shared services and diagnostics contracts centralized.

The bundled Capability Inspector plugin is the support surface for the current graph. It reads `window.slopsmith.capabilities.snapshotDiagnostics()`, filters by domain, and summarizes manifest participants, runtime participants, conflicts, unsupported versions, safety classes, expected legacy event surfaces, and compatibility shim hits without rendering raw runtime objects. Domains are grouped in review order: application/library, player/audio runtime, plugin-defined surfaces, then capability runtime. In the all-domains view, each domain starts collapsed with a domain-specific icon plus compact summary badges for participant-lane count, endpoint count, observed links, shimmed links, and status; badge labels live in tooltips/ARIA labels so the header stays scannable. Clicking the domain label expands or collapses the domain, opening the same graph view used by the single-domain filter. The graph places owner details and right-aligned command/event groups on the left, with short owner descriptions bottom-aligned as the final part of that pane. Participant usage is grouped the same way on the right, with observed or shimmed links between border-aligned endpoint ports. In multi-provider domains, links to provider participants use provider-family colors: purple for owner-to-provider command delegation and a lighter violet for provider events. Provider participants, including `library` sources, stay on the right lane and show a provider icon in their header. Headers show role-aware core/non-core origin badges such as Core owner, Core provider, or Non-core participant; owner headers place the origin badge directly after the owner icon, and the built-in local library provider is marked as core-origin. Observer and requester roles are implied by the command/event links rather than separate header badges. Participant cards are shown only when the plugin or runtime source has visible command or event usage for the current graph filter; domains with no such usage show zero participants, and attribution-only shims with no matching endpoint stay out of the lane. Command and event groups can collapse; when collapsed, all links for that side and group converge on the single group port. Hovering a participant, endpoint, or command/event group emphasizes the matching links and dims unrelated links; owner-side labels outside the current focus de-emphasize so the active source endpoints are easy to track. Expanded domain graphs progressively enhance to Cytoscape.js overlays that route bezier links between measured DOM endpoint ports, while keeping the HTML lanes as the fallback and readable data surface. Its Plugins-menu entry is hidden by default; enable **Capability Inspector → Show in Plugins menu** from Settings when reviewing or debugging capability behavior.

## Diagnostics Contract

Capability diagnostics use schema `slopsmith.capabilities.diagnostics.v1`. Snapshots are redaction-safe and capped at 64 KB by trimming older `recentDecisions` first while preserving current participants, active or orphaned claims, conflicts, domain review metadata, shim summaries, safety notes, and unsupported-version reports. Server diagnostics bundles include plugin manifest capability metadata, validation warnings, unsupported-version metadata, and compatibility shim summaries.

Compatibility shim entries include `shimId`, `source`, `capability`, `legacySurface`, `status`, `reason`, and optional hit fields. A shim with `hitCount > 0` means legacy behavior was observed, not merely declared. The `library` domain no longer uses compatibility shims for provider registration or source selection; provider attribution comes from `owner_plugin_id` and runtime provider participants. Future domains should add expected shim entries only in the PR that implements their actual legacy bridge.

## Expected Future Domains

Expected future domains live in [capability-roadmap.md](capability-roadmap.md) and [capability-safety-matrix.md](capability-safety-matrix.md) instead of the runtime graph. They are reserved names and candidate command shapes for future PRs, not current contracts. A future-domain PR should add the real host workflow, runtime registration, diagnostics redaction rules, tests, and compatibility shims in the same slice that makes the domain visible to plugins.

## Incremental Roadmap

Release slices should stay reviewable. The domain-level roadmap, PR1 domain set, deferred domains, shim policy, and future-domain PR checklist live in [capability-roadmap.md](capability-roadmap.md).

Future privileged domains must state user value, included and excluded commands, safety class, diagnostics fields, failure recovery, and tests proving disabled or incompatible participants cannot execute handlers before implementation begins.

## Rehydration Pattern

Plugins that wrap shared functions such as `window.playSong` or `window.showScreen` should store wrapper state on a stable `window.__slopsmith...Hooks` object. Re-running the script should replace the implementation object and return before installing another wrapper.

```js
const hookState = window.__slopsmithMyPluginHooks || (window.__slopsmithMyPluginHooks = {});
hookState.impl = { afterPlaySong(filename) { /* current implementation */ } };
if (hookState.installed) return;
hookState.installed = true;
hookState.basePlaySong = window.playSong;
window.playSong = async function(filename, arrangement) {
  await hookState.basePlaySong.call(this, filename, arrangement);
  hookState.impl?.afterPlaySong?.(filename, arrangement);
};
```

## Validation Commands

From the `slopsmith/` directory:

```bash
node --check static/app.js
node --check static/capabilities.js
node --check static/capabilities/jobs.js
node --check static/diagnostics.js
node --check plugins/capability_inspector/screen.js
node --test tests/js/*.test.js
pytest tests/test_plugin_runtime_idempotence.py tests/test_plugins.py tests/test_diagnostics_bundle.py -q
```