// Core UI contribution host capability domain.
(function () {
    'use strict';

    window.slopsmith = window.slopsmith || {};
    const capabilities = window.slopsmith.capabilities;
    if (!capabilities || capabilities.version !== 1) return;
    if (window.slopsmith.uiContributions && window.slopsmith.uiContributions.version === 1) return;

    const DOMAIN = 'ui.contributions';
    const OWNER_ID = 'core.ui.contributions';
    const SCHEMA = 'slopsmith.ui_contributions.diagnostics.v1';
    const LIST_SCHEMA = 'slopsmith.ui_contributions.list.v1';
    const STORAGE_KEY = 'slopsmith.ui_contributions.state.v1';
    const MAX_SNAPSHOT_BYTES = 64 * 1024;
    const MAX_REASON = 240;
    const MAX_LABEL = 120;
    const MAX_ID = 96;
    const MAX_RECENT_OUTCOMES = 120;
    const MIN_CRITICAL_OUTCOMES = 5;

    const SURFACES = Object.freeze([
        'navigation',
        'plugin-screen',
        'settings-panel',
        'player-control',
        'player-panel',
        'player-overlay',
        'shortcut',
        'tour',
    ]);
    const SURFACE_SET = new Set(SURFACES);
    const DEFAULT_REGIONS = Object.freeze({
        navigation: ['primary-nav.plugins'],
        'plugin-screen': ['screens.plugins'],
        'settings-panel': ['settings.plugins'],
        'player-control': ['player-controls.primary', 'player-controls.secondary'],
        'player-panel': ['player.panels.left', 'player.panels.right', 'player.panels.bottom'],
        'player-overlay': ['player.overlays.highway', 'player.overlays.hud'],
        shortcut: ['shortcuts.global', 'shortcuts.player', 'shortcuts.library', 'shortcuts.settings', 'shortcuts.plugin'],
        tour: ['tours.menu'],
    });
    const LIFECYCLE_STATES = new Set(['registered', 'pending', 'mounted', 'visible', 'hidden', 'disabled', 'degraded', 'failed', 'stale', 'superseded', 'unmounted']);
    const BRIDGE_STATUSES = new Set(['expected', 'active', 'used', 'superseded', 'unsupported', 'removed']);
    const OUTCOME_STATUSES = new Set(['handled', 'degraded', 'disabled', 'unsupported', 'duplicate', 'conflict', 'superseded', 'stale', 'failed', 'timeout', 'invalid', 'pending']);
    const COMPATIBILITY_MODES = new Set(['native', 'compatibility', 'superseded']);
    const CRITICAL_OUTCOMES = new Set(['failed', 'conflict', 'unsupported', 'duplicate', 'stale', 'timeout', 'invalid']);
    const STATUS_LABELS = Object.freeze({
        registered: 'Registered',
        pending: 'Waiting for target',
        mounted: 'Mounted',
        visible: 'Visible',
        hidden: 'Hidden',
        disabled: 'Disabled',
        degraded: 'Degraded',
        failed: 'Failed',
        stale: 'Stale',
        superseded: 'Superseded',
        unmounted: 'Unmounted',
        unavailable: 'Unavailable',
        unsupported: 'Unsupported',
        duplicate: 'Duplicate',
        conflict: 'Conflict',
    });
    const SENSITIVE_KEY_RE = /(^|_)(setting|settings|value|secret|token|password|apikey|api_key|path|filename|url|selector|handle|callback|function|payload|private|local|html|dom|node|element|text|input)(_|$)/i;
    const PATH_RE = /(\/Users\/[^\s]+|[A-Za-z]:\\[^\s]+|https?:\/\/[^\s]+)/i;

    let sequence = 0;
    const contributions = new Map();
    const contributionIdsByPlugin = new Map();
    const regions = new Map();
    const bridges = new Map();
    const recentOutcomes = [];
    const userEnabled = new Map();
    const orderPrefs = new Map();
    let storageLoaded = false;
    let lastDiagnostics = null;

    function _now() { return new Date().toISOString(); }

    function _string(value, fallback = '') {
        const normalized = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
        return normalized || fallback;
    }

    function _bounded(value, max = MAX_REASON) {
        return _redactString(_string(value)).slice(0, max);
    }

    function _idPart(value, fallback = '') {
        return _string(value, fallback).replace(/[^A-Za-z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_ID) || fallback;
    }

    function _array(value) {
        if (Array.isArray(value)) return value;
        if (value == null) return [];
        return [value];
    }

    function _uniqueStrings(value) {
        const out = [];
        const seen = new Set();
        for (const item of _array(value)) {
            const normalized = _idPart(item);
            if (!normalized || seen.has(normalized)) continue;
            seen.add(normalized);
            out.push(normalized);
        }
        return out;
    }

    function _plainObject(value) {
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }

    function _priority(value) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return Math.max(-100000, Math.min(100000, numeric));
        if (value === 'critical') return 1000;
        if (value === 'high') return 100;
        if (value === 'low') return -100;
        return 0;
    }

    function _redactString(value) {
        return _string(value)
            .replace(/\/Users\/[^\s/]+(?:\/[^\s]*)?/g, '[path]')
            .replace(/[A-Za-z]:\\[^\s]+/g, '[path]')
            .replace(/https?:\/\/[^\s?#]+[^\s]*/gi, '[url]')
            .replace(/\b(token|secret|password|api[_-]?key)=([^\s&]+)/gi, '$1=[redacted]');
    }

    function _safeValue(value, depth = 0) {
        if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (typeof value === 'function') return undefined;
        if (typeof value === 'string') {
            if (PATH_RE.test(value)) return '[redacted]';
            return _bounded(value, 240);
        }
        if (depth > 4) return '[truncated]';
        if (Array.isArray(value)) return value.slice(0, 20).map(item => _safeValue(item, depth + 1)).filter(item => item !== undefined);
        if (typeof value === 'object') {
            if (value.nodeType || value.window === value || value.document || value.ownerDocument) return '[dom-handle]';
            const out = {};
            for (const [rawKey, item] of Object.entries(value).slice(0, 40)) {
                const key = _bounded(rawKey, 80);
                const compactKey = key.toLowerCase();
                if (!key || SENSITIVE_KEY_RE.test(key) || compactKey.includes('setting') || compactKey.includes('value') || compactKey.includes('secret') || compactKey.includes('token') || compactKey.includes('password') || compactKey.includes('callback') || compactKey.includes('selector') || compactKey.includes('handle')) continue;
                const safe = _safeValue(item, depth + 1);
                if (safe !== undefined) out[key] = safe;
            }
            return out;
        }
        return '';
    }

    function _key(pluginId, contributionId) {
        return `${pluginId}::${contributionId}`;
    }

    function _regionKey(surface, region) {
        return `${surface}::${region}`;
    }

    function _regionAllowed(surface, region) {
        const defaults = DEFAULT_REGIONS[surface] || [];
        if (defaults.includes(region)) return true;
        if (surface === 'shortcut' && /^shortcuts\.(global|player|library|settings|plugin)(\.|$)/.test(region)) return true;
        if (surface === 'navigation' && /^primary-nav\./.test(region)) return true;
        if (surface === 'player-overlay' && /^player\.overlays\./.test(region)) return true;
        if (surface === 'player-panel' && /^player\.panels\./.test(region)) return true;
        if (surface === 'player-control' && /^player-controls\./.test(region)) return true;
        return false;
    }

    function _loadStorage() {
        if (storageLoaded) return;
        storageLoaded = true;
        try {
            const raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            for (const [key, enabled] of Object.entries(_plainObject(parsed.enabled))) userEnabled.set(key, enabled !== false);
            for (const [key, order] of Object.entries(_plainObject(parsed.order))) orderPrefs.set(key, _safeValue(order));
        } catch (_) { /* storage is optional */ }
    }

    function _saveStorage() {
        try {
            if (!window.localStorage) return;
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                enabled: Object.fromEntries(userEnabled),
                order: Object.fromEntries(orderPrefs),
            }));
        } catch (_) { /* private mode or quota: in-memory fallback */ }
    }

    function _emit(name, detail = {}) {
        try {
            window.slopsmith.emit(`ui-contributions:${name}`, { timestamp: _now(), ...detail });
        } catch (_) { /* UI diagnostics must not break app behavior */ }
    }

    function _rememberOutcome(entry) {
        const normalized = {
            outcomeId: `ui-outcome-${++sequence}`,
            time: _now(),
            operation: _bounded(entry.operation, 80) || 'unknown',
            status: OUTCOME_STATUSES.has(entry.status) ? entry.status : 'handled',
            pluginId: _idPart(entry.pluginId, ''),
            contributionId: _idPart(entry.contributionId, ''),
            surface: SURFACE_SET.has(entry.surface) ? entry.surface : '',
            reason: _bounded(entry.reason || entry.diagnosticReason || ''),
        };
        recentOutcomes.push(normalized);
        while (recentOutcomes.length > MAX_RECENT_OUTCOMES) recentOutcomes.shift();
        return normalized;
    }

    function _statusLabel(status) {
        return STATUS_LABELS[status] || STATUS_LABELS[String(status || '').toLowerCase()] || 'Unknown';
    }

    function _surfaceMetadata(surface, metadata) {
        const source = _plainObject(metadata);
        const safe = _safeValue(source) || {};
        if (surface === 'shortcut') {
            safe.key = _bounded(source.key || source.code, 40);
            safe.scope = _bounded(source.scope || 'global', 40);
            safe.panelId = _idPart(source.panelId || source.panel || 'default', 'default');
            safe.description = _bounded(source.description || source.label || '', MAX_LABEL);
        }
        if (surface === 'tour') {
            safe.tourId = _idPart(source.tourId || source.id || '', 'tour');
            safe.requiresUserAction = source.requiresUserAction !== false;
            safe.screens = _uniqueStrings(source.screens);
        }
        if (surface === 'player-overlay') {
            safe.layer = _idPart(source.layer || 'default', 'default');
            safe.supportsCustomRenderer = source.supportsCustomRenderer === true;
        }
        if (surface === 'player-panel') safe.panelId = _idPart(source.panelId || source.id || '', 'panel');
        if (surface === 'plugin-screen') safe.screenId = _idPart(source.screenId || source.screen || '', 'screen');
        if (surface === 'settings-panel') safe.panelId = _idPart(source.panelId || source.id || '', 'settings');
        if (surface === 'navigation') safe.screen = _idPart(source.screen || source.screenId || '', '');
        return safe;
    }

    function _conflictGroupFor(contribution) {
        const meta = contribution.metadata || {};
        if (meta.conflictGroup) return _idPart(meta.conflictGroup);
        if (contribution.surface === 'shortcut') return `${contribution.surface}:${meta.panelId || 'default'}:${meta.scope || 'global'}:${meta.key || contribution.contributionId}`;
        if (contribution.surface === 'player-overlay') return `${contribution.surface}:${contribution.region}:${meta.layer || 'default'}:${meta.target || ''}`;
        if (contribution.surface === 'player-panel') return `${contribution.surface}:${contribution.region}:${meta.panelId || contribution.contributionId}`;
        if (contribution.surface === 'tour') return `${contribution.surface}:${meta.tourId || contribution.contributionId}`;
        return '';
    }

    function _normalizeContribution(payload, operation = 'register') {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || source.ownerPluginId || source.owner || '');
        const contributionId = _idPart(source.contributionId || source.id || '');
        const surface = _string(source.surface || source.domain || '').replace(/^ui\./, '').replace(/^plugin-screens$/, 'plugin-screen').replace(/^player-controls$/, 'player-control').replace(/^player-panels$/, 'player-panel').replace(/^player-overlays$/, 'player-overlay').replace(/^settings$/, 'settings-panel');
        const region = _idPart(source.region || '');
        const lifecycleSource = _plainObject(source.lifecycle || source.lifecyclePolicy);
        const compatibilityMode = COMPATIBILITY_MODES.has(source.compatibilityMode) ? source.compatibilityMode : (source.compatibility === true ? 'compatibility' : (source.compatibilityMode || source.legacySurface ? 'compatibility' : 'native'));
        const errors = [];
        const warnings = [];
        if (!pluginId) errors.push('pluginId is required');
        if (!contributionId) errors.push('contributionId is required');
        if (!SURFACE_SET.has(surface)) errors.push(`unsupported surface ${surface || 'unknown'}`);
        if (!region) errors.push('region is required');
        else if (SURFACE_SET.has(surface) && !_regionAllowed(surface, region)) warnings.push(`unsupported region ${region}`);
        const key = _key(pluginId, contributionId);
        const byPlugin = contributionIdsByPlugin.get(pluginId);
        const existingKey = byPlugin && byPlugin.get(contributionId);
        const existing = existingKey && contributions.get(existingKey);
        if (operation === 'register' && existing && (existing.surface !== surface || existing.region !== region) && existing.logicalKey !== (source.logicalKey || '')) {
            errors.push('contributionId already used for a different contribution');
        }
        const normalized = {
            key,
            pluginId,
            contributionId,
            surface,
            region,
            logicalKey: _bounded(source.logicalKey || `${pluginId}:${surface}:${contributionId}`, 160),
            label: _bounded(source.label || source.name || contributionId, MAX_LABEL),
            icon: _bounded(source.icon || '', 40),
            priority: _priority(source.priority),
            before: _uniqueStrings(source.before || source.order?.before),
            after: _uniqueStrings(source.after || source.order?.after),
            lifecyclePolicy: _safeValue(lifecycleSource) || {},
            compatibilityMode,
            status: 'registered',
            lifecycleState: 'registered',
            enabled: source.enabled !== false,
            metadata: _surfaceMetadata(surface, source.metadata || source.capabilities || source),
            diagnosticSummary: _bounded(source.diagnosticSummary || source.reason || ''),
            bridgeId: _bounded(source.bridgeId || '', 160),
            mounted: source.mounted === true,
            updatedAt: _now(),
            createdAt: existing && existing.createdAt || _now(),
        };
        normalized.conflictGroup = _conflictGroupFor(normalized);
        if (userEnabled.has(key)) normalized.enabled = userEnabled.get(key) !== false;
        if (warnings.length && !errors.length) {
            normalized.status = 'degraded';
            normalized.lifecycleState = 'degraded';
            normalized.diagnosticReason = warnings.join('; ');
        }
        return { ok: errors.length === 0, errors, warnings, contribution: normalized, existing };
    }

    function _ensureRegion(surface, region) {
        const key = _regionKey(surface, region);
        if (!regions.has(key)) {
            regions.set(key, {
                surface,
                regionId: region,
                label: region,
                availability: _regionAllowed(surface, region) ? 'available' : 'pending',
                conflictPolicy: 'highest-priority-wins',
                activeContributionIds: [],
                degradedContributionIds: [],
            });
        }
        return regions.get(key);
    }

    function _contributionSummary(contribution) {
        return {
            pluginId: contribution.pluginId,
            contributionId: contribution.contributionId,
            surface: contribution.surface,
            region: contribution.region,
            logicalKey: contribution.logicalKey,
            label: contribution.label,
            icon: contribution.icon,
            priority: contribution.priority,
            before: contribution.before.slice(),
            after: contribution.after.slice(),
            lifecycleState: contribution.lifecycleState || contribution.status,
            status: contribution.status,
            statusLabel: _statusLabel(contribution.status),
            appSurfaceStatus: contribution.appSurfaceStatus || _statusLabel(contribution.status),
            enabled: contribution.enabled !== false,
            compatibilityMode: contribution.compatibilityMode,
            diagnosticReason: contribution.diagnosticReason || '',
            conflictGroup: contribution.conflictGroup || '',
            metadata: _safeValue(contribution.metadata) || {},
            updatedAt: contribution.updatedAt,
        };
    }

    function _bridgeSummary(bridge) {
        return {
            bridgeId: bridge.bridgeId,
            surface: bridge.surface,
            legacySurface: bridge.legacySurface,
            pluginId: bridge.pluginId,
            source: bridge.source,
            logicalKey: bridge.logicalKey,
            status: bridge.status,
            hitCount: bridge.hitCount || 0,
            supersededBy: bridge.supersededBy || '',
            reason: bridge.reason || '',
            lastHitAt: bridge.lastHitAt || null,
        };
    }

    function _sortContributions(list) {
        const nodeId = (item) => `${item.pluginId}:${item.contributionId}`;
        const byId = new Map();
        for (const item of list) {
            byId.set(item.contributionId, item);
            byId.set(nodeId(item), item);
            byId.set(item.key, item);
        }
        const remaining = new Map(list.map(item => [nodeId(item), item]));
        const output = [];
        const visit = (item, stack = new Set()) => {
            const itemNodeId = nodeId(item);
            if (!remaining.has(itemNodeId)) return;
            if (stack.has(itemNodeId)) return;
            stack.add(itemNodeId);
            for (const beforeId of item.after || []) {
                const before = byId.get(beforeId);
                if (before) visit(before, stack);
            }
            remaining.delete(itemNodeId);
            output.push(item);
            for (const afterId of item.before || []) {
                const after = byId.get(afterId);
                if (after) visit(after, stack);
            }
        };
        const base = list.slice().sort((left, right) => {
            const priorityDelta = right.priority - left.priority;
            if (priorityDelta) return priorityDelta;
            return `${left.pluginId}:${left.contributionId}`.localeCompare(`${right.pluginId}:${right.contributionId}`);
        });
        for (const item of base) visit(item);
        for (const item of remaining.values()) output.push(item);
        return output;
    }

    function _recomputePlacement() {
        for (const region of regions.values()) {
            region.activeContributionIds = [];
            region.degradedContributionIds = [];
        }
        const groups = new Map();
        for (const contribution of contributions.values()) {
            const region = _ensureRegion(contribution.surface, contribution.region);
            if (contribution.enabled === false) {
                contribution.status = 'disabled';
                contribution.lifecycleState = 'disabled';
                contribution.appSurfaceStatus = 'Disabled';
                region.degradedContributionIds.push(contribution.contributionId);
                continue;
            }
            if (/unsupported region/.test(contribution.diagnosticReason || '')) {
                contribution.status = 'degraded';
                contribution.lifecycleState = 'degraded';
                contribution.appSurfaceStatus = 'Degraded by policy';
                region.degradedContributionIds.push(contribution.contributionId);
                continue;
            }
            if (contribution.status === 'failed' || contribution.status === 'stale' || contribution.status === 'superseded') {
                region.degradedContributionIds.push(contribution.contributionId);
                continue;
            }
            const groupKey = contribution.conflictGroup || `${contribution.surface}:${contribution.region}:${contribution.contributionId}`;
            const group = groups.get(groupKey) || [];
            group.push(contribution);
            groups.set(groupKey, group);
        }
        for (const group of groups.values()) {
            const sorted = _sortContributions(group);
            const winner = sorted[0];
            for (const contribution of sorted) {
                const region = _ensureRegion(contribution.surface, contribution.region);
                if (contribution === winner) {
                    if (!['mounted', 'visible', 'hidden'].includes(contribution.status)) contribution.status = contribution.mounted ? 'mounted' : 'registered';
                    contribution.lifecycleState = contribution.status;
                    contribution.appSurfaceStatus = _statusLabel(contribution.status);
                    region.activeContributionIds.push(contribution.contributionId);
                } else {
                    contribution.status = 'degraded';
                    contribution.lifecycleState = 'degraded';
                    contribution.diagnosticReason = `Conflicts with higher-priority contribution ${winner.pluginId}:${winner.contributionId}`;
                    contribution.appSurfaceStatus = 'Degraded by policy';
                    region.degradedContributionIds.push(contribution.contributionId);
                    _rememberOutcome({ operation: 'conflict', status: 'conflict', pluginId: contribution.pluginId, contributionId: contribution.contributionId, surface: contribution.surface, reason: contribution.diagnosticReason });
                    _emit('conflict', { winner: _contributionSummary(winner), loser: _contributionSummary(contribution) });
                }
            }
        }
        for (const region of regions.values()) {
            const regionContributions = Array.from(contributions.values()).filter(item => item.surface === region.surface && item.region === region.regionId);
            region.activeContributionIds = _sortContributions(regionContributions.filter(item => region.activeContributionIds.includes(item.contributionId))).map(item => item.contributionId);
        }
    }

    function _recordBridge(source) {
        const payload = _plainObject(source);
        const pluginId = _idPart(payload.pluginId || payload.ownerPluginId || payload.source || 'legacy-runtime', 'legacy-runtime');
        const surface = _string(payload.surface || '').replace(/^ui\./, '').replace(/^settings$/, 'settings-panel');
        const bridgeId = _bounded(payload.bridgeId || `${pluginId}:${payload.legacySurface || 'legacy'}:${surface || 'unknown'}`, 160);
        const existing = bridges.get(bridgeId);
        const hit = payload.hit === true || payload.used === true || payload.status === 'used';
        const hitCount = Math.max(Number(existing && existing.hitCount) || 0, Number(payload.hitCount) || 0) + (hit && !payload.hitCount ? 1 : 0);
        const bridge = {
            bridgeId,
            surface: SURFACE_SET.has(surface) ? surface : 'navigation',
            legacySurface: _bounded(payload.legacySurface || 'unknown', 80),
            pluginId,
            source: _bounded(payload.source || pluginId, 120),
            logicalKey: _bounded(payload.logicalKey || `${pluginId}:${surface}:${payload.legacySurface || bridgeId}`, 160),
            status: BRIDGE_STATUSES.has(payload.status) ? payload.status : (hit || hitCount > 0 ? 'used' : (existing && existing.status) || 'active'),
            hitCount,
            supersededBy: _bounded(payload.supersededBy || existing?.supersededBy || '', 160),
            reason: _bounded(payload.reason || existing?.reason || 'Legacy UI bridge observed'),
            lastHitAt: payload.lastHitAt || (hit ? _now() : existing?.lastHitAt || null),
        };
        bridges.set(bridgeId, bridge);
        _rememberOutcome({ operation: 'bridge', status: bridge.status === 'unsupported' ? 'unsupported' : 'handled', pluginId, surface: bridge.surface, reason: bridge.reason });
        _emit('bridge-hit', _bridgeSummary(bridge));
        return bridge;
    }

    function _applyNativeSupersedence(contribution) {
        if (!contribution || contribution.compatibilityMode !== 'native') return;
        for (const legacy of contributions.values()) {
            if (legacy === contribution || legacy.compatibilityMode !== 'compatibility') continue;
            if (legacy.logicalKey !== contribution.logicalKey) continue;
            legacy.status = 'superseded';
            legacy.lifecycleState = 'superseded';
            legacy.compatibilityMode = 'superseded';
            legacy.diagnosticReason = `Native contribution ${contribution.pluginId}:${contribution.contributionId} owns visible placement`;
            legacy.appSurfaceStatus = 'Superseded by native contribution';
            if (legacy.bridgeId && bridges.has(legacy.bridgeId)) {
                const bridge = bridges.get(legacy.bridgeId);
                bridge.status = 'superseded';
                bridge.supersededBy = `${contribution.pluginId}:${contribution.contributionId}`;
            }
        }
    }

    function registerContribution(payload = {}) {
        _loadStorage();
        const normalized = _normalizeContribution(payload, 'register');
        if (!normalized.ok) {
            const source = _plainObject(payload);
            const outcome = _rememberOutcome({ operation: 'register', status: normalized.errors.some(reason => /duplicate/.test(reason)) ? 'duplicate' : 'invalid', pluginId: source.pluginId, contributionId: source.contributionId || source.id, surface: source.surface, reason: normalized.errors.join('; ') });
            return { ok: false, status: outcome.status, reason: outcome.reason, diagnosticReason: outcome.reason };
        }
        const contribution = normalized.contribution;
        if (!contributionIdsByPlugin.has(contribution.pluginId)) contributionIdsByPlugin.set(contribution.pluginId, new Map());
        contributionIdsByPlugin.get(contribution.pluginId).set(contribution.contributionId, contribution.key);
        if (contribution.bridgeId) _recordBridge({ bridgeId: contribution.bridgeId, pluginId: contribution.pluginId, surface: contribution.surface, legacySurface: contribution.metadata.legacySurface || contribution.bridgeId, logicalKey: contribution.logicalKey, status: 'active' });
        contributions.set(contribution.key, contribution);
        _ensureRegion(contribution.surface, contribution.region);
        _applyNativeSupersedence(contribution);
        _recomputePlacement();
        _rememberOutcome({ operation: normalized.existing ? 'update' : 'register', status: contribution.status === 'degraded' ? 'degraded' : 'handled', pluginId: contribution.pluginId, contributionId: contribution.contributionId, surface: contribution.surface, reason: contribution.diagnosticReason });
        _emit(normalized.existing ? 'updated' : 'registered', _contributionSummary(contribution));
        _contributeDiagnostics();
        return { ok: true, status: contribution.status, lifecycleState: contribution.lifecycleState, contribution: _contributionSummary(contribution) };
    }

    function unregisterContribution(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || source.ownerPluginId || '');
        const contributionId = _idPart(source.contributionId || source.id || '');
        const key = _key(pluginId, contributionId);
        const contribution = contributions.get(key);
        if (!contribution) return { ok: true, status: 'stale', lifecycleState: 'stale', removed: false };
        contribution.status = 'unmounted';
        contribution.lifecycleState = 'unmounted';
        contributions.delete(key);
        const byPlugin = contributionIdsByPlugin.get(pluginId);
        if (byPlugin) byPlugin.delete(contributionId);
        _rememberOutcome({ operation: 'unregister', status: 'handled', pluginId, contributionId, surface: contribution.surface, reason: source.reason || 'Contribution unregistered' });
        _recomputePlacement();
        _emit('unregistered', _contributionSummary(contribution));
        _contributeDiagnostics();
        return { ok: true, status: 'unmounted', lifecycleState: 'unmounted', removed: true };
    }

    function setContributionEnabled(payload = {}) {
        _loadStorage();
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || '');
        const contributionId = _idPart(source.contributionId || source.id || '');
        if (!pluginId || !contributionId) return { ok: false, status: 'invalid', reason: 'pluginId and contributionId are required' };
        const key = _key(pluginId, contributionId);
        const enabled = source.enabled !== false;
        userEnabled.set(key, enabled);
        _saveStorage();
        const contribution = contributions.get(key);
        if (contribution) {
            contribution.enabled = enabled;
            contribution.status = enabled ? 'registered' : 'disabled';
            contribution.lifecycleState = contribution.status;
            contribution.diagnosticReason = _bounded(source.reason || (enabled ? 'Contribution enabled' : 'Contribution disabled'));
        }
        _recomputePlacement();
        _rememberOutcome({ operation: enabled ? 'enable' : 'disable', status: enabled ? 'handled' : 'disabled', pluginId, contributionId, surface: contribution?.surface, reason: source.reason });
        _emit(enabled ? 'enabled' : 'disabled', contribution ? _contributionSummary(contribution) : { pluginId, contributionId, enabled });
        _contributeDiagnostics();
        return { ok: true, status: enabled ? 'registered' : 'disabled', enabled, contribution: contribution ? _contributionSummary(contribution) : null };
    }

    function _setLifecycle(pluginId, contributionId, status, reason = '') {
        const contribution = contributions.get(_key(pluginId, contributionId));
        if (!contribution) return { ok: false, status: 'stale', reason: 'Unknown contribution' };
        const next = LIFECYCLE_STATES.has(status) ? status : 'degraded';
        contribution.status = next;
        contribution.lifecycleState = next;
        contribution.mounted = ['mounted', 'visible', 'hidden'].includes(next);
        contribution.updatedAt = _now();
        if (reason) contribution.diagnosticReason = _bounded(reason);
        contribution.appSurfaceStatus = _statusLabel(next);
        _rememberOutcome({ operation: next, status: next === 'failed' ? 'failed' : 'handled', pluginId, contributionId, surface: contribution.surface, reason });
        _recomputePlacement();
        _emit(next === 'visible' ? 'visible' : next, _contributionSummary(contribution));
        _contributeDiagnostics();
        return { ok: true, status: next, lifecycleState: next, contribution: _contributionSummary(contribution) };
    }

    function _filterContributions(filter = {}) {
        const source = _plainObject(filter);
        return Array.from(contributions.values()).filter(item => {
            if (source.pluginId && item.pluginId !== source.pluginId) return false;
            if (source.contributionId && item.contributionId !== source.contributionId) return false;
            if (source.surface && item.surface !== source.surface) return false;
            if (source.region && item.region !== source.region) return false;
            if (source.status && item.status !== source.status) return false;
            if (source.compatibilityMode && item.compatibilityMode !== source.compatibilityMode) return false;
            return true;
        });
    }

    function listContributions(filter = {}) {
        _recomputePlacement();
        return { schema: LIST_SCHEMA, contributions: _filterContributions(filter).map(_contributionSummary) };
    }

    function inspect(filter = {}) {
        const source = _plainObject(filter);
        if (source.pluginId && (source.contributionId || source.id)) {
            const item = contributions.get(_key(_idPart(source.pluginId), _idPart(source.contributionId || source.id)));
            return item ? _contributionSummary(item) : null;
        }
        if (source.surface && source.region) {
            return Array.from(regions.values()).find(region => region.surface === source.surface && region.regionId === source.region) || null;
        }
        if (source.surface) return listContributions({ surface: source.surface });
        return snapshotDiagnostics({ exportMode: 'local-inspector' });
    }

    function migrationGates() {
        const bySurface = new Map();
        for (const bridge of bridges.values()) {
            const gate = bySurface.get(bridge.surface) || { surface: bridge.surface, legacyEntryPoint: bridge.legacySurface, nativeCoverage: false, unexpectedBridgeHits: 0, duplicateMountsDetected: false, readyForRemoval: false, blockingReasons: [] };
            if (bridge.status === 'superseded') gate.nativeCoverage = true;
            if ((bridge.hitCount || 0) > 0 && bridge.status !== 'superseded') gate.unexpectedBridgeHits += bridge.hitCount || 0;
            if (bridge.status !== 'superseded') gate.blockingReasons.push(`${bridge.legacySurface}: ${bridge.status}`);
            bySurface.set(bridge.surface, gate);
        }
        for (const gate of bySurface.values()) {
            gate.blockingReasons = Array.from(new Set(gate.blockingReasons)).slice(0, 20);
            gate.readyForRemoval = gate.nativeCoverage && gate.unexpectedBridgeHits === 0 && gate.blockingReasons.length === 0;
        }
        return Array.from(bySurface.values()).sort((left, right) => left.surface.localeCompare(right.surface));
    }

    function snapshotDiagnostics(options = {}) {
        _recomputePlacement();
        const snapshot = {
            schema: SCHEMA,
            limits: { maxBytes: MAX_SNAPSHOT_BYTES, trimmed: false },
            surfaces: SURFACES.map(surface => ({
                surface,
                contributionCount: Array.from(contributions.values()).filter(item => item.surface === surface).length,
                regions: Array.from(regions.values()).filter(region => region.surface === surface),
            })),
            contributions: Array.from(contributions.values()).map(_contributionSummary),
            conflicts: Array.from(contributions.values()).filter(item => item.status === 'degraded' && /Conflicts with/.test(item.diagnosticReason || '')).map(_contributionSummary),
            bridges: Array.from(bridges.values()).map(_bridgeSummary),
            migrationGates: migrationGates(),
            recentOutcomes: recentOutcomes.slice(),
            notes: [],
        };
        let size = JSON.stringify(snapshot).length;
        while (size > MAX_SNAPSHOT_BYTES && snapshot.recentOutcomes.length > MIN_CRITICAL_OUTCOMES) {
            const removableIndex = snapshot.recentOutcomes.findIndex(item => !CRITICAL_OUTCOMES.has(item.status));
            if (removableIndex === -1) break;
            snapshot.recentOutcomes.splice(removableIndex, 1);
            snapshot.limits.trimmed = true;
            size = JSON.stringify(snapshot).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && snapshot.recentOutcomes.length > MIN_CRITICAL_OUTCOMES) {
            const criticalCount = snapshot.recentOutcomes.filter(item => CRITICAL_OUTCOMES.has(item.status)).length;
            if (criticalCount <= MIN_CRITICAL_OUTCOMES) break;
            const removableIndex = snapshot.recentOutcomes.findIndex(item => CRITICAL_OUTCOMES.has(item.status));
            if (removableIndex === -1) break;
            snapshot.recentOutcomes.splice(removableIndex, 1);
            snapshot.limits.trimmed = true;
            size = JSON.stringify(snapshot).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && snapshot.contributions.length > 0) {
            snapshot.contributions.pop();
            snapshot.limits.trimmed = true;
            size = JSON.stringify(snapshot).length;
        }
        if (snapshot.limits.trimmed) _emit('diagnostics-trimmed', { snapshotBytes: size, maxBytes: MAX_SNAPSHOT_BYTES });
        snapshot.snapshotBytes = JSON.stringify(snapshot).length;
        lastDiagnostics = snapshot;
        return options.exportMode === 'raw' ? snapshot : _safeValue(snapshot);
    }

    let contributing = false;
    function _contributeDiagnostics() {
        if (contributing) return;
        const diagnostics = window.slopsmith && window.slopsmith.diagnostics;
        if (diagnostics && typeof diagnostics.contribute === 'function') {
            contributing = true;
            try { diagnostics.contribute('ui-contributions', snapshotDiagnostics()); }
            catch (_) { /* diagnostics must never break UI behavior */ }
            finally { contributing = false; }
        }
    }

    function _handled(payload) { return { outcome: 'handled', payload }; }
    function _degraded(reason, payload = {}) { return { outcome: 'degraded', reason, payload }; }

    function _commandPayload(ctx) {
        return _plainObject(ctx && (ctx.payload || ctx.target || ctx.args));
    }

    const handlers = {
        'register-contribution': (ctx) => {
            const result = registerContribution(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || result.diagnosticReason || 'Registration failed', result);
        },
        'unregister-contribution': (ctx) => _handled(unregisterContribution(_commandPayload(ctx))),
        'list-contributions': (ctx) => _handled(listContributions(_commandPayload(ctx))),
        inspect: (ctx) => _handled(inspect(_commandPayload(ctx))),
        'set-contribution-enabled': (ctx) => {
            const result = setContributionEnabled(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || 'Enablement update failed', result);
        },
        'record-bridge-hit': (ctx) => _handled({ ok: true, bridge: _bridgeSummary(_recordBridge({ ..._commandPayload(ctx), status: 'used', hit: true })) }),
    };

    capabilities.registerOwner(DOMAIN, {
        pluginId: OWNER_ID,
        kind: 'command',
        commands: Object.keys(handlers),
        events: [
            'ui-contributions:registered', 'ui-contributions:updated', 'ui-contributions:unregistered',
            'ui-contributions:mounted', 'ui-contributions:visible', 'ui-contributions:hidden',
            'ui-contributions:degraded', 'ui-contributions:disabled', 'ui-contributions:conflict',
            'ui-contributions:bridge-hit', 'ui-contributions:diagnostics-trimmed',
        ],
        ownership: 'exclusive-owner',
        safety: 'safe',
        description: 'Coordinates plugin UI contribution placement, lifecycle, compatibility bridges, and redaction-safe diagnostics.',
        handlers,
    });

    const api = {
        version: 1,
        surfaces: SURFACES.slice(),
        lifecycleStates: Array.from(LIFECYCLE_STATES),
        register: registerContribution,
        registerContribution,
        unregister: unregisterContribution,
        unregisterContribution,
        setEnabled: setContributionEnabled,
        setContributionEnabled,
        list: listContributions,
        listContributions,
        inspect,
        mount: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'mounted', payload && payload.reason),
        unmount: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'unmounted', payload && payload.reason),
        show: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'visible', payload && payload.reason),
        hide: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'hidden', payload && payload.reason),
        focus: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'visible', payload && (payload.reason || 'focused')),
        blur: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'hidden', payload && (payload.reason || 'blurred')),
        pending: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'pending', payload && payload.reason),
        fail: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'failed', payload && payload.reason),
        stale: (payload) => _setLifecycle(_idPart(payload && payload.pluginId), _idPart(payload && (payload.contributionId || payload.id)), 'stale', payload && payload.reason),
        recordBridgeHit: (payload) => _recordBridge({ ..._plainObject(payload), status: 'used', hit: true }),
        registerBridge: _recordBridge,
        migrationGates,
        snapshotDiagnostics,
        getDiagnostics: snapshotDiagnostics,
        _state: { contributions, bridges, regions, recentOutcomes },
    };

    window.slopsmith.uiContributions = api;
    _contributeDiagnostics();
    try { window.dispatchEvent(new CustomEvent('slopsmith:ui-contributions:ready', { detail: api })); } catch (_) {}
})();
