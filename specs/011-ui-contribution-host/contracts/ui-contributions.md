# Contract: UI Contribution Host

## Capability Domain

The host registers one active browser capability domain.

```json
{
  "domain": "ui.contributions",
  "owner": "core",
  "commands": [
    "register-contribution",
    "unregister-contribution",
    "list-contributions",
    "inspect",
    "set-contribution-enabled",
    "record-bridge-hit"
  ],
  "events": [
    "ui-contributions:registered",
    "ui-contributions:updated",
    "ui-contributions:unregistered",
    "ui-contributions:mounted",
    "ui-contributions:visible",
    "ui-contributions:hidden",
    "ui-contributions:degraded",
    "ui-contributions:disabled",
    "ui-contributions:conflict",
    "ui-contributions:bridge-hit",
    "ui-contributions:diagnostics-trimmed"
  ]
}
```

Commands must be prompt-free and complete within the capability runtime handler timeout budget for normal local plugin counts.

## Contribution Payload

`register-contribution` accepts the common payload below plus surface-specific metadata.

```json
{
  "pluginId": "example_plugin",
  "contributionId": "player-loop-toggle",
  "surface": "player-control",
  "region": "player-controls.secondary",
  "label": "Loop toggle",
  "priority": 50,
  "before": [],
  "after": [],
  "logicalKey": "example_plugin:player-control:loop-toggle",
  "lifecycle": {
    "mount": "host-calls-callback",
    "visibility": "screen-and-player-state",
    "teardown": "required"
  },
  "metadata": {
    "kind": "button"
  }
}
```

Required fields are `pluginId`, `contributionId`, `surface`, and `region`. The host stores callback references only in memory and never exports callback bodies, DOM handles, settings values, local paths, selectors that reveal local paths, or arbitrary plugin-private payloads in diagnostics.

## Surface Metadata

### `navigation`

```json
{
  "surface": "navigation",
  "region": "primary-nav.plugins",
  "metadata": {
    "screen": "plugin-example_plugin",
    "label": "Example",
    "icon": "plugin"
  }
}
```

Legacy manifest `nav` entries bridge to this surface.

### `plugin-screen`

```json
{
  "surface": "plugin-screen",
  "region": "screens.plugins",
  "metadata": {
    "screenId": "plugin-example_plugin",
    "source": "screen.html",
    "focusPolicy": "screen-active"
  }
}
```

Legacy manifest `screen` entries bridge to this surface.

### `settings-panel`

```json
{
  "surface": "settings-panel",
  "region": "settings.plugins",
  "metadata": {
    "panelId": "example_plugin-settings",
    "label": "Example",
    "source": "settings.html"
  }
}
```

This surface is placement metadata only. Settings values, validation, persistence, export/import, and migrations are not part of this contract.

### `player-control`

```json
{
  "surface": "player-control",
  "region": "player-controls.primary",
  "metadata": {
    "kind": "button",
    "label": "Do thing",
    "group": "transport"
  }
}
```

Conflicts in mutually exclusive groups are resolved by policy priority and stable tie-break.

### `player-panel`

```json
{
  "surface": "player-panel",
  "region": "player.panels.right",
  "metadata": {
    "panelId": "example_plugin-panel",
    "focusPolicy": "panel-active",
    "visibility": "player-screen"
  }
}
```

Panel contributions must clean up registered shortcuts and DOM state when unmounted.

### `player-overlay`

```json
{
  "surface": "player-overlay",
  "region": "player.overlays.highway",
  "metadata": {
    "layer": "feedback",
    "visibility": "highway-visible",
    "supportsCustomRenderer": false
  }
}
```

Overlay contributions must declare layer intent and respect current screen/highway visibility. Arbitrary direct canvas/DOM mutation outside known entry points is not managed by this contract.

### `shortcut`

```json
{
  "surface": "shortcut",
  "region": "shortcuts.player",
  "metadata": {
    "key": "k",
    "scope": "player",
    "description": "Toggle example",
    "panelId": "default"
  }
}
```

Legacy `window.registerShortcut`, `window.unregisterShortcut`, `window.createShortcutPanel`, and `window.setActiveShortcutPanel` are bridged when they are the explicit entry points used.

