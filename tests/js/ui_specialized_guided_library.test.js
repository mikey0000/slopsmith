const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized } = require('./ui_specialized_test_harness');

test('tours require user action and retain target availability metadata', async () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'tutorials', contributionId: 'intro', surface: 'tour', label: 'Intro Tour', metadata: { targetId: 'settings', closePolicy: 'escape' } });
    let result = await specialized.dispatchContribution({ pluginId: 'tutorials', contributionId: 'intro' });
    assert.equal(result.outcome, 'user-action-required');
    result = await specialized.dispatchContribution({ pluginId: 'tutorials', contributionId: 'intro', authorization: 'user-action' });
    assert.equal(result.outcome, 'handled');
});

test('library actions handle stale rows and delegate privileged work safely', async () => {
    const { specialized, capabilities } = loadUiSpecialized();
    capabilities.registerOwner('jobs', { pluginId: 'core.jobs.library', kind: 'provider-coordinator', commands: ['enqueue'], handlers: { enqueue: () => ({ outcome: 'queued' }) } });
    specialized.registerContribution({ pluginId: 'find_more', contributionId: 'download', surface: 'library-action', label: 'Download', metadata: { slot: 'card-secondary', delegated: { capability: 'jobs', command: 'enqueue' } } });
    const noAction = await specialized.dispatchContribution({ pluginId: 'find_more', contributionId: 'download', payload: { filename: 'secret-song.psarc' } });
    assert.equal(noAction.outcome, 'user-action-required');
    const result = await specialized.dispatchContribution({ pluginId: 'find_more', contributionId: 'download', authorization: 'user-action', payload: { filename: 'secret-song.psarc' } });
    assert.equal(result.outcome, 'queued');
    assert.doesNotMatch(JSON.stringify(specialized.snapshotDiagnostics()), /secret-song/);
});

test('legacy tour records are compatibility-backed and diagnosable', () => {
    const { specialized } = loadUiSpecialized();
    specialized.recordPluginHydration({ id: 'app_tour_settings', name: 'Settings Tour', has_tour: true });
    const inspected = specialized.inspect({ pluginId: 'app_tour_settings', contributionId: 'legacy-tour' });
    assert.equal(inspected.compatibilityMode, 'compatibility');
    assert.ok(specialized.snapshotDiagnostics().bridges.some(item => item.bridgeId === 'legacy-tour:app_tour_settings'));
});