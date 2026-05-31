# Capability Authoring Recipes

Use these examples as small manifest fragments when migrating plugin-facing integrations to capability pipelines. The capability model is system-wide; these recipes focus on plugin manifests because core-owned domains are registered by Slopsmith itself. Each example is intentionally complete enough to pass the loader contract in [plugin-manifest.schema.json](plugin-manifest.schema.json).

## Owner And Provider

A plugin that owns a domain and handles commands declares `owner` and `provider`. Use this for a single canonical implementation in a plugin-owned domain, such as a future stem-control capability.

```json
{
  "id": "stems",
  "name": "Stems",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "stems": {
      "roles": ["owner", "provider"],
      "commands": ["mute", "restore", "inspect"],
      "events": ["claim:created", "claim:released", "stems.ready"],
      "mode": "active",
      "compatibility": "none",
      "ownership": "exclusive-owner",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## Requester And Observer

A plugin that requests work from another domain and listens for lifecycle events declares `requester` and `observer`.

```json
{
  "id": "example_requester",
  "name": "Example Requester",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "example.plugin-domain": {
      "roles": ["requester", "observer"],
      "commands": ["apply", "restore", "inspect"],
      "events": ["claim:created", "claim:released", "example.manual-override"],
      "mode": "active",
      "compatibility": "none",
      "ownership": "requester-only",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## Observer Only

A plugin that only reads public events should declare `observer` and no command handlers. In PR1, this is most useful for participants that observe the delivered `library` workflow; future plugin-owned domains can use the same pattern once promoted.

```json
{
  "id": "practice_hud",
  "name": "Practice HUD",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "example.plugin-domain": {
      "roles": ["observer"],
      "commands": [],
      "events": ["claim:created", "claim:released", "example.manual-override"],
      "mode": "active",
      "compatibility": "degrade-noop",
      "ownership": "observer-only",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## Library Provider

A plugin that registers a remote client or generated library source declares itself as a `library` provider. The backend registration call is still made from `routes.py` with `context["register_library_provider"](...)`; the native browser library capability turns the provider registry into runtime provider participants. A thin server wrapper that only exposes the local library over HTTP should not declare `library` as a provider unless it also registers a provider in the library registry.

```json
{
  "id": "remote_library_client",
  "name": "Remote Library Client",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "library": {
      "roles": ["provider"],
      "operations": ["query-page", "query-artists", "query-stats", "tuning-names", "get-art", "sync-song"],
      "mode": "active",
      "compatibility": "none",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## Library Requester And Observer

A route-only wrapper that uses the library capability without registering a browsable provider should declare requester/observer intent instead of provider ownership. This is a generic manifest shape for external plugins to adopt in their own repositories; it does not make the wrapper part of this PR's delivered domain set.

```json
{
  "id": "library_route_wrapper",
  "name": "Library Route Wrapper",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "library": {
      "roles": ["requester", "observer"],
      "requests": ["list-providers", "get-current", "inspect"],
      "observes": ["providers-refreshed", "source-changed"],
      "description": "Uses the library source list through its own route surface without registering a provider.",
      "mode": "active",
      "compatibility": "none",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## UI Contributions

Plugins that add visible UI should register through the `ui.contributions` host instead of mutating shared app regions directly. Legacy `nav`, `screen`, `settings`, shortcut, overlay, panel, and tour entry points still work; core records them as compatibility contributions while plugins migrate to native calls.

```js
window.slopsmith.uiContributions.registerContribution({
  pluginId: 'my_plugin',
  contributionId: 'main-nav',
  surface: 'navigation',
  region: 'primary-nav.plugins',
  label: 'My Plugin',
  metadata: { screen: 'plugin-my_plugin' }
});

window.slopsmith.uiContributions.registerContribution({
  pluginId: 'my_plugin',
  contributionId: 'screen',
  surface: 'plugin-screen',
  region: 'screens.plugins',
  label: 'My Plugin',
  metadata: { screenId: 'plugin-my_plugin' }
});

window.slopsmith.uiContributions.registerContribution({
  pluginId: 'my_plugin',
  contributionId: 'settings',
  surface: 'settings-panel',
  region: 'settings.plugins',
  label: 'My Plugin',
  metadata: { panelId: 'plugin-settings-my_plugin' }
});
```

Player and guided UX surfaces use the same command shape with surface-specific metadata:

```js
const ui = window.slopsmith.uiContributions;

ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'control-loop', surface: 'player-control', region: 'player-controls.secondary', label: 'Loop tool' });
ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'practice-panel', surface: 'player-panel', region: 'player.panels.right', label: 'Practice Panel', metadata: { panelId: 'practice-panel' } });
ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'fret-overlay', surface: 'player-overlay', region: 'player.overlays.highway', label: 'Fret Overlay', metadata: { layer: 'feedback', supportsCustomRenderer: true } });
ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'shortcut-toggle', surface: 'shortcut', region: 'shortcuts.player', label: 'Toggle My View', metadata: { key: 'm', scope: 'player', panelId: 'default' } });
ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'tour', surface: 'tour', region: 'tours.menu', label: 'My Plugin Tour', metadata: { tourId: 'my_plugin', requiresUserAction: true, screens: ['plugin-my_plugin'] } });
```

Contribution ids are unique per plugin across all surfaces. Host `inspect` and `listContributions` are prompt-free. Diagnostics redact settings values, selectors, DOM handles, local paths, callbacks, and plugin-private payloads.

## UI Navigation And Plugin Screens

Plugins that need a navigable screen can register with the specialized navigation host after their screen DOM/script is ready. `ui.contributions` still records placement; `uiNavigation` owns target validation, current-screen state, restore fallback, lifecycle, and migration diagnostics.

```js
const nav = window.slopsmith.uiNavigation;

