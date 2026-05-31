const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized } = require('./ui_specialized_test_harness');

test('visualization providers expose picker and auto-match safe metadata', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'highway_3d', contributionId: 'renderer', surface: 'visualization', label: '3D Highway', priority: 10, metadata: { autoMatch: { arrangement: 'lead' }, supportsCustomRenderer: true } });
    const listed = specialized.listContributions({ surface: 'visualization' }).contributions;
    assert.equal(listed[0].pluginId, 'highway_3d');
    assert.equal(listed[0].metadata.supportsCustomRenderer, true);
});

test('legacy visualization hydration records bridge and compatibility provider', () => {
    const { specialized } = loadUiSpecialized();
    specialized.recordPluginHydration({ id: 'piano', name: 'Piano', type: 'visualization' });
    const inspected = specialized.inspect({ pluginId: 'piano', contributionId: 'legacy-visualization' });
    assert.equal(inspected.compatibilityMode, 'compatibility');
    assert.ok(specialized.snapshotDiagnostics().bridges.some(item => item.bridgeId === 'legacy-visualization:piano'));
});

test('visualization fallback and revert outcomes are recorded safely', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'bad_viz', contributionId: 'renderer', surface: 'visualization', label: 'Bad Viz' });
    specialized.setLifecycle({ pluginId: 'bad_viz', contributionId: 'renderer' }, 'fallback', 'renderer init failed');
    const inspected = specialized.inspect({ pluginId: 'bad_viz', contributionId: 'renderer' });
    assert.equal(inspected.lifecycleState, 'fallback');
    assert.match(JSON.stringify(specialized.snapshotDiagnostics()), /renderer init failed/);
});