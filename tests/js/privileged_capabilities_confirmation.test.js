const test = require('node:test');
const assert = require('node:assert/strict');
const {
    loadPrivileged,
    dispatch,
    captureEvents,
    provider,
    operation,
    storageEntries,
} = require('./privileged_capabilities_test_harness');

async function registerMediaProvider(window, overrides = {}) {
    return dispatch(window, 'register-participant', { participant: provider(overrides) });
}

test('fresh privileged execution returns a complete confirmation prompt model', async () => {
    const window = loadPrivileged();
    const events = captureEvents(window);
    await registerMediaProvider(window);

    const result = await dispatch(window, 'request-confirmation', { ...operation(), rawPath: '/Users/alice/DLC/secret.psarc' });
    assert.equal(result.status, 'user-action-required');
    const confirmation = result.payload.confirmation;
    assert.ok(confirmation.confirmationId);
    assert.equal(confirmation.prompt.requester, 'plugin.requester');
    assert.equal(confirmation.prompt.providerOrOwner, 'provider.media');
    assert.equal(confirmation.prompt.operationClass, 'media.import');
    assert.equal(confirmation.prompt.targetSummary, 'Import selected media file');
    assert.equal(confirmation.prompt.expectedEffects, 'Copies a selected media asset into managed storage.');
    assert.equal(confirmation.prompt.riskClass, 'local-data');
    assert.equal(confirmation.prompt.effectCategories.fileWrites, true);
    assert.equal(confirmation.prompt.effectCategories.subprocess, false);
    assert.ok(events.some(event => event.event === 'confirmation-required'));
});

test('provider selection is required with multiple compatible providers until stored', async () => {
    const window = loadPrivileged();
    await registerMediaProvider(window, { participantId: 'provider.one', label: 'Provider One' });
    await registerMediaProvider(window, { participantId: 'provider.two', label: 'Provider Two' });

    const ambiguous = await dispatch(window, 'request-confirmation', operation());
    assert.equal(ambiguous.status, 'provider-selection-required');
    assert.equal(ambiguous.payload.providers.length, 2);

    const selected = await dispatch(window, 'select-provider', {
        surface: 'media-import-export',
        operationClass: 'media.import',
        providerId: 'provider.two',
    });
    assert.equal(selected.status, 'applied');
    assert.equal(selected.payload.selection.providerId, 'provider.two');
    assert.ok(storageEntries(window)['slopsmith.privilegedCapabilities.selectedProviders.v1']);

    const confirmed = await dispatch(window, 'request-confirmation', operation());
    assert.equal(confirmed.status, 'user-action-required');
    assert.equal(confirmed.payload.confirmation.providerId, 'provider.two');
});

test('same visible workflow continuations are accepted and mismatches are blocked', async () => {
    const window = loadPrivileged();
    await registerMediaProvider(window);
    const pending = await dispatch(window, 'request-confirmation', operation({ workflowId: 'workflow-a' }));
    const approval = await dispatch(window, 'capture-approval', {
        workflowId: 'workflow-a',
        confirmationId: pending.payload.confirmation.confirmationId,
        decision: 'approved',
    });
    assert.equal(approval.status, 'applied');
    const scopeKey = approval.payload.scope.scopeKey;

    const continuation = await dispatch(window, 'check-approval-boundary', operation({
        workflowId: 'workflow-a',
        authorization: 'approved-continuation',
        approvalScopeKey: scopeKey,
    }));
    assert.equal(continuation.status, 'applied');
    assert.equal(continuation.payload.operation.authorization, 'approved-continuation');

    const mismatch = await dispatch(window, 'check-approval-boundary', operation({
        workflowId: 'workflow-a',
        authorization: 'approved-continuation',
        approvalScopeKey: scopeKey,
        targetSummary: 'Different selected media file',
    }));
    assert.equal(mismatch.status, 'mismatched');

    await dispatch(window, 'expire-workflow', { workflowId: 'workflow-a' });
    const expired = await dispatch(window, 'check-approval-boundary', operation({
        workflowId: 'workflow-a',
        authorization: 'approved-continuation',
        approvalScopeKey: scopeKey,
    }));
    assert.equal(expired.status, 'mismatched');
});

test('long-running privileged work links to jobs with only safe references', async () => {
    const window = loadPrivileged();
    await registerMediaProvider(window);
    const approved = await dispatch(window, 'check-approval-boundary', operation({ authorization: 'user-action' }));
    assert.equal(approved.status, 'applied');

    const linked = await dispatch(window, 'link-job', {
        operationId: approved.payload.operation.operationId,
        jobId: 'job-1',
        jobType: 'media-import',
        providerId: 'provider.media',
        rawPayload: { filePath: '/Users/alice/Music/secret.psarc' },
    });
    assert.equal(linked.status, 'applied');
    assert.equal(linked.payload.jobLink.jobId, 'job-1');
    assert.equal(linked.payload.jobLink.redactionPolicySummary.includes('safe job reference'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(linked.payload.jobLink, 'rawPayload'), false);

    const snapshot = window.slopsmith.privilegedCapabilities.snapshot();
    assert.equal(snapshot.jobLinks[0].authorizationSummary.operationClass, 'media.import');
    assert.equal(JSON.stringify(snapshot).includes('secret.psarc'), false);
});

test('lifecycle taxonomy covers plugin management confirmations', async () => {
    const window = loadPrivileged();
    const lifecycleOperations = ['plugin.enable', 'plugin.disable', 'plugin.install', 'plugin.update', 'plugin.remove', 'plugin.reload', 'plugin.dependency.install', 'plugin.dependency.update', 'plugin.dependency.remove'];
    for (const operationClass of lifecycleOperations) {
        await dispatch(window, 'register-participant', {
            participant: provider({
                participantId: `provider.${operationClass}`,
                surface: 'plugin-lifecycle',
                operationClasses: [operationClass],
                riskClasses: ['plugin-mutation'],
            }),
        });
        const result = await dispatch(window, 'request-confirmation', operation({
            surface: 'plugin-lifecycle',
            operationClass,
            riskClass: 'plugin-mutation',
            targetSummary: `Manage ${operationClass}`,
            expectedEffects: 'Changes installed plugin state.',
        }));
        assert.equal(result.status, 'user-action-required');
        assert.equal(result.payload.confirmation.operationClass, operationClass);
    }
});
