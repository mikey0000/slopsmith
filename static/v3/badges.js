/*
 * fee[dB]ack v0.3.0 — topbar Tuner + Instrument Selector cards.
 *
 * Implements the Google Stitch "Tuner and Instrument Selector Components"
 * (project 2627687099825089475): charcoal rounded cards — a tuner display
 * (vertical heat-gradient meter + active-green segment + big italic note +
 * Hz) and an instrument selector (guitar icon + chevron dropdown), scaled to
 * the header row.
 *
 * Behaviour:
 *  - Clicking the tuner card opens the SAME tuner as the plugin's floating
 *    "Tuner" button (window.tuner.toggle() / #tuner-toggle-btn).
 *  - The instrument selector persists instrument/strings/tuning/reference in
 *    /api/settings, emits `instrument:changed`, AND pushes the selection into
 *    the tuner plugin (POST /api/plugins/tuner/config + window._tunerReloadConfig)
 *    so the tuner auto-switches its tuning.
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
    // Lowest-string note per tuning, for the tuner card's note readout.
    const TUNING_NOTE = {
        'E Standard': 'E', 'Eb Standard': 'Eb', 'Drop D': 'D', 'D Standard': 'D',
        'Drop C': 'C', 'Open G': 'D', 'Open D': 'D',
    };
    // The tuner plugin keys tunings by short names; map ours to those.
    const TUNER_NAME = { 'E Standard': 'Standard' };

    let settings = { instrument: 'guitar', string_count: 6, tuning: 'E Standard', reference_pitch: 440 };

    async function loadSettings() {
        try {
            const r = await fetch('/api/settings');
            if (r.ok) {
                const s = await r.json();
                // Clamp persisted values to valid ranges — config.json could
                // hold out-of-range data (hand-edited or from an import), and the
                // badge/tuner must render consistent state, not a bad number.
                const instrument = s.instrument === 'bass' ? 'bass' : 'guitar';
                const counts = STRING_COUNTS[instrument];
                const sc = Number(s.string_count);
                const tunings = TUNINGS[instrument];
                let ref = Number(s.reference_pitch);
                if (!Number.isFinite(ref)) ref = 440;
                // tuning: a known named tuning is used as-is; a custom
                // offset-array tuning (see /api/settings) is PRESERVED rather
                // than discarded — the named-tuning badge can't label it yet
                // (tracked for P23), and pushToTuner()/renderTuner() guard the
                // non-string case — anything else falls back to the default.
                let tuning;
                if (typeof s.tuning === 'string') tuning = tunings.includes(s.tuning) ? s.tuning : tunings[0];
                else if (Array.isArray(s.tuning)) tuning = s.tuning;
                else tuning = tunings[0];
                settings = {
                    instrument: instrument,
                    string_count: counts.includes(sc) ? sc : counts[0],
                    tuning: tuning,
                    reference_pitch: Math.min(450, Math.max(430, ref)),
                };
            }
        } catch (e) { /* settings endpoint always present */ }
    }

    async function saveSettings(patch) {
        // Only adopt the patch once the server accepts it. /api/settings returns
        // {error: ...} with HTTP 200 on a validation failure, so a rejected
        // patch must NOT mutate local state, emit instrument:changed, or push to
        // the tuner — otherwise the UI/tuner desync from the persisted config.
        let accepted = false;
        try {
            const r = await fetch('/api/settings', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
            });
            if (r.ok) {
                const body = await r.json().catch(() => ({}));
                accepted = !(body && body.error);
            }
        } catch (e) { /* non-fatal — leave settings unchanged */ }
        if (!accepted) return;
        Object.assign(settings, patch);
        if (sm && sm.emit) sm.emit('instrument:changed', {
            instrument: settings.instrument, stringCount: settings.string_count, tuning: settings.tuning,
        });
        pushToTuner();
        renderTuner(); // reflect new tuning on the tuner card
    }

    // Drive the tuner plugin's instrument + tuning from the selection.
    async function pushToTuner() {
        try {
            const lastInstrument = settings.instrument + '-' + settings.string_count; // e.g. guitar-6, bass-4
            // The tuner plugin keys its config by tuning NAME. A custom
            // offset-array tuning has no name, so sync only the instrument and
            // skip lastTuning rather than POST an array the plugin can't parse.
            const body = { lastInstrument };
            if (typeof settings.tuning === 'string') {
                body.lastTuning = TUNER_NAME[settings.tuning] || settings.tuning;
            }
            await fetch('/api/plugins/tuner/config', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (typeof window._tunerReloadConfig === 'function') await window._tunerReloadConfig();
        } catch (e) { /* tuner plugin may be absent */ }
    }

    function openTuner() {
        // Same action as the plugin's floating "Tuner" button.
        if (window.tuner && typeof window.tuner.toggle === 'function') { window.tuner.toggle(); return; }
        const btn = document.getElementById('tuner-toggle-btn');
        if (btn) btn.click();
        // else: tuner plugin not installed — no-op.
    }

    // ── Tuner card (Stitch LeftTunerComponent) ────────────────────────────--
    function renderTuner() {
        const host = document.getElementById('v3-badge-tuner');
        if (!host) return;
        const note = TUNING_NOTE[settings.tuning] || 'E';
        const hz = Math.round(settings.reference_pitch || 440);
        // Vertical heat meter (orange→green→orange), middle segment is the
        // active/in-tune glow. Scaled down for the header row.
        const seg = (cls) => '<div class="w-5 h-[3px] rounded-full ' + cls + '"></div>';
        // Stitch's 10-segment heat meter (orange edges → green centre); the
        // middle segment is the active/in-tune glow.
        const meter =
            seg('bg-orange-900') + seg('bg-orange-800') + seg('bg-yellow-900') + seg('bg-yellow-700') +
            seg('bg-emerald-500 shadow-[0_0_8px_1px_rgba(74,222,128,0.8)]') +
            seg('bg-emerald-800') + seg('bg-emerald-900') + seg('bg-yellow-900') + seg('bg-orange-900') + seg('bg-orange-950');
        host.innerHTML =
            '<button type="button" data-open-tuner title="Open tuner" ' +
            'class="bg-[#333130] rounded-2xl h-[92px] px-4 flex items-center gap-3 hover:ring-1 hover:ring-fb-primary/40 transition">' +
            '<div class="flex flex-col gap-[3px] items-center justify-center">' + meter + '</div>' +
            '<div class="text-white text-center leading-none">' +
            '<div class="text-2xl font-black italic tracking-tighter leading-none">' + esc(note) + '</div>' +
            '<div class="text-[9px] text-gray-400 mt-0.5 tracking-wider">' + hz + 'hz</div>' +
            '</div></button>';
        host.querySelector('[data-open-tuner]').addEventListener('click', openTuner);
    }

    // ── Instrument selector card (Stitch RightInstrumentSelector) ──────────--
    const guitarIcon =
        '<svg class="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M21.66 3.34a1.2 1.2 0 0 0-1.7 0l-2.1 2.1-.7-.7a1 1 0 0 0-1.42 1.42l.3.3-6.06 6.05a4.5 4.5 0 1 0 1.42 1.42l6.05-6.06.3.3a1 1 0 0 0 1.42-1.42l-.7-.7 2.1-2.1a1.2 1.2 0 0 0 0-1.7zM7 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>';

    // Instrument-menu open/close helpers keyed by id (NOT a captured element),
    // so they survive renderInstrument() replacing the menu node. closeInstMenu
    // is a stable named handler so it can be registered/removed across opens.
    function liveInstMenu() {
        const host = document.getElementById('v3-badge-instrument');
        return host ? host.querySelector('[data-inst-menu]') : null;
    }
    function closeInstMenu() { const m = liveInstMenu(); if (m) m.classList.add('hidden'); }
    function openInstMenu() {
        const m = liveInstMenu();
        if (!m) return;
        m.classList.remove('hidden');
        // (Re)register the outside-click closer for whatever the CURRENT menu
        // node is — dedupe first so repeated opens don't stack listeners.
        document.removeEventListener('click', closeInstMenu);
        document.addEventListener('click', closeInstMenu, { once: true });
    }

    function renderInstrument() {
        const host = document.getElementById('v3-badge-instrument');
        if (!host) return;
        host.innerHTML =
            '<div class="relative">' +
            '<button type="button" data-inst-toggle title="Instrument: ' + esc(settings.string_count + '-str ' + settings.tuning) + '" ' +
            'class="bg-[#333130] rounded-2xl h-[92px] w-16 flex flex-col items-center justify-center gap-2 hover:ring-1 hover:ring-fb-primary/40 transition">' +
            guitarIcon +
            '<svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5"/></svg>' +
            '</button>' +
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
        // Open/close via the id-based helpers so the outside-click closer always
        // targets the live menu (renderInstrument may replace this node) and is
        // only armed while the menu is actually open.
        toggle.addEventListener('click', (e) => {
            e.stopPropagation();
            if (menu.classList.contains('hidden')) openInstMenu();
            else { closeInstMenu(); document.removeEventListener('click', closeInstMenu); }
        });
        menu.addEventListener('click', (e) => e.stopPropagation());
        // After a settings change re-renders the menu, re-open the NEW node and
        // re-arm its outside-click closer (openInstMenu re-queries by id).
        const keepOpen = openInstMenu;
        menu.querySelectorAll('[data-pill="inst"]').forEach((b) => b.addEventListener('click', async () => {
            const v = b.getAttribute('data-val');
            const counts = STRING_COUNTS[v];
            // Clamp string_count AND tuning to ones valid for the new
            // instrument, so switching can't persist (and push to the tuner) an
            // unsupported instrument+tuning combo.
            const tunings = TUNINGS[v] || [];
            await saveSettings({
                instrument: v,
                string_count: counts.includes(settings.string_count) ? settings.string_count : counts[0],
                tuning: tunings.includes(settings.tuning) ? settings.tuning : (tunings[0] || settings.tuning),
            });
            renderInstrument(); keepOpen();
        }));
        menu.querySelectorAll('[data-pill="strings"]').forEach((b) => b.addEventListener('click', async () => {
            await saveSettings({ string_count: Number(b.getAttribute('data-val')) }); renderInstrument(); keepOpen();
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

    window.v3Badges = { reload: async () => { await loadSettings(); renderInstrument(); renderTuner(); } };

    async function boot() {
        await loadSettings();
        renderInstrument();
        renderTuner();
        pushToTuner(); // sync the tuner to the persisted selection on load
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
