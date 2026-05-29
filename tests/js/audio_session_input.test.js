const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAudioSession } = require('./audio_session_test_harness');

test('audio-input registration selection and snapshots pseudonymize source identity', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;

    const registered = await api.dispatch({
        capability: 'audio-input',
        command: 'register-source',
        source: 'note_detect',
        payload: { sourceId: 'device-raw-id-123', providerId: 'note_detect', label: 'Scarlett 2i2 Serial 9876', kind: 'instrument', channelCount: 2 },
    });
    const selected = await api.dispatch({ capability: 'audio-input', command: 'select-source', source: 'note_detect', payload: { sourceId: 'device-raw-id-123' } });
    const missing = await api.dispatch({ capability: 'audio-input', command: 'select-source', source: 'note_detect', payload: { sourceId: 'missing-device' } });

    assert.equal(registered.status, 'applied');
    assert.equal(selected.status, 'applied');
    assert.equal(missing.outcome, 'degraded');
    assert.match(registered.payload.sourceId, /^source-\d+$/);
    assert.match(selected.payload.sourceId, /^source-\d+$/);

    const encoded = JSON.stringify(window.slopsmith.audioSession.snapshot().domains['audio-input']);
    assert.equal(encoded.includes('device-raw-id-123'), false);
    assert.equal(encoded.includes('Scarlett'), false);
});

test('audio-input rejects incompatible and invalid source registrations', async () => {
    const window = loadAudioSession();
    const api = window.slopsmith.capabilities;

    const incompatible = await api.dispatch({ capability: 'audio-input', command: 'register-source', source: 'test', payload: { sourceId: 'mic', version: 99 } });
    const invalid = await api.dispatch({ capability: 'audio-input', command: 'register-source', source: 'test', payload: { providerId: 'test' } });

    assert.equal(incompatible.outcome, 'incompatible-version');
    assert.equal(invalid.outcome, 'failed');
});