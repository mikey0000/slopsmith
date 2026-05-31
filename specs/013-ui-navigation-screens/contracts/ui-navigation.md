# Contract: UI Navigation And Plugin Screens

## Domains

The host registers active browser capability domains for navigation and plugin screens.

```json
{
  "domains": [
    {
      "domain": "ui.navigation",
      "owner": "core.ui.navigation",
      "commands": [
        "register-entry",
        "unregister-entry",
        "list-entries",
        "inspect",
        "navigate",
        "restore",
        "set-entry-enabled",
        "record-bridge-hit",
        "migration-gates"
      ]
    },
    {
      "domain": "ui.plugin-screens",
      "owner": "core.ui.navigation",
      "commands": [
        "register-screen",
        "unregister-screen",
        "list-screens",
        "inspect",
        "set-screen-enabled",
        "record-lifecycle",
        "record-bridge-hit",
        "migration-gates"
      ]
    }
  ]
}
```

The host delegates shared contribution placement and common compatibility contribution records to `ui.contributions` for surfaces `navigation` and `plugin-screen`. These specialized domains own current-screen state, target validation, navigation transitions, restore fallback, screen lifecycle policy, and removal gates.

## Common Rules

- `list-*`, `inspect`, and `migration-gates` are prompt-free and side-effect-free.
- Inspection must not open screens, mount plugin UI, change current screen, start tours, mutate settings, or call plugin callbacks.
- Browser URL routing, direct deep-link loading, and external route synchronization are out of scope.
- All payloads and diagnostics contain safe ids and summaries only.
- Callback references and DOM handles may be held privately in memory by the host or app integration, but are never exported.

## Navigation Entry Payload

`ui.navigation/register-entry` accepts:

```json
{
  "pluginId": "example_plugin",
  "entryId": "main",
  "label": "Example",
  "targetScreenId": "plugin-example_plugin",
  "region": "primary-nav.plugins",
  "priority": 50,
  "before": [],
  "after": [],
  "visibilityPolicy": "available",
  "lifecyclePolicy": "screen-default",
  "fallbackScreenId": "home",
  "compatibilityMode": "native",
  "logicalKey": "example_plugin:navigation:main"
}
```

Required fields: `pluginId`, `entryId`, `label` or safe icon summary, `targetScreenId`, `region`, and `compatibilityMode`.

Response:

```json
{
  "ok": true,
  "status": "registered",
  "pluginId": "example_plugin",
  "entryId": "main",
  "targetScreenId": "plugin-example_plugin",
  "lifecycleState": "registered",
  "safeReason": null
}
```

Failure statuses include `validation-failed`, `duplicate`, `unsupported-region`, `unavailable-target`, `incompatible`, and `degraded`.

## Plugin Screen Payload

`ui.plugin-screens/register-screen` accepts:

```json
{
  "pluginId": "example_plugin",
  "screenId": "plugin-example_plugin",
  "label": "Example",
  "availability": "available",
  "lifecyclePolicy": "mounted-hidden",
  "fallbackScreenId": "home",
  "openedBy": ["main"],
  "compatibilityMode": "native",
  "logicalKey": "example_plugin:screen:main"
}
```

Rules:
- Native screens must declare lifecycle policy.
- Legacy or unspecified screens default to `mounted-hidden`.
- A disabled, unavailable, incompatible, duplicate-owned, failed, or policy-blocked screen cannot become active.
- Duplicate ownership of the same plugin screen target produces deterministic native/compatibility supersession or degraded/blocked outcomes.

## Navigation Commands

### `list-entries`

Request:

```json
{
  "pluginId": "optional",
  "region": "optional",
  "includeCompatibility": true
}
```

Returns ordered, safe navigation summaries. It does not mount or open screens.

### `navigate`

Request:

```json
{
  "targetScreenId": "plugin-example_plugin",
  "requesterId": "user",
  "source": "nav-entry",
  "entryId": "example_plugin:main"
}
```

Rules:
- Target must be a registered plugin screen, known core screen, or compatibility-backed legacy screen.
- Unknown targets return `unavailable-target` and do not change current screen.
- Successful navigation updates current-screen state, records a transition, and asks app integration to open the screen.

