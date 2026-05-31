const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCandidateDomains } = require('./candidate_domains_test_harness');

test('candidate diagnostics schema is bounded redacted contributed and retains critical outcomes', () => {
    const { candidateDomains, window } = loadCandidateDomains();
    candidateDomains.registerParticipant({ domain: 'practice-session', participantId: 'p1', pluginId: 'practice', role: 'provider', sourceMode: 'native' });
    for (let i = 0; i < 180; i += 1) {
        candidateDomains.recordOutcome('practice-session', { operation: `op-${i}`, status: i % 3 === 0 ? 'failed' : 'handled', reason: `secret token=abc${i} /Users/me/file-${i}.psarc`, details: { rawAudio: [1], commandPayload: { hidden: true } } });
    }
    const snapshot = candidateDomains.snapshotDiagnostics();
    const encoded = JSON.stringify(snapshot);
    assert.equal(snapshot.schema, 'slopsmith.candidate_domains.diagnostics.v1');
    assert.equal(encoded.length <= 100 * 1024, true);
    assert.equal(encoded.includes('/Users/me'), false);
    assert.equal(encoded.includes('abc'), false);
    assert.equal(encoded.includes('rawAudio'), false);
    assert.equal(snapshot.recentCriticalOutcomes.filter(item => item.domain === 'practice-session').length >= 5, true);
    assert.equal(window.slopsmith.diagnostics.snapshotContributions()['candidate-domains'].schema, snapshot.schema);
});

test('migration gates cover native coverage conflicts unsupported unavailable duplicate and stale state', () => {
    const { candidateDomains } = loadCandidateDomains();
    candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'legacy', pluginId: 'legacy', role: 'provider', sourceMode: 'compatibility', logicalKey: 'route' });
    candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'native-a', pluginId: 'a', role: 'provider', sourceMode: 'native', logicalKey: 'route-a', routeKey: 'main', priority: 1 });
    candidateDomains.registerParticipant({ domain: 'audio-effects', participantId: 'native-b', pluginId: 'b', role: 'provider', sourceMode: 'native', logicalKey: 'route-b', routeKey: 'main', priority: 1 });
    candidateDomains.registerParticipant({ domain: 'recording', participantId: 'unavailable', pluginId: 'rec', role: 'provider', availability: 'unavailable', dependencies: { audioInput: 'unavailable' } });
    candidateDomains.recordBridgeHit({ domain: 'audio-effects', bridgeId: 'audio-effects.unexpected', expected: false, status: 'unsupported' });
    candidateDomains.recordOutcome('audio-effects', { operation: 'stop', status: 'timed-out', reason: 'uncertain-stop' });
    const audioGate = candidateDomains.migrationGates().find(item => item.domain === 'audio-effects');
    const recordingGate = candidateDomains.migrationGates().find(item => item.domain === 'recording');
    assert.equal(audioGate.status, 'blocked');
    assert.equal(audioGate.duplicateOwnershipRisks > 0, true);
    assert.equal(audioGate.unsupportedLegacyHits, 1);
    assert.equal(recordingGate.unavailableDependencies > 0, true);
    assert.equal(recordingGate.status, 'blocked');
});