nav.registerScreen({
  pluginId: 'my_plugin',
  screenId: 'plugin-my_plugin',
  label: 'My Plugin',
  availability: 'available',
  lifecyclePolicy: 'mounted-hidden',
  fallbackScreenId: 'home',
  openedBy: ['main'],
  compatibilityMode: 'native',
  logicalKey: 'my_plugin:screen:main'
});

nav.registerEntry({
  pluginId: 'my_plugin',
  entryId: 'main',
  label: 'My Plugin',
  targetScreenId: 'plugin-my_plugin',
  region: 'primary-nav.plugins',
  priority: 50,
  lifecyclePolicy: 'mounted-hidden',
  fallbackScreenId: 'home',
  compatibilityMode: 'native',
  logicalKey: 'my_plugin:navigation:main'
});
```

Open screens through `nav.navigate({ targetScreenId, requesterId })` when possible. Use `nav.restore({ fromScreenId })` to return to the previous safe screen; if that target is unavailable, the host uses the plugin fallback and then core home/library. `listEntries`, `listScreens`, and `inspect` are prompt-free and must not call plugin callbacks or mount UI.

## Specialized UI/UX Hosts

Use `window.slopsmith.uiSpecializedHosts.registerContribution(...)` when a UI contribution needs surface-specific behavior beyond placement. The specialized host delegates generic placement to `ui.contributions`, keeps `list`/`inspect` prompt-free, requires user action for tours/commands/library actions, and records only safe delegated outcomes for `jobs` or `privileged-capabilities` work.

Settings panels declare metadata and backup/import summaries without values:

```js
window.slopsmith.uiSpecializedHosts.registerContribution({
  pluginId: 'my_plugin',
  contributionId: 'settings',
  surface: 'settings-panel',
  label: 'My Plugin Settings',
  region: 'settings.plugins',
  metadata: {
    panelId: 'plugin-settings-my_plugin',
    redactionClass: 'sensitive',
    backup: { hasServerFiles: true, localStorageKeys: 2, schema: 'my_plugin.settings.v1' },
  },
});
```

Player controls, panels, and overlays use stable slots/layers plus accessibility policy metadata:

```js
const ui = window.slopsmith.uiSpecializedHosts;

