const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch, provider, operation } = require('./privileged_capabilities_test_harness');

test('diagnostics redact media recording service and subprocess summaries', async () => {
    const window = loadPrivileged();
    const cases = [
        ['media-import-export', 'media.import', 'local-data', '/Users/alice/DLC/private.psarc'],
        ['recording', 'recording.start', 'recording', 'raw recording data from Built-in Mic'],
        ['external-service', 'service.request', 'external-service', 'https://service.example/upload?token=abc'],
        ['subprocess', 'subprocess.run', 'subprocess', 'ffmpeg -i /Users/alice/DLC/private.wav out.ogg'],
    ];
    for (const [surface, operationClass, riskClass, targetSummary] of cases) {
        await dispatch(window, 'register-participant', {
            participant: provider({ participantId: `provider.${surface}`, surface, operationClasses: [operationClass], riskClasses: [riskClass] }),
        });
        await dispatch(window, 'check-approval-boundary', operation({ surface, operationClass, riskClass, targetSummary, expectedEffects: targetSummary, authorization: 'user-action' }));
    }
    const encoded = JSON.stringify(window.slopsmith.privilegedCapabilities.snapshot());
    assert.equal(encoded.includes('/Users/alice'), false);
    assert.equal(encoded.includes('private.psarc'), false);
    assert.equal(encoded.includes('raw recording data'), false);
    assert.equal(encoded.includes('token=abc'), false);
    assert.equal(encoded.includes('ffmpeg -i'), false);
});

test('provider private payload keys are omitted from safe diagnostics', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider() });
    const approved = await dispatch(window, 'check-approval-boundary', operation({ authorization: 'user-action' }));
    await dispatch(window, 'link-job', {
        operationId: approved.payload.operation.operationId,
        jobId: 'job-private',
        jobType: 'media-import',
        providerPrivatePayload: { filePath: '/Users/alice/DLC/private.psarc', token: 'abc' },
    });
    const encoded = JSON.stringify(window.slopsmith.privilegedCapabilities.snapshot());
    assert.equal(encoded.includes('providerPrivatePayload'), false);
    assert.equal(encoded.includes('private.psarc'), false);
    assert.equal(encoded.includes('abc'), false);
});
