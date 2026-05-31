const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('legacy manifest nav and screen bridges are recorded as diagnostics-only compatibility state', () => {
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.recordBridgeHit({ bridgeId: 'ui.navigation.legacy-manifest-nav', pluginId: 'legacy_plugin', legacySurface: 'plugin.nav', targetScreenId: 'plugin-legacy_plugin', logicalKey: 'legacy_plugin:navigation:main', status: 'used' });
    uiNavigation.recordBridgeHit({ bridgeId: 'ui.plugin-screens.legacy-manifest-screen', pluginId: 'legacy_plugin', surface: 'plugin-screen', legacySurface: 'screen.html', targetScreenId: 'plugin-legacy_plugin', logicalKey: 'legacy_plugin:screen:main', status: 'used' });

    const snapshot = uiNavigation.snapshotDiagnostics();
    assert.equal(snapshot.compatibilityBridges.length, 2);
    assert.equal(snapshot.compatibilityBridges[0].hitCount, 1);
    assert.equal(registerScreen(uiNavigation, { pluginId: 'legacy_plugin', screenId: 'plugin-legacy_plugin', compatibilityMode: 'compatibility', logicalKey: 'legacy_plugin:screen:main' }).ok, true);
    assert.equal(registerEntry(uiNavigation, { pluginId: 'legacy_plugin', entryId: 'main', targetScreenId: 'plugin-legacy_plugin', compatibilityMode: 'compatibility', logicalKey: 'legacy_plugin:navigation:main' }).ok, true);
});

test('native declarations supersede equivalent legacy compatibility records by logical key', () => {
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.recordBridgeHit({ bridgeId: 'ui.navigation.legacy-manifest-nav', pluginId: 'demo_plugin', targetScreenId: 'plugin-demo_plugin', logicalKey: 'demo_plugin:navigation:main', status: 'used' });
    registerScreen(uiNavigation, { screenId: 'plugin-demo_plugin-legacy', compatibilityMode: 'compatibility', logicalKey: 'demo_plugin:screen:main' });
    registerEntry(uiNavigation, { entryId: 'legacy-main', targetScreenId: 'plugin-demo_plugin', compatibilityMode: 'compatibility', logicalKey: 'demo_plugin:navigation:main' });
    registerScreen(uiNavigation, { compatibilityMode: 'native', logicalKey: 'demo_plugin:screen:main' });
    registerEntry(uiNavigation, { compatibilityMode: 'native', logicalKey: 'demo_plugin:navigation:main' });

    const entries = uiNavigation.listEntries({ includeCompatibility: true }).entries;
    assert.equal(entries.find(item => item.compatibilityMode === 'superseded').status, 'superseded');
    assert.equal(entries.find(item => item.compatibilityMode === 'native').status, 'registered');
});

test('unsupported unknown targets are blocked and surface in migration gates', async () => {
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.recordBridgeHit({ bridgeId: 'ui.navigation.unsupported-target', pluginId: 'bad_plugin', targetScreenId: 'plugin-bad', legacySurface: 'showScreen', status: 'unsupported' });
    const result = await uiNavigation.navigate({ targetScreenId: 'plugin-bad', requesterId: 'bad_plugin' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'unavailable-target');

    const gates = uiNavigation.migrationGates().gates;
    assert.equal(gates.find(gate => gate.surface === 'navigation').unsupportedLegacy, true);
    assert.equal(gates.find(gate => gate.surface === 'navigation').status, 'blocked');
});

test('migration gates become ready when native records supersede observed bridges', () => {
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.recordBridgeHit({ bridgeId: 'ui.navigation.legacy-manifest-nav', pluginId: 'demo_plugin', targetScreenId: 'plugin-demo_plugin', logicalKey: 'demo_plugin:navigation:main', status: 'used' });
    registerScreen(uiNavigation, { logicalKey: 'demo_plugin:screen:main' });
    registerEntry(uiNavigation, { logicalKey: 'demo_plugin:navigation:main' });
    const bridge = uiNavigation._state.bridges.get('ui.navigation.legacy-manifest-nav');
    bridge.status = 'superseded';
    bridge.hitCount = 0;

    const gate = uiNavigation.migrationGates({ surface: 'navigation' }).gates[0];
    assert.equal(gate.nativeCoverage, 'covered');
    assert.equal(gate.status, 'ready');
});
