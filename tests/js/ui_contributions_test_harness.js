const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');

function loadUiContributions(options = {}) {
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
        contribute(pluginId, payload) {
            this.contributions.set(pluginId, payload);
        },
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
    const capabilitiesSource = fs.readFileSync(path.join(ROOT, 'static/capabilities.js'), 'utf8');
    vm.runInContext(capabilitiesSource, context, { filename: 'static/capabilities.js' });
    const baseEmit = window.slopsmith.emit.bind(window.slopsmith);
    window.slopsmith.emit = (name, detail) => {
        window.slopsmith._events.push({ name, detail });
        return baseEmit(name, detail);
    };
    const uiSource = fs.readFileSync(path.join(ROOT, 'static/capabilities/ui-contributions.js'), 'utf8');
    vm.runInContext(uiSource, context, { filename: 'static/capabilities/ui-contributions.js' });
    return { window, ui: window.slopsmith.uiContributions, capabilities: window.slopsmith.capabilities, context };
}

function createMemoryStorage(seed = {}) {
    const store = new Map(Object.entries(seed));
    return {
        get length() { return store.size; },
        key(index) { return Array.from(store.keys())[index] || null; },
        getItem(key) { return store.has(String(key)) ? store.get(String(key)) : null; },
        setItem(key, value) { store.set(String(key), String(value)); },
        removeItem(key) { store.delete(String(key)); },
        clear() { store.clear(); },
        dump() { return Object.fromEntries(store); },
    };
}

async function command(capabilities, commandName, payload, requester = 'test') {
    return capabilities.command('ui.contributions', commandName, { requester, payload });
}

function registerFixture(ui, overrides = {}) {
    return ui.registerContribution({
        pluginId: 'demo_plugin',
        contributionId: 'nav',
        surface: 'navigation',
        region: 'primary-nav.plugins',
        label: 'Demo Plugin',
        ...overrides,
    });
}

module.exports = { loadUiContributions, createMemoryStorage, command, registerFixture, ROOT };
