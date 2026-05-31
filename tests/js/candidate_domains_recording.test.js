const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains, command } = require('./candidate_domains_test_harness');

function setupRecording() {
    const env = loadCandidateDomains();
    env.candidateDomains.registerParticipant({ domain: 'recording', participantId: 'recorder', pluginId: 'studio', role: 'provider', sourceMode: 'native', availability: 'available' });
    return env;
}

test('recording requires visible user action and keeps provider-owned media out of state', async () => {
    const { capabilities, candidateDomains } = setupRecording();
    const denied = await command(capabilities, 'recording', 'start', { requesterId: 'background', mediaRef: 'take-raw-1' });
    assert.equal(denied.outcome, 'user-action-required');
    const started = await command(capabilities, 'recording', 'start', { authorization: 'user-action', requesterId: 'user', purpose: 'practice-take', input: { deviceLabel: 'Real Device', localPath: '/Users/me/audio.wav' }, mediaRef: 'private-take-reference' });
    assert.equal(started.outcome, 'handled');
    const sessionId = started.payload.recording.recordingId;
    assert.equal(JSON.stringify(candidateDomains.snapshotDiagnostics()).includes('private-take-reference'), false);
    assert.equal(JSON.stringify(candidateDomains.snapshotDiagnostics()).includes('Real Device'), false);
    assert.equal((await command(capabilities, 'recording', 'status', { recordingId: sessionId })).outcome, 'handled');
    assert.equal((await command(capabilities, 'recording', 'stop', { recordingId: sessionId, durationMs: 1500 })).outcome, 'handled');
    assert.equal((await command(capabilities, 'recording', 'save', { recordingId: sessionId, savedTakeRef: 'saved-private-ref', filename: 'take.wav' })).outcome, 'completed');
    const snapshot = candidateDomains.snapshotDiagnostics();
    assert.equal(JSON.stringify(snapshot).includes('saved-private-ref'), false);
    assert.equal(JSON.stringify(snapshot).includes('take.wav'), false);
});

test('recording handles discard cancel dependency denial and bridge records', async () => {
    const { capabilities, candidateDomains } = setupRecording();
    candidateDomains.registerParticipant({ domain: 'recording', participantId: 'offline', pluginId: 'offline', role: 'provider', availability: 'unavailable' });
    const unavailable = await command(capabilities, 'recording', 'start', { authorization: 'user-action', providerId: 'offline' });
    assert.equal(unavailable.outcome, 'unavailable');
    const started = await command(capabilities, 'recording', 'start', { authorization: 'user-action', providerId: 'recorder' });
    assert.equal((await command(capabilities, 'recording', 'discard', { recordingId: started.payload.recording.recordingId })).outcome, 'cancelled');
    const second = await command(capabilities, 'recording', 'start', { authorization: 'user-action', providerId: 'recorder' });
    assert.equal((await command(capabilities, 'recording', 'cancel', { recordingId: second.payload.recording.recordingId })).outcome, 'cancelled');
    candidateDomains.recordBridgeHit({ domain: 'recording', bridgeId: 'recording.legacy-practice-take', pluginId: 'practice', expected: true, details: { path: '/Users/me/take.wav', mediaBuffer: [1] } });
    assert.equal(candidateDomains.inspect('recording').bridges[0].bridgeId, 'recording.legacy-practice-take');
    assert.equal(JSON.stringify(candidateDomains.inspect('recording')).includes('/Users/me'), false);
});
