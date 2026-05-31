const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadNoteDetection, dispatch, diagnosticsSnapshot, makeProvider, registerProvider, startSession } = require('./note_detection_test_harness');

async function activeSession(overrides = {}) {
    const window = loadNoteDetection();
    const provider = makeProvider(overrides);
    await registerProvider(window, provider.provider);
    const started = await startSession(window);
    return { window, provider, sessionId: started.payload.session.sessionId };
}

test('calibration reports sample count median spread and stable recommendation', async () => {
    const { window, provider, sessionId } = await activeSession({ calibrationConfidenceThreshold: 0.75 });
    for (let i = 0; i < 24; i += 1) {
        await dispatch(window, 'record-judgment', {
            sessionId,
            providerId: provider.provider.providerId,
            judgment: { chartTime: i, s: 1, f: 3, state: 'hit', confidence: 0.8 + (i % 4) * 0.01, timingErrorMs: i % 2 === 0 ? 20 : 30 },
        });
    }
    const result = await dispatch(window, 'update-calibration', {
        sessionId,
        providerId: provider.provider.providerId,
        calibration: { sampleCount: 24, confidenceMedian: 0.82, timingErrorMedianMs: 26, timingErrorSpreadMs: 14 },
    });

    assert.equal(result.status, 'applied');
    assert.equal(result.payload.calibration.stable, true);
    assert.equal(result.payload.calibration.status, 'stable');
    assert.equal(result.payload.calibration.sampleCount, 24);
    assert.equal(result.payload.calibration.confidenceThreshold, 0.75);
    assert.equal(result.payload.calibration.recommendedAdjustment.direction, 'later');
    assert.deepEqual(Array.from(result.payload.calibration.recommendedAdjustment.magnitudeRangeMs), [16, 36]);
});

test('calibration uses provider threshold default fallback low-confidence and insufficient-samples states', async () => {
    const low = await activeSession({ calibrationConfidenceThreshold: 0.9 });
    const lowResult = await dispatch(low.window, 'update-calibration', {
        sessionId: low.sessionId,
        providerId: low.provider.provider.providerId,
        calibration: { sampleCount: 22, confidenceMedian: 0.82, timingErrorMedianMs: 12 },
    });
    assert.equal(lowResult.status, 'no-handler');
    assert.equal(lowResult.outcome, 'degraded');
    assert.equal(lowResult.payload.calibration.status, 'low-confidence');
    assert.equal(lowResult.payload.calibration.recommendedAdjustment, null);

    const fallback = await activeSession({ calibrationConfidenceThreshold: 8 });
    const fallbackResult = await dispatch(fallback.window, 'update-calibration', {
        sessionId: fallback.sessionId,
        providerId: fallback.provider.provider.providerId,
        calibration: { sampleCount: 22, confidenceMedian: 0.71, timingErrorMedianMs: -18 },
    });
    assert.equal(fallbackResult.status, 'applied');
    assert.equal(fallbackResult.payload.calibration.confidenceThreshold, 0.7);
    assert.equal(fallbackResult.payload.calibration.recommendedAdjustment.direction, 'earlier');

    const insufficient = await activeSession();
    const insufficientResult = await dispatch(insufficient.window, 'update-calibration', {
        sessionId: insufficient.sessionId,
        providerId: insufficient.provider.provider.providerId,
        calibration: { sampleCount: 19, confidenceMedian: 0.99, timingErrorMedianMs: 5 },
    });
    assert.equal(insufficientResult.outcome, 'degraded');
    assert.equal(insufficientResult.payload.calibration.status, 'insufficient-samples');
});

test('safe failure categories are retained in recent outcomes and diagnostics', async () => {
    const window = loadNoteDetection();
    const categories = ['input-unavailable', 'permission-denied', 'unsupported-arrangement', 'unsupported-provider', 'low-confidence', 'calibration-insufficient', 'provider-unavailable', 'provider-failure', 'timeout', 'stale', 'unknown'];
    const provider = makeProvider({ providerId: 'provider.categories' });
    await registerProvider(window, provider.provider);
    const started = await startSession(window);
    const sessionId = started.payload.session.sessionId;

    await dispatch(window, 'update-calibration', { sessionId, providerId: provider.provider.providerId, calibration: { sampleCount: 2, confidenceMedian: 0.2 } });
    await dispatch(window, 'detach-consumer', { sessionId, consumerId: 'practice_overlay.main' });
    await dispatch(window, 'record-judgment', { sessionId, providerId: provider.provider.providerId, judgment: { noteRef: 'n1', state: 'hit' } });
    await dispatch(window, 'record-bridge-hit', { bridgeId: 'note-detection.legacy-start', operation: 'start', safeReason: 'permission denied token=abc' });
    for (const category of categories) {
        window.slopsmith.noteDetection.snapshot().recentOutcomes.push;
        await dispatch(window, 'record-bridge-hit', { bridgeId: 'note-detection.legacy-status', operation: category, safeReason: category });
    }

    const snapshot = diagnosticsSnapshot(window);
    assert.ok(snapshot.recentOutcomes.some(outcome => outcome.category === 'calibration-insufficient'));
    assert.ok(snapshot.recentOutcomes.some(outcome => outcome.category === 'stale'));
    assert.doesNotMatch(JSON.stringify(snapshot), /token=abc/);
});
