const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('navigation entry validation rejects missing ids unsafe targets and unsupported regions', () => {
    const { uiNavigation } = loadUiNavigation();
    assert.equal(registerEntry(uiNavigation, { pluginId: '', targetScreenId: 'home' }).ok, false);
    assert.equal(registerEntry(uiNavigation, { targetScreenId: 'unknown-private-screen' }).status, 'unavailable-target');
    assert.equal(registerEntry(uiNavigation, { targetScreenId: 'home', region: 'private-region' }).status, 'validation-failed');
});

test('screen validation requires native lifecycle and defaults compatibility lifecycle to mounted-hidden', () => {
    const { uiNavigation } = loadUiNavigation();
    const invalid = uiNavigation.registerScreen({ pluginId: 'native_plugin', screenId: 'plugin-native_plugin', label: 'Native', compatibilityMode: 'native' });
    assert.equal(invalid.ok, false);
    assert.match(invalid.reason, /lifecyclePolicy/);

    const legacy = uiNavigation.registerScreen({ pluginId: 'legacy_plugin', screenId: 'plugin-legacy_plugin', label: 'Legacy', compatibilityMode: 'compatibility' });
    assert.equal(legacy.ok, true);
    assert.equal(legacy.screen.lifecyclePolicy, 'mounted-hidden');
});

test('screen target registry allows registered screens known core and compatibility-backed legacy only', () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation);
    assert.equal(registerEntry(uiNavigation).ok, true);
    assert.equal(registerEntry(uiNavigation, { pluginId: 'core_link', entryId: 'settings', targetScreenId: 'settings' }).ok, true);

    uiNavigation.recordBridgeHit({ bridgeId: 'ui.navigation.legacy-manifest-nav', pluginId: 'legacy_plugin', targetScreenId: 'plugin-legacy_plugin', legacySurface: 'plugin.nav', status: 'used' });
    assert.equal(registerEntry(uiNavigation, { pluginId: 'legacy_plugin', entryId: 'legacy', targetScreenId: 'plugin-legacy_plugin', compatibilityMode: 'compatibility' }).ok, true);

    assert.equal(registerEntry(uiNavigation, { pluginId: 'bad_plugin', entryId: 'bad', targetScreenId: 'plugin-bad_plugin' }).status, 'unavailable-target');
});

test('duplicate screen ownership degrades deterministically', () => {
    const { uiNavigation } = loadUiNavigation();
    assert.equal(registerScreen(uiNavigation, { pluginId: 'alpha', screenId: 'plugin-shared' }).status, 'registered');
    const duplicate = registerScreen(uiNavigation, { pluginId: 'beta', screenId: 'plugin-shared', logicalKey: 'beta:screen:shared' });
    assert.equal(duplicate.status, 'degraded');
    assert.match(duplicate.safeReason, /Duplicate/);
});
