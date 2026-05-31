const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, command, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('navigate updates current-screen state and calls the app adapter once', async () => {
    const opened = [];
    const { uiNavigation } = loadUiNavigation();
    uiNavigation.configureApp({ openScreen: async (screenId) => opened.push(screenId) });
    registerScreen(uiNavigation);
    registerEntry(uiNavigation);

    const result = await uiNavigation.navigate({ targetScreenId: 'plugin-demo_plugin', requesterId: 'test' });
    assert.equal(result.ok, true);
    assert.equal(result.status, 'completed');
    assert.equal(result.currentScreen.activeScreenId, 'plugin-demo_plugin');
    assert.deepEqual(opened, ['plugin-demo_plugin']);
});

test('navigation command is available through the capability dispatcher', async () => {
    const { uiNavigation, capabilities } = loadUiNavigation();
    registerScreen(uiNavigation);
    registerEntry(uiNavigation);
    const result = await command(capabilities, 'ui.navigation', 'navigate', { targetScreenId: 'plugin-demo_plugin' });
    assert.equal(result.outcome, 'handled');
    assert.equal(result.payload.currentScreen.activeScreenId, 'plugin-demo_plugin');
});

test('record-lifecycle is idempotent across repeated plugin hydration', () => {
    const { uiNavigation } = loadUiNavigation();
    for (let index = 0; index < 10; index += 1) {
        registerScreen(uiNavigation);
        registerEntry(uiNavigation);
    }
    assert.equal(uiNavigation.listScreens().screens.length, 1);
    assert.equal(uiNavigation.listEntries().entries.length, 1);

    uiNavigation.recordLifecycle({ pluginId: 'demo_plugin', screenId: 'plugin-demo_plugin', state: 'visible', reason: 'entered' });
    uiNavigation.recordLifecycle({ pluginId: 'demo_plugin', screenId: 'plugin-demo_plugin', state: 'hidden', reason: 'left' });
    const screen = uiNavigation.inspectScreens({ pluginId: 'demo_plugin', screenId: 'plugin-demo_plugin' });
    assert.equal(screen.lifecycleState, 'hidden');
});

test('disabled and unavailable screens do not become active', async () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation, { availability: 'disabled' });
    registerEntry(uiNavigation);
    const disabled = await uiNavigation.navigate({ targetScreenId: 'plugin-demo_plugin' });
    assert.equal(disabled.ok, false);
    assert.equal(disabled.status, 'disabled');
    assert.notEqual(disabled.currentScreen.activeScreenId, 'plugin-demo_plugin');
});
