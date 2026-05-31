// Core note-detection capability domain host.
(function () {
    'use strict';

    window.slopsmith = window.slopsmith || {};
    const capabilities = window.slopsmith.capabilities;
    if (!capabilities || capabilities.version !== 1) return;
    if (window.slopsmith.noteDetection && window.slopsmith.noteDetection.version === 1) return;

    const SCHEMA = 'slopsmith.note_detection.diagnostics.v1';
    const OWNER_ID = 'core.note-detection';
    const SELECTED_PROVIDER_STORAGE_KEY = 'slopsmith.noteDetection.selectedProvider.v1';
    const MAX_REASON = 240;
    const MAX_LABEL = 120;
    const MAX_PROVIDERS = 50;
    const MAX_CONSUMERS = 50;
    const MAX_OUTCOMES = 20;
    const MIN_TERMINAL_OUTCOMES = 5;
    const MAX_BRIDGES = 20;
    const MAX_BYTES = 100 * 1024;
    const DEFAULT_CONFIDENCE_THRESHOLD = 0.70;
    const VISUAL_FRAME_MS = 17;

    const COMMANDS = Object.freeze([
        'register-provider', 'unregister-provider', 'list-providers', 'select-provider', 'inspect',
        'start', 'stop', 'attach-consumer', 'detach-consumer', 'record-judgment', 'update-calibration', 'record-bridge-hit',
    ]);
    const EVENTS = Object.freeze([
        'provider-registered', 'provider-unregistered', 'provider-unavailable', 'provider-selection-required',
        'starting', 'active', 'degraded', 'stopping', 'stopped', 'failed', 'denied', 'stale',
        'consumer-attached', 'consumer-detached', 'judgment', 'calibration-changed', 'bridge-hit',
    ]);
    const PROVIDER_OPERATIONS = Object.freeze([
        'detection.start', 'detection.stop', 'detection.status', 'detection.attach-consumer',
        'detection.detach-consumer', 'detection.get-calibration',
    ]);
    const STATES = new Set(['unavailable', 'idle', 'starting', 'active', 'degraded', 'stopping', 'stopped', 'failed', 'denied', 'stale']);
    const TERMINAL_STATES = new Set(['stopped', 'failed', 'denied', 'stale', 'unavailable']);
    const ACTIVE_STATES = new Set(['starting', 'active', 'degraded', 'stopping']);
    const JUDGMENT_STATES = new Set(['hit', 'active', 'miss', 'stale']);
    const AVAILABILITY = new Set(['available', 'unavailable', 'degraded', 'disabled', 'incompatible']);
    const SOURCE_MODES = new Set(['native', 'compatibility']);
    const DETAIL_LEVELS = new Set(['state-only', 'timing', 'confidence', 'calibration']);
    const CONSUMER_KINDS = new Set(['renderer', 'overlay', 'practice', 'scorer', 'diagnostic', 'compatibility']);
    const FAILURE_CATEGORIES = new Set(['input-unavailable', 'permission-denied', 'unsupported-arrangement', 'unsupported-provider', 'low-confidence', 'calibration-insufficient', 'provider-unavailable', 'provider-failure', 'timeout', 'stale', 'unknown']);
    const OUTCOMES = new Set(['handled', 'denied', 'degraded', 'failed', 'stopped', 'unavailable', 'provider-selection-required', 'user-action-required', 'no-owner', 'no-handler', 'no-target', 'unsupported-command', 'unsupported-operation', 'incompatible', 'incompatible-version', 'validation-failed', 'stale', 'timeout']);
    const BRIDGE_IDS = new Set(['note-detection.legacy-start', 'note-detection.legacy-stop', 'note-detection.legacy-status', 'note-detection.legacy-calibration', 'note-detection.legacy-note-state-provider', 'note-detection.legacy-hit-miss-event']);
    const FORBIDDEN_KEY_RE = /(^|_|-)(raw|audio|buffer|buffers|sample|samples|waveform|fft|recording|recordings|deviceLabel|deviceId|hardwareId|stableHardwareId|path|filename|fileName|commandLine|command|secret|token|password|apiKey|api_key|private|payload|handle|nativeHandle|mediaStream|audioNode|node|stream|domNode|callback|function)(_|-|$)/i;
    const FORBIDDEN_TEXT_RE = /\b(raw[-_ ]?audio|audio[-_ ]?buffer|sample[s]?|waveform[s]?|recording[s]?|MediaStream|AudioNode|native[-_ ]?handle|device[-_ ]?label|hardware[-_ ]?id|provider[-_ ]?private)\b/gi;

    let sequence = 0;
    const providers = new Map();
    const consumers = new Map();
    const outcomes = [];
    const bridgeHits = new Map();
    const liveJudgments = new Map();
    const memoryStorage = new Map();
    let selectedProviderId = _readSelectedProvider();
    let currentSession = null;
    let calibration = null;
    let aggregateJudgments = _emptyAggregate();
    let nativeHighwayProviderInstalled = false;

    function _now() { return new Date().toISOString(); }
    function _clockMs() {
        const perf = window.performance;
        return perf && typeof perf.now === 'function' ? perf.now() : Date.now();
    }
    function _id(prefix) {
        sequence += 1;
        return `${prefix}-${sequence}`;
    }
    function _string(value, fallback = '') {
        const normalized = String(value == null ? '' : value).trim();
        return normalized || fallback;
    }
    function _number(value, fallback = null) {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric : fallback;
    }
    function _bool(value, fallback = false) {
        if (value === true || value === false) return value;
        return fallback;
    }
    function _plainObject(value) {
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }
    function _strings(value, limit = 30) {
        const out = [];
        const seen = new Set();
        for (const item of Array.isArray(value) ? value : []) {
            const normalized = _safeId(item, '');
            if (!normalized || seen.has(normalized)) continue;
            seen.add(normalized);
            out.push(normalized);
            if (out.length >= limit) break;
        }
        return out;
    }
    function _clone(value) {
        try { return JSON.parse(JSON.stringify(value)); }
        catch (_) { return null; }
    }
    function _redactString(value) {
        return _string(value)
            .replace(/\/Users\/[^\s/]+(?:\/[^\s]*)?/g, '[path]')
            .replace(/[A-Za-z]:\\[^\s]+/g, '[path]')
            .replace(/https?:\/\/[^\s?#]+[^\s]*/gi, '[url]')
            .replace(/\b(token|secret|password|api[_-]?key)=([^\s&]+)/gi, '$1=[redacted]')
            .replace(/\b[A-Za-z0-9._%+-]+\.(psarc|sloppak|wav|mp3|ogg|flac|zip|sqlite|db)\b/gi, '[file]')
            .replace(/\b(?:ffmpeg|vgmstream|rscli|python|node|uvicorn)\s+[^\n\r]*/gi, '[command]')
            .replace(FORBIDDEN_TEXT_RE, '[private]');
    }
    function _safeText(value, fallback = '', limit = MAX_REASON) {
        const normalized = _redactString(value).replace(/\s+/g, ' ').trim();
        return (normalized || fallback).slice(0, limit);
    }
    function _safeId(value, fallback = 'unknown') {
        return _string(value, fallback).replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 96) || fallback;
    }
    function _safeStringList(value) {
        return _strings(value).map(item => _safeText(item, item, 80));
    }
    function _containsForbidden(value, depth = 0) {
        if (value == null || depth > 6) return false;
        if (typeof value === 'function') return true;
        if (typeof value === 'string') return FORBIDDEN_TEXT_RE.test(value) || /\/Users\/|[A-Za-z]:\\|token=|secret=|password=|api[_-]?key=/i.test(value);
        if (Array.isArray(value)) return value.some(item => _containsForbidden(item, depth + 1));
        if (typeof value === 'object') {
            for (const [key, item] of Object.entries(value)) {
                if (_forbiddenKey(key)) return true;
                if (_containsForbidden(item, depth + 1)) return true;
            }
        }
        return false;
    }
    function _safeValue(value, depth = 0) {
        if (typeof value === 'string') return _safeText(value);
        if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (typeof value === 'function') return undefined;
        if (depth > 6) return '[truncated]';
        if (Array.isArray(value)) return value.slice(0, 30).map(item => _safeValue(item, depth + 1)).filter(item => item !== undefined);
        if (typeof value === 'object') {
            const out = {};
            for (const [key, item] of Object.entries(value).slice(0, 40)) {
                if (_forbiddenKey(key)) continue;
                const safeItem = _safeValue(item, depth + 1);
                if (safeItem !== undefined) out[_safeId(key, 'field')] = safeItem;
            }
            return out;
        }
        return '';
    }
    function _forbiddenKey(key) {
        const normalized = String(key || '');
        if (FORBIDDEN_KEY_RE.test(normalized)) return true;
        return /(raw|audio|buffer|sample|waveform|fft|recording|device|hardware|path|filename|command|secret|token|password|apiKey|private|payload|handle|mediaStream|audioNode|domNode|callback|function)/.test(normalized);
    }
    function _storageGet(key) {
        try {
            if (window.localStorage && typeof window.localStorage.getItem === 'function') return window.localStorage.getItem(key);
        } catch (_) {}
        return memoryStorage.has(key) ? memoryStorage.get(key) : null;
    }
    function _storageSet(key, value) {
        const normalized = String(value == null ? '' : value);
        try {
            if (window.localStorage && typeof window.localStorage.setItem === 'function') {
                window.localStorage.setItem(key, normalized);
                return 'available';
            }
        } catch (_) {}
        memoryStorage.set(key, normalized);
        return 'memory-fallback';
    }
    function _storageRemove(key) {
        try {
            if (window.localStorage && typeof window.localStorage.removeItem === 'function') window.localStorage.removeItem(key);
        } catch (_) {}
        memoryStorage.delete(key);
    }
    function _readSelectedProvider() {
        return _safeId(_storageGet(SELECTED_PROVIDER_STORAGE_KEY), '');
    }
    function _writeSelectedProvider(providerId) {
        selectedProviderId = _safeId(providerId, '');
        if (selectedProviderId) _storageSet(SELECTED_PROVIDER_STORAGE_KEY, selectedProviderId);
        else _storageRemove(SELECTED_PROVIDER_STORAGE_KEY);
    }
    function _handled(payload = {}, reason = '') { return { outcome: 'handled', payload, reason: reason || undefined }; }
    function _result(outcome, reason, payload = {}) {
        const normalized = OUTCOMES.has(outcome) ? outcome : 'failed';
        return { outcome: normalized, reason: _safeText(reason, normalized), payload };
    }
    function _emptyAggregate(sessionId = null) {
        return {
            sessionId,
            totals: { hit: 0, active: 0, miss: 0, stale: 0 },
            confidenceValues: [],
            timingErrors: [],
            freshness: { ignoredStale: 0, ignoredOutOfWindow: 0 },
            delivery: { count: 0, withinFrame: 0, maxDelayMs: 0 },
        };
    }
    function _aggregateSummary() {
        if (!aggregateJudgments || !aggregateJudgments.sessionId) return null;
        const confidenceValues = aggregateJudgments.confidenceValues.slice().sort((a, b) => a - b);
        const timingErrors = aggregateJudgments.timingErrors.slice().sort((a, b) => a - b);
        const timingMedian = _median(timingErrors);
        return {
            sessionId: aggregateJudgments.sessionId,
            totals: { ...aggregateJudgments.totals },
            confidence: {
                count: confidenceValues.length,
                median: _round(_median(confidenceValues)),
                lowCount: calibration ? confidenceValues.filter(value => value < calibration.confidenceThreshold).length : 0,
            },
            timingErrorMs: {
                count: timingErrors.length,
                median: _round(timingMedian),
                spread: _round(_spread(timingErrors)),
            },
            freshness: { ...aggregateJudgments.freshness },
            delivery: { ...aggregateJudgments.delivery },
        };
    }
    function _median(values) {
        if (!values.length) return null;
        const mid = Math.floor(values.length / 2);
        return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
    }
    function _spread(values) {
        if (values.length < 2) return null;
        return values[values.length - 1] - values[0];
    }
    function _round(value) {
        return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
    }
    function _emit(event, payload = {}) {
        const detail = { capability: 'note-detection', event, payload: _safeValue(payload) || {}, timestamp: _now() };
        try {
            if (window.slopsmith && typeof window.slopsmith.emit === 'function') window.slopsmith.emit(`note-detection:${event}`, detail);
            else window.dispatchEvent(new CustomEvent(`note-detection:${event}`, { detail }));
        } catch (_) {}
    }
    function _recordOutcome(operation, outcome, options = {}) {
        const entry = {
            operation: _safeId(operation, 'unknown'),
            outcome: OUTCOMES.has(outcome) ? outcome : 'failed',
            status: OUTCOMES.has(outcome) ? outcome : 'failed',
            providerId: options.providerId ? _safeId(options.providerId) : null,
            sessionId: options.sessionId ? _safeId(options.sessionId) : null,
            consumerId: options.consumerId ? _safeId(options.consumerId) : null,
            category: FAILURE_CATEGORIES.has(options.category) ? options.category : (options.category ? 'unknown' : null),
            safeReason: options.safeReason || options.reason ? _safeText(options.safeReason || options.reason) : null,
            terminal: !!options.terminal,
            timestamp: _now(),
        };
        outcomes.push(entry);
        const terminal = outcomes.filter(item => item.terminal).slice(-MIN_TERMINAL_OUTCOMES);
        while (outcomes.length > MAX_OUTCOMES && outcomes.length > terminal.length) {
            const dropIndex = outcomes.findIndex(item => !item.terminal || terminal.every(required => required !== item));
            if (dropIndex < 0) break;
            outcomes.splice(dropIndex, 1);
        }
        while (outcomes.length > MAX_OUTCOMES) outcomes.shift();
        _contributeDiagnostics();
        return entry;
    }
    function _operationHandlers(source) {
        return _plainObject(source.operationHandlers || source.handlers || source.operationsHandlers || source.operationsMap);
    }
    function _normalizeProvider(raw) {
        const source = _plainObject(raw);
        const providerId = _safeId(source.providerId || source.id, '');
        if (!providerId) return { error: 'providerId is required' };
        if (_containsForbidden(_metadataOnly(source))) return { error: 'Provider metadata contains forbidden private fields' };
        const version = _number(source.version, 1) || 1;
        if (version > 1) {
            return {
                provider: {
                    providerId,
                    pluginId: _safeId(source.pluginId || source.ownerPluginId || providerId, providerId),
                    label: _safeText(source.label || source.safeLabel || providerId, providerId, MAX_LABEL),
                    supportedInstruments: [],
                    supportedArrangements: [],
                    supportedJudgmentTypes: [],
                    inputRequirements: {},
                    calibrationSupport: {},
                    calibrationConfidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
                    availability: 'incompatible',
                    sourceMode: 'native',
                    safeReason: _safeText(source.safeReason || source.reason || 'Provider version is incompatible'),
                    operationHandlers: {},
                    lastSeenAt: _now(),
                },
                incompatible: true,
            };
        }
        const availability = AVAILABILITY.has(source.availability) ? source.availability : 'available';
        const sourceMode = SOURCE_MODES.has(source.sourceMode) ? source.sourceMode : 'native';
        const threshold = _number(source.calibrationConfidenceThreshold, DEFAULT_CONFIDENCE_THRESHOLD);
        return {
            provider: {
                providerId,
                pluginId: _safeId(source.pluginId || source.ownerPluginId || providerId, providerId),
                label: _safeText(source.label || source.safeLabel || providerId, providerId, MAX_LABEL),
                supportedInstruments: _safeStringList(source.supportedInstruments || source.instruments),
                supportedArrangements: _safeStringList(source.supportedArrangements || source.arrangements),
                supportedJudgmentTypes: _safeStringList(source.supportedJudgmentTypes || source.judgmentTypes).filter(type => ['hit', 'active', 'miss', 'timing-error', 'confidence', 'sustain-active', 'pitch-summary'].includes(type)),
                inputRequirements: _safeValue(source.inputRequirements || source.input || {}),
                calibrationSupport: _safeValue(source.calibrationSupport || {}),
                calibrationConfidenceThreshold: threshold >= 0 && threshold <= 1 ? threshold : DEFAULT_CONFIDENCE_THRESHOLD,
                availability,
                sourceMode,
                safeReason: source.safeReason || source.reason ? _safeText(source.safeReason || source.reason) : null,
                operationHandlers: _operationHandlers(source),
                lastSeenAt: _now(),
            },
        };
    }
    function _metadataOnly(source) {
        const copy = { ...source };
        delete copy.operationHandlers;
        delete copy.handlers;
        delete copy.operationsHandlers;
        delete copy.operationsMap;
        delete copy.operations;
        return copy;
    }
    function _providerSummary(provider) {
        return {
            providerId: provider.providerId,
            pluginId: provider.pluginId,
            label: provider.label,
            availability: provider.availability,
            supportedInstruments: provider.supportedInstruments.slice(),
            supportedArrangements: provider.supportedArrangements.slice(),
            supportedJudgmentTypes: provider.supportedJudgmentTypes.slice(),
            inputRequirements: _clone(provider.inputRequirements) || {},
            calibrationSupport: _clone(provider.calibrationSupport) || {},
            calibrationConfidenceThreshold: provider.calibrationConfidenceThreshold,
            sourceMode: provider.sourceMode,
            safeReason: provider.safeReason || null,
            lastSeenAt: provider.lastSeenAt,
        };
    }
    function _normalizeConsumer(raw, sessionId = '') {
        const source = _plainObject(raw);
        const consumerId = _safeId(source.consumerId || source.id || source.requester || source.requesterId, '');
        if (!consumerId) return { error: 'consumerId is required' };
        const detailLevel = DETAIL_LEVELS.has(source.detailLevel) ? source.detailLevel : 'state-only';
        const kind = CONSUMER_KINDS.has(source.kind) ? source.kind : 'practice';
        return {
            consumer: {
                consumerId,
                pluginId: _safeId(source.pluginId || source.ownerPluginId || source.requester || consumerId, consumerId),
                kind,
                detailLevel,
                requiredJudgmentTypes: _safeStringList(source.requiredJudgmentTypes || source.requestedJudgmentTypes),
                sessionId: _safeId(source.sessionId || sessionId, ''),
                attachedAt: source.attachedAt || _now(),
                safeReason: source.safeReason || source.reason ? _safeText(source.safeReason || source.reason) : null,
            },
        };
    }
    function _consumerSummary(consumer) {
        return {
            consumerId: consumer.consumerId,
            pluginId: consumer.pluginId,
            kind: consumer.kind,
            detailLevel: consumer.detailLevel,
            requiredJudgmentTypes: consumer.requiredJudgmentTypes.slice(),
            sessionId: consumer.sessionId || '',
            attachedAt: consumer.attachedAt,
            safeReason: consumer.safeReason || null,
        };
    }
    function _arrangementRef(raw) {
        const source = _plainObject(raw);
        return {
            arrangementId: _safeId(source.arrangementId || source.id || source.arrangement || 'unknown', 'unknown'),
            instrument: _safeId(source.instrument || source.kind || 'unknown', 'unknown'),
            arrangementIndex: _number(source.arrangementIndex, null),
        };
    }
    function _compatibleProvider(provider, arrangementRef = {}) {
        if (!provider || provider.availability !== 'available' && provider.availability !== 'degraded') return false;
        const instrument = _safeId(arrangementRef.instrument, 'unknown');
        if (provider.supportedInstruments.length && instrument !== 'unknown' && !provider.supportedInstruments.includes(instrument)) return false;
        const arrangement = _safeId(arrangementRef.arrangementId, 'unknown');
        if (provider.supportedArrangements.length && arrangement !== 'unknown' && !provider.supportedArrangements.includes(arrangement)) return false;
        return true;
    }
    function _selectProvider(payload = {}) {
        const arrangementRef = _arrangementRef(payload.arrangementRef || payload.arrangement || {});
        const candidates = Array.from(providers.values()).filter(provider => _compatibleProvider(provider, arrangementRef));
        const explicit = _safeId(payload.providerId || payload.provider, '');
        if (explicit) {
            const provider = providers.get(explicit);
            if (!provider) return { outcome: 'no-target', reason: 'Provider was not found' };
            if (!_compatibleProvider(provider, arrangementRef)) return { outcome: 'unavailable', reason: provider.safeReason || 'Provider is not compatible', provider };
            return { provider };
        }
        if (selectedProviderId) {
            const provider = providers.get(selectedProviderId);
            if (provider && _compatibleProvider(provider, arrangementRef)) return { provider };
        }
        if (!candidates.length) return { outcome: providers.size ? 'unavailable' : 'no-owner', reason: providers.size ? 'No compatible note-detection provider is available' : 'No note-detection providers are registered' };
        if (candidates.length === 1) return { provider: candidates[0], autoSelected: true };
        return { outcome: 'provider-selection-required', reason: 'Multiple compatible note-detection providers are available', providers: candidates.map(_providerSummary) };
    }
    async function _callProvider(provider, operation, request) {
        if (!provider || !provider.operationHandlers || typeof provider.operationHandlers[operation] !== 'function') {
            return { outcome: 'no-handler', reason: `Provider has no ${operation} handler`, payload: {} };
        }
        try {
            const raw = await Promise.resolve(provider.operationHandlers[operation](_safeValue(request) || {}));
            const source = _plainObject(raw);
            const outcome = OUTCOMES.has(source.outcome) ? source.outcome : 'handled';
            return { outcome, status: source.status || source.state || outcome, reason: source.safeReason || source.reason || '', payload: _safeValue(source.summary || source.payload || source) || {} };
        } catch (err) {
            return { outcome: 'failed', reason: err && err.message ? err.message : String(err), payload: {} };
        }
    }
    function _sessionSummary(session = currentSession) {
        if (!session) return null;
        return {
            sessionId: session.sessionId,
            providerId: session.providerId,
            state: session.state,
            arrangementRef: _clone(session.arrangementRef),
            inputBinding: _clone(session.inputBinding),
            consumerIds: Array.from(consumers.values()).filter(consumer => consumer.sessionId === session.sessionId).map(consumer => consumer.consumerId),
            startedAt: session.startedAt,
            updatedAt: session.updatedAt,
            terminalAt: session.terminalAt || null,
            terminalOutcome: session.terminalOutcome || null,
            safeReason: session.safeReason || null,
            sourceMode: session.sourceMode || 'native',
            startElapsedMs: session.startElapsedMs == null ? null : _round(session.startElapsedMs),
        };
    }
    function _isCompatibleSession(provider, arrangementRef) {
        if (!currentSession || !ACTIVE_STATES.has(currentSession.state)) return false;
        if (provider && currentSession.providerId !== provider.providerId) return false;
        const currentArrangement = currentSession.arrangementRef || {};
        const nextArrangement = _arrangementRef(arrangementRef || {});
        if (nextArrangement.arrangementId !== 'unknown' && currentArrangement.arrangementId !== nextArrangement.arrangementId) return false;
        if (nextArrangement.instrument !== 'unknown' && currentArrangement.instrument !== nextArrangement.instrument) return false;
        return true;
    }
    function _safeInputBinding(source) {
        const input = _plainObject(source);
        return {
            bindingId: _safeId(input.bindingId || input.openSessionId || input.sourceRef || input.logicalSourceKey || _id('input-binding'), 'input-binding'),
            sourceRef: _safeId(input.sourceRef || input.openSessionId || input.logicalSourceKey || input.sourceId || 'unknown', 'unknown'),
            channelShape: _safeId(input.channelShape || input.requiredChannelShape || input.channelSummary && input.channelSummary.channelShape || 'unknown', 'unknown'),
            permissionState: _safeId(input.permissionState || input.permission || (input.outcome === 'denied' ? 'denied' : 'unknown'), 'unknown'),
            availability: AVAILABILITY.has(input.availability) ? input.availability : (input.outcome === 'denied' ? 'unavailable' : 'available'),
            safeReason: input.safeReason || input.reason ? _safeText(input.safeReason || input.reason) : null,
        };
    }
    async function _openOrAttachInput(payload, provider, requesterId, authorization) {
        const input = _plainObject(payload.input || {});
        const requiredChannelShape = _safeId(input.requiredChannelShape || provider.inputRequirements.channelShape || provider.inputRequirements.requiredChannelShape || 'mono', 'mono');
        if (input.openSessionId || input.sourceRef) {
            return { outcome: 'handled', binding: _safeInputBinding({ ...input, requiredChannelShape, availability: 'available' }) };
        }
        if (authorization !== 'user-action') {
            const existing = await _findExistingInputSession(requiredChannelShape);
            if (existing) return { outcome: 'handled', binding: existing };
            return { outcome: 'user-action-required', category: 'permission-denied', reason: 'Fresh detection start requires user action or an already-open compatible input session' };
        }
        const hasAudioInput = capabilities.snapshotDiagnostics().pipelines.some(pipeline => pipeline.name === 'audio-input');
        if (!hasAudioInput) {
            return { outcome: 'handled', binding: _safeInputBinding({ sourceRef: 'provider-owned', requiredChannelShape, permissionState: 'unknown', availability: 'available', safeReason: 'No audio-input owner was available; provider owns live input binding' }) };
        }
        const result = await capabilities.dispatch({
            capability: 'audio-input',
            command: 'open-source',
            source: 'note-detection',
            payload: {
                requesterId: `note-detection:${requesterId}`,
                purpose: 'note-detection',
                requiredChannelShape,
                authorization: 'user-action',
                logicalSourceKey: input.logicalSourceKey,
                sourceId: input.sourceId,
            },
            timeoutMs: 2100,
        });
        if (result.outcome === 'handled' || result.outcome === 'degraded') return { outcome: result.outcome, binding: _safeInputBinding({ ...(result.payload || {}), requiredChannelShape, permissionState: result.outcome === 'handled' ? 'granted' : 'unknown' }) };
        return { outcome: result.outcome || 'unavailable', category: _categoryFromOutcome(result.outcome), reason: result.reason || 'Audio input is unavailable' };
    }
    async function _findExistingInputSession(requiredChannelShape) {
        const hasAudioInput = capabilities.snapshotDiagnostics().pipelines.some(pipeline => pipeline.name === 'audio-input');
        if (!hasAudioInput) return null;
        const inspected = await capabilities.dispatch({ capability: 'audio-input', command: 'inspect', source: 'note-detection', timeoutMs: 2100 });
        const openSessions = inspected && inspected.payload && Array.isArray(inspected.payload.openSessions) ? inspected.payload.openSessions : [];
        const match = openSessions.find(session => !requiredChannelShape || requiredChannelShape === 'unknown' || session.channelShape === requiredChannelShape || session.channelShape === 'stereo' && requiredChannelShape === 'mono');
        return match ? _safeInputBinding({ ...match, permissionState: 'granted', availability: 'available' }) : null;
    }
    function _categoryFromOutcome(outcome) {
        if (outcome === 'denied' || outcome === 'user-action-required') return 'permission-denied';
        if (outcome === 'timeout') return 'timeout';
        if (outcome === 'stale') return 'stale';
        if (outcome === 'unavailable' || outcome === 'no-owner' || outcome === 'no-target') return 'input-unavailable';
        if (outcome === 'unsupported-command' || outcome === 'unsupported-operation' || outcome === 'incompatible') return 'unsupported-provider';
        if (outcome === 'failed') return 'provider-failure';
        return 'unknown';
    }
    function _attachConsumerToSession(rawConsumer, sessionId) {
        const normalized = _normalizeConsumer({ ...rawConsumer, sessionId }, sessionId);
        if (normalized.error) return normalized;
        const consumer = normalized.consumer;
        const provider = currentSession && providers.get(currentSession.providerId);
        if (provider && consumer.requiredJudgmentTypes.length) {
            const unsupported = consumer.requiredJudgmentTypes.filter(type => !provider.supportedJudgmentTypes.includes(type));
            if (unsupported.length) consumer.safeReason = `Unsupported judgment detail degraded: ${unsupported.join(', ')}`;
        }
        consumers.set(consumer.consumerId, consumer);
        _emit('consumer-attached', { consumer: _consumerSummary(consumer), session: _sessionSummary() });
        _contributeDiagnostics();
        return { consumer };
    }
    async function registerProvider(payload = {}) {
        const rawProvider = _plainObject(payload.provider || payload);
        const normalized = _normalizeProvider(rawProvider);
        if (normalized.error) {
            _recordOutcome('register-provider', 'validation-failed', { reason: normalized.error, category: 'unknown' });
            return _result('validation-failed', normalized.error);
        }
        providers.set(normalized.provider.providerId, normalized.provider);
        if (normalized.incompatible) {
            _recordOutcome('register-provider', 'incompatible-version', { providerId: normalized.provider.providerId, reason: normalized.provider.safeReason, category: 'unsupported-provider' });
            _contributeDiagnostics();
            return _result('incompatible-version', normalized.provider.safeReason, { provider: _providerSummary(normalized.provider) });
        }
        _emit(normalized.provider.availability === 'available' ? 'provider-registered' : 'provider-unavailable', { provider: _providerSummary(normalized.provider) });
        const registrationOutcome = normalized.provider.availability === 'available' ? 'handled' : normalized.provider.availability === 'degraded' ? 'degraded' : 'unavailable';
        _recordOutcome('register-provider', registrationOutcome, { providerId: normalized.provider.providerId, reason: normalized.provider.safeReason, category: normalized.provider.availability === 'available' ? null : 'provider-unavailable' });
        _contributeDiagnostics();
        if (registrationOutcome !== 'handled') return _result(registrationOutcome, normalized.provider.safeReason || `Provider is ${normalized.provider.availability}`, { provider: _providerSummary(normalized.provider) });
        return _handled({ provider: _providerSummary(normalized.provider) });
    }
    async function unregisterProvider(payload = {}) {
        const providerId = _safeId(payload.providerId || payload.id, '');
        if (!providerId || !providers.has(providerId)) return _result('no-target', 'Provider was not found');
        providers.delete(providerId);
        if (selectedProviderId === providerId) _writeSelectedProvider('');
        if (currentSession && currentSession.providerId === providerId && ACTIVE_STATES.has(currentSession.state)) {
            await _terminalSession('unavailable', 'Provider was unregistered', 'provider-unavailable');
        }
        _emit('provider-unregistered', { providerId });
        _contributeDiagnostics();
        return _handled({ providerId });
    }
    async function listProviders() {
        return _handled({ providers: Array.from(providers.values()).slice(0, MAX_PROVIDERS).map(_providerSummary), selectedProvider: selectedProviderId || null });
    }
    async function selectProvider(payload = {}, requester = 'unknown') {
        const providerId = _safeId(payload.providerId || payload.id, '');
        if (!providerId) return _result('validation-failed', 'providerId is required');
        const provider = providers.get(providerId);
        if (!provider) return _result('no-target', 'Provider was not found');
        _writeSelectedProvider(providerId);
        _recordOutcome('select-provider', provider.availability === 'available' ? 'handled' : 'unavailable', { providerId, reason: provider.safeReason, category: provider.availability === 'available' ? null : 'provider-unavailable' });
        _contributeDiagnostics();
        return _handled({ provider: _providerSummary(provider), selectedProvider: providerId, requester: _safeId(requester) });
    }
    async function inspect() {
        return _handled(snapshot());
    }
    async function start(payload = {}, requester = 'unknown') {
        const selection = _selectProvider(payload);
        if (!selection.provider) {
            const outcome = selection.outcome || 'unavailable';
            if (outcome === 'provider-selection-required') _emit('provider-selection-required', { providers: selection.providers || [] });
            _recordOutcome('start', outcome, { reason: selection.reason, category: outcome === 'provider-selection-required' ? 'unsupported-provider' : 'provider-unavailable' });
            return _result(outcome, selection.reason || outcome, { providers: selection.providers || [] });
        }
        const provider = selection.provider;
        const arrangementRef = _arrangementRef(payload.arrangementRef || payload.arrangement || {});
        const requesterId = _safeId(payload.consumerId || payload.requester || requester, requester || 'unknown');
        const consumerPayload = { consumerId: requesterId, requester, pluginId: payload.pluginId || requester, kind: payload.kind || 'practice', requestedJudgmentTypes: payload.requestedJudgmentTypes || payload.requiredJudgmentTypes };
        if (_isCompatibleSession(provider, arrangementRef)) {
            const attached = _attachConsumerToSession(consumerPayload, currentSession.sessionId);
            if (attached.error) return _result('validation-failed', attached.error);
            return _handled({ session: _sessionSummary(), consumer: _consumerSummary(attached.consumer), attached: true });
        }
        const needsInput = Object.keys(_plainObject(provider.inputRequirements)).length > 0 || Object.keys(_plainObject(payload.input)).length > 0;
        const authorization = _string(payload.authorization || payload.auth, 'background');
        let inputBinding = null;
        if (needsInput) {
            const input = await _openOrAttachInput(payload, provider, requesterId, authorization);
            if (input.outcome !== 'handled' && input.outcome !== 'degraded') {
                _recordOutcome('start', input.outcome, { providerId: provider.providerId, consumerId: requesterId, reason: input.reason, category: input.category });
                return _result(input.outcome, input.reason, { provider: _providerSummary(provider) });
            }
            inputBinding = input.binding;
        } else if (authorization !== 'user-action' && !payload.allowBackgroundStart) {
            _recordOutcome('start', 'user-action-required', { providerId: provider.providerId, consumerId: requesterId, reason: 'Fresh detection start requires user action', category: 'permission-denied' });
            return _result('user-action-required', 'Fresh detection start requires user action');
        }
        const startedAtMs = _clockMs();
        currentSession = {
            sessionId: _id('detection-session'),
            providerId: provider.providerId,
            state: 'starting',
            arrangementRef,
            inputBinding,
            startedAt: _now(),
            updatedAt: _now(),
            terminalAt: null,
            terminalOutcome: null,
            safeReason: null,
            sourceMode: provider.sourceMode,
            startElapsedMs: null,
        };
        aggregateJudgments = _emptyAggregate(currentSession.sessionId);
        calibration = _calibrationFromProvider(provider, currentSession.sessionId);
        liveJudgments.clear();
        _emit('starting', { session: _sessionSummary() });
        const providerResult = await _callProvider(provider, 'detection.start', { sessionId: currentSession.sessionId, requesterId, arrangementRef, inputBinding, requestedJudgmentTypes: payload.requestedJudgmentTypes || [] });
        if (providerResult.outcome !== 'handled' && providerResult.outcome !== 'degraded') {
            await _terminalSession(providerResult.outcome === 'denied' ? 'denied' : providerResult.outcome === 'unavailable' ? 'unavailable' : 'failed', providerResult.reason || 'Provider failed to start', _categoryFromOutcome(providerResult.outcome));
            return _result(providerResult.outcome, providerResult.reason || 'Provider failed to start', { session: _sessionSummary() });
        }
        currentSession.state = providerResult.outcome === 'degraded' || providerResult.status === 'degraded' ? 'degraded' : 'active';
        currentSession.updatedAt = _now();
        currentSession.startElapsedMs = Math.max(0, _clockMs() - startedAtMs);
        const attached = _attachConsumerToSession(consumerPayload, currentSession.sessionId);
        if (attached.error) return _result('validation-failed', attached.error);
        _installHighwayAdapter();
        _emit(currentSession.state, { session: _sessionSummary(), consumer: _consumerSummary(attached.consumer) });
        _recordOutcome('start', currentSession.state === 'degraded' ? 'degraded' : 'handled', { providerId: provider.providerId, sessionId: currentSession.sessionId, consumerId: requesterId, reason: currentSession.startElapsedMs > 2000 ? 'Detection start exceeded 2 seconds' : null, category: currentSession.startElapsedMs > 2000 ? 'timeout' : null });
        _contributeDiagnostics();
        return _handled({ session: _sessionSummary(), consumer: _consumerSummary(attached.consumer), startElapsedMs: currentSession.startElapsedMs, withinStartBudget: currentSession.startElapsedMs <= 2000 });
    }
    function _calibrationFromProvider(provider, sessionId) {
        return {
            sessionId,
            sampleCount: 0,
            confidenceMedian: null,
            confidenceThreshold: provider.calibrationConfidenceThreshold,
            timingErrorMedianMs: null,
            timingErrorSpreadMs: null,
            status: 'insufficient-samples',
            stable: false,
            recommendedAdjustment: null,
            updatedAt: _now(),
        };
    }
    async function stop(payload = {}, requester = 'unknown') {
        const sessionId = _safeId(payload.sessionId || currentSession && currentSession.sessionId, '');
        if (!currentSession || sessionId !== currentSession.sessionId) return _result('no-target', 'Session was not found');
        const consumerId = _safeId(payload.consumerId || '', '');
        if (consumerId && consumers.has(consumerId) && payload.force !== true) return detachConsumer({ sessionId, consumerId }, requester);
        return _terminalSession('stopped', 'Detection stopped', null, requester);
    }
    async function attachConsumer(payload = {}, requester = 'unknown') {
        const sessionId = _safeId(payload.sessionId || currentSession && currentSession.sessionId, '');
        if (!currentSession || sessionId !== currentSession.sessionId || !ACTIVE_STATES.has(currentSession.state)) return _result(currentSession && TERMINAL_STATES.has(currentSession.state) ? 'stale' : 'no-target', 'No compatible active detection session exists');
        const attached = _attachConsumerToSession(payload.consumer || { ...payload, requester }, sessionId);
        if (attached.error) return _result('validation-failed', attached.error);
        const provider = providers.get(currentSession.providerId);
        await _callProvider(provider, 'detection.attach-consumer', { sessionId, consumer: _consumerSummary(attached.consumer) });
        return _handled({ session: _sessionSummary(), consumer: _consumerSummary(attached.consumer) });
    }
    async function detachConsumer(payload = {}, requester = 'unknown') {
        const sessionId = _safeId(payload.sessionId || currentSession && currentSession.sessionId, '');
        const consumerId = _safeId(payload.consumerId || payload.id, '');
        if (!currentSession || sessionId !== currentSession.sessionId) return _result('no-target', 'Session was not found');
        if (!consumerId || !consumers.has(consumerId)) return _result('no-target', 'Consumer was not attached');
        const consumer = consumers.get(consumerId);
        consumers.delete(consumerId);
        _emit('consumer-detached', { consumer: _consumerSummary(consumer), session: _sessionSummary() });
        const provider = providers.get(currentSession.providerId);
        await _callProvider(provider, 'detection.detach-consumer', { sessionId, consumerId });
        const remaining = Array.from(consumers.values()).filter(item => item.sessionId === sessionId);
        if (remaining.length) {
            _contributeDiagnostics();
            return _handled({ session: _sessionSummary(), detached: consumerId, remainingConsumers: remaining.length });
        }
        return _terminalSession('stopped', 'Final consumer detached', null, requester);
    }
    async function _terminalSession(state, reason, category = null, requester = 'system') {
        if (!currentSession) return _result('no-target', 'Session was not found');
        const provider = providers.get(currentSession.providerId);
        currentSession.state = state;
        currentSession.safeReason = _safeText(reason || state);
        currentSession.terminalAt = _now();
        currentSession.updatedAt = currentSession.terminalAt;
        currentSession.terminalOutcome = { status: state, category, safeReason: currentSession.safeReason };
        if (provider && state === 'stopped') await _callProvider(provider, 'detection.stop', { sessionId: currentSession.sessionId, requester });
        if (currentSession.inputBinding && capabilities.snapshotDiagnostics().pipelines.some(pipeline => pipeline.name === 'audio-input')) {
            await capabilities.dispatch({ capability: 'audio-input', command: 'close-source', source: 'note-detection', payload: { requesterId: `note-detection:${requester}`, openSessionId: currentSession.inputBinding.sourceRef }, timeoutMs: 2100 });
        }
        consumers.clear();
        liveJudgments.clear();
        _clearHighwayAdapter();
        _emit(state, { session: _sessionSummary() });
        _recordOutcome(state === 'stopped' ? 'stop' : 'session-terminal', state, { providerId: currentSession.providerId, sessionId: currentSession.sessionId, reason: currentSession.safeReason, category, terminal: true });
        _contributeDiagnostics();
        return _result(state === 'stopped' ? 'stopped' : state, currentSession.safeReason, { session: _sessionSummary() });
    }
    function _noteKeyFromJudgment(judgment) {
        const noteRef = _safeId(judgment.noteRef || judgment.id || '', '');
        if (noteRef) return noteRef;
        const stringValue = judgment.string != null ? judgment.string : judgment.s;
        const fretValue = judgment.fret != null ? judgment.fret : judgment.f;
        const chartTime = judgment.chartTime != null ? judgment.chartTime : judgment.t;
        if (chartTime == null || stringValue == null || fretValue == null) return '';
        return `${Number(chartTime)}_${Number(stringValue)}_${Number(fretValue)}`;
    }
    function _noteKeyFromNote(note, chartTime) {
        const source = _plainObject(note);
        const time = chartTime != null ? chartTime : source.t != null ? source.t : source.chartTime;
        const stringValue = source.s != null ? source.s : source.string;
        const fretValue = source.f != null ? source.f : source.fret;
        return `${Number(time)}_${Number(stringValue)}_${Number(fretValue)}`;
    }
    async function recordJudgment(payload = {}) {
        const sessionId = _safeId(payload.sessionId || currentSession && currentSession.sessionId, '');
        const providerId = _safeId(payload.providerId || currentSession && currentSession.providerId, '');
        if (!currentSession || sessionId !== currentSession.sessionId || providerId !== currentSession.providerId) return _result('no-target', 'Session/provider was not found');
        if (!ACTIVE_STATES.has(currentSession.state)) {
            aggregateJudgments.freshness.ignoredStale += 1;
            _recordOutcome('record-judgment', 'stale', { providerId, sessionId, reason: 'Judgment arrived for a stopped or stale session', category: 'stale' });
            return _result('stale', 'Session is not active');
        }
        const raw = _plainObject(payload.judgment || payload);
        const state = JUDGMENT_STATES.has(raw.state) ? raw.state : '';
        const noteRef = _noteKeyFromJudgment(raw);
        if (!state || !noteRef) return _result('validation-failed', 'Judgment requires state and safe note reference');
        const observedAtMs = _number(raw.observedAtMs, _clockMs());
        const deliveredAtMs = _clockMs();
        const deliveryDelayMs = Math.max(0, deliveredAtMs - observedAtMs);
        const confidence = _number(raw.confidence, null);
        const timingErrorMs = _number(raw.timingErrorMs, null);
        const normalized = {
            noteRef,
            chartTime: _number(raw.chartTime != null ? raw.chartTime : raw.t, null),
            state,
            confidence: confidence == null ? null : Math.max(0, Math.min(1, confidence)),
            timingErrorMs,
            sustainActive: _bool(raw.sustainActive, state === 'active'),
            freshness: raw.freshness === 'fading' || raw.freshness === 'stale' ? raw.freshness : 'fresh',
            alpha: raw.alpha == null ? 1 : Math.max(0, Math.min(1, _number(raw.alpha, 1) || 1)),
            color: typeof raw.color === 'string' ? _safeText(raw.color, '', 32) : null,
            observedAt: raw.observedAt || _now(),
            deliveredAt: _now(),
            deliveryDelayMs: _round(deliveryDelayMs),
        };
        liveJudgments.set(noteRef, normalized);
        if (normalized.chartTime != null && raw.s != null && raw.f != null) liveJudgments.set(`${normalized.chartTime}_${raw.s}_${raw.f}`, normalized);
        aggregateJudgments.totals[state] = (aggregateJudgments.totals[state] || 0) + 1;
        if (normalized.confidence != null) aggregateJudgments.confidenceValues.push(normalized.confidence);
        if (normalized.timingErrorMs != null) aggregateJudgments.timingErrors.push(normalized.timingErrorMs);
        aggregateJudgments.delivery.count += 1;
        if (deliveryDelayMs <= VISUAL_FRAME_MS) aggregateJudgments.delivery.withinFrame += 1;
        aggregateJudgments.delivery.maxDelayMs = Math.max(aggregateJudgments.delivery.maxDelayMs, _round(deliveryDelayMs));
        currentSession.updatedAt = _now();
        _emit('judgment', { sessionId, providerId, judgment: normalized });
        _contributeDiagnostics();
        return _handled({ judgment: normalized, withinVisualFrame: deliveryDelayMs <= VISUAL_FRAME_MS });
    }
    async function updateCalibration(payload = {}) {
        const sessionId = _safeId(payload.sessionId || currentSession && currentSession.sessionId, '');
        const providerId = _safeId(payload.providerId || currentSession && currentSession.providerId, '');
        if (!currentSession || sessionId !== currentSession.sessionId || providerId !== currentSession.providerId) return _result('no-target', 'Session/provider was not found');
        if (!ACTIVE_STATES.has(currentSession.state)) return _result('stale', 'Session is not active');
        const provider = providers.get(providerId);
        const raw = _plainObject(payload.calibration || payload);
        const threshold = _validThreshold(raw.confidenceThreshold != null ? raw.confidenceThreshold : raw.calibrationConfidenceThreshold, provider ? provider.calibrationConfidenceThreshold : DEFAULT_CONFIDENCE_THRESHOLD);
        const sampleCount = Math.max(0, _number(raw.sampleCount, aggregateJudgments.timingErrors.length) || 0);
        const confidenceMedian = _number(raw.confidenceMedian, _median(aggregateJudgments.confidenceValues));
        const timingErrorMedianMs = _number(raw.timingErrorMedianMs, _median(aggregateJudgments.timingErrors));
        const timingErrorSpreadMs = _number(raw.timingErrorSpreadMs, _spread(aggregateJudgments.timingErrors));
        let status = 'stable';
        if (sampleCount < 20) status = 'insufficient-samples';
        else if (confidenceMedian == null || confidenceMedian < threshold) status = 'low-confidence';
        const stable = status === 'stable';
        calibration = {
            sessionId,
            sampleCount,
            confidenceMedian: _round(confidenceMedian),
            confidenceThreshold: threshold,
            timingErrorMedianMs: _round(timingErrorMedianMs),
            timingErrorSpreadMs: _round(timingErrorSpreadMs),
            status,
            stable,
            recommendedAdjustment: stable ? _recommendedAdjustment(timingErrorMedianMs) : null,
            updatedAt: _now(),
        };
        _emit('calibration-changed', { calibration });
        _recordOutcome('update-calibration', stable ? 'handled' : 'degraded', { providerId, sessionId, category: stable ? null : (status === 'low-confidence' ? 'low-confidence' : 'calibration-insufficient'), reason: status });
        _contributeDiagnostics();
        return stable ? _handled({ calibration }) : _result('degraded', status, { calibration });
    }
    function _validThreshold(value, fallback) {
        const numeric = _number(value, fallback);
        return numeric >= 0 && numeric <= 1 ? numeric : DEFAULT_CONFIDENCE_THRESHOLD;
    }
    function _recommendedAdjustment(ms) {
        if (!Number.isFinite(ms)) return null;
        const magnitude = Math.min(250, Math.max(0, Math.abs(ms)));
        return {
            direction: ms > 0 ? 'later' : ms < 0 ? 'earlier' : 'none',
            magnitudeRangeMs: [Math.max(0, Math.round(magnitude - 10)), Math.round(magnitude + 10)],
        };
    }
    async function recordBridgeHit(payload = {}) {
        const source = _plainObject(payload.hit || payload);
        const bridgeId = BRIDGE_IDS.has(source.bridgeId) ? source.bridgeId : _safeId(source.bridgeId || 'note-detection.legacy-note-state-provider');
        if (!BRIDGE_IDS.has(bridgeId)) return _result('validation-failed', 'Unknown note-detection bridge id');
        const current = bridgeHits.get(bridgeId) || {
            bridgeId,
            legacySurface: _safeText(source.legacySurface || bridgeId, bridgeId, 120),
            operation: _safeId(source.operation || 'observe', 'observe'),
            providerId: source.providerId ? _safeId(source.providerId) : null,
            sessionId: source.sessionId ? _safeId(source.sessionId) : null,
            status: _safeId(source.status || 'observed', 'observed'),
            hitCount: 0,
            supersededBy: source.supersededBy ? _safeId(source.supersededBy) : null,
            safeReason: _safeText(source.safeReason || source.reason || 'Legacy note-detection surface observed'),
            lastHitAt: _now(),
        };
        current.operation = _safeId(source.operation || current.operation, current.operation);
        current.providerId = source.providerId ? _safeId(source.providerId) : current.providerId;
        current.sessionId = source.sessionId ? _safeId(source.sessionId) : current.sessionId;
        current.status = _safeId(source.status || current.status, current.status);
        current.supersededBy = source.supersededBy ? _safeId(source.supersededBy) : current.supersededBy;
        current.hitCount = Math.min(9999, current.hitCount + 1);
        current.lastHitAt = _now();
        bridgeHits.set(bridgeId, current);
        while (bridgeHits.size > MAX_BRIDGES) bridgeHits.delete(bridgeHits.keys().next().value);
        _emit('bridge-hit', { bridge: _clone(current) });
        _recordOutcome('record-bridge-hit', 'handled', { providerId: current.providerId, sessionId: current.sessionId, reason: current.safeReason });
        _contributeDiagnostics();
        return _handled({ bridge: _clone(current) });
    }
    function _installHighwayAdapter() {
        const highway = window.highway;
        if (!highway || typeof highway.setNoteStateProvider !== 'function') return;
        highway.setNoteStateProvider((note, chartTime) => {
            const state = liveJudgments.get(_noteKeyFromNote(note, chartTime));
            if (!state || state.freshness === 'stale') return null;
            return { state: state.state, alpha: state.alpha == null ? 1 : state.alpha, color: state.color || null };
        });
        nativeHighwayProviderInstalled = true;
    }
    function _clearHighwayAdapter() {
        const highway = window.highway;
        if (nativeHighwayProviderInstalled && highway && typeof highway.setNoteStateProvider === 'function') highway.setNoteStateProvider(null);
        nativeHighwayProviderInstalled = false;
    }
    function _diagnosticBridgeHits() {
        return Array.from(bridgeHits.values()).slice(-MAX_BRIDGES).map(_clone);
    }
    function snapshot() {
        const data = {
            schema: SCHEMA,
            generatedAt: _now(),
            limits: { maxBytes: MAX_BYTES, maxRecentOutcomes: MAX_OUTCOMES, minTerminalOutcomes: MIN_TERMINAL_OUTCOMES, maxBridgeHits: MAX_BRIDGES },
            providers: Array.from(providers.values()).slice(0, MAX_PROVIDERS).map(_providerSummary),
            selectedProvider: selectedProviderId || null,
            currentSession: _sessionSummary(),
            consumers: Array.from(consumers.values()).slice(0, MAX_CONSUMERS).map(_consumerSummary),
            aggregateJudgments: _aggregateSummary(),
            calibration: calibration ? _clone(calibration) : null,
            recentOutcomes: outcomes.slice(-MAX_OUTCOMES).map(_clone),
            bridges: _diagnosticBridgeHits(),
            notes: [],
        };
        let safe = _safeValue(data) || data;
        let encoded = JSON.stringify(safe);
        while (encoded.length > MAX_BYTES && safe.recentOutcomes && safe.recentOutcomes.length > MIN_TERMINAL_OUTCOMES) {
            const dropIndex = safe.recentOutcomes.findIndex(outcome => !outcome.terminal);
            safe.recentOutcomes.splice(dropIndex >= 0 ? dropIndex : 0, 1);
            encoded = JSON.stringify(safe);
        }
        while (encoded.length > MAX_BYTES && safe.bridges && safe.bridges.length) {
            safe.bridges.shift();
            encoded = JSON.stringify(safe);
        }
        safe.snapshotBytes = encoded.length;
        return safe;
    }
    function _contributeDiagnostics() {
        const diagnostics = window.slopsmith && window.slopsmith.diagnostics;
        if (diagnostics && typeof diagnostics.contribute === 'function') {
            try { diagnostics.contribute('note-detection', snapshot()); }
            catch (_) {}
        }
    }
    function _payload(ctx) {
        const target = _plainObject(ctx && ctx.target);
        const payload = _plainObject(ctx && ctx.payload);
        return { ...payload, ...target };
    }
    function _handler(commandName, ctx = {}) {
        const payload = _payload(ctx);
        if (commandName === 'register-provider') return registerProvider(payload);
        if (commandName === 'unregister-provider') return unregisterProvider(payload);
        if (commandName === 'list-providers') return listProviders(payload);
        if (commandName === 'select-provider') return selectProvider(payload, ctx.requester);
        if (commandName === 'inspect') return inspect(payload);
        if (commandName === 'start') return start(payload, ctx.requester);
        if (commandName === 'stop') return stop(payload, ctx.requester);
        if (commandName === 'attach-consumer') return attachConsumer(payload, ctx.requester);
        if (commandName === 'detach-consumer') return detachConsumer(payload, ctx.requester);
        if (commandName === 'record-judgment') return recordJudgment(payload);
        if (commandName === 'update-calibration') return updateCalibration(payload);
        if (commandName === 'record-bridge-hit') return recordBridgeHit(payload);
        return _result('unsupported-command', `Unsupported note-detection command: ${commandName}`);
    }
    function _registerDomain() {
        capabilities.registerOwner('note-detection', {
            pluginId: OWNER_ID,
            kind: 'provider-coordinator',
            commands: COMMANDS,
            operations: PROVIDER_OPERATIONS,
            events: EVENTS,
            safety: 'sensitive',
            compatibility: 'shim-allowed',
            ownership: 'multi-provider',
            description: 'Coordinates live note-detection providers, shared consumers, calibration summaries, highway compatibility bridges, audio-input binding, and redaction-safe diagnostics.',
            handlers: Object.fromEntries(COMMANDS.map(commandName => [commandName, ctx => _handler(commandName, ctx)])),
        });
        if (typeof capabilities.registerCompatibilityShim === 'function') {
            for (const bridgeId of BRIDGE_IDS) {
                capabilities.registerCompatibilityShim({ shimId: bridgeId, capability: 'note-detection', source: OWNER_ID, legacySurface: bridgeId.replace('note-detection.', ''), status: 'expected', reason: 'Legacy note-detection surface tracked during native capability migration.' });
            }
        }
    }
    const api = {
        version: 1,
        registerProvider: provider => capabilities.dispatch({ capability: 'note-detection', command: 'register-provider', source: provider && provider.pluginId || 'note-detection-api', payload: { provider } }),
        unregisterProvider: providerId => capabilities.dispatch({ capability: 'note-detection', command: 'unregister-provider', source: 'note-detection-api', payload: { providerId } }),
        listProviders: () => capabilities.dispatch({ capability: 'note-detection', command: 'list-providers', source: 'note-detection-api' }),
        selectProvider: (providerId, options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'select-provider', source: options.requester || 'note-detection-api', payload: { ...options, providerId } }),
        inspect: (options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'inspect', source: options.requester || 'note-detection-api', payload: options }),
        start: (options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'start', source: options.requester || 'note-detection-api', payload: options, timeoutMs: options.timeoutMs || 2100 }),
        stop: (options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'stop', source: options.requester || 'note-detection-api', payload: options, timeoutMs: options.timeoutMs || 2100 }),
        attachConsumer: (options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'attach-consumer', source: options.requester || 'note-detection-api', payload: options }),
        detachConsumer: (options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'detach-consumer', source: options.requester || 'note-detection-api', payload: options, timeoutMs: options.timeoutMs || 2100 }),
        recordJudgment: (sessionId, judgment, options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'record-judgment', source: options.providerId || 'note-detection-api', payload: { ...options, sessionId, judgment } }),
        updateCalibration: (sessionId, calibrationPayload, options = {}) => capabilities.dispatch({ capability: 'note-detection', command: 'update-calibration', source: options.providerId || 'note-detection-api', payload: { ...options, sessionId, calibration: calibrationPayload } }),
        recordBridgeHit: hit => capabilities.dispatch({ capability: 'note-detection', command: 'record-bridge-hit', source: 'note-detection-api', payload: hit }),
        snapshot,
        getDiagnostics: snapshot,
    };

    window.slopsmith.noteDetection = api;
    _registerDomain();
    _contributeDiagnostics();
})();
