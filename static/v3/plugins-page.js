/*
 * fee[dB]ack v0.3.0 — Plugins page (#v3-plugins).
 *
 * Renders the enriched /api/plugins (capabilities, runtime_domains,
 * capability_validation_warnings, capability_unsupported_versions,
 * compatibility_shims, status + legacy nav/type/has_*). No new backend. The
 * bundled Capability Inspector already visualizes the live capability graph —
 * we surface a deep-link to it rather than rebuilding it (design/05).
 */
(function () {
    'use strict';
    const sm = window.slopsmith;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    let filter = 'all'; // all | bundled | visualization

    const plugIcon =
        '<svg class="w-6 h-6 text-fb-primary" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">' +
        '<path stroke-linecap="round" stroke-linejoin="round" d="M9 7V3m6 4V3M7 7h10v4a5 5 0 01-10 0V7zm5 9v5"/></svg>';

    function statusPill(p) {
        const s = p.status || 'ready';
        if (s === 'failed') return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fb-low/20 text-fb-low">Failed</span>';
        if (s === 'installing') return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fb-mid/20 text-fb-mid">Installing</span>';
        return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fb-good/20 text-fb-good">Ready</span>';
    }

    function capBadges(p) {
        const out = [];
        const caps = p.capabilities && Object.keys(p.capabilities).length;
        if (caps) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-fb-primary/15 text-fb-primary" title="declared capability domains">' + caps + ' cap' + (caps === 1 ? '' : 's') + '</span>');
        const warn = (p.capability_validation_warnings || []).length;
        if (warn) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-fb-mid/20 text-fb-mid" title="capability validation warnings">⚠ ' + warn + '</span>');
        const unsup = (p.capability_unsupported_versions || []).length;
        if (unsup) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-fb-low/20 text-fb-low" title="unsupported capability versions">⛔ ' + unsup + '</span>');
        const hits = (p.compatibility_shims || []).filter((s) => s && s.hitCount > 0).length;
        if (hits) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-gray-700 text-fb-textDim" title="legacy compatibility shims hit">shim ' + hits + '</span>');
        if (p.bundled) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-gray-700 text-fb-textDim">bundled</span>');
        if (p.type) out.push('<span class="text-[10px] px-1.5 py-0.5 rounded bg-gray-700 text-fb-textDim">' + esc(p.type) + '</span>');
        return out.join(' ');
    }

    function openable(p) {
        // A plugin is openable if it injects a #plugin-<id> screen (nav screen
        // or a script that builds one). We verify the element at click time.
        return !!(p.nav || p.has_screen || p.has_script);
    }

    function card(p) {
        const failed = p.status === 'failed';
        return '<div class="bg-fb-card/80 backdrop-blur rounded-xl p-4 border border-fb-border/50 flex flex-col gap-2">' +
            '<div class="flex items-start justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' + plugIcon +
            '<div class="min-w-0"><div class="text-sm font-medium text-fb-text truncate">' + esc(p.name || p.id) + '</div>' +
            '<div class="text-xs text-fb-textDim">v' + esc(p.version || '?') + '</div></div></div>' +
            statusPill(p) + '</div>' +
            (failed && p.error ? '<div class="text-xs text-fb-low break-words">' + esc(p.error) + '</div>' : '') +
            '<div class="flex flex-wrap gap-1">' + capBadges(p) + '</div>' +
            (openable(p) && !failed
                ? '<button data-open="' + esc(p.id) + '" class="mt-1 self-start text-sm text-fb-primary hover:text-fb-primaryHi">Open →</button>'
                : '') +
            '</div>';
    }

    async function render() {
        const root = document.getElementById('v3-plugins');
        if (!root) return;
        let plugins = [];
        try { const r = await fetch('/api/plugins'); if (r.ok) plugins = await r.json(); } catch (e) { /* */ }
        if (!Array.isArray(plugins)) plugins = [];
        const active = plugins.filter((p) => (p.status || 'ready') === 'ready').length;

        let shown = plugins;
        if (filter === 'bundled') shown = plugins.filter((p) => p.bundled);
        else if (filter === 'visualization') shown = plugins.filter((p) => p.type === 'visualization');

        const chip = (key, label) =>
            '<button data-filter="' + key + '" class="px-3 py-1 rounded-full text-xs ' +
            (filter === key ? 'bg-fb-primary text-white' : 'bg-fb-card/60 text-fb-textDim hover:text-fb-text border border-fb-border/50') + '">' + label + '</button>';

        const inspectorPresent = plugins.some((p) => p.id === 'capability_inspector');

        root.innerHTML =
            '<div class="max-w-7xl mx-auto p-6 md:p-8">' +
            '<div class="flex items-center justify-between gap-3 mb-6 flex-wrap">' +
            '<h2 class="text-3xl font-bold text-fb-text">Plugins <span class="text-base font-medium text-fb-good">' + active + ' active</span></h2>' +
            (inspectorPresent
                ? '<button id="v3-open-inspector" class="text-sm bg-fb-card/60 hover:bg-fb-card border border-fb-border/50 text-fb-text px-3 py-1.5 rounded-md">Capability Inspector →</button>'
                : '') +
            '</div>' +
            '<div class="flex gap-2 mb-5">' + chip('all', 'All') + chip('bundled', 'Bundled') + chip('visualization', 'Visualizations') + '</div>' +
            (shown.length
                ? '<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">' + shown.map(card).join('') + '</div>'
                : '<p class="text-fb-textDim text-sm">No plugins in this view.</p>') +
            '</div>';

        root.querySelectorAll('[data-filter]').forEach((b) =>
            b.addEventListener('click', () => { filter = b.getAttribute('data-filter'); render(); }));
        root.querySelectorAll('[data-open]').forEach((b) =>
            b.addEventListener('click', () => openPlugin(b.getAttribute('data-open'))));
        const insp = root.querySelector('#v3-open-inspector');
        if (insp) insp.addEventListener('click', () => openPlugin('capability_inspector'));
    }

    function openPlugin(id) {
        const screenId = 'plugin-' + id;
        if (document.getElementById(screenId) && window.showScreen) window.showScreen(screenId);
        // If the plugin hasn't injected a screen (e.g. a pure visualization or
        // a hidden-nav plugin not yet hydrated), there's nothing to open.
    }

    window.v3PluginsPage = { render: render };
    if (sm && typeof sm.on === 'function') {
        sm.on('screen:changed', (e) => { if (e && e.detail && e.detail.id === 'v3-plugins') render(); });
    }
    function boot() { render(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
