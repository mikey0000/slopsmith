const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch, provider, operation } = require('./privileged_capabilities_test_harness');

test('link-job requires an authorized privileged operation', async () => {
    const window = loadPrivileged();
    const stale = await dispatch(window, 'link-job', { operationId: 'missing', jobId: 'job-1', jobType: 'media-import' });
    assert.equal(stale.status, 'no-target');

    await dispatch(window, 'register-participant', { participant: provider() });
    const pending = await dispatch(window, 'request-confirmation', operation());
    const blocked = await dispatch(window, 'link-job', {
        operationId: pending.payload.operation.operationId,
        jobId: 'job-pending',
        jobType: 'media-import',
    });
    assert.equal(blocked.status, 'stale');
});

test('link-job stores safe authorization summary without job-owned payloads', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider() });
    const approved = await dispatch(window, 'check-approval-boundary', operation({ authorization: 'user-action' }));
    const linked = await dispatch(window, 'link-job', {
        operationId: approved.payload.operation.operationId,
        jobId: 'job-safe',
        jobType: 'media-import',
        recoveryRef: '/Users/alice/private/state.json',
        progressHistory: ['secret.psarc'],
    });
    assert.equal(linked.status, 'applied');
    assert.equal(JSON.stringify(linked.payload.jobLink.authorizationSummary), JSON.stringify({
        workflowId: 'workflow-1', operationClass: 'media.import', riskClass: 'local-data', confirmationStatus: 'approved',
    }));
    const encoded = JSON.stringify(window.slopsmith.privilegedCapabilities.snapshot());
    assert.equal(encoded.includes('state.json'), false);
    assert.equal(encoded.includes('secret.psarc'), false);
});
