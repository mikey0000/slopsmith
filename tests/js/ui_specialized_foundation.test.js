const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiSpecialized, command, settingsFixture, shortcutFixture } = require('./ui_specialized_test_harness');

test('specialized UI domains register as active capability owners', async () => {
    const { specialized, capabilities } = loadUiSpecialized();
    assert.equal(specialized.version, 1);
    for (const domain of ['settings', 'ui.player-controls', 'ui.player-panels', 'ui.player-overlays', 'ui.keyboard-shortcuts', 'ui.commands', 'visualization', 'ui.tours', 'ui.library-actions']) {
        const inspected = capabilities.inspect(domain);
        assert.equal(inspected.name, domain);
        assert.equal(inspected.participants[0].pluginId, 'core.ui.specialized-hosts');
        assert.equal(inspected.review.lifecycle, 'active');
        const listed = await command(capabilities, domain, 'list', {});
        assert.equal(listed.outcome, 'handled');
        assert.deepEqual(listed.payload.contributions, []);
    }
});

test('register list inspect update enable disable and unregister share one host path', async () => {
    const { specialized, capabilities, uiContributions } = loadUiSpecialized();
    let result = await command(capabilities, 'settings', 'register', settingsFixture());
    assert.equal(result.payload.outcome, 'registered');
    assert.equal(specialized.listContributions({ surface: 'settings-panel' }).contributions.length, 1);
    assert.equal(uiContributions.listContributions().contributions[0].surface, 'settings-panel');

    result = await command(capabilities, 'settings', 'update', settingsFixture({ label: 'Updated Settings' }));
    assert.equal(result.payload.outcome, 'updated');
    assert.equal(specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' }).label, 'Updated Settings');

    result = await command(capabilities, 'settings', 'disable', { pluginId: 'demo_plugin', contributionId: 'settings' });
    assert.equal(result.payload.outcome, 'disabled');
    assert.equal(specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' }).status, 'disabled');

    result = await command(capabilities, 'settings', 'enable', { pluginId: 'demo_plugin', contributionId: 'settings' });
    assert.equal(result.payload.outcome, 'enabled');
    assert.equal(specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' }).status, 'registered');

    result = await command(capabilities, 'settings', 'unregister', { pluginId: 'demo_plugin', contributionId: 'settings' });
    assert.equal(result.payload.outcome, 'unregistered');
    assert.equal(specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'settings' }), null);
});

test('contribution ids are unique per plugin and native records supersede compatibility records', () => {
    const { specialized } = loadUiSpecialized();
    assert.equal(specialized.registerContribution(settingsFixture({ contributionId: 'shared', logicalKey: 'demo:settings', compatibilityMode: 'compatibility', bridgeId: 'legacy-settings' })).ok, true);
    const duplicate = specialized.registerContribution(shortcutFixture({ contributionId: 'shared' }));
    assert.equal(duplicate.ok, false);
    assert.match(duplicate.reason, /unique/);

    assert.equal(specialized.registerContribution(settingsFixture({ contributionId: 'native-settings', logicalKey: 'demo:settings', compatibilityMode: 'native', priority: 10 })).ok, true);
    const legacy = specialized.inspect({ pluginId: 'demo_plugin', contributionId: 'shared' });
    assert.equal(legacy.status, 'superseded');
    assert.equal(legacy.supersededBy, 'demo_plugin:native-settings');
});

test('safe diagnostics redact private metadata and keep accessibility failures visible', () => {
    const { specialized, window } = loadUiSpecialized();
    specialized.registerContribution({
        pluginId: 'bad_plugin',
        contributionId: 'overlay',
        surface: 'player-overlay',
        label: '',
        metadata: {
            selector: '#secret-input',
            callback: () => {},
            filePath: '/Users/example/song.psarc',
            userValue: 'secret setting',
            requiresReducedMotion: true,
        },
    });
    const snapshot = specialized.snapshotDiagnostics({ exportMode: 'support-bundle' });
    const json = JSON.stringify(snapshot);
    assert.equal(snapshot.schema, 'slopsmith.specialized_ui_hosts.diagnostics.v1');
    assert.ok(snapshot.accessibility.some(item => item.code === 'missing-accessible-name'));
    assert.doesNotMatch(json, /secret-input|song\.psarc|secret setting/);
    assert.ok(snapshot.snapshotBytes < 100 * 1024);
    assert.equal(window.slopsmith.diagnostics.contributions.get('ui-specialized-hosts').schema, snapshot.schema);
});

test('SC-001 fixture list and inspect stay below 250 ms with mixed conflicts and legacy records', () => {
    const { specialized } = loadUiSpecialized();
    for (let index = 0; index < 45; index += 1) {
        specialized.registerContribution(settingsFixture({ pluginId: `plugin_${index}`, contributionId: 'settings', label: `Plugin ${index}`, priority: index }));
        specialized.registerContribution({ pluginId: `plugin_${index}`, contributionId: 'control', surface: 'player-control', label: `Control ${index}`, priority: index, metadata: { slot: index % 5 === 0 ? 'shared-slot' : `slot-${index}` } });
    }
    for (let index = 0; index < 10; index += 1) {
        specialized.registerContribution({ pluginId: `legacy_${index}`, contributionId: 'legacy-settings', surface: 'settings-panel', label: `Legacy ${index}`, compatibilityMode: 'compatibility', bridgeId: `legacy-settings-${index}`, logicalKey: `legacy_${index}:settings` });
        specialized.recordBridgeHit({ pluginId: `legacy_${index}`, surface: 'settings-panel', bridgeId: `legacy-settings-${index}`, legacySurface: 'settings.html' });
    }
    specialized.inspect({ exportMode: 'local-inspector' });

    const started = Date.now();
    for (let sweep = 0; sweep < 5; sweep += 1) {
        assert.ok(specialized.listContributions().contributions.length >= 100);
        assert.equal(specialized.inspect({ pluginId: 'plugin_20', contributionId: 'settings' }).pluginId, 'plugin_20');
    }
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 250, `register/list/inspect sweeps took ${elapsed}ms`);
    const snapshot = specialized.snapshotDiagnostics();
    assert.ok(snapshot.contributions.length >= 100);
    assert.ok(snapshot.conflicts.length >= 1);
    assert.ok(snapshot.bridges.length >= 10);
});