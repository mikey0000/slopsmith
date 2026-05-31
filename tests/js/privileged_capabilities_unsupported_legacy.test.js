const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPrivileged, dispatch } = require('./privileged_capabilities_test_harness');

test('unsupported legacy background and unconfirmed behaviors are blocked', async () => {
    const window = loadPrivileged();
    for (const payload of [
        { visibleUserTriggered: false, confirmed: false },
        { visibleUserTriggered: true, confirmed: false },
    ]) {
        const result = await dispatch(window, 'record-bridge-hit', {
            surface: 'subprocess',
            operationClass: 'subprocess.run',
            bridgeId: 'privileged.unsupported-legacy',
            pluginId: 'legacy.subprocess',
            status: 'unsupported',
            ...payload,
        });
        assert.equal(result.status, 'blocked');
    }
});

test('confirmed visible unsupported legacy remains diagnostics-only during migration', async () => {
    const window = loadPrivileged();
    const result = await dispatch(window, 'record-bridge-hit', {
        surface: 'recording',
        operationClass: 'recording.start',
        bridgeId: 'privileged.unsupported-legacy',
        pluginId: 'legacy.recording',
        status: 'unsupported',
        visibleUserTriggered: true,
        confirmed: true,
    });
    assert.equal(result.status, 'unsupported');
    assert.equal(result.payload.bridgeHit.diagnosticsOnly, true);
});

test('media recording service and subprocess gates expose smoke matrix statuses', async () => {
    const window = loadPrivileged();
    const cases = [
        ['media-import-export', 'media.export', 'privileged.legacy-media-import-export'],
        ['recording', 'recording.start', 'privileged.legacy-recording'],
        ['external-service', 'service.request', 'privileged.legacy-external-service'],
        ['subprocess', 'subprocess.run', 'privileged.legacy-subprocess'],
    ];
    for (const [surface, operationClass, bridgeId] of cases) {
        await dispatch(window, 'record-bridge-hit', {
            surface, operationClass, bridgeId, pluginId: `legacy.${surface}`,
            status: 'expected', expected: true, visibleUserTriggered: true, confirmed: true,
        });
    }
    const gates = await dispatch(window, 'migration-gates');
    for (const [surface] of cases) {
        const gate = gates.payload.migrationGates.find(item => item.surfaceId === surface);
        assert.ok(gate);
        assert.equal(gate.expectedBridgeHits, 1);
    }
});
