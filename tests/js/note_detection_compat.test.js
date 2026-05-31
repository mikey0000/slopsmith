const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadNoteDetection, dispatch, diagnosticsSnapshot, makeProvider, registerProvider, startSession, HIGHWAY_JS } = require('./note_detection_test_harness');

test('native highway note-state adapter maps hit active miss and clears on stop', async () => {
    const window = loadNoteDetection({ highway: true });
    const provider = makeProvider({ providerId: 'provider.highway' });
    await registerProvider(window, provider.provider);
    const started = await startSession(window);
    const sessionId = started.payload.session.sessionId;

    await dispatch(window, 'record-judgment', { sessionId, providerId: provider.provider.providerId, judgment: { chartTime: 1.5, s: 2, f: 7, state: 'active', alpha: 0.4, color: '#40e080' } });
    assert.equal(typeof window.highway.getNoteStateProvider(), 'function');
    assert.deepEqual(window.highway.getNoteState({ t: 1.5, s: 2, f: 7 }, 1.5), { state: 'active', alpha: 0.4, color: '#40e080' });

    await dispatch(window, 'record-judgment', { sessionId, providerId: provider.provider.providerId, judgment: { chartTime: 2, s: 1, f: 3, state: 'miss', alpha: 1 } });
    assert.deepEqual(window.highway.getNoteState({ t: 2, s: 1, f: 3 }, 2), { state: 'miss', alpha: 1, color: null });

    await dispatch(window, 'detach-consumer', { sessionId, consumerId: 'practice_overlay.main' });
    assert.equal(window.highway.getNoteStateProvider(), null);
    assert.equal(window.highway.getNoteState({ t: 1.5, s: 2, f: 7 }, 1.5), null);
});

test('legacy bridge hits cover start stop status calibration hit-miss and note-state without authorizing start', async () => {
    const window = loadNoteDetection();
    for (const bridgeId of ['note-detection.legacy-start', 'note-detection.legacy-stop', 'note-detection.legacy-status', 'note-detection.legacy-calibration', 'note-detection.legacy-note-state-provider', 'note-detection.legacy-hit-miss-event']) {
        const result = await dispatch(window, 'record-bridge-hit', { bridgeId, operation: bridgeId.split('.').pop(), providerId: 'provider.compat', sessionId: 'compat-session' });
        assert.equal(result.status, 'applied');
    }
    const start = await startSession(window, { authorization: 'background' });
    assert.equal(start.status, 'no-owner');
    const snapshot = diagnosticsSnapshot(window);
    assert.equal(snapshot.bridges.length, 6);
    assert.equal(snapshot.currentSession, null);
    assert.ok(snapshot.bridges.every(hit => hit.hitCount === 1));
});

test('duplicate native and legacy sessions are represented as one current session plus diagnostics bridge', async () => {
    const window = loadNoteDetection();
    const provider = makeProvider({ providerId: 'provider.native' });
    await registerProvider(window, provider.provider);
    const started = await startSession(window);
    await dispatch(window, 'record-bridge-hit', {
        bridgeId: 'note-detection.legacy-note-state-provider',
        legacySurface: 'highway.setNoteStateProvider',
        operation: 'register',
        providerId: provider.provider.providerId,
        sessionId: started.payload.session.sessionId,
        supersededBy: started.payload.session.sessionId,
    });
    const snapshot = diagnosticsSnapshot(window);
    assert.equal(snapshot.currentSession.sessionId, started.payload.session.sessionId);
    assert.equal(snapshot.bridges[0].supersededBy, started.payload.session.sessionId);
    assert.equal(snapshot.consumers.length, 1);
});

test('static highway file exposes the note-state provider contract used by the adapter', () => {
    const source = fs.readFileSync(HIGHWAY_JS, 'utf8');
    assert.match(source, /setNoteStateProvider\(fn\) \{ _noteStateProvider = \(typeof fn === 'function'\) \? fn : null; \}/);
    assert.match(source, /getNoteStateProvider\(\) \{ return _noteStateProvider; \}/);
    assert.match(source, /getNoteState\(note, chartTime\) \{ return _noteState\(note, chartTime\); \}/);
    assert.match(source, /getNoteState: _noteState/);
});
