const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('diagnostics snapshot has schema current state gates and bounded size', async () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation);
    registerEntry(uiNavigation);
    await uiNavigation.navigate({ targetScreenId: 'plugin-demo_plugin', requesterId: 'test' });
    const snapshot = uiNavigation.snapshotDiagnostics();
    assert.equal(snapshot.schema, 'slopsmith.ui_navigation.diagnostics.v1');
    assert.equal(snapshot.currentScreen.activeScreenId, 'plugin-demo_plugin');
    assert.ok(Array.isArray(snapshot.migrationGates));
    assert.ok(snapshot.snapshotBytes <= 64 * 1024);
});

test('diagnostics redacts selectors callbacks handles paths URLs user text and plugin-private payloads', () => {
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.recordBridgeHit({
        bridgeId: 'ui.navigation.legacy-show-screen',
        pluginId: 'unsafe_plugin',
        targetScreenId: 'plugin-unsafe_plugin',
        legacySurface: 'showScreen',
        status: 'used',
        safeReason: 'secret=https://example.test/private token=abc123 /Users/example/private selector #raw callback body user input',
        payload: { privateValue: 'do not export', callback: () => {}, handle: { nodeType: 1 } },
    });
    uiNavigation.registerScreen({
        pluginId: 'unsafe_plugin',
        screenId: 'plugin-unsafe_plugin',
        label: 'Unsafe',
        compatibilityMode: 'compatibility',
        safeReason: '/Users/example/private/config.json https://example.test/deep',
    });
    const encoded = JSON.stringify(uiNavigation.snapshotDiagnostics());
    assert.doesNotMatch(encoded, /example\.test|\/Users\/example|abc123|do not export|callback body|privateValue|nodeType/);
    assert.match(encoded, /\[redacted\]|\[url\]|\[path\]/);
});

test('diagnostics contribution is available for browser export snapshots', () => {
    const { window, uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation);
    registerEntry(uiNavigation);
    const contributions = window.slopsmith.diagnostics.snapshotContributions();
    assert.ok(contributions['ui-navigation']);
    assert.equal(contributions['ui-navigation'].schema, 'slopsmith.ui_navigation.diagnostics.v1');
});

test('diagnostics trimming preserves critical outcomes', () => {
    const { uiNavigation } = loadUiNavigation();
    for (let index = 0; index < 260; index += 1) {
        uiNavigation.recordBridgeHit({
            bridgeId: `ui.navigation.legacy-show-screen-${index}`,
            pluginId: `plugin_${index}`,
            legacySurface: 'showScreen',
            targetScreenId: `plugin-plugin_${index}`,
            status: index < 8 ? 'blocked' : 'used',
            safeReason: `Bridge ${index} ${'x'.repeat(400)}`,
        });
    }
    const snapshot = uiNavigation.snapshotDiagnostics();
    assert.ok(snapshot.snapshotBytes <= 64 * 1024);
    assert.ok(snapshot.recentOutcomes.filter(item => item.status === 'blocked').length >= 5);
});
