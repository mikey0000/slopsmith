const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiContributions, registerFixture } = require('./ui_contributions_test_harness');

test('placement is deterministic and highest policy priority wins conflicts', () => {
    const { ui } = loadUiContributions();
    ui.registerContribution({ pluginId: 'low', contributionId: 'save', surface: 'shortcut', region: 'shortcuts.player', priority: 0, metadata: { key: 's', scope: 'player' } });
    ui.registerContribution({ pluginId: 'high', contributionId: 'save', surface: 'shortcut', region: 'shortcuts.player', priority: 10, metadata: { key: 's', scope: 'player' } });
    const list = ui.listContributions({ surface: 'shortcut' }).contributions;
    const high = list.find(item => item.pluginId === 'high');
    const low = list.find(item => item.pluginId === 'low');
    assert.equal(high.status, 'registered');
    assert.equal(low.status, 'degraded');
    assert.match(low.diagnosticReason, /higher-priority/);
});

test('ordering honors priority, before, after, and stable tie breaks', () => {
    const { ui } = loadUiContributions();
    ui.registerContribution({ pluginId: 'gamma', contributionId: 'third', surface: 'navigation', region: 'primary-nav.plugins', priority: 0, after: ['first'] });
    ui.registerContribution({ pluginId: 'alpha', contributionId: 'first', surface: 'navigation', region: 'primary-nav.plugins', priority: 0 });
    ui.registerContribution({ pluginId: 'beta', contributionId: 'second', surface: 'navigation', region: 'primary-nav.plugins', priority: 0, before: ['third'] });
    const region = ui.inspect({ surface: 'navigation', region: 'primary-nav.plugins' });
    assert.deepEqual(Array.from(region.activeContributionIds), ['first', 'second', 'third']);
});

test('lifecycle transitions emit mounted visible hidden and unmounted states', () => {
    const { ui, window } = loadUiContributions();
    registerFixture(ui);
    assert.equal(ui.mount({ pluginId: 'demo_plugin', contributionId: 'nav' }).status, 'mounted');
    assert.equal(ui.show({ pluginId: 'demo_plugin', contributionId: 'nav' }).status, 'visible');
    assert.equal(ui.hide({ pluginId: 'demo_plugin', contributionId: 'nav' }).status, 'hidden');
    assert.equal(ui.unregisterContribution({ pluginId: 'demo_plugin', contributionId: 'nav' }).status, 'unmounted');
    assert.ok(window.slopsmith._events.some(event => event.name === 'ui-contributions:mounted'));
    assert.ok(window.slopsmith._events.some(event => event.name === 'ui-contributions:visible'));
    assert.ok(window.slopsmith._events.some(event => event.name === 'ui-contributions:hidden'));
    assert.ok(window.slopsmith._events.some(event => event.name === 'ui-contributions:unregistered'));
});

test('lifecycle supports pending failed stale and superseded states', () => {
    const { ui } = loadUiContributions();
    registerFixture(ui);
    assert.equal(ui.pending({ pluginId: 'demo_plugin', contributionId: 'nav' }).status, 'pending');
    assert.equal(ui.fail({ pluginId: 'demo_plugin', contributionId: 'nav', reason: 'target missing' }).status, 'failed');
    assert.equal(ui.stale({ pluginId: 'demo_plugin', contributionId: 'nav', reason: 'plugin removed' }).status, 'stale');
    ui.registerContribution({ pluginId: 'legacy_plugin', contributionId: 'legacy-nav', surface: 'navigation', region: 'primary-nav.plugins', compatibilityMode: 'compatibility', logicalKey: 'legacy:navigation' });
    ui.registerContribution({ pluginId: 'legacy_plugin', contributionId: 'native-nav', surface: 'navigation', region: 'primary-nav.plugins', compatibilityMode: 'native', logicalKey: 'legacy:navigation' });
    assert.equal(ui.inspect({ pluginId: 'legacy_plugin', contributionId: 'legacy-nav' }).status, 'superseded');
});

test('repeated hydration updates one active record without duplicate mounts', () => {
    const { ui } = loadUiContributions();
    for (let index = 0; index < 10; index++) {
        ui.registerContribution({ pluginId: 'repeat_plugin', contributionId: 'nav', surface: 'navigation', region: 'primary-nav.plugins', label: 'Repeat ' + index });
        ui.mount({ pluginId: 'repeat_plugin', contributionId: 'nav' });
    }
    const list = ui.listContributions({ pluginId: 'repeat_plugin' }).contributions;
    assert.equal(list.length, 1);
    assert.equal(list[0].label, 'Repeat 9');
    assert.equal(list[0].status, 'mounted');
});

test('shortcut metadata carries active scope and panel cleanup identity', () => {
    const { ui } = loadUiContributions();
    ui.registerContribution({ pluginId: 'short_plugin', contributionId: 'shortcut-toggle', surface: 'shortcut', region: 'shortcuts.player', metadata: { key: 't', scope: 'player', panelId: 'left-panel', description: 'Toggle' } });
    let shortcut = ui.inspect({ pluginId: 'short_plugin', contributionId: 'shortcut-toggle' });
    assert.equal(shortcut.metadata.key, 't');
    assert.equal(shortcut.metadata.scope, 'player');
    assert.equal(shortcut.metadata.panelId, 'left-panel');
    ui.unregisterContribution({ pluginId: 'short_plugin', contributionId: 'shortcut-toggle' });
    shortcut = ui.inspect({ pluginId: 'short_plugin', contributionId: 'shortcut-toggle' });
    assert.equal(shortcut, null);
});

test('user enablement persists with storage fallback', () => {
    const first = loadUiContributions();
    registerFixture(first.ui);
    const disabled = first.ui.setContributionEnabled({ pluginId: 'demo_plugin', contributionId: 'nav', enabled: false });
    assert.equal(disabled.enabled, false);
    const storage = first.window.localStorage.dump();

    const second = loadUiContributions({ storage });
    registerFixture(second.ui);
    const contribution = second.ui.inspect({ pluginId: 'demo_plugin', contributionId: 'nav' });
    assert.equal(contribution.enabled, false);
    assert.equal(contribution.status, 'disabled');
});

test('unsupported regions degrade without crashing lifecycle handling', () => {
    const { ui } = loadUiContributions();
    const result = ui.registerContribution({ pluginId: 'panel_plugin', contributionId: 'custom', surface: 'player-panel', region: 'unknown-region', label: 'Custom Panel' });
    assert.equal(result.ok, true);
    const contribution = ui.inspect({ pluginId: 'panel_plugin', contributionId: 'custom' });
    assert.equal(contribution.status, 'degraded');
    assert.match(contribution.diagnosticReason, /unsupported region/);
});
