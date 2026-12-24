(() => {
    'use strict';


    const $ = (id) => document.getElementById(id);
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const roundRectPath = (ctx, x, y, w, h, r) => {
        const rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, w, h, rad);
        } else {
            ctx.moveTo(x + rad, y);
            ctx.arcTo(x + w, y, x + w, y + h, rad);
            ctx.arcTo(x + w, y + h, x, y + h, rad);
            ctx.arcTo(x, y + h, x, y, rad);
            ctx.arcTo(x, y, x + w, y, rad);
            ctx.closePath();
        }
    };
    const safeGetLS = (k) => { try { return localStorage.getItem(k); } catch (_e) { return null; } };
    const safeSetLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_e) { } };
    const safeReplaceUrl = (u) => { try { history.replaceState(null, '', u); } catch (_e) { } };
    const randCode = (len = 4) => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let s = '';
        for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
        return s;
    };
    const sanitizeRoom = (r) => (r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'FX01';

    let toastTimer = 0;
    function showToast(msg) {
        const el = $('toast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
    }

    function buildRoleUrl(mode, room) {
        const url = new URL(window.location.href);
        url.searchParams.set('mode', mode);
        url.searchParams.set('room', sanitizeRoom(room));
        return url.toString();
    }

    function tryCopy(text, okMsg = 'Copied to clipboard!') {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
        } else fallbackCopy(text, okMsg);
    }
    function fallbackCopy(text, okMsg) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); showToast(okMsg); } catch (_e) { showToast('Copy failed — use address bar'); }
        document.body.removeChild(ta);
    }
    function haptic(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_e) { } }


    const KPI_KEY = 'frostx_campaign_kpi_v1';
    const LB_KEY = 'frostx_campaign_lb_v1';

    const defaultKPI = () => ({
        plays: 0, sprintPlays: 0, endlessPlays: 0,
        totalScore: 0, bestScore: 0, cansCollected: 0,
        rewardsUnlocked: 0, promoCopies: 0, shareExports: 0, demoOptIns: 0
    });
    let kpi = defaultKPI();
    try { kpi = Object.assign(defaultKPI(), JSON.parse(safeGetLS(KPI_KEY) || '{}')); } catch (_e) { }
    const saveKPI = () => safeSetLS(KPI_KEY, JSON.stringify(kpi));

    const SEED_LB = [
        { name: 'VEX', mode: 'sprint', cans: 18, score: 52400 },
        { name: 'KAI', mode: 'sprint', cans: 14, score: 41200 },
        { name: 'NOVA', mode: 'endless', cans: 12, score: 34850 },
        { name: 'ZED', mode: 'sprint', cans: 10, score: 26300 },
        { name: 'MIRA', mode: 'endless', cans: 7, score: 17900 }
    ];
    function loadLB() {
        try {
            const parsed = JSON.parse(safeGetLS(LB_KEY) || 'null');
            if (Array.isArray(parsed) && parsed.length) return parsed;
        } catch (_e) { }
        return SEED_LB.slice();
    }
    function saveLB(rows) {
        safeSetLS(LB_KEY, JSON.stringify(rows.slice(0, 12)));
    }
    function renderLB(highlightName = '', highlightScore = -1) {
        const rows = loadLB().sort((a, b) => b.score - a.score).slice(0, 10);
        const body = $('lb-tbody');
        body.innerHTML = '';
        rows.forEach((r, idx) => {
            const tr = document.createElement('tr');
            if (r.name === highlightName && r.score === highlightScore) tr.className = 'me';
            tr.innerHTML = `<td class="mono">${idx + 1}</td><td>${escapeHtml(r.name)}</td><td style="text-transform:uppercase;font-size:10px;color:var(--muted);">${r.mode}</td><td class="mono">${r.cans}</td><td class="mono" style="color:var(--cyan-soft);">${Number(r.score).toLocaleString()}</td>`;
            body.appendChild(tr);
        });
    }
    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function evaluateReward(score) {
        if (score >= 45000) return { rank: 'S+', cls: 's', tier: 'ABSOLUTE ZERO LEGEND', offer: '25% OFF + FREE CHILL PACK' };
        if (score >= 28000) return { rank: 'S', cls: 's', tier: 'FROSTBYTE CHAMPION', offer: '20% OFF FROSTX ZERO' };
        if (score >= 15000) return { rank: 'A', cls: 'a', tier: 'SUB-ZERO RACER', offer: '15% OFF FROSTX ZERO' };
        if (score >= 6000) return { rank: 'B', cls: 'b', tier: 'CRYO CHALLENGER', offer: '10% OFF FROSTX ZERO' };
        return { rank: 'C', cls: 'c', tier: 'FRESH START', offer: '10% OFF WELCOME DROP' };
    }

    function generateShareCardPNG(run) {
        const c = document.createElement('canvas');
        c.width = 1080; c.height = 1350;
        const ctx = c.getContext('2d');


        const bg = ctx.createLinearGradient(0, 0, 0, 1350);
        bg.addColorStop(0, '#040b18'); bg.addColorStop(0.5, '#092242'); bg.addColorStop(1, '#030812');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);


        const rg = ctx.createRadialGradient(540, 420, 40, 540, 420, 520);
        rg.addColorStop(0, 'rgba(0,229,255,0.28)'); rg.addColorStop(1, 'transparent');
        ctx.fillStyle = rg; ctx.fillRect(0, 0, 1080, 1350);


        ctx.strokeStyle = 'rgba(0,229,255,0.45)';
        ctx.lineWidth = 4;
        ctx.strokeRect(56, 56, 968, 1238);


        ctx.strokeStyle = 'rgba(0,229,255,0.16)';
        ctx.lineWidth = 2;
        for (let i = -8; i <= 8; i++) {
            ctx.beginPath(); ctx.moveTo(540 + i * 32, 920); ctx.lineTo(540 + i * 190, 1294); ctx.stroke();
        }
        for (let i = 0; i < 10; i++) {
            const y = 920 + Math.pow(i / 9, 2.2) * 374;
            ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(1024, y); ctx.stroke();
        }


        ctx.fillStyle = '#00e5ff';
        ctx.font = '900 32px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('FROSTX ZERO  •  CRYO EDITION', 540, 148);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'italic 900 84px system-ui, sans-serif';
        ctx.fillText('NITRO RUSH', 540, 248);


        ctx.fillStyle = 'rgba(0,229,255,0.16)';
        ctx.strokeStyle = run.rank.startsWith('S') ? '#ffd86b' : '#00e5ff';
        ctx.lineWidth = 6;
        roundRectPath(ctx, 410, 310, 260, 200, 36); ctx.fill(); ctx.stroke();
        ctx.fillStyle = run.rank.startsWith('S') ? '#ffd86b' : '#ffffff';
        ctx.font = 'italic 900 112px system-ui, sans-serif';
        ctx.fillText(run.rank, 540, 446);

        ctx.fillStyle = '#8bf5ff';
        ctx.font = '800 30px system-ui, sans-serif';
        ctx.fillText(run.tier, 540, 568);


        ctx.fillStyle = '#ffffff';
        ctx.font = '900 92px ui-monospace, monospace';
        ctx.fillText(run.score.toLocaleString(), 540, 675);
        ctx.fillStyle = '#8fb2ce';
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.fillText('FINAL CAMPAIGN SCORE  •  ' + run.mode.toUpperCase(), 540, 718);


        const items = [
            ['DIST', run.dist + ' km'],
            ['TOP', run.topKmh + ' km/h'],
            ['CANS', String(run.cans)],
            ['COMBO', 'x' + run.maxCombo]
        ];
        items.forEach(([k, v], i) => {
            const bx = 110 + i * 222;
            ctx.fillStyle = 'rgba(6,20,40,0.88)';
            ctx.strokeStyle = 'rgba(135,222,255,0.28)';
            ctx.lineWidth = 2;
            roundRectPath(ctx, bx, 765, 198, 120, 18); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#8fb2ce'; ctx.font = '800 20px system-ui, sans-serif'; ctx.fillText(k, bx + 99, 808);
            ctx.fillStyle = '#00e5ff'; ctx.font = '900 36px ui-monospace, monospace'; ctx.fillText(v, bx + 99, 858);
        });


        ctx.fillStyle = 'rgba(5,16,32,0.92)';
        ctx.strokeStyle = '#3df5a7';
        ctx.lineWidth = 3;
        roundRectPath(ctx, 140, 1020, 800, 170, 24); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3df5a7'; ctx.font = '800 24px system-ui, sans-serif';
        ctx.fillText('REWARD UNLOCKED: ' + run.offer, 540, 1082);
        ctx.fillStyle = '#ffffff'; ctx.font = '900 48px ui-monospace, monospace';
        ctx.fillText(run.code, 540, 1146);

        ctx.fillStyle = '#8fb2ce'; ctx.font = '700 22px system-ui, sans-serif';
        ctx.fillText('Two Screens Experience  •  Demo Campaign Card', 540, 1252);

        const a = document.createElement('a');
        a.download = `frostx-nitro-rush-${run.rank.toLowerCase().replace('+', 'plus')}.png`;
        a.href = c.toDataURL('image/png');
        a.click();
        kpi.shareExports += 1; saveKPI(); updateKPIDrawer();
        showToast('Share card downloaded!');
    }


    class LinkBus {
        constructor(role, room) {
            this.role = role;
            this.room = sanitizeRoom(room);
            this.id = Math.random().toString(36).slice(2, 10);
            this.seq = 0;
            this.seen = new Map();
            this.handlers = new Set();
            this.peerWindows = new Set();
            this.peerInfo = null;
            this.lastPeerAt = 0;
            this.transport = '';
            this.rtt = null;
            this.bc = null;
            this.lsKey = 'frostx_bus_' + this.room;

            try {
                if (typeof BroadcastChannel !== 'undefined') {
                    this.bc = new BroadcastChannel('frostx_ch_' + this.room);
                    this.bc.onmessage = (e) => this._receive(e.data, 'channel');
                }
            } catch (_e) { }

            this._onStorage = (e) => {
                if (e.key !== this.lsKey || !e.newValue) return;
                try { this._receive(JSON.parse(e.newValue), 'storage'); } catch (_e) { }
            };
            this._onMessage = (e) => {
                const d = e.data;
                if (d && d.__frostx && d.room === this.room) {
                    if (e.source && e.source !== window) this.peerWindows.add(e.source);
                    this._receive(d, 'direct');
                }
            };

            window.addEventListener('storage', this._onStorage);
            window.addEventListener('message', this._onMessage);
            if (window.opener && !window.opener.closed) this.peerWindows.add(window.opener);

            this._hbTimer = setInterval(() => {
                this.send('hello', { role: this.role });
                if (this.peerInfo && Date.now() - this.lastPeerAt > 3600) {
                    this.peerInfo = null; this.rtt = null;
                    this._emit('peer', { connected: false });
                }
            }, 900);
            this._pingTimer = setInterval(() => {
                if (this.isConnected()) this.send('ping', { ts: performance.now() });
            }, 1400);

            this.send('hello', { role: this.role });
        }
        attachWindow(win) {
            if (win && win !== window) {
                this.peerWindows.add(win);
                this.send('hello', { role: this.role });
            }
        }
        setRole(role) { this.role = role; this.send('hello', { role }); }
        on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
        _emit(type, data) { for (const fn of this.handlers) fn(type, data); }
        isConnected() { return !!this.peerInfo && (Date.now() - this.lastPeerAt < 3600); }
        send(type, payload = {}) {
            const msg = { __frostx: 1, room: this.room, from: this.id, role: this.role, mid: this.id + ':' + (++this.seq), type, payload, t: Date.now() };
            if (this.bc) { try { this.bc.postMessage(msg); } catch (_e) { } }
            for (const w of Array.from(this.peerWindows)) {
                try { if (w.closed) { this.peerWindows.delete(w); continue; } w.postMessage(msg, '*'); }
                catch (_e) { this.peerWindows.delete(w); }
            }
            const fast = this.transport === 'channel' || this.transport === 'direct';
            if (!((type === 'input' || type === 'telemetry') && fast)) {
                safeSetLS(this.lsKey, JSON.stringify(msg));
            }
        }
        _receive(msg, via) {
            if (!msg || !msg.__frostx || msg.room !== this.room || msg.from === this.id) return;
            if (this.seen.has(msg.mid)) return;
            this.seen.set(msg.mid, msg.t);
            if (this.seen.size > 180) this.seen.delete(this.seen.keys().next().value);

            const match = this.role === 'lobby' ||
                (this.role === 'game' && msg.role === 'controller') ||
                (this.role === 'controller' && msg.role === 'game');
            if (match) {
                const was = this.isConnected();
                this.peerInfo = { id: msg.from, role: msg.role };
                this.lastPeerAt = Date.now();
                this.transport = via;
                if (!was) {
                    this._emit('peer', { connected: true, role: msg.role, via });
                    this.send('hello', { role: this.role });
                }
            }
            if (msg.type === 'ping') { this.send('pong', { ts: msg.payload.ts }); return; }
            if (msg.type === 'pong' && typeof msg.payload.ts === 'number') {
                this.rtt = clamp(Math.round(performance.now() - msg.payload.ts), 0, 999);
                this._emit('ping', { rtt: this.rtt, via: this.transport });
                return;
            }
            if (msg.type === 'hello') return;
            this._emit(msg.type, msg.payload);
        }
        destroy() {
            clearInterval(this._hbTimer);
            clearInterval(this._pingTimer);
            window.removeEventListener('storage', this._onStorage);
            window.removeEventListener('message', this._onMessage);
            if (this.bc) { try { this.bc.close(); } catch (_e) { } }
        }
    }


    class SoundFX {
        constructor() { this.ctx = null; this.muted = false; this.ready = false; }
        unlock() {
            if (this.ready) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); return; }
            try {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
                this.master = this.ctx.createGain();
                this.master.gain.value = this.muted ? 0 : 0.3;
                this.master.connect(this.ctx.destination);

                this.engFilter = this.ctx.createBiquadFilter();
                this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 340;
                this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
                this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth'; this.engOsc.frequency.value = 55;
                this.engOsc2 = this.ctx.createOscillator(); this.engOsc2.type = 'triangle'; this.engOsc2.frequency.value = 110;
                this.engOsc.connect(this.engFilter); this.engOsc2.connect(this.engFilter);
                this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
                this.engOsc.start(); this.engOsc2.start();

                const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
                const d = buf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                this.nSrc = this.ctx.createBufferSource(); this.nSrc.buffer = buf; this.nSrc.loop = true;
                this.nFilt = this.ctx.createBiquadFilter(); this.nFilt.type = 'bandpass'; this.nFilt.frequency.value = 900;
                this.nGain = this.ctx.createGain(); this.nGain.gain.value = 0;
                this.nSrc.connect(this.nFilt); this.nFilt.connect(this.nGain); this.nGain.connect(this.master);
                this.nSrc.start();
                this.ready = true;
            } catch (_e) { }
        }
        setMuted(m) { this.muted = m; if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.3, this.ctx.currentTime, 0.04); }
        updateDrive(sr, boosting, drifting, active) {
            if (!this.ready || !this.ctx) return;
            const now = this.ctx.currentTime;
            if (!active) { this.engGain.gain.setTargetAtTime(0, now, 0.08); this.nGain.gain.setTargetAtTime(0, now, 0.06); return; }
            const base = 48 + sr * 118 + (boosting ? 36 : 0);
            this.engOsc.frequency.setTargetAtTime(base, now, 0.05);
            this.engOsc2.frequency.setTargetAtTime(base * 2.02, now, 0.05);
            this.engFilter.frequency.setTargetAtTime(240 + sr * 900 + (boosting ? 620 : 0), now, 0.06);
            this.engGain.gain.setTargetAtTime(0.08 + sr * 0.11 + (boosting ? 0.06 : 0), now, 0.06);
            if (boosting) { this.nFilt.frequency.setTargetAtTime(700 + sr * 600, now, 0.05); this.nFilt.Q.setTargetAtTime(0.7, now, 0.05); this.nGain.gain.setTargetAtTime(0.21, now, 0.05); }
            else if (drifting && sr > 0.25) { this.nFilt.frequency.setTargetAtTime(2100, now, 0.05); this.nFilt.Q.setTargetAtTime(2.6, now, 0.05); this.nGain.gain.setTargetAtTime(0.09, now, 0.05); }
            else this.nGain.gain.setTargetAtTime(0, now, 0.08);
        }
        tone(freq, endFreq, dur, type = 'sine', vol = 0.22, delay = 0) {
            if (!this.ready || this.muted || !this.ctx) return;
            const now = this.ctx.currentTime + delay;
            const o = this.ctx.createOscillator(), g = this.ctx.createGain();
            o.type = type; o.frequency.setValueAtTime(freq, now);
            if (endFreq && endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
            g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(vol, now + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            o.connect(g); g.connect(this.master); o.start(now); o.stop(now + dur + 0.02);
        }
        can(combo) { const r = 520 + Math.min(combo, 10) * 52; this.tone(r, r * 1.45, 0.13, 'triangle', 0.24); this.tone(r * 1.5, r * 2, 0.18, 'sine', 0.16, 0.05); }
        pass() { this.tone(360, 140, 0.2, 'sawtooth', 0.11); this.tone(720, 960, 0.14, 'triangle', 0.11, 0.04); }
        crash() { this.tone(180, 42, 0.34, 'sawtooth', 0.35); this.tone(95, 28, 0.4, 'square', 0.22); }
        horn() { this.tone(440, 440, 0.24, 'sawtooth', 0.16); this.tone(554.37, 554.37, 0.24, 'sawtooth', 0.14); }
        beep(go = false) { this.tone(go ? 880 : 440, go ? 1174 : 440, go ? 0.28 : 0.12, 'triangle', 0.26); }
        checkpoint() { this.tone(523.25, 523.25, 0.12, 'triangle', 0.22, 0); this.tone(659.25, 659.25, 0.12, 'triangle', 0.22, 0.08); this.tone(783.99, 1046.5, 0.26, 'triangle', 0.24, 0.16); }
        finish() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.22, i * 0.09)); }
    }


    let landingRaf = 0;
    function startLandingBg() {
        const c = $('landing-bg'), ctx = c.getContext('2d');
        let t = 0;
        const resize = () => {
            c.width = window.innerWidth * devicePixelRatio; c.height = window.innerHeight * devicePixelRatio;
            ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        };
        resize();
        window.addEventListener('resize', resize);
        const draw = () => {
            if ($('screen-landing').classList.contains('hidden')) { window.removeEventListener('resize', resize); return; }
            t += 0.014;
            const w = window.innerWidth, h = window.innerHeight, hor = h * 0.54;
            ctx.clearRect(0, 0, w, h);
            const hg = ctx.createRadialGradient(w * 0.55, hor, 10, w * 0.55, hor, w * 0.55);
            hg.addColorStop(0, 'rgba(0,229,255,0.2)'); hg.addColorStop(0.5, 'rgba(124,92,255,0.08)'); hg.addColorStop(1, 'transparent');
            ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = 'rgba(0,229,255,0.16)'; ctx.lineWidth = 1;
            for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(w * 0.5 + i * 18, hor); ctx.lineTo(w * 0.5 + i * 170, h + 40); ctx.stroke(); }
            const scroll = (t * 0.85) % 1;
            for (let i = 0; i < 16; i++) {
                const z = (i + scroll) / 16, y = hor + Math.pow(z, 2.35) * (h - hor + 20);
                ctx.strokeStyle = `rgba(0,229,255,${0.05 + z * 0.25})`;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
            }
            landingRaf = requestAnimationFrame(draw);
        };
        draw();
    }


    const BILLBOARD_COPY = [
        { top: 'FROSTX ZERO', bot: 'SUB-ZERO BOOST', col: '#00e5ff' },
        { top: '0G SUGAR', bot: '100% NITRO RUSH', col: '#3df5a7' },
        { top: 'CRYO EDITION', bot: 'TWO SCREENS LIVE', col: '#7c5cff' },
        { top: 'ICE COLD ENERGY', bot: '250ML LIMITED DROP', col: '#ffb020' }
    ];

    const COMBO_LABEL = (c) => c >= 10 ? 'ABS ZERO' : c >= 6 ? 'FROSTBYTE' : c >= 4 ? 'SUB-ZERO' : c >= 2 ? 'CHILL' : '';

    class FrostXGame {
        constructor(canvas, bus, sfx, mode = 'sprint') {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.bus = bus;
            this.sfx = sfx;
            this.gameMode = mode; // 'sprint' | 'endless'

            this.segLen = 200; this.roadWidth = 2000; this.rumbleLen = 3;
            this.camHeight = 1050; this.fov = 100;
            this.camDepth = 1 / Math.tan((this.fov / 2) * Math.PI / 180);
            this.playerZ = 1120; this.drawDist = 155;

            this.segments = []; this.cars = []; this.cans = []; this.particles = []; this.stars = []; this.boostLines = [];
            this.trackLength = 0;

            this.state = 'menu';
            this.position = 0; this.playerX = 0; this.speed = 0;
            this.baseMaxSpeed = 18500; this.nitroMaxSpeed = 27500;
            this.score = 0; this.bestScore = Number(safeGetLS('frostx_best_score') || 0);
            this.distance = 0; this.sector = 1; this.sectorLen = 2200;
            this.topKmh = 0; this.shields = 3; this.timeLeft = 90;
            this.cansCollected = 0; this.closePasses = 0; this.maxCombo = 1;
            this.invulnTimer = 0; this.nitro = 65; this.boosting = false; this.drifting = false;
            this.steerVisual = 0; this.combo = 1; this.comboTimer = 0;
            this.shake = 0; this.hornTimer = 0; this.countdownTimer = 0; this.lastBeat = 4;
            this.skyOffset = 0; this.time = 0; this.lastFrame = 0; this.lastTelemetry = 0;
            this.running = false; this.raf = 0; this.calloutTimer = 0; this.hitFlash = 0;
            this.fps = 60; this.fpsAcc = 0; this.fpsFrames = 0;
            this.lastRunResult = null;

            this.remoteInput = { steer: 0, gas: false, nitro: false, drift: false, ts: 0 };
            this.keys = { left: false, right: false, gas: false, nitro: false, drift: false };
            this.touch = { left: false, right: false, gas: false, nitro: false, drift: false };

            this._buildStars(); this._buildBoostLines(); this._buildTrack(); this._bindEvents(); this.resize();
            this._syncModeUI();
        }

        _buildStars() {
            this.stars = Array.from({ length: 85 }, () => ({ x: Math.random(), y: Math.random() * 0.44, r: 0.7 + Math.random() * 1.7, tw: Math.random() * 6.28 }));
        }
        _buildBoostLines() {
            this.boostLines = Array.from({ length: 28 }, () => ({ angle: Math.random() * 6.28, dist: 0.15 + Math.random() * 0.65, len: 0.1 + Math.random() * 0.25, speed: 1.8 + Math.random() * 2.2 }));
        }
        _addSegment(curve, y) {
            const n = this.segments.length, lastY = n > 0 ? this.segments[n - 1].p2.world.y : 0;
            this.segments.push({
                index: n,
                p1: { world: { x: 0, y: lastY, z: n * this.segLen }, screen: {} },
                p2: { world: { x: 0, y, z: (n + 1) * this.segLen }, screen: {} },
                curve, props: [], billboard: null, checkpoint: false, boostPad: false, boostOffset: 0, clip: 0, colorSet: Math.floor(n / this.rumbleLen) % 2
            });
        }
        _addRoad(enter, hold, leave, curve, yDelta = 0) {
            const sy = this.segments.length ? this.segments[this.segments.length - 1].p2.world.y : 0;
            const ey = sy + yDelta * this.segLen, total = enter + hold + leave;
            for (let n = 0; n < enter; n++) this._addSegment(lerp(0, curve, n / enter), lerp(sy, ey, (1 - Math.cos((n / total) * Math.PI)) / 2));
            for (let n = 0; n < hold; n++) this._addSegment(curve, lerp(sy, ey, (1 - Math.cos(((enter + n) / total) * Math.PI)) / 2));
            for (let n = 0; n < leave; n++) this._addSegment(lerp(curve, 0, n / leave), lerp(sy, ey, (1 - Math.cos(((enter + hold + n) / total) * Math.PI)) / 2));
        }
        _buildTrack() {
            this.segments = [];
            this._addRoad(10, 40, 10, 0, 0);
            this._addRoad(18, 38, 18, 2.4, 24);
            this._addRoad(12, 26, 12, -1.6, -24);
            this._addRoad(20, 42, 20, -3.2, 30);
            this._addRoad(14, 30, 14, 0, -30);
            this._addRoad(18, 36, 18, 3.6, 18);
            this._addRoad(16, 28, 16, -2.6, -18);
            this._addRoad(12, 34, 12, 1.4, 0);
            const lastY = this.segments[this.segments.length - 1].p2.world.y;
            for (let i = 0; i < 28; i++) this._addSegment(0, lerp(lastY, 0, (i + 1) / 28));
            this.trackLength = this.segments.length * this.segLen;

            let bbIdx = 0;
            for (let i = 0; i < this.segments.length; i++) {
                const s = this.segments[i];
                if (i % 7 === 0) { s.props.push({ type: 'pylon', offset: -1.32 }, { type: 'pylon', offset: 1.32 }); }
                if (i % 13 === 0) { s.props.push({ type: 'pine', offset: -(1.95 + (i % 5) * 0.25) }, { type: 'pine', offset: 1.95 + ((i + 2) % 5) * 0.25 }); }
                if (i % 21 === 0) { s.props.push({ type: 'crystal', offset: (i % 2 === 0 ? -1 : 1) * (1.72 + (i % 3) * 0.35) }); }
                if (i > 10 && i % 44 === 0) {
                    s.billboard = { side: (bbIdx % 2 === 0 ? -1 : 1), copy: BILLBOARD_COPY[bbIdx % BILLBOARD_COPY.length] };
                    bbIdx++;
                }
                if (i > 20 && i % 85 === 0) { s.boostPad = true; s.boostOffset = [-0.52, 0, 0.52][Math.floor(i / 85) % 3]; }
                if (i === 18 || i === Math.floor(this.segments.length / 2)) s.checkpoint = true;
            }
            this._populateTraffic();
        }
        _populateTraffic() {
            const colors = ['#ff4b72', '#ffb020', '#9b72ff', '#45e5c4', '#ff7b54'];
            const lanes = [-0.62, 0, 0.62];
            this.cars = Array.from({ length: 20 }, (_, i) => ({
                z: ((i + 1) * (this.trackLength / 20) + Math.random() * 600) % this.trackLength,
                offset: lanes[Math.floor(Math.random() * 3)],
                speed: 3800 + Math.random() * 2900,
                color: colors[i % colors.length],
                passed: false
            }));
            this.cans = Array.from({ length: 26 }, (_, i) => ({
                z: ((i + 0.5) * (this.trackLength / 26)) % this.trackLength,
                offset: lanes[Math.floor(Math.random() * 3)],
                collected: false, respawn: 0
            }));
        }

        _syncModeUI() {
            $('menu-mode-title').textContent = this.gameMode === 'sprint' ? 'CAMPAIGN SPRINT • 90S' : 'ENDLESS RUSH';
            $('hud-timer-wrap').classList.toggle('hidden', this.gameMode !== 'sprint');
            $('btn-go-switch-mode').textContent = this.gameMode === 'sprint' ? 'Try Endless Rush' : 'Try 90s Sprint';
        }

        _bindEvents() {
            this._onResize = () => this.resize();
            this._onKeyDown = (e) => {
                if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
                if (e.code === 'Escape' && closeTopOverlay()) return;
                this.sfx.unlock();
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
                if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
                if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.gas = true;
                if (e.code === 'Space') this.keys.nitro = true;
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.drift = true;
                if (e.code === 'KeyH') this.triggerHorn();
                if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
                if (e.code === 'Enter' && (this.state === 'menu' || this.state === 'gameover')) this.startRace();
            };
            this._onKeyUp = (e) => {
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
                if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
                if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.gas = false;
                if (e.code === 'Space') this.keys.nitro = false;
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.drift = false;
            };
            this._onBlur = () => {
                this.keys.left = this.keys.right = this.keys.gas = this.keys.nitro = this.keys.drift = false;
                this.touch.left = this.touch.right = this.touch.gas = this.touch.nitro = this.touch.drift = false;
                document.querySelectorAll('#game-touch-pad .pressed').forEach((el) => el.classList.remove('pressed'));
            };
            window.addEventListener('resize', this._onResize);
            window.addEventListener('keydown', this._onKeyDown);
            window.addEventListener('keyup', this._onKeyUp);
            window.addEventListener('blur', this._onBlur);

            this._bindTouchBtn('touch-left', 'left');
            this._bindTouchBtn('touch-right', 'right');
            this._bindTouchBtn('touch-gas', 'gas');
            this._bindTouchBtn('touch-brake', 'drift');
            this._bindTouchBtn('touch-nitro', 'nitro');

            this.unsub = this.bus.on((type, p) => {
                if (type === 'input') {
                    this.remoteInput = {
                        steer: clamp(Number(p.steer) || 0, -1, 1),
                        gas: !!p.gas,
                        nitro: !!p.nitro,
                        drift: !!p.drift,
                        ts: Date.now()
                    };
                } else if (type === 'cmd') {
                    this.sfx.unlock();
                    if (p.action === 'start' || p.action === 'restart') this.startRace();
                    else if (p.action === 'pause') this.togglePause();
                    else if (p.action === 'horn') this.triggerHorn();
                } else if (type === 'peer') {
                    this.updateLinkUI();
                    if (p.connected) { showToast('Controller linked live!'); this.pushTelemetry(true); }
                } else if (type === 'ping') this.updateLinkUI();
            });
        }

        updateLinkUI() {
            const linked = this.bus.isConnected();
            const rtt = this.bus.rtt !== null ? ` • ${this.bus.rtt}ms` : '';
            $('menu-room-code').textContent = this.bus.room;
            $('game-link-dot').className = linked ? 'dot live' : 'dot waiting';
            $('game-link-text').innerHTML = linked
                ? `Live${rtt} • <strong class="mono" id="game-room-badge">${this.bus.room}</strong>`
                : `Waiting • <strong class="mono" id="game-room-badge">${this.bus.room}</strong>`;
            $('menu-link-dot').className = linked ? 'dot live' : 'dot waiting';
            $('menu-link-text').textContent = linked ? `Controller linked live${rtt}` : 'Pair a controller or drive solo';
        }

        resize() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.width = window.innerWidth; this.height = window.innerHeight;
            this.canvas.width = Math.floor(this.width * dpr); this.canvas.height = Math.floor(this.height * dpr);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        start() {
            if (this.running) return;
            this.running = true; this.lastFrame = performance.now();
            this.updateLinkUI(); this._syncOverlays();
            const loop = (now) => {
                if (!this.running) return;
                const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
                this.lastFrame = now;
                this.fpsAcc += dt; this.fpsFrames++;
                if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsFrames / this.fpsAcc); this.fpsAcc = 0; this.fpsFrames = 0; }
                this.update(dt, now);
                this.render();
                this.raf = requestAnimationFrame(loop);
            };
            this.raf = requestAnimationFrame(loop);
        }

        _bindTouchBtn(id, field) {
            const el = $(id);
            if (!el) return;
            const down = (e) => {
                e.preventDefault();
                this.sfx.unlock();
                try { el.setPointerCapture(e.pointerId); } catch (_e) {}
                this.touch[field] = true;
                el.classList.add('pressed');
            };
            const up = () => {
                this.touch[field] = false;
                el.classList.remove('pressed');
            };
            el.addEventListener('pointerdown', down);
            el.addEventListener('pointerup', up);
            el.addEventListener('pointercancel', up);
            el._fxDown = down;
            el._fxUp = up;
        }

        destroy() {
            this.running = false; cancelAnimationFrame(this.raf);
            window.removeEventListener('resize', this._onResize);
            window.removeEventListener('keydown', this._onKeyDown);
            window.removeEventListener('keyup', this._onKeyUp);
            window.removeEventListener('blur', this._onBlur);
            ['touch-left', 'touch-right', 'touch-gas', 'touch-brake', 'touch-nitro'].forEach((id) => {
                const el = $(id);
                if (!el || !el._fxDown) return;
                el.removeEventListener('pointerdown', el._fxDown);
                el.removeEventListener('pointerup', el._fxUp);
                el.removeEventListener('pointercancel', el._fxUp);
            });
            if (this.unsub) this.unsub();
            this.sfx.updateDrive(0, false, false, false);
        }

        switchMode(mode) {
            this.gameMode = mode;
            selectedGameMode = mode;
            document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.gameMode === mode));
            this._syncModeUI();
            this.startRace();
        }

        startRace() {
            this.sfx.unlock();
            this.position = 0; this.playerX = 0; this.speed = 0; this.score = 0;
            this.distance = 0; this.sector = 1; this.topKmh = 0;
            this.shields = 3; this.timeLeft = 90;
            this.cansCollected = 0; this.closePasses = 0; this.maxCombo = 1;
            this.invulnTimer = 0; this.nitro = 65; this.boosting = false; this.drifting = false;
            this.combo = 1; this.comboTimer = 0; this.shake = 0; this.hitFlash = 0; this.particles = [];
            this._populateTraffic();
            this.state = 'countdown'; this.countdownTimer = 2.6; this.lastBeat = 4;

            $('form-claim').classList.add('hidden');
            $('claim-done').classList.add('hidden');
            $('btn-toggle-claim').classList.remove('hidden');
            $('claim-status-note').textContent = '';
            $('btn-save-lb').disabled = false;
            $('btn-save-lb').textContent = 'Save Score';
            this._updateHUD(0); this._syncOverlays(); this.pushTelemetry(true);
        }

        togglePause() {
            if (this.state === 'playing') { this.state = 'paused'; this.sfx.updateDrive(0, false, false, false); this._syncOverlays(); this.pushTelemetry(true); }
            else if (this.state === 'paused') { this.state = 'playing'; this._syncOverlays(); this.pushTelemetry(true); }
        }

        triggerHorn() {
            this.hornTimer = 0.45; this.sfx.horn();
            this.showCallout('BEEP BEEP!', 'mint', 0.55);
        }

        showCallout(text, color = '', duration = 1.0) {
            const el = $('game-callout');
            el.textContent = text; el.className = 'callout show' + (color ? ' ' + color : '');
            this.calloutTimer = duration;
        }

        _syncOverlays() {
            $('overlay-menu').classList.toggle('hidden', this.state !== 'menu');
            $('overlay-pause').classList.toggle('hidden', this.state !== 'paused');
            $('overlay-gameover').classList.toggle('hidden', this.state !== 'gameover');
            $('btn-game-pause').textContent = this.state === 'paused' ? '▶' : '⏸';
        }

        _getInput() {
            const rf = Date.now() - this.remoteInput.ts < 800;
            const localSteer = ((this.keys.right || this.touch.right) ? 1 : 0) - ((this.keys.left || this.touch.left) ? 1 : 0);
            const steer = rf && Math.abs(this.remoteInput.steer) > 0.01 ? this.remoteInput.steer : localSteer;
            return {
                steer,
                gas: this.keys.gas || this.touch.gas || (rf && this.remoteInput.gas),
                nitro: this.keys.nitro || this.touch.nitro || (rf && this.remoteInput.nitro),
                drift: this.keys.drift || this.touch.drift || (rf && this.remoteInput.drift)
            };
        }

        _spawnSpark(x, y, vx, vy, color, size = 3, life = 0.45) {
            if (this.particles.length > 140) this.particles.shift();
            this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
        }

        update(dt, now) {
            this.time += dt;
            if (this.calloutTimer > 0) { this.calloutTimer -= dt; if (this.calloutTimer <= 0) $('game-callout').classList.remove('show'); }
            if (this.hornTimer > 0) this.hornTimer -= dt;
            if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.8);
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
            if (this.invulnTimer > 0) this.invulnTimer -= dt;

            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt;
                if (p.life <= 0) this.particles.splice(i, 1);
            }

            if (this.state === 'menu') {
                // Parked on the starting grid (never drives on its own)
                this.speed = 0;
                this.playerX = lerp(this.playerX, 0, dt * 6);
                this.steerVisual = lerp(this.steerVisual, 0, dt * 8);
                this.sfx.updateDrive(0, false, false, false);
                if (now - this.lastTelemetry > 140) this.pushTelemetry(false, now);
                return;
            }
            if (this.state === 'paused' || this.state === 'gameover') {
                this.sfx.updateDrive(0, false, false, false);
                if (now - this.lastTelemetry > 200) this.pushTelemetry(false, now);
                return;
            }
            if (this.state === 'countdown') {
                this.countdownTimer -= dt;
                const beat = Math.ceil(this.countdownTimer);
                if (beat !== this.lastBeat && beat >= 1 && beat <= 3) {
                    this.lastBeat = beat; this.sfx.beep(false); this.showCallout(String(beat), beat === 1 ? 'amber' : '', 0.72);
                }
                this.steerVisual = lerp(this.steerVisual, this._getInput().steer * 0.6, dt * 10);
                this.sfx.updateDrive(0.14, false, false, true);
                if (this.countdownTimer <= 0) {
                    this.state = 'playing'; this.sfx.beep(true); this.showCallout('GO!', 'mint', 0.85);
                    this.bus.send('event', { kind: 'go' });
                }
                if (now - this.lastTelemetry > 80) this.pushTelemetry(false, now);
                return;
            }


            if (this.gameMode === 'sprint') {
                this.timeLeft = Math.max(0, this.timeLeft - dt);
                if (this.timeLeft <= 0) { this._finishRun('SPRINT COMPLETE'); return; }
            }

            const inp = this._getInput();
            const seg = this._findSeg(this.position + this.playerZ);
            const canBoost = this.nitro > (this.boosting ? 0.5 : 8);
            this.boosting = inp.nitro && canBoost;
            this.drifting = inp.drift && this.speed > 2600;

            const sm = 1 + Math.min(this.sector - 1, 8) * 0.045;
            const maxSpd = (this.boosting ? this.nitroMaxSpeed : this.baseMaxSpeed) * sm * (this.drifting ? 0.82 : 1);

            // 100% manual throttle & braking — car stops cleanly when released
            if (this.boosting) {
                this.speed += 16500 * dt;
                if (this.speed > maxSpd) this.speed = lerp(this.speed, maxSpd, dt * 4);
            } else if (inp.drift) {
                // Hard brake / drift slowdown down to 0
                this.speed = Math.max(0, this.speed - 11500 * dt);
            } else if (inp.gas) {
                this.speed = Math.min(maxSpd, this.speed + 9600 * dt);
            } else {
                // Smooth coasting drag to full stop
                this.speed = Math.max(0, this.speed - 4800 * dt);
            }

            if (this.boosting) { this.nitro = Math.max(0, this.nitro - 28 * dt); this.shake = Math.max(this.shake, 0.22); }
            else if (this.drifting && Math.abs(inp.steer) > 0.15) {
                this.nitro = Math.min(100, this.nitro + 23 * dt);
                if (Math.random() < 0.72) {
                    this._spawnSpark(this.width * 0.5 + (Math.random() - 0.5) * 90, this.height * 0.86, -inp.steer * (140 + Math.random() * 140), -(60 + Math.random() * 110), Math.random() < 0.5 ? '#ffb020' : '#00e5ff', 3 + Math.random() * 2.5, 0.35);
                }
            } else this.nitro = Math.min(100, this.nitro + 3.4 * dt);

            if (seg.boostPad && Math.abs(this.playerX - seg.boostOffset) < 0.38) {
                this.nitro = Math.min(100, this.nitro + 220 * dt);
                this.speed = Math.min(this.nitroMaxSpeed * sm * 1.08, this.speed + 13500 * dt);
                if (this.calloutTimer <= 0.1) this.showCallout('CRYO PAD BOOST!', '', 0.6);
            }

            const sr = clamp(this.speed / (this.baseMaxSpeed * sm), 0, 1.6);
            this.playerX += inp.steer * (this.drifting ? 2.85 : 2.15) * Math.min(sr, 1.2) * dt;
            this.playerX -= (seg.curve * sr * (this.drifting ? 0.28 : 0.42)) * dt;

            if (Math.abs(this.playerX) > 1.06) {
                this.playerX = clamp(this.playerX, -1.16, 1.16);
                this.speed *= Math.pow(0.66, dt * 3);
                this.shake = Math.max(this.shake, 0.25);
                if (Math.random() < 0.65) this._spawnSpark(this.width * 0.5 + Math.sign(this.playerX) * 55, this.height * 0.87, -Math.sign(this.playerX) * (90 + Math.random() * 140), -(90 + Math.random() * 120), '#d9f4ff', 3.5, 0.4);
            }
            this.steerVisual = lerp(this.steerVisual, inp.steer * (this.drifting ? 1.45 : 1), dt * 12);

            this.position = (this.position + this.speed * dt) % this.trackLength;
            this.skyOffset += seg.curve * sr * 0.004 * dt * 60;

            const md = (this.speed * dt) / 110;
            this.distance += md;
            const ns = 1 + Math.floor(this.distance / this.sectorLen);
            if (ns > this.sector) {
                this.sector = ns; this.nitro = Math.min(100, this.nitro + 35); this.score += 1200 * this.sector;
                if (this.gameMode === 'sprint') this.timeLeft = Math.min(99, this.timeLeft + 10);
                this.sfx.checkpoint();
                this.showCallout(this.gameMode === 'sprint' ? `SECTOR ${this.sector} +10S!` : `SECTOR ${this.sector}!`, 'mint', 1.25);
                this.bus.send('event', { kind: 'checkpoint', sector: this.sector });
            }
            this.score += Math.round(md * (this.boosting ? 2.5 : 1.15) * this.combo);
            const kmh = Math.round(this.speed / 50);
            if (kmh > this.topKmh) this.topKmh = kmh;

            if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 1; }

            const pz = (this.position + this.playerZ) % this.trackLength;
            for (const car of this.cars) {
                car.z = (car.z + car.speed * dt) % this.trackLength;
                let dz = car.z - pz;
                if (dz < -this.trackLength / 2) dz += this.trackLength;
                if (dz > this.trackLength / 2) dz -= this.trackLength;
                if (dz > 300 && car.passed) car.passed = false;

                if (dz > -140 && dz < 210) {
                    const dx = Math.abs(this.playerX - car.offset);
                    if (dx < 0.27 && this.invulnTimer <= 0) {
                        this._handleHit(); car.z = (car.z + 900) % this.trackLength;
                    } else if (dx >= 0.27 && dx < 0.56 && !car.passed && dz < 100) {
                        car.passed = true; this.closePasses++;
                        this._bumpCombo(320, 'CLOSE PASS', 'amber');
                        this.nitro = Math.min(100, this.nitro + 12);
                        this.sfx.pass(); this.bus.send('event', { kind: 'pass' });
                    }
                }
            }

            for (const can of this.cans) {
                if (can.collected) { can.respawn -= dt; if (can.respawn <= 0) can.collected = false; continue; }
                let dz = can.z - pz;
                if (dz < -this.trackLength / 2) dz += this.trackLength;
                if (dz > this.trackLength / 2) dz -= this.trackLength;
                if (dz > -170 && dz < 230 && Math.abs(this.playerX - can.offset) < 0.36) {
                    can.collected = true; can.respawn = 11; this.cansCollected++;
                    this.nitro = Math.min(100, this.nitro + 24);
                    this._bumpCombo(250, 'CRYO CAN', '');
                    this.sfx.can(this.combo); this.bus.send('event', { kind: 'orb' });
                    for (let k = 0; k < 12; k++) {
                        const a = (Math.PI * 2 * k) / 12;
                        this._spawnSpark(this.width * 0.5 + (can.offset - this.playerX) * 140, this.height * 0.82, Math.cos(a) * (100 + Math.random() * 140), Math.sin(a) * (90 + Math.random() * 120) - 70, k % 2 ? '#63ffea' : '#fff', 3.5, 0.44);
                    }
                }
            }

            this._updateHUD(kmh);
            this.sfx.updateDrive(clamp(sr, 0, 1.3), this.boosting, this.drifting, true);
            if (now - this.lastTelemetry > 70) this.pushTelemetry(false, now);
        }

        _bumpCombo(basePts, label, color) {
            const prevTier = COMBO_LABEL(this.combo);
            this.combo = Math.min(10, this.combo + 1);
            if (this.combo > this.maxCombo) this.maxCombo = this.combo;
            this.comboTimer = 4.5;
            const bonus = basePts * this.combo;
            this.score += bonus;
            const tier = COMBO_LABEL(this.combo);
            if (tier && tier !== prevTier && this.combo >= 4) this.showCallout(`${tier} x${this.combo}!`, 'mint', 0.9);
            else this.showCallout(`${label} +${bonus}`, color, 0.65);
        }

        _handleHit() {
            this.shields -= 1;
            this.invulnTimer = 1.65;
            this.speed = Math.max(2200, this.speed * 0.42);
            this.combo = 1; this.comboTimer = 0;
            this.shake = 1.0; this.hitFlash = 1.0;
            this.sfx.crash();
            this.bus.send('event', { kind: 'hit', shields: this.shields });
            for (let i = 0; i < 22; i++) this._spawnSpark(this.width * 0.5 + (Math.random() - 0.5) * 60, this.height * 0.82, (Math.random() - 0.5) * 460, -(100 + Math.random() * 340), i % 2 ? '#ffe38d' : '#ff3b6b', 4 + Math.random() * 3, 0.55);
            if (this.shields <= 0) this._finishRun('HULL BREACHED');
            else this.showCallout('IMPACT!', 'coral', 0.85);
        }

        _finishRun(reason) {
            this.state = 'gameover'; this.boosting = false; this.drifting = false;
            this.sfx.finish();
            if (this.score > this.bestScore) { this.bestScore = this.score; safeSetLS('frostx_best_score', String(this.bestScore)); }

            const rw = evaluateReward(this.score);
            const code = `FX-${randCode(4)}-26`;
            this.lastRunResult = {
                mode: this.gameMode, reason, rank: rw.rank, cls: rw.cls, tier: rw.tier, offer: rw.offer, code,
                score: this.score, dist: (this.distance / 1000).toFixed(1), topKmh: this.topKmh,
                cans: this.cansCollected, passes: this.closePasses, maxCombo: this.maxCombo
            };


            kpi.plays += 1;
            if (this.gameMode === 'sprint') kpi.sprintPlays += 1; else kpi.endlessPlays += 1;
            kpi.totalScore += this.score;
            if (this.score > kpi.bestScore) kpi.bestScore = this.score;
            kpi.cansCollected += this.cansCollected;
            kpi.rewardsUnlocked += 1;
            saveKPI(); updateKPIDrawer();


            $('go-rank').textContent = rw.rank;
            $('go-rank').className = 'rank-seal ' + rw.cls;
            $('go-reason').textContent = reason;
            $('go-tier-name').textContent = rw.tier;
            $('go-score').textContent = this.score.toLocaleString();
            $('go-dist').textContent = this.lastRunResult.dist + ' km';
            $('go-top').textContent = String(this.topKmh);
            $('go-cans').textContent = String(this.cansCollected);
            $('go-passes').textContent = String(this.closePasses);
            $('go-combo').textContent = 'x' + this.maxCombo;
            $('go-offer').textContent = rw.offer;
            $('go-code').textContent = code;
            this._syncOverlays();
            this.pushTelemetry(true);
        }

        _updateHUD(kmh) {
            $('hud-score').textContent = String(this.score).padStart(6, '0');
            $('hud-best').textContent = `BEST ${Math.max(this.bestScore, this.score).toLocaleString()}`;
            $('hud-cans').textContent = `🥫 ${this.cansCollected}`;
            const cb = $('hud-combo'), tl = COMBO_LABEL(this.combo);
            cb.textContent = tl ? `${tl} x${this.combo}` : `x${this.combo}`;
            cb.className = 'combo-badge' + (this.combo >= 6 ? ' max' : this.combo >= 4 ? ' hot' : '');

            if (this.gameMode === 'sprint') {
                const tv = $('hud-timer');
                tv.textContent = this.timeLeft.toFixed(1);
                tv.className = 'hud-timer-val' + (this.timeLeft < 10 ? ' crit' : this.timeLeft < 20 ? ' warn' : '');
            }
            for (let i = 0; i < 3; i++) $('shield-' + i).classList.toggle('lost', i >= this.shields);
            $('hud-sector').textContent = `SECTOR ${this.sector}`;
            $('hud-dist').textContent = `${(this.distance / 1000).toFixed(1)} km`;
            $('hud-sector-fill').style.width = `${(((this.distance % this.sectorLen) / this.sectorLen) * 100).toFixed(1)}%`;

            const pct = Math.round(this.nitro);
            $('hud-nitro-pct').textContent = `${pct}%`;
            $('hud-nitro-fill').style.width = `${pct}%`;
            $('hud-nitro-box').classList.toggle('active', this.boosting);
            $('hud-nitro-box').classList.toggle('charging', !this.boosting && this.drifting);

            const sp = $('hud-speed'); sp.textContent = String(kmh); sp.classList.toggle('boost', this.boosting);
        }

        pushTelemetry(force, now = performance.now()) {
            this.lastTelemetry = now;
            const p = {
                state: this.state, mode: this.gameMode,
                score: this.score, best: Math.max(this.bestScore, this.score),
                speed: Math.round(this.speed / 50), nitro: Math.round(this.nitro),
                shields: this.shields, timeLeft: Number(this.timeLeft.toFixed(1)),
                cans: this.cansCollected, sector: this.sector,
                boosting: this.boosting, drifting: this.drifting
            };
            if (this.state === 'gameover' && this.lastRunResult) {
                p.reward = { rank: this.lastRunResult.rank, offer: this.lastRunResult.offer, code: this.lastRunResult.code };
            }
            this.bus.send('telemetry', p);
        }

        _findSeg(z) { return this.segments[Math.floor((((z % this.trackLength) + this.trackLength) % this.trackLength) / this.segLen)]; }
        _project(p, cx, cy, cz, cd, w, h) {
            const tz = p.world.z - cz; if (tz <= 10) { p.screen.scale = -1; return false; }
            const sc = cd / tz; p.screen.scale = sc;
            p.screen.x = w * 0.5 + sc * (p.world.x - cx) * w * 0.5;
            p.screen.y = h * 0.5 - sc * (p.world.y - cy) * h * 0.5;
            p.screen.w = sc * this.roadWidth * w * 0.5;
            return true;
        }
        _poly(x1, y1, x2, y2, x3, y3, x4, y4, col) {
            const c = this.ctx; c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill();
        }

        render() {
            const ctx = this.ctx, w = this.width, h = this.height;
            const sa = this.shake * (this.boosting ? 7 : 13);
            ctx.save();
            ctx.translate(sa ? (Math.random() - 0.5) * sa : 0, sa ? (Math.random() - 0.5) * sa : 0);


            const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
            sky.addColorStop(0, '#030812'); sky.addColorStop(0.45, '#081932'); sky.addColorStop(0.82, '#113654'); sky.addColorStop(1, '#1c5374');
            ctx.fillStyle = sky; ctx.fillRect(-20, -20, w + 40, h + 40);

            for (const st of this.stars) {
                const px = ((st.x - this.skyOffset * 0.08) % 1 + 1) % 1 * w;
                ctx.fillStyle = `rgba(215,245,255,${0.35 + 0.5 * Math.abs(Math.sin(this.time * 1.4 + st.tw))})`;
                ctx.beginPath(); ctx.arc(px, st.y * h, st.r, 0, 6.28); ctx.fill();
            }
            this._drawAurora(w, h);


            const sunX = w * 0.5 - ((this.skyOffset * 18) % (w * 0.4)), sunY = h * 0.34, sunR = Math.min(w, h) * 0.11;
            const sg = ctx.createRadialGradient(sunX, sunY, sunR * 0.1, sunX, sunY, sunR * 2.4);
            sg.addColorStop(0, 'rgba(130,248,255,0.52)'); sg.addColorStop(0.38, 'rgba(0,229,255,0.18)'); sg.addColorStop(1, 'transparent');
            ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 2.4, 0, 6.28); ctx.fill();
            const disc = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
            disc.addColorStop(0, '#eefdff'); disc.addColorStop(0.55, '#6bf3ff'); disc.addColorStop(1, '#1289b8');
            ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.28); ctx.fill();
            ctx.fillStyle = '#0e2d4a';
            for (let i = 0; i < 4; i++) ctx.fillRect(sunX - sunR, sunY + sunR * (0.18 + i * 0.21), sunR * 2, 2.5 + i * 1.8);

            this._drawMountains(w, h, 0.14, h * 0.48, 74, '#0a1e35', '#2a7aa0');
            this._drawMountains(w, h, 0.32, h * 0.51, 46, '#071426', '#184d72');
            ctx.fillStyle = '#061224'; ctx.fillRect(-20, h * 0.48, w + 40, h * 0.6);


            const baseSeg = this._findSeg(this.position), bp = (this.position % this.segLen) / this.segLen;
            const pSeg = this._findSeg(this.position + this.playerZ), pp = ((this.position + this.playerZ) % this.segLen) / this.segLen;
            const pY = lerp(pSeg.p1.world.y, pSeg.p2.world.y, pp);
            const cd = this.camDepth * (this.boosting ? 0.78 : 1);

            let maxy = h, x = 0, dx = -(baseSeg.curve * bp);
            const drawList = [];
            for (let n = 0; n < this.drawDist; n++) {
                const seg = this.segments[(baseSeg.index + n) % this.segments.length];
                const cz = this.position - (seg.index < baseSeg.index ? this.trackLength : 0);
                const ok1 = this._project(seg.p1, this.playerX * this.roadWidth - x, pY + this.camHeight, cz, cd, w, h);
                const ok2 = this._project(seg.p2, this.playerX * this.roadWidth - x - dx, pY + this.camHeight, cz, cd, w, h);
                x += dx; dx += seg.curve; seg.clip = maxy;
                if (!ok1 || !ok2 || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;

                const y1 = seg.p1.screen.y, y2 = seg.p2.screen.y, x1 = seg.p1.screen.x, x2 = seg.p2.screen.x;
                const w1 = seg.p1.screen.w, w2 = seg.p2.screen.w, alt = seg.colorSet === 0;
                ctx.fillStyle = alt ? '#071b30' : '#09223b'; ctx.fillRect(0, y2, w, y1 - y2 + 1);

                const r1 = w1 * 0.12, r2 = w2 * 0.12;
                const curb = seg.checkpoint ? '#3df5a7' : (alt ? (Math.abs(seg.curve) > 2.2 ? '#ff3b6b' : '#00e5ff') : '#eaf8ff');
                this._poly(x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, curb);
                this._poly(x1 + w1, y1, x1 + w1 + r1, y1, x2 + w2 + r2, y2, x2 + w2, y2, curb);
                this._poly(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? '#132033' : '#192a42');

                if (alt) {
                    const l1 = w1 * 0.025, l2 = w2 * 0.025;
                    for (const ln of [-0.333, 0.333]) this._poly(x1 + w1 * ln - l1, y1, x1 + w1 * ln + l1, y1, x2 + w2 * ln + l2, y2, x2 + w2 * ln - l2, y2, 'rgba(180,238,255,0.65)');
                }
                if (seg.boostPad) {
                    const bx1 = x1 + w1 * seg.boostOffset, bx2 = x2 + w2 * seg.boostOffset;
                    this._poly(bx1 - w1 * 0.24, y1, bx1 + w1 * 0.24, y1, bx2 + w2 * 0.24, y2, bx2 - w2 * 0.24, y2, 'rgba(0,229,255,0.82)');
                }
                const fogT = Math.pow(n / this.drawDist, 2.2);
                if (fogT > 0.04) { ctx.fillStyle = `rgba(17,54,84,${fogT * 0.74})`; ctx.fillRect(0, y2, w, y1 - y2 + 1); }
                drawList.push(seg); maxy = y2;
            }

            const carsBySeg = new Map(), cansBySeg = new Map();
            for (const car of this.cars) { const idx = Math.floor(car.z / this.segLen) % this.segments.length; (carsBySeg.get(idx) || (carsBySeg.set(idx, []), carsBySeg.get(idx))).push(car); }
            for (const can of this.cans) { if (can.collected) continue; const idx = Math.floor(can.z / this.segLen) % this.segments.length; (cansBySeg.get(idx) || (cansBySeg.set(idx, []), cansBySeg.get(idx))).push(can); }

            for (let i = drawList.length - 1; i >= 0; i--) {
                const seg = drawList[i], s = seg.p1.screen.scale * w * 0.5, bx = seg.p1.screen.x, by = seg.p1.screen.y, rw = seg.p1.screen.w, cl = seg.clip;
                for (const pr of seg.props) this._drawProp(pr.type, bx + rw * pr.offset, by, s, cl);
                if (seg.billboard) this._drawBillboard(bx + rw * (seg.billboard.side * 1.62), by, s, cl, seg.billboard.copy);
                if (seg.checkpoint) this._drawCheckpoint(bx, by, rw, cl);
                const sc = cansBySeg.get(seg.index); if (sc) for (const can of sc) this._drawCryoCan(bx + rw * can.offset, by, s, cl);
                const cr = carsBySeg.get(seg.index); if (cr) for (const car of cr) this._drawRivalCar(bx + rw * car.offset, by, s, cl, car.color);
            }

            this._drawPlayerCar(w, h);

            for (const p of this.particles) {
                const a = clamp(p.life / p.maxLife, 0, 1);
                ctx.fillStyle = p.color; ctx.globalAlpha = a;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, 6.28); ctx.fill();
            }
            ctx.globalAlpha = 1;

            if (this.boosting || this.speed > 16500) {
                const str = this.boosting ? 1 : clamp((this.speed - 16500) / 6000, 0, 0.55);
                ctx.strokeStyle = this.boosting ? `rgba(140,248,255,${0.42 * str})` : `rgba(255,255,255,${0.2 * str})`;
                ctx.lineWidth = this.boosting ? 2.2 : 1.3;
                const cx = w * 0.5, cy = h * 0.48, maxR = Math.hypot(w, h) * 0.6;
                for (const l of this.boostLines) {
                    const d = (l.dist + this.time * l.speed) % 1;
                    ctx.beginPath(); ctx.moveTo(cx + Math.cos(l.angle) * d * maxR, cy + Math.sin(l.angle) * d * maxR);
                    ctx.lineTo(cx + Math.cos(l.angle) * (d + l.len) * maxR, cy + Math.sin(l.angle) * (d + l.len) * maxR); ctx.stroke();
                }
            }
            if (this.hornTimer > 0) {
                const a = Math.sin((this.hornTimer / 0.45) * Math.PI) * 0.25;
                const hg = ctx.createRadialGradient(w * 0.5, h * 0.72, 10, w * 0.5, h * 0.72, w * 0.55);
                hg.addColorStop(0, `rgba(200,248,255,${a})`); hg.addColorStop(1, 'transparent');
                ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h);
            }
            if (this.hitFlash > 0) { ctx.fillStyle = `rgba(255,59,107,${this.hitFlash * 0.32})`; ctx.fillRect(-20, -20, w + 40, h + 40); }
            ctx.restore();
        }

        _drawAurora(w, h) {
            const ctx = this.ctx;
            for (let b = 0; b < 2; b++) {
                ctx.beginPath(); const by = h * (0.16 + b * 0.08); ctx.moveTo(0, by);
                for (let x = 0; x <= w; x += 28) ctx.lineTo(x, by + Math.sin(x * 0.004 + this.time * (0.5 + b * 0.2) + b * 2) * 26 + Math.cos(x * 0.009 - this.time * 0.35) * 14);
                ctx.lineTo(w, by + 95); ctx.lineTo(0, by + 95); ctx.closePath();
                const ag = ctx.createLinearGradient(0, by - 20, 0, by + 95);
                ag.addColorStop(0, 'transparent'); ag.addColorStop(0.35, b === 0 ? 'rgba(61,245,167,0.16)' : 'rgba(0,229,255,0.15)');
                ag.addColorStop(0.75, b === 0 ? 'rgba(0,229,255,0.08)' : 'rgba(124,92,255,0.12)'); ag.addColorStop(1, 'transparent');
                ctx.fillStyle = ag; ctx.fill();
            }
        }
        _drawMountains(w, h, sp, by, amp, fill, edge) {
            const ctx = this.ctx; ctx.beginPath(); ctx.moveTo(0, h);
            for (let x = 0; x <= w + 48; x += 48) {
                const s = (x + this.skyOffset * 120 * sp) * 0.006;
                ctx.lineTo(x, by - Math.abs(Math.sin(s * 1.3) * 0.65 + Math.sin(s * 2.9 + 1.2) * 0.35) * amp);
            }
            ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
            ctx.strokeStyle = edge; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.45; ctx.stroke(); ctx.globalAlpha = 1;
        }
        _drawProp(type, x, y, s, clipY) {
            if (y > clipY + 4) return;
            const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.width, clipY); ctx.clip();
            if (type === 'pylon') {
                const ph = s * 780, pw = Math.max(2, s * 56);
                ctx.fillStyle = '#0d2642'; ctx.fillRect(x - pw * 0.5, y - ph, pw, ph);
                ctx.fillStyle = '#00e5ff'; ctx.fillRect(x - pw * 0.7, y - ph, pw * 1.4, Math.max(2, ph * 0.14));
            } else if (type === 'pine') {
                const th = s * 1150, tw = s * 400;
                ctx.fillStyle = '#071b2f'; ctx.beginPath(); ctx.moveTo(x, y - th); ctx.lineTo(x - tw, y); ctx.lineTo(x + tw, y); ctx.closePath(); ctx.fill();
                ctx.fillStyle = 'rgba(130,232,255,0.22)'; ctx.beginPath(); ctx.moveTo(x, y - th); ctx.lineTo(x - tw * 0.55, y - th * 0.48); ctx.lineTo(x + tw * 0.25, y - th * 0.48); ctx.closePath(); ctx.fill();
            } else {
                const ch = s * 680, cw = s * 180;
                ctx.fillStyle = 'rgba(0,229,255,0.55)'; ctx.beginPath(); ctx.moveTo(x, y - ch); ctx.lineTo(x - cw, y - ch * 0.25); ctx.lineTo(x, y); ctx.lineTo(x + cw, y - ch * 0.25); ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }
        _drawBillboard(x, y, s, clipY, copy) {
            const bw = s * 1180, bh = s * 500, pole = s * 360;
            if (bw < 18 || y - pole - bh > clipY) return;
            const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.width, clipY); ctx.clip();
            const bx = x - bw * 0.5, by = y - pole - bh;

            ctx.fillStyle = '#153152';
            ctx.fillRect(bx + bw * 0.18, y - pole, Math.max(2, bw * 0.05), pole);
            ctx.fillRect(bx + bw * 0.77, y - pole, Math.max(2, bw * 0.05), pole);

            ctx.fillStyle = '#061428'; ctx.fillRect(bx, by, bw, bh);
            ctx.strokeStyle = copy.col; ctx.lineWidth = Math.max(1.5, bw * 0.022); ctx.strokeRect(bx, by, bw, bh);

            ctx.fillStyle = copy.col; ctx.fillRect(bx, by, bw, Math.max(2, bh * 0.12));
            if (bw > 56) {
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ffffff'; ctx.font = `italic 900 ${Math.max(8, bw * 0.14)}px system-ui`;
                ctx.fillText(copy.top, x, by + bh * 0.44);
                ctx.fillStyle = copy.col; ctx.font = `800 ${Math.max(6, bw * 0.072)}px ui-monospace, monospace`;
                ctx.fillText(copy.bot, x, by + bh * 0.76);
            }
            ctx.restore();
        }
        _drawCheckpoint(cx, y, rw, clipY) {
            const h = rw * 0.62, ctx = this.ctx;
            ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.width, clipY); ctx.clip();
            const cw = Math.max(4, rw * 0.06);
            ctx.fillStyle = '#0d2642'; ctx.fillRect(cx - rw * 1.12, y - h, cw, h); ctx.fillRect(cx + rw * 1.12 - cw, y - h, cw, h);
            ctx.fillStyle = '#3df5a7'; ctx.fillRect(cx - rw * 1.12, y - h, rw * 2.24, Math.max(4, h * 0.14));
            if (rw > 45) {
                ctx.fillStyle = '#041220'; ctx.font = `900 ${Math.max(8, rw * 0.068)}px system-ui`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('FROSTX // SECTOR GATE', cx, y - h * 0.93);
            }
            ctx.restore();
        }
        _drawCryoCan(x, y, s, clipY) {
            const bob = Math.sin(this.time * 5 + x * 0.02) * s * 60;
            const oy = y - s * 240 + bob, ch = s * 255, cw = s * 136;
            if (cw < 4 || oy - ch * 0.6 > clipY) return;
            const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.width, clipY); ctx.clip();


            const g = ctx.createRadialGradient(x, oy, cw * 0.15, x, oy, ch * 0.95);
            g.addColorStop(0, 'rgba(180,255,255,0.85)'); g.addColorStop(0.42, 'rgba(0,229,255,0.42)'); g.addColorStop(1, 'transparent');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, oy, ch * 0.95, 0, 6.28); ctx.fill();


            const rx = x - cw * 0.5, ry = oy - ch * 0.5;
            ctx.fillStyle = '#0b2542'; roundRectPath(ctx, rx, ry, cw, ch, cw * 0.16); ctx.fill();
            ctx.strokeStyle = '#7ff5ff'; ctx.lineWidth = Math.max(1, cw * 0.07); ctx.stroke();

            ctx.fillStyle = '#00e5ff'; ctx.fillRect(rx + cw * 0.1, oy - ch * 0.12, cw * 0.8, ch * 0.24);

            ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(rx + cw * 0.22, ry + ch * 0.1, Math.max(1.5, cw * 0.12), ch * 0.8);

            ctx.fillStyle = '#e6faff'; ctx.fillRect(rx + cw * 0.15, ry, cw * 0.7, Math.max(2, ch * 0.09));
            ctx.restore();
        }
        _drawRivalCar(x, y, s, clipY, color) {
            const cw = s * 470, ch = s * 265;
            if (cw < 4 || y - ch > clipY) return;
            const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.width, clipY); ctx.clip();
            ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(x, y, cw * 0.56, ch * 0.16, 0, 0, 6.28); ctx.fill();
            ctx.fillStyle = '#05080f'; ctx.fillRect(x - cw * 0.48, y - ch * 0.34, cw * 0.2, ch * 0.36); ctx.fillRect(x + cw * 0.28, y - ch * 0.34, cw * 0.2, ch * 0.36);
            ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - cw * 0.48, y - ch * 0.16); ctx.lineTo(x - cw * 0.4, y - ch * 0.58); ctx.lineTo(x + cw * 0.4, y - ch * 0.58); ctx.lineTo(x + cw * 0.48, y - ch * 0.16); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#0c1b2f'; ctx.beginPath(); ctx.moveTo(x - cw * 0.32, y - ch * 0.56); ctx.lineTo(x - cw * 0.22, y - ch * 0.92); ctx.lineTo(x + cw * 0.22, y - ch * 0.92); ctx.lineTo(x + cw * 0.32, y - ch * 0.56); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#fff1f4'; ctx.shadowColor = '#ff2255'; ctx.shadowBlur = Math.min(12, cw * 0.15);
            ctx.fillRect(x - cw * 0.38, y - ch * 0.42, cw * 0.18, Math.max(2, ch * 0.11)); ctx.fillRect(x + cw * 0.2, y - ch * 0.42, cw * 0.18, Math.max(2, ch * 0.11));
            ctx.restore();
        }
        _drawPlayerCar(w, h) {
            if (this.invulnTimer > 0 && Math.floor(this.time * 16) % 2 === 0) return;
            const ctx = this.ctx, scale = clamp(Math.min(w / 960, h / 640), 0.72, 1.32);
            const bounce = this.state === 'playing' ? Math.sin(this.time * 32) * (this.boosting ? 2.5 : 1.1) : 0;
            ctx.save(); ctx.translate(w * 0.5, h * 0.88 + bounce); ctx.rotate(this.steerVisual * 0.11); ctx.scale(scale, scale);

            ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.ellipse(0, 12, 92, 16, 0, 0, 6.28); ctx.fill();
            const ug = ctx.createRadialGradient(0, 4, 10, 0, 4, 96);
            ug.addColorStop(0, this.boosting ? 'rgba(0,229,255,0.62)' : this.drifting ? 'rgba(255,176,32,0.5)' : 'rgba(0,229,255,0.28)');
            ug.addColorStop(1, 'transparent'); ctx.fillStyle = ug; ctx.beginPath(); ctx.ellipse(0, 4, 98, 22, 0, 0, 6.28); ctx.fill();

            ctx.fillStyle = '#060a12'; ctx.fillRect(-78, -28, 26, 36); ctx.fillRect(52, -28, 26, 36);
            const bg = ctx.createLinearGradient(0, -58, 0, 2);
            bg.addColorStop(0, '#eefaff'); bg.addColorStop(0.45, '#68cfe6'); bg.addColorStop(1, '#123e63');
            ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-76, -10); ctx.lineTo(-64, -46); ctx.lineTo(64, -46); ctx.lineTo(76, -10); ctx.lineTo(68, 2); ctx.lineTo(-68, 2); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#071324'; ctx.beginPath(); ctx.moveTo(-54, -22); ctx.lineTo(-48, 2); ctx.lineTo(48, 2); ctx.lineTo(54, -22); ctx.closePath(); ctx.fill();
            const cg = ctx.createLinearGradient(0, -78, 0, -44); cg.addColorStop(0, '#2a6085'); cg.addColorStop(1, '#08182a');
            ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(-44, -46); ctx.lineTo(-28, -74); ctx.lineTo(28, -74); ctx.lineTo(44, -46); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#0a223b'; ctx.fillRect(-68, -62, 136, 9); ctx.fillStyle = '#00e5ff'; ctx.fillRect(-68, -62, 136, 2.5);
            ctx.fillRect(-52, -53, 8, 12); ctx.fillRect(44, -53, 8, 12);
            const tc = this.drifting ? '#ffb020' : '#ff2e63';
            ctx.fillStyle = tc; ctx.shadowColor = tc; ctx.shadowBlur = 16; ctx.fillRect(-62, -36, 30, 7); ctx.fillRect(32, -36, 30, 7); ctx.shadowBlur = 0;
            ctx.fillStyle = '#0d2642'; ctx.beginPath(); ctx.arc(-26, -11, 9, 0, 6.28); ctx.arc(26, -11, 9, 0, 6.28); ctx.fill();

            if (this.boosting || this.speed > 7500) {
                const fl = this.boosting ? (36 + Math.random() * 28) : (10 + Math.random() * 8);
                for (const ex of [-26, 26]) {
                    const fg = ctx.createRadialGradient(ex, -11, 1, ex, -11 + fl * 0.4, fl);
                    fg.addColorStop(0, '#fff'); fg.addColorStop(0.35, this.boosting ? '#00f2ff' : '#38bdf8'); fg.addColorStop(1, 'transparent');
                    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(ex, -11 + fl * 0.25, this.boosting ? 16 : 9, fl, 0, 0, 6.28); ctx.fill();
                }
            }
            ctx.fillStyle = '#00e5ff'; ctx.fillRect(-16, -22, 32, 11);
            ctx.fillStyle = '#041220'; ctx.font = '900 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('FROSTX', 0, -14);
            ctx.restore();
        }
    }


    class FrostXController {
        constructor(bus) {
            this.bus = bus;
            this.steer = 0; this.btnLeft = false; this.btnRight = false; this.btnGas = false;
            this.sliderSteer = 0; this.wheelSteer = 0; this.tiltSteer = 0;
            this.nitro = false; this.drift = false; this.steerMode = 'pad';
            this.gameState = 'menu'; this.lastReward = null;
            this.wheelAngle = 0; this.lastSend = 0; this.destroyed = false;

            $('ctrl-room-code').textContent = bus.room;
            this._bindControls(); this._bindBus(); this._bindKeys(); this._updateLinkUI();
            this._sendTimer = setInterval(() => this._sendInput(false), 33);
            this._springLoop();
        }
        _computeSteer() {
            if (this.steerMode === 'wheel') return clamp(this.wheelSteer, -1, 1);
            if (this.steerMode === 'tilt') return clamp(this.tiltSteer, -1, 1);
            return Math.abs(this.sliderSteer) > 0.02 ? clamp(this.sliderSteer, -1, 1) : ((this.btnRight ? 1 : 0) - (this.btnLeft ? 1 : 0));
        }
        _sendInput(force) {
            if (this.destroyed) return;
            this.steer = this._computeSteer();
            $('ctrl-steer-dot').style.left = `calc(${50 + this.steer * 42}% - 7px)`;
            $('ctrl-steer-val').textContent = `${Math.round(this.steer * 100)}%`;
            const now = performance.now();
            if (!force && now - this.lastSend < 28) return;
            this.lastSend = now;
            this.bus.send('input', { steer: Number(this.steer.toFixed(3)), gas: this.btnGas, nitro: this.nitro, drift: this.drift });
        }
        _bindBus() {
            this.unsub = this.bus.on((type, p) => {
                if (type === 'peer') { this._updateLinkUI(); if (p.connected) showToast('Linked to Game Screen!'); }
                else if (type === 'ping') { $('ctrl-ping').textContent = `${p.rtt}ms`; this._updateLinkUI(); }
                else if (type === 'telemetry') {
                    this.gameState = p.state;
                    this.lastReward = p.reward || null;
                    $('ctrl-speed').textContent = String(p.speed);
                    $('ctrl-score').textContent = Number(p.score).toLocaleString();
                    $('ctrl-cans').textContent = String(p.cans != null ? p.cans : 0);
                    $('ctrl-status-lbl').textContent = p.mode === 'sprint' ? 'Time' : 'Hull';
                    $('ctrl-status-val').textContent = p.mode === 'sprint' ? `${Math.ceil(p.timeLeft != null ? p.timeLeft : 90)}s` : `${p.shields != null ? p.shields : 3}/3`;
                    $('ctrl-nitro-pct').textContent = `${p.nitro}%`;
                    $('ctrl-nitro-ring').style.strokeDashoffset = String(502.65 * (1 - p.nitro / 100));
                    const nb = $('btn-nitro'); nb.classList.toggle('ready', p.nitro >= 10 && !this.nitro); nb.classList.toggle('empty', p.nitro < 8);
                    const sc = $('screen-controller'); sc.classList.toggle('fx-nitro', !!p.boosting); sc.classList.toggle('fx-drift', !!p.drifting && !p.boosting);
                    this._updateBanner();
                } else if (type === 'event') {
                    if (p.kind === 'hit') {
                        haptic([110, 40, 80]);
                        const sc = $('screen-controller'); sc.classList.remove('fx-hit'); void sc.offsetWidth; sc.classList.add('fx-hit');
                        setTimeout(() => sc.classList.remove('fx-hit'), 320);
                    } else if (p.kind === 'orb' || p.kind === 'pass') haptic(25);
                    else if (p.kind === 'checkpoint') { haptic([40, 30, 60]); showToast(`SECTOR ${p.sector} REACHED!`); }
                    else if (p.kind === 'go') haptic(50);
                }
            });
        }
        _updateLinkUI() {
            const linked = this.bus.isConnected();
            $('ctrl-link-dot').className = linked ? 'dot live' : 'dot waiting';
            $('ctrl-link-text').textContent = linked ? 'Game Linked' : 'Searching...';
            if (!linked) $('ctrl-ping').textContent = '--';
            this._updateBanner();
        }
        _updateBanner() {
            const b = $('ctrl-banner'), t = $('ctrl-banner-text'), a = $('btn-ctrl-action'), cp = $('btn-ctrl-copy-reward');
            b.className = 'ctrl-banner'; cp.classList.add('hidden');
            if (!this.bus.isConnected()) {
                b.classList.remove('hidden');
                t.innerHTML = `Waiting for Game Screen <span>Room ${this.bus.room}</span>`;
                a.textContent = 'Open Game'; a.onclick = () => window.open(buildRoleUrl('game', this.bus.room), '_blank');
                return;
            }
            if (this.gameState === 'menu') {
                b.classList.remove('hidden'); t.innerHTML = 'Ready on the Grid! <span>Tap Start to launch</span>';
                a.textContent = 'Start Race'; a.onclick = () => { haptic(35); this.bus.send('cmd', { action: 'start' }); };
            } else if (this.gameState === 'paused') {
                b.classList.remove('hidden'); b.classList.add('paused');
                t.innerHTML = 'Race Paused <span>Tap to jump back in</span>';
                a.textContent = 'Resume'; a.onclick = () => { haptic(25); this.bus.send('cmd', { action: 'pause' }); };
            } else if (this.gameState === 'gameover') {
                b.classList.remove('hidden'); b.classList.add('gameover');
                if (this.lastReward) {
                    t.innerHTML = `Rank ${this.lastReward.rank} Unlocked: <span class="mono" style="color:var(--mint);font-weight:800;">${this.lastReward.code}</span>`;
                    cp.classList.remove('hidden');
                    cp.onclick = () => { tryCopy(this.lastReward.code, 'Promo code copied!'); kpi.promoCopies += 1; saveKPI(); };
                } else t.innerHTML = 'Run Complete! <span>Ready for another lap?</span>';
                a.textContent = 'Race Again'; a.onclick = () => { haptic(45); this.bus.send('cmd', { action: 'restart' }); };
            } else b.classList.add('hidden');
        }
        _bindControls() {
            document.querySelectorAll('.seg-tab').forEach((tab) => tab.addEventListener('click', () => {
                document.querySelectorAll('.seg-tab').forEach((t) => t.classList.remove('active'));
                tab.classList.add('active'); this.steerMode = tab.dataset.steerMode;
                $('mode-pad').classList.toggle('hidden', this.steerMode !== 'pad');
                $('mode-wheel').classList.toggle('hidden', this.steerMode !== 'wheel');
                $('mode-tilt').classList.toggle('hidden', this.steerMode !== 'tilt');
                this._sendInput(true);
            }));
            const hold = (el, fn) => {
                el.addEventListener('pointerdown', (e) => {
                    e.preventDefault();
                    try { el.setPointerCapture(e.pointerId); } catch (_e) { }
                    el.classList.add('pressed');
                    fn(true);
                    haptic(18);
                    this._sendInput(true);
                });
                const up = () => { el.classList.remove('pressed'); fn(false); this._sendInput(true); };
                el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
            };
            hold($('btn-steer-left'), (v) => this.btnLeft = v);
            hold($('btn-steer-right'), (v) => this.btnRight = v);
            hold($('btn-gas'), (v) => this.btnGas = v);
            hold($('btn-nitro'), (v) => this.nitro = v);
            hold($('btn-drift'), (v) => this.drift = v);
            const horn = $('btn-horn');
            horn.addEventListener('pointerdown', (e) => { e.preventDefault(); horn.classList.add('pressed'); haptic(30); this.bus.send('cmd', { action: 'horn' }); });
            horn.addEventListener('pointerup', () => horn.classList.remove('pressed'));
            horn.addEventListener('pointercancel', () => horn.classList.remove('pressed'));
            $('btn-ctrl-pause').addEventListener('click', () => { haptic(20); this.bus.send('cmd', { action: 'pause' }); });
            $('btn-ctrl-restart').addEventListener('click', () => { haptic(30); this.bus.send('cmd', { action: 'restart' }); });

            const slider = $('steer-slider');
            const knob = $('steer-knob');
            let sp = null;
            const upd = (x) => {
                const r = slider.getBoundingClientRect();
                const n = clamp(((x - r.left) / r.width) * 2 - 1, -1, 1);
                this.sliderSteer = n;
                knob.style.transform = `translateX(${n * (r.width - 78) * 0.5}px)`;
                this._sendInput(true);
            };
            slider.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                sp = e.pointerId;
                try { slider.setPointerCapture(e.pointerId); } catch (_e) { }
                upd(e.clientX);
            });
            slider.addEventListener('pointermove', (e) => { if (sp === e.pointerId) upd(e.clientX); });
            const endS = (e) => {
                if (sp !== e.pointerId) return;
                sp = null;
                this.sliderSteer = 0;
                knob.style.transform = 'translateX(0px)';
                this._sendInput(true);
            };
            slider.addEventListener('pointerup', endS);
            slider.addEventListener('pointercancel', endS);

            const wheel = $('wheel-pad');
            this.wheelActive = false;
            let wp = null;
            let la = 0;
            const ang = (e) => {
                const r = wheel.getBoundingClientRect();
                return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 57.2958;
            };
            wheel.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                wp = e.pointerId;
                this.wheelActive = true;
                la = ang(e);
                try { wheel.setPointerCapture(e.pointerId); } catch (_e) { }
            });
            wheel.addEventListener('pointermove', (e) => {
                if (wp !== e.pointerId) return;
                let d = ang(e) - la; if (d > 180) d -= 360; if (d < -180) d += 360; la = ang(e);
                this.wheelAngle = clamp(this.wheelAngle + d, -95, 95); this.wheelSteer = this.wheelAngle / 78; this._sendInput(true);
            });
            const endW = (e) => { if (wp === e.pointerId) { wp = null; this.wheelActive = false; } };
            wheel.addEventListener('pointerup', endW); wheel.addEventListener('pointercancel', endW);

            $('btn-enable-tilt').addEventListener('click', async () => {
                const st = $('tilt-status');
                try {
                    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                        if (await DeviceOrientationEvent.requestPermission() !== 'granted') { st.textContent = 'Motion permission denied.'; return; }
                    }
                    if (!window.DeviceOrientationEvent) { st.textContent = 'Gyro sensor unavailable — use Pad or Wheel.'; return; }
                    this._onOrient = (ev) => {
                        if (ev.gamma == null) return;
                        this.tiltSteer = clamp((window.innerWidth > window.innerHeight ? (ev.beta || 0) : ev.gamma) / 32, -1, 1);
                        $('tilt-bar').style.transform = `rotate(${this.tiltSteer * 35}deg)`;
                        this._sendInput(false);
                    };
                    window.addEventListener('deviceorientation', this._onOrient);
                    st.textContent = 'Tilt active! Lean phone left or right to steer.';
                    $('btn-enable-tilt').textContent = 'Tilt Active ✓'; $('btn-enable-tilt').disabled = true;
                } catch (_e) { st.textContent = 'Could not enable tilt sensor.'; }
            });

            this._onBlur = () => {
                this.btnLeft = this.btnRight = this.btnGas = this.nitro = this.drift = false; this.sliderSteer = 0;
                document.querySelectorAll('.pressed').forEach((el) => el.classList.remove('pressed'));
                knob.style.transform = 'translateX(0px)'; this._sendInput(true);
            };
            window.addEventListener('blur', this._onBlur);
        }
        _springLoop() {
            if (this.destroyed) return;
            if (!this.wheelActive && Math.abs(this.wheelAngle) > 0.2) {
                this.wheelAngle *= 0.84; if (Math.abs(this.wheelAngle) < 0.3) this.wheelAngle = 0;
                this.wheelSteer = this.wheelAngle / 78;
            }
            $('wheel-svg').style.transform = `rotate(${this.wheelAngle.toFixed(1)}deg)`;
            $('wheel-deg').textContent = `${Math.round(this.wheelAngle)}°`;
            this._springRaf = requestAnimationFrame(() => this._springLoop());
        }
        _bindKeys() {
            this._onKeyDown = (e) => {
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') { this.btnLeft = true; $('btn-steer-left').classList.add('pressed'); }
                if (e.code === 'ArrowRight' || e.code === 'KeyD') { this.btnRight = true; $('btn-steer-right').classList.add('pressed'); }
                if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.btnGas = true; $('btn-gas').classList.add('pressed'); }
                if (e.code === 'Space') { this.nitro = true; $('btn-nitro').classList.add('pressed'); }
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') { this.drift = true; $('btn-drift').classList.add('pressed'); }
                if (e.code === 'KeyH') this.bus.send('cmd', { action: 'horn' });
                if (e.code === 'KeyP') this.bus.send('cmd', { action: 'pause' });
                if (e.code === 'Enter') this.bus.send('cmd', { action: 'start' });
                this._sendInput(true);
            };
            this._onKeyUp = (e) => {
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') { this.btnLeft = false; $('btn-steer-left').classList.remove('pressed'); }
                if (e.code === 'ArrowRight' || e.code === 'KeyD') { this.btnRight = false; $('btn-steer-right').classList.remove('pressed'); }
                if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.btnGas = false; $('btn-gas').classList.remove('pressed'); }
                if (e.code === 'Space') { this.nitro = false; $('btn-nitro').classList.remove('pressed'); }
                if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') { this.drift = false; $('btn-drift').classList.remove('pressed'); }
                this._sendInput(true);
            };
            window.addEventListener('keydown', this._onKeyDown);
            window.addEventListener('keyup', this._onKeyUp);
        }
        destroy() {
            this.destroyed = true; clearInterval(this._sendTimer); cancelAnimationFrame(this._springRaf);
            window.removeEventListener('blur', this._onBlur); window.removeEventListener('keydown', this._onKeyDown); window.removeEventListener('keyup', this._onKeyUp);
            if (this._onOrient) window.removeEventListener('deviceorientation', this._onOrient);
            if (this.unsub) this.unsub();
        }
    }


    const params = new URLSearchParams(window.location.search);
    let currentRoom = sanitizeRoom(params.get('room') || safeGetLS('frostx_last_room') || randCode());
    let selectedGameMode = params.get('gmode') === 'endless' ? 'endless' : 'sprint';
    let bus = null, lobbyUnsub = null, game = null, controller = null;
    const sfx = new SoundFX();

    function updateKPIDrawer() {
        $('kpi-plays').textContent = String(kpi.plays);
        $('kpi-avg').textContent = kpi.plays ? Math.round(kpi.totalScore / kpi.plays).toLocaleString() : '0';
        $('kpi-best').textContent = kpi.bestScore.toLocaleString();
        $('kpi-cans').textContent = String(kpi.cansCollected);
        $('kpi-rewards').textContent = String(kpi.rewardsUnlocked);
        $('kpi-copies').textContent = String(kpi.promoCopies);
        $('kpi-shares').textContent = String(kpi.shareExports);
        $('kpi-leads').textContent = String(kpi.demoOptIns);
        const linked = bus && bus.isConnected();
        $('kpi-tech').innerHTML = `
<div>FPS: <b>${game ? game.fps : '--'}</b></div>
<div>Link: <b style="color:${linked ? 'var(--mint)' : 'var(--amber)'}">${linked ? 'CONNECTED' : 'WAITING'}</b></div>
<div>Transport: <b>${bus && bus.transport ? bus.transport : '--'}</b></div>
<div>Latency: <b>${bus && bus.rtt !== null ? bus.rtt + 'ms' : '--'}</b></div>
<div>Room: <b>${currentRoom}</b></div>
<div>Viewport: <b>${window.innerWidth}×${window.innerHeight}</b></div>`;
    }
    setInterval(() => { if ($('drawer-agency').classList.contains('open')) updateKPIDrawer(); }, 700);

    function closeTopOverlay() {
        if ($('drawer-agency').classList.contains('open')) { $('drawer-agency').classList.remove('open'); return true; }
        for (const id of ['modal-htp', 'modal-lb', 'modal-terms']) {
            if (!$(id).classList.contains('hidden')) { $(id).classList.add('hidden'); return true; }
        }
        return false;
    }

    function persistRoom(code) { currentRoom = sanitizeRoom(code); $('room-input').value = currentRoom; safeSetLS('frostx_last_room', currentRoom); }
    function showOnly(id) { ['screen-landing', 'screen-game', 'screen-controller'].forEach((s) => $(s).classList.toggle('hidden', s !== id)); }
    function teardownRole() { if (lobbyUnsub) { lobbyUnsub(); lobbyUnsub = null; } if (game) { game.destroy(); game = null; } if (controller) { controller.destroy(); controller = null; } }
    function initBus(role) { if (bus && bus.room === currentRoom) { bus.setRole(role); return bus; } if (bus) bus.destroy(); bus = new LinkBus(role, currentRoom); return bus; }
    function bindLobbyBus() { if (lobbyUnsub) { lobbyUnsub(); lobbyUnsub = null; } initBus('lobby'); lobbyUnsub = bus.on(() => updateLobbyPeer()); updateLobbyPeer(); }
    function updateLobbyPeer() {
        if (!bus || $('screen-landing').classList.contains('hidden')) return;
        const c = bus.isConnected();
        $('landing-peer-dot').className = c ? 'dot live' : 'dot waiting';
        $('landing-peer-text').textContent = c ? `${bus.peerInfo.role.toUpperCase()} live on ${currentRoom}` : `Room ${currentRoom} ready`;
    }

    function enterLobby() {
        teardownRole(); showOnly('screen-landing');
        const u = new URL(window.location.href); u.searchParams.delete('mode'); u.searchParams.set('room', currentRoom); safeReplaceUrl(u.toString());
        bindLobbyBus(); cancelAnimationFrame(landingRaf); startLandingBg();
    }
    function enterGame() {
        teardownRole(); showOnly('screen-game');
        safeReplaceUrl(buildRoleUrl('game', currentRoom));
        initBus('game'); game = new FrostXGame($('game-canvas'), bus, sfx, selectedGameMode); game.start();
    }
    function enterController() {
        teardownRole(); showOnly('screen-controller');
        safeReplaceUrl(buildRoleUrl('controller', currentRoom));
        initBus('controller'); controller = new FrostXController(bus);
    }
    function openControllerPopup() {
        const l = Math.max(20, window.screenX + window.outerWidth - 460), t = Math.max(40, window.screenY + 40);
        const w = window.open(buildRoleUrl('controller', currentRoom), 'frostx_ctrl_' + currentRoom, `width=440,height=740,left=${l},top=${t},resizable=yes`);
        if (w && bus) { bus.attachWindow(w); showToast('Controller popped out — linked live!'); }
        else showToast('Popup blocked — use Copy Controller Link');
    }
    function openControllerTab() {
        const w = window.open(buildRoleUrl('controller', currentRoom), '_blank');
        if (w && bus) { bus.attachWindow(w); showToast('Controller opened in new tab!'); }
        else showToast('Allow popups or copy the Controller link');
    }


    persistRoom(currentRoom);
    document.querySelectorAll('.mode-btn').forEach((btn) => btn.addEventListener('click', () => {
        selectedGameMode = btn.dataset.gameMode;
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        $('mode-note').textContent = selectedGameMode === 'sprint' ? 'Rank S+ unlocks 25% off + Free Chill Pack' : '3 Hull Shields • Endless high-score run';
    }));
    $('room-input').addEventListener('input', (e) => { persistRoom(e.target.value); if (!$('screen-landing').classList.contains('hidden')) bindLobbyBus(); });
    $('btn-new-room').addEventListener('click', () => { persistRoom(randCode()); bindLobbyBus(); showToast(`New room: ${currentRoom}`); });
    $('btn-copy-link').addEventListener('click', () => tryCopy(buildRoleUrl('controller', currentRoom), 'Controller link copied!'));
    $('btn-pick-game').addEventListener('click', () => { sfx.unlock(); enterGame(); });
    $('btn-pick-controller').addEventListener('click', () => enterController());
    $('btn-launch-both').addEventListener('click', () => { sfx.unlock(); enterGame(); openControllerPopup(); });
    $('btn-open-ctrl-tab').addEventListener('click', () => { sfx.unlock(); enterGame(); openControllerTab(); });

    // Bind Modals & Footer
    const openModal = (id) => { if (id === 'modal-lb') renderLB(); $(id).classList.remove('hidden'); };
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }));
    $('btn-nav-htp').addEventListener('click', () => openModal('modal-htp'));
    $('btn-menu-htp').addEventListener('click', () => openModal('modal-htp'));
    $('btn-nav-lb').addEventListener('click', () => openModal('modal-lb'));
    $('btn-go-lb').addEventListener('click', () => openModal('modal-lb'));
    $('btn-foot-terms').addEventListener('click', () => openModal('modal-terms'));
    $('btn-foot-motion').addEventListener('click', () => {
        const on = document.body.classList.toggle('reduced-motion');
        $('btn-foot-motion').textContent = on ? 'Motion: Reduced' : 'Motion: On';
    });


    const toggleAgency = () => { updateKPIDrawer(); $('drawer-agency').classList.toggle('open'); };
    $('btn-foot-agency').addEventListener('click', toggleAgency);
    $('btn-game-agency').addEventListener('click', toggleAgency);
    $('btn-close-agency').addEventListener('click', () => $('drawer-agency').classList.remove('open'));
    $('btn-export-kpi').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify({ campaign: 'FrostX Zero Nitro Rush', exportedAt: new Date().toISOString(), kpi }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'frostx-campaign-kpi.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('KPI report exported');
    });
    $('btn-reset-kpi').addEventListener('click', () => {
        kpi = defaultKPI(); saveKPI(); safeSetLS(LB_KEY, JSON.stringify(SEED_LB)); updateKPIDrawer(); showToast('Demo data reset');
    });


    $('btn-game-start').addEventListener('click', () => game && game.startRace());
    $('btn-game-retry').addEventListener('click', () => game && game.startRace());
    $('btn-pause-restart').addEventListener('click', () => game && game.startRace());
    $('btn-go-switch-mode').addEventListener('click', () => game && game.switchMode(game.gameMode === 'sprint' ? 'endless' : 'sprint'));
    $('btn-game-resume').addEventListener('click', () => game && game.togglePause());
    $('btn-game-pause').addEventListener('click', () => game && game.togglePause());
    $('btn-game-popctrl').addEventListener('click', openControllerPopup);
    $('btn-menu-popout').addEventListener('click', openControllerPopup);
    $('btn-game-touch').addEventListener('click', () => {
        const on = document.body.classList.toggle('show-touch');
        showToast(on ? 'On-screen touch controls ON' : 'On-screen touch controls OFF');
    });
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
        document.body.classList.add('show-touch');
    }
    $('btn-game-mute').addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); $('btn-game-mute').textContent = sfx.muted ? '🔇' : '🔊'; });
    $('btn-game-fs').addEventListener('click', () => {
        if (!document.fullscreenElement) {
            if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => { });
        } else if (document.exitFullscreen) {
            document.exitFullscreen().catch(() => { });
        }
    });
    $('btn-game-home').addEventListener('click', enterLobby);
    $('btn-pause-home').addEventListener('click', enterLobby);
    $('btn-go-home').addEventListener('click', enterLobby);
    $('btn-ctrl-home').addEventListener('click', enterLobby);


    $('btn-copy-code').addEventListener('click', () => {
        if (!game || !game.lastRunResult) return;
        tryCopy(game.lastRunResult.code, 'Promo code copied!');
        kpi.promoCopies += 1; saveKPI(); updateKPIDrawer();
    });
    $('btn-share-card').addEventListener('click', () => { if (game && game.lastRunResult) generateShareCardPNG(game.lastRunResult); });
    $('btn-toggle-claim').addEventListener('click', () => {
        $('form-claim').classList.toggle('hidden');
    });
    $('form-claim').addEventListener('submit', (e) => {
        e.preventDefault();
        if (!game || !game.lastRunResult) return;
        const email = $('claim-email').value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('claim-status-note').textContent = 'Enter a valid email'; return; }
        if (!$('claim-consent').checked) { $('claim-status-note').textContent = 'Check demo consent first'; return; }
        $('claim-status-note').textContent = '';
        $('form-claim').classList.add('hidden');
        $('btn-toggle-claim').classList.add('hidden');
        $('claim-done').textContent = `✓ Demo drop saved locally for ${email} (Code: ${game.lastRunResult.code})`;
        $('claim-done').classList.remove('hidden');
        kpi.demoOptIns += 1; saveKPI(); updateKPIDrawer();
        showToast('Demo opt-in recorded locally');
    });
    $('btn-save-lb').addEventListener('click', () => {
        if (!game || !game.lastRunResult) return;
        const name = ($('lb-handle').value.trim() || 'YOU').toUpperCase().slice(0, 12);
        const rows = loadLB();
        rows.push({ name, mode: game.lastRunResult.mode, cans: game.lastRunResult.cans, score: game.lastRunResult.score });
        rows.sort((a, b) => b.score - a.score);
        saveLB(rows);
        $('btn-save-lb').disabled = true; $('btn-save-lb').textContent = 'Saved ✓';
        renderLB(name, game.lastRunResult.score);
        openModal('modal-lb');
    });


    const splash = $('splash');
    const skipSplash = params.get('skip') === '1' || params.get('mode') === 'controller' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (skipSplash) splash.classList.add('done');
    else {
        setTimeout(() => splash.classList.add('done'), 920);
        splash.addEventListener('click', () => splash.classList.add('done'));
    }


    const initialMode = params.get('mode');
    if (initialMode === 'game') enterGame();
    else if (initialMode === 'controller') enterController();
    else enterLobby();
    if (params.get('client') === '1') { updateKPIDrawer(); $('drawer-agency').classList.add('open'); }
})();
