# Contract: Specialized UI/UX Hosts

This contract describes the browser-facing capability host for settings panels, player controls, player panels, player overlays, keyboard shortcuts, command UX, visualization UX, guided tours, and library actions. It is layered over `ui.contributions` for placement records and over `ui.navigation` for current-screen context.

## Domains

The host exposes active capability owners for these domains:

- `settings`
- `ui.player-controls`
- `ui.player-panels`
- `ui.player-overlays`
- `keyboard-shortcuts`
- `commands`
- `visualization`
- `tours`
- `ui.library-actions`

Exact runtime names may be aligned with existing roadmap names during implementation, but each activated domain must have one owner, prompt-free `list`/`inspect`, bridge accounting, migration gates, and diagnostics.

## Common Commands

All included domains support these command shapes unless a surface explicitly narrows them.

### `register`

Registers or updates one contribution.

**Request**:

```json
{
  "id": "plugin_scoped_id",
  "plugin_id": "plugin_id",
  "surface": "player-control",
  "logical_key": "optional-stable-key",
  "label": "Safe Label",
  "placement": { "region": "primary", "priority": 100 },
  "lifecycle": { "policy": "hide" },
  "availability": { "state": "available" },
  "compatibility": "native",
  "accessibility": {
    "accessible_name": "Safe Label",
    "focus_policy": "restore-on-close",
    "close_policy": "escape-closes",
    "reduced_motion": "static-alternative"
  },
  "surface_data": {}
}
```

**Response**:

```json
{
  "ok": true,
  "status": "registered",
  "id": "plugin_scoped_id",
  "surface": "player-control",
  "diagnostic_reason": null
}
```

**Validation**:
- `id`, `plugin_id`, `surface`, and safe display metadata are required.
- `id` must be unique per plugin across all included specialized surfaces.
- Raw selectors, callback bodies, live handles, arbitrary plugin payloads, private URLs, local paths, user text, and settings values are rejected or summarized.
- Re-registering the same identity updates the existing record.

### `unregister`

Removes or deactivates one native contribution while preserving bounded diagnostic history.

**Request**:

```json
{ "id": "plugin_scoped_id", "plugin_id": "plugin_id" }
```

**Response**:

```json
{ "ok": true, "status": "unregistered" }
```

### `set-enabled`

Enables or disables a contribution without deleting its diagnostic state.

**Request**:

```json
{
  "id": "plugin_scoped_id",
  "plugin_id": "plugin_id",
  "enabled": false,
  "reason": "user-disabled"
}
```

**Response**:

```json
{ "ok": true, "status": "disabled" }
```

### `list`

Returns compact prompt-free state for one domain or all included domains.

**Request**:

```json
{ "surface": "player-control", "include_disabled": true }
```

**Response**:

```json
{
  "ok": true,
  "items": [
    {
      "id": "plugin_scoped_id",
      "plugin_id": "plugin_id",
      "surface": "player-control",
      "label": "Safe Label",
      "status": "active",
      "compatibility": "native"
    }
  ]
}
```

### `inspect`

Returns redaction-safe detail for support and tests without activating UI.

**Request**:

```json
{ "surface": "all", "include_recent_outcomes": true }
```

**Response**:

```json
{
  "ok": true,
  "schema": "slopsmith.specialized_ui_hosts.inspect.v1",
  "surfaces": {},
  "conflicts": [],
  "bridges": [],
  "migration_gates": [],
  "recent_outcomes": []
}
```

### `record-bridge-hit`

Records known legacy behavior without granting native ownership.

**Request**:

```json
{
  "surface": "visualization",
  "plugin_id": "highway_3d",
  "legacy_surface": "window.slopsmithViz_*",
  "logical_key": "highway_3d",
  "reason": "legacy-provider-global"
}
```

**Response**:

```json
{ "ok": true, "status": "recorded" }
```

### `migration-gates`

Returns removal readiness per surface.

**Response**:

```json
{
  "ok": true,
  "schema": "slopsmith.specialized_ui_hosts.gates.v1",
  "gates": [
    {
      "surface": "settings-panel",
      "status": "blocked",
      "native_coverage": 2,
      "unexpected_bridge_hits": 1,
      "blockers": ["unexpected-legacy-hit"]
    }
  ]
}
```

### `snapshot-diagnostics`

Returns the bounded diagnostics payload also contributed to the browser diagnostics namespace.

**Response**:

