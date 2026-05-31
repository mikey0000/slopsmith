const test = require('node:test');
const assert = require('node:assert/strict');
const {
    loadPrivileged,
    dispatch,
    provider,
    operation,
} = require('./privileged_capabilities_test_harness');

const SURFACE_CASES = [
    ['backend-route', 'route.mutate', 'local-data', 'privileged.legacy-backend-route'],
    ['plugin-lifecycle', 'plugin.update', 'plugin-mutation', 'privileged.legacy-plugin-lifecycle'],
    ['media-import-export', 'media.import', 'local-data', 'privileged.legacy-media-import-export'],
    ['recording', 'recording.start', 'recording', 'privileged.legacy-recording'],
    ['external-service', 'service.request', 'external-service', 'privileged.legacy-external-service'],
    ['subprocess', 'subprocess.run', 'subprocess', 'privileged.legacy-subprocess'],
];

test('legacy bridge smoke covers each privileged surface', async () => {
    const window = loadPrivileged();
    for (const [surface, operationClass, riskClass, bridgeId] of SURFACE_CASES) {
        await dispatch(window, 'register-participant', {
            participant: provider({
                participantId: `provider.${surface}`,
                surface,
                operationClasses: [operationClass],
                riskClasses: [riskClass],
                compatibilityMode: 'native',
            }),
        });
        const result = await dispatch(window, 'record-bridge-hit', {
            surface,
            operationClass,
            bridgeId,
            pluginId: `legacy.${surface}`,
            status: 'expected',
            visibleUserTriggered: true,
            confirmed: true,
            expected: true,
        });
        assert.equal(result.status, 'applied');
        assert.equal(result.payload.bridgeHit.bridgeId, bridgeId);
    }
    const gates = await dispatch(window, 'migration-gates');
    assert.equal(gates.status, 'applied');
    assert.equal(gates.payload.migrationGates.length, 6);
});

test('unsupported legacy background behavior is blocked but confirmed visible legacy is diagnostics-only', async () => {
    const window = loadPrivileged();
    const blocked = await dispatch(window, 'record-bridge-hit', {
        surface: 'subprocess',
        operationClass: 'subprocess.run',
        bridgeId: 'privileged.unsupported-legacy',
        pluginId: 'legacy.subprocess',
        status: 'unsupported',
        visibleUserTriggered: false,
        confirmed: false,
        safeReason: 'Background subprocess attempted without confirmation',
    });
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.payload.bridgeHit.diagnosticsOnly, true);
    assert.equal(blocked.payload.migrationGate.unsupportedLegacyHits, 1);

    const confirmed = await dispatch(window, 'record-bridge-hit', {
        surface: 'subprocess',
        operationClass: 'subprocess.run',
        bridgeId: 'privileged.unsupported-legacy',
        pluginId: 'legacy.subprocess',
        status: 'unsupported',
        visibleUserTriggered: true,
        confirmed: true,
    });
    assert.equal(confirmed.status, 'unsupported');
    assert.equal(confirmed.payload.bridgeHit.status, 'unsupported');
});

test('native providers supersede compatibility participants for duplicate operations', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', {
        participant: provider({
            participantId: 'compat.media',
            compatibilityMode: 'compatibility',
            logicalOperationKey: 'media-import',
        }),
    });
    await dispatch(window, 'register-participant', {
        participant: provider({
            participantId: 'native.media',
            compatibilityMode: 'native',
            logicalOperationKey: 'media-import',
        }),
    });
    const snapshot = window.slopsmith.privilegedCapabilities.snapshot();
    assert.equal(snapshot.participants.find(item => item.participantId === 'compat.media').compatibilityMode, 'superseded');
    assert.equal(snapshot.participants.find(item => item.participantId === 'native.media').compatibilityMode, 'native');
});

test('combined privileged operations must disclose included risk classes', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', {
        participant: provider({
            participantId: 'provider.combined',
            surface: 'subprocess',
            operationClasses: ['subprocess.run'],
            riskClasses: ['combined', 'local-data', 'subprocess'],
        }),
    });
    const missing = await dispatch(window, 'request-confirmation', operation({
        surface: 'subprocess',
        operationClass: 'subprocess.run',
        riskClass: 'combined',
        targetSummary: 'Run conversion helper',
    }));
    assert.equal(missing.status, 'validation-failed');

    const complete = await dispatch(window, 'request-confirmation', operation({
        surface: 'subprocess',
        operationClass: 'subprocess.run',
        riskClass: 'combined',
        includedRiskClasses: ['local-data', 'subprocess'],
        targetSummary: 'Run conversion helper',
    }));
    assert.equal(complete.status, 'user-action-required');
    assert.equal(complete.payload.confirmation.prompt.effectCategories.fileWrites, true);
    assert.equal(complete.payload.confirmation.prompt.effectCategories.subprocess, true);
});

test('diagnostics omit raw paths urls subprocess args and provider private payloads', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.safe' }) });
    const approved = await dispatch(window, 'check-approval-boundary', operation({
        authorization: 'user-action',
        targetSummary: '/Users/alice/DLC/secret.psarc https://example.test/upload?token=abc',
        expectedEffects: 'Run ffmpeg -i secret.wav out.ogg using provider-private native handle',
    }));
    await dispatch(window, 'link-job', {
        operationId: approved.payload.operation.operationId,
        jobId: 'job-safe',
        jobType: 'media-import',
        args: ['--input', '/Users/alice/DLC/secret.psarc'],
        providerPrivatePayload: { url: 'https://example.test/upload?token=abc' },
    });
    for (let i = 0; i < 180; i += 1) {
        await dispatch(window, 'record-outcome', {
            operation: 'subprocess.run',
            status: i % 2 ? 'failed' : 'completed',
            safeReason: `Run ffmpeg -i /Users/alice/DLC/song-${i}.wav https://example.test/${i}?token=abc raw audio buffer`,
        });
    }
    const snapshot = window.slopsmith.privilegedCapabilities.snapshot();
    const text = JSON.stringify(snapshot);
    assert.equal(snapshot.schema, 'slopsmith.privileged_capabilities.diagnostics.v1');
    assert.ok(snapshot.snapshotBytes < 100 * 1024);
    assert.ok(snapshot.recentOutcomes.length >= 5);
    assert.equal(text.includes('/Users/alice'), false);
    assert.equal(text.includes('secret.psarc'), false);
    assert.equal(text.includes('token=abc'), false);
    assert.equal(text.includes('ffmpeg -i'), false);
    assert.equal(text.includes('providerPrivatePayload'), false);
});
