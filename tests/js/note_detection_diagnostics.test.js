const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadNoteDetection, dispatch, diagnosticsSnapshot, diagnosticsContributions, makeProvider, registerProvider, startSession } = require('./note_detection_test_harness');

test('diagnostics schema preserves required fields retention and 100 KB limit', async () => {
    const window = loadNoteDetection();
    const provider = makeProvider({ providerId: 'provider.diag' });
    await registerProvider(window, provider.provider);
    const started = await startSession(window);
    const sessionId = started.payload.session.sessionId;

    for (let i = 0; i < 8; i += 1) {
        await dispatch(window, 'record-judgment', { sessionId, providerId: provider.provider.providerId, judgment: { chartTime: i, s: 1, f: i, state: i % 3 === 0 ? 'miss' : 'hit', confidence: 0.8, timingErrorMs: i } });
    }
    await dispatch(window, 'update-calibration', { sessionId, providerId: provider.provider.providerId, calibration: { sampleCount: 22, confidenceMedian: 0.8, timingErrorMedianMs: 15 } });
    await dispatch(window, 'record-bridge-hit', { bridgeId: 'note-detection.legacy-note-state-provider', legacySurface: 'highway.setNoteStateProvider', operation: 'register' });
    await dispatch(window, 'detach-consumer', { sessionId, consumerId: 'practice_overlay.main' });

    const snapshot = diagnosticsSnapshot(window);
    assert.equal(snapshot.schema, 'slopsmith.note_detection.diagnostics.v1');
    assert.equal(snapshot.limits.maxBytes, 102400);
    assert.ok(JSON.stringify(snapshot).length < 102400);
    assert.ok(snapshot.providers.some(item => item.providerId === 'provider.diag'));
    assert.equal(snapshot.currentSession.state, 'stopped');
    assert.equal(snapshot.aggregateJudgments.totals.hit, 5);
    assert.equal(snapshot.aggregateJudgments.totals.miss, 3);
    assert.equal(snapshot.calibration.status, 'stable');
    assert.ok(snapshot.recentOutcomes.filter(outcome => outcome.terminal).length >= 1);
    assert.ok(snapshot.bridges.some(hit => hit.bridgeId === 'note-detection.legacy-note-state-provider'));
    assert.equal(diagnosticsContributions(window)['note-detection'].schema, 'slopsmith.note_detection.diagnostics.v1');
});

test('diagnostics redacts forbidden audio input song path command secret private live handle and per-note data', async () => {
    const window = loadNoteDetection();
    const provider = makeProvider({ providerId: 'provider.redact', label: 'Redaction Provider' });
    await registerProvider(window, provider.provider);
    const started = await startSession(window, {
        arrangementRef: { arrangementId: 'Secret.psarc', instrument: 'guitar', path: '/Users/me/DLC/Secret.psarc' },
        input: { openSessionId: 'open-raw-123', deviceLabel: 'Scarlett Serial 987654', mediaStream: { secret: true }, requiredChannelShape: 'mono' },
    });
    await dispatch(window, 'record-judgment', {
        sessionId: started.payload.session.sessionId,
        providerId: provider.provider.providerId,
        judgment: { noteRef: 'secret-note', state: 'hit', confidence: 0.9, timingErrorMs: 5, rawSamples: [1, 2, 3], waveform: [4, 5, 6] },
    });
    await dispatch(window, 'record-bridge-hit', {
        bridgeId: 'note-detection.legacy-calibration',
        operation: 'status',
        safeReason: 'python /Users/me/run_detector.py --token=abc provider private payload',
        providerPrivatePayload: { rawAudio: [1] },
    });

    const encoded = JSON.stringify(diagnosticsSnapshot(window));
    assert.doesNotMatch(encoded, /Secret\.psarc/);
    assert.doesNotMatch(encoded, /\/Users\/me/);
    assert.doesNotMatch(encoded, /Scarlett|987654|mediaStream|rawSamples|waveform|providerPrivatePayload|rawAudio/);
    assert.doesNotMatch(encoded, /token=abc/);
    assert.doesNotMatch(encoded, /secret-note/);
    assert.doesNotMatch(encoded, /\[1,2,3\]|\[4,5,6\]/);
});