```json
{
  "schema": "slopsmith.specialized_ui_hosts.diagnostics.v1",
  "surfaces": {},
  "bridges": [],
  "migration_gates": [],
  "recent_outcomes": [],
  "notes": [],
  "limits": { "max_bytes": 100000, "trimmed": false }
}
```

## Surface-Specific Data

### Settings Panel `surface_data`

```json
{
  "panel_id": "plugin-settings",
  "region": "plugin-panels",
  "backup_import_summary": {
    "server_files_declared": true,
    "browser_storage": "plugin-prefixed-localStorage"
  },
  "redaction_class": "settings-metadata-only"
}
```

The host must not read, validate, export, import, or mutate settings values.

### Player Control `surface_data`

```json
{
  "control_id": "transpose-toggle",
  "region": "player-control-bar",
  "command_intent": "toggle-ui-state",
  "visibility_conditions": ["player-visible"]
}
```

### Player Panel `surface_data`

```json
{
  "panel_id": "split-view",
  "slot": "side-panel",
  "focus_policy": "restore-on-close",
  "teardown_policy": "hide"
}
```

### Player Overlay `surface_data`

```json
{
  "overlay_id": "fretboard-overlay",
  "anchor": "highway",
  "layer_intent": "informational",
  "hit_testing": "pass-through",
  "renderer_compatibility": "default-and-overlay-capable-renderers"
}
```

### Keyboard Shortcut `surface_data`

```json
{
  "shortcut_id": "toggle-panel",
  "key_summary": "KeyP",
  "scope": "player",
  "active_context": "active-panel",
  "help_label": "Toggle panel"
}
```

### Command Entry `surface_data`

```json
{
  "command_id": "convert-song",
  "applicability": "selected-library-song",
  "user_action_required": true,
  "delegated_capability": "jobs"
}
```

The host records dispatch intent and safe outcomes. Privileged or long-running work is delegated to the owning capability host.

### Visualization `surface_data`

```json
{
  "provider_id": "highway_3d",
  "manual_eligibility": true,
  "auto_match_summary": "guitar-or-bass-arrangements",
  "contexts": ["main-player", "player-panel"],
  "fallback": "built-in-2d"
}
```

Provider internals, canvas handles, callbacks, and renderer objects are not exposed in diagnostics.

### Tour `surface_data`

```json
{
  "tour_id": "settings-tour",
  "eligibility": "settings-screen-visible",
  "target_availability": "all-required-targets-present",
  "user_action_required": true,
  "cleanup_policy": "stop-on-navigation"
}
```

Tours never start automatically from registration, app load, screen entry, eligibility, or plugin hydration.

### Library Action `surface_data`

```json
{
  "action_id": "open-in-tool",
  "applicability": "visible-library-song-row",
  "placement": "song-row-actions",
  "user_action_required": true,
  "delegated_capability": "privileged-capabilities"
}
```

## Outcome Categories

Common safe outcomes:

- `registered`
- `updated`
- `active`
- `visible`
- `hidden`
- `disabled`
- `degraded`
- `superseded`
- `conflict`
- `unavailable`
- `denied`
- `stale`
- `delegated`
- `cancelled`
- `failed`
- `unsupported`

## Accessibility Requirements

Hosted interactive surfaces must declare or derive:

- Accessible name or safe label summary
- Keyboard focus target and restore behavior when focus moves
- Escape/close behavior for transient UI
- Reduced-motion-safe behavior for tours and animated overlays

Missing accessibility metadata degrades or blocks activation depending on surface risk, and must be reflected in diagnostics with safe reasons.

## Diagnostics Redaction

Diagnostics must exclude:

- Settings values and secrets
- User-entered text
- Local paths and raw song filenames
- Raw selectors beyond safe ids
- URLs with private data
- Callback details and executable code
- Live DOM, canvas, media, or renderer handles
- Media buffers, recordings, waveforms, samples
- Arbitrary plugin-private payloads

## Compatibility Bridges

Covered legacy surfaces include:

- Manifest settings fields and settings panels
- Direct player-control DOM edits and popover globals
- Player panel globals and panel-local shortcuts
- Overlay canvases, highway visibility listeners, and z-index management
- `window.registerShortcut` and panel-scoped shortcut helpers
- Command/help panel globals
- `type: "visualization"` and `window.slopsmithViz_*`
- Tour registration globals and target selectors
- Library card/button injection points

Compatibility records remain diagnostics-only when superseded by native records.
