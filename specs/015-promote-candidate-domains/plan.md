# Implementation Plan: Promote Candidate Domains

**Branch**: `015-promote-candidate-domains` | **Date**: 2026-05-31 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/015-promote-candidate-domains/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Promote the four remaining candidate runtime domains that proved distinct during specialized UI work: `practice-session`, `audio-effects`, `recording`, and `collaboration`. The implementation should follow the existing capability-host pattern: register active runtime domain owners in the browser capability graph, provide prompt-free list/inspect commands, enforce user-action boundaries for fresh sensitive or audible state changes, keep provider-private payloads outside core, record compatibility bridges for known legacy surfaces, and contribute bounded redaction-safe diagnostics plus migration gates. A single browser capability module is planned because the four domains share participant registration, roles, lifecycle state, bridge accounting, outcome vocabulary, storage fallback, and diagnostics trimming behavior.

## Technical Context

**Language/Version**: Browser JavaScript served directly from `static/`; no TypeScript or bundler. Backend remains Python/FastAPI only as an adjacent integration point, with no planned backend changes for the control-plane MVP.  
**Primary Dependencies**: Existing `window.slopsmith.capabilities` runtime, existing playback/audio/note-detection/jobs/privileged/UI capability hosts, Capability Inspector, browser `localStorage` with in-memory fallback.  
**Storage**: Browser `localStorage` only for selected/default provider preferences and enablement when available; no raw media, saved recording references, remote trust records, audio buffers, provider-private payloads, or collaboration messages persisted by the domain host.  
**Testing**: Node built-in test runner for `tests/js/*candidate_domains*.test.js` plus adjacent capability regression tests; Playwright smoke only if visible app wiring changes.  
**Target Platform**: Slopsmith self-hosted browser frontend running against the existing FastAPI app in Docker or native development server.  
**Project Type**: Single web app with vanilla JS frontend, FastAPI backend, and plugin extension points.  
**Performance Goals**: Prompt-free list/inspect exposes at least 95% of valid participants within 250 ms locally; diagnostics stay under 100 KB while preserving active failures, conflicts, bridges, blocked gates, and five recent critical outcomes per promoted domain.  
**Constraints**: No new account/auth model; no frontend framework; no new mandatory env var/path; recording media remains provider-owned; one active practice session per playback session; one active effects chain per live audio route; collaboration permissions are session-scoped only; fresh sensitive or audible state changes require visible user action unless attaching to an existing compatible session.  
**Scale/Scope**: Four active domains, provider/requester/observer participants, compatibility bridge records for known legacy practice/effects/recording/collaboration behavior, bounded diagnostics, Capability Inspector support, docs and plugin author guidance.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Self-hosted single-user**: PASS. The plan adds no auth, account, multi-tenant model, new mandatory env var, or external publication flow.
- **Vanilla frontend**: PASS. The planned host is source-served browser JavaScript under `static/capabilities/`, loaded by `static/index.html`, with no framework, TypeScript, bundler, or build step.
- **Plugins as extension point**: PASS. Providers keep practice scoring, effect processing, recording media, and collaboration transport private; core coordinates metadata, lifecycle, outcomes, bridge accounting, and diagnostics.
- **Backwards-compatible CDLC library**: PASS. The feature does not modify DLC files, song formats, library scan behavior, or highway WebSocket contracts. Raw song filenames are excluded from diagnostics.
- **Pure-function core libraries**: PASS. No new `lib/` module is planned; pure JS helpers in the capability host will be covered by Node tests.
- **Observability over chattiness**: PASS. Diagnostics are redaction-first, bounded to 100 KB, and exclude media, recordings, paths, tokens, device labels, network addresses, callbacks, live handles, and provider-private payloads.
- **Versioned migration-aware settings**: PASS. Any browser preference persistence degrades to in-memory state; no settings import/export schema or server-side plugin backup behavior changes are planned.

## Project Structure

### Documentation (this feature)

```text
specs/015-promote-candidate-domains/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── candidate-domain-commands.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)
```text
static/
├── capabilities.js                         # active domain metadata + runtime registry
├── index.html                              # capability module script loading
├── app.js                                  # legacy bridge hooks and app context if needed
├── capabilities/
│   ├── candidate-domains.js                # new host for practice/effects/recording/collaboration
│   ├── playback.js                         # adjacent dependency for practice/collaboration intents
│   ├── audio-session.js                    # adjacent dependency for routes/input/monitoring
│   ├── note-detection.js                   # adjacent dependency for practice scoring summaries
│   ├── jobs.js                             # delegated long-running work boundary
│   ├── privileged-capabilities.js          # delegated privileged/user-approval boundary
│   └── ui-specialized-hosts.js             # visible command/control/action surfaces
plugins/
└── capability_inspector/
  └── screen.js                           # local support rendering for new diagnostics
docs/
├── capability-domains.md
├── capability-safety-matrix.md
├── capability-roadmap.md
└── capability-recipes.md
tests/
└── js/
  ├── candidate_domains_test_harness.js
  ├── candidate_domains_foundation.test.js
  ├── candidate_domains_practice.test.js
  ├── candidate_domains_audio_effects.test.js
  ├── candidate_domains_recording.test.js
  ├── candidate_domains_collaboration.test.js
  ├── candidate_domains_diagnostics.test.js
  ├── capabilities_diagnostics.test.js
  └── capability_inspector_render.test.js
```

**Structure Decision**: Use one new vanilla JS module under `static/capabilities/` with focused tests under `tests/js/`. Keep provider internals in plugins and adjacent capability hosts. Update docs and Capability Inspector in place. No backend source tree, Python library, Dockerfile, or database schema change is planned for this control-plane slice.

## Phase 0 Research Summary

Research output is captured in [research.md](research.md). Key resolved decisions:

- Use one shared candidate-domain host module for the four promoted domains.
- Register the domains as active runtime domains with provider/requester/observer roles.
- Keep one practice session per playback session and one audio-effects chain per live audio route.
- Keep recording media and saved-take references provider-owned.
- Keep collaboration permissions session-scoped with no persistent remote trust.
- Use bounded redaction-safe diagnostics under a shared candidate-domain diagnostics schema.

## Phase 1 Design Summary

Design artifacts are captured in [data-model.md](data-model.md), [contracts/candidate-domain-commands.md](contracts/candidate-domain-commands.md), and [quickstart.md](quickstart.md).

## Post-Design Constitution Check

- **Self-hosted single-user**: PASS. Contracts explicitly forbid account systems, persistent remote trust, and raw network protocol ownership.
- **Vanilla frontend**: PASS. Design uses source-served JS and Node tests only.
- **Plugins as extension point**: PASS. Provider-private practice/effects/recording/collaboration internals remain plugin-owned.
- **Backwards-compatible CDLC library**: PASS. No library file mutation or song contract change.
- **Pure-function core libraries**: PASS. No new Python core library; JS helpers are testable with focused harnesses.
- **Observability over chattiness**: PASS. Diagnostics are bounded and redaction rules are explicit in data model and contract.
- **Versioned migration-aware settings**: PASS. Persistence is optional browser preference state only; no settings bundle mutation.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |
