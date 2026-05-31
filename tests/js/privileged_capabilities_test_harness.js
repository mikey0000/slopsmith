const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createWindow, ROOT } = require('./capabilities_test_harness');

const CAPABILITIES_JS = path.join(ROOT, 'static', 'capabilities.js');
const PRIVILEGED_JS = path.join(ROOT, 'static', 'capabilities', 'privileged-capabilities.js');
const INSPECTOR_JS = path.join(ROOT, 'plugins', 'capability_inspector', 'screen.js');

function loadPrivileged(options = {}) {
    const window = createWindow(options);
    const context = vm.createContext(window);
    vm.runInContext(fs.readFileSync(CAPABILITIES_JS, 'utf8'), context, { filename: CAPABILITIES_JS });
    vm.runInContext(fs.readFileSync(PRIVILEGED_JS, 'utf8'), context, { filename: PRIVILEGED_JS });
    window.__vmContext = context;
    return window;
}

function loadInspector(window) {
    vm.runInContext(fs.readFileSync(INSPECTOR_JS, 'utf8'), window.__vmContext, { filename: INSPECTOR_JS });
    return window;
}

async function dispatch(window, command, payload = {}, requester = 'test') {
    return window.slopsmith.capabilities.dispatch({ capability: 'privileged-capabilities', command, args: payload, requester });
}

function diagnosticsContributions(window) {
    return Object.fromEntries(window.__diagnosticsContributions || new Map());
}

function storageEntries(window) {
    return Object.fromEntries(window.__storage || new Map());
}

function captureEvents(window) {
    const events = [];
    window.slopsmith.on('capability:event', event => {
        if (event.detail && event.detail.capability === 'privileged-capabilities') events.push(event.detail);
    });
    return events;
}

function provider(overrides = {}) {
    return {
        participantId: overrides.participantId || 'provider.media',
        pluginId: overrides.pluginId || 'plugin.media',
        label: overrides.label || 'Media Provider',
        surface: overrides.surface || 'media-import-export',
        roles: overrides.roles || ['provider'],
        operationClasses: overrides.operationClasses || ['media.import'],
        riskClasses: overrides.riskClasses || ['local-data'],
        confirmationRequirement: overrides.confirmationRequirement || 'required',
        availability: overrides.availability || 'available',
        compatibilityMode: overrides.compatibilityMode || 'native',
        logicalOperationKey: overrides.logicalOperationKey,
        defaultProvider: overrides.defaultProvider,
        safeReason: overrides.safeReason,
    };
}

function operation(overrides = {}) {
    return {
        workflowId: overrides.workflowId || 'workflow-1',
        requesterId: overrides.requesterId || 'plugin.requester',
        surface: overrides.surface || 'media-import-export',
        operationClass: overrides.operationClass || 'media.import',
        riskClass: overrides.riskClass || 'local-data',
        includedRiskClasses: overrides.includedRiskClasses,
        targetSummary: overrides.targetSummary || 'Import selected media file',
        expectedEffects: overrides.expectedEffects || 'Copies a selected media asset into managed storage.',
        providerId: overrides.providerId,
        authorization: overrides.authorization,
        approvalScopeKey: overrides.approvalScopeKey,
        operationId: overrides.operationId,
    };
}

function installInspectorDom(window) {
    const elements = new Map();
    function element(id) {
        const item = {
            id,
            value: '',
            textContent: '',
            innerHTML: '',
            className: '',
            dataset: {},
            style: {},
            classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
            addEventListener() {},
            removeEventListener() {},
            querySelectorAll() { return []; },
            querySelector() { return null; },
            closest() { return null; },
            getBoundingClientRect() { return { width: 1000, height: 400, left: 0, top: 0 }; },
            appendChild(child) { return child; },
        };
        elements.set(id, item);
        return item;
    }
    element('capability-inspector-filter');
    element('capability-inspector-content');
    element('capability-inspector-empty');
    element('capability-inspector-summary');
    element('capability-inspector-refresh');
    window.document.readyState = 'complete';
    window.document.getElementById = id => elements.get(id) || null;
    window.document.querySelectorAll = () => [];
    window.document.addEventListener = () => {};
    window.document.createElement = () => element(`created-${elements.size}`);
    window.requestAnimationFrame = callback => callback();
    return elements;
}

module.exports = {
    ROOT,
    loadPrivileged,
    loadInspector,
    dispatch,
    diagnosticsContributions,
    storageEntries,
    captureEvents,
    provider,
    operation,
    installInspectorDom,
};
