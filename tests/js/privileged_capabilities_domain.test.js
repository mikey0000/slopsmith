const test = require('node:test');
const assert = require('node:assert/strict');
const {
    loadPrivileged,
    dispatch,
    diagnosticsContributions,
    provider,
} = require('./privileged_capabilities_test_harness');

test('privileged-capabilities registers as an active owner', () => {
    const window = loadPrivileged();
    const snapshot = window.slopsmith.capabilities.snapshotDiagnostics();
    const pipeline = snapshot.pipelines.find(item => item.name === 'privileged-capabilities');
    assert.ok(pipeline);
    const owner = pipeline.participants.find(item => item.pluginId === 'core.privileged-capabilities');
    assert.ok(owner);
    assert.equal(pipeline.review.lifecycle, 'active');
    assert.ok(owner.commands.includes('request-confirmation'));
    assert.ok(owner.operations.includes('subprocess.run'));
});

test('list and inspect expose safe privileged inventory without provider callbacks', async () => {
    const window = loadPrivileged();
    const registered = await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.media.import' }) });
    assert.equal(registered.status, 'applied');

    const listed = await dispatch(window, 'list-capabilities');
    assert.equal(listed.status, 'applied');
    assert.equal(listed.payload.schema, 'slopsmith.privileged_capabilities.diagnostics.v1');
    assert.equal(listed.payload.participants.length, 1);
    assert.equal(listed.payload.participants[0].participantId, 'provider.media.import');
    assert.ok(listed.payload.surfaces.some(surface => surface.surfaceId === 'media-import-export'));

    const inspected = await dispatch(window, 'inspect', { participantId: 'provider.media.import' });
    assert.equal(inspected.status, 'applied');
    assert.equal(inspected.payload.participant.label, 'Media Provider');

    const contributions = diagnosticsContributions(window);
    assert.ok(contributions['privileged-capabilities']);
    assert.equal(contributions['privileged-capabilities'].schema, 'slopsmith.privileged_capabilities.diagnostics.v1');
});

test('invalid declarations are rejected and degraded declarations remain visible', async () => {
    const window = loadPrivileged();
    const rejected = await dispatch(window, 'register-participant', { participant: { participantId: 'broken' } });
    assert.equal(rejected.status, 'validation-failed');
    assert.match(rejected.reason, /supported surface/);

    const degraded = await dispatch(window, 'register-participant', {
        participant: provider({ participantId: 'provider.degraded', availability: 'degraded', safeReason: 'Optional backend missing' }),
    });
    assert.equal(degraded.status, 'no-handler');

    const listed = await dispatch(window, 'list-capabilities');
    const broken = listed.payload.participants.find(item => item.participantId === 'broken');
    const degradedItem = listed.payload.participants.find(item => item.participantId === 'provider.degraded');
    assert.equal(broken.rejected, true);
    assert.equal(degradedItem.availability, 'degraded');
    assert.equal(degradedItem.safeReason, 'Optional backend missing');
});

test('manifest inventory can register participants and expected bridges', () => {
    const window = loadPrivileged();
    window.slopsmith.privilegedCapabilities.registerManifestParticipants([{
        id: 'plugin.manifest',
        privileged_capabilities: [provider({ participantId: 'provider.manifest', sourceMode: 'manifest' })],
        privileged_compatibility_bridges: [{
            bridgeId: 'privileged.legacy-media-import-export',
            surface: 'media-import-export',
            operationClass: 'media.import',
            safeReason: 'Compatibility bridge declared by manifest',
        }],
    }]);

    const snapshot = window.slopsmith.privilegedCapabilities.snapshot();
    assert.equal(snapshot.participants.find(item => item.participantId === 'provider.manifest').sourceMode, 'manifest');
    assert.equal(snapshot.bridgeHits[0].bridgeId, 'privileged.legacy-media-import-export');
    assert.equal(snapshot.bridgeHits[0].status, 'expected');
});

test('inventory handles roadmap performance fixture size promptly', async () => {
    const window = loadPrivileged();
    const started = Date.now();
    for (let i = 0; i < 120; i += 1) {
        await dispatch(window, 'register-participant', {
            participant: provider({
                participantId: `provider.fixture.${i}`,
                pluginId: `plugin.fixture.${i % 48}`,
                surface: i % 2 ? 'subprocess' : 'media-import-export',
                operationClasses: [i % 2 ? 'subprocess.run' : 'media.import'],
                riskClasses: [i % 2 ? 'subprocess' : 'local-data'],
            }),
        });
    }
    const listed = await dispatch(window, 'list-capabilities');
    const inspected = await dispatch(window, 'inspect', { surface: 'subprocess' });
    assert.equal(listed.payload.participants.length, 120);
    assert.equal(inspected.payload.participants.length, 60);
    assert.ok(Date.now() - started < 500);
});
