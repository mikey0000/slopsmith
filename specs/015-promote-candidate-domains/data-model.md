# Data Model: Promote Candidate Domains

## Domain Participant

Represents one core or plugin participant in a promoted domain.

**Fields**:
- `domain`: one of `practice-session`, `audio-effects`, `recording`, `collaboration`
- `pluginId` or `ownerId`: safe owner identifier
- `participantId`: stable id unique per owner and domain
- `logicalKey`: optional key used for native-over-compatibility supersession
- `role`: `provider`, `requester`, or `observer`
- `sourceMode`: `native` or `compatibility`
- `label`: safe display label or null
- `availability`: `available`, `unavailable`, `degraded`, `disabled`, or `unknown`
- `enabled`: boolean
- `priority`: numeric priority for deterministic conflict resolution
- `capabilities`: bounded list of supported command or event classes
- `dependencies`: safe summaries of adjacent domain requirements
- `lifecycle`: current participant lifecycle state
- `lastOutcome`: latest safe outcome summary or null
- `supersededBy`: native participant id when compatibility-backed state is hidden from visible dispatch

**Validation Rules**:
- `domain`, owner id, participant id, and role are required.
- Participant id must be stable and safe for diagnostics; callback details and handles are forbidden.
- Re-registering the same `(domain, owner, participantId)` updates the existing record.
- A native participant with the same logical key supersedes a compatibility-backed participant for visible state and dispatch.
- Disabled or unavailable participants remain inspectable but cannot own fresh mutable work.

## Practice Session

Represents the active structured practice workflow for a playback session.

**Fields**:
- `sessionId`: stable runtime id for the current practice session
- `playbackSessionId`: safe association with the active playback session
- `target`: safe target summary such as current arrangement, section, loop, or exercise key
- `mode`: safe practice mode label or enum
- `goals`: bounded safe goal summaries
- `state`: `idle`, `starting`, `active`, `paused`, `degraded`, `ending`, `ended`, or `failed`
- `providerId`: active practice provider or null
- `requesters`: requester summaries attached to the session
- `observers`: observer summaries attached to the session
- `progressSummary`: aggregate progress only
- `dependencyStatus`: playback, note-detection, UI, or jobs availability summaries
- `recentOutcomes`: bounded safe outcomes

**Relationships**:
- Has one playback session association.
- May depend on playback, note-detection, UI commands/actions, jobs, or privileged-capabilities.
- May have many attached requesters and observers.

**Validation Rules**:
- At most one practice session is active per playback session.
- A second start request attaches only when compatible with the existing session; otherwise it is rejected or degraded with a conflict reason.
- Progress summaries must not include raw per-note event streams, private scoring internals, local paths, or raw song filenames.

**State Transitions**:
- `idle -> starting -> active`
- `active -> paused -> active`
- `active|paused -> degraded` when dependencies are unavailable but session can continue
- `active|paused|degraded -> ending -> ended`
- Any non-terminal state may move to `failed` with a safe reason

## Audio Effects Chain

Represents the resolved active effect path for one live audio route.

**Fields**:
- `chainId`: stable runtime id
- `routeKey`: safe live route association
- `state`: `idle`, `selecting`, `active`, `bypassed`, `degraded`, `fallback`, `ended`, or `failed`
- `selectedProviderId`: selected/default provider summary or null
- `participants`: ordered safe participant summaries
- `effectCategories`: bounded category list such as amp, pedal, tone, analysis, or utility
- `bypassState`: whether the route is bypassed by user choice or fallback
- `conflicts`: active conflict summaries
- `dependencyStatus`: audio-input, audio-monitoring, audio-mix, playback, jobs, or privileged-capabilities summaries
- `recentOutcomes`: bounded safe outcomes

**Relationships**:
- Belongs to one live audio route.
- Has many effect participants, but only one resolved active chain per route.
- May delegate privileged or long-running work to active adjacent hosts.

**Validation Rules**:
- At most one effects chain is active per live audio route.
- Multiple participants claiming the same exclusive route role resolve deterministically by native status, priority, and stable id.
- Diagnostics must exclude audio buffers, samples, waveforms, model files, impulse responses, local paths, filenames, command payloads, secrets, live handles, and provider-private chain data.

**State Transitions**:
- `idle -> selecting -> active`
- `active -> bypassed -> active`
- `active -> degraded|fallback` on provider disappearance, route incompatibility, or failure
- `active|bypassed|degraded|fallback -> ended`
- Any non-terminal state may move to `failed` with a safe reason

## Recording Session

Represents a visible user-approved capture workflow. It does not store recording media or persistent saved-take references.

