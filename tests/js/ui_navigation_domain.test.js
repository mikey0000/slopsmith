const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, command, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('ui.navigation and ui.plugin-screens register as active capability owners', async () => {
    const { uiNavigation, capabilities } = loadUiNavigation();
    assert.equal(uiNavigation.version, 1);
    const nav = capabilities.inspect('ui.navigation');
    const screens = capabilities.inspect('ui.plugin-screens');
    assert.equal(nav.name, 'ui.navigation');
    assert.equal(screens.name, 'ui.plugin-screens');
    assert.equal(nav.participants[0].pluginId, 'core.ui.navigation');
    assert.equal(screens.participants[0].pluginId, 'core.ui.navigation');

    const entries = await command(capabilities, 'ui.navigation', 'list-entries', {});
    const pluginScreens = await command(capabilities, 'ui.plugin-screens', 'list-screens', {});
    assert.equal(entries.outcome, 'handled');
    assert.equal(pluginScreens.outcome, 'handled');
    assert.deepEqual(entries.payload.entries, []);
    assert.deepEqual(pluginScreens.payload.screens, []);
});

test('register-entry and register-screen list and inspect safe summaries', () => {
    const { uiNavigation } = loadUiNavigation();
    assert.equal(registerScreen(uiNavigation).ok, true);
    assert.equal(registerEntry(uiNavigation, { priority: 25 }).ok, true);

    const listed = uiNavigation.listEntries().entries;
    assert.equal(listed.length, 1);
    assert.equal(listed[0].pluginId, 'demo_plugin');
    assert.equal(listed[0].targetScreenId, 'plugin-demo_plugin');
    assert.equal(uiNavigation.listScreens().screens[0].lifecyclePolicy, 'mounted-hidden');
    assert.equal(uiNavigation.inspectNavigation({ pluginId: 'demo_plugin', entryId: 'main' }).label, 'Demo Plugin');
});

test('delegates navigation and plugin-screen placement to ui.contributions', () => {
    const { uiNavigation, uiContributions } = loadUiNavigation();
    registerScreen(uiNavigation);
    registerEntry(uiNavigation);

    const contributions = uiContributions.listContributions().contributions;
    assert.equal(contributions.length, 2);
    assert.deepEqual(new Set(contributions.map(item => item.surface)), new Set(['navigation', 'plugin-screen']));
});

test('list and inspect stay within the normal capability latency budget', () => {
    const { uiNavigation } = loadUiNavigation();
    for (let index = 0; index < 40; index += 1) {
        registerScreen(uiNavigation, { pluginId: `plugin_${index}`, screenId: `plugin-plugin_${index}`, label: `Plugin ${index}` });
        registerEntry(uiNavigation, { pluginId: `plugin_${index}`, entryId: 'main', label: `Plugin ${index}`, targetScreenId: `plugin-plugin_${index}`, priority: index });
    }
    const started = Date.now();
    const listed = uiNavigation.listEntries();
    const inspected = uiNavigation.inspectNavigation({ pluginId: 'plugin_20', entryId: 'main' });
    const elapsed = Date.now() - started;
    assert.equal(listed.entries.length, 40);
    assert.equal(inspected.targetScreenId, 'plugin-plugin_20');
    assert.ok(elapsed < 250, `list/inspect took ${elapsed}ms`);
});