Response:

```json
{
  "ok": true,
  "status": "completed",
  "transition": {
    "fromScreenId": "home",
    "toScreenId": "plugin-example_plugin",
    "resolvedScreenId": "plugin-example_plugin"
  },
  "currentScreen": {
    "activeScreenId": "plugin-example_plugin",
    "ownerId": "example_plugin",
    "lifecycleState": "visible"
  }
}
```

### `restore`

Request:

```json
{
  "requesterId": "user",
  "fromScreenId": "plugin-example_plugin"
}
```

Rules:
- Restore returns to the previous safe screen when available.
- If previous target is unavailable, use a plugin-declared fallback when available.
- If no valid fallback exists, resolve to core library/home.

### `inspect`

Request:

```json
{
  "targetScreenId": "optional",
  "entryId": "optional",
  "current": true
}
```

Returns safe state for the requested entry, target, current screen, or whole navigation host.

## Plugin Screen Commands

### `list-screens`

Request:

```json
{
  "pluginId": "optional",
  "includeCompatibility": true
}
```

Returns redaction-safe plugin screen summaries.

### `record-lifecycle`

Request:

```json
{
  "screenId": "plugin-example_plugin",
  "pluginId": "example_plugin",
  "state": "visible",
  "reason": "screen-entered"
}
```

Allowed states: `registered`, `pending`, `active`, `visible`, `hidden`, `disabled`, `degraded`, `failed`, `stale`, `superseded`, `unmounted`.

Rules:
- Lifecycle updates must be idempotent for repeated plugin hydration.
- Leaving a screen applies the declared lifecycle policy.
- `mounted-hidden` hides inactive screens and retains state; teardown policies unmount on exit.

## Compatibility Bridges

Known bridge ids include:

- `ui.navigation.legacy-manifest-nav`
- `ui.navigation.legacy-show-screen`
- `ui.navigation.legacy-screen-global`
- `ui.navigation.unsupported-target`
- `ui.plugin-screens.legacy-manifest-screen`
- `ui.plugin-screens.legacy-screen-html`
- `ui.plugin-screens.legacy-screen-wrapper`
- `ui.plugin-screens.unsupported-target`

Bridge hits are diagnostics-only. They never grant native screen ownership, bypass validation, or silently override native policy.

`record-bridge-hit` request:

```json
{
  "bridgeId": "ui.navigation.legacy-manifest-nav",
  "pluginId": "example_plugin",
  "legacySurface": "plugin.nav",
  "targetScreenId": "plugin-example_plugin",
  "logicalKey": "example_plugin:navigation:main",
  "status": "used",
  "safeReason": "Manifest nav translated during migration"
}
```

Allowed statuses: `expected`, `used`, `superseded`, `unsupported`, `blocked`.

## Migration Gates

`migration-gates` returns:

```json
{
  "schema": "slopsmith.ui_navigation.gates.v1",
  "gates": [
    {
      "gateId": "legacy-manifest-nav",
      "surface": "navigation",
      "status": "blocked",
      "nativeCoverage": "partial",
      "unexpectedHits": 1,
      "duplicateOwnershipRisk": false,
      "unsupportedLegacy": false,
      "safeReason": "Compatibility-backed nav still active"
    }
  ]
}
```

A gate is `ready` only when native coverage exists, unexpected bridge hits are absent during normal smoke, duplicate ownership risk is absent, and unsupported legacy behavior is absent.

## Diagnostics Snapshot

Diagnostics schema: `slopsmith.ui_navigation.diagnostics.v1`.

```json
{
  "schema": "slopsmith.ui_navigation.diagnostics.v1",
  "currentScreen": {},
  "navigationEntries": [],
  "pluginScreens": [],
  "recentTransitions": [],
  "compatibilityBridges": [],
  "migrationGates": [],
  "recentOutcomes": [],
  "limits": {
    "snapshotBudgetBytes": 65536,
    "recentCriticalRetained": 5
  },
  "notes": []
}
```

Diagnostics must exclude user-entered values, local paths, raw selectors beyond safe identifiers, browser URL/deep-link payloads, executable callback details, live UI handles, arbitrary plugin payloads, and plugin-private state.
