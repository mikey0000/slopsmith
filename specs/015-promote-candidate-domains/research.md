# Research: Promote Candidate Domains

## Decision: Use one shared candidate-domain host module

**Rationale**: `practice-session`, `audio-effects`, `recording`, and `collaboration` have distinct user workflows, but they share the same control-plane mechanics: participant registration, provider/requester/observer roles, active/disabled lifecycle, compatibility bridge accounting, prompt-free inspection, migration gates, safe outcome categories, storage fallback, and diagnostics trimming. A shared module keeps those mechanics consistent and reduces duplicate helper code while still exposing four separate active domains.

**Alternatives considered**:
- Four independent modules: clearer file boundaries, but repeated registry, bridge, diagnostics, and storage code would make the migration harder to keep consistent.
- Fold into `ui-specialized-hosts`: rejected because these domains own runtime workflow state, not only visible UI contribution metadata.
- Fold into existing audio/playback/jobs hosts: rejected because practice, recording, effects, and collaboration each need their own ownership and migration gates.

## Decision: Promote all four domains in this slice

**Rationale**: The clarified spec explicitly keeps `practice-session`, `audio-effects`, `recording`, and `collaboration` in scope. Each domain proved distinct during specialized UI work and needs an active owner before plugin migration can be diagnosed safely.

**Alternatives considered**:
- Promote only local workflow domains and defer collaboration: rejected by clarification.
- Promote only practice-session as MVP: too narrow to satisfy the roadmap slice and would leave recording/effects/collaboration legacy paths without ownership.

## Decision: Use provider/requester/observer participant roles for each domain

**Rationale**: Existing capability patterns already distinguish ownership from participation. Providers own behavior and private state; requesters initiate user-approved work or attach to active sessions; observers inspect or receive safe summaries without mutating state. This maps cleanly to practice tools, effect processors, recording providers, and collaboration surfaces.

**Alternatives considered**:
- Provider-only ownership: would force UI and observer plugins to claim ownership they do not have.
- Unstructured participant metadata: easier initially, but weakens diagnostics and conflict policy.

## Decision: One active practice session per playback session

**Rationale**: Slopsmith has one active song/playback context in normal player use. Binding one practice session to that playback session gives deterministic loops, goals, scoring summaries, and cleanup while allowing multiple plugins to attach as compatible participants.

**Alternatives considered**:
- Multiple practice sessions when targets differ: flexible, but ambiguous for controls, playback loops, and scoring.
- One global practice session across the app: too restrictive for future multi-panel/player contexts.
- Provider-decided concurrency: would reintroduce hidden conflicting state.

## Decision: One active audio-effects chain per live audio route

**Rationale**: Audio effects change audible output. Resolving one active chain per live route gives deterministic sound and conflict handling, while still allowing separate chains for future distinct routes.

**Alternatives considered**:
- Multiple chains when categories differ: requires an ordering/mixing graph beyond this slice.
- One global effects chain: too restrictive if separate monitored/song/native routes exist.
- Provider-decided chain concurrency: unsafe because providers could conflict invisibly.

## Decision: Recording media remains provider-owned

**Rationale**: Recording is sensitive and can include raw audio, performances, diagnostics captures, or private media. The domain should own visible consent, lifecycle, duration, terminal outcomes, and safe non-persistent summaries, but it must not become a recording catalog or backup channel.

**Alternatives considered**:
- Core-owned recording catalog: rejected because it creates persistence, privacy, and migration concerns outside the slice.
- Provider-declared recoverable references: rejected for this slice to keep diagnostics and storage boundaries simple.
- Defer save/discard behavior: rejected because lifecycle outcomes need to distinguish saved, discarded, cancelled, and failed states.

## Decision: Collaboration permissions are session-scoped only

**Rationale**: The constitution forbids adding an account/auth system, and the spec forbids persistent remote trust. Session-scoped permissions let the host represent current collaboration consent and permitted action classes without storing identities or trust state across sessions.

**Alternatives considered**:
- Persist trusted collaborators by pseudonymous id: rejected because it implies durable identity/trust infrastructure.
- Provider-owned all permission decisions: rejected because remote actions that affect core domains need visible, inspectable boundaries.
- Local host approval for every remote action: safest, but too restrictive for an active collaboration session with explicit permitted action classes.

## Decision: Diagnostics use a shared bounded candidate-domain schema

**Rationale**: A shared schema keeps support export and Capability Inspector rendering cohesive across the four related domains. The snapshot can retain domain summaries, participants, active sessions/chains, bridge hits, migration gates, recent outcomes, and redaction notes while trimming low-priority history under 100 KB.

**Alternatives considered**:
- Four separate diagnostics schemas: more granular, but heavier for support tooling and redundant for shared mechanics.
- Reuse generic capability graph diagnostics only: insufficient because migration gates, domain sessions, and critical outcomes need domain-specific state.

## Decision: Use existing adjacent domains for privileged, long-running, audio, playback, and UI boundaries

**Rationale**: Practice, effects, recording, and collaboration should coordinate intent and safe summaries, not duplicate existing ownership. Playback controls transport; audio-session controls input/monitoring/routes; note-detection controls live judgments; jobs and privileged-capabilities control long-running and sensitive execution; UI hosts expose visible controls/actions.

**Alternatives considered**:
- Make the candidate-domain host execute all operations directly: rejected because it would duplicate policy and private provider work.
- Keep everything legacy/plugin-private: rejected because the feature exists to make these boundaries inspectable and migration-ready.
