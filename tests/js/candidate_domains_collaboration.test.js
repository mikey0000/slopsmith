const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains, command } = require('./candidate_domains_test_harness');

function setupCollaboration() {
    const env = loadCandidateDomains();
    env.candidateDomains.registerParticipant({ domain: 'collaboration', participantId: 'multiplayer', pluginId: 'multiplayer', role: 'provider', sourceMode: 'native', availability: 'available' });
    return env;
}

test('collaboration create join observe leave and expire session permissions', async () => {
    const { capabilities, candidateDomains } = setupCollaboration();
    const denied = await command(capabilities, 'collaboration', 'create', { requesterId: 'background', peerId: 'person@example.com' });
    assert.equal(denied.outcome, 'user-action-required');
    const created = await command(capabilities, 'collaboration', 'create', { authorization: 'user-action', requesterId: 'user', allowedActionClasses: ['playback.start', 'practice-session.start'], peerId: 'person@example.com', inviteUrl: 'https://private.example/token=secret' });
    assert.equal(created.outcome, 'handled');
    const sessionId = created.payload.session.sessionId;
    assert.equal(JSON.stringify(created.payload).includes('person@example.com'), false);
    assert.equal(JSON.stringify(created.payload).includes('private.example'), false);
    assert.equal((await command(capabilities, 'collaboration', 'join', { authorization: 'user-action', sessionId, requesterId: 'friend' })).outcome, 'handled');
    assert.equal((await command(capabilities, 'collaboration', 'observe', { sessionId, observerId: 'spectator' })).outcome, 'handled');
    assert.equal(candidateDomains.inspect('collaboration').active.collaborationSessions[0].participantCount, 3);
    assert.equal((await command(capabilities, 'collaboration', 'leave', { sessionId, requesterId: 'user' })).outcome, 'stopped');
    assert.equal(candidateDomains.inspect('collaboration').active.collaborationSessions.length, 0);
});

test('collaboration forwards only session-scoped permitted intents and redacts messages', async () => {
    const { capabilities, candidateDomains } = setupCollaboration();
    const created = await command(capabilities, 'collaboration', 'create', { authorization: 'user-action', requesterId: 'user', allowedActionClasses: ['playback.start'] });
    const sessionId = created.payload.session.sessionId;
    const allowed = await command(capabilities, 'collaboration', 'forward-intent', { sessionId, actionClass: 'playback.start', targetDomain: 'playback', command: 'start', message: 'play my secret song', networkAddress: '10.0.0.1' });
    assert.equal(allowed.outcome, 'handled');
    const denied = await command(capabilities, 'collaboration', 'forward-intent', { sessionId, actionClass: 'recording.start', targetDomain: 'recording', command: 'start' });
    assert.equal(denied.outcome, 'denied');
    candidateDomains.recordBridgeHit({ domain: 'collaboration', bridgeId: 'collaboration.legacy-remote-control', pluginId: 'multiplayer', expected: true, details: { messageContents: 'secret', token: 'abc', networkAddress: '192.168.0.2' } });
    const inspected = candidateDomains.inspect('collaboration');
    assert.equal(inspected.active.collaborationSessions[0].recentIntents.length, 2);
    assert.equal(JSON.stringify(inspected).includes('secret'), false);
    assert.equal(JSON.stringify(inspected).includes('192.168'), false);
});
