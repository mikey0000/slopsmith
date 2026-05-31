const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains, command } = require('./candidate_domains_test_harness');

function setupPractice() {
    const env = loadCandidateDomains();
    env.candidateDomains.registerParticipant({ domain: 'practice-session', participantId: 'practice-provider', pluginId: 'practice', role: 'provider', sourceMode: 'native', capabilities: ['loop', 'section-repeat'] });
    env.candidateDomains.registerParticipant({ domain: 'practice-session', participantId: 'practice-hud', pluginId: 'hud', role: 'observer' });
    return env;
}

test('practice session lifecycle keeps one active session per playback session', async () => {
    const { capabilities, candidateDomains } = setupPractice();
    const start = await command(capabilities, 'practice-session', 'start', { authorization: 'user-action', playbackSessionId: 'playback-1', requesterId: 'user', mode: 'loop', target: { title: 'Secret Song', filename: '/Users/me/song.psarc' } });
    assert.equal(start.outcome, 'handled');
    assert.equal(start.payload.session.state, 'active');
    assert.equal(JSON.stringify(start.payload).includes('/Users/me'), false);

    const attached = await command(capabilities, 'practice-session', 'start', { playbackSessionId: 'playback-1', requesterId: 'coach', mode: 'loop' });
    assert.equal(attached.outcome, 'handled');
    assert.equal(attached.payload.attached, true);

    const conflicting = await command(capabilities, 'practice-session', 'start', { authorization: 'user-action', playbackSessionId: 'playback-1', requesterId: 'other', mode: 'riff-repeater' });
    assert.equal(conflicting.outcome, 'blocked');

    await command(capabilities, 'practice-session', 'update', { sessionId: start.payload.session.sessionId, progress: { hitRate: 0.8, privateScoringDetails: [{ raw: true }], filePath: '/tmp/private' }, dependencies: { playback: 'available', noteDetection: 'available' } });
    assert.equal((await command(capabilities, 'practice-session', 'pause', { sessionId: start.payload.session.sessionId })).outcome, 'handled');
    assert.equal((await command(capabilities, 'practice-session', 'resume', { sessionId: start.payload.session.sessionId })).outcome, 'handled');
    const inspected = candidateDomains.inspect('practice-session');
    assert.equal(inspected.active.practiceSessions.length, 1);
    assert.equal(JSON.stringify(inspected).includes('privateScoringDetails'), false);
    assert.equal(JSON.stringify(inspected).includes('/tmp/private'), false);
    assert.equal((await command(capabilities, 'practice-session', 'end', { sessionId: start.payload.session.sessionId })).outcome, 'handled');
    assert.equal(candidateDomains.inspect('practice-session').active.practiceSessions.length, 0);
});

test('practice reports dependency loss and bridge records safely', async () => {
    const { capabilities, candidateDomains } = setupPractice();
    const start = await command(capabilities, 'practice-session', 'start', { authorization: 'user-action', playbackSessionId: 'playback-2', requesterId: 'user' });
    await command(capabilities, 'practice-session', 'update', { sessionId: start.payload.session.sessionId, dependencies: { playback: 'unavailable', noteDetection: 'degraded' }, progress: { phrase: 'verse', noteStates: ['hit', 'miss'] } });
    candidateDomains.recordBridgeHit({ domain: 'practice-session', bridgeId: 'practice-session.legacy-note-detect-feedback', pluginId: 'note_detect', expected: true });
    const inspected = candidateDomains.inspect('practice-session');
    assert.equal(inspected.active.practiceSessions[0].state, 'degraded');
    assert.equal(inspected.active.practiceSessions[0].dependencies.playback, 'unavailable');
    assert.equal(inspected.bridges[0].bridgeId, 'practice-session.legacy-note-detect-feedback');
    assert.equal(JSON.stringify(inspected).includes('noteStates'), false);
});
