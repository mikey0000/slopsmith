const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiNavigation, registerScreen, registerEntry } = require('./ui_navigation_test_harness');

test('restore returns to the previous safe screen when available', async () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation, { pluginId: 'alpha', screenId: 'plugin-alpha', fallbackScreenId: 'home' });
    registerEntry(uiNavigation, { pluginId: 'alpha', entryId: 'main', targetScreenId: 'plugin-alpha' });
    await uiNavigation.navigate({ targetScreenId: 'settings', requesterId: 'test' });
    await uiNavigation.navigate({ targetScreenId: 'plugin-alpha', requesterId: 'test' });

    const restored = await uiNavigation.restore({ fromScreenId: 'plugin-alpha', requesterId: 'test' });
    assert.equal(restored.ok, true);
    assert.equal(restored.status, 'restored');
    assert.equal(restored.currentScreen.activeScreenId, 'settings');
});

test('restore uses plugin fallback then core home when prior is unavailable', async () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation, { pluginId: 'alpha', screenId: 'plugin-alpha', fallbackScreenId: 'favorites' });
    registerEntry(uiNavigation, { pluginId: 'alpha', entryId: 'main', targetScreenId: 'plugin-alpha' });
    await uiNavigation.navigate({ targetScreenId: 'plugin-alpha', requesterId: 'test' });
    uiNavigation._state.currentScreen.previousScreenId = 'plugin-missing';

    const restored = await uiNavigation.restore({ fromScreenId: 'plugin-alpha', requesterId: 'test' });
    assert.equal(restored.ok, true);
    assert.equal(restored.currentScreen.activeScreenId, 'favorites');
});

test('unknown restore targets fall back to home', async () => {
    const { uiNavigation } = loadUiNavigation();
    registerScreen(uiNavigation, { fallbackScreenId: 'plugin-missing' });
    registerEntry(uiNavigation);
    await uiNavigation.navigate({ targetScreenId: 'plugin-demo_plugin', requesterId: 'test' });
    uiNavigation._state.currentScreen.previousScreenId = 'plugin-missing-previous';

    const restored = await uiNavigation.restore({ fromScreenId: 'plugin-demo_plugin', requesterId: 'test' });
    assert.equal(restored.currentScreen.activeScreenId, 'home');
});
