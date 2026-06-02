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
        const p = _progress || { level: 1, current_streak: 0, xp_in_level: 0, xp_to_next: 100 };
        // Matches the Google Stitch "Profile Card Component" (project
        // 2627687099825089475): dark rounded card, white avatar tile, flame +
        // "N DAYS", "Level:" stacked ABOVE the big level number, and a 6-bar
        // equalizer that doubles as the level-PROGRESS meter — bars fill
        // left→right by xp-in-level, each lighting its colour
        // (blue→green→yellow→orange→light-gray→green); unfilled bars are dim.
        const flame = '<svg class="w-5 h-5 text-[#FF4B4B]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">' +
            '<path d="M17.557 9.414c.18-.73.242-1.501.183-2.29-.325-4.374-4.507-7.124-7.592-7.124-3.085 0-4.27 2.112-3.288 3.876.983 1.764 1.446 3.828.623 5.462-.76.712-1.503.73-2.146 1.054-1.288.65-2.112 1.954-2.112 3.414 0 4.418 3.582 8 8 8s8-3.582 8-8c0-1.85-.63-3.551-1.668-4.892zm-7.411 11.586c-2.209 0-4-1.791-4-4 0-1.398 1.065-2.201 1.065-2.201.272.775 1.015 1.327 1.885 1.327 1.105 0 2-.895 2-2s-.895-2-2-2c-.372 0-.719.102-1.018.277.29-.533.72-1.002 1.258-1.332 1.303-.801 2.94-.8 4.243.001 1.316.809 1.972 2.33 1.972 3.927 0 3.314-2.686 6-6 6z"/></svg>';
        const HEIGHTS = ['h-2', 'h-4', 'h-8', 'h-6', 'h-10', 'h-12'];
        const FILL = ['#3B82F6', '#22C55E', '#FACC15', '#F97316', '#D1D5DB', '#22C55E'];
        const band = (p.xp_in_level || 0) + (p.xp_to_next || 0);
        const filled = band > 0 ? Math.max(0, Math.min(6, Math.round((p.xp_in_level / band) * 6))) : 0;
        const bars = HEIGHTS.map((h, i) =>
            '<div class="w-2 ' + h + ' rounded-sm" style="background-color:' + (i < filled ? FILL[i] : '#3f3f46') + '"></div>').join('');
        host.innerHTML =
            '<button type="button" data-v3-open-profile class="bg-[#2D2D2D] text-white rounded-2xl flex items-center gap-3 p-2 pr-3 shadow-lg ' +
            'hover:ring-1 hover:ring-fb-primary/40 transition" title="Profile">' +
            '<div class="bg-white w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center shrink-0">' +
            (_profile.avatar_url
                ? '<img alt="User Avatar" src="' + esc(_profile.avatar_url) + '" class="w-full h-full object-cover object-center" onerror="this.style.visibility=\'hidden\'">'
                : '<svg class="w-2/3 h-2/3 text-gray-400" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0"/></svg>') +
            '</div>' +
            '<div class="flex flex-col justify-between py-0.5">' +
            '<div class="flex items-center gap-1.5 mb-1">' + flame +
            '<span class="text-base font-extrabold tracking-tight leading-none">' + (p.current_streak || 0) + ' DAYS</span></div>' +
            '<div class="flex items-end gap-2">' +
            '<div class="flex flex-col leading-none">' +
            '<span class="text-gray-400 text-[10px] font-medium">Level:</span>' +
            '<span class="text-xl font-bold leading-none">' + (p.level || 1) + '</span></div>' +
            '<div class="flex items-end gap-1">' + bars + '</div>' +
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
            // First-run onboarding requires picking an avatar. When editing an
            // existing profile, a name-only change is allowed: leaving `selected`
            // null omits `avatar` from the POST, and the server keeps the current
            // one — including a custom upload that isn't in the bundled grid (so
            // Save no longer stays disabled for those).
            const haveAvatar = !!selected || (editing && profile && !!profile.avatar_url);
            submit.disabled = !(nameEl.value.trim().length >= 1 && haveAvatar);
        }
        nameEl.addEventListener('input', refreshSubmit);
        // Reflect the pre-filled name + existing avatar immediately so an edit
        // with no changes can still Save (button doesn't stay disabled until
        // the user touches the form).
        refreshSubmit();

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
        }).catch(() => { /* offline / server restart — leave the avatar grid empty rather than throw */ });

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
