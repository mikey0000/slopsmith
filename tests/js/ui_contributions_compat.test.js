const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiContributions } = require('./ui_contributions_test_harness');

test('legacy bridge hits are recorded and exposed in diagnostics', () => {
    const { ui, window } = loadUiContributions();
    ui.recordBridgeHit({ bridgeId: 'legacy-nav:plugin', pluginId: 'legacy_plugin', surface: 'navigation', legacySurface: 'plugin.nav', source: 'app.loadPlugins' });
    const diagnostics = ui.snapshotDiagnostics();
    assert.equal(diagnostics.bridges.length, 1);
    assert.equal(diagnostics.bridges[0].status, 'used');
    assert.equal(diagnostics.bridges[0].hitCount, 1);
    assert.ok(window.slopsmith._events.some(event => event.name === 'ui-contributions:bridge-hit'));
});

test('native contribution supersedes matching compatibility contribution', () => {
    const { ui } = loadUiContributions();
    ui.registerContribution({
        pluginId: 'legacy_plugin',
        contributionId: 'legacy-nav',
        surface: 'navigation',
        region: 'primary-nav.plugins',
        compatibilityMode: 'compatibility',
        logicalKey: 'legacy_plugin:navigation:main',
        bridgeId: 'legacy-plugin-nav',
    });
    ui.registerContribution({
        pluginId: 'legacy_plugin',
        contributionId: 'native-nav',
        surface: 'navigation',
        region: 'primary-nav.plugins',
        compatibilityMode: 'native',
        logicalKey: 'legacy_plugin:navigation:main',
        priority: 10,
    });
    const legacy = ui.inspect({ pluginId: 'legacy_plugin', contributionId: 'legacy-nav' });
    const nativeContribution = ui.inspect({ pluginId: 'legacy_plugin', contributionId: 'native-nav' });
    const bridge = ui.snapshotDiagnostics().bridges[0];
    assert.equal(legacy.status, 'superseded');
    assert.equal(nativeContribution.status, 'registered');
    assert.equal(bridge.status, 'superseded');
});

test('migration gates report blocking bridge hits until superseded', () => {
    const { ui } = loadUiContributions();
    ui.recordBridgeHit({ bridgeId: 'legacy-settings', pluginId: 'settings_plugin', surface: 'settings-panel', legacySurface: 'settings.html' });
    let gate = ui.migrationGates().find(item => item.surface === 'settings-panel');
    assert.equal(gate.readyForRemoval, false);
    assert.equal(gate.unexpectedBridgeHits, 1);

    ui.registerBridge({ bridgeId: 'legacy-settings', pluginId: 'settings_plugin', surface: 'settings-panel', legacySurface: 'settings.html', status: 'superseded', supersededBy: 'settings_plugin:native-settings' });
    gate = ui.migrationGates().find(item => item.surface === 'settings-panel');
    assert.equal(gate.unexpectedBridgeHits, 0);
    assert.equal(gate.nativeCoverage, true);
});

test('known player control panel and overlay bridges are diagnostics-only', () => {
    const { ui } = loadUiContributions();
    ui.recordBridgeHit({ bridgeId: 'legacy-player-control:loop', pluginId: 'core', surface: 'player-control', legacySurface: 'player-controls.dom' });
    ui.recordBridgeHit({ bridgeId: 'legacy-player-panel:splitscreen', pluginId: 'splitscreen', surface: 'player-panel', legacySurface: 'panel.dom' });
    ui.recordBridgeHit({ bridgeId: 'legacy-player-overlay:fretboard', pluginId: 'fretboard', surface: 'player-overlay', legacySurface: 'overlay.canvas' });
    const diagnostics = ui.snapshotDiagnostics();
    assert.equal(diagnostics.bridges.length, 3);
    assert.deepEqual(new Set(diagnostics.bridges.map(bridge => bridge.surface)), new Set(['player-control', 'player-panel', 'player-overlay']));
});

test('unsupported direct DOM mutation is diagnosed but not modeled as managed UI', () => {
    const { ui } = loadUiContributions();
    ui.registerBridge({ bridgeId: 'legacy-dom-mutation:plugin', pluginId: 'dom_plugin', surface: 'navigation', legacySurface: 'direct-dom-mutation', status: 'unsupported', reason: 'Arbitrary DOM mutation is not a managed UI contribution' });
    const diagnostics = ui.snapshotDiagnostics();
    assert.equal(diagnostics.contributions.length, 0);
    assert.equal(diagnostics.bridges[0].status, 'unsupported');
    assert.match(diagnostics.bridges[0].reason, /not a managed UI contribution/);
});
