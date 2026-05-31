// Specialized UI/UX host capability facade.
(function () {
    'use strict';

    if (!window.slopsmith || !window.slopsmith.capabilities || window.slopsmith.capabilities.version !== 1) return;
    if (window.slopsmith.uiSpecializedHosts && window.slopsmith.uiSpecializedHosts.version === 1) return;

    const capabilities = window.slopsmith.capabilities;
    const SCHEMA = 'slopsmith.specialized_ui_hosts.diagnostics.v1';
    const MAX_HISTORY = 160;
    const MAX_SNAPSHOT_BYTES = 100 * 1024;
    const HOST_PLUGIN_ID = 'core.ui.specialized-hosts';
    const STORAGE_KEY = 'slopsmith.uiSpecializedHosts.enabled';

    const SURFACE_TO_DOMAIN = Object.freeze({
        'settings-panel': 'settings',
        'player-control': 'ui.player-controls',
        'player-panel': 'ui.player-panels',
        'player-overlay': 'ui.player-overlays',
        'keyboard-shortcut': 'ui.keyboard-shortcuts',
        command: 'ui.commands',
        visualization: 'visualization',
        tour: 'ui.tours',
        'library-action': 'ui.library-actions',
    });
    const DOMAIN_TO_SURFACE = Object.freeze(Object.fromEntries(Object.entries(SURFACE_TO_DOMAIN).map(([surface, domain]) => [domain, surface])));
    const CONTRIBUTION_SURFACES = Object.freeze({
        'settings-panel': 'settings-panel',
        'player-control': 'player-control',
        'player-panel': 'player-panel',
        'player-overlay': 'player-overlay',
        'keyboard-shortcut': 'shortcut',
        tour: 'tour',
    });
    const SURFACE_REGIONS = Object.freeze({
        'settings-panel': 'settings.plugins',
        'player-control': 'player-controls.secondary',
        'player-panel': 'player.panels.right',
        'player-overlay': 'player.overlays.highway',
        'keyboard-shortcut': 'shortcuts.player',
        command: 'commands.player',
        visualization: 'visualization.picker',
        tour: 'tours.menu',
        'library-action': 'library.card-actions',
    });
    const SURFACE_CONTEXT = Object.freeze({
        'settings-panel': 'settings',
        'player-control': 'player',
        'player-panel': 'player',
        'player-overlay': 'player',
        'keyboard-shortcut': 'contextual',
        command: 'contextual',
        visualization: 'player',
        tour: 'contextual',
        'library-action': 'library',
    });
    const VALID_SURFACES = new Set(Object.keys(SURFACE_TO_DOMAIN));
    const TERMINAL_OUTCOMES = new Set([
        'handled', 'registered', 'updated', 'unregistered', 'enabled', 'disabled', 'listed', 'inspected',
        'completed', 'queued', 'denied', 'user-action-required', 'validation-failed', 'unsupported-command',
        'unsupported-operation', 'unavailable', 'no-owner', 'no-handler', 'no-target', 'stale', 'failed',
        'timeout', 'timed-out', 'blocked', 'degraded', 'superseded', 'conflict', 'skipped', 'cancelled', 'fallback',
    ]);
    const LEGACY_BRIDGES = Object.freeze({
        'settings-panel': 'ui.specialized.legacy-settings-panel',
        'player-control': 'ui.specialized.legacy-player-control',
        'player-panel': 'ui.specialized.legacy-player-panel',
        'player-overlay': 'ui.specialized.legacy-player-overlay',
        'keyboard-shortcut': 'ui.specialized.legacy-shortcut',
        command: 'ui.specialized.legacy-command',
        visualization: 'ui.specialized.legacy-visualization',
        tour: 'ui.specialized.legacy-tour',
        'library-action': 'ui.specialized.legacy-library-action',
    });
    const REDACTION_NOTES = Object.freeze([
        'settings-values-redacted', 'user-text-redacted', 'selectors-redacted', 'urls-redacted',
        'paths-redacted', 'callbacks-omitted', 'handles-omitted', 'media-omitted', 'recordings-omitted',
        'song-filenames-redacted', 'plugin-payloads-summarized',
    ]);

    const records = new Map();
    const bridges = new Map();
    const recentOutcomes = [];
    const contextState = { activeScreenId: null, previousScreenId: null, playerVisible: false, libraryVisible: true, updatedAt: null };
    let sequence = 0;
    let appAdapter = null;

    function now() { return new Date().toISOString(); }
    function emit(event, detail) {
        try {
            if (window.slopsmith && typeof window.slopsmith.emit === 'function') window.slopsmith.emit(event, detail);
            else window.dispatchEvent(new CustomEvent(event, { detail }));
        } catch (err) {
            console.warn('[ui-specialized-hosts] event dispatch failed:', err);
        }
    }
    function safeId(value, fallback = '') {
        const raw = String(value || '').trim();
        const safe = raw.replace(/[^A-Za-z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 96);
        return safe || fallback;
    }
    function safeText(value, max = 160) {
        if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return '';
        const text = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
        return text.length > max ? `${text.slice(0, Math.max(0, max - 3))}...` : text;
    }
    function isPlainObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
    function bounded(list, value, limit = MAX_HISTORY) {
        list.push(value);
        while (list.length > limit) list.shift();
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
    function recordKey(pluginId, contributionId) { return `${pluginId}::${contributionId}`; }
    function bridgeKey(bridgeId, pluginId, surface) { return `${bridgeId || LEGACY_BRIDGES[surface] || 'legacy'}::${pluginId || 'unknown'}::${surface || 'unknown'}`; }
    function normalizeSurface(value, domainName = '') {
        const direct = String(value || '').trim();
        if (VALID_SURFACES.has(direct)) return direct;
        const byDomain = DOMAIN_TO_SURFACE[String(domainName || '').trim()];
        return byDomain || '';
    }
    function normalizeCompatibility(value) {
        const mode = String(value || '').trim();
        return ['native', 'compatibility'].includes(mode) ? mode : 'native';
    }
    function safeValue(value, depth = 0) {
        if (value == null) return value;
        if (depth > 2) return '[redacted-depth]';
        if (typeof value === 'function') return '[callback-omitted]';
        if (typeof value === 'string') {
            if (/^(https?:|file:|blob:|data:)/i.test(value)) return '[url-redacted]';
            if (/([A-Za-z]:\\|\/Users\/|\/home\/|\/var\/|\.psarc\b|\.sloppak\b|\.wem\b|\.ogg\b|\.mp3\b)/i.test(value)) return '[path-redacted]';
            if (/token|secret|password|api[_-]?key/i.test(value)) return '[secret-redacted]';
            return safeText(value, 120);
        }
        if (typeof value === 'number' || typeof value === 'boolean') return value;
        if (Array.isArray(value)) return value.slice(0, 8).map(item => safeValue(item, depth + 1));
        if (!isPlainObject(value)) return '[handle-omitted]';
        const out = {};
        for (const [key, raw] of Object.entries(value).slice(0, 16)) {
            const normalizedKey = safeId(key, 'field');
            if (/value|setting|secret|token|password|selector|callback|handler|element|node|canvas|audio|buffer|sample|waveform|recording|media|payload|file|path|url|filename|song/i.test(key)) {
                out[normalizedKey] = '[redacted]';
            } else {
                out[normalizedKey] = safeValue(raw, depth + 1);
            }
        }
        return out;
    }
    function summarizeBackup(value) {
        if (!isPlainObject(value)) return null;
        return {
            hasServerFiles: !!value.hasServerFiles || !!value.serverFiles || !!value.server_files,
            localStorageKeys: Math.min(Number(value.localStorageKeys || value.local_storage_keys || 0) || 0, 500),
            schema: safeText(value.schema || value.version || '', 64),
            notes: Array.isArray(value.notes) ? value.notes.slice(0, 4).map(item => safeText(item, 80)) : [],
        };
    }
    function normalizeDelegation(value) {
        if (!isPlainObject(value)) return null;
        const target = safeText(value.capability || value.domain || value.target || '', 80);
        if (!['jobs', 'privileged-capabilities'].includes(target)) return null;
        return {
            capability: target,
            command: safeText(value.command || (target === 'jobs' ? 'enqueue' : 'check-approval-boundary'), 80),
            requiresUserAction: value.requiresUserAction !== false,
            summary: safeText(value.summary || value.reason || '', 160),
        };
    }
    function normalizeMetadata(surface, source) {
        const metadata = isPlainObject(source.metadata) ? source.metadata : {};
        const explicitLabel = source.label != null || metadata.label != null || source.title != null || source.name != null;
        const explicitAccessibleLabel = safeText(source.accessibleName || source.ariaLabel || source.label || metadata.label || source.title || source.name || '', 120);
        const result = {
            region: safeText(source.region || metadata.region || SURFACE_REGIONS[surface], 96),
            label: safeText(source.label || metadata.label || source.title || source.name || source.contributionId || source.id, 120),
            explicitLabel,
            explicitAccessibleLabel,
            description: safeText(source.description || metadata.description || '', 240),
            priority: Number.isFinite(Number(source.priority ?? metadata.priority)) ? Number(source.priority ?? metadata.priority) : 0,
            slot: safeText(source.slot || metadata.slot || '', 80),
            scope: safeText(source.scope || metadata.scope || '', 80),
            panelId: safeText(source.panelId || metadata.panelId || '', 80),
            commandId: safeText(source.commandId || metadata.commandId || '', 80),
            layer: safeText(source.layer || metadata.layer || '', 80),
            zIndex: Number.isFinite(Number(source.zIndex ?? metadata.zIndex)) ? Number(source.zIndex ?? metadata.zIndex) : null,
            key: safeText(source.key || metadata.key || '', 80),
            targetId: safeText(source.targetId || source.targetScreenId || metadata.targetId || metadata.targetScreenId || '', 96),
            lifecyclePolicy: safeText(source.lifecyclePolicy || metadata.lifecyclePolicy || 'mounted-hidden', 48),
            visibility: safeText(source.visibility || metadata.visibility || 'auto', 48),
            availability: safeText(source.availability || metadata.availability || 'available', 48),
            redactionClass: safeText(source.redactionClass || metadata.redactionClass || (surface === 'settings-panel' ? 'sensitive' : 'safe'), 48),
            focusPolicy: safeText(source.focusPolicy || metadata.focusPolicy || '', 64),
            closePolicy: safeText(source.closePolicy || metadata.closePolicy || '', 64),
            requiresReducedMotion: !!(source.requiresReducedMotion || metadata.requiresReducedMotion),
            supportsReducedMotion: !!(source.supportsReducedMotion || metadata.supportsReducedMotion),
            supportsCustomRenderer: !!(source.supportsCustomRenderer || metadata.supportsCustomRenderer),
            autoMatch: safeValue(source.autoMatch || metadata.autoMatch || null),
            help: safeText(source.help || metadata.help || '', 240),
            delegated: normalizeDelegation(source.delegated || metadata.delegated),
            backup: summarizeBackup(source.backup || metadata.backup || source.backupSummary || metadata.backupSummary),
            compatibilitySource: safeText(source.compatibilitySource || metadata.compatibilitySource || metadata.legacySurface || '', 96),
            safe: safeValue(metadata),
        };
        if (!result.scope && surface === 'keyboard-shortcut') result.scope = 'global';
        if (!result.scope && surface === 'command') result.scope = 'player';
        return result;
    }
    function accessibleName(record) {
        return safeText(record.accessibleName || record.ariaLabel || record.metadata.explicitAccessibleLabel || '', 120);
    }
    function validateAccessibility(record) {
        const violations = [];
        const interactive = ['settings-panel', 'player-control', 'player-panel', 'player-overlay', 'keyboard-shortcut', 'command', 'tour', 'library-action'].includes(record.surface);
        if (interactive && !accessibleName(record)) {
            violations.push({ code: 'missing-accessible-name', severity: 'error', reason: 'Interactive UI contribution needs a label or accessibleName' });
        }
        if (['player-panel', 'player-overlay', 'tour'].includes(record.surface) && record.metadata.focusPolicy === 'trap' && !record.metadata.closePolicy) {
            violations.push({ code: 'missing-close-policy', severity: 'warning', reason: 'Focus trapping UI should declare a close policy' });
        }
        if (record.surface === 'player-overlay' && record.metadata.requiresReducedMotion && !record.metadata.supportsReducedMotion) {
            violations.push({ code: 'missing-reduced-motion-policy', severity: 'warning', reason: 'Animated overlay should declare reduced-motion support' });
        }
        if (record.surface === 'keyboard-shortcut' && !record.metadata.key) {
            violations.push({ code: 'missing-shortcut-key', severity: 'error', reason: 'Shortcut contribution needs a key' });
        }
        return violations;
    }
    function conflictBucket(record) {
        const m = record.metadata || {};
        if (record.surface === 'keyboard-shortcut') return `${record.surface}:${m.panelId || 'default'}:${m.scope || 'global'}:${m.key || record.contributionId}`;
        if (record.surface === 'command') return `${record.surface}:${m.scope || 'global'}:${m.commandId || record.contributionId}`;
        if (record.surface === 'visualization') return `${record.surface}:${record.logicalKey || record.contributionId}`;
        if (record.surface === 'library-action') return `${record.surface}:${m.region}:${m.slot || record.contributionId}`;
        if (record.surface === 'player-overlay') return `${record.surface}:${m.region}:${m.layer || record.contributionId}`;
        return `${record.surface}:${m.region}:${m.slot || m.targetId || record.logicalKey || record.contributionId}`;
    }
    function ordered(recordsForBucket) {
        return recordsForBucket.slice().sort((a, b) => {
            const nativeDelta = Number(b.compatibilityMode === 'native') - Number(a.compatibilityMode === 'native');
            if (nativeDelta) return nativeDelta;
            const priorityDelta = Number(b.metadata.priority || 0) - Number(a.metadata.priority || 0);
            if (priorityDelta) return priorityDelta;
            if (a.sequence !== b.sequence) return a.sequence - b.sequence;
            return `${a.pluginId}:${a.contributionId}`.localeCompare(`${b.pluginId}:${b.contributionId}`);
        });
    }
    function applyConflictPolicy() {
        const byLogical = new Map();
        for (const record of records.values()) {
            record.status = record.enabled === false ? 'disabled' : 'registered';
            record.supersededBy = null;
            record.diagnosticReason = '';
            record.conflictBucket = conflictBucket(record);
            if (record.logicalKey) {
                const list = byLogical.get(record.logicalKey) || [];
                list.push(record);
                byLogical.set(record.logicalKey, list);
            }
        }
        for (const list of byLogical.values()) {
            const winner = ordered(list)[0];
            for (const record of list) {
                if (record !== winner && record.compatibilityMode === 'compatibility' && winner.compatibilityMode === 'native') {
                    record.status = 'superseded';
                    record.supersededBy = `${winner.pluginId}:${winner.contributionId}`;
                    record.diagnosticReason = `Native contribution ${record.supersededBy} supersedes this compatibility record`;
                    const b = bridges.get(bridgeKey(record.bridgeId, record.pluginId, record.surface));
                    if (b) {
                        b.status = 'superseded';
                        b.supersededBy = record.supersededBy;
                    }
                }
            }
        }
        const byBucket = new Map();
        for (const record of records.values()) {
            if (['disabled', 'superseded', 'unregistered'].includes(record.status)) continue;
            const list = byBucket.get(record.conflictBucket) || [];
            list.push(record);
            byBucket.set(record.conflictBucket, list);
        }
        for (const list of byBucket.values()) {
            if (list.length < 2) continue;
            const winner = ordered(list)[0];
            for (const record of list) {
                if (record === winner) continue;
                record.status = 'degraded';
                record.diagnosticReason = `Conflicts with higher-priority contribution ${winner.pluginId}:${winner.contributionId}`;
            }
        }
        for (const record of records.values()) {
            const errors = record.accessibilityViolations.filter(item => item.severity === 'error');
            if (errors.length && !['disabled', 'superseded', 'unregistered'].includes(record.status)) {
                record.status = 'degraded';
                record.diagnosticReason = errors[0].reason;
            }
        }
    }
    function recordOutcome(operation, status, detail = {}) {
        const outcome = {
            operation: safeText(operation, 80),
            status: TERMINAL_OUTCOMES.has(status) ? status : 'failed',
            surface: safeText(detail.surface || '', 48),
            pluginId: safeText(detail.pluginId || '', 80),
            contributionId: safeText(detail.contributionId || '', 80),
            reason: safeText(detail.reason || '', 180),
            delegatedCapability: safeText(detail.delegatedCapability || '', 80),
            timestamp: now(),
        };
        bounded(recentOutcomes, outcome);
        return outcome;
    }
    function contributionApi() { return window.slopsmith && window.slopsmith.uiContributions; }
    function navApi() { return window.slopsmith && window.slopsmith.uiNavigation; }
    function contributionPayload(record) {
        const mappedSurface = CONTRIBUTION_SURFACES[record.surface];
        if (!mappedSurface) return null;
        return {
            pluginId: record.pluginId,
            contributionId: `specialized-${record.contributionId}`,
            surface: mappedSurface,
            region: record.metadata.region || SURFACE_REGIONS[record.surface],
            label: record.metadata.label || record.contributionId,
            priority: record.metadata.priority,
            mounted: record.lifecycleState !== 'unmounted',
            compatibilityMode: record.compatibilityMode,
            logicalKey: record.logicalKey,
            bridgeId: record.bridgeId,
            metadata: {
                specializedSurface: record.surface,
                sourceContributionId: record.contributionId,
                panelId: record.metadata.panelId,
                key: record.metadata.key,
                scope: record.metadata.scope,
                layer: record.metadata.layer,
                supportsCustomRenderer: record.metadata.supportsCustomRenderer,
                legacySurface: record.metadata.compatibilitySource,
            },
        };
    }
    function syncContribution(record, removed = false) {
        const api = contributionApi();
        if (!api) return;
        const payload = contributionPayload(record);
        if (!payload) return;
        try {
            if (removed) api.unregisterContribution({ pluginId: payload.pluginId, contributionId: payload.contributionId, reason: 'specialized host unregister' });
            else {
                api.registerContribution(payload);
                if (record.enabled === false || record.status === 'disabled') api.disable({ pluginId: payload.pluginId, contributionId: payload.contributionId, reason: 'specialized host disabled' });
                else api.mount({ pluginId: payload.pluginId, contributionId: payload.contributionId, reason: 'specialized host registered' });
            }
        } catch (err) {
            recordOutcome('ui-contributions-sync', 'failed', { surface: record.surface, pluginId: record.pluginId, contributionId: record.contributionId, reason: err && err.message });
        }
    }
    function syncNavigationBridge(record) {
        if (record.surface !== 'settings-panel') return;
        const nav = navApi();
        if (!nav || typeof nav.recordBridgeHit !== 'function' || record.compatibilityMode !== 'compatibility') return;
        try {
            nav.recordBridgeHit({ bridgeId: record.bridgeId || LEGACY_BRIDGES[record.surface], pluginId: record.pluginId, legacySurface: record.metadata.compatibilitySource || record.surface, status: 'used' });
        } catch (_) {}
    }
    function normalizeRecord(source, domainName = '') {
        const input = isPlainObject(source) ? source : {};
        const surface = normalizeSurface(input.surface, domainName);
        const pluginId = safeId(input.pluginId || input.ownerPluginId || input.providerId, 'unknown-plugin');
        const contributionId = safeId(input.contributionId || input.id || input.entryId || input.panelId || input.providerId, `${surface || 'surface'}-${++sequence}`);
        const metadata = normalizeMetadata(surface, input);
        const logicalKey = safeText(input.logicalKey || `${pluginId}:${surface}:${metadata.slot || metadata.key || metadata.commandId || metadata.targetId || contributionId}`, 160);
        const compatibilityMode = normalizeCompatibility(input.compatibilityMode || input.sourceMode);
        const record = {
            pluginId,
            contributionId,
            surface,
            domain: SURFACE_TO_DOMAIN[surface] || domainName,
            label: metadata.label,
            accessibleName: safeText(input.accessibleName || input.ariaLabel || '', 120),
            metadata,
            logicalKey,
            bridgeId: safeText(input.bridgeId || (compatibilityMode === 'compatibility' ? `${LEGACY_BRIDGES[surface]}:${pluginId}:${contributionId}` : ''), 160),
            compatibilityMode,
            enabled: input.enabled !== false,
            availability: metadata.availability || 'available',
            status: 'registered',
            lifecycleState: safeText(input.lifecycleState || 'registered', 48),
            currentContext: safeValue(input.currentContext || null),
            order: { priority: metadata.priority, sequence: ++sequence },
            sequence,
            createdAt: now(),
            updatedAt: now(),
            lastOutcome: null,
            lastDelegatedOutcome: null,
            accessibilityViolations: [],
            supersededBy: null,
            diagnosticReason: '',
        };
        record.accessibilityViolations = validateAccessibility(record);
        return record;
    }
    function registerContribution(source, options = {}) {
        const record = normalizeRecord(source, options.domainName || '');
        if (!record.surface || !VALID_SURFACES.has(record.surface)) {
            recordOutcome('register', 'validation-failed', { surface: record.surface, pluginId: record.pluginId, contributionId: record.contributionId, reason: 'Unsupported specialized UI surface' });
            return { ok: false, outcome: 'validation-failed', reason: 'Unsupported specialized UI surface' };
        }
        if (!record.pluginId || !record.contributionId) {
            recordOutcome('register', 'validation-failed', { surface: record.surface, pluginId: record.pluginId, contributionId: record.contributionId, reason: 'pluginId and contributionId are required' });
            return { ok: false, outcome: 'validation-failed', reason: 'pluginId and contributionId are required' };
        }
        const key = recordKey(record.pluginId, record.contributionId);
        const existing = records.get(key);
        if (existing && (existing.surface !== record.surface || existing.logicalKey !== record.logicalKey)) {
            recordOutcome('register', 'validation-failed', { surface: record.surface, pluginId: record.pluginId, contributionId: record.contributionId, reason: 'Contribution id already registered for a different specialized UI record' });
            return { ok: false, outcome: 'validation-failed', reason: 'contributionId must be unique per plugin across specialized UI surfaces' };
        }
        const storedEnabled = storageRead()[key];
        if (typeof storedEnabled === 'boolean') record.enabled = storedEnabled;
        records.set(key, existing ? { ...existing, ...record, createdAt: existing.createdAt, sequence: existing.sequence, updatedAt: now() } : record);
        const saved = records.get(key);
        if (saved.compatibilityMode === 'compatibility' && saved.bridgeId) {
            registerBridge({ bridgeId: saved.bridgeId, pluginId: saved.pluginId, surface: saved.surface, legacySurface: saved.metadata.compatibilitySource || saved.surface, status: 'used' });
        }
        applyConflictPolicy();
        if (records.size <= 20 || options.syncPlacement) syncContribution(saved);
        syncNavigationBridge(saved);
        saved.lastOutcome = recordOutcome(existing ? 'update' : 'register', existing ? 'updated' : 'registered', saved);
        maybeContributeDiagnostics();
        emit('ui-specialized-hosts:registered', summarizeRecord(saved));
        return { ok: true, outcome: existing ? 'updated' : 'registered', contribution: summarizeRecord(saved) };
    }
    function updateContribution(source) {
        const pluginId = safeId(source && source.pluginId, '');
        const contributionId = safeId(source && (source.contributionId || source.id), '');
        const existing = records.get(recordKey(pluginId, contributionId));
        if (!existing) return { ok: false, outcome: 'stale', reason: 'Contribution is not registered' };
        return registerContribution({ ...existing, ...(source || {}), surface: existing.surface, logicalKey: existing.logicalKey });
    }
    function unregisterContribution(source = {}) {
        const pluginId = safeId(source.pluginId, '');
        const contributionId = safeId(source.contributionId || source.id, '');
        const key = recordKey(pluginId, contributionId);
        const existing = records.get(key);
        if (!existing) return { ok: false, outcome: 'stale', reason: 'Contribution is not registered' };
        records.delete(key);
        syncContribution(existing, true);
        applyConflictPolicy();
        recordOutcome('unregister', 'unregistered', existing);
        maybeContributeDiagnostics();
        emit('ui-specialized-hosts:unregistered', summarizeRecord(existing));
        return { ok: true, outcome: 'unregistered' };
    }
    function setEnabled(source = {}, enabled) {
        const pluginId = safeId(source.pluginId, '');
        const contributionId = safeId(source.contributionId || source.id, '');
        const key = recordKey(pluginId, contributionId);
        const existing = records.get(key);
        if (!existing) return { ok: false, outcome: 'stale', reason: 'Contribution is not registered' };
        existing.enabled = !!enabled;
        existing.updatedAt = now();
        const storage = storageRead();
        storage[key] = existing.enabled;
        storageWrite(storage);
        applyConflictPolicy();
        syncContribution(existing);
        existing.lastOutcome = recordOutcome(existing.enabled ? 'enable' : 'disable', existing.enabled ? 'enabled' : 'disabled', existing);
        maybeContributeDiagnostics();
        emit('ui-specialized-hosts:enabled-changed', summarizeRecord(existing));
        return { ok: true, outcome: existing.enabled ? 'enabled' : 'disabled', contribution: summarizeRecord(existing) };
    }
    function setLifecycle(source = {}, lifecycleState, reason = '') {
        const record = records.get(recordKey(safeId(source.pluginId, ''), safeId(source.contributionId || source.id, '')));
        if (!record) return { ok: false, outcome: 'stale', reason: 'Contribution is not registered' };
        record.lifecycleState = safeText(lifecycleState || 'registered', 48);
        record.updatedAt = now();
        record.lastOutcome = recordOutcome('lifecycle', 'handled', { ...record, reason });
        maybeContributeDiagnostics();
        return { ok: true, outcome: 'handled', contribution: summarizeRecord(record) };
    }
    function listContributions(filter = {}) {
        applyConflictPolicy();
        const surface = normalizeSurface(filter.surface, filter.domainName);
        const pluginId = safeId(filter.pluginId, '');
        let out = Array.from(records.values());
        if (surface) out = out.filter(record => record.surface === surface);
        if (pluginId) out = out.filter(record => record.pluginId === pluginId);
        out = out.sort((a, b) => {
            const surfaceDelta = a.surface.localeCompare(b.surface);
            if (surfaceDelta) return surfaceDelta;
            const priorityDelta = Number(b.metadata.priority || 0) - Number(a.metadata.priority || 0);
            if (priorityDelta) return priorityDelta;
            return `${a.pluginId}:${a.contributionId}`.localeCompare(`${b.pluginId}:${b.contributionId}`);
        }).map(summarizeRecord);
        recordOutcome('list', 'listed', { surface, pluginId });
        return { ok: true, outcome: 'listed', contributions: out };
    }
    function inspect(source = {}) {
        const pluginId = safeId(source.pluginId, '');
        const contributionId = safeId(source.contributionId || source.id, '');
        if (pluginId && contributionId) {
            const record = records.get(recordKey(pluginId, contributionId));
            recordOutcome('inspect', record ? 'inspected' : 'stale', { pluginId, contributionId, surface: record && record.surface });
            return record ? summarizeRecord(record, true) : null;
        }
        return snapshotDiagnostics({ exportMode: source.exportMode || 'local-inspector' });
    }
    function registerBridge(source = {}) {
        const surface = normalizeSurface(source.surface, source.domainName);
        const pluginId = safeId(source.pluginId, 'unknown-plugin');
        const bridgeId = safeText(source.bridgeId || LEGACY_BRIDGES[surface] || 'ui.specialized.legacy', 160);
        const key = bridgeKey(bridgeId, pluginId, surface);
        const existing = bridges.get(key) || { bridgeId, pluginId, surface, hitCount: 0, firstSeenAt: now() };
        existing.status = safeText(source.status || existing.status || 'used', 48);
        existing.legacySurface = safeText(source.legacySurface || source.compatibilitySource || existing.legacySurface || '', 120);
        existing.reason = safeText(source.reason || existing.reason || '', 180);
        existing.supersededBy = safeText(source.supersededBy || existing.supersededBy || '', 160);
        existing.lastSeenAt = now();
        bridges.set(key, existing);
        return existing;
    }
    function recordBridgeHit(source = {}) {
        const bridge = registerBridge(source);
        bridge.hitCount += 1;
        bridge.status = source.status || bridge.status || 'used';
        recordOutcome('record-bridge-hit', 'handled', { surface: bridge.surface, pluginId: bridge.pluginId, reason: bridge.legacySurface });
        const ui = contributionApi();
        if (ui && typeof ui.recordBridgeHit === 'function' && CONTRIBUTION_SURFACES[bridge.surface]) {
            try { ui.recordBridgeHit({ bridgeId: bridge.bridgeId, pluginId: bridge.pluginId, surface: CONTRIBUTION_SURFACES[bridge.surface], legacySurface: bridge.legacySurface, status: bridge.status }); }
            catch (_) {}
        }
        maybeContributeDiagnostics();
        emit('ui-specialized-hosts:bridge-hit', { ...bridge });
        return { ok: true, outcome: 'handled', bridge: { ...bridge } };
    }
    function commandNeedsUserAction(record) {
        if (['tour', 'library-action', 'command'].includes(record.surface)) return true;
        const delegated = record.metadata.delegated;
        return !!(delegated && delegated.requiresUserAction);
    }
    async function dispatchContribution(source = {}) {
        const record = records.get(recordKey(safeId(source.pluginId, ''), safeId(source.contributionId || source.id, '')));
        if (!record) return { ok: false, outcome: 'stale', reason: 'Contribution is not registered' };
        if (record.enabled === false || record.status === 'disabled') return { ok: false, outcome: 'disabled', reason: 'Contribution is disabled' };
        if (['degraded', 'superseded'].includes(record.status)) return { ok: false, outcome: 'degraded', reason: record.diagnosticReason || record.status };
        if (commandNeedsUserAction(record) && source.authorization !== 'user-action') {
            record.lastOutcome = recordOutcome('dispatch', 'user-action-required', record);
            return { ok: false, outcome: 'user-action-required', reason: 'Visible user action is required' };
        }
        const delegated = normalizeDelegation(source.delegated || record.metadata.delegated);
        if (delegated && typeof capabilities.command === 'function') {
            try {
                const result = await capabilities.command(delegated.capability, delegated.command, {
                    requester: source.requester || record.pluginId,
                    origin: 'ui-specialized-hosts',
                    payload: safeValue(source.payload || {}),
                    authorization: source.authorization,
                    timeoutMs: source.timeoutMs || 2000,
                });
                record.lastDelegatedOutcome = { capability: delegated.capability, command: delegated.command, outcome: result.outcome, status: result.status || result.outcome, reason: safeText(result.reason || '', 160), timestamp: now() };
                record.lastOutcome = recordOutcome('dispatch', result.outcome || 'handled', { ...record, delegatedCapability: delegated.capability, reason: result.reason || '' });
                contributeDiagnostics();
                return { ok: ['handled', 'queued', 'completed', 'approved'].includes(result.outcome), outcome: result.outcome, delegated: record.lastDelegatedOutcome };
            } catch (err) {
                record.lastDelegatedOutcome = { capability: delegated.capability, command: delegated.command, outcome: 'failed', reason: safeText(err && err.message, 160), timestamp: now() };
                record.lastOutcome = recordOutcome('dispatch', 'failed', { ...record, delegatedCapability: delegated.capability, reason: err && err.message });
                contributeDiagnostics();
                return { ok: false, outcome: 'failed', delegated: record.lastDelegatedOutcome };
            }
        }
        record.lastOutcome = recordOutcome('dispatch', 'handled', record);
        contributeDiagnostics();
        return { ok: true, outcome: 'handled', contribution: summarizeRecord(record) };
    }
    function configureApp(adapter = {}) {
        appAdapter = isPlainObject(adapter) ? adapter : null;
        return { ok: true, outcome: 'handled' };
    }
    function recordAppContext(context = {}) {
        if (appAdapter && typeof appAdapter.getCurrentContext === 'function' && !context.activeScreenId && !context.screenId) {
            try { context = { ...appAdapter.getCurrentContext(), ...context }; }
            catch (_) {}
        }
        contextState.previousScreenId = safeText(context.previousScreenId || contextState.activeScreenId || '', 80);
        contextState.activeScreenId = safeText(context.activeScreenId || context.screenId || '', 80);
        contextState.playerVisible = contextState.activeScreenId === 'player';
        contextState.libraryVisible = ['home', 'favorites'].includes(contextState.activeScreenId);
        contextState.updatedAt = now();
        for (const record of records.values()) {
            const target = SURFACE_CONTEXT[record.surface];
            if (target === 'settings') record.lifecycleState = contextState.activeScreenId === 'settings' ? 'visible' : 'hidden';
            else if (target === 'player') record.lifecycleState = contextState.activeScreenId === 'player' ? 'visible' : 'hidden';
            else if (target === 'library') record.lifecycleState = contextState.libraryVisible ? 'visible' : 'hidden';
        }
        recordOutcome('context', 'handled', { reason: contextState.activeScreenId });
        maybeContributeDiagnostics();
        emit('ui-specialized-hosts:context', { ...contextState });
        return { ok: true, outcome: 'handled', context: { ...contextState } };
    }
    function recordPluginHydration(plugin = {}) {
        const pluginId = safeId(plugin.id || plugin.pluginId, '');
        if (!pluginId) return { ok: false, outcome: 'validation-failed', reason: 'plugin id is required' };
        const results = [];
        if (plugin.settings || plugin.has_settings) {
            results.push(registerContribution({ pluginId, contributionId: 'legacy-settings', surface: 'settings-panel', label: plugin.name || pluginId, compatibilityMode: 'compatibility', bridgeId: `legacy-settings-panel:${pluginId}`, logicalKey: `${pluginId}:settings-panel`, metadata: { panelId: `plugin-settings-${pluginId}`, legacySurface: 'settings.html', backup: plugin.settings && plugin.settings.server_files ? { hasServerFiles: true } : null } }));
            recordBridgeHit({ bridgeId: `legacy-settings-panel:${pluginId}`, pluginId, surface: 'settings-panel', legacySurface: 'settings.html' });
        }
        if (plugin.type === 'visualization' || plugin.visualization) {
            results.push(registerContribution({ pluginId, contributionId: 'legacy-visualization', surface: 'visualization', label: plugin.name || pluginId, compatibilityMode: 'compatibility', bridgeId: `legacy-visualization:${pluginId}`, logicalKey: `${pluginId}:visualization`, metadata: { legacySurface: 'type:visualization' } }));
            recordBridgeHit({ bridgeId: `legacy-visualization:${pluginId}`, pluginId, surface: 'visualization', legacySurface: 'type:visualization' });
        }
        if (plugin.tour || plugin.has_tour) {
            results.push(registerContribution({ pluginId, contributionId: 'legacy-tour', surface: 'tour', label: plugin.name || pluginId, compatibilityMode: 'compatibility', bridgeId: `legacy-tour:${pluginId}`, logicalKey: `${pluginId}:tour`, metadata: { tourId: pluginId, legacySurface: 'tour.json', requiresUserAction: true } }));
            recordBridgeHit({ bridgeId: `legacy-tour:${pluginId}`, pluginId, surface: 'tour', legacySurface: 'tour.json' });
        }
        return { ok: true, outcome: 'handled', results };
    }
    function summarizeRecord(record, verbose = false) {
        const base = {
            pluginId: record.pluginId,
            contributionId: record.contributionId,
            surface: record.surface,
            domain: record.domain,
            label: record.metadata.label || record.label,
            status: record.status,
            enabled: record.enabled !== false,
            lifecycleState: record.lifecycleState,
            availability: record.availability,
            compatibilityMode: record.compatibilityMode,
            logicalKey: record.logicalKey,
            conflictBucket: record.conflictBucket || conflictBucket(record),
            diagnosticReason: record.diagnosticReason,
            supersededBy: record.supersededBy,
            priority: record.metadata.priority || 0,
            accessibleName: accessibleName(record),
            accessibilityViolations: record.accessibilityViolations.map(item => ({ code: item.code, severity: item.severity, reason: item.reason })),
            metadata: {
                region: record.metadata.region,
                scope: record.metadata.scope,
                panelId: record.metadata.panelId,
                commandId: record.metadata.commandId,
                key: record.metadata.key,
                layer: record.metadata.layer,
                slot: record.metadata.slot,
                targetId: record.metadata.targetId,
                lifecyclePolicy: record.metadata.lifecyclePolicy,
                visibility: record.metadata.visibility,
                redactionClass: record.metadata.redactionClass,
                focusPolicy: record.metadata.focusPolicy,
                closePolicy: record.metadata.closePolicy,
                supportsReducedMotion: record.metadata.supportsReducedMotion,
                supportsCustomRenderer: record.metadata.supportsCustomRenderer,
                backup: record.metadata.backup,
                delegated: record.metadata.delegated,
                help: record.metadata.help,
            },
            lastOutcome: record.lastOutcome,
            lastDelegatedOutcome: record.lastDelegatedOutcome,
            updatedAt: record.updatedAt,
        };
        if (verbose) base.safeMetadata = safeValue(record.metadata.safe || {});
        return base;
    }
    function compactRecord(record) {
        const metadata = {};
        for (const key of ['region', 'scope', 'panelId', 'commandId', 'key', 'layer', 'slot', 'targetId', 'redactionClass']) {
            if (record.metadata[key]) metadata[key] = record.metadata[key];
        }
        if (record.metadata.backup) metadata.backup = record.metadata.backup;
        if (record.metadata.delegated) metadata.delegated = record.metadata.delegated;
        return {
            pluginId: record.pluginId,
            contributionId: record.contributionId,
            surface: record.surface,
            status: record.status,
            lifecycleState: record.lifecycleState,
            compatibilityMode: record.compatibilityMode,
            logicalKey: record.logicalKey,
            diagnosticReason: record.diagnosticReason,
            supersededBy: record.supersededBy,
            metadata,
            accessibilityViolations: record.accessibilityViolations.map(item => ({ code: item.code, severity: item.severity, reason: item.reason })),
            lastDelegatedOutcome: record.lastDelegatedOutcome,
        };
    }
    function migrationGates() {
        applyConflictPolicy();
        const result = [];
        for (const surface of Object.keys(SURFACE_TO_DOMAIN)) {
            const items = Array.from(records.values()).filter(record => record.surface === surface);
            const bridgeList = Array.from(bridges.values()).filter(bridge => bridge.surface === surface);
            const unexpectedBridgeHits = bridgeList.filter(bridge => bridge.status !== 'superseded' && bridge.status !== 'expected').reduce((sum, bridge) => sum + Number(bridge.hitCount || 0), 0);
            const conflicts = items.filter(record => record.status === 'degraded' && /Conflicts/.test(record.diagnosticReason)).length;
            const accessibility = items.reduce((sum, record) => sum + record.accessibilityViolations.length, 0);
            const nativeCoverage = items.some(record => record.compatibilityMode === 'native' && record.status !== 'disabled');
            const unsupported = bridgeList.filter(bridge => bridge.status === 'unsupported').length;
            const blockers = unexpectedBridgeHits + conflicts + accessibility + unsupported;
            result.push({
                surface,
                domain: SURFACE_TO_DOMAIN[surface],
                status: blockers ? 'blocked' : (nativeCoverage ? 'ready' : 'watching'),
                readyForRemoval: !!nativeCoverage && blockers === 0,
                nativeCoverage,
                unexpectedBridgeHits,
                conflicts,
                accessibilityViolations: accessibility,
                unsupportedBehavior: unsupported,
                unresolvedBlockers: blockers,
            });
        }
        return result;
    }
    function snapshotDiagnostics(options = {}) {
        applyConflictPolicy();
        const contributions = Array.from(records.values()).map(record => options.exportMode === 'local-inspector' ? summarizeRecord(record, true) : compactRecord(record));
        const surfaces = Object.keys(SURFACE_TO_DOMAIN).map(surface => {
            const surfaceRecords = contributions.filter(record => record.surface === surface);
            return {
                surface,
                domain: SURFACE_TO_DOMAIN[surface],
                contributionCount: surfaceRecords.length,
                nativeCount: surfaceRecords.filter(record => record.compatibilityMode === 'native').length,
                compatibilityCount: surfaceRecords.filter(record => record.compatibilityMode === 'compatibility').length,
                disabledCount: surfaceRecords.filter(record => record.status === 'disabled').length,
                degradedCount: surfaceRecords.filter(record => ['degraded', 'failed', 'stale', 'unsupported'].includes(record.status)).length,
            };
        });
        const conflicts = contributions.filter(record => record.status === 'degraded' || record.supersededBy).map(record => ({ pluginId: record.pluginId, contributionId: record.contributionId, surface: record.surface, status: record.status, diagnosticReason: record.diagnosticReason, supersededBy: record.supersededBy }));
        const accessibility = contributions.flatMap(record => record.accessibilityViolations.map(item => ({ pluginId: record.pluginId, contributionId: record.contributionId, surface: record.surface, code: item.code, severity: item.severity, reason: item.reason })));
        const snapshot = {
            schema: SCHEMA,
            version: 1,
            generatedAt: now(),
            context: { ...contextState },
            surfaces,
            contributions,
            conflicts,
            accessibility,
            bridges: Array.from(bridges.values()).map(bridge => ({ ...bridge })),
            migrationGates: migrationGates(),
            recentOutcomes: recentOutcomes.slice(-80),
            limits: { maxSnapshotBytes: MAX_SNAPSHOT_BYTES, maxHistory: MAX_HISTORY },
            redaction: REDACTION_NOTES.slice(),
            notes: [],
        };
        let json = JSON.stringify(snapshot);
        if (json.length > MAX_SNAPSHOT_BYTES) {
            const criticalStatuses = new Set(['degraded', 'failed', 'stale', 'unsupported', 'superseded', 'disabled']);
            snapshot.contributions = snapshot.contributions.filter(record => criticalStatuses.has(record.status) || record.lifecycleState === 'visible').slice(0, 120);
            snapshot.recentOutcomes = snapshot.recentOutcomes.slice(-45);
            snapshot.notes.push('trimmed-to-diagnostics-budget');
            json = JSON.stringify(snapshot);
        }
        snapshot.snapshotBytes = json.length;
        return snapshot;
    }
    function contributeDiagnostics() {
        const diagnostics = window.slopsmith && window.slopsmith.diagnostics;
        if (diagnostics && typeof diagnostics.contribute === 'function') {
            try { diagnostics.contribute('ui-specialized-hosts', snapshotDiagnostics({ exportMode: 'support-bundle' })); }
            catch (_) {}
        }
    }
    function maybeContributeDiagnostics() {
        if (records.size <= 20) contributeDiagnostics();
    }
    function commandHandler(domainName, commandName) {
        return async (context = {}) => {
            const payload = isPlainObject(context.payload) ? context.payload : {};
            const surface = normalizeSurface(payload.surface, domainName);
            if (commandName === 'register') return { outcome: 'handled', payload: registerContribution({ ...payload, surface }, { domainName }) };
            if (commandName === 'update') return { outcome: 'handled', payload: updateContribution({ ...payload, surface }) };
            if (commandName === 'unregister') return { outcome: 'handled', payload: unregisterContribution(payload) };
            if (commandName === 'enable') return { outcome: 'handled', payload: setEnabled(payload, true) };
            if (commandName === 'disable') return { outcome: 'handled', payload: setEnabled(payload, false) };
            if (commandName === 'set-enabled') return { outcome: 'handled', payload: setEnabled(payload, payload.enabled !== false) };
            if (commandName === 'list') return { outcome: 'handled', payload: listContributions({ ...payload, surface, domainName }) };
            if (commandName === 'inspect') return { outcome: 'handled', payload: inspect({ ...payload, surface, domainName }) };
            if (commandName === 'record-bridge-hit') return { outcome: 'handled', payload: recordBridgeHit({ ...payload, surface }) };
            if (commandName === 'migration-gates') return { outcome: 'handled', payload: { gates: migrationGates().filter(gate => !surface || gate.surface === surface) } };
            if (['dispatch', 'start', 'run', 'activate'].includes(commandName)) return { outcome: 'handled', payload: await dispatchContribution(payload) };
            if (commandName === 'lifecycle') return { outcome: 'handled', payload: setLifecycle(payload, payload.lifecycleState, payload.reason) };
            return { outcome: 'unsupported-command', reason: `Unsupported specialized UI command ${commandName}` };
        };
    }
    const COMMANDS = ['register', 'update', 'unregister', 'enable', 'disable', 'set-enabled', 'list', 'inspect', 'lifecycle', 'dispatch', 'start', 'run', 'activate', 'record-bridge-hit', 'migration-gates'];
    for (const [surface, domain] of Object.entries(SURFACE_TO_DOMAIN)) {
        const handlers = {};
        for (const commandName of COMMANDS) handlers[commandName] = commandHandler(domain, commandName);
        capabilities.registerOwner(domain, {
            pluginId: HOST_PLUGIN_ID,
            kind: domain === 'visualization' ? 'provider-coordinator' : 'command',
            commands: COMMANDS,
            events: ['ui-specialized-hosts:registered', 'ui-specialized-hosts:unregistered', 'ui-specialized-hosts:enabled-changed', 'ui-specialized-hosts:bridge-hit', 'ui-specialized-hosts:context'],
            safety: surface === 'settings-panel' ? 'sensitive' : 'safe',
            handlers,
            description: `Specialized UI host for ${surface} contributions.`,
        });
    }

    const api = {
        version: 1,
        schema: SCHEMA,
        surfaces: Object.freeze(Object.keys(SURFACE_TO_DOMAIN)),
        registerContribution,
        updateContribution,
        unregisterContribution,
        enable: (payload) => setEnabled(payload, true),
        disable: (payload) => setEnabled(payload, false),
        setContributionEnabled: setEnabled,
        setLifecycle,
        listContributions,
        inspect,
        dispatchContribution,
        registerBridge,
        recordBridgeHit,
        migrationGates,
        snapshotDiagnostics,
        getDiagnostics: snapshotDiagnostics,
        configureApp,
        recordAppContext,
        recordPluginHydration,
        safeValue,
    };
    window.slopsmith.uiSpecializedHosts = api;
    contributeDiagnostics();
    emit('slopsmith:ui-specialized-hosts:ready', { version: 1 });
})();