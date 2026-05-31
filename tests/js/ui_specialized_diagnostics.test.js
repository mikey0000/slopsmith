const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized } = require('./ui_specialized_test_harness');

test('diagnostics retain critical conflicts bridges gates and redaction notes under budget', () => {
    const { specialized } = loadUiSpecialized();
    for (let index = 0; index < 80; index += 1) {
        specialized.registerContribution({ pluginId: `plugin_${index}`, contributionId: 'control', surface: 'player-control', label: `Control ${index}`, priority: index, metadata: { slot: index % 2 ? 'shared' : `slot-${index}` } });
    }
    specialized.registerContribution({ pluginId: 'bad', contributionId: 'overlay', surface: 'player-overlay', metadata: { selector: '#raw', filePath: '/Users/me/song.psarc' } });
    specialized.recordBridgeHit({ pluginId: 'legacy', surface: 'library-action', bridgeId: 'legacy-library-action', legacySurface: 'card injection' });
    const snapshot = specialized.snapshotDiagnostics();
    const json = JSON.stringify(snapshot);
    assert.equal(snapshot.schema, 'slopsmith.specialized_ui_hosts.diagnostics.v1');
    assert.ok(snapshot.snapshotBytes < 100 * 1024);
    assert.ok(snapshot.conflicts.length > 0);
    assert.ok(snapshot.accessibility.length > 0);
    assert.ok(snapshot.migrationGates.some(item => item.status === 'blocked'));
    assert.ok(snapshot.redaction.includes('settings-values-redacted'));
    assert.doesNotMatch(json, /#raw|song\.psarc/);
});

test('migration gates distinguish native coverage from unexpected bridge hits', () => {
    const { specialized } = loadUiSpecialized();
    specialized.registerContribution({ pluginId: 'native', contributionId: 'settings', surface: 'settings-panel', label: 'Settings' });
    let settingsGate = specialized.migrationGates().find(item => item.surface === 'settings-panel');
    assert.equal(settingsGate.nativeCoverage, true);
    assert.equal(settingsGate.readyForRemoval, true);
    specialized.recordBridgeHit({ pluginId: 'legacy', surface: 'settings-panel', bridgeId: 'legacy-settings', legacySurface: 'settings.html' });
    settingsGate = specialized.migrationGates().find(item => item.surface === 'settings-panel');
    assert.equal(settingsGate.readyForRemoval, false);
    assert.equal(settingsGate.unexpectedBridgeHits, 1);
});