const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch, provider, operation } = require('./privileged_capabilities_test_harness');

test('diagnostics snapshot carries schema limits and critical retention', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider() });
    const approved = await dispatch(window, 'check-approval-boundary', operation({ authorization: 'user-action' }));
    await dispatch(window, 'record-outcome', {
        operationId: approved.payload.operation.operationId,
        status: 'failed',
        safeReason: 'Provider reported a safe failure summary',
    });
    for (let i = 0; i < 160; i += 1) {
        await dispatch(window, 'record-outcome', { operation: 'media.import', status: i % 2 ? 'failed' : 'completed', safeReason: `safe summary ${i}` });
    }
    const snapshot = window.slopsmith.privilegedCapabilities.snapshot();
    assert.equal(snapshot.schema, 'slopsmith.privileged_capabilities.diagnostics.v1');
    assert.equal(snapshot.limits.snapshotBudgetBytes, 100 * 1024);
    assert.ok(snapshot.snapshotBytes < 100 * 1024);
    assert.ok(snapshot.recentOutcomes.length >= 5);
});

test('diagnostics include safe state summaries for active surfaces', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider() });
    const confirmation = await dispatch(window, 'request-confirmation', operation());
    const snapshot = window.slopsmith.privilegedCapabilities.snapshot({ exportMode: 'local-inspector' });
    assert.equal(snapshot.localInspector, true);
    assert.ok(snapshot.surfaces.some(item => item.surfaceId === 'media-import-export'));
    assert.equal(snapshot.confirmations[0].confirmationId, confirmation.payload.confirmation.confirmationId);
    assert.equal(snapshot.activeOperations[0].operationClass, 'media.import');
});
