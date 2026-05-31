const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');
const { createMemoryStorage } = require('./ui_contributions_test_harness');

function loadUiNavigation(options = {}) {
    const window = createWindow(options);
    window.console = options.console || console;
    window.localStorage = options.localStorage || createMemoryStorage(options.storage || {});
    window.slopsmith = window.slopsmith || {};
    window.slopsmith._events = [];
    window.slopsmith.emit = (name, detail) => {
        window.slopsmith._events.push({ name, detail });
        if (typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new window.CustomEvent(name, { detail }));
        }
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
    for (const rel of ['static/capabilities.js', 'static/capabilities/ui-contributions.js', 'static/capabilities/ui-navigation.js']) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), context, { filename: rel });
    }
    return {
        window,
        capabilities: window.slopsmith.capabilities,
        uiContributions: window.slopsmith.uiContributions,
        uiNavigation: window.slopsmith.uiNavigation,
        context,
    };
}

async function command(capabilities, domain, commandName, payload, requester = 'test') {
    return capabilities.command(domain, commandName, { requester, payload });
}

function registerScreen(uiNavigation, overrides = {}) {
    return uiNavigation.registerScreen({
        pluginId: 'demo_plugin',
        screenId: 'plugin-demo_plugin',
        label: 'Demo Plugin',
        lifecyclePolicy: 'mounted-hidden',
        compatibilityMode: 'native',
        ...overrides,
    });
}

function registerEntry(uiNavigation, overrides = {}) {
    return uiNavigation.registerEntry({
        pluginId: 'demo_plugin',
        entryId: 'main',
        label: 'Demo Plugin',
        targetScreenId: 'plugin-demo_plugin',
        region: 'primary-nav.plugins',
        compatibilityMode: 'native',
        ...overrides,
    });
}

module.exports = { loadUiNavigation, command, registerScreen, registerEntry, ROOT };
