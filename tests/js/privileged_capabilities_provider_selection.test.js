const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch, provider, operation } = require('./privileged_capabilities_test_harness');

test('stored provider selection resolves multiple compatible providers', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.alpha' }) });
    await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.beta' }) });

    const ambiguous = await dispatch(window, 'request-confirmation', operation());
    assert.equal(ambiguous.status, 'provider-selection-required');

    const selected = await dispatch(window, 'select-provider', {
        surface: 'media-import-export', operationClass: 'media.import', providerId: 'provider.beta',
    });
    assert.equal(selected.status, 'applied');

    const next = await dispatch(window, 'request-confirmation', operation());
    assert.equal(next.status, 'user-action-required');
    assert.equal(next.payload.confirmation.providerId, 'provider.beta');
});

test('single compatible provider does not require provider picker', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.single' }) });
    const result = await dispatch(window, 'request-confirmation', operation());
    assert.equal(result.status, 'user-action-required');
    assert.equal(result.payload.confirmation.providerId, 'provider.single');
});

test('explicit unavailable provider is rejected safely', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider({ participantId: 'provider.available' }) });
    const selected = await dispatch(window, 'select-provider', {
        surface: 'media-import-export', operationClass: 'media.import', providerId: 'provider.missing',
    });
    assert.equal(selected.status, 'unavailable');
});
