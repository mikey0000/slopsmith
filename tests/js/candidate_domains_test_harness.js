const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');

function createMemoryStorage(initial = {}) {
    const storage = new Map(Object.entries(initial).map(([key, value]) => [String(key), String(value)]));
    return {
        getItem(key) { return storage.has(String(key)) ? storage.get(String(key)) : null; },
        setItem(key, value) { storage.set(String(key), String(value)); },
        removeItem(key) { storage.delete(String(key)); },
        clear() { storage.clear(); },
        _storage: storage,
    };
}

function loadCandidateDomains(options = {}) {
    const window = createWindow(options);
    window.console = options.console || console;
    window.localStorage = options.localStorage || createMemoryStorage(options.storage || {});
    window.slopsmith = window.slopsmith || {};
    window.slopsmith._events = [];
    const originalEmit = window.slopsmith.emit;
    window.slopsmith.emit = (name, detail) => {
        window.slopsmith._events.push({ name, detail });
        if (typeof originalEmit === 'function') originalEmit(name, detail);
        else if (typeof window.dispatchEvent === 'function') window.dispatchEvent(new window.CustomEvent(name, { detail }));
    };
    window.slopsmith.on = (name, handler) => window.addEventListener(name, handler);
    window.slopsmith.diagnostics = window.slopsmith.diagnostics || {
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
        performance: window.performance,
        setTimeout,
        clearTimeout,
    });
    for (const rel of ['static/capabilities.js', 'static/capabilities/candidate-domains.js']) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), context, { filename: rel });
    }
    return {
        window,
        context,
        capabilities: window.slopsmith.capabilities,
        candidateDomains: window.slopsmith.candidateDomains,
    };
}

async function command(capabilities, domain, commandName, payload = {}, requester = 'test') {
    return capabilities.command(domain, commandName, { requester, payload });
}

async function direct(candidateDomains, domain, commandName, payload = {}, requester = 'test') {
    return candidateDomains.dispatch({ domain, command: commandName, requester, payload });
}

module.exports = { loadCandidateDomains, command, direct, createMemoryStorage, ROOT };
