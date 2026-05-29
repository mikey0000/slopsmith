# Legacy Inventory: Audio Graph/Session

**Feature**: [spec.md](spec.md)
**Domain host boundary**: Core-owned Audio Session Host Boundary per active player/song

## Summary

| Category | Count | Notes |
|----------|-------|-------|
| Added | 0 | The spec does not add new legacy-only surfaces. |
| Removed | 0 | Removal is not in scope for the specification step. |
| Migrated | 0 | Migration evidence will be recorded during implementation. |
| Contained | 6 | Existing audio surfaces are covered by compatibility bridges or the host boundary. |
| Remaining | 2 | Adjacent domain work is intentionally deferred with follow-up gates. |

## Added Legacy Surfaces

| Surface | Type | Why added | Sunset gate | Owner |
|---------|------|-----------|-------------|-------|
| None | N/A | No new legacy-only integration points are permitted by this spec. | N/A | N/A |

## Removed Legacy Surfaces

| Surface | Type | Adoption gate evidence | Removal notes |
|---------|------|------------------------|---------------|
| None | N/A | Removal requires bundled migration, external usage review, migration notes, and warning/diagnostics window. | N/A |

## Migrated Legacy Surfaces

| Surface | Type | Replacement path | Bundled consumers migrated | Evidence |
|---------|------|------------------|----------------------------|----------|
| None yet | N/A | Migration is deferred to implementation planning. | N/A | N/A |

## Contained Legacy Surfaces

| Surface | Type | Compatibility bridge | Diagnostics emitted | Deprecation state |
|---------|------|----------------------|---------------------|-------------------|
| Existing plugin fader registration | global registry / plugin registration | Bridge into `audio-mix` participant inspection and fader ownership. | Domain, participant, bridge usage, and outcome. | Supported compatibility; blocked for new bundled-only patterns once replacement exists. |
| Existing stem mute/restore state | plugin-owned state / private coupling risk | Bridge into `stems` owner requests and automation claims. | Owner, requester, manual override, no-owner/no-handler, and outcome. | Supported compatibility during migration; deprecated for private state mutation. |
| NAM/Stems ducking coordination | plugin-specific handshake / private state access risk | Bridge requesters to stem owner commands without direct private mutation. | Requester, owner, bridge usage, overridden/failed outcomes. | Deprecated for new bundled code once domain path exists. |
| Shared analyser or audio-session read access | singleton/global read path | Bridge into read-only `audio-mix` or audio-session inspection. | Participant, source identity, bridge usage, unavailable/conflict state, and failed outcome. | Supported compatibility until native consumers migrate. |
| Input source/channel selection behavior | global/browser state / plugin-local state | Bridge into `audio-input` source identity and availability state. | Source identity summary, permission/availability, bridge usage, outcome. | Supported compatibility with redaction. |
| Monitoring lifecycle handshake | plugin-specific lifecycle / direct start-stop coupling | Bridge into `audio-monitoring` start/stop/inspect outcomes. | Participant, permission/availability, bridge usage, denied/failed outcomes. | Supported compatibility with redaction and user-visible consent. |

## Remaining Legacy Surfaces

| Surface | Type | Reason remaining | Owner | Risk | Follow-up gate |
|---------|------|------------------|-------|------|----------------|
| Playback transport globals and wrapper behavior | global functions / wrapper chains | Out of scope; playback owns play, pause, seek, loop, speed, and media lifecycle commands. | Future playback/transport slice | Audio work could accidentally absorb transport behavior. | Playback slice must inventory transport surfaces before promotion. |
| Note detection scoring and per-panel detector binding | plugin state / scorer lifecycle | Out of scope; this slice only defines source identity and monitoring facts needed later. | Future note-detection slice | Detector work could inherit single-global audio assumptions. | Note-detection slice must consume audio-input identity rather than redefining it. |

## No-Net-Increase Decision

- Added legacy-only surfaces: 0
- Removed or migrated surfaces: 0
- Contained surfaces with bridge diagnostics: 6
- Remaining surfaces with follow-up gate: 2

Decision: PASS

Rationale: The specification forbids new legacy-only audio integration points, contains known existing audio surfaces behind compatibility bridges or the host boundary, and defers adjacent playback/note-detection surfaces with explicit owners and gates.
