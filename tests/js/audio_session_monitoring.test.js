const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAudioSession, captureEvents, makeInputProvider, makeMonitoringProvider, storageEntries } = require('./audio_session_test_harness');

async function installInput(api, overrides = {}) {
    const input = makeInputProvider({
        providerId: 'desktop_input',
        sourceId: 'desktop-source',
        logicalSourceKey: 'desktop:instrument:primary',
        channelSummary: { channelCount: 2, channelShape: 'stereo', supports: ['mono', 'stereo'] },
        ...overrides,
    });
    await api.dispatch({ capability: 'audio-input', command: 'register-source', source: 'desktop_input', payload: input.source });
    await api.dispatch({ capability: 'audio-input', command: 'select-source', source: 'user', payload: { logicalSourceKey: input.source.logicalSourceKey } });
    return input;
}

async function installMonitoring(api, overrides = {}) {
    const monitoring = makeMonitoringProvider({ providerId: 'desktop_monitor', logicalMonitoringKey: 'desktop:monitor:main', safeLabel: 'Desktop Monitor', ...overrides });
    await api.dispatch({ capability: 'audio-monitoring', command: 'register-provider', source: monitoring.provider.providerId, payload: monitoring.provider });
    return monitoring;
}

test('audio-monitoring starts and stops through selected provider and source', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    const startedEvents = captureEvents(window, 'audio-monitoring:monitoring-started');
    const stoppedEvents = captureEvents(window, 'audio-monitoring:monitoring-stopped');
    const input = await installInput(api);
    const monitoring = await installMonitoring(api);

    const active = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    const stopped = await api.dispatch({ capability: 'audio-monitoring', command: 'stop', source: 'user', payload: { requesterId: 'user', monitoringId: active.payload.monitoringId } });
    const snapshot = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];

    assert.equal(active.outcome, 'handled');
    assert.equal(active.payload.state, 'active');
    assert.equal(active.payload.sourceRef.logicalSourceKey, 'desktop:instrument:primary');
    assert.equal(stopped.outcome, 'stopped');
    assert.equal(startedEvents.length, 1);
    assert.equal(stoppedEvents.length, 1);
    assert.deepEqual(monitoring.calls.map(call => call[0]), ['monitoring.start', 'monitoring.stop']);
    assert.deepEqual(input.calls.map(call => call[0]), ['source.open']);
    assert.equal(snapshot.sessions.some(session => session.state === 'stopped'), true);
});

