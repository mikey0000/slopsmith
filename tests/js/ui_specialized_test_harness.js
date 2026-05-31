const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');
const { createMemoryStorage } = require('./ui_contributions_test_harness');

function loadUiSpecialized(options = {}) {
    const window = createWindow(options);
    window.console = options.console || console;
    window.localStorage = options.localStorage || createMemoryStorage(options.storage || {});
    window.slopsmith = window.slopsmith || {};
    window.slopsmith._events = [];
    window.slopsmith.emit = (name, detail) => {
        window.slopsmith._events.push({ name, detail });
        if (typeof window.dispatchEvent === 'function') window.dispatchEvent(new window.CustomEvent(name, { detail }));
    };
    window.slopsmith.on = (name, handler) => window.addEventListener(name, handler);
    window.slopsmith.diagnostics = {
        contributions: new Map(),
        contribute(pluginId, payload) { this.contributions.set(pluginId, payload); },
        snapshotContributions() { return Object.fromEntries(this.contributions); },
    };
    const context = vm.createContext({
        window,
        document: window.document,
        console: window.console,
        CustomEvent: window.CustomEvent,
        Event: window.Event,
        Map,
        Set,
        URL,
        Date,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        RegExp,
        Math,
        Promise,
        setTimeout,
        clearTimeout,
    });
    for (const rel of ['static/capabilities.js', 'static/capabilities/ui-contributions.js', 'static/capabilities/ui-navigation.js', 'static/capabilities/ui-specialized-hosts.js']) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), context, { filename: rel });
    }
    return {
        window,
        context,
        capabilities: window.slopsmith.capabilities,
        uiContributions: window.slopsmith.uiContributions,
        uiNavigation: window.slopsmith.uiNavigation,
        specialized: window.slopsmith.uiSpecializedHosts,
    };
}

async function command(capabilities, domain, commandName, payload = {}, requester = 'test') {
    return capabilities.command(domain, commandName, { requester, payload });
}

function settingsFixture(overrides = {}) {
    return {
        pluginId: 'demo_plugin',
        contributionId: 'settings',
        surface: 'settings-panel',
        label: 'Demo Settings',
        region: 'settings.plugins',
        metadata: { panelId: 'plugin-settings-demo_plugin', backup: { hasServerFiles: true, localStorageKeys: 2 } },
        ...overrides,
    };
}

function shortcutFixture(overrides = {}) {
    return {
        pluginId: 'demo_plugin',
        contributionId: 'toggle-shortcut',
        surface: 'keyboard-shortcut',
        label: 'Toggle Demo',
        metadata: { key: 'd', scope: 'player', panelId: 'default', help: 'Toggle demo view' },
        ...overrides,
    };
}

module.exports = { loadUiSpecialized, command, settingsFixture, shortcutFixture, ROOT };