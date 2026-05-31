const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUiContributions } = require('./ui_contributions_test_harness');

test('diagnostics snapshot is redaction safe and capped', () => {
    const { ui } = loadUiContributions();
    for (let index = 0; index < 180; index++) {
        ui.registerContribution({
            pluginId: 'diag_plugin_' + index,
            contributionId: 'nav_' + index,
            surface: 'navigation',
            region: 'primary-nav.plugins',
            label: 'Diagnostic Plugin ' + index,
            metadata: {
                publicField: 'ok',
                selector: '#secret-' + index,
                localPath: '/Users/example/private/song.psarc',
                token: 'super-secret',
                notes: 'https://example.test/private?token=abc',
            },
        });
    }
    const snapshot = ui.snapshotDiagnostics();
    const encoded = JSON.stringify(snapshot);
    assert.equal(snapshot.schema, 'slopsmith.ui_contributions.diagnostics.v1');
    assert.ok(Buffer.byteLength(encoded, 'utf8') <= 64 * 1024);
    assert.doesNotMatch(encoded, /super-secret|\/Users\/example|example\.test|#secret/);
});

test('diagnostics include summaries for surfaces regions conflicts bridges lifecycle and outcomes', () => {
    const { ui } = loadUiContributions();
    ui.registerContribution({ pluginId: 'winner', contributionId: 'shortcut', surface: 'shortcut', region: 'shortcuts.player', priority: 10, metadata: { key: 'x', scope: 'player' } });
    ui.registerContribution({ pluginId: 'loser', contributionId: 'shortcut', surface: 'shortcut', region: 'shortcuts.player', priority: 0, metadata: { key: 'x', scope: 'player' }, bridgeId: 'legacy-shortcut:loser' });
    ui.mount({ pluginId: 'winner', contributionId: 'shortcut' });
    ui.recordBridgeHit({ bridgeId: 'legacy-shortcut:loser', pluginId: 'loser', surface: 'shortcut', legacySurface: 'window.registerShortcut' });
    const snapshot = ui.snapshotDiagnostics();
    assert.ok(snapshot.surfaces.find(surface => surface.surface === 'shortcut'));
    assert.ok(snapshot.surfaces.find(surface => surface.surface === 'shortcut').regions.length >= 1);
    assert.ok(snapshot.contributions.some(item => item.lifecycleState === 'mounted'));
    assert.ok(snapshot.conflicts.some(item => item.pluginId === 'loser'));
    assert.ok(snapshot.bridges.some(bridge => bridge.bridgeId === 'legacy-shortcut:loser'));
    assert.ok(snapshot.recentOutcomes.some(outcome => outcome.operation === 'conflict'));
});

test('diagnostics are contributed through the global diagnostics channel', () => {
    const { ui, window } = loadUiContributions();
    ui.registerContribution({ pluginId: 'diag_plugin', contributionId: 'screen', surface: 'plugin-screen', region: 'screens.plugins' });
    const contribution = window.slopsmith.diagnostics.contributions.get('ui-contributions');
    assert.ok(contribution);
    assert.equal(contribution.schema, 'slopsmith.ui_contributions.diagnostics.v1');
});

test('recent critical outcomes survive diagnostics trimming', () => {
    const { ui } = loadUiContributions();
    for (let index = 0; index < 150; index++) {
        ui.registerContribution({ pluginId: 'bad_' + index, contributionId: 'dup', surface: 'not-real', region: 'bad' });
    }
    const snapshot = ui.snapshotDiagnostics();
    assert.ok(snapshot.recentOutcomes.some(item => item.status === 'invalid'));
});

test('trimming preserves active bridges and at least five critical outcomes', () => {
    const { ui } = loadUiContributions();
    for (let index = 0; index < 220; index++) {
        ui.registerContribution({ pluginId: 'trim_' + index, contributionId: 'main', surface: 'not-real', region: 'bad' });
    }
    ui.recordBridgeHit({ bridgeId: 'legacy-nav:trim', pluginId: 'trim', surface: 'navigation', legacySurface: 'plugin.nav' });
    const snapshot = ui.snapshotDiagnostics();
    assert.ok(JSON.stringify(snapshot).length <= 64 * 1024);
    assert.ok(snapshot.bridges.some(bridge => bridge.bridgeId === 'legacy-nav:trim'));
    assert.ok(snapshot.recentOutcomes.filter(outcome => outcome.status === 'invalid').length >= 5);
});
