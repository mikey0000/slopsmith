// Candidate domain host capability facade.
(function () {
    'use strict';

    if (!window.slopsmith || !window.slopsmith.capabilities || window.slopsmith.capabilities.version !== 1) return;
    if (window.slopsmith.candidateDomains && window.slopsmith.candidateDomains.version === 1) return;

    const capabilities = window.slopsmith.capabilities;
    const SCHEMA = 'slopsmith.candidate_domains.diagnostics.v1';
    const HOST_PLUGIN_ID = 'core.candidate-domains';
    const STORAGE_KEY = 'slopsmith.candidateDomains.enabled';
    const MAX_SNAPSHOT_BYTES = 100 * 1024;
    const MAX_OUTCOMES = 180;
    const MAX_BRIDGES = 80;
    const MAX_ACTIVE_ITEMS = 30;
    const DOMAIN_NAMES = Object.freeze(['practice-session', 'audio-effects', 'recording', 'collaboration']);
    const DOMAIN_SET = new Set(DOMAIN_NAMES);
    const PROVIDER_COORDINATOR_DOMAINS = new Set(['audio-effects', 'recording', 'collaboration']);
    const TERMINAL_OR_CRITICAL = new Set([
        'failed', 'denied', 'blocked', 'unsupported', 'unavailable', 'provider-selection-required',
        'user-action-required', 'validation-failed', 'mismatched', 'expired', 'timed-out', 'timeout',
        'stale', 'cancelled', 'degraded', 'no-owner', 'no-handler', 'no-target', 'incompatible',
    ]);
    const KNOWN_BRIDGES = Object.freeze({
        'practice-session': Object.freeze([
            'practice-session.legacy-playback-loop',
            'practice-session.legacy-practice-ui',
            'practice-session.legacy-note-detect-feedback',
        ]),
        'audio-effects': Object.freeze([
            'audio-effects.legacy-tone-controls',
            'audio-effects.legacy-nam-routing',
            'audio-effects.legacy-midi-amp',
        ]),
        recording: Object.freeze([
            'recording.legacy-diagnostics-capture',
            'recording.legacy-note-detect-tuning',
            'recording.legacy-practice-take',
        ]),
        collaboration: Object.freeze([
            'collaboration.legacy-multiplayer-room',
            'collaboration.legacy-shared-setlist',
            'collaboration.legacy-remote-control',
        ]),
    });
    const REDACTION_NOTES = Object.freeze([
        'raw-audio-redacted', 'recordings-omitted', 'device-labels-redacted', 'personal-identifiers-redacted',
        'network-addresses-redacted', 'tokens-redacted', 'paths-redacted', 'filenames-redacted',
        'private-urls-redacted', 'command-payloads-omitted', 'callbacks-omitted', 'live-handles-omitted',
        'media-buffers-omitted', 'message-contents-redacted', 'saved-take-references-omitted',
        'per-note-private-scoring-redacted', 'raw-song-filenames-redacted', 'plugin-private-payloads-summarized',
    ]);

    const participants = new Map();
    const bridges = new Map();
    const recentOutcomes = [];
    const practiceSessions = new Map();
    const effectChains = new Map();
    const recordings = new Map();
    const collaborationSessions = new Map();
    const terminalRecordings = [];
    let sequence = 0;

    function now() { return new Date().toISOString(); }
    function isPlainObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
    function asArray(value) { return Array.isArray(value) ? value : (value == null ? [] : [value]); }
    function safeId(value, fallback = 'unknown') {
        const raw = String(value == null ? '' : value).trim();
        const safe = raw.replace(/[^A-Za-z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 96);
        return safe || fallback;
    }
    function safeText(value, max = 180) {
        if (value == null) return '';
        const text = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
        const redacted = text
            .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[identity]')
            .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[network]')
            .replace(/\b[0-9a-f]{0,4}:[0-9a-f:]{2,}\b/gi, '[network]')
            .replace(/https?:\/\/[^\s?#]+[^\s]*/gi, '[url]')
            .replace(/file:\/\/[^\s]+/gi, '[path]')
            .replace(/\/Users\/[^\s]+/g, '[path]')
            .replace(/\/home\/[^\s]+/g, '[path]')
            .replace(/[A-Za-z]:\\[^\s]+/g, '[path]')
            .replace(/\b(token|secret|password|api[_-]?key|key)=([^\s&]+)/gi, '$1=[redacted]')
            .replace(/\b[^\s]+\.(psarc|sloppak|wem|ogg|mp3|wav|flac|nam|json|db)\b/gi, '[file]');
        return redacted.length > max ? `${redacted.slice(0, Math.max(0, max - 3))}...` : redacted;
    }
    function safeNumber(value, fallback = 0) {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric : fallback;
    }
    function nextId(prefix) {
        sequence += 1;
        return `${prefix}-${sequence}`;
    }
    function bounded(list, item, limit) {
        list.push(item);
        while (list.length > limit) list.shift();
    }
    function sensitiveKey(key) {
        return /(raw|audio|media|buffer|sample|waveform|device|label|identifier|network|address|token|secret|password|api|path|file|filename|url|commandPayload|payload|callback|handler|function|handle|node|element|stream|message|savedTake|takeRef|noteStates|privateScoring|scoringDetails|pluginPrivate|internals|model|ir|presetFile|song)/i.test(String(key || ''));
    }
    function safeValue(value, depth = 0) {
        if (value == null) return value;
        if (depth > 4) return '[truncated]';
        if (typeof value === 'function') return undefined;
        if (typeof value === 'string') return safeText(value, 180);
        if (typeof value === 'number' || typeof value === 'boolean') return value;
        if (Array.isArray(value)) return value.slice(0, 12).map(item => safeValue(item, depth + 1)).filter(item => item !== undefined);
        if (!isPlainObject(value)) return undefined;
        const out = {};
        for (const [key, raw] of Object.entries(value).slice(0, 24)) {
            if (sensitiveKey(key)) continue;
            const safe = safeValue(raw, depth + 1);
            if (safe !== undefined) out[safeId(key, 'field')] = safe;
        }
        return out;
    }
    function domainName(value) {
        const normalized = String(value || '').trim();
        return DOMAIN_SET.has(normalized) ? normalized : '';
    }
    function storageRead() {
        try {
            const raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return isPlainObject(parsed) ? parsed : {};
        } catch (_) { return {}; }
    }
    function storageWrite(next) {
        try {
            if (window.localStorage) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next || {}));
        } catch (_) {}
    }
    function storageEnabledKey(record) { return `${record.domain}::${record.pluginId}::${record.participantId}`; }
    function storageSelectionKey(domain, routeKey) { return `${domain}::${safeId(routeKey || 'default')}`; }
    function persistEnabled(record, enabled) {
        const current = storageRead();
        current.participantEnabled = isPlainObject(current.participantEnabled) ? current.participantEnabled : {};
        current.participantEnabled[storageEnabledKey(record)] = !!enabled;
        storageWrite(current);
    }
    function persistedEnabled(record, fallback) {
        const current = storageRead();
        const value = current.participantEnabled && current.participantEnabled[storageEnabledKey(record)];
        return value === true || value === false ? value : fallback;
    }
    function persistSelection(domain, routeKey, providerId) {
        const current = storageRead();
        current.selectedProviders = isPlainObject(current.selectedProviders) ? current.selectedProviders : {};
        current.selectedProviders[storageSelectionKey(domain, routeKey)] = safeId(providerId, 'unknown');
        storageWrite(current);
    }
    function persistedSelection(domain, routeKey) {
        const current = storageRead();
        return current.selectedProviders && current.selectedProviders[storageSelectionKey(domain, routeKey)] || '';
    }
    function emit(event, detail) {
        try {
            if (window.slopsmith && typeof window.slopsmith.emit === 'function') window.slopsmith.emit(event, detail);
            else window.dispatchEvent(new CustomEvent(event, { detail }));
        } catch (_) {}
    }
    function contributeDiagnostics() {
        try {
            if (window.slopsmith && window.slopsmith.diagnostics && typeof window.slopsmith.diagnostics.contribute === 'function') {
                window.slopsmith.diagnostics.contribute('candidate-domains', snapshotDiagnostics({ lightweight: true }));
            }
        } catch (_) {}
    }
    function participantKey(domain, pluginId, participantId) { return `${domain}::${pluginId}::${participantId}`; }
    function publicParticipant(record) {
        return {
            domain: record.domain,
            participantId: record.participantId,
            pluginId: record.pluginId,
            role: record.role,
            roles: record.roles.slice(),
            label: record.label,
            availability: record.availability,
            enabled: record.enabled,
            sourceMode: record.sourceMode,
            compatibilityMode: record.sourceMode,
            logicalKey: record.logicalKey,
            routeKey: record.routeKey,
            priority: record.priority,
            capabilities: record.capabilities.slice(),
            dependencies: { ...record.dependencies },
            supersededBy: record.supersededBy || null,
            updatedAt: record.updatedAt,
        };
    }
    function normalizeParticipant(input = {}, context = {}) {
        const domain = domainName(input.domain || context.domain || context.capability);
        if (!domain) return null;
        const pluginId = safeId(input.pluginId || input.ownerId || input.source || context.requester || 'unknown-plugin', 'unknown-plugin');
        const participantId = safeId(input.participantId || input.providerId || input.id || pluginId, pluginId);
        const role = safeId(input.role || (input.roles && input.roles[0]) || (PROVIDER_COORDINATOR_DOMAINS.has(domain) ? 'provider' : 'provider'), 'provider');
        const roles = Array.from(new Set([role, ...asArray(input.roles).map(item => safeId(item, '')).filter(Boolean)]));
        const record = {
            domain,
            pluginId,
            participantId,
            role,
            roles,
            label: safeText(input.label || input.name || participantId, 80),
            availability: safeId(input.availability || 'available', 'available'),
            enabled: input.enabled !== false,
            sourceMode: input.sourceMode === 'compatibility' || input.compatibilityMode === 'compatibility' ? 'compatibility' : 'native',
            logicalKey: safeId(input.logicalKey || input.logicalProviderKey || input.routeKey || participantId, participantId),
            routeKey: safeId(input.routeKey || input.liveRouteKey || input.route || 'default', 'default'),
            priority: safeNumber(input.priority, 0),
            capabilities: asArray(input.capabilities || input.commands || input.operations).map(item => safeText(item, 80)).filter(Boolean).slice(0, 20),
            dependencies: safeDependencies(input.dependencies),
            metadata: safeValue(input.metadata || input.summary || input.status || {}),
            registeredAt: now(),
            updatedAt: now(),
            supersededBy: null,
        };
        record.enabled = persistedEnabled(record, record.enabled);
        return record;
    }
    function safeDependencies(value) {
        const out = {};
        if (!isPlainObject(value)) return out;
        for (const [key, raw] of Object.entries(value).slice(0, 12)) out[safeId(key, 'dependency')] = safeId(raw || 'unknown', 'unknown');
        return out;
    }
    function recomputeSupersession(domain) {
        const records = Array.from(participants.values()).filter(item => item.domain === domain);
        for (const record of records) record.supersededBy = null;
        const nativeByKey = new Map();
        for (const record of records) {
            if (record.sourceMode === 'native' && record.enabled && record.availability !== 'unavailable') {
                const key = `${record.role}::${record.logicalKey}`;
                const previous = nativeByKey.get(key);
                if (!previous || record.priority > previous.priority || (record.priority === previous.priority && record.updatedAt > previous.updatedAt)) nativeByKey.set(key, record);
            }
        }
        for (const record of records) {
            if (record.sourceMode !== 'compatibility') continue;
            const owner = nativeByKey.get(`${record.role}::${record.logicalKey}`);
            if (owner) record.supersededBy = owner.participantId;
        }
    }
    function registerParticipant(input = {}, context = {}) {
        const next = normalizeParticipant(input, context);
        if (!next) return decision('validation-failed', 'Known candidate domain is required');
        const key = participantKey(next.domain, next.pluginId, next.participantId);
        const previous = participants.get(key);
        if (previous) {
            next.registeredAt = previous.registeredAt;
            next.enabled = input.enabled === undefined ? previous.enabled : next.enabled;
        }
        participants.set(key, { ...previous, ...next, updatedAt: now() });
        recomputeSupersession(next.domain);
        recordOutcome(next.domain, { operation: 'register-participant', status: previous ? 'updated' : 'registered', participantId: next.participantId, pluginId: next.pluginId });
        emit('candidate-domain:participant-registered', { domain: next.domain, participantId: next.participantId, pluginId: next.pluginId });
        contributeDiagnostics();
        return decision('handled', previous ? 'Participant updated' : 'Participant registered', { participant: publicParticipant(participants.get(key)) });
    }
    function findParticipant(domain, input = {}, context = {}) {
        const participantId = safeId(input.participantId || input.providerId || input.id || '', '');
        const pluginId = safeId(input.pluginId || input.ownerId || context.requester || '', '');
        const records = Array.from(participants.values()).filter(item => item.domain === domain);
        if (participantId && pluginId) return records.find(item => item.participantId === participantId && item.pluginId === pluginId) || null;
        if (participantId) return records.find(item => item.participantId === participantId) || null;
        return null;
    }
    function unregisterParticipant(input = {}, context = {}) {
        const domain = domainName(input.domain || context.domain || context.capability);
        if (!domain) return decision('validation-failed', 'Known candidate domain is required');
        const record = findParticipant(domain, input, context);
        if (!record) return decision('stale', 'Participant was not registered');
        participants.delete(participantKey(record.domain, record.pluginId, record.participantId));
        cleanupParticipantState(record);
        recomputeSupersession(domain);
        recordOutcome(domain, { operation: 'unregister-participant', status: 'handled', participantId: record.participantId, pluginId: record.pluginId });
        emit('candidate-domain:participant-unregistered', { domain, participantId: record.participantId, pluginId: record.pluginId });
        contributeDiagnostics();
        return decision('handled', 'Participant unregistered', { participantId: record.participantId });
    }
    function cleanupParticipantState(record) {
        if (record.domain === 'practice-session') {
            for (const [key, session] of practiceSessions.entries()) if (session.providerId === record.participantId) practiceSessions.delete(key);
        } else if (record.domain === 'audio-effects') {
            for (const [key, chain] of effectChains.entries()) if (chain.providerId === record.participantId) chain.state = 'provider-unavailable';
        } else if (record.domain === 'recording') {
            for (const [key, session] of recordings.entries()) if (session.providerId === record.participantId) session.state = 'provider-unavailable';
        } else if (record.domain === 'collaboration') {
            for (const [key, session] of collaborationSessions.entries()) if (session.providerId === record.participantId) collaborationSessions.delete(key);
        }
    }
    function setParticipantEnabled(input = {}, context = {}) {
        const domain = domainName(input.domain || context.domain || context.capability);
        if (!domain) return decision('validation-failed', 'Known candidate domain is required');
        const record = findParticipant(domain, input, context);
        if (!record) return decision('stale', 'Participant was not registered');
        record.enabled = input.enabled !== false;
        record.updatedAt = now();
        persistEnabled(record, record.enabled);
        recomputeSupersession(domain);
        recordOutcome(domain, { operation: 'set-participant-enabled', status: record.enabled ? 'enabled' : 'disabled', participantId: record.participantId, pluginId: record.pluginId });
        contributeDiagnostics();
        return decision('handled', record.enabled ? 'Participant enabled' : 'Participant disabled', { participant: publicParticipant(record) });
    }
    function selectableParticipants(domain, role = 'provider', routeKey = '') {
        return Array.from(participants.values())
            .filter(item => item.domain === domain && item.enabled && !item.supersededBy && item.availability !== 'unavailable')
            .filter(item => item.roles.includes(role) || item.role === role)
            .filter(item => !routeKey || item.routeKey === routeKey || item.routeKey === 'default')
            .sort((a, b) => b.priority - a.priority || a.participantId.localeCompare(b.participantId));
    }
    function selectProvider(domain, payload = {}, routeKey = '') {
        const requested = safeId(payload.providerId || payload.participantId || persistedSelection(domain, routeKey), '');
        const providers = selectableParticipants(domain, 'provider', routeKey);
        if (requested) {
            const provider = providers.find(item => item.participantId === requested || item.pluginId === requested);
            if (provider) return provider;
            return null;
        }
        return providers[0] || null;
    }
    function domainList(domain) {
        const normalized = domainName(domain);
        if (!normalized) return { domain: '', participants: [] };
        return { domain: normalized, participants: Array.from(participants.values()).filter(item => item.domain === normalized).map(publicParticipant) };
    }
    function domainInspect(domain, options = {}) {
        const normalized = domainName(domain);
        if (!normalized) return { domain: '', participants: [], active: {}, bridges: [], recentOutcomes: [] };
        return {
            domain: normalized,
            participants: domainList(normalized).participants,
            active: activeState(normalized),
            conflicts: conflictsForDomain(normalized),
            bridges: bridgeList().filter(item => item.domain === normalized),
            migrationGate: migrationGates().find(item => item.domain === normalized),
            recentOutcomes: recentOutcomes.filter(item => item.domain === normalized).slice(-16).map(publicOutcome),
            redactionNotes: REDACTION_NOTES.slice(),
            options: safeValue(options || {}),
        };
    }
    function activeState(domain) {
        if (domain === 'practice-session') return { practiceSessions: Array.from(practiceSessions.values()).slice(0, MAX_ACTIVE_ITEMS).map(publicPracticeSession) };
        if (domain === 'audio-effects') return { effectChains: Array.from(effectChains.values()).slice(0, MAX_ACTIVE_ITEMS).map(publicEffectChain) };
        if (domain === 'recording') return { recordings: Array.from(recordings.values()).slice(0, MAX_ACTIVE_ITEMS).map(publicRecording), terminalRecordings: terminalRecordings.slice(-8) };
        if (domain === 'collaboration') return { collaborationSessions: Array.from(collaborationSessions.values()).slice(0, MAX_ACTIVE_ITEMS).map(publicCollaborationSession) };
        return {};
    }
    function decision(outcome, reason, payload) { return { outcome, status: outcome, reason: safeText(reason, 220), payload: safeValue(payload || {}) }; }
    function recordOutcome(domain, outcome = {}) {
        const normalized = domainName(domain || outcome.domain);
        if (!normalized) return null;
        const item = {
            domain: normalized,
            operation: safeId(outcome.operation || outcome.command || 'unknown', 'unknown'),
            status: safeId(outcome.status || outcome.outcome || 'handled', 'handled'),
            participantId: outcome.participantId ? safeId(outcome.participantId) : undefined,
            pluginId: outcome.pluginId ? safeId(outcome.pluginId) : undefined,
            reason: safeText(outcome.reason || outcome.safeReason || '', 220),
            critical: TERMINAL_OR_CRITICAL.has(outcome.status || outcome.outcome),
            details: safeValue(outcome.details || outcome.summary || {}),
            timestamp: now(),
        };
        bounded(recentOutcomes, item, MAX_OUTCOMES);
        contributeDiagnostics();
        return item;
    }
    function publicOutcome(item) {
        return {
            domain: item.domain,
            operation: item.operation,
            status: item.status,
            participantId: item.participantId,
            pluginId: item.pluginId,
            reason: item.reason,
            critical: !!item.critical,
            timestamp: item.timestamp,
        };
    }
    function bridgeKey(domain, bridgeId, pluginId) { return `${domain}::${bridgeId}::${pluginId || 'unknown'}`; }
    function recordBridgeHit(input = {}) {
        const domain = domainName(input.domain || input.capability || input.surfaceDomain);
        if (!domain) return decision('validation-failed', 'Known candidate domain is required');
        const known = KNOWN_BRIDGES[domain] || [];
        const bridgeId = safeId(input.bridgeId || (known[0] || `${domain}.legacy-unknown`), `${domain}.legacy-unknown`);
        const pluginId = safeId(input.pluginId || input.source || 'legacy', 'legacy');
        const key = bridgeKey(domain, bridgeId, pluginId);
        const previous = bridges.get(key);
        const expected = input.expected === true || known.includes(bridgeId);
        const hit = {
            domain,
            bridgeId,
            pluginId,
            expected,
            status: input.status === 'unsupported' ? 'unsupported' : safeId(input.status || input.outcome || 'used', 'used'),
            legacySurface: safeText(input.legacySurface || input.sourceSurface || '', 96),
            hitCount: previous ? previous.hitCount + 1 : 1,
            firstHitAt: previous ? previous.firstHitAt : now(),
            lastHitAt: now(),
            reason: safeText(input.reason || input.safeReason || '', 160),
            details: safeValue(input.details || {}),
        };
        bridges.set(key, hit);
        if (bridges.size > MAX_BRIDGES) bridges.delete(bridges.keys().next().value);
        recordOutcome(domain, { operation: 'record-bridge-hit', status: hit.status === 'unsupported' ? 'unsupported' : 'handled', pluginId, details: { bridgeId } });
        emit('candidate-domain:bridge-hit', { domain, bridgeId, pluginId, expected });
        contributeDiagnostics();
        return decision('handled', 'Bridge hit recorded', { bridge: hit });
    }
    function bridgeList() { return Array.from(bridges.values()).map(item => ({ ...item, details: safeValue(item.details || {}) })); }

    async function dispatch(request = {}) {
        const domain = domainName(request.domain || request.capability);
        const commandName = safeId(request.command || request.commandName || '', 'inspect');
        const payload = isPlainObject(request.payload) ? request.payload : (isPlainObject(request.args) ? request.args : {});
        const context = { ...request, domain, command: commandName, payload };
        let result;
        if (!domain) result = decision('validation-failed', 'Known candidate domain is required');
        else if (commandName === 'register-participant') result = registerParticipant({ ...payload, domain }, context);
        else if (commandName === 'unregister-participant') result = unregisterParticipant({ ...payload, domain }, context);
        else if (commandName === 'set-participant-enabled') result = setParticipantEnabled({ ...payload, domain }, context);
        else if (commandName === 'list') result = decision('handled', 'Listed participants', domainList(domain));
        else if (commandName === 'inspect') result = decision('handled', 'Inspected domain', domainInspect(domain, payload));
        else if (commandName === 'record-bridge-hit') result = recordBridgeHit({ ...payload, domain });
        else if (commandName === 'migration-gates') result = decision('handled', 'Inspected migration gates', { gates: migrationGates().filter(item => item.domain === domain) });
        else if (domain === 'practice-session') result = handlePractice(commandName, payload, context);
        else if (domain === 'audio-effects') result = handleAudioEffects(commandName, payload, context);
        else if (domain === 'recording') result = handleRecording(commandName, payload, context);
        else if (domain === 'collaboration') result = handleCollaboration(commandName, payload, context);
        else result = decision('unsupported-command', `Unsupported command ${commandName}`);
        if (domain && !['inspect', 'list', 'migration-gates'].includes(commandName)) {
            recordOutcome(domain, { operation: commandName, status: result.outcome, reason: result.reason });
        }
        return result;
    }
    function fromCapabilityHandler(domain) {
        return context => dispatch({ domain, command: context.command, requester: context.requester, payload: context.payload || context.args || {} });
    }
    function needsUserAction(payload) { return payload && payload.authorization === 'user-action'; }

    function handlePractice(commandName, payload) {
        if (commandName === 'start') return startPractice(payload);
        if (commandName === 'update') return updatePractice(payload);
        if (commandName === 'pause') return transitionPractice(payload, 'paused');
        if (commandName === 'resume') return transitionPractice(payload, 'active');
        if (commandName === 'end') return endPractice(payload);
        if (commandName === 'inspect-session') return decision('handled', 'Inspected practice session', { session: publicPracticeSession(findPractice(payload)) });
        return decision('unsupported-command', `Unsupported practice-session command ${commandName}`);
    }
    function findPractice(payload) {
        if (payload.sessionId) return Array.from(practiceSessions.values()).find(item => item.sessionId === safeId(payload.sessionId)) || null;
        if (payload.playbackSessionId) return practiceSessions.get(safeId(payload.playbackSessionId)) || null;
        return null;
    }
    function publicPracticeSession(session) {
        if (!session) return null;
        return {
            sessionId: session.sessionId,
            playbackSessionId: session.playbackSessionId,
            providerId: session.providerId,
            state: session.state,
            mode: session.mode,
            requesterIds: session.requesterIds.slice(),
            observerCount: session.observerCount,
            progress: safeValue(session.progress || {}),
            dependencies: { ...session.dependencies },
            startedAt: session.startedAt,
            updatedAt: session.updatedAt,
        };
    }
    function startPractice(payload) {
        const playbackSessionId = safeId(payload.playbackSessionId || payload.sessionKey || 'default-playback', 'default-playback');
        const mode = safeId(payload.mode || payload.practiceMode || 'practice', 'practice');
        const existing = practiceSessions.get(playbackSessionId);
        if (existing) {
            if (existing.mode === mode) {
                const requesterId = safeId(payload.requesterId || 'requester', 'requester');
                if (!existing.requesterIds.includes(requesterId)) existing.requesterIds.push(requesterId);
                existing.updatedAt = now();
                return decision('handled', 'Attached to compatible practice session', { attached: true, session: publicPracticeSession(existing) });
            }
            existing.conflict = 'one-active-practice-session-per-playback-session';
            return decision('blocked', 'A different practice session is already active for this playback session', { session: publicPracticeSession(existing) });
        }
        if (!needsUserAction(payload)) return decision('user-action-required', 'Fresh practice sessions require visible user action');
        const provider = selectProvider('practice-session', payload);
        if (!provider) return decision('provider-selection-required', 'No enabled practice provider is available');
        const session = {
            sessionId: nextId('practice'),
            playbackSessionId,
            providerId: provider.participantId,
            state: 'active',
            mode,
            requesterIds: [safeId(payload.requesterId || 'user', 'user')],
            observerCount: selectableParticipants('practice-session', 'observer').length,
            progress: safeValue(payload.progress || {}),
            dependencies: safeDependencies(payload.dependencies || { playback: 'available', noteDetection: 'unknown' }),
            startedAt: now(),
            updatedAt: now(),
        };
        practiceSessions.set(playbackSessionId, session);
        return decision('handled', 'Practice session started', { session: publicPracticeSession(session) });
    }
    function updatePractice(payload) {
        const session = findPractice(payload);
        if (!session) return decision('no-target', 'Practice session was not found');
        session.progress = safeValue(payload.progress || session.progress || {});
        session.dependencies = safeDependencies(payload.dependencies || session.dependencies || {});
        if (Object.values(session.dependencies).some(value => ['unavailable', 'degraded', 'failed'].includes(value))) session.state = 'degraded';
        session.updatedAt = now();
        return decision('handled', 'Practice session updated', { session: publicPracticeSession(session) });
    }
    function transitionPractice(payload, state) {
        const session = findPractice(payload);
        if (!session) return decision('no-target', 'Practice session was not found');
        session.state = state;
        session.updatedAt = now();
        return decision('handled', `Practice session ${state}`, { session: publicPracticeSession(session) });
    }
    function endPractice(payload) {
        const session = findPractice(payload);
        if (!session) return decision('no-target', 'Practice session was not found');
        practiceSessions.delete(session.playbackSessionId);
        session.state = 'ended';
        session.updatedAt = now();
        return decision('handled', 'Practice session ended', { session: publicPracticeSession(session) });
    }

    function handleAudioEffects(commandName, payload) {
        if (commandName === 'select-chain') return selectEffectsChain(payload);
        if (commandName === 'bypass') return bypassEffects(payload, true);
        if (commandName === 'restore') return bypassEffects(payload, false);
        if (commandName === 'fallback') return fallbackEffects(payload);
        if (commandName === 'inspect-route') return decision('handled', 'Inspected audio-effects route', { route: routeSummary(payload.routeKey || payload.route) });
        return decision('unsupported-command', `Unsupported audio-effects command ${commandName}`);
    }
    function routeSummary(routeKey) {
        const key = safeId(routeKey || 'default', 'default');
        return { routeKey: key, chain: publicEffectChain(effectChains.get(key)), conflicts: conflictsForDomain('audio-effects').filter(item => item.routeKey === key) };
    }
    function publicEffectChain(chain) {
        if (!chain) return null;
        return {
            chainId: chain.chainId,
            routeKey: chain.routeKey,
            providerId: chain.providerId,
            state: chain.state,
            bypassed: !!chain.bypassed,
            selectedAt: chain.selectedAt,
            updatedAt: chain.updatedAt,
            chainSummary: safeValue(chain.chainSummary || {}),
            dependencies: { ...chain.dependencies },
        };
    }
    function selectEffectsChain(payload) {
        const routeKey = safeId(payload.routeKey || payload.route || 'default', 'default');
        if (!needsUserAction(payload)) return decision('user-action-required', 'Selecting an audio-effects chain requires visible user action');
        const provider = selectProvider('audio-effects', payload, routeKey);
        if (!provider) return decision('unavailable', 'No matching audio-effects provider is available');
        persistSelection('audio-effects', routeKey, provider.participantId);
        const chain = {
            chainId: nextId('effects'),
            routeKey,
            providerId: provider.participantId,
            state: 'active',
            bypassed: false,
            chainSummary: safeValue(payload.chainSummary || payload.summary || {}),
            dependencies: safeDependencies(payload.dependencies || { audioSession: 'available' }),
            selectedAt: now(),
            updatedAt: now(),
        };
        effectChains.set(routeKey, chain);
        return decision('handled', 'Audio-effects chain selected', { chain: publicEffectChain(chain), conflicts: conflictsForDomain('audio-effects').filter(item => item.routeKey === routeKey) });
    }
    function bypassEffects(payload, bypassed) {
        if (!needsUserAction(payload)) return decision('user-action-required', 'Bypass changes require visible user action');
        const routeKey = safeId(payload.routeKey || payload.route || 'default', 'default');
        const chain = effectChains.get(routeKey);
        if (!chain) return decision('no-target', 'No active audio-effects chain for route');
        chain.bypassed = bypassed;
        chain.state = bypassed ? 'bypassed' : 'active';
        chain.updatedAt = now();
        return decision('handled', bypassed ? 'Audio-effects chain bypassed' : 'Audio-effects chain restored', { chain: publicEffectChain(chain) });
    }
    function fallbackEffects(payload) {
        const routeKey = safeId(payload.routeKey || payload.route || 'default', 'default');
        const chain = effectChains.get(routeKey);
        if (chain) {
            chain.state = 'fallback';
            chain.updatedAt = now();
        }
        return decision('degraded', 'Audio-effects fallback recorded', { chain: publicEffectChain(chain), reason: safeText(payload.reason || '') });
    }

    function handleRecording(commandName, payload) {
        if (commandName === 'start') return startRecording(payload);
        if (commandName === 'status') return recordingStatus(payload);
        if (commandName === 'stop') return stopRecording(payload);
        if (commandName === 'save') return terminalRecording(payload, 'saved', 'completed');
        if (commandName === 'discard') return terminalRecording(payload, 'discarded', 'cancelled');
        if (commandName === 'cancel') return terminalRecording(payload, 'cancelled', 'cancelled');
        if (commandName === 'failure') return terminalRecording(payload, 'failed', 'failed');
        if (commandName === 'cleanup-stale') return cleanupStaleRecordings();
        return decision('unsupported-command', `Unsupported recording command ${commandName}`);
    }
    function publicRecording(session) {
        if (!session) return null;
        return {
            recordingId: session.recordingId,
            providerId: session.providerId,
            state: session.state,
            consentState: session.consentState,
            requesterId: session.requesterId,
            purpose: session.purpose,
            durationMs: session.durationMs,
            storageSummary: session.storageSummary,
            dependencies: { ...session.dependencies },
            startedAt: session.startedAt,
            updatedAt: session.updatedAt,
        };
    }
    function findRecording(payload) {
        const id = safeId(payload.recordingId || payload.sessionId || '', '');
        if (id) return recordings.get(id) || terminalRecordings.find(item => item.recordingId === id) || null;
        return Array.from(recordings.values())[0] || null;
    }
    function startRecording(payload) {
        if (!needsUserAction(payload)) return decision('user-action-required', 'Fresh recording starts require visible user action');
        const provider = selectProvider('recording', payload);
        if (!provider) return decision('unavailable', 'No recording provider is available');
        if (provider.availability !== 'available') return decision('unavailable', 'Recording provider is unavailable');
        const session = {
            recordingId: nextId('recording'),
            providerId: provider.participantId,
            state: 'active',
            consentState: 'user-action',
            requesterId: safeId(payload.requesterId || 'user', 'user'),
            purpose: safeText(payload.purpose || 'recording', 80),
            durationMs: 0,
            storageSummary: { owner: 'provider', persistentReferenceStored: false, mediaOmitted: true },
            dependencies: safeDependencies(payload.dependencies || { audioInput: 'available', audioMonitoring: 'unknown' }),
            startedAt: now(),
            updatedAt: now(),
        };
        recordings.set(session.recordingId, session);
        return decision('handled', 'Recording started', { recording: publicRecording(session) });
    }
    function recordingStatus(payload) {
        const session = findRecording(payload);
        if (!session) return decision('no-target', 'Recording was not found');
        return decision('handled', 'Recording status inspected', { recording: publicRecording(session) });
    }
    function stopRecording(payload) {
        const session = findRecording(payload);
        if (!session || !recordings.has(session.recordingId)) return decision('no-target', 'Active recording was not found');
        session.state = 'stopped';
        session.durationMs = Math.max(0, safeNumber(payload.durationMs, session.durationMs || 0));
        session.updatedAt = now();
        return decision('handled', 'Recording stopped', { recording: publicRecording(session) });
    }
    function terminalRecording(payload, state, outcome) {
        const session = findRecording(payload);
        if (!session || !recordings.has(session.recordingId)) return decision('no-target', 'Active recording was not found');
        recordings.delete(session.recordingId);
        session.state = state;
        session.updatedAt = now();
        const terminal = publicRecording(session);
        bounded(terminalRecordings, terminal, 12);
        return decision(outcome, `Recording ${state}`, { recording: terminal });
    }
    function cleanupStaleRecordings() {
        let removed = 0;
        for (const [id, session] of recordings.entries()) {
            if (session.state === 'provider-unavailable' || session.state === 'stale') {
                recordings.delete(id);
                removed += 1;
            }
        }
        return decision('handled', 'Stale recordings cleaned up', { removed });
    }

    function handleCollaboration(commandName, payload) {
        if (commandName === 'create') return createCollaboration(payload);
        if (commandName === 'join') return joinCollaboration(payload);
        if (commandName === 'observe') return observeCollaboration(payload);
        if (commandName === 'leave') return leaveCollaboration(payload);
        if (commandName === 'forward-intent') return forwardCollaborationIntent(payload);
        if (commandName === 'inspect-session') return decision('handled', 'Collaboration session inspected', { session: publicCollaborationSession(findCollaboration(payload)) });
        if (commandName === 'cleanup-stale') return cleanupStaleCollaboration(payload);
        return decision('unsupported-command', `Unsupported collaboration command ${commandName}`);
    }
    function publicCollaborationSession(session) {
        if (!session) return null;
        return {
            sessionId: session.sessionId,
            providerId: session.providerId,
            state: session.state,
            localRole: session.localRole,
            participantCount: session.participants.size,
            observerCount: session.observers.size,
            permissions: session.permissions.slice(),
            permissionExpiresAt: session.permissionExpiresAt,
            recentIntents: session.recentIntents.slice(-8).map(item => ({ ...item })),
            startedAt: session.startedAt,
            updatedAt: session.updatedAt,
        };
    }
    function findCollaboration(payload) {
        const id = safeId(payload.sessionId || payload.collaborationId || '', '');
        if (id) return collaborationSessions.get(id) || null;
        return Array.from(collaborationSessions.values())[0] || null;
    }
    function createCollaboration(payload) {
        if (!needsUserAction(payload)) return decision('user-action-required', 'Fresh collaboration sessions require visible user action');
        const provider = selectProvider('collaboration', payload);
        if (!provider) return decision('provider-selection-required', 'No collaboration provider is available');
        const session = {
            sessionId: nextId('collaboration'),
            providerId: provider.participantId,
            state: 'active',
            localRole: safeId(payload.localRole || 'host', 'host'),
            participants: new Set([safeId(payload.requesterId || 'user', 'user')]),
            observers: new Set(),
            permissions: asArray(payload.allowedActionClasses || payload.permissions).map(item => safeId(item, '')).filter(Boolean).slice(0, 16),
            permissionExpiresAt: safeText(payload.permissionExpiresAt || 'session-end', 80),
            recentIntents: [],
            startedAt: now(),
            updatedAt: now(),
        };
        collaborationSessions.set(session.sessionId, session);
        return decision('handled', 'Collaboration session created', { session: publicCollaborationSession(session) });
    }
    function joinCollaboration(payload) {
        if (!needsUserAction(payload)) return decision('user-action-required', 'Joining collaboration requires visible user action');
        const session = findCollaboration(payload);
        if (!session) return decision('no-target', 'Collaboration session was not found');
        session.participants.add(safeId(payload.requesterId || 'participant', 'participant'));
        session.updatedAt = now();
        return decision('handled', 'Collaboration session joined', { session: publicCollaborationSession(session) });
    }
    function observeCollaboration(payload) {
        const session = findCollaboration(payload);
        if (!session) return decision('no-target', 'Collaboration session was not found');
        const observerId = safeId(payload.observerId || payload.requesterId || 'observer', 'observer');
        session.observers.add(observerId);
        session.participants.add(observerId);
        session.updatedAt = now();
        return decision('handled', 'Collaboration observer attached', { session: publicCollaborationSession(session) });
    }
    function leaveCollaboration(payload) {
        const session = findCollaboration(payload);
        if (!session) return decision('no-target', 'Collaboration session was not found');
        collaborationSessions.delete(session.sessionId);
        session.state = 'ended';
        session.permissions = [];
        session.updatedAt = now();
        return decision('stopped', 'Collaboration permissions expired and session ended', { session: publicCollaborationSession(session) });
    }
    function forwardCollaborationIntent(payload) {
        const session = findCollaboration(payload);
        if (!session) return decision('no-target', 'Collaboration session was not found');
        const actionClass = safeId(payload.actionClass || `${payload.targetDomain || 'unknown'}.${payload.command || 'unknown'}`, 'unknown');
        const permitted = session.permissions.includes(actionClass);
        const item = {
            actionClass,
            targetDomain: safeId(payload.targetDomain || 'unknown', 'unknown'),
            command: safeId(payload.command || 'unknown', 'unknown'),
            status: permitted ? 'handled' : 'denied',
            timestamp: now(),
        };
        bounded(session.recentIntents, item, 20);
        session.updatedAt = now();
        return decision(permitted ? 'handled' : 'denied', permitted ? 'Remote intent forwarded safely' : 'Remote intent was outside session permissions', { intent: item });
    }
    function cleanupStaleCollaboration() {
        let removed = 0;
        for (const [id, session] of collaborationSessions.entries()) {
            if (session.state === 'stale' || session.state === 'provider-unavailable') {
                collaborationSessions.delete(id);
                removed += 1;
            }
        }
        return decision('handled', 'Stale collaboration sessions cleaned up', { removed });
    }

    function conflictsForDomain(domain) {
        const out = [];
        if (domain === 'audio-effects') {
            const byRoutePriority = new Map();
            for (const record of selectableParticipants('audio-effects', 'provider')) {
                const key = `${record.routeKey}::${record.priority}`;
                const list = byRoutePriority.get(key) || [];
                list.push(record);
                byRoutePriority.set(key, list);
            }
            for (const [key, list] of byRoutePriority.entries()) {
                if (list.length > 1) {
                    const [routeKey] = key.split('::');
                    out.push({ domain, type: 'exclusive-route-provider-conflict', routeKey, participants: list.map(item => item.participantId), status: 'blocked' });
                }
            }
        }
        for (const domainNameValue of [domain]) {
            const nativeByLogical = new Map();
            for (const record of Array.from(participants.values()).filter(item => item.domain === domainNameValue && item.enabled && item.sourceMode === 'native' && item.role === 'provider')) {
                const key = `${record.role}::${record.logicalKey}`;
                const list = nativeByLogical.get(key) || [];
                list.push(record);
                nativeByLogical.set(key, list);
            }
            for (const list of nativeByLogical.values()) if (list.length > 1) out.push({ domain, type: 'duplicate-native-provider', participants: list.map(item => item.participantId), status: 'warning' });
        }
        return out;
    }
    function migrationGates() {
        return DOMAIN_NAMES.map(domain => {
            const domainParticipants = Array.from(participants.values()).filter(item => item.domain === domain);
            const nativeCoverage = domainParticipants.some(item => item.sourceMode === 'native' && item.enabled && item.availability === 'available');
            const domainBridges = bridgeList().filter(item => item.domain === domain);
            const expectedBridgeHits = domainBridges.filter(item => item.expected).reduce((sum, item) => sum + item.hitCount, 0);
            const unexpectedBridgeHits = domainBridges.filter(item => !item.expected).reduce((sum, item) => sum + item.hitCount, 0);
            const unsupportedLegacyHits = domainBridges.filter(item => item.status === 'unsupported').reduce((sum, item) => sum + item.hitCount, 0);
            const conflicts = conflictsForDomain(domain);
            const unavailableDependencies = domainParticipants.reduce((sum, item) => sum + Object.values(item.dependencies || {}).filter(value => ['unavailable', 'failed', 'degraded'].includes(value)).length, 0)
                + dependencyIssuesInActiveState(domain);
            const duplicateOwnershipRisks = conflicts.filter(item => item.type.includes('duplicate') || item.type.includes('exclusive')).length;
            const recentIssues = recentOutcomes.filter(item => item.domain === domain && TERMINAL_OR_CRITICAL.has(item.status)).slice(-8).length;
            const blockers = [];
            if (!nativeCoverage) blockers.push('missing-native-coverage');
            if (unexpectedBridgeHits) blockers.push('unexpected-bridge-hits');
            if (unsupportedLegacyHits) blockers.push('unsupported-legacy-hits');
            if (duplicateOwnershipRisks) blockers.push('duplicate-ownership-risk');
            if (unavailableDependencies) blockers.push('unavailable-dependencies');
            if (conflicts.length) blockers.push('active-conflicts');
            const status = blockers.length ? 'blocked' : (expectedBridgeHits || recentIssues ? 'watch' : 'ready');
            return {
                domain,
                status,
                readyForRemoval: status === 'ready',
                nativeCoverage,
                expectedBridgeHits,
                unexpectedBridgeHits,
                unsupportedLegacyHits,
                duplicateOwnershipRisks,
                unavailableDependencies,
                activeConflicts: conflicts.length,
                recentIssues,
                blockers,
            };
        });
    }
    function dependencyIssuesInActiveState(domain) {
        const state = activeState(domain);
        return JSON.stringify(state).match(/unavailable|failed|degraded/g)?.length || 0;
    }
    function domainSummary(domain) {
        const domainParticipants = Array.from(participants.values()).filter(item => item.domain === domain);
        const active = activeState(domain);
        const activeCount = Object.values(active).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
        return {
            domain,
            participantCount: domainParticipants.length,
            nativeCount: domainParticipants.filter(item => item.sourceMode === 'native').length,
            compatibilityCount: domainParticipants.filter(item => item.sourceMode === 'compatibility').length,
            activeCount,
            bridgeHits: bridgeList().filter(item => item.domain === domain).reduce((sum, item) => sum + item.hitCount, 0),
            recentIssueCount: recentOutcomes.filter(item => item.domain === domain && TERMINAL_OR_CRITICAL.has(item.status)).length,
        };
    }
    function recentCriticalOutcomes() {
        const out = [];
        for (const domain of DOMAIN_NAMES) {
            const critical = recentOutcomes.filter(item => item.domain === domain && TERMINAL_OR_CRITICAL.has(item.status)).slice(-8);
            const fallback = recentOutcomes.filter(item => item.domain === domain).slice(-5);
            out.push(...(critical.length >= 5 ? critical : [...fallback, ...critical]).slice(-8));
        }
        return out.map(publicOutcome);
    }
    function knownBridgeInventory() { return DOMAIN_NAMES.flatMap(domain => KNOWN_BRIDGES[domain]); }
    function snapshotDiagnostics(options = {}) {
        const snapshot = {
            schema: SCHEMA,
            version: 1,
            generatedAt: now(),
            domains: DOMAIN_NAMES.map(domainSummary),
            participants: Array.from(participants.values()).map(publicParticipant),
            activeState: Object.fromEntries(DOMAIN_NAMES.map(domain => [domain, activeState(domain)])),
            bridges: bridgeList(),
            knownBridgeInventory: knownBridgeInventory(),
            migrationGates: migrationGates(),
            recentOutcomes: recentOutcomes.slice(-60).map(publicOutcome),
            recentCriticalOutcomes: recentCriticalOutcomes(),
            conflicts: DOMAIN_NAMES.flatMap(conflictsForDomain),
            redactionNotes: REDACTION_NOTES.slice(),
            limits: { maxSnapshotBytes: MAX_SNAPSHOT_BYTES, maxOutcomes: MAX_OUTCOMES, maxBridges: MAX_BRIDGES },
        };
        trimSnapshot(snapshot);
        if (!options.lightweight) snapshot.snapshotBytes = JSON.stringify(snapshot).length;
        else snapshot.snapshotBytes = JSON.stringify(snapshot).length;
        return snapshot;
    }
    function trimSnapshot(snapshot) {
        let encoded = JSON.stringify(snapshot);
        while (encoded.length > MAX_SNAPSHOT_BYTES && snapshot.recentOutcomes.length > 20) {
            snapshot.recentOutcomes.shift();
            encoded = JSON.stringify(snapshot);
        }
        while (encoded.length > MAX_SNAPSHOT_BYTES && snapshot.bridges.length > 20) {
            snapshot.bridges.shift();
            encoded = JSON.stringify(snapshot);
        }
        while (encoded.length > MAX_SNAPSHOT_BYTES && snapshot.participants.length > 20) {
            snapshot.participants.shift();
            encoded = JSON.stringify(snapshot);
        }
    }

    function recordPluginHydration(plugin) {
        if (!plugin || !plugin.id) return;
        const pluginId = safeId(plugin.id, 'plugin');
        const lower = `${pluginId} ${plugin.name || ''}`.toLowerCase();
        const records = [];
        if (/practice|riff|stepmode|note|trainer|minigame|flappy/.test(lower)) records.push({ domain: 'practice-session', bridgeId: 'practice-session.legacy-practice-ui' });
        if (/nam|tone|midi|audio_engine|amp|effects/.test(lower)) records.push({ domain: 'audio-effects', bridgeId: /midi/.test(lower) ? 'audio-effects.legacy-midi-amp' : 'audio-effects.legacy-nam-routing' });
        if (/record|studio|diagnostic|note/.test(lower)) records.push({ domain: 'recording', bridgeId: /diagnostic/.test(lower) ? 'recording.legacy-diagnostics-capture' : 'recording.legacy-practice-take' });
        if (/multi|setlist|remote|collab/.test(lower)) records.push({ domain: 'collaboration', bridgeId: /setlist/.test(lower) ? 'collaboration.legacy-shared-setlist' : 'collaboration.legacy-multiplayer-room' });
        for (const record of records) recordBridgeHit({ ...record, pluginId, expected: true, legacySurface: 'plugin-hydration', reason: 'Legacy plugin surface mapped during migration' });
    }

    const api = {
        version: 1,
        schema: SCHEMA,
        domains: DOMAIN_NAMES.slice(),
        knownBridgeInventory,
        registerParticipant,
        unregisterParticipant,
        setParticipantEnabled,
        list: domainList,
        inspect: domainInspect,
        dispatch,
        command: dispatch,
        recordBridgeHit,
        recordUnsupportedLegacy(input = {}) { return recordBridgeHit({ ...input, expected: false, status: 'unsupported' }); },
        recordOutcome,
        migrationGates,
        snapshotDiagnostics,
        getDiagnostics: snapshotDiagnostics,
        snapshot: snapshotDiagnostics,
        safeValue,
        recordPluginHydration,
    };

    const sharedCommands = ['register-participant', 'unregister-participant', 'set-participant-enabled', 'list', 'inspect', 'record-bridge-hit', 'migration-gates'];
    const domainCommands = Object.freeze({
        'practice-session': ['start', 'update', 'pause', 'resume', 'end', 'inspect-session'],
        'audio-effects': ['select-chain', 'bypass', 'restore', 'fallback', 'inspect-route'],
        recording: ['start', 'status', 'stop', 'save', 'discard', 'cancel', 'failure', 'cleanup-stale'],
        collaboration: ['create', 'join', 'observe', 'forward-intent', 'leave', 'inspect-session', 'cleanup-stale'],
    });
    for (const domain of DOMAIN_NAMES) {
        const kind = PROVIDER_COORDINATOR_DOMAINS.has(domain) ? 'provider-coordinator' : 'command';
        capabilities.registerOwner(domain, {
            pluginId: HOST_PLUGIN_ID,
            kind,
            safety: domain === 'practice-session' ? 'safe' : 'sensitive',
            commands: [...sharedCommands, ...(domainCommands[domain] || [])],
            operations: domain === 'practice-session' ? [] : [`${domain}.provider-status`],
            events: [`${domain}:changed`, `${domain}:bridge-hit`, `${domain}:migration-gate-changed`],
            description: `Core host for promoted ${domain} candidate-domain coordination, bridge accounting, migration gates, and diagnostics.`,
            handlers: Object.fromEntries([...sharedCommands, ...(domainCommands[domain] || [])].map(commandName => [commandName, fromCapabilityHandler(domain)])),
        });
    }

    window.slopsmith.candidateDomains = api;
    contributeDiagnostics();
}());
