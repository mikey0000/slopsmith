/*
 * fee[dB]ack v0.3.0 — player profile: first-run onboarding overlay, the topbar
 * profile badge, and the #v3-profile screen.
 *
 * Vanilla JS (constitution P-II). Reads /api/profile + /api/profile/progress
 * (one call for the whole badge). Degrades gracefully when stats endpoints
 * (prompt 14) aren't present yet. window.v3Onboarding is defined synchronously
 * so the shell boot (shell.js) can call it regardless of script order.
 */
(function () {
    'use strict';

    let _profile = null;     // {display_name, avatar_url, player_hash, onboarded}
    let _progress = null;    // {level, xp, xp_in_level, xp_to_next, current_streak, best_streak}

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function avatarImg(url, sizeCls, shape) {
        shape = shape || 'rounded-full';
        if (url) {
            return '<img src="' + esc(url) + '" alt="" class="' + sizeCls + ' ' + shape +
                ' object-cover bg-fb-card border border-fb-border/50">';
        }
        // Neutral fallback glyph.
        return '<span class="' + sizeCls + ' ' + shape + ' bg-fb-card border border-fb-border/50 ' +
            'inline-flex items-center justify-center text-fb-textDim">' +
            '<svg class="w-1/2 h-1/2" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">' +
            '<path stroke-linecap="round" stroke-linejoin="round" d="M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0"/></svg></span>';
    }

    // ── API ──────────────────────────────────────────────────────────────────
    async function fetchProfile() {
        try { const r = await fetch('/api/profile'); if (r.ok) _profile = await r.json(); } catch (e) { /* P15 */ }
        return _profile;
    }
    async function fetchProgress() {
        try { const r = await fetch('/api/profile/progress'); if (r.ok) _progress = await r.json(); } catch (e) { /* P15 */ }
        return _progress;
    }

    // ── Topbar profile badge ───────────────────────────────────────────────--
    function renderBadge() {
        const host = document.getElementById('v3-badge-profile');
        if (!host) return;
        if (!_profile || !_profile.onboarded) { host.innerHTML = ''; return; }
        const p = _progress || { level: 1, xp_in_level: 0, xp_to_next: 100, current_streak: 0 };
        // 1:1 with the Google Stitch profile-card component
        // (reference/stitch-dashboard.html lines 170–188): glass card, square
        // rounded avatar, "🔥 N DAYS" in red, "Level: N" + a 4-segment bar with
        // the blue/yellow/orange(/red) heat ramp; gray for empty. The segment
        // count filled is driven by xp-in-level (the mock's static value was 3/4).
        const SEGS = 4;
        const band = (p.xp_in_level || 0) + (p.xp_to_next || 0);
        const filled = band > 0 ? Math.max(0, Math.min(SEGS, Math.round((p.xp_in_level / band) * SEGS))) : 0;
        const ramp = ['bg-blue-500', 'bg-yellow-500', 'bg-orange-500', 'bg-red-500'];
        const bars = Array.from({ length: SEGS }, (_, i) =>
            '<div class="w-2 h-4 ' + (i < filled ? ramp[i] : 'bg-gray-600') + ' rounded-sm"></div>').join('');
        // Filled flame matching the Font Awesome fa-fire silhouette (inline SVG,
        // no runtime CDN — constitution P-II).
        const flame = '<svg class="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 384 512" aria-hidden="true">' +
            '<path d="M216 23.86c0-23.8-30.65-32.77-44.15-13.04C48 191.85 224 200 224 288c0 35.63-29.11 64.46-64.85 63.99-35.17-.45-63.15-29.77-63.15-64.94v-85.51c0-21.7-26.47-32.23-41.43-16.5C27.8 213.16 0 261.33 0 320c0 105.87 86.13 192 192 192s192-86.13 192-192c0-170.29-168-193.06-168-296.14z"/></svg>';
        host.innerHTML =
            '<button type="button" data-v3-open-profile class="bg-fb-card/80 backdrop-blur rounded-lg p-2 border border-gray-700/50 ' +
            'hover:border-fb-primary/40 flex items-center transition-colors" title="Profile">' +
            (_profile.avatar_url
                ? '<img alt="User Avatar" src="' + esc(_profile.avatar_url) + '" class="w-10 h-10 rounded-md mr-3 object-cover bg-fb-card" onerror="this.style.visibility=\'hidden\'">'
                : avatarImg(null, 'w-10 h-10 mr-3', 'rounded-md')) +
            '<div>' +
            '<div class="text-xs text-red-500 font-bold flex items-center mb-1">' + flame + (p.current_streak || 0) + ' DAYS</div>' +
            '<div class="flex items-center">' +
            '<span class="text-xs text-gray-400 mr-1">Level:</span>' +
            '<span class="font-bold text-white mr-2">' + (p.level || 1) + '</span>' +
            '<div class="flex space-x-1">' + bars + '</div>' +
            '</div></div></button>';
        const btn = host.querySelector('[data-v3-open-profile]');
        if (btn) btn.addEventListener('click', () => window.showScreen && window.showScreen('v3-profile'));
    }

    // ── Profile screen (#v3-profile) ────────────────────────────────────────-
    function renderProfileScreen() {
        const root = document.getElementById('v3-profile');
        if (!root) return;
        const p = _progress || { level: 1, xp: 0, xp_in_level: 0, xp_to_next: 100, current_streak: 0, best_streak: 0 };
        const name = (_profile && _profile.display_name) || 'Player';
        const band = (p.xp_in_level || 0) + (p.xp_to_next || 0);
        const pct = band > 0 ? Math.round((p.xp_in_level / band) * 100) : 0;
        root.innerHTML =
            '<div class="max-w-4xl mx-auto p-6 md:p-8 space-y-6">' +
            // Header card
            '<div class="bg-fb-card/80 backdrop-blur rounded-xl p-6 border border-fb-border/50 flex flex-col sm:flex-row items-center gap-6">' +
            avatarImg(_profile && _profile.avatar_url, 'w-24 h-24') +
            '<div class="flex-1 w-full text-center sm:text-left">' +
            '<h2 class="text-3xl font-bold text-fb-text">' + esc(name) + '</h2>' +
            '<div class="mt-2 flex items-center justify-center sm:justify-start gap-4 text-sm text-fb-textDim">' +
            '<span class="text-fb-text font-semibold">Level ' + (p.level || 1) + '</span>' +
            '<span class="text-fb-accent">🔥 ' + (p.current_streak || 0) + '-day streak</span>' +
            '<span>Best: ' + (p.best_streak || 0) + '</span></div>' +
            '<div class="mt-3"><div class="flex justify-between text-xs text-fb-textDim mb-1">' +
            '<span>' + (p.xp_in_level || 0) + ' XP</span><span>' + (p.xp_to_next || 0) + ' to next</span></div>' +
            '<div class="w-full h-2 rounded-full bg-black/40 overflow-hidden">' +
            '<span class="block h-full bg-fb-primary" style="width:' + pct + '%"></span></div></div>' +
            '<button type="button" data-v3-edit-profile class="mt-4 text-sm text-fb-primary hover:text-fb-primaryHi">Edit name &amp; avatar</button>' +
            '</div></div>' +
            // Per-song bests (filled by prompt 14's song_stats; placeholder here)
            '<div class="bg-fb-card/80 backdrop-blur rounded-xl p-6 border border-fb-border/50">' +
            '<h3 class="text-lg font-bold text-fb-text mb-2">Your best scores</h3>' +
            '<p id="v3-profile-bests" class="text-sm text-fb-textDim">Play a song to start tracking your accuracy and best scores.</p>' +
            '</div>' +
            (_profile && _profile.player_hash
                ? '<p class="text-center text-[10px] uppercase tracking-wider text-fb-textDim/60">player id ' + esc(_profile.player_hash.slice(0, 12)) + '</p>'
                : '') +
            '</div>';
        const edit = root.querySelector('[data-v3-edit-profile]');
        if (edit) edit.addEventListener('click', () => show(_profile, { editing: true }));
    }

    // ── First-run onboarding (and edit) overlay ───────────────────────────────
    function show(profile, opts) {
        opts = opts || {};
        const editing = !!opts.editing;
        document.getElementById('v3-onboarding')?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'v3-onboarding';
        overlay.className = 'fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4';
        overlay.innerHTML =
            '<div class="bg-fb-card rounded-xl border border-fb-border/50 w-full max-w-lg p-6 space-y-5">' +
            '<div class="text-center">' +
            '<div class="text-2xl">' + (window.fbBrand ? window.fbBrand.wordmarkHTML({ size: 'text-2xl' }) : 'fee[dB]ack') + '</div>' +
            '<p class="text-sm text-fb-textDim mt-1">' + (editing ? 'Edit your player profile' : 'Set up your player profile') + '</p></div>' +
            '<div><label class="block text-xs uppercase tracking-wider text-fb-textDim mb-1">Display name</label>' +
            '<input id="v3-ob-name" type="text" maxlength="32" placeholder="Your name" ' +
            'class="w-full bg-gray-800/50 border border-gray-700 rounded-md px-3 py-2 text-sm text-fb-text ' +
            'focus:border-fb-primary focus:ring-1 focus:ring-fb-primary outline-none"></div>' +
            '<div><label class="block text-xs uppercase tracking-wider text-fb-textDim mb-2">Avatar</label>' +
            '<div id="v3-ob-avatars" class="grid grid-cols-4 sm:grid-cols-6 gap-2"></div>' +
            '<div class="mt-2 flex items-center gap-3">' +
            '<button type="button" id="v3-ob-upload-btn" class="text-sm text-fb-primary hover:text-fb-primaryHi">Upload your own</button>' +
            '<input type="file" id="v3-ob-upload" accept="image/*" class="hidden">' +
            '<span id="v3-ob-preview"></span></div></div>' +
            '<p id="v3-ob-error" class="text-sm text-fb-accent hidden"></p>' +
            '<div class="flex justify-end gap-3">' +
            (editing ? '<button type="button" id="v3-ob-cancel" class="px-4 py-2 rounded-md text-sm text-fb-textDim hover:text-fb-text">Cancel</button>' : '') +
            '<button type="button" id="v3-ob-submit" disabled class="bg-fb-primary hover:bg-fb-primaryHi disabled:opacity-40 disabled:cursor-not-allowed text-white px-6 py-2 rounded-md font-medium shadow-lg shadow-fb-primary/20 transition-colors">' +
            (editing ? 'Save' : 'Start playing') + '</button></div></div>';
        document.body.appendChild(overlay);

        const nameEl = overlay.querySelector('#v3-ob-name');
        const grid = overlay.querySelector('#v3-ob-avatars');
        const submit = overlay.querySelector('#v3-ob-submit');
        const errEl = overlay.querySelector('#v3-ob-error');
        const fileEl = overlay.querySelector('#v3-ob-upload');
        const preview = overlay.querySelector('#v3-ob-preview');
        let selected = null;      // { type:'default', value } | { type:'upload', value:url }

        if (editing && profile) {
            nameEl.value = profile.display_name || '';
        }

        function refreshSubmit() {
            submit.disabled = !(nameEl.value.trim().length >= 1 && selected);
        }
        nameEl.addEventListener('input', refreshSubmit);

        function selectTile(el, choice) {
            selected = choice;
            grid.querySelectorAll('[data-av]').forEach((t) => t.classList.remove('ring-2', 'ring-fb-primary'));
            if (el) el.classList.add('ring-2', 'ring-fb-primary');
            refreshSubmit();
        }

        // Load bundled defaults. The default avatar's stored value is its
        // bundled FILENAME (e.g. "pick.svg"), which the server validates
        // against the bundled set.
        fetch('/api/profile/avatars').then((r) => r.ok ? r.json() : []).then((list) => {
            grid.innerHTML = (list || []).map((a) =>
                '<button type="button" data-av data-name="' + esc(a.name) + '" data-url="' + esc(a.url) + '" ' +
                'class="aspect-square rounded-lg overflow-hidden bg-fb-bg/40 hover:ring-2 hover:ring-fb-primary/50 transition">' +
                '<img src="' + esc(a.url) + '" alt="' + esc(a.name) + '" class="w-full h-full object-cover"></button>').join('');
            grid.querySelectorAll('[data-av]').forEach((b) => {
                b.addEventListener('click', () => selectTile(b, { type: 'default', value: b.dataset.name }));
            });
            // Pre-select the current avatar when editing.
            if (editing && profile && profile.avatar_url) {
                const match = Array.from(grid.querySelectorAll('[data-av]')).find((b) => b.dataset.url === profile.avatar_url);
                if (match) selectTile(match, { type: 'default', value: match.dataset.name });
            }
        });

        // Upload handler — base64 to /api/profile/avatar (mirrors art upload).
        overlay.querySelector('#v3-ob-upload-btn').addEventListener('click', () => fileEl.click());
        fileEl.addEventListener('change', () => {
            const f = fileEl.files && fileEl.files[0];
            if (!f) return;
            if (f.size > 6 * 1024 * 1024) { showErr('Image too large (max 6 MB).'); return; }
            const reader = new FileReader();
            reader.onload = async () => {
                try {
                    const res = await fetch('/api/profile/avatar', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ image: reader.result }),
                    });
                    const body = await res.json();
                    if (!res.ok) { showErr(body.error || 'Upload failed.'); return; }
                    preview.innerHTML = '<img src="' + esc(body.url) + '" class="w-10 h-10 rounded-full object-cover inline-block align-middle">';
                    grid.querySelectorAll('[data-av]').forEach((t) => t.classList.remove('ring-2', 'ring-fb-primary'));
                    selected = { type: 'upload', value: body.url };
                    refreshSubmit();
                } catch (e) { showErr('Upload failed.'); }
            };
            reader.readAsDataURL(f);
        });

        function showErr(msg) { errEl.textContent = msg; errEl.classList.remove('hidden'); }

        if (editing) overlay.querySelector('#v3-ob-cancel')?.addEventListener('click', () => overlay.remove());

        submit.addEventListener('click', async () => {
            errEl.classList.add('hidden');
            submit.disabled = true;
            try {
                const res = await fetch('/api/profile', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ display_name: nameEl.value.trim(), avatar: selected || undefined }),
                });
                const body = await res.json();
                if (!res.ok) { showErr(body.error || 'Could not save profile.'); submit.disabled = false; return; }
                _profile = body;
                overlay.remove();
                await fetchProgress();
                renderBadge();
                renderProfileScreen();
                if (window.slopsmith && window.slopsmith.emit) window.slopsmith.emit('v3:profile-updated', body);
            } catch (e) { showErr('Could not save profile.'); submit.disabled = false; }
        });

        setTimeout(() => nameEl.focus(), 50);
    }

    window.v3Onboarding = { show: show };
    window.v3Profile = {
        refresh: async function () { await fetchProfile(); await fetchProgress(); renderBadge(); renderProfileScreen(); },
        get: () => _profile,
    };

    async function boot() {
        await fetchProfile();
        await fetchProgress();
        renderBadge();
        renderProfileScreen();
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();