### `tour`

```json
{
  "surface": "tour",
  "region": "tours.menu",
  "metadata": {
    "tourId": "example_plugin-tour",
    "screens": ["player"],
    "requiresUserAction": true,
    "stepSource": "tour.json"
  }
}
```

Tours may be listed, hidden, marked eligible, or loaded by the host. Starting a tour requires explicit user action such as selecting the tour menu item or clicking a tour prompt/button.

## Commands

### `register-contribution`

Registers or updates a contribution.

**Request**: Contribution payload.

**Response**:

```json
{
  "ok": true,
  "status": "registered",
  "pluginId": "example_plugin",
  "contributionId": "player-loop-toggle",
  "surface": "player-control",
  "region": "player-controls.secondary",
  "lifecycleState": "registered",
  "diagnosticReason": null
}
```

Failures return `ok: false` with `status` such as `invalid`, `duplicate`, `unsupported-surface`, `unsupported-region`, or `failed`.

### `unregister-contribution`

Unregisters and tears down one contribution.

```json
{
  "pluginId": "example_plugin",
  "contributionId": "player-loop-toggle"
}
```

Response includes final `lifecycleState` and a safe teardown outcome.

### `list-contributions`

Lists redaction-safe contribution summaries. Supports optional filters.

```json
{
  "surface": "shortcut",
  "pluginId": "example_plugin",
  "status": "visible"
}
```

Response:

```json
{
  "schema": "slopsmith.ui_contributions.list.v1",
  "contributions": []
}
```

### `inspect`

Returns one redaction-safe contribution, region, surface, or full snapshot summary. It must not return callback bodies, DOM nodes, settings values, secrets, local paths, or arbitrary plugin-private payloads.

```json
{
  "pluginId": "example_plugin",
  "contributionId": "player-loop-toggle"
}
```

### `set-contribution-enabled`

Stores the host-side enabled/disabled state for a contribution. The host may use `localStorage` when available and falls back to memory for the current session.

```json
{
  "pluginId": "example_plugin",
  "contributionId": "player-loop-toggle",
  "enabled": false,
  "reason": "user-disabled"
}
```

### `record-bridge-hit`

Records use of a known compatibility bridge without granting arbitrary new UI management.

```json
{
  "bridgeId": "example_plugin:manifest-nav",
  "pluginId": "example_plugin",
  "surface": "navigation",
  "legacySurface": "plugin.json.nav"
}
```

Unknown bridge ids are recorded as unsupported diagnostics only when safe attribution is possible.

## Conflict Resolution

For each conflict group, the host chooses one active contribution:

1. Highest policy priority wins.
2. If priority ties, explicit order constraints are applied when acyclic.
3. Remaining ties resolve by stable `pluginId + contributionId` sort.
4. Lower-priority conflicts become `degraded` or `disabled` and appear in diagnostics.
5. Conflicts must not create duplicate visible UI after repeated plugin hydration.

## Diagnostics Snapshot

The host exports a bounded snapshot.

```json
{
  "schema": "slopsmith.ui_contributions.diagnostics.v1",
  "limits": { "maxBytes": 65536, "trimmed": false },
  "surfaces": [],
  "contributions": [],
  "conflicts": [],
  "bridges": [],
  "recentOutcomes": [],
  "notes": []
}
```

Retention requirements:
- Keep current contribution summaries.
- Keep active conflicts and degraded losers.
- Keep active and used compatibility bridges.
- Keep at least five critical recent outcomes.
- Trim older non-critical records first.

## Legacy Bridge Scope

Managed compatibility bridges cover known surfaces and explicit entry points only:
- Plugin manifest `nav`.
- Plugin manifest `screen`.
- Plugin manifest `settings` / `settings.html` placement metadata.
- Existing shortcut globals.
- Existing tour registration/start/listing flow.
- Existing core-owned player control/panel/overlay hooks that are migrated in this slice.

Arbitrary direct DOM/canvas mutation by plugin scripts may be reported as unsupported diagnostics when safely observable, but it is not treated as a managed contribution and is not required to be mounted, hidden, focused, ordered, or torn down by the host.
