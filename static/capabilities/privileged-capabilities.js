// Core privileged-capabilities policy domain host.
(function () {
    'use strict';

    window.slopsmith = window.slopsmith || {};
    const capabilities = window.slopsmith.capabilities;
    if (!capabilities || capabilities.version !== 1) return;
    if (window.slopsmith.privilegedCapabilities && window.slopsmith.privilegedCapabilities.version === 1) return;

    const DOMAIN = 'privileged-capabilities';
    const OWNER_ID = 'core.privileged-capabilities';
    const SCHEMA = 'slopsmith.privileged_capabilities.diagnostics.v1';
    const STORAGE_KEY = 'slopsmith.privilegedCapabilities.selectedProviders.v1';
    const SNAPSHOT_BUDGET_BYTES = 100 * 1024;
    const MIN_CRITICAL_OUTCOMES = 5;
    const MAX_TEXT = 240;
    const MAX_LABEL = 120;

    const SURFACES = Object.freeze({
        BACKEND_ROUTE: 'backend-route',
        PLUGIN_LIFECYCLE: 'plugin-lifecycle',
        MEDIA: 'media-import-export',
        RECORDING: 'recording',
        EXTERNAL_SERVICE: 'external-service',
        SUBPROCESS: 'subprocess',
    });
    const SURFACE_LABELS = Object.freeze({
        [SURFACES.BACKEND_ROUTE]: 'Backend routes',
        [SURFACES.PLUGIN_LIFECYCLE]: 'Plugin lifecycle',
        [SURFACES.MEDIA]: 'Media import/export',
        [SURFACES.RECORDING]: 'Recording',
        [SURFACES.EXTERNAL_SERVICE]: 'External services',
        [SURFACES.SUBPROCESS]: 'Subprocess work',
    });
    const RISK_CLASSES = new Set(['local-data', 'plugin-mutation', 'recording', 'external-service', 'subprocess', 'combined']);
    const ROLES = new Set(['owner', 'coordinator', 'provider', 'requester', 'observer', 'handler', 'validator']);
    const AVAILABILITY = new Set(['available', 'degraded', 'unavailable', 'disabled', 'incompatible']);
    const CONFIRMATION_REQUIREMENTS = new Set(['required', 'not-required-for-inspection', 'covered-by-workflow-scope']);
    const COMPATIBILITY_MODES = new Set(['native', 'compatibility', 'superseded', 'unsupported-legacy']);
    const LIFECYCLE_STATES = new Set(['unavailable', 'idle', 'pending-confirmation', 'approved', 'queued', 'running', 'paused', 'cancellation-requested', 'completed', 'denied', 'cancelled', 'failed', 'timed-out', 'stale', 'orphaned', 'superseded', 'provider-unavailable', 'degraded']);
    const OUTCOMES = new Set(['handled', 'queued', 'completed', 'approved', 'denied', 'user-action-required', 'provider-selection-required', 'unavailable', 'incompatible', 'unsupported', 'validation-failed', 'cancelled', 'failed', 'timed-out', 'stale', 'orphaned', 'superseded', 'degraded', 'missing', 'mismatched', 'expired', 'blocked', 'no-target']);
    const BRIDGE_IDS = new Set(['privileged.legacy-backend-route', 'privileged.legacy-plugin-lifecycle', 'privileged.legacy-media-import-export', 'privileged.legacy-recording', 'privileged.legacy-external-service', 'privileged.legacy-subprocess', 'privileged.unsupported-legacy']);
    const OPERATION_CLASSES = new Set([
        'route.inspect', 'route.mutate', 'plugin.enable', 'plugin.disable', 'plugin.install', 'plugin.update', 'plugin.remove', 'plugin.reload',
        'plugin.dependency.install', 'plugin.dependency.update', 'plugin.dependency.remove', 'media.import', 'media.export',
        'recording.arm', 'recording.start', 'recording.stop', 'recording.import', 'recording.discard', 'recording.save', 'recording.cleanup',
        'service.request', 'service.download', 'subprocess.run', 'subprocess.status', 'inspect', 'status', 'migration-gates',
    ]);
    const SURFACE_BRIDGES = Object.freeze({
        [SURFACES.BACKEND_ROUTE]: 'privileged.legacy-backend-route',
        [SURFACES.PLUGIN_LIFECYCLE]: 'privileged.legacy-plugin-lifecycle',
        [SURFACES.MEDIA]: 'privileged.legacy-media-import-export',
        [SURFACES.RECORDING]: 'privileged.legacy-recording',
        [SURFACES.EXTERNAL_SERVICE]: 'privileged.legacy-external-service',
        [SURFACES.SUBPROCESS]: 'privileged.legacy-subprocess',
    });
    const RAW_KEY_RE = /(^|_)(path|filename|file|url|token|secret|password|apiKey|api_key|command|commandLine|env|environment|args|arguments|artifact|media|audio|buffer|recordingData|capture|handle|native|subprocessArgs|subprocessOutput|payload|private|raw)(_|$)/i;

    let sequence = 0;
    const participants = new Map();
    const selectedProviders = new Map();
    const confirmations = new Map();
    const scopes = new Map();
    const operations = new Map();
    const jobLinks = new Map();
    const bridgeHits = new Map();
    const migrationGates = new Map();
    const recentOutcomes = [];
    const memoryStorage = new Map();

    function _now() { return new Date().toISOString(); }
    function _id(prefix) { sequence += 1; return `${prefix}-${sequence}`; }
    function _plainObject(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
    function _string(value, fallback = '') { const s = String(value == null ? '' : value).trim(); return s || fallback; }
    function _bool(value, fallback = false) { return value === true || value === false ? value : fallback; }
    function _hash(value) {
        const input = _string(value, 'unknown');
        let h = 2166136261;
        for (let i = 0; i < input.length; i += 1) { h ^= input.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0).toString(36);
    }
    function _safeId(value, fallback = 'unknown') { return _string(value, fallback).replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 96) || fallback; }
    function _redactString(value) {
        return _string(value)
            .replace(/\/Users\/[^\s/]+(?:\/[^\s]*)?/g, '[path]')
            .replace(/[A-Za-z]:\\[^\s]+/g, '[path]')
            .replace(/https?:\/\/[^\s?#]+[^\s]*/gi, '[url]')
            .replace(/\b(token|secret|password|api[_-]?key)=([^\s&]+)/gi, '$1=[redacted]')
            .replace(/\b[A-Za-z0-9._%+-]+\.(psarc|sloppak|wav|mp3|ogg|flac|zip|sqlite|db|jsonl?)\b/gi, '[file]')
            .replace(/\b(?:ffmpeg|vgmstream|rscli|python|node|uvicorn|pip|git)\s+[^\n\r]*/gi, '[command]')
            .replace(/\b(raw[-_ ]?artifact|raw[-_ ]?audio|audio[-_ ]?buffer|sample[s]?|waveform[s]?|recording[-_ ]?data|capture[-_ ]?data|native[-_ ]?handle|process[-_ ]?handle|provider[-_ ]?private)\b/gi, '[private]');
    }
    function _safeText(value, fallback = '', limit = MAX_TEXT) {
        const s = _redactString(value).replace(/\s+/g, ' ').trim();
        return (s || fallback).slice(0, limit);
    }
    function _strings(value, allowed = null) {
        const out = [];
        const seen = new Set();
        for (const item of Array.isArray(value) ? value : []) {
            const normalized = _string(item);
            if (!normalized || (allowed && !allowed.has(normalized)) || seen.has(normalized)) continue;
            seen.add(normalized);
            out.push(normalized);
        }
        return out;
    }
    function _safeValue(value, depth = 0) {
        if (typeof value === 'string') return _safeText(value);
        if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (typeof value === 'function') return undefined;
        if (depth > 6) return '[truncated]';
        if (Array.isArray(value)) return value.slice(0, 200).map(item => _safeValue(item, depth + 1)).filter(item => item !== undefined);
        if (typeof value === 'object') {
            const out = {};
            for (const [key, item] of Object.entries(value).slice(0, 50)) {
                if (RAW_KEY_RE.test(key)) continue;
                const safeItem = _safeValue(item, depth + 1);
                if (safeItem !== undefined) out[_safeText(key, 'field', 80)] = safeItem;
            }
            return out;
        }
        return '';
    }
    function _storageGet(key) {
        try { if (window.localStorage && typeof window.localStorage.getItem === 'function') return window.localStorage.getItem(key); } catch (_) {}
        return memoryStorage.has(key) ? memoryStorage.get(key) : null;
    }
    function _storageSet(key, value) {
        const normalized = String(value == null ? '' : value);
        try {
            if (window.localStorage && typeof window.localStorage.setItem === 'function') { window.localStorage.setItem(key, normalized); return 'available'; }
        } catch (_) {}
        memoryStorage.set(key, normalized);
        return 'memory-fallback';
    }
    function _storageRemove(key) { try { window.localStorage && window.localStorage.removeItem && window.localStorage.removeItem(key); } catch (_) {} memoryStorage.delete(key); }
    function _selectionKey(surface, operationClass) { return `${surface}|${operationClass}`; }
    function _scopeKey(source) {
        const data = _plainObject(source);
        return [_safeId(data.workflowId, 'workflow'), _safeId(data.providerId || data.participantId || data.ownerId || data.requesterId, 'owner'), _safeId(data.operationClass, 'operation'), _hash(data.targetSummary || data.targetRef || 'target'), _safeId(data.riskClass, 'risk')].join('|');
    }
    function _emit(event, payload = {}) { try { capabilities.emitEvent(DOMAIN, event, _safeValue(payload)); } catch (_) {} }
    function _rememberOutcome(raw) {
        const item = _safeValue({ outcomeId: _id('outcome'), timestamp: _now(), ..._plainObject(raw) });
        recentOutcomes.push(item);
        while (recentOutcomes.length > 120) recentOutcomes.shift();
        _contributeDiagnostics();
        return item;
    }
    function _result(outcome, payload = {}, reason = '') { return { outcome, reason: reason ? _safeText(reason) : undefined, payload: _safeValue(payload) }; }
    function _isPromptFree(operationClass) { return ['inspect', 'status', 'migration-gates', 'route.inspect', 'subprocess.status'].includes(operationClass); }
    function _effectCategories(source) {
        const data = _plainObject(source);
        const risk = data.riskClass;
        const included = new Set(_strings(data.includedRiskClasses, RISK_CLASSES));
        if (risk && risk !== 'combined') included.add(risk);
        const effects = _plainObject(data.effects || data.effectCategories);
        return {
            fileWrites: _bool(effects.fileWrites, included.has('local-data')),
            pluginMutation: _bool(effects.pluginMutation, included.has('plugin-mutation')),
            recordingCapture: _bool(effects.recordingCapture, included.has('recording')),
            externalService: _bool(effects.externalService, included.has('external-service')),
            downloads: _bool(effects.downloads, included.has('external-service')),
            subprocess: _bool(effects.subprocess, included.has('subprocess')),
        };
    }
    function buildConfirmationPromptModel(operation) {
        const data = _plainObject(operation);
        return _safeValue({
            requester: _safeId(data.requesterId || data.requester, 'unknown-requester'),
            providerOrOwner: _safeId(data.providerId || data.participantId || data.ownerId || data.requesterId, 'unknown-provider'),
            operationClass: _safeId(data.operationClass, 'unknown-operation'),
            targetSummary: _safeText(data.targetSummary || data.targetRef || 'Selected target', 'Selected target'),
            expectedEffects: _safeText(data.expectedEffects || data.safeReason || 'Privileged work may affect local app state.', 'Privileged work may affect local app state.'),
            riskClass: RISK_CLASSES.has(data.riskClass) ? data.riskClass : 'combined',
            includedRiskClasses: _strings(data.includedRiskClasses, RISK_CLASSES),
            effectCategories: _effectCategories(data),
        });
    }
    function _validateOperationShape(source) {
        const data = _plainObject(source);
        const surfaceId = _safeId(data.surface || data.surfaceId, '');
        const operationClass = _safeId(data.operationClass, '');
        const riskClass = _safeId(data.riskClass, '');
        if (!Object.values(SURFACES).includes(surfaceId)) return 'unsupported surface';
        if (!OPERATION_CLASSES.has(operationClass)) return 'unsupported operation class';
        if (!RISK_CLASSES.has(riskClass)) return 'unsupported risk class';
        if (riskClass === 'combined') {
            const included = _strings(data.includedRiskClasses, RISK_CLASSES).filter(item => item !== 'combined');
            if (included.length < 2) return 'combined risk requires included risk classes';
        }
        return '';
    }
    function _normalizeParticipant(raw) {
        const source = _plainObject(raw);
        const participantId = _safeId(source.participantId || source.id, '');
        const surfaceId = _safeId(source.surface || source.surfaceId, '');
        const roles = _strings(source.roles, ROLES);
        const operationClasses = _strings(source.operationClasses || source.operations, OPERATION_CLASSES);
        const riskClasses = _strings(source.riskClasses || source.risks, RISK_CLASSES);
        const label = _safeText(source.label || source.safeLabel || participantId, participantId, MAX_LABEL);
        const confirmationRequirement = CONFIRMATION_REQUIREMENTS.has(source.confirmationRequirement) ? source.confirmationRequirement : '';
        const warnings = [];
        if (!participantId) warnings.push('participantId is required');
        if (!Object.values(SURFACES).includes(surfaceId)) warnings.push('supported surface is required');
        if (!roles.length) warnings.push('at least one role is required');
        if (!operationClasses.length) warnings.push('at least one supported operation class is required');
        if (!riskClasses.length) warnings.push('at least one supported risk class is required');
        if (!label) warnings.push('safe label is required');
        if (!confirmationRequirement) warnings.push('confirmation requirement is required');
        const availability = AVAILABILITY.has(source.availability) ? source.availability : (warnings.length ? 'degraded' : 'available');
        const compatibilityMode = COMPATIBILITY_MODES.has(source.compatibilityMode) ? source.compatibilityMode : 'native';
        return {
            participantId,
            pluginId: _safeId(source.pluginId || source.ownerPluginId || participantId, participantId || 'unknown'),
            surfaceId,
            roles,
            operationClasses,
            riskClasses,
            label,
            summary: _safeText(source.summary || source.safeSummary || label, label),
            availability,
            confirmationRequirement: confirmationRequirement || 'required',
            compatibilityMode,
            safeReason: warnings.length ? warnings.join('; ') : _safeText(source.safeReason || source.reason || '', ''),
            sourceMode: source.sourceMode === 'manifest' ? 'manifest' : 'runtime',
            version: Number(source.version) || 1,
            registeredAt: _safeText(source.registeredAt || _now()),
            updatedAt: _now(),
            logicalOperationKey: _safeId(source.logicalOperationKey || `${surfaceId}:${operationClasses.join('+')}`, `${surfaceId}:unknown`),
            defaultProvider: !!source.defaultProvider,
            degraded: !!warnings.length || availability === 'degraded',
            rejected: warnings.some(item => item.includes('required') || item.includes('supported')),
        };
    }
    function _participantSummary(participant) { return participant ? _safeValue({ ...participant }) : null; }
    function _compatibleProviders(surfaceId, operationClass) {
        return Array.from(participants.values()).filter(participant => (
            participant.surfaceId === surfaceId && participant.roles.includes('provider') && participant.operationClasses.includes(operationClass)
            && participant.availability === 'available' && participant.compatibilityMode !== 'superseded' && participant.compatibilityMode !== 'unsupported-legacy' && !participant.rejected
        ));
    }
    function _resolveProvider(surfaceId, operationClass, providerId = '') {
        const providers = _compatibleProviders(surfaceId, operationClass);
        if (providerId) {
            const provider = providers.find(item => item.participantId === providerId);
            return provider ? { provider, outcome: 'handled' } : { provider: null, outcome: 'unavailable', reason: 'Requested provider is unavailable or incompatible' };
        }
        if (!providers.length) return { provider: null, outcome: 'unavailable', reason: 'No compatible provider is available' };
        const selection = selectedProviders.get(_selectionKey(surfaceId, operationClass));
        if (selection) {
            const selected = providers.find(item => item.participantId === selection.providerId);
            if (selected) return { provider: selected, outcome: 'handled', selection };
        }
        const defaults = providers.filter(item => item.defaultProvider);
        if (defaults.length === 1) return { provider: defaults[0], outcome: 'handled', selection: { source: 'default' } };
        if (providers.length === 1) return { provider: providers[0], outcome: 'handled' };
        return { provider: null, outcome: 'provider-selection-required', reason: 'Multiple compatible providers require a stored or explicit provider selection' };
    }
    function _operationSummary(operation) { return operation ? _safeValue({ ...operation }) : null; }
    function _createOperation(source, provider = null, state = 'pending-confirmation', outcome = 'user-action-required') {
        const data = _plainObject(source);
        const operation = {
            operationId: _safeId(data.operationId || _id('operation')),
            workflowId: _safeId(data.workflowId, 'workflow'),
            requesterId: _safeId(data.requesterId || data.requester, 'unknown-requester'),
            surfaceId: _safeId(data.surface || data.surfaceId, ''),
            operationClass: _safeId(data.operationClass, ''),
            participantId: provider ? provider.participantId : _safeId(data.participantId || data.providerId || '', ''),
            providerId: provider ? provider.participantId : _safeId(data.providerId || data.participantId || '', ''),
            targetSummary: _safeText(data.targetSummary || data.targetRef || 'Selected target', 'Selected target'),
            riskClass: _safeId(data.riskClass, 'combined'),
            includedRiskClasses: _strings(data.includedRiskClasses, RISK_CLASSES),
            expectedEffects: _safeText(data.expectedEffects || data.safeReason || ''),
            effectCategories: _effectCategories(data),
            authorization: _safeId(data.authorization || 'none', 'none'),
            confirmationStatus: outcome,
            lifecycleState: LIFECYCLE_STATES.has(state) ? state : 'degraded',
            outcome,
            safeReason: _safeText(data.safeReason || data.reason || ''),
            prompt: buildConfirmationPromptModel({ ...data, providerId: provider ? provider.participantId : data.providerId }),
            createdAt: _now(),
            updatedAt: _now(),
        };
        operations.set(operation.operationId, operation);
        return operation;
    }
    function _duplicateOwnershipRisk(surfaceParticipants) {
        const nativeKeys = new Set();
        for (const participant of surfaceParticipants) {
            if (participant.availability !== 'available') continue;
            const key = participant.logicalOperationKey;
            if (participant.compatibilityMode === 'native') nativeKeys.add(key);
            if (participant.compatibilityMode === 'compatibility' && nativeKeys.has(key)) return true;
        }
        return false;
    }
    function _upsertGate(surfaceId) {
        if (!surfaceId) return null;
        const surfaceParticipants = Array.from(participants.values()).filter(item => item.surfaceId === surfaceId);
        const native = surfaceParticipants.filter(item => item.compatibilityMode === 'native' && item.availability === 'available');
        const bridges = Array.from(bridgeHits.values()).filter(item => item.surfaceId === surfaceId);
        const unexpected = bridges.filter(item => item.status === 'unexpected' || (item.status === 'used' && !item.expected));
        const unsupported = bridges.filter(item => item.status === 'unsupported' || item.status === 'blocked');
        const duplicateOwnershipRisk = _duplicateOwnershipRisk(surfaceParticipants);
        const blockers = [];
        if (!native.length) blockers.push('missing native coverage');
        if (unexpected.length) blockers.push('unexpected legacy bridge hits');
        if (unsupported.length) blockers.push('unsupported legacy behavior');
        if (duplicateOwnershipRisk) blockers.push('duplicate active ownership risk');
        const gate = {
            gateId: `privileged.${surfaceId}.gate`, surfaceId,
            nativeCoverage: native.length ? (native.length >= surfaceParticipants.length ? 'complete' : 'partial') : 'none',
            expectedBridgeHits: bridges.filter(item => item.expected || item.status === 'expected').length,
            unexpectedBridgeHits: unexpected.length,
            unsupportedLegacyHits: unsupported.length,
            duplicateOwnershipRisk,
            status: blockers.length ? 'blocked' : (bridges.length ? 'watching' : 'ready'),
            blockers: blockers.map(item => _safeText(item)), updatedAt: _now(),
        };
        migrationGates.set(gate.gateId, gate);
        return gate;
    }
    function _readSelections() {
        const raw = _storageGet(STORAGE_KEY);
        if (!raw) return;
        try {
            const parsed = JSON.parse(raw);
            for (const item of Array.isArray(parsed) ? parsed : []) {
                const surfaceId = _safeId(item.surfaceId || item.surface, '');
                const operationClass = _safeId(item.operationClass, '');
                const providerId = _safeId(item.providerId, '');
                if (!surfaceId || !operationClass || !providerId) continue;
                selectedProviders.set(_selectionKey(surfaceId, operationClass), { surfaceId, operationClass, providerId, source: item.source === 'default' ? 'default' : 'stored', storageStatus: 'available', updatedAt: _safeText(item.updatedAt || _now()) });
            }
        } catch (_) {}
    }
    function _writeSelections() {
        const payload = Array.from(selectedProviders.values()).map(item => ({ surfaceId: item.surfaceId, operationClass: item.operationClass, providerId: item.providerId, source: item.source, updatedAt: item.updatedAt }));
        const status = _storageSet(STORAGE_KEY, JSON.stringify(payload));
        selectedProviders.forEach(item => { item.storageStatus = status; });
        return status;
    }
    function _registerParticipantCommand(context) {
        const normalized = _normalizeParticipant(_plainObject(context.payload).participant || context.payload);
        participants.set(normalized.participantId || _id('rejected'), normalized);
        if (!normalized.rejected) {
            for (const previous of participants.values()) {
                if (previous.participantId !== normalized.participantId && previous.logicalOperationKey === normalized.logicalOperationKey && previous.compatibilityMode === 'compatibility' && normalized.compatibilityMode === 'native') {
                    previous.compatibilityMode = 'superseded';
                    previous.availability = 'degraded';
                    previous.safeReason = 'Superseded by native privileged participant';
                }
            }
        }
        _upsertGate(normalized.surfaceId);
        _emit('participant-registered', normalized);
        _contributeDiagnostics();
        if (normalized.rejected) return _result('validation-failed', { participant: _participantSummary(normalized) }, normalized.safeReason);
        return _result(normalized.availability === 'incompatible' ? 'incompatible' : (normalized.degraded ? 'degraded' : 'handled'), { participant: _participantSummary(normalized) }, normalized.safeReason);
    }
    function _unregisterParticipantCommand(context) {
        const participantId = _safeId(_plainObject(context.payload).participantId, '');
        if (!participantId || !participants.has(participantId)) return _result('no-target', {}, 'Participant not found');
        const participant = participants.get(participantId);
        participants.delete(participantId);
        _upsertGate(participant.surfaceId);
        _emit('participant-unregistered', { participantId });
        _contributeDiagnostics();
        return _result('handled', { participantId });
    }
    function _listCapabilitiesCommand() { return _result('handled', _publicState()); }
    function _inspectCommand(context) {
        const args = _plainObject(context.payload);
        const state = _publicState();
        if (args.participantId) return _result(participants.has(_safeId(args.participantId)) ? 'handled' : 'no-target', { participant: _participantSummary(participants.get(_safeId(args.participantId))) });
        if (args.operationId) return _result(operations.has(_safeId(args.operationId)) ? 'handled' : 'no-target', { operation: _operationSummary(operations.get(_safeId(args.operationId))) });
        if (args.confirmationId) return _result(confirmations.has(_safeId(args.confirmationId)) ? 'handled' : 'no-target', { confirmation: _safeValue(confirmations.get(_safeId(args.confirmationId))) || null });
        if (args.surface || args.surfaceId) {
            const surfaceId = _safeId(args.surface || args.surfaceId, '');
            return _result('handled', { surface: state.surfaces.find(item => item.surfaceId === surfaceId) || null, participants: state.participants.filter(item => item.surfaceId === surfaceId), bridgeHits: state.bridgeHits.filter(item => item.surfaceId === surfaceId), migrationGates: state.migrationGates.filter(item => item.surfaceId === surfaceId) });
        }
        return _result('handled', state);
    }
    function _selectProviderCommand(context) {
        const args = _plainObject(context.payload);
        const surfaceId = _safeId(args.surface || args.surfaceId, '');
        const operationClass = _safeId(args.operationClass, '');
        const providerId = _safeId(args.providerId, '');
        if (!Object.values(SURFACES).includes(surfaceId) || !OPERATION_CLASSES.has(operationClass) || !providerId) return _result('validation-failed', {}, 'surface, operationClass, and providerId are required');
        const resolved = _resolveProvider(surfaceId, operationClass, providerId);
        if (!resolved.provider) return _result(resolved.outcome, {}, resolved.reason);
        const selection = { surfaceId, operationClass, providerId: resolved.provider.participantId, source: args.source === 'default' ? 'default' : 'stored', storageStatus: 'available', updatedAt: _now() };
        selectedProviders.set(_selectionKey(surfaceId, operationClass), selection);
        selection.storageStatus = _writeSelections();
        _contributeDiagnostics();
        return _result('handled', { selection: _safeValue(selection) });
    }
    function _requestConfirmationCommand(context) {
        const args = _plainObject(context.payload);
        const validation = _validateOperationShape(args);
        if (validation) return _result('validation-failed', {}, validation);
        const resolved = _resolveProvider(_safeId(args.surface || args.surfaceId), _safeId(args.operationClass), _safeId(args.providerId, ''));
        if (!resolved.provider) return _result(resolved.outcome, { providers: _compatibleProviders(_safeId(args.surface || args.surfaceId), _safeId(args.operationClass)).map(_participantSummary) }, resolved.reason);
        const operation = _createOperation(args, resolved.provider, 'pending-confirmation', 'user-action-required');
        const confirmation = { confirmationId: _id('confirmation'), workflowId: operation.workflowId, operationId: operation.operationId, requesterId: operation.requesterId, participantId: operation.participantId, providerId: operation.providerId, operationClass: operation.operationClass, surfaceId: operation.surfaceId, targetSummary: operation.targetSummary, riskClass: operation.riskClass, includedRiskClasses: operation.includedRiskClasses.slice(), status: 'user-action-required', expectedEffects: operation.expectedEffects, prompt: operation.prompt, createdAt: _now(), safeReason: 'Explicit user approval is required before privileged execution.' };
        confirmations.set(confirmation.confirmationId, confirmation);
        _emit('confirmation-required', confirmation);
        _rememberOutcome({ operation: operation.operationClass, status: 'user-action-required', operationId: operation.operationId, participantId: operation.participantId, safeReason: confirmation.safeReason });
        return _result('user-action-required', { confirmation: _safeValue(confirmation), operation: _operationSummary(operation) }, confirmation.safeReason);
    }
    function _captureApprovalCommand(context) {
        const args = _plainObject(context.payload);
        const confirmation = confirmations.get(_safeId(args.confirmationId, ''));
        if (!confirmation) return _result('no-target', {}, 'Confirmation not found');
        if (confirmation.workflowId !== _safeId(args.workflowId, '')) return _result('mismatched', { confirmation: _safeValue(confirmation) }, 'Workflow does not match pending confirmation');
        const decision = args.decision === 'approved' ? 'approved' : (args.decision === 'cancelled' ? 'cancelled' : 'denied');
        confirmation.status = decision;
        confirmation.resolvedAt = _now();
        const operation = operations.get(confirmation.operationId);
        if (operation) { operation.confirmationStatus = decision; operation.lifecycleState = decision === 'approved' ? 'approved' : decision; operation.outcome = decision; operation.updatedAt = _now(); }
        let scope = null;
        if (decision === 'approved') {
            scope = { scopeKey: _scopeKey(confirmation), workflowId: confirmation.workflowId, participantId: confirmation.participantId, providerId: confirmation.providerId, operationClass: confirmation.operationClass, targetSummary: confirmation.targetSummary, riskClass: confirmation.riskClass, status: 'active', createdAt: _now() };
            scopes.set(scope.scopeKey, scope);
            _emit('confirmation-approved', confirmation);
        } else {
            _emit(decision === 'cancelled' ? 'operation-blocked' : 'confirmation-denied', confirmation);
        }
        _rememberOutcome({ operation: confirmation.operationClass, status: decision, operationId: confirmation.operationId, participantId: confirmation.participantId });
        return _result(decision, { confirmation: _safeValue(confirmation), scope: _safeValue(scope), operation: _operationSummary(operation) });
    }
    function _expireWorkflowCommand(context) {
        const workflowId = _safeId(_plainObject(context.payload).workflowId, '');
        let expired = 0;
        for (const scope of scopes.values()) { if (scope.workflowId === workflowId && scope.status === 'active') { scope.status = 'expired'; expired += 1; } }
        for (const confirmation of confirmations.values()) { if (confirmation.workflowId === workflowId && !['approved', 'denied', 'cancelled'].includes(confirmation.status)) confirmation.status = 'expired'; }
        _emit('confirmation-expired', { workflowId, expired });
        _contributeDiagnostics();
        return _result('expired', { workflowId, expired });
    }
    function _checkApprovalBoundaryCommand(context) {
        const args = _plainObject(context.payload);
        const validation = _validateOperationShape(args);
        if (validation) return _result('validation-failed', {}, validation);
        const resolved = _resolveProvider(_safeId(args.surface || args.surfaceId), _safeId(args.operationClass), _safeId(args.providerId, ''));
        if (!resolved.provider) return _result(resolved.outcome, {}, resolved.reason);
        if (_isPromptFree(_safeId(args.operationClass))) return _result('approved', { promptFree: true });
        const authorization = _safeId(args.authorization || 'none', 'none');
        let approved = authorization === 'user-action';
        let reason = approved ? '' : 'Explicit user action is required before privileged execution';
        if (authorization === 'approved-continuation') {
            const key = _string(args.approvalScopeKey || _scopeKey({ ...args, providerId: resolved.provider.participantId }), '');
            const scope = scopes.get(key);
            approved = !!(scope && scope.status === 'active' && scope.workflowId === _safeId(args.workflowId, 'workflow') && scope.providerId === resolved.provider.participantId && scope.operationClass === _safeId(args.operationClass) && scope.targetSummary === _safeText(args.targetSummary || args.targetRef || 'Selected target', 'Selected target') && scope.riskClass === _safeId(args.riskClass));
            reason = approved ? '' : (scope && scope.status !== 'active' ? 'Approved continuation scope has expired' : 'Approved continuation scope does not match this operation');
        }
        if (!approved) {
            _rememberOutcome({ operation: _safeId(args.operationClass), status: authorization === 'approved-continuation' ? 'mismatched' : 'user-action-required', safeReason: reason });
            return _result(authorization === 'approved-continuation' ? 'mismatched' : 'user-action-required', {}, reason);
        }
        const operation = _createOperation(args, resolved.provider, 'approved', 'approved');
        operation.authorization = authorization;
        _emit('operation-authorized', operation);
        _rememberOutcome({ operation: operation.operationClass, status: 'approved', operationId: operation.operationId, participantId: operation.participantId });
        return _result('approved', { operation: _operationSummary(operation), scopeKey: args.approvalScopeKey || null });
    }
    function _linkJobCommand(context) {
        const args = _plainObject(context.payload);
        const operation = operations.get(_safeId(args.operationId, ''));
        if (!operation) return _result('no-target', {}, 'Operation not found');
        if (!['approved', 'queued', 'running'].includes(operation.lifecycleState)) return _result('stale', {}, 'Operation must be authorized before linking a job');
        const link = { operationId: operation.operationId, jobId: _safeId(args.jobId, 'job'), jobType: _safeId(args.jobType, 'job'), providerId: _safeId(args.providerId || operation.providerId, operation.providerId), authorizationSummary: { workflowId: operation.workflowId, operationClass: operation.operationClass, riskClass: operation.riskClass, confirmationStatus: operation.confirmationStatus }, redactionPolicySummary: 'safe job reference only; job-owned payloads, progress history, recovery refs, and provider-private state omitted', linkedAt: _now() };
        jobLinks.set(operation.operationId, link);
        operation.jobRef = { jobId: link.jobId, jobType: link.jobType, providerId: link.providerId };
        operation.lifecycleState = 'queued';
        operation.outcome = 'queued';
        _emit('job-linked', link);
        _rememberOutcome({ operation: operation.operationClass, status: 'queued', operationId: operation.operationId, jobId: link.jobId });
        return _result('handled', { jobLink: _safeValue(link), operation: _operationSummary(operation) });
    }
    function _recordOutcomeCommand(context) {
        const args = _plainObject(context.payload);
        const operation = operations.get(_safeId(args.operationId, ''));
        const status = OUTCOMES.has(args.status) ? args.status : (OUTCOMES.has(args.outcome) ? args.outcome : 'handled');
        if (args.operationId && !operation) return _result('stale', {}, 'Operation is no longer active');
        if (operation) {
            operation.lifecycleState = LIFECYCLE_STATES.has(args.lifecycleState) ? args.lifecycleState : (status === 'timed-out' ? 'timed-out' : status);
            operation.outcome = status;
            operation.safeReason = _safeText(args.safeReason || args.reason || operation.safeReason);
            operation.updatedAt = _now();
            if (['completed', 'failed', 'timed-out', 'cancelled', 'denied'].includes(status)) operation.terminalAt = _now();
        }
        const outcome = _rememberOutcome({ operation: operation ? operation.operationClass : _safeId(args.operation || args.category || 'operation'), status, category: _safeId(args.category || status, status), safeReason: _safeText(args.safeReason || args.reason || '') });
        return _result('handled', { outcome });
    }
    function _recordBridgeHitCommand(context) {
        const args = _plainObject(context.payload);
        const surfaceId = _safeId(args.surface || args.surfaceId || args.legacySurface, '');
        const bridgeId = _safeId(args.bridgeId || SURFACE_BRIDGES[surfaceId] || 'privileged.unsupported-legacy', 'privileged.unsupported-legacy');
        const status = ['used', 'expected', 'unexpected', 'superseded', 'unsupported', 'blocked'].includes(args.status) ? args.status : 'used';
        if (!BRIDGE_IDS.has(bridgeId) || !Object.values(SURFACES).includes(surfaceId)) return _result('validation-failed', {}, 'Supported bridge id and surface are required');
        const unsupported = bridgeId === 'privileged.unsupported-legacy' || status === 'unsupported';
        const visibleUserTriggered = _bool(args.visibleUserTriggered, false);
        const confirmed = _bool(args.confirmed, false);
        const blocked = unsupported && (!visibleUserTriggered || !confirmed);
        const key = `${bridgeId}|${_safeId(args.pluginId || args.ownerId, 'unknown')}|${_safeId(args.operationClass, 'unknown')}|${blocked ? 'blocked' : status}`;
        const current = bridgeHits.get(key) || { hitCount: 0 };
        const hit = { ...current, bridgeId, surfaceId, legacySurface: _safeId(args.legacySurface || surfaceId, surfaceId), pluginId: _safeId(args.pluginId || args.ownerId, 'unknown'), operationClass: _safeId(args.operationClass, 'unknown'), status: blocked ? 'blocked' : status, expected: _bool(args.expected, status === 'expected'), visibleUserTriggered, confirmed, diagnosticsOnly: true, hitCount: Number(current.hitCount || 0) + 1, safeReason: _safeText(args.safeReason || (blocked ? 'Unsupported legacy privileged behavior blocked until visible user confirmation is available.' : 'Legacy privileged bridge used during migration.')), lastHitAt: _now() };
        bridgeHits.set(key, hit);
        const gate = _upsertGate(surfaceId);
        _emit('bridge-hit', hit);
        _rememberOutcome({ operation: hit.operationClass, status: hit.status, surfaceId, safeReason: hit.safeReason });
        return _result(blocked ? 'blocked' : (status === 'unsupported' ? 'unsupported' : 'handled'), { bridgeHit: _safeValue(hit), migrationGate: _safeValue(gate) }, blocked ? hit.safeReason : '');
    }
    function _migrationGatesCommand() {
        for (const surfaceId of Object.values(SURFACES)) _upsertGate(surfaceId);
        return _result('handled', { migrationGates: Array.from(migrationGates.values()).map(_safeValue) });
    }
    function _publicState() {
        for (const surfaceId of Object.values(SURFACES)) _upsertGate(surfaceId);
        return {
            schema: SCHEMA,
            surfaces: Object.values(SURFACES).map(surfaceId => ({ surfaceId, label: SURFACE_LABELS[surfaceId], participantCount: Array.from(participants.values()).filter(item => item.surfaceId === surfaceId).length, riskClasses: Array.from(RISK_CLASSES), legacyBridgeIds: [SURFACE_BRIDGES[surfaceId]].filter(Boolean) })),
            participants: Array.from(participants.values()).map(_participantSummary),
            providerSelections: Array.from(selectedProviders.values()).map(_safeValue),
            confirmations: Array.from(confirmations.values()).map(_safeValue),
            activeOperations: Array.from(operations.values()).filter(item => !item.terminalAt).map(_operationSummary),
            recentOperations: Array.from(operations.values()).filter(item => item.terminalAt).slice(-20).map(_operationSummary),
            jobLinks: Array.from(jobLinks.values()).map(_safeValue),
            bridgeHits: Array.from(bridgeHits.values()).map(_safeValue),
            migrationGates: Array.from(migrationGates.values()).map(_safeValue),
            recentOutcomes: recentOutcomes.slice(-80).map(_safeValue),
        };
    }
    function snapshot(options = {}) {
        const result = { ..._publicState(), generatedAt: _now(), limits: { snapshotBudgetBytes: SNAPSHOT_BUDGET_BYTES, recentCriticalRetained: MIN_CRITICAL_OUTCOMES }, notes: [] };
        if (options.exportMode === 'local-inspector') result.localInspector = true;
        let size = JSON.stringify(result).length;
        while (result.recentOutcomes.length > MIN_CRITICAL_OUTCOMES && size > SNAPSHOT_BUDGET_BYTES) { const removed = result.recentOutcomes.shift(); size -= JSON.stringify(removed).length; }
        while (result.bridgeHits.length && JSON.stringify(result).length > SNAPSHOT_BUDGET_BYTES) result.bridgeHits.shift();
        result.snapshotBytes = JSON.stringify(result).length;
        return _safeValue(result);
    }
    let contributing = false;
    function _contributeDiagnostics() {
        if (contributing) return;
        const diagnostics = window.slopsmith && window.slopsmith.diagnostics;
        if (diagnostics && typeof diagnostics.contribute === 'function') {
            contributing = true;
            try { diagnostics.contribute('privileged-capabilities', snapshot()); } catch (_) {} finally { contributing = false; }
        }
        try { window.dispatchEvent(new CustomEvent('slopsmith:capabilities:changed', { detail: { timestamp: _now() } })); } catch (_) {}
    }
    function registerManifestParticipants(plugins) {
        for (const plugin of Array.isArray(plugins) ? plugins : []) {
            const items = Array.isArray(plugin.privileged_capabilities) ? plugin.privileged_capabilities : [];
            for (const item of items) _registerParticipantCommand({ payload: { participant: { ...item, sourceMode: 'manifest', pluginId: item.pluginId || plugin.id } } });
            const bridges = Array.isArray(plugin.privileged_compatibility_bridges) ? plugin.privileged_compatibility_bridges : [];
            for (const bridge of bridges) _recordBridgeHitCommand({ payload: { ...bridge, pluginId: bridge.pluginId || plugin.id, status: bridge.status || 'expected', confirmed: true, visibleUserTriggered: true } });
        }
        _contributeDiagnostics();
    }
    function resetForTests(options = {}) {
        participants.clear(); selectedProviders.clear(); confirmations.clear(); scopes.clear(); operations.clear(); jobLinks.clear(); bridgeHits.clear(); migrationGates.clear(); recentOutcomes.length = 0;
        if (options.clearStorage !== false) _storageRemove(STORAGE_KEY);
        _readSelections(); _contributeDiagnostics();
    }

    _readSelections();
    capabilities.registerOwner(DOMAIN, {
        pluginId: OWNER_ID,
        kind: 'privileged', ownership: 'privileged', compatibility: 'shim-allowed', safety: 'privileged',
        commands: ['register-participant', 'unregister-participant', 'list-capabilities', 'inspect', 'select-provider', 'request-confirmation', 'capture-approval', 'expire-workflow', 'check-approval-boundary', 'link-job', 'record-outcome', 'record-bridge-hit', 'migration-gates'],
        operations: Array.from(OPERATION_CLASSES),
        events: ['participant-registered', 'participant-unregistered', 'confirmation-required', 'confirmation-approved', 'confirmation-denied', 'confirmation-expired', 'operation-blocked', 'operation-authorized', 'job-linked', 'bridge-hit', 'migration-gate-changed'],
        description: 'Coordinates privileged inventory, explicit user confirmation, provider selection, compatibility bridges, migration gates, and redaction-safe diagnostics.',
        provider_policy: { providerId: 'privileged-capabilities', kind: 'core', safety: 'privileged' },
        handlers: {
            'register-participant': _registerParticipantCommand,
            'unregister-participant': _unregisterParticipantCommand,
            'list-capabilities': _listCapabilitiesCommand,
            inspect: _inspectCommand,
            'select-provider': _selectProviderCommand,
            'request-confirmation': _requestConfirmationCommand,
            'capture-approval': _captureApprovalCommand,
            'expire-workflow': _expireWorkflowCommand,
            'check-approval-boundary': _checkApprovalBoundaryCommand,
            'link-job': _linkJobCommand,
            'record-outcome': _recordOutcomeCommand,
            'record-bridge-hit': _recordBridgeHitCommand,
            'migration-gates': _migrationGatesCommand,
        },
    });

    window.slopsmith.privilegedCapabilities = {
        version: 1,
        constants: { surfaces: SURFACES, riskClasses: Array.from(RISK_CLASSES), operationClasses: Array.from(OPERATION_CLASSES), bridgeIds: Array.from(BRIDGE_IDS) },
        snapshot,
        getDiagnostics: snapshot,
        buildConfirmationPromptModel,
        registerManifestParticipants,
        resetForTests,
    };
    _contributeDiagnostics();
}());
