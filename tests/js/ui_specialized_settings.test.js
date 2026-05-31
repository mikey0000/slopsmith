const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized, settingsFixture } = require('./ui_specialized_test_harness');

test('settings panel registration validates metadata and exposes safe summaries', () => {
    const { specialized } = loadUiSpecialized();
    const result = specialized.registerContribution(settingsFixture({
        metadata: {
            panelId: 'plugin-settings-demo_plugin',
            backup: { hasServerFiles: true, localStorageKeys: 3, schema: 'demo.settings.v1' },
            settingValue: 'do not export',
            filePath: '/Users/me/private/config.json',
        },
    }));
    assert.equal(result.ok, true);
    const inspected = specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' });
    assert.equal(inspected.metadata.panelId, 'plugin-settings-demo_plugin');
    assert.equal(inspected.metadata.backup.hasServerFiles, true);
    assert.equal(inspected.metadata.redactionClass, 'sensitive');
    assert.doesNotMatch(JSON.stringify(specialized.snapshotDiagnostics()), /do not export|private\/config/);
});

test('settings compatibility records are superseded by native records', () => {
    const { specialized } = loadUiSpecialized();
    specialized.recordPluginHydration({ id: 'legacy_settings', name: 'Legacy Settings', has_settings: true });
    let legacy = specialized.inspect({ pluginId: 'legacy_settings', contributionId: 'legacy-settings' });
    assert.equal(legacy.compatibilityMode, 'compatibility');

    specialized.registerContribution(settingsFixture({
        pluginId: 'legacy_settings',
        contributionId: 'native-settings',
        logicalKey: 'legacy_settings:settings-panel',
        compatibilityMode: 'native',
        priority: 20,
    }));
    legacy = specialized.inspect({ pluginId: 'legacy_settings', contributionId: 'legacy-settings' });
    assert.equal(legacy.status, 'superseded');
    assert.equal(legacy.supersededBy, 'legacy_settings:native-settings');
});

test('settings enablement persists and list inspect remain prompt-free', () => {
    const { specialized, window } = loadUiSpecialized();
    specialized.registerContribution(settingsFixture());
    specialized.disable({ pluginId: 'demo_plugin', contributionId: 'settings' });
    assert.equal(specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' }).status, 'disabled');
    assert.match(window.localStorage.getItem('slopsmith.uiSpecializedHosts.enabled'), /demo_plugin::settings/);
    assert.equal(specialized.listContributions({ surface: 'settings-panel' }).outcome, 'listed');
});