test('audio-monitoring reports no provider unavailable degraded denied failed user action and reload boundaries', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    const degradedEvents = captureEvents(window, 'audio-monitoring:monitoring-degraded');
    const deniedEvents = captureEvents(window, 'audio-monitoring:monitoring-denied');
    const unavailableEvents = captureEvents(window, 'audio-monitoring:monitoring-unavailable');
    const failedEvents = captureEvents(window, 'audio-monitoring:monitoring-failed');
    await installInput(api);

    const noProvider = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { requesterId: 'user', authorization: 'user-action' } });
    const unavailableProvider = await installMonitoring(api, { providerId: 'unavailable_monitor', logicalMonitoringKey: 'unavailable:main', availability: 'unavailable', operations: ['monitoring.start'] });
    const unavailable = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: unavailableProvider.provider.providerId, requesterId: 'user', authorization: 'user-action' } });
    await api.dispatch({ capability: 'audio-monitoring', command: 'unregister-provider', source: 'test', payload: { providerId: unavailableProvider.provider.providerId } });

    const degradedProvider = await installMonitoring(api, { providerId: 'degraded_monitor', logicalMonitoringKey: 'degraded:main', startResult: { outcome: 'degraded', status: 'degraded', reason: 'high latency', summary: { latencySummary: { bucket: 'high' } } } });
    const degraded = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: degradedProvider.provider.providerId, requesterId: 'user', authorization: 'user-action' } });
    await api.dispatch({ capability: 'audio-monitoring', command: 'unregister-provider', source: 'test', payload: { providerId: degradedProvider.provider.providerId } });

    const deniedProvider = await installMonitoring(api, { providerId: 'denied_monitor', logicalMonitoringKey: 'denied:main', startResult: { outcome: 'denied', status: 'denied', reason: 'permission denied' } });
    const denied = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: deniedProvider.provider.providerId, requesterId: 'user', authorization: 'user-action' } });
    await api.dispatch({ capability: 'audio-monitoring', command: 'unregister-provider', source: 'test', payload: { providerId: deniedProvider.provider.providerId } });

    const failedProvider = await installMonitoring(api, { providerId: 'failed_monitor', logicalMonitoringKey: 'failed:main', operationHandlers: { 'monitoring.start': () => { throw new Error('boom'); } } });
    const failed = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: failedProvider.provider.providerId, requesterId: 'user', authorization: 'user-action' } });
    const background = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'note_detect', payload: { providerId: failedProvider.provider.providerId, requesterId: 'note_detect', authorization: 'background' } });
    const activeProvider = await installMonitoring(api, { providerId: 'active_monitor', logicalMonitoringKey: 'active:main' });
    const activeBeforeSwitch = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: activeProvider.provider.providerId, requesterId: 'user', authorization: 'user-action' } });

    assert.equal(noProvider.outcome, 'no-owner');
    assert.equal(unavailable.outcome, 'unavailable');
    assert.equal(degraded.outcome, 'degraded');
    assert.equal(denied.outcome, 'denied');
    assert.equal(failed.outcome, 'failed');
    assert.equal(background.outcome, 'user-action-required');
    assert.equal(degradedEvents.length >= 1, true);
    assert.equal(deniedEvents.length >= 2, true);
    assert.equal(unavailableEvents.length >= 1, true);
    assert.equal(failedEvents.length >= 1, true);
    assert.equal(activeBeforeSwitch.outcome, 'handled');

    window.slopsmith.audioSession.startSession({ sessionId: 'main:next-song' });
    const afterSongSwitch = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];
    assert.equal(afterSongSwitch.sessions.some(session => session.state === 'active'), true);

    const restoredWindow = loadAudioSession({ storage: storageEntries(window) });
    const restored = restoredWindow.slopsmith.audioSession.snapshot().domains['audio-monitoring'];
    assert.equal(restored.sessions.length, 0);
});

test('audio-monitoring provider registration is idempotent and selected provider is deterministic', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    await installInput(api);
    const legacy = await installMonitoring(api, { providerId: 'legacy_monitor', logicalMonitoringKey: 'shared:monitor', sourceMode: 'compatibility', compatibilitySource: 'legacy.monitor' });
    const native = await installMonitoring(api, { providerId: 'native_monitor', logicalMonitoringKey: 'shared:monitor', sourceMode: 'native', safeLabel: 'Native Monitor' });
    await api.dispatch({ capability: 'audio-monitoring', command: 'register-provider', source: 'native_monitor', payload: { ...native.provider, availability: 'pending' } });

    const listed = await api.dispatch({ capability: 'audio-monitoring', command: 'list-providers', source: 'test' });
    const snapshot = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];
    assert.equal(listed.payload.providers.length, 1);
    assert.equal(listed.payload.providers[0].providerId, 'native_monitor');
    assert.equal(snapshot.providers.some(provider => provider.providerId === 'legacy_monitor' && provider.supersededBy), true);

    await installMonitoring(api, { providerId: 'browser_monitor', logicalMonitoringKey: 'browser:monitor' });
    const selectionRequired = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { requesterId: 'user', authorization: 'user-action' } });
    assert.equal(selectionRequired.outcome, 'provider-selection-required');

    const selected = await api.dispatch({ capability: 'audio-monitoring', command: 'select-provider', source: 'user', payload: { providerId: 'native_monitor' } });
    assert.equal(selected.outcome, 'handled');
    assert.equal(selected.payload.logicalMonitoringKey, 'shared:monitor');
    assert.equal(legacy.calls.length, 0);
});

