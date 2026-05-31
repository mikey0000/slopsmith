const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains, command } = require('./candidate_domains_test_harness');

const domains = ['practice-session', 'audio-effects', 'recording', 'collaboration'];

test('candidate domains load without frameworks and register active runtime owners', () => {
    const { candidateDomains, capabilities } = loadCandidateDomains();
    assert.equal(candidateDomains.version, 1);
    assert.equal(candidateDomains.schema, 'slopsmith.candidate_domains.diagnostics.v1');
    assert.deepEqual([...candidateDomains.domains], domains);
    for (const method of ['registerParticipant', 'unregisterParticipant', 'setParticipantEnabled', 'list', 'inspect', 'recordBridgeHit', 'migrationGates', 'snapshotDiagnostics', 'dispatch']) {
        assert.equal(typeof candidateDomains[method], 'function');
    }
    const pipelines = capabilities.snapshotDiagnostics().pipelines;
    for (const domain of domains) {
        const pipeline = pipelines.find(entry => entry.name === domain);
        assert.ok(pipeline, `${domain} owner should be registered`);
        assert.equal(pipeline.review.lifecycle, 'active');
        assert.equal(pipeline.participants.some(participant => participant.pluginId === 'core.candidate-domains'), true);
    }
});

test('inspect and list are prompt-free and complete within the latency budget', async () => {
    const { capabilities } = loadCandidateDomains();
    const started = Date.now();
    const inspect = await command(capabilities, 'practice-session', 'inspect');
    const list = await command(capabilities, 'practice-session', 'list');
    const elapsed = Date.now() - started;
    assert.equal(inspect.outcome, 'handled');
    assert.equal(list.outcome, 'handled');
    assert.ok(elapsed < 250, `inspection took ${elapsed}ms`);
});

test('shared participant lifecycle supports update unregister enable persistence and native supersession', async () => {
    const { candidateDomains, capabilities, window } = loadCandidateDomains();
    const compat = await command(capabilities, 'audio-effects', 'register-participant', {
        participantId: 'legacy-tone', pluginId: 'tones', role: 'provider', sourceMode: 'compatibility', logicalKey: 'route:main', label: 'Legacy Tone', priority: 10,
    });
    assert.equal(compat.outcome, 'handled');
    const native = await command(capabilities, 'audio-effects', 'register-participant', {
        participantId: 'native-tone', pluginId: 'nam_tone', role: 'provider', sourceMode: 'native', logicalKey: 'route:main', label: 'Native Tone', priority: 20,
    });
    assert.equal(native.outcome, 'handled');
    await command(capabilities, 'audio-effects', 'register-participant', {
        participantId: 'native-tone', pluginId: 'nam_tone', role: 'provider', sourceMode: 'native', logicalKey: 'route:main', availability: 'degraded', label: 'Native Tone Updated', priority: 30,
    });
    const listed = candidateDomains.list('audio-effects');
    const nativeRecord = listed.participants.find(item => item.participantId === 'native-tone');
    const legacyRecord = listed.participants.find(item => item.participantId === 'legacy-tone');
    assert.equal(nativeRecord.availability, 'degraded');
    assert.equal(nativeRecord.priority, 30);
    assert.equal(legacyRecord.supersededBy, 'native-tone');

    const disabled = await command(capabilities, 'audio-effects', 'set-participant-enabled', { participantId: 'native-tone', pluginId: 'nam_tone', enabled: false });
    assert.equal(disabled.outcome, 'handled');
    assert.equal(candidateDomains.list('audio-effects').participants.find(item => item.participantId === 'native-tone').enabled, false);
    assert.match(window.localStorage.getItem('slopsmith.candidateDomains.enabled'), /native-tone/);

    const unregistered = await command(capabilities, 'audio-effects', 'unregister-participant', { participantId: 'native-tone', pluginId: 'nam_tone' });
    assert.equal(unregistered.outcome, 'handled');
    assert.equal(candidateDomains.list('audio-effects').participants.some(item => item.participantId === 'native-tone'), false);
});

test('known bridge inventory and migration gates distinguish expected unsupported and unexpected behavior', () => {
    const { candidateDomains } = loadCandidateDomains();
    candidateDomains.registerParticipant({ domain: 'practice-session', participantId: 'practice-native', pluginId: 'practice', role: 'provider', sourceMode: 'native' });
    candidateDomains.recordBridgeHit({ domain: 'practice-session', bridgeId: 'practice-session.legacy-playback-loop', pluginId: 'practice', expected: true, status: 'used' });
    candidateDomains.recordBridgeHit({ domain: 'practice-session', bridgeId: 'practice-session.custom-global', pluginId: 'practice', expected: false, status: 'unsupported' });
    const snapshot = candidateDomains.snapshotDiagnostics();
    assert.equal(snapshot.knownBridgeInventory.includes('practice-session.legacy-playback-loop'), true);
    assert.equal(snapshot.knownBridgeInventory.includes('collaboration.legacy-remote-control'), true);
    const gate = candidateDomains.migrationGates().find(item => item.domain === 'practice-session');
    assert.equal(gate.nativeCoverage, true);
    assert.equal(gate.expectedBridgeHits, 1);
    assert.equal(gate.unexpectedBridgeHits, 1);
    assert.equal(gate.unsupportedLegacyHits, 1);
    assert.equal(gate.status, 'blocked');
});