**Fields**:
- `recordingId`: runtime id
- `providerId`: active recording provider
- `purpose`: `practice-take`, `input-capture`, `diagnostics`, `clip`, or plugin-defined safe category
- `consentState`: `none`, `required`, `approved`, `denied`, or `expired`
- `state`: `idle`, `starting`, `recording`, `stopping`, `saving`, `discarding`, `completed`, `cancelled`, or `failed`
- `durationSummary`: bounded elapsed/started/stopped summary
- `targetSummary`: safe target summary
- `storageSummary`: non-persistent summary such as provider-owned, discarded, saved-by-provider, or unavailable
- `terminalOutcome`: safe terminal outcome or null
- `recentOutcomes`: bounded safe outcomes

**Relationships**:
- Belongs to one provider.
- May request audio-input or audio-monitoring through existing domains.
- May link to jobs or privileged-capabilities by safe delegated outcome only.

**Validation Rules**:
- Fresh starts require visible user action.
- Background fresh starts return `user-action-required` or `denied`.
- Provider owns all media persistence and saved-take references.
- Diagnostics must exclude raw media, recordings, samples, waveforms, device labels, hardware ids, local paths, filenames, URLs, live capture handles, saved-take references, and provider-private payloads.

**State Transitions**:
- `idle -> starting -> recording`
- `recording -> stopping -> saving -> completed`
- `recording -> stopping -> discarding -> cancelled`
- Any non-terminal state may move to `failed` with a safe reason

## Collaboration Session

Represents a visible user-approved shared workflow with session-scoped permissions.

**Fields**:
- `collaborationId`: runtime id
- `providerId`: active collaboration provider
- `purpose`: safe purpose summary such as shared-practice, multiplayer, remote-control, setlist-share, or annotation
- `localRole`: `host`, `guest`, `observer`, or provider-defined safe role
- `participantCount`: bounded count only
- `permissionSummary`: session-scoped allowed action classes
- `state`: `idle`, `creating`, `joining`, `active`, `degraded`, `leaving`, `ended`, or `failed`
- `presenceSummary`: aggregate presence only
- `recentIntents`: bounded safe action summaries
- `recentOutcomes`: bounded safe outcomes

**Relationships**:
- Belongs to one provider.
- Remote intents may forward to playback, practice-session, recording, audio-effects, jobs, privileged-capabilities, or UI command hosts according to the affected domain's policy.
- Observers may attach without remote mutation privileges.

**Validation Rules**:
- Fresh create/join requires visible user action.
- Permissions expire when the session ends.
- The domain stores no persistent trusted collaborator state, account identity, or remote trust record.
- Diagnostics must exclude personal identifiers, invite secrets, tokens, network addresses, message contents, raw remote payloads, private URLs, live handles, and plugin-private state.

**State Transitions**:
- `idle -> creating|joining -> active`
- `active -> degraded` on stale/disconnected participants when session can continue
- `active|degraded -> leaving -> ended`
- Any non-terminal state may move to `failed` with a safe reason

## Compatibility Bridge

Represents known legacy behavior mapped to a promoted domain during migration.

**Fields**:
- `domain`
- `bridgeId`
- `source`: safe legacy surface name
- `ownerId`: attributed owner if known
- `logicalKey`: optional supersession key
- `hitCount`
- `lastSeenAt`
- `expected`: boolean
- `supersededBy`: native participant id or null
- `notes`: bounded safe notes

**Validation Rules**:
- Bridges are diagnostics-only and never grant execution authority.
- Unsupported or unattributable legacy behavior is reported as unsupported behavior, not native ownership.

## Migration Gate

Summarizes whether legacy behavior can be removed for one domain.

**Fields**:
- `domain`
- `nativeCoverage`: safe coverage summary
- `expectedBridgeHits`
- `unexpectedBridgeHits`
- `duplicateOwnershipRisks`
- `unsupportedBehavior`
- `activeConflicts`
- `unavailableDependencies`
- `userActionBoundaryViolations`
- `unresolvedBlockers`
- `status`: `blocked`, `watch`, or `ready`

## Diagnostic Snapshot

Bounded support payload for the shared candidate-domain host.

**Fields**:
- `schema`: `slopsmith.candidate_domains.diagnostics.v1`
- `generatedAt`
- `domains`: per-domain summaries
- `participants`: compact participant summaries
- `activeState`: active sessions/chains by domain
- `bridges`: bounded bridge summaries
- `migrationGates`: per-domain gate summaries
- `recentOutcomes`: critical bounded outcomes
- `limits`: applied caps and trimming notes
- `redactionNotes`: static list of excluded sensitive data classes

**Validation Rules**:
- Snapshot stays under 100 KB.
- Preserve current active state, active failures, active conflicts, active bridge hits, blocked gates, and at least five recent critical outcomes per domain.
- Exclude all forbidden values from the spec, including media, recordings, paths, filenames, tokens, network addresses, callbacks, handles, and plugin-private payloads.