ui.registerContribution({ pluginId: 'practice', contributionId: 'loop-control', surface: 'player-control', label: 'Loop Control', metadata: { slot: 'transport-right' } });
ui.registerContribution({ pluginId: 'practice', contributionId: 'practice-panel', surface: 'player-panel', label: 'Practice Panel', metadata: { panelId: 'practice-panel', focusPolicy: 'restore', closePolicy: 'escape' } });
ui.registerContribution({ pluginId: 'fretboard', contributionId: 'feedback-overlay', surface: 'player-overlay', label: 'Feedback Overlay', metadata: { layer: 'feedback', supportsCustomRenderer: true, requiresReducedMotion: true, supportsReducedMotion: true } });
```

Shortcuts and commands include scope/help metadata. Command execution that mutates plugins, files, downloads, conversion state, recordings, or subprocesses should delegate to `jobs` or `privileged-capabilities`:

```js
ui.registerContribution({ pluginId: 'my_plugin', contributionId: 'toggle-shortcut', surface: 'keyboard-shortcut', label: 'Toggle My View', metadata: { key: 'm', scope: 'player', panelId: 'default', help: 'Toggle My View' } });
ui.registerContribution({ pluginId: 'sloppak_converter', contributionId: 'convert-command', surface: 'command', label: 'Convert to Sloppak', metadata: { commandId: 'convert-to-sloppak', scope: 'library', delegated: { capability: 'jobs', command: 'enqueue', requiresUserAction: true } } });
```

Visualization providers, tours, and library actions keep renderer/action internals private while exposing picker, eligibility, and delegated outcome summaries:

```js
ui.registerContribution({ pluginId: 'highway_3d', contributionId: 'renderer', surface: 'visualization', label: '3D Highway', metadata: { supportsCustomRenderer: true, autoMatch: { arrangements: ['lead', 'rhythm', 'bass'] } } });
ui.registerContribution({ pluginId: 'tutorials', contributionId: 'intro-tour', surface: 'tour', label: 'Intro Tour', metadata: { targetId: 'player', closePolicy: 'escape' } });
ui.registerContribution({ pluginId: 'find_more', contributionId: 'download-action', surface: 'library-action', label: 'Find More', metadata: { slot: 'card-secondary', delegated: { capability: 'jobs', command: 'enqueue', requiresUserAction: true } } });
```

Native records supersede compatibility records with the same `logicalKey`. Use `recordBridgeHit(...)` for remaining legacy behavior so migration gates can distinguish expected transition paths from unexpected direct DOM or global use.

## Promoted Candidate Domains

Use `window.slopsmith.candidateDomains` or `window.slopsmith.capabilities.command(...)` for runtime state that is not just UI placement.

Practice providers register once, then start sessions from visible user actions. Background requesters can attach only to an already-active compatible session:

```js
const host = window.slopsmith.candidateDomains;
host.registerParticipant({ domain: 'practice-session', pluginId: 'practice', participantId: 'loop-trainer', role: 'provider', capabilities: ['loop', 'section-repeat'] });
await host.dispatch({ domain: 'practice-session', command: 'start', payload: { authorization: 'user-action', playbackSessionId: 'playback-1', requesterId: 'user', mode: 'loop' } });
```

Audio effect providers register by live route/logical key. Select, bypass, and restore are user-action boundaries; model, IR, preset, and node internals stay provider-owned:

```js
host.registerParticipant({ domain: 'audio-effects', pluginId: 'nam_tone', participantId: 'nam-main', role: 'provider', routeKey: 'main', logicalKey: 'main-route', sourceMode: 'native' });
await host.dispatch({ domain: 'audio-effects', command: 'select-chain', payload: { authorization: 'user-action', routeKey: 'main', providerId: 'nam-main', chainSummary: { preset: 'Lead' } } });
```

Recording providers keep media and saved-take references private. The host stores only consent, duration, non-persistent storage summaries, dependencies, and terminal outcomes:

```js
host.registerParticipant({ domain: 'recording', pluginId: 'studio', participantId: 'take-recorder', role: 'provider' });
await host.dispatch({ domain: 'recording', command: 'start', payload: { authorization: 'user-action', requesterId: 'user', purpose: 'practice-take' } });
```

Collaboration providers use session-scoped permissions. Remote intents are forwarded only when the action class is allowed for the current session, and permissions expire when the session ends:

```js
host.registerParticipant({ domain: 'collaboration', pluginId: 'multiplayer', participantId: 'room-provider', role: 'provider' });
const created = await host.dispatch({ domain: 'collaboration', command: 'create', payload: { authorization: 'user-action', requesterId: 'user', allowedActionClasses: ['playback.start'] } });
await host.dispatch({ domain: 'collaboration', command: 'forward-intent', payload: { sessionId: created.payload.session.sessionId, actionClass: 'playback.start', targetDomain: 'playback', command: 'start' } });
```

Record expected legacy paths with the stable bridge ids (`practice-session.legacy-playback-loop`, `audio-effects.legacy-nam-routing`, `recording.legacy-practice-take`, `collaboration.legacy-remote-control`, etc.). Unsupported or unexpected legacy paths should set `expected: false` or use `recordUnsupportedLegacy(...)` so removal gates stay honest.

## Jobs Provider And Requester

Plugins that run long-lived work should register as `jobs` providers and keep actual work private. The jobs host only stores safe summaries, provider ids, selected-provider choices, progress, terminal outcomes, and provider-declared recovery references.

```json
{
  "id": "sloppak_converter",
  "name": "Sloppak Converter",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "jobs": {
      "roles": ["provider", "observer"],
      "operations": ["job.enqueue", "job.status", "job.cancel", "job.retry", "job.recover"],
      "events": ["queued", "started", "progress", "completed", "failed", "cancelled"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "multi-provider",
      "safety": "privileged",
      "version": 1
    }
  }
}
```

Runtime registration supplies the redaction-safe provider summary and operation callbacks:

```js
window.slopsmith.jobs.registerProvider({
  providerId: 'sloppak_converter.jobs',
  pluginId: 'sloppak_converter',
  label: 'Sloppak Converter',
  jobTypes: ['psarc-to-sloppak'],
  actions: ['enqueue', 'inspect', 'cancel', 'retry', 'recover'],
  capacity: { maxRunning: 1, maxQueued: 20 },
  recoverySupport: { queued: true, running: false, paused: false },
  operationHandlers: {
    'job.enqueue': ({ job }) => startConversion(job),
    'job.cancel': ({ job }) => cancelConversion(job.jobId),
    'job.retry': ({ job }) => startConversion(job),
  },
});
```

Requesters enqueue privileged work only from a user action or matching approved continuation. Use safe labels and fingerprints rather than paths, filenames, URLs, command lines, or raw payloads.

```js
const result = await window.slopsmith.capabilities.dispatch({
  capability: 'jobs',
  command: 'enqueue',
  source: 'sloppak_converter',
  args: {
    jobType: 'psarc-to-sloppak',
    requester: 'sloppak_converter',
    authorization: 'user-action',
    target: { targetRef: 'song-target-abc123' },
    inputs: { safeFingerprint: 'input-fingerprint-abc123' },
    safeLabel: 'Convert selected song',
  },
});

