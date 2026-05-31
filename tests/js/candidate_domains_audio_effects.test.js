const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains, command } = require('./candidate_domains_test_harness');

function setupAudioEffects() {
    const env = loadCandidateDomains();
    env.candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'legacy-nam', pluginId: 'nam_tone', role: 'provider', sourceMode: 'compatibility', logicalKey: 'main-route', routeKey: 'main', priority: 5, label: 'Legacy NAM', internals: { modelPath: '/Users/me/model.nam' } });
    env.candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'native-nam', pluginId: 'audio_engine', role: 'provider', sourceMode: 'native', logicalKey: 'main-route', routeKey: 'main', priority: 20, label: 'Native NAM' });
    return env;
}

test('audio effects selects one active chain per route with native supersession bypass and restore', async () => {
    const { capabilities, candidateDomains } = setupAudioEffects();
    const background = await command(capabilities, 'audio-effects', 'select-chain', { routeKey: 'main', requesterId: 'background' });
    assert.equal(background.outcome, 'user-action-required');
    const selected = await command(capabilities, 'audio-effects', 'select-chain', { routeKey: 'main', providerId: 'native-nam', authorization: 'user-action', chainSummary: { preset: 'Lead', irFile: '/Users/me/cab.wav', rawAudioBuffer: [1, 2, 3] } });
    assert.equal(selected.outcome, 'handled');
    assert.equal(selected.payload.chain.providerId, 'native-nam');
    assert.equal(JSON.stringify(selected.payload).includes('/Users/me'), false);
    const fallback = await command(capabilities, 'audio-effects', 'select-chain', { routeKey: 'main', providerId: 'missing', authorization: 'user-action' });
    assert.equal(fallback.outcome, 'unavailable');
    assert.equal((await command(capabilities, 'audio-effects', 'bypass', { routeKey: 'main', authorization: 'user-action' })).outcome, 'handled');
    assert.equal(candidateDomains.inspect('audio-effects').active.effectChains[0].bypassed, true);
    assert.equal((await command(capabilities, 'audio-effects', 'restore', { routeKey: 'main', authorization: 'user-action' })).outcome, 'handled');
    const listed = candidateDomains.list('audio-effects');
    assert.equal(listed.participants.find(item => item.participantId === 'legacy-nam').supersededBy, 'native-nam');
});

test('audio effects reports route conflicts and bridge redaction', async () => {
    const { capabilities, candidateDomains } = setupAudioEffects();
    candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'second-native', pluginId: 'studio', role: 'provider', sourceMode: 'native', logicalKey: 'other-route', routeKey: 'main', priority: 20 });
    const selected = await command(capabilities, 'audio-effects', 'select-chain', { routeKey: 'main', authorization: 'user-action' });
    assert.equal(selected.outcome, 'handled');
    candidateDomains.recordBridgeHit({ domain: 'audio-effects', bridgeId: 'audio-effects.legacy-nam-routing', pluginId: 'nam_tone', expected: true, details: { commandPayload: { secret: 'abc' }, audioBuffer: [1] } });
    const inspected = candidateDomains.inspect('audio-effects');
    assert.equal(inspected.conflicts.length >= 1, true);
    assert.equal(JSON.stringify(inspected).includes('abc'), false);
    assert.equal(JSON.stringify(inspected).includes('audioBuffer'), false);
});
