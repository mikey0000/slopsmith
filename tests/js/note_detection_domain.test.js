const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadNoteDetection, dispatch, captureEvents, diagnosticsSnapshot, diagnosticsContributions, makeProvider, registerProvider, startSession } = require('./note_detection_test_harness');

async function registerTwoProviders(window) {
    const first = makeProvider({ providerId: 'provider.one', label: 'One' });
    const second = makeProvider({ providerId: 'provider.two', label: 'Two' });
    await registerProvider(window, first.provider);
    await registerProvider(window, second.provider);
    return { first, second };
}

test('note-detection domain is active and registers the core provider coordinator owner', async () => {
    const window = loadNoteDetection();
    const snapshot = window.slopsmith.capabilities.snapshotDiagnostics();
    const domain = snapshot.pipelines.find(pipeline => pipeline.name === 'note-detection');

    assert.ok(domain);
    assert.equal(domain.review.lifecycle, 'active');
    assert.equal(domain.review.tone, 'clean');
    assert.ok(domain.participants.some(participant => participant.pluginId === 'core.note-detection' && participant.kind === 'provider-coordinator' && participant.safety === 'sensitive'));
    assert.equal(window.slopsmith.noteDetection.version, 1);
    assert.equal(diagnosticsContributions(window)['note-detection'].schema, 'slopsmith.note_detection.diagnostics.v1');
});

test('provider registration updates duplicates and rejects unsafe metadata', async () => {
    const window = loadNoteDetection();
    const registeredEvents = captureEvents(window, 'note-detection:provider-registered');
    const { provider } = makeProvider({ providerId: 'provider.safe', label: 'Safe Provider' });

    const registered = await registerProvider(window, provider);
    const updated = await registerProvider(window, { ...provider, label: 'Updated Provider' });
    const unsafe = await registerProvider(window, { providerId: 'provider.unsafe', label: 'Unsafe', rawAudioBuffer: [1, 2, 3] });
    const unavailable = await registerProvider(window, { ...makeProvider({ providerId: 'provider.offline', availability: 'unavailable', safeReason: 'Model is offline' }).provider });
    const listed = await dispatch(window, 'list-providers');

    assert.equal(registered.status, 'applied');
    assert.equal(updated.status, 'applied');
    assert.equal(unsafe.status, 'validation-failed');
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(listed.payload.providers.filter(item => item.providerId === 'provider.safe').length, 1);
    assert.equal(listed.payload.providers.find(item => item.providerId === 'provider.safe').label, 'Updated Provider');
    assert.equal(registeredEvents.length >= 2, true);
    assert.doesNotMatch(JSON.stringify(diagnosticsSnapshot(window)), /rawAudioBuffer|\[1,2,3\]/);
});

test('provider selection handles no provider auto-selection explicit selection and selection-required', async () => {
    const noneWindow = loadNoteDetection();
    const none = await startSession(noneWindow);
    assert.equal(none.status, 'no-owner');

    const oneWindow = loadNoteDetection();
    const one = makeProvider({ providerId: 'provider.auto' });
    await registerProvider(oneWindow, one.provider);
    const auto = await startSession(oneWindow);
    assert.equal(auto.status, 'applied');
    assert.equal(auto.payload.session.providerId, 'provider.auto');

    const multiWindow = loadNoteDetection();
    const { first } = await registerTwoProviders(multiWindow);
    const required = await startSession(multiWindow);
    assert.equal(required.status, 'provider-selection-required');
    const selected = await dispatch(multiWindow, 'select-provider', { providerId: first.provider.providerId, requester: 'user' });
    assert.equal(selected.status, 'applied');
    const started = await startSession(multiWindow);
    assert.equal(started.status, 'applied');
    assert.equal(started.payload.session.providerId, first.provider.providerId);
});

test('prompt-free inspect list and select do not start providers or open audio input', async () => {
    const window = loadNoteDetection({ audioSession: true });
    const provider = makeProvider({ inputRequirements: { channelShape: 'mono', sourceKind: 'instrument' } });
    const sourceCalls = [];
    await window.slopsmith.capabilities.dispatch({
        capability: 'audio-input',
        command: 'register-source',
        source: 'input-test',
        payload: {
            sourceId: 'source-1',
            logicalSourceKey: 'input:primary',
            providerId: 'input_provider',
            kind: 'instrument',
            safeLabel: 'Input',
            channelSummary: { channelShape: 'mono', supports: ['mono'] },
            operations: ['source.open', 'source.close'],
            operationHandlers: {
                'source.open': request => { sourceCalls.push(['source.open', request]); return { outcome: 'handled', status: 'open' }; },
                'source.close': request => { sourceCalls.push(['source.close', request]); return { outcome: 'handled', status: 'closed' }; },
            },
        },
    });
    await registerProvider(window, provider.provider);
    await dispatch(window, 'inspect');
    await dispatch(window, 'list-providers');
    await dispatch(window, 'select-provider', { providerId: provider.provider.providerId });

    assert.deepEqual(provider.calls, []);
    assert.deepEqual(sourceCalls, []);
});

