/*
 * fee[dB]ack v0.3.0 — app shell (sidebar nav, topbar, routing).
 *
 * Stub. Wired up in prompt 12 (app shell). Keep this file source-served
 * vanilla JS: no framework, no bundler, no build step on the serve path
 * (constitution P-II). New UI state lives in localStorage or a backend
 * endpoint, with localStorage keys prefixed `v3:`.
 */
(function () {
    'use strict';
    // Render the sidebar wordmark through the shared brand helper so every
    // surface stays consistent. The inline HTML in index.html is the no-JS
    // fallback; this is idempotent (re-sets the same markup).
    function paintBrand() {
        if (window.fbBrand) {
            window.fbBrand.renderWordmark(document.getElementById('v3-brand'), { size: 'text-xl' });
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', paintBrand, { once: true });
    } else {
        paintBrand();
    }
})();
