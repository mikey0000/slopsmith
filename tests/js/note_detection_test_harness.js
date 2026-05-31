const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');

const CAPABILITIES_JS = path.join(ROOT, 'static', 'capabilities.js');
const AUDIO_SESSION_JS = path.join(ROOT, 'static', 'capabilities', 'audio-session.js');
const NOTE_DETECTION_JS = path.join(ROOT, 'static', 'capabilities', 'note-detection.js');
const HIGHWAY_JS = path.join(ROOT, 'static', 'highway.js');

function loadNoteDetection(options = {}) {
    const window = createWindow(options);
    if (!window.performance || options.fakeClock) {
        let now = Number(options.now || 0);
        window.performance = {
            now: () => now,
        };
        window.__advanceClock = ms => { now += Number(ms || 0); return now; };
        window.__setClock = ms => { now = Number(ms || 0); return now; };
    }
    const context = vm.createContext(window);
    vm.runInContext(fs.readFileSync(CAPABILITIES_JS, 'utf8'), context, { filename: CAPABILITIES_JS });
    if (options.audioSession) vm.runInContext(fs.readFileSync(AUDIO_SESSION_JS, 'utf8'), context, { filename: AUDIO_SESSION_JS });
    if (options.highway) {
        window.highway = makeHighway();
    }
    vm.runInContext(fs.readFileSync(NOTE_DETECTION_JS, 'utf8'), context, { filename: NOTE_DETECTION_JS });
    window.__vmContext = context;
    return window;
}

function makeHighway() {
    let provider = null;
    return {
        setNoteStateProvider(fn) { provider = typeof fn === 'function' ? fn : null; },
        getNoteStateProvider() { return provider; },
        getNoteState(note, chartTime) {
            if (!provider) return null;
            const raw = provider(note, chartTime);
            if (!raw) return null;
            const state = typeof raw === 'string' ? raw : raw.state;
            if (!['hit', 'active', 'miss'].includes(state)) return null;
            const alpha = raw && typeof raw === 'object' && Number.isFinite(raw.alpha) ? Math.max(0, Math.min(1, raw.alpha)) : 1;
            if (alpha <= 0) return null;
            return { state, alpha, color: raw && typeof raw === 'object' && typeof raw.color === 'string' ? raw.color : null };
        },
    };
}

function runBrowserScript(window, relativePath) {
    const filePath = path.join(ROOT, relativePath);
    vm.runInContext(fs.readFileSync(filePath, 'utf8'), window.__vmContext, { filename: filePath });
}

function dispatch(window, command, payload = {}, options = {}) {
    return window.slopsmith.capabilities.dispatch({
        capability: 'note-detection',
        command,
        source: options.source || payload.requester || payload.providerId || 'test',
        payload,
        timeoutMs: options.timeoutMs || 2100,
    });
}

function captureEvents(window, eventName) {
    const events = [];
    window.slopsmith.on(eventName, event => events.push(event.detail));
    return events;
}

function diagnosticsSnapshot(window) {
    return window.slopsmith.noteDetection.snapshot();
}

function diagnosticsContributions(window) {
    return Object.fromEntries(window.__diagnosticsContributions || new Map());
}

function makeProvider(overrides = {}) {
    const calls = [];
    const providerId = overrides.providerId || 'provider.native';
    const startResult = overrides.startResult || { outcome: 'handled', status: 'active' };
    const stopResult = overrides.stopResult || { outcome: 'handled', status: 'stopped' };
    const provider = {
        providerId,
        pluginId: overrides.pluginId || 'note_detect',
        label: overrides.label || 'Note Detect',
        supportedInstruments: overrides.supportedInstruments || ['guitar', 'bass'],
        supportedArrangements: overrides.supportedArrangements || [],
        supportedJudgmentTypes: overrides.supportedJudgmentTypes || ['hit', 'active', 'miss', 'confidence', 'timing-error', 'sustain-active'],
        inputRequirements: overrides.inputRequirements || {},
        calibrationSupport: overrides.calibrationSupport || { timing: true, confidence: true },
        calibrationConfidenceThreshold: overrides.calibrationConfidenceThreshold,
        availability: overrides.availability || 'available',
        sourceMode: overrides.sourceMode || 'native',
        operations: ['detection.start', 'detection.stop', 'detection.status', 'detection.attach-consumer', 'detection.detach-consumer', 'detection.get-calibration'],
        operationHandlers: {
            'detection.start': request => { calls.push(['detection.start', request]); return startResult; },
            'detection.stop': request => { calls.push(['detection.stop', request]); return stopResult; },
            'detection.status': request => { calls.push(['detection.status', request]); return overrides.statusResult || { outcome: 'handled', status: 'active' }; },
            'detection.attach-consumer': request => { calls.push(['detection.attach-consumer', request]); return { outcome: 'handled' }; },
            'detection.detach-consumer': request => { calls.push(['detection.detach-consumer', request]); return { outcome: 'handled' }; },
            'detection.get-calibration': request => { calls.push(['detection.get-calibration', request]); return overrides.calibrationResult || { outcome: 'handled', summary: { sampleCount: 0 } }; },
            ...(overrides.operationHandlers || {}),
        },
        ...overrides.providerOverrides,
    };
    if (overrides.version != null) provider.version = overrides.version;
    if (overrides.safeReason) provider.safeReason = overrides.safeReason;
    return { provider, calls };
}

async function registerProvider(window, provider) {
    return dispatch(window, 'register-provider', { provider });
}

async function startSession(window, payload = {}) {
    return dispatch(window, 'start', {
        requester: 'practice_overlay',
        consumerId: 'practice_overlay.main',
        authorization: 'user-action',
        arrangementRef: { arrangementId: 'lead', instrument: 'guitar' },
        requestedJudgmentTypes: ['hit', 'active', 'miss', 'confidence'],
        ...payload,
    }, { timeoutMs: payload.timeoutMs || 2100 });
}

module.exports = {
    loadNoteDetection,
    runBrowserScript,
    dispatch,
    captureEvents,
    diagnosticsSnapshot,
    diagnosticsContributions,
    makeProvider,
    registerProvider,
    startSession,
    makeHighway,
    ROOT,
    HIGHWAY_JS,
};