if (result.outcome === 'user-action-required') {
  // Show an explicit button; do not start provider work in the background.
}
```

## Privileged Capability Participant

Plugins that provide backend route actions, plugin lifecycle work, media import/export, recording, external-service, or subprocess-backed flows should declare redaction-safe privileged metadata in the manifest and route actual long-running execution through `jobs` when appropriate.

```json
{
  "id": "media_tools",
  "name": "Media Tools",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "privileged_capabilities": [{
    "participantId": "media_tools.importer",
    "label": "Media Importer",
    "surface": "media-import-export",
    "roles": ["provider"],
    "operationClasses": ["media.import", "media.export"],
    "riskClasses": ["local-data"],
    "confirmationRequirement": "required",
    "availability": "available"
  }]
}
```

Fresh privileged work first requests or checks approval through the host. Use visible UI to collect approval; do not put raw paths, URLs, command lines, subprocess args, recordings, media blobs, handles, or provider-private payloads into the request.

```js
const api = window.slopsmith.capabilities;
const pending = await api.dispatch({
  capability: 'privileged-capabilities',
  command: 'request-confirmation',
  source: 'media_tools',
  args: {
    workflowId: 'media-tools-import-1',
    requesterId: 'media_tools',
    surface: 'media-import-export',
    operationClass: 'media.import',
    riskClass: 'local-data',
    targetSummary: 'Import selected media file',
    expectedEffects: 'Copies the selected file into managed Slopsmith storage.'
  }
});

