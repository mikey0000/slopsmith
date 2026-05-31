const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch, provider, operation } = require('./privileged_capabilities_test_harness');

test('participant declarations validate required safe metadata', async () => {
    const window = loadPrivileged();
    const rejected = await dispatch(window, 'register-participant', {
        participant: { participantId: 'bad.provider', label: '/Users/alice/secret.psarc' },
    });
    assert.equal(rejected.status, 'validation-failed');
    assert.match(rejected.reason, /supported surface/);
    assert.equal(JSON.stringify(rejected).includes('secret.psarc'), false);
});

test('unsupported surface and risk classes fail before privileged confirmation', async () => {
    const window = loadPrivileged();
    await dispatch(window, 'register-participant', { participant: provider() });
    const badSurface = await dispatch(window, 'request-confirmation', operation({ surface: 'filesystem' }));
    assert.equal(badSurface.status, 'validation-failed');
    const badRisk = await dispatch(window, 'request-confirmation', operation({ riskClass: 'secrets' }));
    assert.equal(badRisk.status, 'validation-failed');
});

test('plugin lifecycle taxonomy maps every lifecycle action to confirmation', async () => {
    const window = loadPrivileged();
    const actions = ['plugin.enable', 'plugin.disable', 'plugin.install', 'plugin.update', 'plugin.remove', 'plugin.reload', 'plugin.dependency.install', 'plugin.dependency.update', 'plugin.dependency.remove'];
    for (const operationClass of actions) {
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
        assert.equal(result.payload.confirmation.prompt.effectCategories.pluginMutation, true);
    }
});
