(function () {
    'use strict';

    // ── Constants ────────────────────────────────────────────────────────────

    const LS = {
        master:         'ambiance_master_enabled',
        intensity:      'ambiance_intensity',
        venue:          'ambiance_venue',
        crowdEnabled:   'ambiance_crowd_enabled',
        crowdDensity:   'ambiance_crowd_density',
        crowdAudio:     'ambiance_crowd_audio_enabled',
        crowdVolume:    'ambiance_crowd_audio_volume',
        lightsEnabled:  'ambiance_lights_enabled',
        lightsIntensity:'ambiance_lights_intensity',
        lightsMode:     'ambiance_lights_mode',
        beamsEnabled:   'ambiance_beams_enabled',
        beamsCount:     'ambiance_beams_count',
        beamsColor:     'ambiance_beams_color',
        fogEnabled:     'ambiance_fog_enabled',
        fogDensity:     'ambiance_fog_density',
        fogColor:       'ambiance_fog_color',
    };

    function _ls(key, def) {
        try { const v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
    }
    function _lsBool(key, def) { return _ls(key, def ? 'true' : 'false') === 'true'; }
    function _lsNum(key, def) { return parseFloat(_ls(key, String(def))) || def; }
    function _lsSet(key, val) { try { localStorage.setItem(key, String(val)); } catch (_) {} }

    // ── DOM layer setup ───────────────────────────────────────────────────────

    const _wrap = document.createElement('div');
    _wrap.id = 'ambiance-wrap';
    Object.assign(_wrap.style, {
        position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
        pointerEvents: 'none', zIndex: '2', overflow: 'hidden',
    });

    const _bg     = _mkLayer('ambiance-bg');
    const _fogEl  = _mkCanvas('ambiance-fog');
    const _lights = _mkCanvas('ambiance-lights');
    const _crowd  = _mkLayer('ambiance-crowd');
    const _beams  = _mkCanvas('ambiance-beams');

    _wrap.append(_bg, _fogEl, _lights, _crowd, _beams);

    function _mkLayer(cls) {
        const el = document.createElement('div');
        el.className = cls;
        Object.assign(el.style, {
            position: 'absolute', top: '0', left: '0',
            width: '100%', height: '100%', pointerEvents: 'none',
        });
        return el;
    }

    function _mkCanvas(cls) {
        const c = document.createElement('canvas');
        c.className = cls;
        Object.assign(c.style, {
            position: 'absolute', top: '0', left: '0',
            width: '100%', height: '100%', pointerEvents: 'none',
        });
        return c;
    }

    // ── State ─────────────────────────────────────────────────────────────────

    let _mounted = false;
    let _rafId = null;
    let _beats = [];
    let _sections = [];
    let _toneChanges = [];
    let _showlights = [];
    let _showlightIdx = 0;
    let _songLoaded = false;
    let _lastT = 0;

    // Lighting state
    const _lightColor = { r: 40, g: 40, b: 80 };
    const _lightTarget = { r: 40, g: 40, b: 80 };
    let _lightCrossfadeStart = 0;
    let _lightCrossfadeFrom = { r: 40, g: 40, b: 80 };
    const CROSSFADE_DUR = 0.5;

    // Strobe / flash state
    let _strobeEnd = 0;
    let _flashBrightness = 0;
    let _sweepTriggered = false;

    // Beam state
    const MAX_BEAMS = 4;
    const _beamAngles = [];
    const _beamSpeeds = [];
    for (let i = 0; i < MAX_BEAMS; i++) {
        _beamAngles.push(-0.4 + i * 0.3);
        _beamSpeeds.push(0.15 + i * 0.07);
    }
    let _beamFlashEnd = 0;

    // Fog particles
    const MAX_FOG = 12;
    const _fog = [];

    // Crowd sway
    let _crowdSVG = null;
    let _swayPhase = 0;
    let _beatBumpEnd = 0;
    let _cheerEnd = 0;

    // Beat sync
    let _lastBeatIdx = -1;
    let _downbeatPulseEnd = 0;

    // Audio
    let _audioCtx = null;
    let _ambientSource = null;
    let _ambientGain = null;
    let _audioReady = false;
    let _ambientBuffer = null;
    let _cheerBuffer = null;

    // ── Tone color map ────────────────────────────────────────────────────────

    const TONE_COLORS = {
        lead:   { r: 255, g: 240, b: 200 },
        rhythm: { r: 255, g: 180, b: 60  },
        bass:   { r: 40,  g: 60,  b: 200 },
        keys:   { r: 160, g: 60,  b: 255 },
        drums:  { r: 220, g: 40,  b: 40  },
        _cycle: [
            { r: 80, g: 120, b: 200 },
            { r: 200, g: 100, b: 60 },
            { r: 60, g: 180, b: 120 },
            { r: 180, g: 60, b: 200 },
        ],
    };

    function _toneToColor(name) {
        if (!name) return { r: 60, g: 60, b: 120 };
        const k = name.toLowerCase();
        for (const [key, col] of Object.entries(TONE_COLORS)) {
            if (key === '_cycle') continue;
            if (k.includes(key)) return col;
        }
        return { r: 60, g: 60, b: 120 };
    }

    // ── Venue background ─────────────────────────────────────────────────────

    const VENUE_STYLES = {
        'dark-club': 'linear-gradient(180deg, #0a0005 0%, #1a0820 60%, #0d0508 100%)',
        'arena':     'linear-gradient(180deg, #000816 0%, #0c1040 50%, #08081e 100%)',
        'outdoor':   'linear-gradient(180deg, #000008 0%, #050520 40%, #000010 100%)',
        'none':      'transparent',
    };

    function _applyVenue() {
        const v = _ls(LS.venue, 'arena');
        _bg.style.background = VENUE_STYLES[v] || VENUE_STYLES.arena;
    }

    // ── Crowd silhouettes ─────────────────────────────────────────────────────

    function _buildCrowd() {
        const density = _ls(LS.crowdDensity, 'medium');
        const count = density === 'low' ? 15 : density === 'high' ? 40 : 25;
        const colored = _ls(LS.crowdColor, 'dark') === 'colored';

        const W = 1000;
        const baseY = 100;
        const figures = [];
        for (let i = 0; i < count; i++) {
            const x = (i / count) * W + (Math.random() - 0.5) * (W / count) * 0.8;
            const h = 55 + Math.random() * 25;
            const rimColor = colored
                ? `hsl(${200 + Math.random() * 80},70%,40%)`
                : '#1a1020';
            figures.push({ x, h, rimColor, phase: Math.random() * Math.PI * 2 });
        }

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', `0 0 ${W} ${baseY + 80}`);
        svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
        Object.assign(svg.style, {
            position: 'absolute', bottom: '0', left: '0',
            width: '100%', height: '25%', pointerEvents: 'none',
        });

        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        svg.appendChild(defs);

        for (let i = 0; i < figures.length; i++) {
            const { x, h, rimColor } = figures[i];
            const headR = h * 0.18;
            const shoulderW = h * 0.38;
            const bodyH = h * 0.55;
            const topY = baseY + 80 - h;

            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            g.setAttribute('data-idx', i);
            g.setAttribute('transform', `translate(${x}, 0)`);

            const headCx = 0, headCy = topY + headR;
            const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            circle.setAttribute('cx', headCx);
            circle.setAttribute('cy', headCy);
            circle.setAttribute('r', headR);
            circle.setAttribute('fill', '#0a0008');
            circle.setAttribute('stroke', rimColor);
            circle.setAttribute('stroke-width', '1.5');
            g.appendChild(circle);

            const bodyPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const bx = -shoulderW / 2;
            const by = topY + headR * 2;
            bodyPath.setAttribute('d',
                `M${bx},${by} Q${bx - 4},${by + bodyH * 0.4} ${bx + shoulderW * 0.1},${by + bodyH} ` +
                `L${bx + shoulderW * 0.9},${by + bodyH} Q${bx + shoulderW + 4},${by + bodyH * 0.4} ${bx + shoulderW},${by} Z`
            );
            bodyPath.setAttribute('fill', '#0a0008');
            bodyPath.setAttribute('stroke', rimColor);
            bodyPath.setAttribute('stroke-width', '1');
            g.appendChild(bodyPath);

            const leftArm = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            leftArm.setAttribute('x1', bx);
            leftArm.setAttribute('y1', by + bodyH * 0.3);
            leftArm.setAttribute('x2', bx - shoulderW * 0.35);
            leftArm.setAttribute('y2', by + bodyH * 0.7);
            leftArm.setAttribute('stroke', rimColor);
            leftArm.setAttribute('stroke-width', '2.5');
            leftArm.setAttribute('class', 'ambiance-arm-left');
            g.appendChild(leftArm);

            const rightArm = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            rightArm.setAttribute('x1', bx + shoulderW);
            rightArm.setAttribute('y1', by + bodyH * 0.3);
            rightArm.setAttribute('x2', bx + shoulderW * 1.35);
            rightArm.setAttribute('y2', by + bodyH * 0.7);
            rightArm.setAttribute('stroke', rimColor);
            rightArm.setAttribute('stroke-width', '2.5');
            rightArm.setAttribute('class', 'ambiance-arm-right');
            g.appendChild(rightArm);

            svg.appendChild(g);
        }

        _crowd.innerHTML = '';
        _crowd.appendChild(svg);
        _crowdSVG = { svg, figures };
    }

    function _updateCrowd(t) {
        if (!_crowdSVG) return;
        const { svg, figures } = _crowdSVG;
        const cheering = t < _cheerEnd;
        const beatBump = t < _beatBumpEnd;

        _swayPhase += 0.016 * (cheering ? 3 : 1);
        const amp = cheering ? 10 : beatBump ? 6 : 3;

        const groups = svg.querySelectorAll('g[data-idx]');
        groups.forEach((g, i) => {
            const fig = figures[i];
            if (!fig) return;
            const sway = Math.sin(_swayPhase + fig.phase) * amp;
            g.setAttribute('transform', `translate(${fig.x + sway}, 0)`);

            if (cheering) {
                const leftArm = g.querySelector('.ambiance-arm-left');
                const rightArm = g.querySelector('.ambiance-arm-right');
                const bx = -fig.h * 0.19;
                const by = (100 + 80 - fig.h) + fig.h * 0.18 * 2 + fig.h * 0.55 * 0.3;
                if (leftArm) {
                    leftArm.setAttribute('x2', bx - fig.h * 0.38 * 0.35);
                    leftArm.setAttribute('y2', by - fig.h * 0.25);
                }
                if (rightArm) {
                    rightArm.setAttribute('x2', bx + fig.h * 0.38 * 1.35);
                    rightArm.setAttribute('y2', by - fig.h * 0.25);
                }
            }
        });
    }

    // ── Fog particles ─────────────────────────────────────────────────────────

    function _initFog() {
        _fog.length = 0;
        const density = _ls(LS.fogDensity, 'medium');
        const count = density === 'light' ? 6 : density === 'heavy' ? 12 : 9;
        for (let i = 0; i < count; i++) {
            _fog.push({
                x: Math.random(),
                y: 0.6 + Math.random() * 0.4,
                r: 0.08 + Math.random() * 0.12,
                opacity: 0.04 + Math.random() * 0.06,
                vx: (Math.random() - 0.5) * 0.0003,
                vy: -(0.00015 + Math.random() * 0.0001),
                pulse: 0,
            });
        }
    }

    function _fogColorRGBA(opacity) {
        const c = _ls(LS.fogColor, 'white');
        switch (c) {
            case 'blue':   return `rgba(60,80,200,${opacity})`;
            case 'purple': return `rgba(100,40,180,${opacity})`;
            case 'red':    return `rgba(180,40,40,${opacity})`;
            default:       return `rgba(200,200,220,${opacity})`;
        }
    }

    function _drawFog(ctx, W, H, t) {
        ctx.clearRect(0, 0, W, H);
        if (!_lsBool(LS.fogEnabled, true)) return;

        const isDownbeat = t < _downbeatPulseEnd;
        const intensity = _lsNum(LS.intensity, 80) / 100;

        for (const p of _fog) {
            p.x += p.vx;
            p.y += p.vy + (isDownbeat ? -0.0005 : 0);
            p.pulse = Math.max(0, p.pulse - 0.02);
            if (p.y < 0.3) { p.y = 0.7 + Math.random() * 0.3; p.x = Math.random(); }
            if (p.x < -0.1) p.x = 1.1;
            if (p.x > 1.1)  p.x = -0.1;

            const r = (p.r + p.pulse * 0.04) * Math.min(W, H);
            const op = p.opacity * intensity * (1 + p.pulse);
            ctx.save();
            ctx.filter = `blur(${Math.round(r * 0.6)}px)`;
            ctx.globalAlpha = op;
            ctx.fillStyle = _fogColorRGBA(1);
            ctx.beginPath();
            ctx.ellipse(p.x * W, p.y * H, r, r * 0.6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    // ── Light wash ────────────────────────────────────────────────────────────

    function _lerp(a, b, t) { return a + (b - a) * t; }
    function _lerpColor(from, to, t) {
        return {
            r: Math.round(_lerp(from.r, to.r, t)),
            g: Math.round(_lerp(from.g, to.g, t)),
            b: Math.round(_lerp(from.b, to.b, t)),
        };
    }

    function _setLightTarget(col, now) {
        _lightCrossfadeFrom = { ..._lightColor };
        Object.assign(_lightTarget, col);
        _lightCrossfadeStart = now;
    }

    function _updateLightColor(now) {
        const elapsed = now - _lightCrossfadeStart;
        const t = Math.min(1, elapsed / CROSSFADE_DUR);
        const c = _lerpColor(_lightCrossfadeFrom, _lightTarget, t);
        Object.assign(_lightColor, c);
    }

    function _updateLightTarget(t, now) {
        const mode = _ls(LS.lightsMode, 'tone');
        if (mode === 'cycle') {
            const cycleT = (now % 8) / 8;
            const cols = TONE_COLORS._cycle;
            const idx = Math.floor(cycleT * cols.length);
            const frac = (cycleT * cols.length) % 1;
            const col = _lerpColor(cols[idx], cols[(idx + 1) % cols.length], frac);
            _setLightTarget(col, now);
        } else if (mode === 'beat') {
            const isBeat = _isBeat(t, 0.06);
            if (isBeat) {
                const col = TONE_COLORS._cycle[Math.floor(now * 0.5) % TONE_COLORS._cycle.length];
                _setLightTarget(col, now);
            }
        } else {
            _updateLightFromSong(t, now);
        }
        _updateLightColor(now);
    }

    function _drawLights(ctx, W, H, now) {
        ctx.clearRect(0, 0, W, H);
        if (!_lsBool(LS.lightsEnabled, true)) return;

        const intensity = _lsNum(LS.lightsIntensity, 60) / 100;
        const masterIntensity = _lsNum(LS.intensity, 80) / 100;
        const eff = intensity * masterIntensity;
        if (eff < 0.01) return;

        let strobeAlpha = 0;
        let flashAlpha = 0;
        if (now < _strobeEnd) {
            strobeAlpha = Math.sin((now - (_strobeEnd - 0.5)) * Math.PI * 30) > 0 ? 0.5 : 0;
        }
        if (_flashBrightness > 0) {
            flashAlpha = _flashBrightness;
            _flashBrightness = Math.max(0, _flashBrightness - 0.04);
        }

        const { r, g, b } = _lightColor;
        const alpha = (0.18 + strobeAlpha + flashAlpha) * eff;

        const grad = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.9);
        grad.addColorStop(0,   `rgba(${r},${g},${b},${alpha})`);
        grad.addColorStop(0.6, `rgba(${r},${g},${b},${alpha * 0.4})`);
        grad.addColorStop(1,   `rgba(0,0,0,0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
    }

    function _updateLightFromSong(t, now) {
        const mode = _ls(LS.lightsMode, 'tone');
        if (mode === 'section') {
            const sec = _getCurrentSection(t);
            if (sec) {
                const n = sec.name.toLowerCase();
                let col;
                if (n.includes('solo'))   col = { r: 255, g: 255, b: 180 };
                else if (n.includes('chorus')) col = { r: 200, g: 120, b: 60 };
                else if (n.includes('verse'))  col = { r: 60, g: 80, b: 200 };
                else col = { r: 60, g: 60, b: 120 };
                _setLightTarget(col, now);
            }
        } else {
            // tone mode
            const tc = _getCurrentToneChange(t);
            if (tc) {
                const col = _toneToColor(tc.name);
                _setLightTarget(col, now);
            }
        }
    }

    function _getCurrentSection(t) {
        let cur = null;
        for (const s of _sections) {
            if (s.time <= t) cur = s;
            else break;
        }
        return cur;
    }

    function _getCurrentToneChange(t) {
        if (_toneChanges.length === 0) return null;
        let cur = null;
        for (const tc of _toneChanges) {
            if (tc.time <= t) cur = tc;
            else break;
        }
        return cur;
    }

    // ── Spotlight beams ───────────────────────────────────────────────────────

    function _drawBeams(ctx, W, H, t, now) {
        ctx.clearRect(0, 0, W, H);
        if (!_lsBool(LS.beamsEnabled, true)) return;

        const count = parseInt(_ls(LS.beamsCount, '3'), 10) || 3;
        const colored = _ls(LS.beamsColor, 'white') === 'colored';
        const intensity = _lsNum(LS.intensity, 80) / 100;
        const isFlash = now < _beamFlashEnd;

        // Animate beam angles
        for (let i = 0; i < count; i++) {
            const speed = _beamSpeeds[i] * (isFlash ? 3 : 1);
            _beamAngles[i] += 0.005 * speed;
        }

        const beamColors = colored
            ? ['rgba(80,120,255,', 'rgba(255,100,80,', 'rgba(80,220,150,', 'rgba(200,80,220,']
            : ['rgba(200,220,255,', 'rgba(200,220,255,', 'rgba(200,220,255,', 'rgba(200,220,255,'];

        const alphaBase = (isFlash ? 0.25 : 0.1) * intensity;

        for (let i = 0; i < count; i++) {
            const angle = _beamAngles[i];
            const anchorX = W * (0.2 + (i / (count - 0.5 || 1)) * 0.6);
            const anchorY = 0;

            const beamLen = H * 1.4;
            const beamWidth = W * 0.06;

            ctx.save();
            ctx.translate(anchorX, anchorY);
            ctx.rotate(angle);

            const grad = ctx.createLinearGradient(0, 0, 0, beamLen);
            grad.addColorStop(0,   beamColors[i % beamColors.length] + `${alphaBase})`);
            grad.addColorStop(0.6, beamColors[i % beamColors.length] + `${alphaBase * 0.3})`);
            grad.addColorStop(1,   'rgba(0,0,0,0)');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(-beamWidth / 4, 0);
            ctx.lineTo(-beamWidth / 2, beamLen);
            ctx.lineTo( beamWidth / 2, beamLen);
            ctx.lineTo( beamWidth / 4, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }

    // ── Beat / section helpers ────────────────────────────────────────────────

    function _isBeat(t, tolerance) {
        tolerance = tolerance || 0.05;
        for (const b of _beats) {
            if (Math.abs(b.time - t) <= tolerance) return true;
            if (b.time > t + tolerance) break;
        }
        return false;
    }

    function _isDownbeat(t) {
        return _beats.some(b => b.measure > 0 && Math.abs(b.time - t) <= 0.08);
    }

    // ── Showlights ────────────────────────────────────────────────────────────

    async function _loadShowlights(filename) {
        _showlights = [];
        _showlightIdx = 0;
        if (!filename) return;

        try {
            const base = filename.replace(/\.[^.]+$/, '');
            const url = `/api/songs/${encodeURIComponent(filename)}/asset?path=showlights.json`;
            const res = await fetch(url);
            if (!res.ok) return;
            _showlights = await res.json();
        } catch (_) {}
    }

    function _applyShowlight(sl, now) {
        if (!sl) return;
        const hexToRGB = h => {
            const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h);
            return m ? { r: parseInt(m[1],16), g: parseInt(m[2],16), b: parseInt(m[3],16) } : null;
        };
        const col = hexToRGB(sl.color);
        if (!col) return;

        switch (sl.effect) {
            case 'flash':
                Object.assign(_lightTarget, col);
                Object.assign(_lightColor, col);
                _flashBrightness = 0.7;
                break;
            case 'strobe':
                Object.assign(_lightTarget, col);
                _strobeEnd = now + 0.5;
                break;
            case 'sweep':
                Object.assign(_lightTarget, col);
                _beamFlashEnd = now + 1.0;
                _sweepTriggered = true;
                break;
            default: // fade
                _setLightTarget(col, now);
        }
    }

    function _updateShowlights(t, now) {
        if (_showlights.length === 0) return false;
        while (_showlightIdx < _showlights.length && _showlights[_showlightIdx].t <= t) {
            _applyShowlight(_showlights[_showlightIdx], now);
            _showlightIdx++;
        }
        return true;
    }

    // ── Web Audio crowd sounds ────────────────────────────────────────────────

    function _ensureAudioCtx() {
        if (_audioCtx) return _audioCtx;
        try {
            _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            _ambientGain = _audioCtx.createGain();
            _ambientGain.connect(_audioCtx.destination);
        } catch (_) {}
        return _audioCtx;
    }

    async function _loadAudio(url) {
        try {
            const ctx = _ensureAudioCtx();
            if (!ctx) return null;
            const res = await fetch(url);
            if (!res.ok) return null;
            const buf = await res.arrayBuffer();
            return await ctx.decodeAudioData(buf);
        } catch (_) { return null; }
    }

    function _synthesizeAmbient() {
        // Synthesize a soft crowd murmur using filtered noise — no MP3 needed
        const ctx = _ensureAudioCtx();
        if (!ctx) return null;
        const dur = 4;
        const rate = ctx.sampleRate;
        const buf = ctx.createBuffer(1, rate * dur, rate);
        const data = buf.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < data.length; i++) {
            const white = Math.random() * 2 - 1;
            prev = (prev + 0.08 * white) / 1.08;
            data[i] = prev * 0.5 + (Math.random() * 0.02 - 0.01);
        }
        return buf;
    }

    function _synthesizeCheer() {
        const ctx = _ensureAudioCtx();
        if (!ctx) return null;
        const dur = 1.5;
        const rate = ctx.sampleRate;
        const buf = ctx.createBuffer(1, rate * dur, rate);
        const data = buf.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < data.length; i++) {
            const white = Math.random() * 2 - 1;
            prev = (prev + 0.06 * white) / 1.06;
            const env = Math.sin(Math.PI * (i / data.length));
            data[i] = prev * env * 0.8;
        }
        return buf;
    }

    async function _initAudio(filename) {
        const ctx = _ensureAudioCtx();
        if (!ctx) return;

        if (_ambientSource) {
            try { _ambientSource.stop(); } catch (_) {}
            _ambientSource = null;
        }

        // Try loading real assets first, fall back to synthesis
        _ambientBuffer = await _loadAudio(`/api/plugins/ambiance/assets/crowd-ambient.mp3`);
        if (!_ambientBuffer) _ambientBuffer = _synthesizeAmbient();

        _cheerBuffer = await _loadAudio(`/api/plugins/ambiance/assets/crowd-cheer.mp3`);
        if (!_cheerBuffer) _cheerBuffer = _synthesizeCheer();

        _audioReady = true;
        _startAmbient();
    }

    function _startAmbient() {
        if (!_audioReady || !_ambientBuffer) return;
        if (!_lsBool(LS.crowdAudio, true)) return;
        const ctx = _ensureAudioCtx();
        if (!ctx) return;

        if (_ambientSource) { try { _ambientSource.stop(); } catch (_) {} }

        const src = ctx.createBufferSource();
        src.buffer = _ambientBuffer;
        src.loop = true;
        src.connect(_ambientGain);
        _ambientGain.gain.value = _lsNum(LS.crowdVolume, 40) / 100 * 0.15;
        src.start();
        _ambientSource = src;
    }

    function _stopAmbient() {
        if (_ambientSource) {
            try { _ambientSource.stop(); } catch (_) {}
            _ambientSource = null;
        }
    }

    function _triggerCheer() {
        if (!_audioReady || !_cheerBuffer) return;
        if (!_lsBool(LS.crowdAudio, true)) return;
        const ctx = _ensureAudioCtx();
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume();

        const src = ctx.createBufferSource();
        src.buffer = _cheerBuffer;
        src.connect(_ambientGain);
        src.start();
    }

    // ── Canvas resize ─────────────────────────────────────────────────────────

    function _resizeCanvases() {
        const player = document.getElementById('player');
        if (!player) return;
        const W = player.offsetWidth || window.innerWidth;
        const H = player.offsetHeight || window.innerHeight;
        for (const c of [_fogEl, _lights, _beams]) {
            if (c.width !== W || c.height !== H) {
                c.width = W;
                c.height = H;
            }
        }
    }

    // ── RAF loop ──────────────────────────────────────────────────────────────

    function _frame() {
        _rafId = requestAnimationFrame(_frame);

        if (!_lsBool(LS.master, true) || !_songLoaded) return;

        const now = performance.now() / 1000;
        const t = (typeof window.highway !== 'undefined' && window.highway.getTime)
            ? window.highway.getTime()
            : 0;

        _resizeCanvases();

        const W = _fogEl.width;
        const H = _fogEl.height;

        // Beat detection
        for (let i = _lastBeatIdx + 1; i < _beats.length; i++) {
            if (_beats[i].time <= t && _beats[i].time > _lastT) {
                _lastBeatIdx = i;
                if (_beats[i].measure > 0) {
                    _downbeatPulseEnd = now + 0.3;
                    // Fog pulse on every 4th measure start (approximate)
                    for (const p of _fog) {
                        p.pulse = 1.0;
                        p.vy -= 0.001;
                    }
                    _beatBumpEnd = now + 0.2;
                }
            }
        }
        _lastT = t;

        // Showlights override
        const hasShowlights = _updateShowlights(t, now);

        // Light color target — showlights take precedence over auto modes
        if (!hasShowlights) {
            _updateLightTarget(t, now);
        } else {
            _updateLightColor(now);
        }

        // Beam flash on tone changes
        for (let i = 0; i < _toneChanges.length - 1; i++) {
            const tc = _toneChanges[i];
            const next = _toneChanges[i + 1];
            if (tc.time <= t && next.time > t && Math.abs(tc.time - t) < 0.12) {
                _beamFlashEnd = now + 0.8;
            }
        }

        _drawFog(_fogEl.getContext('2d'), W, H, t);
        _drawLights(_lights.getContext('2d'), W, H, now);
        _drawBeams(_beams.getContext('2d'), W, H, t, now);

        if (_lsBool(LS.crowdEnabled, true)) {
            _updateCrowd(t);
        }
    }

    // ── Song lifecycle ────────────────────────────────────────────────────────

    function _onSongLoad(filename) {
        _beats = [];
        _sections = [];
        _toneChanges = [];
        _showlights = [];
        _showlightIdx = 0;
        _lastBeatIdx = -1;
        _lastT = 0;
        _cheerEnd = 0;
        _beatBumpEnd = 0;
        _downbeatPulseEnd = 0;
        _beamFlashEnd = 0;
        _flashBrightness = 0;
        _strobeEnd = 0;

        _applyVenue();
        _initFog();
        if (_lsBool(LS.crowdEnabled, true)) _buildCrowd();
        _loadShowlights(filename);
        _initAudio(filename);

        // Show crowd
        _crowd.style.display = _lsBool(LS.crowdEnabled, true) ? '' : 'none';

        _songLoaded = true;
    }

    function _onSongStop() {
        _songLoaded = false;
        _cheerEnd = performance.now() / 1000 + 2.0;
        _triggerCheer();

        setTimeout(() => {
            const fogCtx = _fogEl.getContext('2d');
            fogCtx.clearRect(0, 0, _fogEl.width, _fogEl.height);
            const lightsCtx = _lights.getContext('2d');
            lightsCtx.clearRect(0, 0, _lights.width, _lights.height);
            const beamsCtx = _beams.getContext('2d');
            beamsCtx.clearRect(0, 0, _beams.width, _beams.height);
            _stopAmbient();
        }, 2500);
    }

    // ── Toggle button in player controls ─────────────────────────────────────

    function _injectToggleButton() {
        const controls = document.getElementById('player-controls');
        if (!controls) return;

        if (document.getElementById('ambiance-toggle-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'ambiance-toggle-btn';
        btn.title = 'Toggle Ambiance Effects';
        btn.setAttribute('aria-label', 'Toggle Ambiance Effects');
        btn.textContent = '✨';
        Object.assign(btn.style, {
            padding: '6px 10px',
            background: '#1e1e2e',
            border: '1px solid #444',
            borderRadius: '8px',
            color: '#ccc',
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'background 0.15s',
            flexShrink: '0',
        });

        function _updateBtnState() {
            const enabled = _lsBool(LS.master, true);
            btn.style.background = enabled ? '#303050' : '#1e1e2e';
            btn.style.color = enabled ? '#a0b0ff' : '#666';
            _wrap.style.display = enabled ? '' : 'none';
        }

        btn.addEventListener('click', () => {
            const cur = _lsBool(LS.master, true);
            _lsSet(LS.master, !cur);
            _updateBtnState();
        });

        _updateBtnState();

        const player = document.getElementById('player');
        if (controls.parentNode === player) {
            controls.insertBefore(btn, controls.firstChild);
        } else {
            controls.appendChild(btn);
        }
    }

    // ── Mount overlay ─────────────────────────────────────────────────────────

    function _mount() {
        if (_mounted) return;
        const player = document.getElementById('player');
        if (!player) return;

        player.style.position = 'relative';
        player.insertBefore(_wrap, player.firstChild);
        _mounted = true;
        _injectToggleButton();
    }

    // ── playSong hook ─────────────────────────────────────────────────────────

    const _origPlaySong = window.playSong;
    window.playSong = async function (filename, arrangement, opts) {
        _mount();
        _onSongLoad(filename);
        const result = await _origPlaySong(filename, arrangement, opts);
        return result;
    };

    // ── Event listeners ───────────────────────────────────────────────────────

    window.slopsmith.on('beats:loaded', (e) => {
        _beats = (window.highway && window.highway.getBeats) ? window.highway.getBeats() : [];
        _lastBeatIdx = -1;
    });

    // Capture sections and toneChanges after song is ready
    window.slopsmith.on('song:ready', () => {
        if (window.highway) {
            _sections   = window.highway.getSections    ? window.highway.getSections()    : [];
            _toneChanges = window.highway.getToneChanges ? window.highway.getToneChanges() : [];
        }
    });

    // Song stop
    window.slopsmith.on('song:stop', _onSongStop);

    // ── Settings change listeners ─────────────────────────────────────────────

    window.addEventListener('storage', (e) => {
        if (!e.key || !e.key.startsWith('ambiance_')) return;
        switch (e.key) {
            case LS.venue:      _applyVenue(); break;
            case LS.crowdEnabled:
            case LS.crowdDensity:
                if (_songLoaded && _lsBool(LS.crowdEnabled, true)) {
                    _buildCrowd();
                    _crowd.style.display = '';
                } else {
                    _crowd.style.display = 'none';
                }
                break;
            case LS.fogEnabled: _initFog(); break;
            case LS.crowdAudio:
                if (_lsBool(LS.crowdAudio, true)) _startAmbient();
                else _stopAmbient();
                break;
            case LS.crowdVolume:
                if (_ambientGain) _ambientGain.gain.value = _lsNum(LS.crowdVolume, 40) / 100 * 0.15;
                break;
            case LS.master: {
                const enabled = _lsBool(LS.master, true);
                _wrap.style.display = enabled ? '' : 'none';
                const btn = document.getElementById('ambiance-toggle-btn');
                if (btn) {
                    btn.style.background = enabled ? '#303050' : '#1e1e2e';
                    btn.style.color = enabled ? '#a0b0ff' : '#666';
                }
                break;
            }
        }
    });

    // ── Register mixer fader ──────────────────────────────────────────────────

    function _registerFader() {
        const api = window.slopsmith && window.slopsmith.audio;
        if (!api) return;
        api.registerFader({
            id: 'ambiance',
            label: 'Crowd Audio',
            unit: '%',
            min: 0, max: 100, step: 1,
            defaultValue: 40,
            getValue: () => _lsNum(LS.crowdVolume, 40),
            setValue: (v) => {
                _lsSet(LS.crowdVolume, v);
                if (_ambientGain) _ambientGain.gain.value = v / 100 * 0.15;
            },
        });
    }

    if (window.slopsmith && window.slopsmith.audio) {
        _registerFader();
    } else {
        window.addEventListener('slopsmith:audio:ready', _registerFader, { once: true });
    }

    // ── Start RAF ─────────────────────────────────────────────────────────────

    _frame();

    // ── Keyboard shortcut ─────────────────────────────────────────────────────

    if (typeof window.registerShortcut === 'function') {
        window.registerShortcut({
            key: 'a',
            description: 'Toggle Ambiance effects',
            scope: 'player',
            handler: () => {
                const cur = _lsBool(LS.master, true);
                _lsSet(LS.master, !cur);
                _wrap.style.display = _lsBool(LS.master, true) ? '' : 'none';
                const btn = document.getElementById('ambiance-toggle-btn');
                if (btn) {
                    const en = _lsBool(LS.master, true);
                    btn.style.background = en ? '#303050' : '#1e1e2e';
                    btn.style.color = en ? '#a0b0ff' : '#666';
                }
            },
        });
    }

    // Expose for settings panel
    window.ambianceApplySettings = function () {
        _applyVenue();
        if (_songLoaded) {
            _initFog();
            if (_lsBool(LS.crowdEnabled, true)) {
                _buildCrowd();
                _crowd.style.display = '';
            } else {
                _crowd.style.display = 'none';
            }
        }
        if (_ambientGain) _ambientGain.gain.value = _lsNum(LS.crowdVolume, 40) / 100 * 0.15;
        if (_lsBool(LS.crowdAudio, true)) _startAmbient();
        else _stopAmbient();
        const enabled = _lsBool(LS.master, true);
        _wrap.style.display = enabled ? '' : 'none';
        const btn = document.getElementById('ambiance-toggle-btn');
        if (btn) {
            btn.style.background = enabled ? '#303050' : '#1e1e2e';
            btn.style.color = enabled ? '#a0b0ff' : '#666';
        }
    };

})();
