// Core UI navigation and plugin-screen capability domains.
(function () {
    'use strict';

    window.slopsmith = window.slopsmith || {};
    const capabilities = window.slopsmith.capabilities;
    if (!capabilities || capabilities.version !== 1) return;
    if (window.slopsmith.uiNavigation && window.slopsmith.uiNavigation.version === 1) return;

    const NAV_DOMAIN = 'ui.navigation';
    const SCREEN_DOMAIN = 'ui.plugin-screens';
    const OWNER_ID = 'core.ui.navigation';
    const SCHEMA = 'slopsmith.ui_navigation.diagnostics.v1';
    const GATES_SCHEMA = 'slopsmith.ui_navigation.gates.v1';
    const LIST_SCHEMA = 'slopsmith.ui_navigation.list.v1';
    const MAX_ID = 96;
    const MAX_TEXT = 160;
    const MAX_REASON = 240;
    const MAX_TRANSITIONS = 120;
    const MAX_OUTCOMES = 120;
    const MAX_SNAPSHOT_BYTES = 64 * 1024;
    const MIN_CRITICAL_OUTCOMES = 5;
    const DEFAULT_FALLBACK = 'home';

    const KNOWN_CORE_SCREENS = new Set(['home', 'library', 'favorites', 'settings', 'player']);
    const REGIONS = new Set(['primary-nav.plugins']);
    const AVAILABILITY = new Set(['available', 'disabled', 'unavailable', 'incompatible', 'degraded']);
    const LIFECYCLE_POLICIES = new Set(['mounted-hidden', 'teardown-on-exit', 'screen-default']);
    const LIFECYCLE_STATES = new Set(['registered', 'pending', 'active', 'visible', 'hidden', 'disabled', 'degraded', 'failed', 'stale', 'superseded', 'unmounted']);
    const COMPATIBILITY_MODES = new Set(['native', 'compatibility', 'superseded']);
    const BRIDGE_STATUSES = new Set(['expected', 'used', 'superseded', 'unsupported', 'blocked']);
    const CRITICAL_STATUSES = new Set(['failed', 'blocked', 'unsupported', 'unavailable-target', 'duplicate', 'conflict', 'validation-failed', 'stale']);
    const SENSITIVE_KEY_RE = /(^|_)(setting|settings|value|secret|token|password|apikey|api_key|path|filename|url|selector|handle|callback|function|payload|private|local|html|dom|node|element|text|input|user)(_|$)/i;
    const PATH_OR_URL_RE = /(\/Users\/[^\s]+|[A-Za-z]:\\[^\s]+|https?:\/\/[^\s]+)/i;

    const entries = new Map();
    const screens = new Map();
    const entriesByLogicalKey = new Map();
    const screensByLogicalKey = new Map();
    const legacyTargets = new Map();
    const bridges = new Map();
    const transitions = [];
    const recentOutcomes = [];
    const disabledEntries = new Set();
    const disabledScreens = new Set();
    let sequence = 0;
    let adapter = {};
    let currentScreen = {
        activeScreenId: DEFAULT_FALLBACK,
        ownerId: 'core',
        previousScreenId: null,
        fallbackScreenId: DEFAULT_FALLBACK,
        transitionId: null,
        lifecycleState: 'visible',
        safeReason: 'initial screen',
    };
    let lastDiagnostics = null;
    let contributing = false;

    function _now() { return new Date().toISOString(); }

    function _plainObject(value) {
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }

    function _array(value) {
        if (Array.isArray(value)) return value;
        if (value == null) return [];
        return [value];
    }

    function _string(value, fallback = '') {
        const normalized = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
        return normalized || fallback;
    }

    function _idPart(value, fallback = '') {
        return _string(value, fallback).replace(/[^A-Za-z0-9_.:-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_ID) || fallback;
    }

    function _redactString(value) {
        return _string(value)
            .replace(/\/Users\/[^\s/]+(?:\/[^\s]*)?/g, '[path]')
            .replace(/[A-Za-z]:\\[^\s]+/g, '[path]')
            .replace(/https?:\/\/[^\s?#]+[^\s]*/gi, '[url]')
            .replace(/\b(token|secret|password|api[_-]?key)=([^\s&;]+)/gi, '$1=[redacted]')
            .replace(/\b(callback|function)\b[^;,.]*/gi, '$1=[redacted]')
            .replace(/\bselector\b\s*[^;,.]*/gi, 'selector=[redacted]')
            .replace(/\buser\s+(input|text|value)\b[^;,.]*/gi, 'user-$1=[redacted]');
    }

    function _bounded(value, max = MAX_REASON) {
        return _redactString(value).slice(0, max);
    }

    function _uniqueIds(value) {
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

    function _safeValue(value, depth = 0) {
        if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (typeof value === 'function') return undefined;
        if (typeof value === 'string') {
            if (PATH_OR_URL_RE.test(value)) return '[redacted]';
            return _bounded(value, 240);
        }
        if (depth > 4) return '[truncated]';
        if (Array.isArray(value)) return value.slice(0, 30).map(item => _safeValue(item, depth + 1)).filter(item => item !== undefined);
        if (typeof value === 'object') {
            if (value.nodeType || value.window === value || value.document || value.ownerDocument) return '[dom-handle]';
            const out = {};
            for (const [rawKey, item] of Object.entries(value).slice(0, 50)) {
                const key = _bounded(rawKey, 80);
                if (!key || SENSITIVE_KEY_RE.test(key)) continue;
                const safe = _safeValue(item, depth + 1);
                if (safe !== undefined) out[key] = safe;
            }
            return out;
        }
        return '';
    }

    function _entryKey(pluginId, entryId) { return `${pluginId}::${entryId}`; }
    function _screenKey(pluginId, screenId) { return `${pluginId}::${screenId}`; }

    function _priority(value) {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? Math.max(-100000, Math.min(100000, numeric)) : 0;
    }

    function _compatibilityMode(value) {
        return COMPATIBILITY_MODES.has(value) ? value : 'native';
    }

    function _lifecyclePolicy(value, compatibilityMode) {
        if (LIFECYCLE_POLICIES.has(value)) return value;
        return compatibilityMode === 'compatibility' ? 'mounted-hidden' : 'mounted-hidden';
    }

    function _availability(value) {
        return AVAILABILITY.has(value) ? value : 'available';
    }

    function _rememberOutcome(entry) {
        const status = _bounded(entry.status || entry.outcome || 'handled', 80);
        const normalized = {
            outcomeId: `ui-navigation-outcome-${++sequence}`,
            time: _now(),
            operation: _bounded(entry.operation || 'unknown', 80),
            status,
            pluginId: _idPart(entry.pluginId || ''),
            entryId: _idPart(entry.entryId || ''),
            screenId: _idPart(entry.screenId || entry.targetScreenId || ''),
            reason: _bounded(entry.reason || entry.safeReason || ''),
        };
        recentOutcomes.push(normalized);
        while (recentOutcomes.length > MAX_OUTCOMES) {
            const removable = recentOutcomes.findIndex(item => !CRITICAL_STATUSES.has(item.status));
            recentOutcomes.splice(removable === -1 ? 0 : removable, 1);
        }
        return normalized;
    }

    function _emit(name, detail = {}) {
        try { window.slopsmith.emit(`ui-navigation:${name}`, { timestamp: _now(), ...detail }); }
        catch (_) { /* diagnostics must not break app behavior */ }
    }

    function _bridgeId(source) {
        return _bounded(source.bridgeId || `${source.surface || NAV_DOMAIN}:${source.legacySurface || 'legacy'}:${source.pluginId || 'unknown'}`, 160);
    }

    function _recordBridge(source = {}) {
        const payload = _plainObject(source);
        const bridgeId = _bridgeId(payload);
        const existing = bridges.get(bridgeId) || {};
        const status = BRIDGE_STATUSES.has(payload.status) ? payload.status : (payload.hit ? 'used' : (existing.status || 'expected'));
        const hit = payload.hit === true || status === 'used';
        const hitCount = Math.max(Number(existing.hitCount || 0), Number(payload.hitCount || 0)) + (hit && payload.hitCount == null ? 1 : 0);
        const targetScreenId = _idPart(payload.targetScreenId || payload.screenId || '');
        const bridge = {
            ...existing,
            bridgeId,
            pluginId: _idPart(payload.pluginId || existing.pluginId || 'unknown', 'unknown'),
            surface: payload.surface === 'plugin-screen' || payload.domain === SCREEN_DOMAIN || String(bridgeId).startsWith(SCREEN_DOMAIN) ? 'plugin-screen' : 'navigation',
            legacySurface: _bounded(payload.legacySurface || existing.legacySurface || 'legacy', 120),
            targetScreenId,
            logicalKey: _bounded(payload.logicalKey || existing.logicalKey || '', 160),
            status,
            hitCount,
            safeReason: _bounded(payload.safeReason || payload.reason || existing.safeReason || 'Compatibility bridge observed'),
            lastHitAt: hit ? _now() : (existing.lastHitAt || null),
        };
        bridges.set(bridgeId, bridge);
        if (targetScreenId && !['unsupported', 'blocked'].includes(status) && !String(bridgeId).includes('unsupported-target')) {
            legacyTargets.set(targetScreenId, { screenId: targetScreenId, pluginId: bridge.pluginId, bridgeId, safeReason: bridge.safeReason });
        }
        _rememberOutcome({ operation: 'record-bridge-hit', status, pluginId: bridge.pluginId, screenId: targetScreenId, reason: bridge.safeReason });
        _emit('bridge-hit', _bridgeSummary(bridge));
        _contributeDiagnostics();
        return bridge;
    }

    function _screenOwner(screenId) {
        for (const screen of screens.values()) {
            if (screen.screenId === screenId && screen.status !== 'superseded') return screen;
        }
        return null;
    }

    function _targetInfo(screenId) {
        const id = _idPart(screenId);
        if (!id) return { screenId: '', kind: 'unknown', registrationState: 'unknown', safeReason: 'screenId is required' };
        const screen = _screenOwner(id);
        if (screen) return { screenId: id, kind: 'plugin', ownerId: screen.pluginId, registrationState: 'registered', screen };
        if (KNOWN_CORE_SCREENS.has(id)) return { screenId: id, kind: 'core', ownerId: 'core', registrationState: 'known-core' };
        const legacy = legacyTargets.get(id);
        if (legacy) return { screenId: id, kind: 'legacy', ownerId: legacy.pluginId, registrationState: 'compatibility-backed', bridgeId: legacy.bridgeId, safeReason: legacy.safeReason };
        return { screenId: id, kind: 'unknown', registrationState: 'unknown', safeReason: 'unavailable-target' };
    }

    function _targetAllowed(screenId) {
        const target = _targetInfo(screenId);
        return target.registrationState !== 'unknown';
    }

    function _entrySummary(entry) {
        return {
            pluginId: entry.pluginId,
            entryId: entry.entryId,
            label: entry.label,
            targetScreenId: entry.targetScreenId,
            region: entry.region,
            priority: entry.priority,
            before: entry.before.slice(),
            after: entry.after.slice(),
            visibilityPolicy: entry.visibilityPolicy,
            lifecyclePolicy: entry.lifecyclePolicy,
            fallbackScreenId: entry.fallbackScreenId,
            compatibilityMode: entry.compatibilityMode,
            logicalKey: entry.logicalKey,
            status: entry.status,
            lifecycleState: entry.lifecycleState,
            enabled: entry.enabled !== false,
            safeReason: entry.safeReason || '',
            updatedAt: entry.updatedAt,
        };
    }

    function _screenSummary(screen) {
        return {
            pluginId: screen.pluginId,
            screenId: screen.screenId,
            label: screen.label,
            availability: screen.availability,
            lifecyclePolicy: screen.lifecyclePolicy,
            lifecycleState: screen.lifecycleState,
            fallbackScreenId: screen.fallbackScreenId,
            openedBy: screen.openedBy.slice(),
            compatibilityMode: screen.compatibilityMode,
            logicalKey: screen.logicalKey,
            status: screen.status,
            enabled: screen.enabled !== false,
            safeReason: screen.safeReason || '',
            updatedAt: screen.updatedAt,
        };
    }

    function _bridgeSummary(bridge) {
        return {
            bridgeId: bridge.bridgeId,
            pluginId: bridge.pluginId,
            surface: bridge.surface,
            legacySurface: bridge.legacySurface,
            targetScreenId: bridge.targetScreenId,
            logicalKey: bridge.logicalKey,
            status: bridge.status,
            hitCount: bridge.hitCount || 0,
            safeReason: bridge.safeReason || '',
            supersededBy: bridge.supersededBy || '',
            lastHitAt: bridge.lastHitAt || null,
        };
    }

    function _addLogicalIndex(index, logicalKey, key) {
        if (!logicalKey) return;
        const keys = index.get(logicalKey) || new Set();
        keys.add(key);
        index.set(logicalKey, keys);
    }

    function _applySupersedence(record, collection, index, summaryId) {
        if (!record.logicalKey) return;
        const keys = index.get(record.logicalKey) || new Set();
        for (const key of keys) {
            if (key === record.key) continue;
            const other = collection.get(key);
            if (!other || other.compatibilityMode !== 'compatibility') continue;
            if (record.compatibilityMode === 'native') {
                other.compatibilityMode = 'superseded';
                other.status = 'superseded';
                other.lifecycleState = 'superseded';
                other.safeReason = `Native ${summaryId} ${record.pluginId}:${record[summaryId === 'entry' ? 'entryId' : 'screenId']} owns this logical key`;
                for (const bridge of bridges.values()) {
                    if (bridge.logicalKey === record.logicalKey) {
                        bridge.status = 'superseded';
                        bridge.supersededBy = `${record.pluginId}:${record[summaryId === 'entry' ? 'entryId' : 'screenId']}`;
                    }
                }
            } else if (other.compatibilityMode === 'native') {
                record.compatibilityMode = 'superseded';
                record.status = 'superseded';
                record.lifecycleState = 'superseded';
                record.safeReason = `Superseded by native ${summaryId}`;
            }
        }
    }

    function _delegateContribution(kind, record) {
        const host = window.slopsmith && window.slopsmith.uiContributions;
        if (!host || typeof host.registerContribution !== 'function') return null;
        try {
            if (kind === 'entry') {
                return host.registerContribution({
                    pluginId: record.pluginId,
                    contributionId: record.entryId,
                    surface: 'navigation',
                    region: record.region,
                    label: record.label,
                    priority: record.priority,
                    before: record.before,
                    after: record.after,
                    compatibilityMode: record.compatibilityMode,
                    bridgeId: record.bridgeId,
                    logicalKey: record.logicalKey,
                    metadata: { screen: record.targetScreenId, legacySurface: record.legacySurface || undefined },
                });
            }
            return host.registerContribution({
                pluginId: record.pluginId,
                contributionId: record.screenId,
                surface: 'plugin-screen',
                region: 'screens.plugins',
                label: record.label,
                compatibilityMode: record.compatibilityMode,
                bridgeId: record.bridgeId,
                logicalKey: record.logicalKey,
                mounted: record.lifecyclePolicy === 'mounted-hidden',
                metadata: { screenId: record.screenId, legacySurface: record.legacySurface || undefined },
            });
        } catch (err) {
            _rememberOutcome({ operation: 'delegate-contribution', status: 'failed', pluginId: record.pluginId, screenId: record.screenId || record.targetScreenId, reason: err && err.message ? err.message : String(err) });
            return null;
        }
    }

    function registerScreen(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || source.ownerPluginId || source.owner || '');
        const screenId = _idPart(source.screenId || source.id || source.targetScreenId || '');
        const compatibilityMode = _compatibilityMode(source.compatibilityMode);
        const errors = [];
        if (!pluginId) errors.push('pluginId is required');
        if (!screenId) errors.push('screenId is required');
        if (compatibilityMode === 'native' && !source.lifecyclePolicy) errors.push('native screens must declare lifecyclePolicy');
        if (errors.length) {
            const outcome = _rememberOutcome({ operation: 'register-screen', status: 'validation-failed', pluginId, screenId, reason: errors.join('; ') });
            return { ok: false, status: 'validation-failed', reason: outcome.reason, safeReason: outcome.reason };
        }
        const key = _screenKey(pluginId, screenId);
        const existing = screens.get(key);
        const otherOwner = Array.from(screens.values()).find(item => item.screenId === screenId && item.pluginId !== pluginId && item.status !== 'superseded');
        const availability = _availability(source.availability);
        const enabled = source.enabled !== false && !disabledScreens.has(key);
        const screen = {
            key,
            pluginId,
            screenId,
            label: _bounded(source.label || source.name || pluginId, MAX_TEXT),
            availability: enabled ? availability : 'disabled',
            lifecyclePolicy: _lifecyclePolicy(source.lifecyclePolicy, compatibilityMode),
            lifecycleState: enabled ? 'registered' : 'disabled',
            fallbackScreenId: _idPart(source.fallbackScreenId || source.fallback || DEFAULT_FALLBACK, DEFAULT_FALLBACK),
            openedBy: _uniqueIds(source.openedBy || source.entryIds),
            compatibilityMode,
            logicalKey: _bounded(source.logicalKey || `${pluginId}:screen:${screenId}`, 160),
            status: enabled ? 'registered' : 'disabled',
            enabled,
            safeReason: _bounded(source.safeReason || source.reason || ''),
            bridgeId: _bounded(source.bridgeId || '', 160),
            legacySurface: _bounded(source.legacySurface || '', 120),
            createdAt: existing && existing.createdAt || _now(),
            updatedAt: _now(),
        };
        if (otherOwner && otherOwner.logicalKey !== screen.logicalKey) {
            screen.status = 'degraded';
            screen.lifecycleState = 'degraded';
            screen.safeReason = `Duplicate screen target already owned by ${otherOwner.pluginId}`;
        }
        if (screen.availability !== 'available' && screen.status === 'registered') {
            screen.status = screen.availability;
            screen.lifecycleState = screen.availability === 'disabled' ? 'disabled' : 'degraded';
            screen.safeReason = screen.safeReason || `Screen availability is ${screen.availability}`;
        }
        screens.set(key, screen);
        _addLogicalIndex(screensByLogicalKey, screen.logicalKey, key);
        if (compatibilityMode === 'compatibility') legacyTargets.set(screenId, { screenId, pluginId, bridgeId: screen.bridgeId, safeReason: screen.safeReason || 'Compatibility-backed legacy screen' });
        _applySupersedence(screen, screens, screensByLogicalKey, 'screen');
        _delegateContribution('screen', screen);
        _rememberOutcome({ operation: existing ? 'update-screen' : 'register-screen', status: screen.status === 'degraded' ? 'degraded' : 'handled', pluginId, screenId, reason: screen.safeReason });
        _emit(existing ? 'screen-updated' : 'screen-registered', _screenSummary(screen));
        _contributeDiagnostics();
        return { ok: screen.status !== 'degraded' || !!otherOwner, status: screen.status, lifecycleState: screen.lifecycleState, screen: _screenSummary(screen), safeReason: screen.safeReason || null };
    }

    function unregisterScreen(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || '');
        const screenId = _idPart(source.screenId || source.id || '');
        const key = _screenKey(pluginId, screenId);
        const screen = screens.get(key);
        if (!screen) return { ok: true, status: 'stale', removed: false };
        screen.status = 'unmounted';
        screen.lifecycleState = 'unmounted';
        screen.updatedAt = _now();
        screens.delete(key);
        _rememberOutcome({ operation: 'unregister-screen', status: 'handled', pluginId, screenId, reason: source.reason || 'Screen unregistered' });
        _emit('screen-unregistered', _screenSummary(screen));
        _contributeDiagnostics();
        return { ok: true, status: 'unmounted', removed: true, screen: _screenSummary(screen) };
    }

    function registerEntry(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || source.ownerPluginId || source.owner || '');
        const entryId = _idPart(source.entryId || source.id || source.contributionId || '');
        const targetScreenId = _idPart(source.targetScreenId || source.screenId || source.screen || '');
        const compatibilityMode = _compatibilityMode(source.compatibilityMode);
        const region = _idPart(source.region || 'primary-nav.plugins', 'primary-nav.plugins');
        const errors = [];
        if (!pluginId) errors.push('pluginId is required');
        if (!entryId) errors.push('entryId is required');
        if (!targetScreenId) errors.push('targetScreenId is required');
        if (!REGIONS.has(region)) errors.push(`unsupported region ${region}`);
        if (!(_string(source.label) || _string(source.icon))) errors.push('label or safe icon summary is required');
        if (targetScreenId && !_targetAllowed(targetScreenId)) errors.push('unavailable-target');
        if (errors.length) {
            const status = errors.includes('unavailable-target') ? 'unavailable-target' : 'validation-failed';
            const outcome = _rememberOutcome({ operation: 'register-entry', status, pluginId, entryId, screenId: targetScreenId, reason: errors.join('; ') });
            return { ok: false, status, reason: outcome.reason, safeReason: outcome.reason };
        }
        const key = _entryKey(pluginId, entryId);
        const existing = entries.get(key);
        const enabled = source.enabled !== false && !disabledEntries.has(key);
        const entry = {
            key,
            pluginId,
            entryId,
            label: _bounded(source.label || source.icon || entryId, MAX_TEXT),
            icon: _bounded(source.icon || '', 40),
            targetScreenId,
            region,
            priority: _priority(source.priority),
            before: _uniqueIds(source.before || source.order?.before),
            after: _uniqueIds(source.after || source.order?.after),
            visibilityPolicy: _bounded(source.visibilityPolicy || 'available', 80),
            lifecyclePolicy: _lifecyclePolicy(source.lifecyclePolicy, compatibilityMode),
            fallbackScreenId: _idPart(source.fallbackScreenId || source.fallback || DEFAULT_FALLBACK, DEFAULT_FALLBACK),
            compatibilityMode,
            logicalKey: _bounded(source.logicalKey || `${pluginId}:navigation:${entryId}`, 160),
            status: enabled ? 'registered' : 'disabled',
            lifecycleState: enabled ? 'registered' : 'disabled',
            enabled,
            safeReason: _bounded(source.safeReason || source.reason || ''),
            bridgeId: _bounded(source.bridgeId || '', 160),
            legacySurface: _bounded(source.legacySurface || '', 120),
            createdAt: existing && existing.createdAt || _now(),
            updatedAt: _now(),
        };
        entries.set(key, entry);
        _addLogicalIndex(entriesByLogicalKey, entry.logicalKey, key);
        _applySupersedence(entry, entries, entriesByLogicalKey, 'entry');
        _delegateContribution('entry', entry);
        _rememberOutcome({ operation: existing ? 'update-entry' : 'register-entry', status: 'handled', pluginId, entryId, screenId: targetScreenId, reason: entry.safeReason });
        _emit(existing ? 'entry-updated' : 'entry-registered', _entrySummary(entry));
        _contributeDiagnostics();
        return { ok: true, status: entry.status, lifecycleState: entry.lifecycleState, entry: _entrySummary(entry), safeReason: entry.safeReason || null };
    }

    function unregisterEntry(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || '');
        const entryId = _idPart(source.entryId || source.id || source.contributionId || '');
        const key = _entryKey(pluginId, entryId);
        const entry = entries.get(key);
        if (!entry) return { ok: true, status: 'stale', removed: false };
        entry.status = 'unmounted';
        entry.lifecycleState = 'unmounted';
        entries.delete(key);
        _rememberOutcome({ operation: 'unregister-entry', status: 'handled', pluginId, entryId, screenId: entry.targetScreenId, reason: source.reason || 'Navigation entry unregistered' });
        _emit('entry-unregistered', _entrySummary(entry));
        _contributeDiagnostics();
        return { ok: true, status: 'unmounted', removed: true, entry: _entrySummary(entry) };
    }

    function _orderedEntries(filter = {}) {
        const source = _plainObject(filter);
        return Array.from(entries.values()).filter(entry => {
            if (source.pluginId && entry.pluginId !== source.pluginId) return false;
            if (source.region && entry.region !== source.region) return false;
            if (source.includeCompatibility === false && entry.compatibilityMode !== 'native') return false;
            return true;
        }).sort((left, right) => right.priority - left.priority || left.pluginId.localeCompare(right.pluginId) || left.entryId.localeCompare(right.entryId));
    }

    function listEntries(filter = {}) {
        return { schema: LIST_SCHEMA, entries: _orderedEntries(filter).map(_entrySummary) };
    }

    function listScreens(filter = {}) {
        const source = _plainObject(filter);
        const list = Array.from(screens.values()).filter(screen => {
            if (source.pluginId && screen.pluginId !== source.pluginId) return false;
            if (source.includeCompatibility === false && screen.compatibilityMode !== 'native') return false;
            return true;
        }).sort((left, right) => left.pluginId.localeCompare(right.pluginId) || left.screenId.localeCompare(right.screenId));
        return { schema: LIST_SCHEMA, screens: list.map(_screenSummary) };
    }

    function inspectNavigation(filter = {}) {
        const source = _plainObject(filter);
        if (source.current) return { currentScreen: { ...currentScreen }, target: _targetInfo(currentScreen.activeScreenId) };
        if (source.targetScreenId || source.screenId) return { target: _targetInfo(source.targetScreenId || source.screenId), entries: _orderedEntries({ includeCompatibility: true }).filter(entry => entry.targetScreenId === _idPart(source.targetScreenId || source.screenId)).map(_entrySummary) };
        if (source.pluginId && (source.entryId || source.id)) {
            const entry = entries.get(_entryKey(_idPart(source.pluginId), _idPart(source.entryId || source.id)));
            return entry ? _entrySummary(entry) : null;
        }
        return { schema: LIST_SCHEMA, currentScreen: { ...currentScreen }, entries: _orderedEntries({ includeCompatibility: true }).map(_entrySummary), screens: listScreens({ includeCompatibility: true }).screens };
    }

    function inspectScreens(filter = {}) {
        const source = _plainObject(filter);
        if (source.pluginId && (source.screenId || source.id)) {
            const screen = screens.get(_screenKey(_idPart(source.pluginId), _idPart(source.screenId || source.id)));
            return screen ? _screenSummary(screen) : null;
        }
        if (source.screenId || source.targetScreenId) {
            const target = _idPart(source.screenId || source.targetScreenId);
            return Array.from(screens.values()).filter(screen => screen.screenId === target).map(_screenSummary);
        }
        return listScreens(source);
    }

    function _transition(payload) {
        const transition = {
            transitionId: `ui-navigation-transition-${++sequence}`,
            fromScreenId: _idPart(payload.fromScreenId || currentScreen.activeScreenId || ''),
            toScreenId: _idPart(payload.toScreenId || ''),
            resolvedScreenId: _idPart(payload.resolvedScreenId || payload.toScreenId || ''),
            requesterId: _idPart(payload.requesterId || payload.requester || 'unknown', 'unknown'),
            status: _bounded(payload.status || 'requested', 80),
            reason: _bounded(payload.reason || ''),
            timestamp: _now(),
        };
        transitions.push(transition);
        while (transitions.length > MAX_TRANSITIONS) transitions.shift();
        return transition;
    }

    function _screenForTarget(screenId) {
        const target = _targetInfo(screenId);
        return target.screen || null;
    }

    function _canOpenTarget(screenId) {
        const target = _targetInfo(screenId);
        if (target.registrationState === 'unknown') return { ok: false, status: 'unavailable-target', reason: target.safeReason || 'unavailable-target', target };
        if (target.screen) {
            const screen = target.screen;
            if (screen.enabled === false || screen.status === 'disabled' || screen.availability === 'disabled') return { ok: false, status: 'disabled', reason: screen.safeReason || 'Screen is disabled', target };
            if (['unavailable', 'incompatible', 'failed', 'degraded'].includes(screen.availability) || ['failed', 'degraded', 'stale', 'superseded'].includes(screen.status)) return { ok: false, status: screen.status || screen.availability, reason: screen.safeReason || `Screen is ${screen.status || screen.availability}`, target };
        }
        if (adapter.screenExists && !adapter.screenExists(screenId) && target.kind !== 'core') {
            return { ok: false, status: 'unavailable-target', reason: 'Screen DOM is unavailable', target };
        }
        return { ok: true, status: 'available', target };
    }

    async function navigate(payload = {}) {
        const source = _plainObject(payload);
        const targetScreenId = _idPart(source.targetScreenId || source.screenId || source.target || '');
        const requesterId = _idPart(source.requesterId || source.requester || source.pluginId || 'user', 'user');
        const canOpen = _canOpenTarget(targetScreenId);
        if (!canOpen.ok) {
            const transition = _transition({ toScreenId: targetScreenId, resolvedScreenId: currentScreen.activeScreenId, requesterId, status: 'blocked', reason: canOpen.reason });
            _rememberOutcome({ operation: 'navigate', status: canOpen.status, pluginId: requesterId, screenId: targetScreenId, reason: canOpen.reason });
            _contributeDiagnostics();
            return { ok: false, status: canOpen.status, reason: canOpen.reason, transition, currentScreen: { ...currentScreen } };
        }
        const previousScreenId = currentScreen.activeScreenId;
        const transition = _transition({ fromScreenId: previousScreenId, toScreenId: targetScreenId, resolvedScreenId: targetScreenId, requesterId, status: 'completed', reason: source.reason || source.source || 'navigate' });
        const target = canOpen.target;
        const ownerId = target.ownerId || (target.screen && target.screen.pluginId) || (KNOWN_CORE_SCREENS.has(targetScreenId) ? 'core' : 'unknown');
        currentScreen = {
            activeScreenId: targetScreenId,
            ownerId,
            previousScreenId: previousScreenId && previousScreenId !== targetScreenId ? previousScreenId : currentScreen.previousScreenId,
            fallbackScreenId: _idPart((target.screen && target.screen.fallbackScreenId) || source.fallbackScreenId || DEFAULT_FALLBACK, DEFAULT_FALLBACK),
            transitionId: transition.transitionId,
            lifecycleState: 'visible',
            safeReason: _bounded(source.reason || 'Navigation completed'),
        };
        const screen = _screenForTarget(targetScreenId);
        if (screen) {
            screen.lifecycleState = 'visible';
            screen.status = screen.status === 'registered' ? 'registered' : screen.status;
            screen.updatedAt = _now();
        }
        if (adapter.openScreen && source.invokeApp !== false) {
            try { await adapter.openScreen(targetScreenId, { requesterId, source: source.source || 'ui.navigation' }); }
            catch (err) {
                currentScreen.lifecycleState = 'failed';
                currentScreen.safeReason = _bounded(err && err.message ? err.message : String(err));
                transition.status = 'failed';
                transition.reason = currentScreen.safeReason;
                _rememberOutcome({ operation: 'navigate', status: 'failed', pluginId: requesterId, screenId: targetScreenId, reason: currentScreen.safeReason });
                _contributeDiagnostics();
                return { ok: false, status: 'failed', reason: currentScreen.safeReason, transition, currentScreen: { ...currentScreen } };
            }
        }
        _rememberOutcome({ operation: 'navigate', status: 'completed', pluginId: requesterId, screenId: targetScreenId, reason: source.reason || '' });
        _emit('navigated', { transition, currentScreen: { ...currentScreen } });
        _contributeDiagnostics();
        return { ok: true, status: 'completed', transition, currentScreen: { ...currentScreen } };
    }

    function _fallbackFor(fromScreenId) {
        const screen = _screenForTarget(fromScreenId || currentScreen.activeScreenId);
        const candidates = [currentScreen.previousScreenId, screen && screen.fallbackScreenId, currentScreen.fallbackScreenId, DEFAULT_FALLBACK, 'library'];
        for (const candidate of candidates) {
            const screenId = _idPart(candidate || '');
            if (!screenId) continue;
            if (_canOpenTarget(screenId).ok) return screenId === 'library' ? DEFAULT_FALLBACK : screenId;
        }
        return DEFAULT_FALLBACK;
    }

    async function restore(payload = {}) {
        const source = _plainObject(payload);
        const fromScreenId = _idPart(source.fromScreenId || currentScreen.activeScreenId || '');
        const targetScreenId = _fallbackFor(fromScreenId);
        const result = await navigate({ targetScreenId, requesterId: source.requesterId || source.requester || 'restore', source: 'restore', reason: 'restore', invokeApp: source.invokeApp });
        if (result.transition) {
            result.transition.status = result.ok ? 'restored' : result.transition.status;
            result.transition.fromScreenId = fromScreenId || result.transition.fromScreenId;
        }
        return { ...result, status: result.ok ? 'restored' : result.status, restoredScreenId: result.ok ? targetScreenId : null };
    }

    function recordLifecycle(payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || '');
        const screenId = _idPart(source.screenId || source.targetScreenId || '');
        const state = LIFECYCLE_STATES.has(source.state) ? source.state : 'degraded';
        const screen = pluginId ? screens.get(_screenKey(pluginId, screenId)) : _screenForTarget(screenId);
        if (!screen) {
            _rememberOutcome({ operation: 'record-lifecycle', status: 'stale', pluginId, screenId, reason: 'Unknown screen lifecycle record' });
            return { ok: true, status: 'stale', lifecycleState: 'stale', screen: null };
        }
        screen.lifecycleState = state;
        screen.status = state === 'visible' || state === 'hidden' ? 'registered' : state;
        screen.updatedAt = _now();
        if (source.reason) screen.safeReason = _bounded(source.reason);
        if (state === 'visible') {
            currentScreen = {
                ...currentScreen,
                activeScreenId: screen.screenId,
                ownerId: screen.pluginId,
                lifecycleState: 'visible',
                safeReason: screen.safeReason || 'screen visible',
            };
        }
        _rememberOutcome({ operation: 'record-lifecycle', status: state === 'failed' ? 'failed' : 'handled', pluginId: screen.pluginId, screenId: screen.screenId, reason: screen.safeReason });
        _emit('screen-lifecycle', _screenSummary(screen));
        _contributeDiagnostics();
        return { ok: true, status: screen.status, lifecycleState: screen.lifecycleState, screen: _screenSummary(screen) };
    }

    function recordAppScreenChange(payload = {}) {
        const source = _plainObject(payload);
        const screenId = _idPart(source.screenId || source.id || '');
        if (!screenId) return { ok: false, status: 'validation-failed', reason: 'screenId is required' };
        const previous = currentScreen.activeScreenId;
        const target = _targetInfo(screenId);
        currentScreen = {
            activeScreenId: screenId,
            ownerId: target.ownerId || (target.kind === 'core' ? 'core' : 'unknown'),
            previousScreenId: previous && previous !== screenId ? previous : currentScreen.previousScreenId,
            fallbackScreenId: currentScreen.fallbackScreenId || DEFAULT_FALLBACK,
            transitionId: currentScreen.transitionId,
            lifecycleState: 'visible',
            safeReason: _bounded(source.reason || 'app screen changed'),
        };
        for (const screen of screens.values()) {
            if (screen.screenId === screenId) {
                screen.lifecycleState = 'visible';
            } else if (screen.lifecyclePolicy === 'teardown-on-exit' && screen.lifecycleState === 'visible') {
                screen.lifecycleState = 'unmounted';
                screen.status = 'unmounted';
            } else if (screen.lifecycleState === 'visible') {
                screen.lifecycleState = 'hidden';
            }
        }
        _contributeDiagnostics();
        return { ok: true, status: 'visible', currentScreen: { ...currentScreen } };
    }

    function _setEnabled(kind, payload = {}) {
        const source = _plainObject(payload);
        const pluginId = _idPart(source.pluginId || '');
        const id = _idPart(kind === 'entry' ? (source.entryId || source.id || source.contributionId) : (source.screenId || source.id));
        if (!pluginId || !id) return { ok: false, status: 'validation-failed', reason: `${kind} id and pluginId are required` };
        const key = kind === 'entry' ? _entryKey(pluginId, id) : _screenKey(pluginId, id);
        const disabled = kind === 'entry' ? disabledEntries : disabledScreens;
        if (source.enabled === false) disabled.add(key);
        else disabled.delete(key);
        const collection = kind === 'entry' ? entries : screens;
        const record = collection.get(key);
        if (record) {
            record.enabled = source.enabled !== false;
            record.status = record.enabled ? 'registered' : 'disabled';
            record.lifecycleState = record.status;
            record.safeReason = _bounded(source.reason || (record.enabled ? `${kind} enabled` : `${kind} disabled`));
            record.updatedAt = _now();
        }
        _rememberOutcome({ operation: `${kind}-${source.enabled === false ? 'disabled' : 'enabled'}`, status: source.enabled === false ? 'disabled' : 'handled', pluginId, screenId: kind === 'screen' ? id : '', entryId: kind === 'entry' ? id : '', reason: source.reason });
        _contributeDiagnostics();
        return { ok: true, status: source.enabled === false ? 'disabled' : 'registered', enabled: source.enabled !== false, record: record ? (kind === 'entry' ? _entrySummary(record) : _screenSummary(record)) : null };
    }

    function migrationGates(filter = {}) {
        const source = _plainObject(filter);
        const surfaces = source.domain === SCREEN_DOMAIN || source.surface === 'plugin-screen' ? ['plugin-screen'] : (source.domain === NAV_DOMAIN || source.surface === 'navigation' ? ['navigation'] : ['navigation', 'plugin-screen']);
        const gates = [];
        for (const surface of surfaces) {
            const relevant = Array.from(bridges.values()).filter(bridge => bridge.surface === surface);
            const nativeRecords = surface === 'navigation'
                ? Array.from(entries.values()).filter(entry => entry.compatibilityMode === 'native')
                : Array.from(screens.values()).filter(screen => screen.compatibilityMode === 'native');
            const unexpectedHits = relevant.reduce((sum, bridge) => sum + (bridge.status === 'superseded' ? 0 : Number(bridge.hitCount || 0)), 0);
            const duplicateOwnershipRisk = surface === 'plugin-screen' && Array.from(screens.values()).some(screen => screen.status === 'degraded' && /Duplicate/.test(screen.safeReason || ''));
            const unsupportedLegacy = relevant.some(bridge => bridge.status === 'unsupported' || bridge.status === 'blocked' || String(bridge.bridgeId).includes('unsupported-target'));
            const nativeCoverage = nativeRecords.length && relevant.every(bridge => bridge.status === 'superseded') ? 'covered' : (nativeRecords.length ? 'partial' : 'missing');
            const status = nativeCoverage === 'covered' && unexpectedHits === 0 && !duplicateOwnershipRisk && !unsupportedLegacy ? 'ready' : (relevant.length || nativeRecords.length ? 'blocked' : 'watching');
            gates.push({
                gateId: surface === 'navigation' ? 'legacy-navigation' : 'legacy-plugin-screens',
                surface,
                status,
                nativeCoverage,
                unexpectedHits,
                duplicateOwnershipRisk,
                unsupportedLegacy,
                safeReason: status === 'ready' ? 'Native coverage has superseded observed compatibility bridges' : 'Compatibility or unsupported legacy behavior remains',
            });
        }
        return { schema: GATES_SCHEMA, gates };
    }

    function snapshotDiagnostics(options = {}) {
        const raw = {
            schema: SCHEMA,
            currentScreen: { ...currentScreen },
            navigationEntries: Array.from(entries.values()).map(_entrySummary),
            pluginScreens: Array.from(screens.values()).map(_screenSummary),
            recentTransitions: transitions.slice(),
            compatibilityBridges: Array.from(bridges.values()).map(_bridgeSummary),
            migrationGates: migrationGates().gates,
            recentOutcomes: recentOutcomes.slice(),
            limits: { snapshotBudgetBytes: MAX_SNAPSHOT_BYTES, recentCriticalRetained: MIN_CRITICAL_OUTCOMES, trimmed: false },
            notes: [],
        };
        let size = JSON.stringify(raw).length;
        while (size > MAX_SNAPSHOT_BYTES && raw.recentOutcomes.length > MIN_CRITICAL_OUTCOMES) {
            const removable = raw.recentOutcomes.findIndex(item => !CRITICAL_STATUSES.has(item.status));
            if (removable === -1) break;
            raw.recentOutcomes.splice(removable, 1);
            raw.limits.trimmed = true;
            size = JSON.stringify(raw).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && raw.recentTransitions.length > 0) {
            raw.recentTransitions.shift();
            raw.limits.trimmed = true;
            size = JSON.stringify(raw).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && raw.navigationEntries.length > 0) {
            raw.navigationEntries.pop();
            raw.limits.trimmed = true;
            size = JSON.stringify(raw).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && raw.compatibilityBridges.length > MIN_CRITICAL_OUTCOMES) {
            const removable = raw.compatibilityBridges.findIndex(item => !['blocked', 'unsupported'].includes(item.status));
            raw.compatibilityBridges.splice(removable === -1 ? MIN_CRITICAL_OUTCOMES : removable, 1);
            raw.limits.trimmed = true;
            size = JSON.stringify(raw).length;
        }
        while (size > MAX_SNAPSHOT_BYTES && raw.pluginScreens.length > 0) {
            raw.pluginScreens.pop();
            raw.limits.trimmed = true;
            size = JSON.stringify(raw).length;
        }
        if (raw.limits.trimmed) raw.notes.push('Diagnostics trimmed to fit snapshot budget');
        raw.snapshotBytes = JSON.stringify(raw).length;
        lastDiagnostics = raw;
        return options.exportMode === 'raw' ? raw : _safeValue(raw);
    }

    function _contributeDiagnostics() {
        if (contributing) return;
        const diagnostics = window.slopsmith && window.slopsmith.diagnostics;
        if (diagnostics && typeof diagnostics.contribute === 'function') {
            contributing = true;
            try { diagnostics.contribute('ui-navigation', snapshotDiagnostics()); }
            catch (_) { /* support export must not break navigation */ }
            finally { contributing = false; }
        }
    }

    function configureApp(nextAdapter = {}) {
        adapter = { ...adapter, ..._plainObject(nextAdapter) };
        return { ok: true, status: 'configured' };
    }

    function _commandPayload(ctx) {
        return _plainObject(ctx && (ctx.payload || ctx.target || ctx.args));
    }

    function _handled(payload = {}) { return { outcome: 'handled', payload }; }
    function _degraded(reason, payload = {}) { return { outcome: 'degraded', reason, payload }; }

    const navHandlers = {
        'register-entry': (ctx) => {
            const result = registerEntry(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || result.safeReason || 'Navigation registration failed', result);
        },
        'unregister-entry': (ctx) => _handled(unregisterEntry(_commandPayload(ctx))),
        'list-entries': (ctx) => _handled(listEntries(_commandPayload(ctx))),
        inspect: (ctx) => _handled(inspectNavigation(_commandPayload(ctx))),
        navigate: async (ctx) => {
            const result = await navigate(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || 'Navigation failed', result);
        },
        restore: async (ctx) => {
            const result = await restore(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || 'Restore failed', result);
        },
        'set-entry-enabled': (ctx) => {
            const result = _setEnabled('entry', _commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || 'Entry enablement failed', result);
        },
        'record-bridge-hit': (ctx) => _handled({ ok: true, bridge: _bridgeSummary(_recordBridge({ ..._commandPayload(ctx), surface: 'navigation', hit: true })) }),
        'migration-gates': (ctx) => _handled(migrationGates({ ..._commandPayload(ctx), domain: NAV_DOMAIN })),
    };

    const screenHandlers = {
        'register-screen': (ctx) => {
            const result = registerScreen(_commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || result.safeReason || 'Screen registration failed', result);
        },
        'unregister-screen': (ctx) => _handled(unregisterScreen(_commandPayload(ctx))),
        'list-screens': (ctx) => _handled(listScreens(_commandPayload(ctx))),
        inspect: (ctx) => _handled(inspectScreens(_commandPayload(ctx))),
        'set-screen-enabled': (ctx) => {
            const result = _setEnabled('screen', _commandPayload(ctx));
            return result.ok ? _handled(result) : _degraded(result.reason || 'Screen enablement failed', result);
        },
        'record-lifecycle': (ctx) => _handled(recordLifecycle(_commandPayload(ctx))),
        'record-bridge-hit': (ctx) => _handled({ ok: true, bridge: _bridgeSummary(_recordBridge({ ..._commandPayload(ctx), surface: 'plugin-screen', hit: true })) }),
        'migration-gates': (ctx) => _handled(migrationGates({ ..._commandPayload(ctx), domain: SCREEN_DOMAIN })),
    };

    capabilities.registerOwner(NAV_DOMAIN, {
        pluginId: OWNER_ID,
        kind: 'command',
        commands: Object.keys(navHandlers),
        events: ['ui-navigation:entry-registered', 'ui-navigation:navigated', 'ui-navigation:bridge-hit'],
        ownership: 'exclusive-owner',
        safety: 'safe',
        description: 'Coordinates safe navigation entries, target validation, restore behavior, compatibility bridges, and redaction-safe diagnostics.',
        handlers: navHandlers,
    });
    capabilities.registerOwner(SCREEN_DOMAIN, {
        pluginId: OWNER_ID,
        kind: 'command',
        commands: Object.keys(screenHandlers),
        events: ['ui-navigation:screen-registered', 'ui-navigation:screen-lifecycle', 'ui-navigation:bridge-hit'],
        ownership: 'exclusive-owner',
        safety: 'safe',
        description: 'Coordinates plugin-screen registration, lifecycle policy, compatibility migration gates, and redaction-safe diagnostics.',
        handlers: screenHandlers,
    });

    const api = {
        version: 1,
        domains: [NAV_DOMAIN, SCREEN_DOMAIN],
        knownCoreScreens: Array.from(KNOWN_CORE_SCREENS),
        lifecycleStates: Array.from(LIFECYCLE_STATES),
        registerEntry,
        unregisterEntry,
        listEntries,
        inspectNavigation,
        registerScreen,
        unregisterScreen,
        listScreens,
        inspectScreens,
        navigate,
        restore,
        recordLifecycle,
        recordAppScreenChange,
        setEntryEnabled: (payload) => _setEnabled('entry', payload),
        setScreenEnabled: (payload) => _setEnabled('screen', payload),
        recordBridgeHit: _recordBridge,
        migrationGates,
        snapshotDiagnostics,
        getDiagnostics: snapshotDiagnostics,
        snapshot: snapshotDiagnostics,
        configureApp,
        _state: { entries, screens, bridges, transitions, recentOutcomes, legacyTargets, get currentScreen() { return currentScreen; }, get lastDiagnostics() { return lastDiagnostics; } },
    };

    window.slopsmith.uiNavigation = api;
    _contributeDiagnostics();
    try { window.dispatchEvent(new CustomEvent('slopsmith:ui-navigation:ready', { detail: api })); } catch (_) {}
})();