test('authorized start propagates audio-input authorization and normalizes live judgments within one frame', async () => {
    const window = loadNoteDetection({ audioSession: true, fakeClock: true });
    const provider = makeProvider({ inputRequirements: { channelShape: 'mono', sourceKind: 'instrument' } });
    const inputCalls = [];
    await window.slopsmith.capabilities.dispatch({
        capability: 'audio-input',
        command: 'register-source',
        source: 'input-test',
        payload: {
            sourceId: 'source-1',
            logicalSourceKey: 'input:primary',
            providerId: 'input_provider',
            kind: 'instrument',
            safeLabel: 'Input',
            channelSummary: { channelShape: 'mono', supports: ['mono'] },
            operations: ['source.open', 'source.close'],
            operationHandlers: {
                'source.open': request => { inputCalls.push(request); return { outcome: 'handled', status: 'open', openSessionId: 'open-1', channelShape: 'mono' }; },
                'source.close': () => ({ outcome: 'handled', status: 'closed' }),
            },
        },
    });
    await window.slopsmith.capabilities.dispatch({ capability: 'audio-input', command: 'select-source', source: 'user', payload: { logicalSourceKey: 'input:primary' } });
    await registerProvider(window, provider.provider);
    const originalDispatch = window.slopsmith.capabilities.dispatch;
    const audioInputDispatches = [];
    window.slopsmith.capabilities.dispatch = request => {
        if (request && request.capability === 'audio-input' && request.command === 'open-source') audioInputDispatches.push(request);
        return originalDispatch.call(window.slopsmith.capabilities, request);
    };

    const noAuth = await startSession(window, { authorization: 'background' });
    assert.equal(noAuth.status, 'user-action-required');
    assert.equal(provider.calls.length, 0);
    assert.equal(inputCalls.length, 0);

    const started = await startSession(window);
    assert.equal(started.status, 'applied');
    assert.equal(started.payload.withinStartBudget, true);
    assert.equal(audioInputDispatches[0].payload.authorization, 'user-action');
    assert.equal(inputCalls[0].purpose, 'note-detection');
    assert.equal(provider.calls[0][0], 'detection.start');

    const judgmentEvents = captureEvents(window, 'note-detection:judgment');
    const judged = await dispatch(window, 'record-judgment', {
        sessionId: started.payload.session.sessionId,
        providerId: provider.provider.providerId,
        judgment: { chartTime: 12.5, s: 2, f: 5, state: 'hit', confidence: 0.91, timingErrorMs: -8, observedAtMs: 0 },
    });
    assert.equal(judged.status, 'applied');
    assert.equal(judged.payload.withinVisualFrame, true);
    assert.equal(judged.payload.judgment.noteRef, '12.5_2_5');
    assert.equal(judgmentEvents.length, 1);
    assert.equal(diagnosticsSnapshot(window).aggregateJudgments.totals.hit, 1);
});

test('background requester can attach to already-open compatible session without opening input', async () => {
    const window = loadNoteDetection({ audioSession: true });
    const provider = makeProvider({ inputRequirements: { channelShape: 'mono', sourceKind: 'instrument' } });
    const inputCalls = [];
    await window.slopsmith.capabilities.dispatch({
        capability: 'audio-input',
        command: 'register-source',
        source: 'input-test',
        payload: {
            sourceId: 'source-1',
            logicalSourceKey: 'input:primary',
            providerId: 'input_provider',
            kind: 'instrument',
            safeLabel: 'Input',
            channelSummary: { channelShape: 'mono', supports: ['mono'] },
            operations: ['source.open', 'source.close'],
            operationHandlers: {
                'source.open': request => { inputCalls.push(['source.open', request]); return { outcome: 'handled', status: 'open', openSessionId: 'open-1', channelShape: 'mono' }; },
                'source.close': request => { inputCalls.push(['source.close', request]); return { outcome: 'handled', status: 'closed' }; },
            },
        },
    });
    await window.slopsmith.capabilities.dispatch({ capability: 'audio-input', command: 'select-source', source: 'user', payload: { logicalSourceKey: 'input:primary' } });
    const opened = await window.slopsmith.capabilities.dispatch({ capability: 'audio-input', command: 'open-source', source: 'user', payload: { requesterId: 'existing', requiredChannelShape: 'mono' }, timeoutMs: 2100 });
    assert.equal(opened.status, 'applied');
    inputCalls.length = 0;
    await registerProvider(window, provider.provider);

    const started = await startSession(window, { authorization: 'background' });
    assert.equal(started.status, 'applied');
    assert.equal(started.payload.session.inputBinding.channelShape, 'mono');
    assert.deepEqual(inputCalls, []);
});

test('consumer lifecycle shares sessions, degrades unsupported detail, auto-stops final detach, and rejects stale judgments', async () => {
    const window = loadNoteDetection();
    const provider = makeProvider({ supportedJudgmentTypes: ['hit', 'miss'] });
    const stoppedEvents = captureEvents(window, 'note-detection:stopped');
    await registerProvider(window, provider.provider);
    const started = await startSession(window, { requestedJudgmentTypes: ['hit', 'active', 'confidence'] });
    const sessionId = started.payload.session.sessionId;
    assert.match(started.payload.consumer.safeReason, /Unsupported judgment detail/);

    const attached = await dispatch(window, 'attach-consumer', { sessionId, consumer: { consumerId: 'hud', kind: 'renderer', requestedJudgmentTypes: ['hit'] } });
    assert.equal(attached.status, 'applied');
    assert.equal(diagnosticsSnapshot(window).consumers.length, 2);

    const detachedOne = await dispatch(window, 'detach-consumer', { sessionId, consumerId: 'hud' });
    assert.equal(detachedOne.status, 'applied');
    assert.equal(diagnosticsSnapshot(window).currentSession.state, 'active');

    const detachedFinal = await dispatch(window, 'detach-consumer', { sessionId, consumerId: 'practice_overlay.main' });
    assert.equal(detachedFinal.status, 'stopped');
    assert.equal(stoppedEvents.length, 1);
    assert.equal(provider.calls.some(call => call[0] === 'detection.stop'), true);

    const stale = await dispatch(window, 'record-judgment', { sessionId, providerId: provider.provider.providerId, judgment: { noteRef: 'n1', state: 'hit' } });
    assert.equal(stale.status, 'stale');
});
