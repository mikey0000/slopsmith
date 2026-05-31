const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPlayback, dispatch, diagnosticsSnapshot, makeTarget, makeAdapter } = require('./playback_test_harness');

test('exported diagnostics pseudonymize targets while local inspector may show display names', async () => {
    const window = loadPlayback();
    window.slopsmith.playback.registerTransportAdapter(makeAdapter());
    await dispatch(window, 'start', {
        authorization: 'user-action',
        requesterId: 'core.player.controls',
        target: makeTarget({
            filename: '/Users/example/DLC/Private Artist - Private Song_p.psarc',
            title: 'Private Song',
            artist: 'Private Artist',
            arrangement: 'Lead',
        }),
    });

    const exported = diagnosticsSnapshot(window);
    const local = diagnosticsSnapshot(window, { exportMode: 'local-inspector' });
    const exportedText = JSON.stringify(exported);

    assert.match(exported.state.target.targetId, /^target-/);
    assert.equal(exported.state.target.localDisplay, undefined);
    assert.doesNotMatch(exportedText, /Private Song/);
    assert.doesNotMatch(exportedText, /Private Artist/);
    assert.doesNotMatch(exportedText, /DLC/);
    assert.equal(local.state.target.localDisplay.title, 'Private Song');
    assert.equal(local.state.target.localDisplay.artist, 'Private Artist');
});

test('diagnostic history is bounded for current and stopped sessions', async () => {
    const window = loadPlayback();
    window.slopsmith.playback.registerTransportAdapter(makeAdapter());

    for (let index = 0; index < 7; index += 1) {
        await dispatch(window, 'start', { authorization: 'user-action', requesterId: 'core.player.controls', target: makeTarget({ filename: `song-${index}.psarc`, title: `Song ${index}` }) });
        for (let seek = 0; seek < 12; seek += 1) {
            await dispatch(window, 'seek', { requesterId: 'core.player.controls', time: seek });
        }
        await dispatch(window, 'stop', { requesterId: 'core.player.controls', priority: 'user' });
    }

    const snapshot = diagnosticsSnapshot(window);
    assert.ok(snapshot.history.current.recentOutcomes.length <= 50);
    assert.ok(snapshot.history.current.lifecycleEvents.length <= 50);
    assert.ok(snapshot.history.stoppedSessions.length <= 5);
    for (const session of snapshot.history.stoppedSessions) {
        assert.ok(session.recentOutcomes.length <= 20);
        assert.ok(session.lifecycleEvents.length <= 20);
    }
});

test('diagnostics contribution is exported under playback schema', async () => {
    const window = loadPlayback();
    window.slopsmith.playback.registerTransportAdapter(makeAdapter());
    await dispatch(window, 'start', { authorization: 'user-action', requesterId: 'core.player.controls', target: makeTarget() });

    const contribution = window.slopsmith.diagnostics.snapshotContributions().playback;
    assert.equal(contribution.schema, 'slopsmith.playback.diagnostics.v1');
    assert.equal(contribution.domain, 'playback');
    assert.equal(contribution.exportMode, 'exported');
    assert.equal(contribution.state.target.localDisplay, undefined);
});
