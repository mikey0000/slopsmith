const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAudioSession, runBrowserScript } = require('./audio_session_test_harness');

function installMixerDom(window) {
    const audio = { volume: 0, src: '', load() {} };
    window.Event = class Event { constructor(type) { this.type = type; } };
    window.document.readyState = 'complete';
    window.document.getElementById = id => {
        if (id === 'audio') return audio;
        if (id === 'btn-mixer') return { setAttribute() {}, focus() {}, contains: () => false };
        if (id === 'mixer-popover') return { innerHTML: '', classList: { add() {}, remove() {} }, contains: () => false, appendChild() {} };
        return null;
    };
    window.document.addEventListener = () => {};
    window.document.removeEventListener = () => {};
    window.document.createElement = () => ({ setAttribute() {}, appendChild() {}, addEventListener() {} });
}

test('Stems master-volume compatibility bridge hit is attributed through audio session', async () => {
    const window = loadAudioSession();
    const calls = [];
    installMixerDom(window);
    window.slopsmith.stems = { setMasterVolume(value) { calls.push(value); } };

    runBrowserScript(window, 'static/audio-mixer.js');
    await window.slopsmith.audio.applySongVolume(50);

    const snapshot = window.slopsmith.audioSession.snapshot();
    assert.deepEqual(calls, [0.5]);
    assert.equal(snapshot.domains.stems.bridges.some(bridge => bridge.bridgeId === 'stems.master-volume'), true);
    assert.equal(window.slopsmith.capabilities.snapshotDiagnostics().compatibilityShims.some(shim => shim.shimId === 'stems.master-volume' && shim.hitCount >= 1), true);
});