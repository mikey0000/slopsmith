/*
 * fee[dB]ack v0.3.0 — topbar Tuner + Instrument badges.
 *
 * Instrument badge: guitar/bass + string count + tuning + reference pitch,
 * persisted via /api/settings; emits `instrument:changed` so note_detect (when
 * installed) re-tunes its scoring tables. Tuner badge: idle until the user
 * enables the mic (explicit gesture), then a lightweight YIN readout
 * (static/v3/tuner-core.js) with a cents needle; clicking opens the full tuner
 * plugin (slopsmith-plugin-tuner) when installed.
 *
 * Mic uses getUserMedia directly (the universal baseline). The audio-input
 * capability domain is the "proper" path when a native input provider exists,
 * but the plain web app registers no provider, so a self-contained gesture-
 * gated capture is correct here (design/05 — degrade gracefully). Nothing
 * sensitive (device labels/streams) is persisted or surfaced.
 */
(function () {
    'use strict';
    const sm = window.slopsmith;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const STRING_COUNTS = { guitar: [6, 7, 8], bass: [4, 5] };
    const TUNINGS = {
        guitar: ['E Standard', 'Eb Standard', 'Drop D', 'D Standard', 'Drop C', 'Open G', 'Open D'],
        bass: ['E Standard', 'Eb Standard', 'Drop D', 'D Standard'],
    };

    let settings = { instrument: 'guitar', string_count: 6, tuning: 'E Standard', reference_pitch: 440 };

    async function loadSettings() {
        try {
            const r = await fetch('/api/settings');
            if (r.ok) {
                const s = await r.json();
                settings = {
                    instrument: s.instrument === 'bass' ? 'bass' : 'guitar',
                    string_count: Number(s.string_count) || (s.instrument === 'bass' ? 4 : 6),
                    tuning: typeof s.tuning === 'string' && s.tuning ? s.tuning : 'E Standard',
                    reference_pitch: Number(s.reference_pitch) || 440,
                };
            }
        } catch (e) { /* settings endpoint always present, but degrade anyway */ }
    }

    async function saveSettings(patch) {
        Object.assign(settings, patch);
        try {
            await fetch('/api/settings', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
            });
        } catch (e) { /* non-fatal */ }
        if (sm && sm.emit) sm.emit('instrument:changed', {
            instrument: settings.instrument, stringCount: settings.string_count, tuning: settings.tuning,
        });
    }

    // ── Instrument badge ──────────────────────────────────────────────────--
    function renderInstrument() {
        const host = document.getElementById('v3-badge-instrument');
        if (!host) return;
        const icon = settings.instrument === 'bass' ? '🎸' : '🎸';
        host.innerHTML =
            '<div class="relative">' +
            '<button type="button" data-inst-toggle class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-fb-card/60 hover:bg-fb-card border border-fb-border/50 text-xs text-fb-text transition-colors" title="Instrument">' +
            '<span>' + icon + '</span><span class="hidden sm:inline">' + settings.string_count + '-str · ' + esc(settings.tuning) + '</span>' +
            '<svg class="w-3 h-3 text-fb-textDim" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M6 9l6 6 6-6"/></svg></button>' +
            '<div data-inst-menu class="hidden absolute right-0 mt-2 w-60 bg-fb-card border border-fb-border/50 rounded-xl shadow-xl p-3 z-50 space-y-3">' +
            instRow('Instrument', ['guitar', 'bass'].map((v) =>
                pill('inst', v, v[0].toUpperCase() + v.slice(1), settings.instrument === v)).join('')) +
            instRow('Strings', STRING_COUNTS[settings.instrument].map((v) =>
                pill('strings', v, v + '', settings.string_count === v)).join('')) +
            '<div><div class="text-[10px] uppercase tracking-wider text-fb-textDim mb-1">Tuning</div>' +
            '<select data-inst-tuning class="w-full bg-gray-800/50 border border-gray-700 rounded-md px-2 py-1.5 text-xs text-fb-text outline-none focus:border-fb-primary">' +
            TUNINGS[settings.instrument].map((t) => '<option' + (t === settings.tuning ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></div>' +
            '<div><div class="flex justify-between text-[10px] uppercase tracking-wider text-fb-textDim mb-1"><span>Reference pitch</span><span data-ref-val>' + settings.reference_pitch + ' Hz</span></div>' +
            '<input data-inst-ref type="range" min="430" max="450" step="1" value="' + settings.reference_pitch + '" class="w-full slider-input"></div>' +
            '</div></div>';

        const toggle = host.querySelector('[data-inst-toggle]');
        const menu = host.querySelector('[data-inst-menu]');
        toggle.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); });
        document.addEventListener('click', () => menu.classList.add('hidden'), { once: true });
        menu.addEventListener('click', (e) => e.stopPropagation());

        menu.querySelectorAll('[data-pill="inst"]').forEach((b) => b.addEventListener('click', async () => {
            const v = b.getAttribute('data-val');
            const counts = STRING_COUNTS[v];
            await saveSettings({ instrument: v, string_count: counts.includes(settings.string_count) ? settings.string_count : counts[0] });
            renderInstrument();
            document.getElementById('v3-badge-instrument').querySelector('[data-inst-menu]').classList.remove('hidden');
        }));
        menu.querySelectorAll('[data-pill="strings"]').forEach((b) => b.addEventListener('click', async () => {
            await saveSettings({ string_count: Number(b.getAttribute('data-val')) }); renderInstrument();
            document.getElementById('v3-badge-instrument').querySelector('[data-inst-menu]').classList.remove('hidden');
        }));
        menu.querySelector('[data-inst-tuning]').addEventListener('change', (e) => saveSettings({ tuning: e.target.value }));
        const ref = menu.querySelector('[data-inst-ref]');
        ref.addEventListener('input', (e) => { menu.querySelector('[data-ref-val]').textContent = e.target.value + ' Hz'; });
        ref.addEventListener('change', (e) => saveSettings({ reference_pitch: Number(e.target.value) }));
    }
    function instRow(label, inner) {
        return '<div><div class="text-[10px] uppercase tracking-wider text-fb-textDim mb-1">' + label + '</div><div class="flex flex-wrap gap-1">' + inner + '</div></div>';
    }
    function pill(group, val, label, active) {
        return '<button type="button" data-pill="' + group + '" data-val="' + val + '" class="px-2 py-1 rounded-md text-xs ' +
            (active ? 'bg-fb-primary text-white' : 'bg-gray-800/50 text-fb-textDim hover:text-fb-text') + '">' + esc(label) + '</button>';
    }

    // ── Tuner badge ───────────────────────────────────────────────────────--
    let tuner = { active: false, ctx: null, analyser: null, stream: null, raf: 0, buf: null, last: 0 };
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function renderTunerIdle(label) {
        const host = document.getElementById('v3-badge-tuner');
        if (!host) return;
        host.innerHTML =
            '<button type="button" data-tuner-enable class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-fb-card/60 hover:bg-fb-card border border-fb-border/50 text-xs text-fb-textDim transition-colors" title="' + esc(label || 'Enable tuner') + '">' +
            '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v18M8 6v12M16 6v12M4 9v6M20 9v6"/></svg>' +
            '<span class="hidden sm:inline">' + esc(label || 'Tune') + '</span></button>';
        host.querySelector('[data-tuner-enable]').addEventListener('click', enableTuner);
    }

    function renderTunerActive() {
        const host = document.getElementById('v3-badge-tuner');
        if (!host) return;
        host.innerHTML =
            '<button type="button" data-tuner-open class="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-fb-card/60 hover:bg-fb-card border border-fb-border/50 transition-colors" title="Open full tuner">' +
            '<span data-tuner-note class="text-sm font-bold text-fb-textDim w-7 text-center">–</span>' +
            '<span class="relative w-16 h-1.5 rounded-full bg-black/40 overflow-hidden">' +
            '<span class="absolute top-1/2 left-1/2 w-px h-2 -translate-y-1/2 bg-fb-textDim/60"></span>' +
            '<span data-tuner-needle class="absolute top-1/2 left-1/2 w-1 h-1.5 -translate-y-1/2 -translate-x-1/2 rounded-full bg-fb-textDim"></span></span>' +
            '<span data-tuner-cents class="text-[10px] text-fb-textDim w-8 text-right tabular-nums"></span></button>';
        host.querySelector('[data-tuner-open]').addEventListener('click', openFullTuner);
    }

    async function enableTuner() {
        if (tuner.active) return;
        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { renderTunerIdle('No mic'); return; }
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
            const Ctx = window.AudioContext || window.webkitAudioContext;
            const ctx = new Ctx();
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 4096;
            src.connect(analyser);
            tuner.active = true; tuner.ctx = ctx; tuner.analyser = analyser; tuner.stream = stream;
            tuner.buf = new Float32Array(analyser.fftSize);
            renderTunerActive();
            loop();
        } catch (e) {
            renderTunerIdle('Mic blocked');
        }
    }

    function stopTuner() {
        tuner.active = false;
        if (tuner.raf) cancelAnimationFrame(tuner.raf);
        tuner.raf = 0;
        try { tuner.stream && tuner.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* */ }
        try { tuner.ctx && tuner.ctx.close(); } catch (e) { /* */ }
        tuner.ctx = tuner.analyser = tuner.stream = tuner.buf = null;
    }

    function loop() {
        if (!tuner.active || !tuner.analyser) return;
        const now = (window.performance && performance.now()) || 0;
        // Throttle to ~20 Hz to keep CPU low.
        if (now - tuner.last >= 50) {
            tuner.last = now;
            tuner.analyser.getFloatTimeDomainData(tuner.buf);
            const res = window.tunerCore.yinDetect(tuner.buf, tuner.ctx.sampleRate);
            paint(res);
        }
        tuner.raf = requestAnimationFrame(loop);
    }

    function paint(res) {
        const host = document.getElementById('v3-badge-tuner');
        if (!host) return;
        const noteEl = host.querySelector('[data-tuner-note]');
        const needle = host.querySelector('[data-tuner-needle]');
        const centsEl = host.querySelector('[data-tuner-cents]');
        if (!noteEl) return;
        if (!res.frequency || res.confidence < 0.85) {
            noteEl.textContent = '–'; noteEl.className = 'text-sm font-bold text-fb-textDim w-7 text-center';
            if (centsEl) centsEl.textContent = '';
            if (needle) { needle.style.left = '50%'; needle.className = needle.className.replace(/bg-fb-\w+/, 'bg-fb-textDim'); }
            return;
        }
        const n = window.tunerCore.freqToNote(res.frequency, settings.reference_pitch);
        if (!n) return;
        const inTune = Math.abs(n.cents) <= 5;
        noteEl.textContent = n.name;
        noteEl.className = 'text-sm font-bold w-7 text-center ' + (inTune ? 'text-fb-good' : 'text-fb-text');
        if (centsEl) centsEl.textContent = (n.cents > 0 ? '+' : '') + n.cents + '¢';
        if (needle) {
            const clamped = Math.max(-50, Math.min(50, n.cents));
            needle.style.left = (50 + clamped) + '%';
            if (!reduceMotion) needle.style.transition = 'left 80ms linear';
            needle.className = needle.className.replace(/bg-fb-\w+/, inTune ? 'bg-fb-good' : 'bg-fb-primary');
        }
    }

    function openFullTuner() {
        if (document.getElementById('plugin-tuner') && window.showScreen) { window.showScreen('plugin-tuner'); return; }
        // Tuner plugin not installed — keep the live mini-tuner running.
    }

    // Pause the mic loop when the tab is hidden (save CPU/battery).
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && tuner.raf) { cancelAnimationFrame(tuner.raf); tuner.raf = 0; }
        else if (!document.hidden && tuner.active && !tuner.raf) loop();
    });

    window.v3Badges = { stopTuner: stopTuner, reload: async () => { await loadSettings(); renderInstrument(); } };

    async function boot() {
        await loadSettings();
        renderInstrument();
        renderTunerIdle('Tune');
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
