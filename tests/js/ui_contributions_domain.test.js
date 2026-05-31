const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiContributions, command, registerFixture } = require('./ui_contributions_test_harness');

test('ui.contributions registers as an active capability owner', async () => {
    const { ui, capabilities } = loadUiContributions();
    assert.equal(ui.version, 1);
    const inspected = capabilities.inspect('ui.contributions');
    assert.equal(inspected.name, 'ui.contributions');
    assert.equal(inspected.participants[0].pluginId, 'core.ui.contributions');

    const result = await command(capabilities, 'list-contributions', {});
    assert.equal(result.outcome, 'handled');
    assert.equal(result.payload.schema, 'slopsmith.ui_contributions.list.v1');
});

test('register-contribution validates and lists all supported surfaces', async () => {
    const { ui, capabilities } = loadUiContributions();
    const fixtures = [
        ['navigation', 'primary-nav.plugins'],
        ['plugin-screen', 'screens.plugins'],
        ['settings-panel', 'settings.plugins'],
        ['player-control', 'player-controls.primary'],
        ['player-panel', 'player.panels.left'],
        ['player-overlay', 'player.overlays.highway'],
        ['shortcut', 'shortcuts.player'],
        ['tour', 'tours.menu'],
    ];
    for (const [surface, region] of fixtures) {
        const result = await command(capabilities, 'register-contribution', {
            pluginId: 'plugin_' + surface.replace(/-/g, '_'),
            contributionId: 'main',
            surface,
            region,
            label: surface,
            metadata: { key: surface === 'shortcut' ? 'k' : undefined, requiresUserAction: surface === 'tour' },
        });
        assert.equal(result.outcome, 'handled', surface);
    }
    const listed = ui.listContributions().contributions;
    assert.equal(listed.length, fixtures.length);
    assert.deepEqual(new Set(listed.map(item => item.surface)), new Set(fixtures.map(item => item[0])));
});

test('duplicate contribution ids are rejected per plugin across surfaces', () => {
    const { ui } = loadUiContributions();
    assert.equal(registerFixture(ui, { contributionId: 'same', surface: 'navigation', region: 'primary-nav.plugins' }).ok, true);
    const duplicate = registerFixture(ui, { contributionId: 'same', surface: 'plugin-screen', region: 'screens.plugins' });
    assert.equal(duplicate.ok, false);
    assert.match(duplicate.reason, /already used/);
});

test('validation rejects missing ids and unknown surfaces while degrading unknown regions', () => {
    const { ui } = loadUiContributions();
    assert.equal(ui.registerContribution({ contributionId: 'missing-plugin', surface: 'navigation', region: 'primary-nav.plugins' }).ok, false);
    assert.equal(ui.registerContribution({ pluginId: 'missing_id', surface: 'navigation', region: 'primary-nav.plugins' }).ok, false);
    assert.equal(ui.registerContribution({ pluginId: 'unknown_surface', contributionId: 'main', surface: 'ui.mystery', region: 'primary-nav.plugins' }).ok, false);
    const degraded = ui.registerContribution({ pluginId: 'unknown_region', contributionId: 'main', surface: 'navigation', region: 'somewhere-private' });
    assert.equal(degraded.ok, true);
    assert.equal(degraded.status, 'degraded');
});

test('unsafe metadata and malformed ordering are normalized before inspection', () => {
    const { ui } = loadUiContributions();
    const node = { nodeType: 1 };
    ui.registerContribution({
        pluginId: 'unsafe_plugin',
        contributionId: 'settings',
        surface: 'settings-panel',
        region: 'settings.plugins',
        before: 'other-panel',
        after: [null, '../bad', 'safe-id'],
        metadata: {
            settingValue: 'should-not-export',
            localPath: '/Users/example/private/config.json',
            callback: () => {},
            handle: node,
            publicLabel: 'Visible',
        },
    });
    const inspected = ui.inspect({ pluginId: 'unsafe_plugin', contributionId: 'settings' });
    const encoded = JSON.stringify(inspected);
    assert.deepEqual(Array.from(inspected.before), ['other-panel']);
    assert.deepEqual(Array.from(inspected.after), ['..-bad', 'safe-id']);
    assert.match(encoded, /Visible/);
    assert.doesNotMatch(encoded, /should-not-export|\/Users\/example|nodeType|callback/);
});

test('inspect returns a contribution within the latency budget', () => {
    const { ui } = loadUiContributions();
    registerFixture(ui);
    const started = Date.now();
    const inspected = ui.inspect({ pluginId: 'demo_plugin', contributionId: 'nav' });
    const elapsed = Date.now() - started;
    assert.equal(inspected.label, 'Demo Plugin');
    assert.ok(elapsed < 250, `inspect took ${elapsed}ms`);
});