if (pending.status === 'user-action-required') {
  // Render pending.payload.confirmation.prompt and call capture-approval only from the user's button press.
}
```

After approval, a long-running workflow should enqueue through `jobs` and link the resulting safe job reference back to the privileged operation:

```js
const authorized = await api.dispatch({
  capability: 'privileged-capabilities',
  command: 'check-approval-boundary',
  source: 'media_tools',
  args: {
    workflowId: 'media-tools-import-1',
    requesterId: 'media_tools',
    surface: 'media-import-export',
    operationClass: 'media.import',
    riskClass: 'local-data',
    authorization: 'user-action',
    targetSummary: 'Import selected media file'
  }
});

if (authorized.status === 'applied') {
  const job = await api.dispatch({
    capability: 'jobs',
    command: 'enqueue',
    source: 'media_tools',
    args: { jobType: 'media-import', requester: 'media_tools', authorization: 'user-action', safeLabel: 'Import selected media' }
  });
  await api.dispatch({
    capability: 'privileged-capabilities',
    command: 'link-job',
    source: 'media_tools',
    args: { operationId: authorized.payload.operation.operationId, jobId: job.payload && job.payload.job && job.payload.job.jobId, jobType: 'media-import' }
  });
}
```

During migration, legacy privileged surfaces can record diagnostics-only bridge hits with `record-bridge-hit`. Unsupported legacy behavior is allowed only when it is visible, user-triggered, and confirmed; background or unconfirmed attempts are blocked.

## Audio Mix Fader Provider

Existing plugins can keep using `window.slopsmith.audio.registerFader(spec)` while migrating. The compatibility bridge records the fader as an `audio-mix` participant. New bundled code should prefer a native participant declaration plus the audio-session helper once available in its integration point.

```json
{
  "id": "delay_fx",
  "name": "Delay FX",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "audio-mix": {
      "roles": ["provider"],
      "operations": ["fader.get-value", "fader.set-value"],
      "events": ["fader-value-changed", "fader-unavailable"],
      "mode": "active",
      "compatibility": "none",
      "safety": "safe",
      "version": 1
    }
  }
}
```

Native audio-mix fader providers should register a stable participant id and fader id, return the committed value from every set operation, and settle get/set operations within two seconds. The player mixer displays the committed value rather than the raw requested value. If the fader is temporarily unavailable, keep the participant registered with unavailable/disabled state so the mixer can render a disabled control and diagnostics can explain why it cannot be changed.

During migration, a plugin may still call `window.slopsmith.audio.registerFader(spec)`. Core maps that legacy fader into a compatibility-backed audio-mix participant and records bridge hits. If a native participant and a legacy fader represent the same logical source, the native participant owns the visible control and the legacy path is reported as compatibility-backed/overshadowed.

## Audio Input And Monitoring Requester

Plugins that need live instrument input should declare requester/observer intent and let the host expose redaction-safe source identity. Diagnostics must not contain raw device labels, stable hardware ids, or audio buffers.

```json
{
  "id": "note_detect",
  "name": "Note Detect",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "audio-input": {
      "roles": ["requester", "observer"],
      "requests": ["inspect", "list-sources", "select-source", "open-source", "close-source"],
      "observes": ["source-registered", "source-selected", "source-opened", "source-open-degraded", "source-closed", "permission-denied"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "requester-only",
      "safety": "sensitive",
      "version": 1
    },
    "audio-monitoring": {
      "roles": ["requester", "observer"],
      "requests": ["inspect", "list-providers", "select-provider", "start", "stop", "set-direct-monitor"],
      "observes": ["provider-registered", "provider-selected", "provider-selection-required", "monitoring-started", "monitoring-degraded", "monitoring-unavailable", "monitoring-failed", "monitoring-denied", "monitoring-stopped", "direct-monitor-changed"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "requester-only",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

Requesters should list or inspect sources before opening them. `inspect`, `list-sources`, and `select-source` are prompt-free and must not call provider enumeration or open live input. When a requester needs audio, it dispatches `open-source` with a `requesterId`, purpose, and required channel shape. Compatible requesters share one open session; each requester later dispatches `close-source`, and the provider is closed only after the last requester releases it.

```js
const api = window.slopsmith.capabilities;
await api.dispatch({ capability: 'audio-input', command: 'select-source', source: 'note_detect', payload: { logicalSourceKey: 'browser:instrument:primary' } });
const opened = await api.dispatch({
  capability: 'audio-input',
  command: 'open-source',
  source: 'note_detect',
  payload: { requesterId: 'note_detect', purpose: 'note-detection', requiredChannelShape: 'mono' },
});
// Keep provider-owned streams/nodes private. Diagnostics receive only opened.payload summaries.
await api.dispatch({ capability: 'audio-input', command: 'close-source', source: 'note_detect', payload: { requesterId: 'note_detect', openSessionId: opened.payload.openSessionId } });
```

Monitoring is a separate lifecycle layered on top of input readiness. A fresh live monitoring start must come from an explicit user action; background requesters can attach only when an already-active compatible session exists.

```js
const monitoring = await api.dispatch({
  capability: 'audio-monitoring',
  command: 'start',
  source: 'note_detect',
  payload: {
    requesterId: 'note_detect',
    authorization: 'user-action',
    requiredChannelShape: 'mono',
    directMonitorRequirement: 'muted'
  },
});

if (monitoring.outcome === 'user-action-required') {
  // Show your own UI affordance; do not trigger a device prompt in the background.
}

await api.dispatch({
  capability: 'audio-monitoring',
  command: 'stop',
  source: 'note_detect',
  payload: { requesterId: 'note_detect', monitoringId: monitoring.payload && monitoring.payload.monitoringId },
});
```

## Note Detection Provider And Consumer

Detector plugins should declare `note-detection` provider intent and keep raw audio, model handles, recordings, buffers, and per-frame detector state private. Core coordinates the safe control plane; the provider owns the detector implementation.

```json
{
  "id": "note_detect",
  "name": "Note Detect",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "note-detection": {
      "roles": ["provider", "observer"],
      "operations": ["detection.start", "detection.stop", "detection.status", "detection.attach-consumer", "detection.detach-consumer", "detection.get-calibration"],
      "events": ["provider-registered", "session-started", "session-degraded", "session-stopped", "judgment", "calibration-updated"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "multi-provider",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

Runtime registration supplies a redaction-safe provider summary and operation handlers. `inputRequirements` tells core when a fresh start must bind through `audio-input`; the provider receives only safe source/session references and must keep live handles private.

```js
window.slopsmith.noteDetection.registerProvider({
  providerId: 'note_detect.native',
  pluginId: 'note_detect',
  label: 'Note Detect',
  availability: 'available',
  inputRequirements: { requiredChannelShape: 'mono', purpose: 'note-detection' },
  calibration: { confidenceThreshold: 0.75 },
  operationHandlers: {
    'detection.start': ({ session, input }) => startDetector(session, input),
    'detection.stop': ({ session }) => stopDetector(session.sessionId),
    'detection.status': () => detectorStatus(),
    'detection.get-calibration': () => calibrationSummary(),
  },
});
```

Requesters and renderers should inspect first, then start only from a visible user action. Fresh live starts that need audio input must pass `authorization: "user-action"` on the same `note-detection.start` command. Background consumers may attach only to an already-active compatible session.

```js
const api = window.slopsmith.capabilities;

const started = await api.dispatch({
  capability: 'note-detection',
  command: 'start',
  source: 'practice_hud',
  payload: {
    requesterId: 'practice_hud',
    consumerId: 'practice_hud.main',
    authorization: 'user-action',
    requiredChannelShape: 'mono',
    detailLevel: 'aggregate-and-live-state',
  },
});

if (started.outcome === 'user-action-required') {
  // Show a button or menu item; do not open audio input from background code.
}

const attached = await api.dispatch({
  capability: 'note-detection',
  command: 'attach-consumer',
  source: 'practice_hud',
  payload: { requesterId: 'practice_hud', consumerId: 'practice_hud.sidebar' },
});

await api.dispatch({
  capability: 'note-detection',
  command: 'detach-consumer',
  source: 'practice_hud',
  payload: { consumerId: 'practice_hud.sidebar', sessionId: attached.payload && attached.payload.sessionId },
});
```

Providers publish live scoring through `record-judgment` with safe chart-note references. Diagnostics export only aggregate judgment/calibration/outcome summaries under `slopsmith.note_detection.diagnostics.v1`, capped at 100 KB; do not export per-note judgment lists, raw audio, device labels, file paths, live handles, secrets, or provider-private payloads.

## Audio Input Provider

Native input providers register redaction-safe source summaries with stable logical keys. Use `source.enumerate` only for an explicit user/provider discovery action; normal list/inspect/select flows should use already-registered summaries.

```json
{
  "id": "desktop_audio",
  "name": "Desktop Audio",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "audio-input": {
      "roles": ["provider", "observer"],
      "operations": ["source.enumerate", "source.open", "source.close"],
      "events": ["source-registered", "source-opened", "source-closed", "source-open-degraded", "permission-denied"],
      "mode": "active",
      "compatibility": "none",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

Provider source records should include `sourceId`, `providerId`, `logicalSourceKey`, `kind`, safe label or diagnostics pseudonym, availability, `channelSummary`, and supported operations/handlers. Do not put browser `MediaStream`, `AudioNode`, native handles, buffers, samples, waveform data, raw device labels, stable hardware ids, paths, or secrets in returned payloads; keep those in provider-private state.

## Audio Monitoring Provider

Native monitoring providers register a stable `logicalMonitoringKey` and keep actual audio streams, native handles, and device labels provider-private. The core host coordinates selected provider, requester sharing, direct-monitor policy, and diagnostics, but the provider owns the actual live monitor graph.

```json
{
  "id": "desktop_audio",
  "name": "Desktop Audio",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "audio-monitoring": {
      "roles": ["provider", "observer"],
      "operations": ["monitoring.start", "monitoring.stop", "monitoring.status", "monitoring.set-direct-monitor"],
      "events": ["provider-registered", "monitoring-started", "monitoring-stopped", "direct-monitor-changed"],
      "mode": "active",
      "compatibility": "none",
      "safety": "sensitive",
      "version": 1
    }
  }
}
```

Provider records should include `providerId`, `logicalMonitoringKey`, safe label or diagnostics pseudonym, `availability`, `sourceMode`, supported operations, `directMonitor` summary, and `latencySummary`. `monitoring.start` receives a redaction-safe `sourceRef`, `requesterId`, `requiredChannelShape`, `directMonitorPreference`, and optional `directMonitorRequirement`; it should return only status summaries such as active/degraded/denied/unavailable/failed. `monitoring.status` must be prompt-free and must not open audio input. `monitoring.set-direct-monitor` may apply the user's preference for active sessions; requester requirements must never mutate the user's stored preference.

## Stems Provider Behind Audio Session Coordination

The Stems plugin remains the provider/owner of actual stem playback state. `core.audio.session` coordinates dispatch, claims, overrides, orphan detection, and diagnostics, but it does not replace the provider.

```json
{
  "id": "stems",
  "name": "Stems",
  "standards": ["capability-pipelines.v1", "plugin-runtime-idempotent.v1"],
  "capabilities": {
    "stems": {
      "roles": ["owner", "provider"],
      "commands": ["mute", "restore", "inspect"],
      "operations": ["stem.get-state", "stem.apply-automation", "stem.restore-automation"],
      "events": ["owner-available", "automation-applied", "automation-restored", "automation-overridden", "claim-orphaned"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "exclusive-owner",
      "safety": "safe",
      "version": 1
    }
  }
}
```

## Playback Requester And Observer

Plugins that need to inspect or coordinate song transport should declare `playback` requester/observer intent and use the capability dispatch surface instead of wrapping `window.playSong` or scraping the `<audio>` element. Raw media handles stay private to core; diagnostics expose only pseudonymous targets, sanitized timing, route, loop, requester, observer, and recent outcome summaries.

```json
{
  "id": "practice_hud",
  "name": "Practice HUD",
  "standards": ["capability-pipelines.v1"],
  "capabilities": {
    "playback": {
      "roles": ["requester", "observer"],
      "requests": ["inspect", "pause", "resume", "seek", "set-loop", "clear-loop"],
      "observes": ["ready", "started", "paused", "resumed", "seeking", "seeked", "stopped", "loop-set", "loop-cleared"],
      "mode": "active",
      "compatibility": "shim-allowed",
      "ownership": "requester-only",
      "safety": "safe",
      "version": 1
    }
  }
}
```

Fresh audible starts require a user action. Background plugins should call `inspect` first and attach to an existing compatible session; if a plugin needs to offer a play/start action, wire it to a visible user gesture and pass `authorization: "user-action"`.

```js
const api = window.slopsmith.capabilities;

const state = await api.dispatch({
  capability: 'playback',
  command: 'inspect',
  requester: 'practice_hud',
  args: { requesterId: 'practice_hud' },
});

if (state.status !== 'idle') {
  await api.dispatch({
    capability: 'playback',
    command: 'seek',
    requester: 'practice_hud',
    args: { requesterId: 'practice_hud', time: 42.0, reason: 'practice segment jump' },
  });
}
```

During migration, legacy uses of `window.playSong`, `song:*` events, `window.slopsmith.seek`, and loop helpers remain available and are recorded as playback bridge hits. Treat bridge hits as migration telemetry: native capability requests should eventually cover normal plugin workflows so unexpected legacy hits disappear from diagnostics.

## Future Expansion Domains

Some domain names are reserved for expected future contracts, but they are not registered in the runtime graph yet. For example, `ui.player-panels` is documented as a likely panel-host surface, but Slopsmith does not currently expose a capability command for panel contributions. See [capability-roadmap.md](capability-roadmap.md) for the PR1 domain set and deferred-domain checklist.

Plugins should not declare future expansion domains until the corresponding host workflow ships. For current integrations, prefer active domains such as `library`, `playback`, `audio-mix`, `audio-input`, `audio-monitoring`, or `stems` intent matching the recipes above.

Invalid capability metadata is excluded from the capability graph, but legacy manifest fields still load through their existing app paths. The `library` workflow is native in PR1 and does not use compatibility shim metadata. Unsupported `capability-pipelines` versions are reported as incompatible and their runtime handlers must not execute.