test('audio-monitoring shares compatible sessions and stops provider after final requester', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    await installInput(api);
    const monitoring = await installMonitoring(api);

    const first = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    const second = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'note_detect', payload: { requesterId: 'note_detect', authorization: 'background', requiredChannelShape: 'mono' } });
    const stopFirst = await api.dispatch({ capability: 'audio-monitoring', command: 'stop', source: 'user', payload: { requesterId: 'user', monitoringId: first.payload.monitoringId } });
    const stopSecond = await api.dispatch({ capability: 'audio-monitoring', command: 'stop', source: 'note_detect', payload: { requesterId: 'note_detect', monitoringId: second.payload.monitoringId } });

    assert.equal(first.outcome, 'handled');
    assert.equal(second.outcome, 'handled');
    assert.equal(first.payload.monitoringId, second.payload.monitoringId);
    assert.equal(stopFirst.payload.state, 'active');
    assert.equal(stopSecond.outcome, 'stopped');
    assert.deepEqual(monitoring.calls.map(call => call[0]), ['monitoring.start', 'monitoring.stop']);

    const activeAgain = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    await api.dispatch({ capability: 'audio-monitoring', command: 'unregister-provider', source: 'system', payload: { providerId: monitoring.provider.providerId } });
    const afterDisappear = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];
    assert.equal(activeAgain.outcome, 'handled');
    assert.equal(afterDisappear.sessions.some(session => session.state === 'orphaned'), true);
});

test('audio-monitoring direct monitor preference is user authoritative', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    await installInput(api);
    const monitoring = await installMonitoring(api, { directMonitor: { state: 'muted', control: 'supported', preference: 'muted', applied: true } });

    const changed = await api.dispatch({ capability: 'audio-monitoring', command: 'set-direct-monitor', source: 'user', payload: { state: 'unmuted' } });
    const startConflict = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'note_detect', payload: { requesterId: 'note_detect', authorization: 'user-action', directMonitorRequirement: 'muted', requiredChannelShape: 'mono' } });
    const snapshot = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];

    assert.equal(changed.outcome, 'handled');
    assert.equal(startConflict.outcome, 'degraded');
    assert.equal(startConflict.payload.directMonitor.preference, 'unmuted');
    assert.equal(snapshot.directMonitor.preference, 'unmuted');
    assert.equal(snapshot.sessions.at(-1).requesters[0].status, 'degraded');
    assert.equal(monitoring.calls.some(call => call[0] === 'monitoring.set-direct-monitor'), false);
});

test('audio-monitoring direct monitor unsupported control remains diagnosable', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    const changedEvents = captureEvents(window, 'audio-monitoring:direct-monitor-changed');
    await installInput(api);
    await installMonitoring(api, { providerId: 'noctl_monitor', logicalMonitoringKey: 'noctl:monitor', operations: ['monitoring.start', 'monitoring.stop'] });

    const active = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: 'noctl_monitor', requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    const changed = await api.dispatch({ capability: 'audio-monitoring', command: 'set-direct-monitor', source: 'user', payload: { state: 'unmuted' } });
    const snapshot = window.slopsmith.audioSession.snapshot().domains['audio-monitoring'];

    assert.equal(active.outcome, 'handled');
    assert.equal(changed.outcome, 'unsupported-command');
    assert.equal(changed.payload.directMonitor.preference, 'unmuted');
    assert.equal(snapshot.sessions.at(-1).directMonitor.control, 'unsupported');
    assert.equal(changedEvents.length, 1);
});

test('audio-monitoring distinguishes failure outcomes and prompt-free status inspection', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    const input = await installInput(api, { channelSummary: { channelCount: 1, channelShape: 'mono', supports: ['mono'] } });
    const monitoring = await installMonitoring(api);

    const inspect = await api.dispatch({ capability: 'audio-monitoring', command: 'inspect', source: 'support', payload: { includeStatus: true } });
    const unsupportedCommand = await api.dispatch({ capability: 'audio-monitoring', command: 'not-real', source: 'support' });
    const unsupportedProvider = await installMonitoring(api, { providerId: 'unsupported_monitor', logicalMonitoringKey: 'unsupported:main', operations: ['monitoring.status'] });
    const unsupported = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: unsupportedProvider.provider.providerId, requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    const incompatible = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: monitoring.provider.providerId, requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'stereo' } });
    const badVersion = await api.dispatch({ capability: 'audio-monitoring', command: 'register-provider', source: 'bad', payload: { providerId: 'bad-monitor', version: 2 } });
    const missingStop = await api.dispatch({ capability: 'audio-monitoring', command: 'stop', source: 'support', payload: { monitoringId: 'missing-monitor' } });
    const timeoutProvider = await installMonitoring(api, { providerId: 'timeout_monitor', logicalMonitoringKey: 'timeout:main', operationHandlers: { 'monitoring.start': () => new Promise(resolve => setTimeout(() => resolve({ outcome: 'handled' }), 2100)) } });
    const timedOut = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: timeoutProvider.provider.providerId, requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });
    const malformedProvider = await installMonitoring(api, { providerId: 'malformed_monitor', logicalMonitoringKey: 'malformed:main', operationHandlers: { 'monitoring.start': () => 'not-object' } });
    const malformed = await api.dispatch({ capability: 'audio-monitoring', command: 'start', source: 'user', payload: { providerId: malformedProvider.provider.providerId, requesterId: 'user', authorization: 'user-action', requiredChannelShape: 'mono' } });

    assert.equal(inspect.outcome, 'handled');
    assert.equal(unsupportedCommand.outcome, 'unsupported-command');
    assert.equal(unsupported.outcome, 'unsupported-command');
    assert.equal(incompatible.outcome, 'incompatible');
    assert.equal(badVersion.outcome, 'incompatible-version');
    assert.equal(missingStop.outcome, 'no-handler');
    assert.equal(timedOut.outcome, 'failed');
    assert.match(timedOut.reason, /timed out/i);
    assert.equal(malformed.outcome, 'handled');
    assert.deepEqual(input.calls.map(call => call[0]), ['source.open']);
    assert.equal(monitoring.calls.some(call => call[0] === 'monitoring.status'), true);
    assert.equal(monitoring.calls.some(call => call[0] === 'monitoring.start'), false);

    const outcomes = window.slopsmith.audioSession.snapshot().recentOutcomes.filter(entry => entry.domain === 'audio-monitoring');
    for (const outcome of ['handled', 'unsupported-command', 'incompatible', 'incompatible-version', 'no-handler']) {
        assert.equal(outcomes.some(entry => entry.outcome === outcome), true, `missing outcome ${outcome}`);
    }
});

test('audio-session diagnostics remain bounded during frequent input monitoring updates', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;
    const started = Date.now();
    for (let index = 0; index < 80; index += 1) {
        await api.dispatch({ capability: 'audio-input', command: 'register-source', source: 'bench', payload: { sourceId: `source-${index}`, logicalSourceKey: `bench:source:${index}`, providerId: 'bench', safeLabel: `/Users/example/private-${index}`, channelSummary: { channelCount: 1, channelShape: 'mono', supports: ['mono'] }, operations: ['source.open'], operationHandlers: { 'source.open': () => ({ outcome: 'handled' }) } } });
        await api.dispatch({ capability: 'audio-monitoring', command: 'register-provider', source: 'bench', payload: { providerId: `monitor-${index}`, logicalMonitoringKey: `bench:monitor:${index}`, operations: ['monitoring.start'], operationHandlers: { 'monitoring.start': () => ({ outcome: 'handled', status: 'active' }) } } });
    }
    const elapsed = Date.now() - started;
    const snapshot = window.slopsmith.audioSession.snapshot();
    const encoded = JSON.stringify(snapshot);
    assert.equal(snapshot.recentOutcomes.length <= 100, true);
    assert.equal(encoded.length < 96 * 1024, true);
    assert.equal(encoded.includes('/Users/example'), false);
    assert.equal(elapsed < 250, true);
});
