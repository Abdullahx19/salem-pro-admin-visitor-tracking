/* ═══════════════════════════════════════════════════════════════
   SALIMTRX ARCADE · games.js
   One shared game engine + 3 games:
     🍞 Salim's Bread Party · 🚀 Khalid Rocket Hero · 🛹 Numair Skate King · 🏎️ Maram & Sheikha Garage

   Engine features
   - Time-based fixed-step loop (same speed on 60Hz phones & 120Hz iPads)
   - Full-screen, crisp (devicePixelRatio) canvas that fits any screen
   - Emoji sprite cache (emoji are drawn once, then blitted = fast)
   - Countdown, pause/resume, auto-pause when the tab is hidden
   - Particles, floating text, screen shake, flashes, banners
   - Chiptune music + sound effects (Web Audio, no files), mute toggles
   - Best scores, 3-star ratings, unlockable characters
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ─────────────── small helpers ─────────────── */
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';
  const FUN_FONT = '"Inter",system-ui,sans-serif';
  const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } };

  /* ─────────────── storage ─────────────── */
  const Store = {
    get(k, d) {
      try { const v = localStorage.getItem('stx_' + k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem('stx_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const bestOf = id => Store.get('best_' + id, 0) | 0;
  const NAME_KEY = 'salimtrx:player';   // same key the leaderboard uses
  const savedName = () => { try { return (localStorage.getItem(NAME_KEY) || '').trim(); } catch (e) { return ''; } };
  const saveName = n => { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ } };
  const playerName = () => savedName() || 'لاعب';
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ─────────────── emoji sprite cache ─────────────── */
  let DPR = 1;
  const sprites = new Map();
  function sprite(emoji, size) {
    const px = Math.max(8, Math.round(size));
    const key = emoji + '|' + px + '|' + DPR;
    let s = sprites.get(key);
    if (s) return s;
    if (sprites.size > 500) sprites.clear();
    const pad = Math.ceil(px * 0.22);
    const full = px + pad * 2;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(full * DPR);
    const x = c.getContext('2d');
    x.scale(DPR, DPR);
    x.font = px + 'px ' + EMOJI_FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (ART[emoji]) { x.translate(full / 2, full / 2); x.scale(px / 100, px / 100); ART[emoji](x); }
    else x.fillText(emoji, full / 2, full / 2 + px * 0.05);
    s = { c, full };
    sprites.set(key, s);
    return s;
  }
  function drawEmoji(ctx, emoji, x, y, size, rot, sx, sy, alpha) {
    const s = sprite(emoji, size);
    const h = s.full / 2;
    rot = rot || 0; sx = sx === undefined ? 1 : sx; sy = sy === undefined ? 1 : sy;
    alpha = alpha === undefined ? 1 : alpha;
    if (!rot && sx === 1 && sy === 1) {
      if (alpha !== 1) ctx.globalAlpha = alpha;
      ctx.drawImage(s.c, x - h, y - h, s.full, s.full);
      if (alpha !== 1) ctx.globalAlpha = 1;
      return;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(sx, sy);
    ctx.drawImage(s.c, -h, -h, s.full, s.full);
    ctx.restore();
  }
  function circle(ctx, x, y, r) { if (LINES && r > 4) { shape(ctx, '#fff', null, 0, c => c.arc(x, y, r, 0, TAU)); return; } ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }

  /* ═══════════════════════════════════════════
     SOUND — effects + tiny chiptune sequencer
  ═══════════════════════════════════════════ */
  const SONGS = {
    fruits: { bpm: 128,
      bass: [48,0,55,0,48,0,55,0, 53,0,60,0,53,0,60,0, 57,0,64,0,57,0,64,0, 55,0,62,0,55,0,59,0],
      lead: [76,0,79,0,84,0,79,0, 77,0,81,0,84,0,81,0, 76,0,79,0,81,79,76,0, 74,0,79,0,74,0,71,0] },
    space: { bpm: 136,
      bass: [45,57,45,57,45,57,45,57, 41,53,41,53,41,53,41,53, 43,55,43,55,43,55,43,55, 40,52,40,52,44,56,44,56],
      lead: [69,0,0,72,0,0,76,0, 77,0,0,76,0,72,0,0, 74,0,0,71,0,0,67,0, 68,0,71,0,74,0,76,0] },
    dodge: { bpm: 148,
      bass: [41,0,48,0,41,0,48,0, 46,0,53,0,46,0,53,0, 43,0,50,0,43,0,50,0, 48,0,55,0,48,0,52,0],
      lead: [65,69,72,69,65,69,72,77, 70,74,77,74,70,74,77,82, 67,70,74,70,67,70,74,79, 72,76,79,76,72,0,0,0] }
  };

  const Sound = (() => {
    let ctx = null, master, sfxBus, musicBus, noiseBuf;
    let muted = !!Store.get('muted', false);
    let musicOn = Store.get('music', true) !== false;
    const MUSIC_VOL = 0.2;

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(master);
        noiseBuf = ctx.createBuffer(1, (ctx.sampleRate * 0.6) | 0, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function tone(freq, type, dur, vol, freqEnd, delay, bus) {
      const c = ensure(); if (!c || muted) return;
      const t = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(bus || sfxBus);
      o.start(t); o.stop(t + dur + 0.03);
    }
    function noise(dur, vol, cutoff, delay, bus, highpass) {
      const c = ensure(); if (!c || muted) return;
      const t = c.currentTime + (delay || 0);
      const src = c.createBufferSource(); src.buffer = noiseBuf;
      const f = c.createBiquadFilter();
      f.type = highpass ? 'highpass' : 'lowpass';
      f.frequency.setValueAtTime(cutoff || 1800, t);
      if (!highpass) f.frequency.exponentialRampToValueAtTime(120, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(bus || sfxBus);
      src.start(t); src.stop(t + dur + 0.02);
    }
    const lastPlayed = {};
    const gap = (name, ms) => {
      const n = performance.now();
      if (lastPlayed[name] && n - lastPlayed[name] < ms) return false;
      lastPlayed[name] = n; return true;
    };

    const sfx = {
      click:   () => tone(660, 'triangle', 0.06, 0.25),
      catch:   p => { const k = Math.pow(1.06, p || 0); tone(520 * k, 'sine', 0.09, 0.35, 1040 * k); },
      gold:    () => [880, 1175, 1568].forEach((f, i) => tone(f, 'triangle', 0.12, 0.3, 0, i * 0.06)),
      coin:    () => { if (gap('coin', 40)) { tone(988, 'square', 0.05, 0.12); tone(1319, 'square', 0.14, 0.12, 0, 0.05); } },
      hurt:    () => { tone(220, 'square', 0.25, 0.25, 90); noise(0.25, 0.35, 900); },
      shoot:   () => { if (gap('shoot', 70)) tone(1200, 'square', 0.05, 0.06, 500); },
      hit:     () => { if (gap('hit', 35)) tone(300, 'square', 0.04, 0.12, 180); },
      explode: big => { noise(big ? 0.8 : 0.35, big ? 0.6 : 0.4, big ? 2400 : 1600); tone(big ? 120 : 160, 'sawtooth', big ? 0.6 : 0.25, 0.22, 40); },
      jump:    () => tone(380, 'square', 0.14, 0.14, 760),
      jump2:   () => tone(560, 'square', 0.16, 0.14, 1250),
      land:    () => { if (gap('land', 90)) noise(0.06, 0.15, 600); },
      power:   () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 'triangle', 0.1, 0.25, 0, i * 0.05)),
      levelup: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 'square', 0.14, 0.16, 0, i * 0.08)),
      combo:   n => tone(600 + n * 120, 'triangle', 0.18, 0.3, (600 + n * 120) * 1.5),
      count:   () => tone(660, 'square', 0.12, 0.18),
      go:      () => { tone(1320, 'square', 0.3, 0.2); tone(990, 'square', 0.3, 0.14); },
      alarm:   () => [0, 0.25, 0.5].forEach(d => tone(440, 'sawtooth', 0.18, 0.2, 330, d)),
      gameover:() => [392, 330, 262, 196].forEach((f, i) => tone(f, 'triangle', 0.28, 0.3, 0, i * 0.18)),
      record:  () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 'square', 0.16, 0.16, 0, i * 0.1)),
      shield:  () => tone(300, 'sine', 0.3, 0.3, 900),
      locked:  () => tone(200, 'square', 0.12, 0.15, 150)
    };

    /* sequencer */
    let song = null, step = 0, nextT = 0, timer = null, rate = 1;
    const mf = m => 440 * Math.pow(2, (m - 69) / 12);
    function schedule() {
      if (!ctx || !song) return;
      const stepDur = 60 / (song.bpm * rate) / 2;
      while (nextT < ctx.currentTime + 0.12) {
        const b = song.bass[step % song.bass.length];
        const l = song.lead[step % song.lead.length];
        if (!muted && musicOn) {
          if (b) tone(mf(b), 'triangle', stepDur * 0.95, 0.55, 0, nextT - ctx.currentTime, musicBus);
          if (l) tone(mf(l), 'square', stepDur * 0.8, 0.14, 0, nextT - ctx.currentTime, musicBus);
          if (step % 4 === 0) tone(150, 'sine', 0.12, 0.6, 45, nextT - ctx.currentTime, musicBus);       // kick
          if (step % 8 === 4) noise(0.12, 0.25, 2500, nextT - ctx.currentTime, musicBus);                 // snare
          if (step % 2 === 1) noise(0.04, 0.12, 7000, nextT - ctx.currentTime, musicBus, true);           // hat
        }
        nextT += stepDur; step++;
      }
    }
    function startTimer() {
      clearInterval(timer);
      nextT = ctx.currentTime + 0.06;
      timer = setInterval(schedule, 25);
    }

    return {
      sfx,
      ensure,
      music(name) {
        this.stopMusic();
        song = SONGS[name] || null; step = 0; rate = 1;
        if (song && ensure()) startTimer();
      },
      stopMusic() { clearInterval(timer); timer = null; song = null; },
      pauseMusic() { clearInterval(timer); timer = null; },
      resumeMusic() { if (song && ctx && !timer) startTimer(); },
      setRate(r) { rate = r; },
      get muted() { return muted; },
      get musicOn() { return musicOn; },
      toggleMute() {
        muted = !muted; Store.set('muted', muted);
        if (master) master.gain.value = muted ? 0 : 1;
        return muted;
      },
      toggleMusic() {
        musicOn = !musicOn; Store.set('music', musicOn);
        if (musicBus) musicBus.gain.value = musicOn ? MUSIC_VOL : 0;
        return musicOn;
      }
    };
  })();

  /* ═══════════════════════════════════════════
     SCENERY — sky palettes, hills, clouds
  ═══════════════════════════════════════════ */
  const PAL_KEYS = ['sky0', 'sky1', 'far', 'near', 'ground', 'top', 'sun'];
  const RAW_PALS = [
    { sky0: '#45b9ff', sky1: '#c9f2ff', far: '#8fc9ee', near: '#62c25a', ground: '#8d5a2b', top: '#5fcf3c', sun: '#fff1a0', night: 0 },   // day
    { sky0: '#ff8a4c', sky1: '#ffd59e', far: '#e9a07a', near: '#b9853f', ground: '#6e4220', top: '#d1a73c', sun: '#ffe08a', night: 0 },   // sunset
    { sky0: '#6a4cff', sky1: '#ff9ad5', far: '#b18cf0', near: '#7c5bd0', ground: '#3f2d78', top: '#a98bff', sun: '#ffe1f7', night: 0.35 }, // candy dusk
    { sky0: '#070b2e', sky1: '#24317a', far: '#2a3a78', near: '#1c3954', ground: '#0e1b2c', top: '#2e8b62', sun: '#f4f1c9', night: 1 }    // night
  ];
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function withCss(o) {
    o.css = {};
    PAL_KEYS.forEach(k => { o.css[k] = 'rgb(' + (o[k][0] | 0) + ',' + (o[k][1] | 0) + ',' + (o[k][2] | 0) + ')'; });
    return o;
  }
  const PALS = RAW_PALS.map(p => { const o = { night: p.night }; PAL_KEYS.forEach(k => { o[k] = hexRgb(p[k]); }); return withCss(o); });
  function mixPal(a, b, t) {
    const o = { night: a.night + (b.night - a.night) * t };
    PAL_KEYS.forEach(k => { o[k] = a[k].map((v, i) => v + (b[k][i] - v) * t); });
    return withCss(o);
  }
  const palAnim = i => ({ from: PALS[i], to: PALS[i], t: 1, cur: PALS[i] });
  function palGo(pa, i) { pa.from = pa.cur; pa.to = PALS[i % PALS.length]; pa.t = 0; }
  function palTick(pa, dt) {
    if (pa.t < 1) { pa.t = Math.min(1, pa.t + dt / 1.6); pa.cur = mixPal(pa.from, pa.to, pa.t); }
  }
  const makeClouds = g => Array.from({ length: 5 }, () => ({ x: rand(0, g.W + 300), y: rand(0.06, 0.34), s: rand(0.7, 1.3), v: rand(0.05, 0.16) }));
  const makeNightStars = n => Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), s: rand(1, 2.4), p: rand(0, TAU) }));

  function cloud(ctx, x, y, s) {
    ctx.beginPath(); [[0, 0, 22], [24, -10, 26], [52, 0, 20]].forEach(([a, b, r]) => { ctx.moveTo(x + (a + r) * s, y + b * s); ctx.arc(x + a * s, y + b * s, r * s, 0, TAU); }); ctx.rect(x, y, 52 * s, 20 * s); ctx.fill();   // one shape: no seams
  }
  function drawSky(g, ctx, pal, scroll, gy) {
    const W = g.W, H = g.H, S = g.S, c = pal.css;
    const key = c.sky0 + c.sky1 + gy;
    if (g._skyKey !== key) {
      const gr = ctx.createLinearGradient(0, 0, 0, gy);
      gr.addColorStop(0, c.sky0); gr.addColorStop(1, c.sky1);
      g._sky = gr; g._skyKey = key;
    }
    ctx.fillStyle = g._sky;
    ctx.fillRect(-40, -40, W + 80, gy + 40);

    if (pal.night > 0.05) {
      ctx.fillStyle = '#fff';
      for (const s of g.nstars) {
        ctx.globalAlpha = pal.night * (0.35 + 0.65 * Math.abs(Math.sin(g.t * 1.5 + s.p)));
        ctx.fillRect(s.x * W, s.y * gy * 0.7, s.s * S, s.s * S);
      }
      ctx.globalAlpha = 1;
    }
    // sun / moon
    const sx = W * 0.82, sy = Math.min(H * 0.17, gy * 0.3), sr = 30 * S;
    ctx.fillStyle = c.sun;
    ctx.globalAlpha = 0.2; circle(ctx, sx, sy, sr * 2.1);
    ctx.globalAlpha = 0.35; circle(ctx, sx, sy, sr * 1.45);
    ctx.globalAlpha = 1; circle(ctx, sx, sy, sr);
    if (pal.night > 0.5) {
      ctx.fillStyle = 'rgba(0,0,0,.09)';
      circle(ctx, sx - sr * 0.32, sy - sr * 0.2, sr * 0.24);
      circle(ctx, sx + sr * 0.3, sy + sr * 0.28, sr * 0.17);
    }
    // clouds
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.85 - pal.night * 0.6;
    const span = W + 300 * S;
    for (const cl of g.clouds) {
      const x = (((cl.x - scroll * cl.v) % span) + span) % span - 150 * S;
      cloud(ctx, x, cl.y * gy, cl.s * S);
    }
    ctx.globalAlpha = 1;
  }
  function bubble(ctx, g, x, y, r, color) {
    const pulse = 1 + Math.sin(g.t * 7 + x * 0.01) * 0.08;
    ctx.globalAlpha = 0.28; ctx.fillStyle = color; circle(ctx, x, y, r * pulse);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * g.S;
    ctx.beginPath(); ctx.arc(x, y, r * pulse, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════
     DRAWN ART — breads, the three friends, Omani scenery
     ART pictures are cached and used like emoji.
  ═══════════════════════════════════════════ */
  let LINES = 0, INKC = '#222';   // set while a picture is turned into a colouring page
  function shape(x, fill, stroke, lw, path) {
    x.beginPath(); path(x);
    if (LINES) { if (fill && /^rgba/.test(fill)) return; if (fill) { x.fillStyle = lw === 0 && /^#(1|2|3)/.test(fill) && !/^#(2a1a1c|2a1611|1d1213|3a2|2b1)/.test(fill) ? INKC : '#fff'; x.fill(); } x.strokeStyle = INKC; x.lineWidth = LINES * (fill ? 1 : 0.7); x.lineJoin = x.lineCap = 'round'; x.stroke(); return; }
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); }
  }
  const oval = (cx, cy, rx, ry, rot) => x => x.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
  const poly = pts => x => { pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
  const CRUST = '#6b3410';
  function slicePath(k) {
    return x => {
      x.moveTo(-32 * k, 40 * k); x.lineTo(-32 * k, -6 * k);
      x.bezierCurveTo(-52 * k, -16 * k, -44 * k, -42 * k, -20 * k, -42 * k);
      x.lineTo(20 * k, -42 * k);
      x.bezierCurveTo(44 * k, -42 * k, 52 * k, -16 * k, 32 * k, -6 * k);
      x.lineTo(32 * k, 40 * k); x.closePath();
    };
  }
  function slice(x, crust, crumb, dot) {
    shape(x, crust, CRUST, 4, slicePath(1));
    shape(x, crumb, null, 0, slicePath(0.8));
    [[-14, -18], [10, -22], [2, 0], [-16, 10], [15, 14], [-2, 24]].forEach(([a, b]) => shape(x, dot, null, 0, oval(a, b, 3, 2)));
  }
  // each picture is drawn in a -50..50 box
  const ART = {
    'art:slice': x => slice(x, '#c9782e', '#ffe9bf', '#efcb8c'),
    'art:brown': x => slice(x, '#7d431a', '#d59b5c', '#a96a32'),
    'art:bun': x => {
      shape(x, '#e09a45', CRUST, 4, c => { c.moveTo(-44, 20); c.bezierCurveTo(-48, -48, 48, -48, 44, 20); c.quadraticCurveTo(42, 34, 26, 34); c.lineTo(-26, 34); c.quadraticCurveTo(-42, 34, -44, 20); });
      shape(x, '#ffe3ae', null, 0, c => { c.moveTo(-40, 20); c.lineTo(40, 20); c.quadraticCurveTo(38, 31, 26, 31); c.lineTo(-26, 31); c.quadraticCurveTo(-38, 31, -40, 20); });
      shape(x, 'rgba(255,255,255,.4)', null, 0, oval(-16, -16, 14, 6, -0.5));
      [[-24, 2], [-6, -20], [8, -6], [22, -14], [28, 6], [-8, 6]].forEach(([a, b], i) => shape(x, '#fff4d6', '#b8732c', 1, oval(a, b, 4.5, 2.8, i)));
    },
    'art:samoon': x => {
      x.rotate(-0.4);
      shape(x, '#d98a37', CRUST, 4, oval(0, 0, 47, 22));
      shape(x, 'rgba(255,255,255,.3)', null, 0, oval(-6, -11, 28, 4));
      [-22, 0, 22].forEach(a => shape(x, null, '#ffe3ae', 5, c => { c.moveTo(a - 6, 9); c.lineTo(a + 6, -9); }));
    },
    'art:khubz': x => {
      shape(x, '#f0c988', CRUST, 4, oval(0, 0, 44, 40));
      [[-18, -14, 8], [12, -20, 6], [20, 8, 9], [-8, 14, 7], [-26, 10, 4], [4, -2, 5], [6, 28, 5]].forEach(([a, b, r]) => shape(x, '#b8732c', null, 0, oval(a, b, r, r * 0.75, a)));
    },
    'art:dhow': x => {
      shape(x, '#5d3517', null, 0, c => { c.moveTo(-48, 14); c.quadraticCurveTo(0, 26, 48, 4); c.quadraticCurveTo(40, 34, 14, 36); c.lineTo(-26, 36); c.quadraticCurveTo(-42, 34, -48, 14); });
      shape(x, null, '#3e220d', 3, c => { c.moveTo(-6, 20); c.lineTo(-2, -44); });
      shape(x, '#fff7e6', '#d9c29a', 1.5, c => { c.moveTo(-30, 10); c.quadraticCurveTo(-4, -22, 20, -48); c.quadraticCurveTo(38, -14, 30, 8); c.quadraticCurveTo(0, 2, -30, 10); });
    },
    'art:pot': x => {
      shape(x, '#c46a3a', '#6e3214', 4, c => { c.moveTo(-16, -34); c.quadraticCurveTo(-14, -24, -26, -14); c.bezierCurveTo(-46, 6, -34, 34, -18, 42); c.lineTo(18, 42); c.bezierCurveTo(34, 34, 46, 6, 26, -14); c.quadraticCurveTo(14, -24, 16, -34); c.closePath(); });
      shape(x, '#a4522a', '#6e3214', 4, oval(0, -36, 20, 6));
      shape(x, null, '#ffe3b8', 4, c => { c.moveTo(-34, 6); for (let i = 1; i <= 8; i++) c.lineTo(-34 + i * 8.5, i % 2 ? -3 : 6); });
      shape(x, 'rgba(255,255,255,.28)', null, 0, oval(-20, 8, 5, 14, 0.25));
    },
    'art:pots': x => {
      const jar = (cx, by, k, col) => { x.save(); x.translate(cx, by); x.scale(k, k); shape(x, col, '#6e3214', 5, c => { c.moveTo(-14, -76); c.quadraticCurveTo(-12, -64, -26, -52); c.bezierCurveTo(-44, -32, -30, -4, -16, 0); c.lineTo(16, 0); c.bezierCurveTo(30, -4, 44, -32, 26, -52); c.quadraticCurveTo(12, -64, 14, -76); c.closePath(); }); shape(x, null, '#ffe3b8', 4, c => { c.moveTo(-31, -30); c.quadraticCurveTo(0, -22, 31, -30); }); x.restore(); };
      jar(0, -4, 0.6, '#d98a4e'); jar(-17, 43, 0.62, '#c46a3a'); jar(17, 43, 0.62, '#b55b2d');
    },
    'art:dates': x => {
      [[-22, -6], [-8, -12], [8, -12], [22, -6], [-15, -20], [0, -26], [15, -20], [-2, -8]].forEach(([a, b], i) => { shape(x, i % 2 ? '#7a3512' : '#5b230b', '#36130480', 2, oval(a, b, 10, 7, i)); shape(x, 'rgba(255,220,180,.5)', null, 0, oval(a - 2, b - 3, 3, 1.4, i)); });
      shape(x, '#dcae62', '#7c5320', 4, c => { c.moveTo(-40, -4); c.lineTo(-30, 40); c.lineTo(30, 40); c.lineTo(40, -4); c.closePath(); });
      [6, 17, 28].forEach((b, n) => { for (let i = -3; i <= 3; i++) shape(x, null, n % 2 ? '#a8231f' : '#9a6b2d', 3.5, c => { c.moveTo(i * 9 - 3, b); c.lineTo(i * 9 + 3, b + 4); }); });
      shape(x, null, '#7c5320', 6, c => { c.moveTo(-41, -4); c.lineTo(41, -4); });
    },
    'art:burner': x => {
      [[-9, 0.55], [8, 0.4]].forEach(([a, o]) => shape(x, null, 'rgba(255,255,255,' + o + ')', 5, c => { c.moveTo(a, -16); c.bezierCurveTo(a - 14, -26, a + 12, -34, a - 2, -47); }));
      shape(x, '#ff8a3c', null, 0, oval(0, -11, 20, 7));
      shape(x, '#e9dcc3', '#7b5b34', 4, poly([[-30, -12], [30, -12], [22, 14], [-22, 14]]));
      shape(x, '#d8c6a2', '#7b5b34', 4, poly([[-14, 14], [14, 14], [26, 41], [-26, 41]]));
      [-14, 0, 14].forEach((a, i) => shape(x, i % 2 ? '#1f7a45' : '#c8102e', null, 0, poly([[a - 6, 1], [a, -6], [a + 6, 1], [a, 8]])));
    },
    'art:chest': x => {
      shape(x, '#7b4218', '#3b1d08', 4, c => c.rect(-42, -18, 84, 54));
      shape(x, '#93521f', '#3b1d08', 4, c => c.rect(-45, -30, 90, 16));
      shape(x, '#5d2f10', null, 0, c => { c.rect(-38, 36, 10, 6); c.rect(28, 36, 10, 6); });
      x.fillStyle = '#f0c24b';
      for (let i = -4; i <= 4; i++) { circle(x, i * 9.2, -22, 2.6); circle(x, i * 9.2, 29, 2.6); }
      [-26, 26].forEach(a => { circle(x, a, 6, 3.2); [0, 1, 2, 3, 4, 5].forEach(i => circle(x, a + Math.cos(i * TAU / 6) * 9, 6 + Math.sin(i * TAU / 6) * 9, 2.4)); });
      shape(x, '#f0c24b', '#8a5a10', 2.5, c => c.rect(-8, -16, 16, 20));
      shape(x, '#3b1d08', null, 0, oval(0, -6, 2.6, 4));
    },
    'art:rock': x => {
      shape(x, '#a98467', '#5f4431', 4, poly([[-42, 40], [-34, 4], [-14, -24], [12, -30], [30, -6], [43, 40]]));
      shape(x, '#c6a184', null, 0, poly([[-30, 6], [-12, -20], [10, -26], [0, 0], [-16, 14]]));
      shape(x, null, '#7a5a44', 3, c => { c.moveTo(10, 6); c.lineTo(18, 20); c.lineTo(12, 32); });
    },
    'art:coin': x => {
      shape(x, '#f5b921', '#a86a06', 5, oval(0, 0, 42, 42));
      shape(x, '#ffdc63', '#d8940f', 3, oval(0, 0, 32, 32));
      shape(x, '#b97708', null, 0, c => { c.moveTo(-22, 10); c.quadraticCurveTo(0, 17, 22, 8); c.quadraticCurveTo(16, 21, 6, 21); c.lineTo(-10, 21); c.quadraticCurveTo(-19, 20, -22, 10); });
      shape(x, '#b97708', null, 0, c => { c.moveTo(-14, 7); c.quadraticCurveTo(0, -8, 9, -24); c.quadraticCurveTo(19, -6, 14, 6); c.closePath(); });
      shape(x, 'rgba(255,255,255,.6)', null, 0, oval(-20, -20, 8, 3.5, -0.8));
    }
  };

  /* Drawn pictures that take the place of emoji inside the games, so that they
     look the same (and match the drawings) on every phone. Same -50..50 box. */
  const INK = '#171432';
  const face2 = (x, y, r, w, look, brow) => [-1, 1].forEach(s => {
    shape(x, '#fff', INK, 2.5, oval(s * w, y, r, r * 1.1)); shape(x, INK, null, 0, oval(s * w + (look || 0), y + r * 0.25, r * 0.48, r * 0.55)); shape(x, '#fff', null, 0, oval(s * w + (look || 0) + r * 0.16, y, r * 0.17, r * 0.17));
    if (brow) shape(x, null, INK, 4.5, c => { c.moveTo(s * (w + r), y - r * 1.55); c.lineTo(s * (w - r * 0.8), y - r * 0.85); });
  });
  const fangs = (x, y, n, w, h) => { for (let i = 0; i < n; i++) shape(x, '#fff', null, 0, poly([[-w * n / 2 + i * w, y], [-w * n / 2 + (i + 1) * w, y], [-w * n / 2 + (i + 0.5) * w, y + h]])); };
  const spiky = (x, n, r0, r1, seed) => c => { for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + 0.2, r = i % 2 ? r1 : r0 * (0.84 + 0.32 * Math.abs(Math.sin(i * seed))); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
  Object.assign(ART, {
    '💥': x => { shape(x, '#ff5a1f', '#a81c0a', 3, spiky(x, 11, 47, 27, 2.1)); shape(x, '#ffb21f', null, 0, spiky(x, 11, 38, 21, 3.3)); shape(x, '#fff2a8', null, 0, spiky(x, 9, 26, 14, 1.7)); shape(x, '#fff', null, 0, oval(0, 0, 10, 10)); },
    '💣': x => {
      shape(x, '#2a2f55', INK, 4, oval(-3, 9, 34, 34)); shape(x, '#3d4580', null, 0, oval(-9, 1, 22, 20)); shape(x, 'rgba(255,255,255,.75)', null, 0, oval(-18, -7, 8, 5, -0.7));
      shape(x, '#8d96b8', INK, 3.5, c => { c.save(); c.translate(18, -19); c.rotate(0.75); c.rect(-10, -8, 20, 12); c.restore(); });
      shape(x, null, '#c98a3c', 5, c => { c.moveTo(24, -26); c.quadraticCurveTo(30, -42, 41, -37); });
      face2(x, 8, 8, 13, 1, true); shape(x, null, '#fff', 3.5, c => { c.moveTo(-12, 28); c.quadraticCurveTo(-3, 21, 8, 28); });
    },
    'art:burnt': x => { slice(x, '#1f1a22', '#3b323b', '#6b5a5a'); [[-20, -8], [16, 4], [-4, 22]].forEach(([a, b]) => shape(x, '#ff6a2a', null, 0, oval(a, b, 4, 2.4, a))); face2(x, -8, 7, 12, 0, true); shape(x, null, '#ff8a4a', 3, c => { c.moveTo(-10, 15); c.quadraticCurveTo(0, 8, 10, 15); }); },
    'art:hot': x => { x.save(); x.translate(0, 8); x.scale(0.82, 0.82); ART['art:samoon'](x); x.restore(); [[-20, 0], [0, -8], [20, 0]].forEach(([a, b]) => shape(x, null, '#ffd23c', 5, c => { c.moveTo(a, b - 16); c.bezierCurveTo(a - 9, b - 24, a + 9, b - 30, a, b - 40); })); },
    '⭐': x => { shape(x, '#ffc21a', '#a85c00', 4, c => star5(c, 0, 3, 46)); shape(x, '#ffe473', null, 0, c => star5(c, 0, 1, 30)); face2(x, 2, 6, 9, 0); shape(x, null, INK, 3, c => { c.moveTo(-6, 14); c.quadraticCurveTo(0, 20, 6, 14); }); shape(x, 'rgba(255,255,255,.85)', null, 0, oval(-13, -14, 7, 3, -0.8)); },
    // Khalid's enemies
    '👾': x => {
      [-26, -9, 9, 26].forEach((a, i) => shape(x, '#7a2fd0', INK, 3.5, oval(a, 30 + (i % 2) * 5, 9, 14)));
      [-1, 1].forEach(s => { shape(x, null, INK, 9, c => { c.moveTo(s * 16, -26); c.lineTo(s * 25, -40); }); shape(x, null, '#a45bff', 4.5, c => { c.moveTo(s * 16, -26); c.lineTo(s * 25, -40); }); shape(x, '#ffd23c', INK, 3, oval(s * 27, -42, 7, 7)); });
      shape(x, '#9a4bff', INK, 4, c => { c.moveTo(-42, 26); c.bezierCurveTo(-50, -44, 50, -44, 42, 26); c.quadraticCurveTo(0, 40, -42, 26); }); shape(x, '#c08bff', null, 0, oval(-12, -16, 18, 8, -0.4));
      face2(x, -3, 11, 15, 0, true); shape(x, '#3b0f6e', INK, 2.5, c => { c.moveTo(-18, 15); c.quadraticCurveTo(0, 34, 18, 15); c.closePath(); }); fangs(x, 16, 3, 9, 7);
    },
    '🛸': x => {
      shape(x, 'rgba(150,240,255,.85)', INK, 3.5, c => { c.arc(0, -4, 25, Math.PI, 0); c.closePath(); }); shape(x, '#59e07b', INK, 2.5, oval(0, -8, 14, 15)); face2(x, -10, 5.5, 6.5, 0); shape(x, 'rgba(255,255,255,.8)', null, 0, oval(-13, -17, 4, 8, 0.5));
      shape(x, '#e2467c', INK, 4, oval(0, 8, 47, 15)); shape(x, '#ff83ab', null, 0, oval(0, 3, 38, 7)); [-30, -10, 10, 30].forEach((a, i) => shape(x, i % 2 ? '#fff27a' : '#7df3ff', INK, 2, oval(a, 12 - Math.abs(a) * 0.08, 4.5, 4))); shape(x, '#5a1c48', INK, 3, oval(0, 23, 15, 5));
    },
    '👽': x => {
      shape(x, '#48505f', INK, 3.5, boxPath(-9, 18, 18, 26, 4)); shape(x, '#ff4d8d', INK, 2.5, oval(0, 44, 7, 4));
      [-1, 1].forEach(s => shape(x, '#22a35a', INK, 3.5, c => { c.moveTo(s * 20, 8); c.quadraticCurveTo(s * 46, 8, s * 42, 34); c.lineTo(s * 30, 30); c.quadraticCurveTo(s * 32, 20, s * 18, 22); c.closePath(); }));
      shape(x, '#3ddc7a', INK, 4, c => { c.moveTo(-34, -14); c.bezierCurveTo(-36, -54, 36, -54, 34, -14); c.quadraticCurveTo(30, 18, 0, 26); c.quadraticCurveTo(-30, 18, -34, -14); }); shape(x, '#8df5b2', null, 0, oval(-13, -34, 12, 5, -0.5));
      [-1, 1].forEach(s => { shape(x, INK, null, 0, oval(s * 14, -10, 11, 15, s * 0.45)); shape(x, '#ff4d8d', null, 0, oval(s * 13, -7, 4.5, 6, s * 0.45)); shape(x, '#fff', null, 0, oval(s * 11, -14, 2.4, 3)); });
      shape(x, null, INK, 3.5, c => { c.moveTo(-9, 14); c.lineTo(9, 14); });
    },
    '☄️': x => { shape(x, '#8a5442', INK, 4, poly([[-40, -8], [-26, -34], [4, -42], [32, -28], [43, 4], [28, 34], [-4, 42], [-34, 26]])); shape(x, '#b0765c', null, 0, poly([[-32, -8], [-20, -28], [4, -34], [20, -24], [-2, -10], [-20, 6]])); [[14, 8, 9], [-14, 18, 7], [18, -14, 5]].forEach(([a, b, r]) => { shape(x, '#ff7a1a', '#5c2a1c', 3, oval(a, b, r, r * 0.8)); shape(x, '#ffd84d', null, 0, oval(a, b, r * 0.45, r * 0.35)); }); },
    '🤖': x => {
      [-1, 1].forEach(s => { shape(x, '#39415a', INK, 3.5, boxPath(s * 37 - 9, -14, 18, 44, 6)); shape(x, '#ff5a3c', INK, 2, oval(s * 37, 34, 6, 6)); });
      shape(x, '#5f7396', INK, 4, c => { c.moveTo(-30, -30); c.lineTo(-18, -42); c.lineTo(18, -42); c.lineTo(30, -30); c.lineTo(30, 24); c.lineTo(14, 40); c.lineTo(-14, 40); c.lineTo(-30, 24); c.closePath(); }); shape(x, '#8ea4c8', null, 0, poly([[-24, -27], [-15, -36], [8, -36], [-6, -20], [-24, -16]]));
      shape(x, INK, null, 0, boxPath(-23, -17, 46, 17, 7)); [-1, 1].forEach(s => shape(x, '#ff3d4f', null, 0, boxPath(s * 11 - 6, -12, 12, 7, 2)));
      [-1, 1].forEach(s => [6, 30].forEach(y => shape(x, '#ffd23c', INK, 1.5, oval(s * 21, y - 1, 2.6, 2.6)))); shape(x, '#2b3247', INK, 2.5, boxPath(-14, 10, 28, 13, 3)); for (let i = 0; i < 3; i++) shape(x, null, '#7df3ff', 2.5, c => { c.moveTo(-8 + i * 8, 13); c.lineTo(-8 + i * 8, 20); });
    },
    'art:dart': x => {   // it stops, aims, then dives: nose down
      shape(x, '#ff9a2e', INK, 3, poly([[-13, -32], [0, -49], [13, -32]])); [-1, 1].forEach(s => { shape(x, '#8e0f2a', INK, 3.5, poly([[s * 9, -20], [s * 45, -34], [s * 38, -4], [s * 13, 12]])); shape(x, '#ffd23c', INK, 2, oval(s * 36, -20, 4.5, 4.5)); });
      shape(x, '#ee2849', INK, 4, c => { c.moveTo(-18, -32); c.quadraticCurveTo(-22, 14, 0, 48); c.quadraticCurveTo(22, 14, 18, -32); c.closePath(); }); shape(x, '#ff7f93', null, 0, c => { c.moveTo(-12, -26); c.quadraticCurveTo(-13, 8, -3, 26); c.quadraticCurveTo(-4, 0, -4, -26); c.closePath(); }); face2(x, -6, 7, 9, 0, true); shape(x, '#fff', INK, 2, poly([[-6, 24], [6, 24], [0, 41]]));
    },
    '👹': x => {
      [-1, 1].forEach(s => { shape(x, '#ffe9b8', INK, 4, c => { c.moveTo(s * 17, -31); c.quadraticCurveTo(s * 45, -30, s * 40, -52); c.quadraticCurveTo(s * 24, -46, s * 9, -40); c.closePath(); }); shape(x, '#b3122c', INK, 4, oval(s * 40, 0, 9, 13)); });
      shape(x, '#e8263f', INK, 4.5, c => { c.moveTo(-40, -6); c.bezierCurveTo(-40, -48, 40, -48, 40, -6); c.bezierCurveTo(42, 34, 22, 46, 0, 46); c.bezierCurveTo(-22, 46, -42, 34, -40, -6); }); shape(x, '#ff6b7d', null, 0, oval(-15, -27, 16, 6, -0.35));
      [-1, 1].forEach(s => { shape(x, '#fff27a', INK, 3, oval(s * 16, -6, 11, 10)); shape(x, INK, null, 0, oval(s * 14, -4, 4, 6)); shape(x, null, INK, 7, c => { c.moveTo(s * 32, -25); c.lineTo(s * 6, -14); }); }); shape(x, '#b3122c', INK, 3, oval(0, 9, 9, 6));
      shape(x, '#3d0a18', INK, 3.5, c => { c.moveTo(-27, 19); c.quadraticCurveTo(0, 28, 27, 19); c.quadraticCurveTo(20, 42, 0, 41); c.quadraticCurveTo(-20, 42, -27, 19); }); [-1, 1].forEach(s => shape(x, '#fff', INK, 2, poly([[s * 22, 24], [s * 12, 26], [s * 18, 8]]))); fangs(x, 24, 3, 7, 6);
    },
    '🐙': x => {
      for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3, p = c => { c.moveTo(s * (8 + k * 9), 14); c.bezierCurveTo(s * (14 + k * 16), 40 - k * 6, s * (26 + k * 12), 44 - k * 12, s * (18 + k * 14), 48 - k * 15); }; shape(x, null, INK, 16, p); shape(x, null, k % 2 ? '#d43a94' : '#ff57b0', 10, p); }
      shape(x, '#ff57b0', INK, 4.5, c => { c.moveTo(-33, 12); c.bezierCurveTo(-46, -54, 46, -54, 33, 12); c.quadraticCurveTo(0, 30, -33, 12); }); shape(x, '#ff9ad0', null, 0, oval(-14, -30, 14, 7, -0.5)); [[20, -30, 4], [27, -19, 3], [12, -37, 3]].forEach(([a, b, r]) => shape(x, '#c22a80', null, 0, oval(a, b, r, r)));
      face2(x, -7, 12, 15, 0, true); shape(x, '#5a0f3c', INK, 3, oval(0, 13, 8, 6));
    },
    '🦑': x => {
      [-28, -17, -6, 6, 17, 28].forEach((a, i) => { const p = c => { c.moveTo(a * 0.7, 14); c.bezierCurveTo(a, 26, a * 0.7 + (i % 2 ? 8 : -8), 36, a, 48); }; shape(x, null, INK, 12, p); shape(x, null, i % 2 ? '#1f8fd6' : '#3cc2ff', 6.5, p); });
      shape(x, '#1f8fd6', INK, 4, poly([[0, -52], [36, -18], [12, -14], [-12, -14], [-36, -18]])); shape(x, '#3cc2ff', INK, 4.5, c => { c.moveTo(0, -49); c.bezierCurveTo(26, -28, 29, 0, 25, 17); c.quadraticCurveTo(0, 28, -25, 17); c.bezierCurveTo(-29, 0, -26, -28, 0, -49); }); shape(x, '#a4e6ff', null, 0, oval(-9, -22, 5, 14, 0.35));
      face2(x, 0, 10, 12.5, 0, true); shape(x, '#0d3a5c', INK, 2.5, oval(0, 15, 7, 4));
    },
    '🐲': x => {
      [-1, 1].forEach(s => { shape(x, '#0f7a4a', INK, 4, poly([[s * 27, -10], [s * 50, -28], [s * 46, -6], [s * 51, 8], [s * 41, 12], [s * 38, 26], [s * 26, 18]])); shape(x, '#ffe08a', INK, 3.5, c => { c.moveTo(s * 12, -30); c.quadraticCurveTo(s * 22, -50, s * 34, -52); c.quadraticCurveTo(s * 32, -34, s * 26, -22); c.closePath(); }); });
      shape(x, '#ff9a2e', INK, 3, poly([[-9, -34], [-4, -48], [0, -37], [5, -48], [9, -34]])); shape(x, '#1fbf6b', INK, 4.5, c => { c.moveTo(-31, -10); c.bezierCurveTo(-33, -42, 33, -42, 31, -10); c.quadraticCurveTo(34, 10, 25, 20); c.quadraticCurveTo(22, 46, 0, 46); c.quadraticCurveTo(-22, 46, -25, 20); c.quadraticCurveTo(-34, 10, -31, -10); }); shape(x, '#8df0b4', null, 0, oval(0, 25, 21, 15));
      [-1, 1].forEach(s => { shape(x, '#fff27a', INK, 3, oval(s * 15, -8, 9.5, 9)); shape(x, INK, null, 0, oval(s * 13.5, -7, 2.8, 7)); shape(x, null, INK, 6, c => { c.moveTo(s * 28, -24); c.lineTo(s * 6, -15); }); shape(x, INK, null, 0, oval(s * 8, 16, 3.4, 4.4)); }); shape(x, '#7a1020', INK, 3, c => { c.moveTo(-19, 28); c.quadraticCurveTo(0, 36, 19, 28); c.quadraticCurveTo(10, 43, 0, 42); c.quadraticCurveTo(-10, 43, -19, 28); }); fangs(x, 31, 4, 7, 6);
    },
    '🦂': x => { x.translate(0, 40); x.scale(0.34, 0.34); BOTS.boss.paint(x); },
    // things in the air on Numair's road: they fly to the left
    '🐝': x => {
      [[4, -26, 0.5], [18, -22, 1]].forEach(([a, b, r]) => shape(x, 'rgba(210,240,255,.9)', INK, 3, oval(a, b, 11, 20, r))); shape(x, INK, null, 0, poly([[38, 4], [50, 9], [38, 16]])); shape(x, '#ffc81f', INK, 4, oval(4, 8, 38, 24));
      x.save(); x.beginPath(); x.ellipse(4, 8, 36, 22, 0, 0, TAU); x.clip(); x.fillStyle = INK; [2, 19, 34].forEach(a => x.fillRect(a, -20, 9, 60)); x.restore();
      shape(x, '#fff', INK, 2.5, oval(-19, 2, 9, 10)); shape(x, INK, null, 0, oval(-22, 4, 4, 5)); shape(x, null, INK, 5, c => { c.moveTo(-33, -9); c.lineTo(-13, -8); }); shape(x, null, INK, 3, c => { c.moveTo(-28, 19); c.quadraticCurveTo(-22, 15, -16, 19); c.moveTo(-20, -14); c.quadraticCurveTo(-26, -26, -34, -26); });
    },
    '🦅': x => {
      shape(x, '#5e3417', INK, 3.5, poly([[34, 4], [50, -4], [49, 8], [51, 18], [34, 16]])); shape(x, '#7a4622', INK, 4, oval(8, 10, 33, 16)); shape(x, '#5e3417', INK, 4, c => { c.moveTo(-8, 4); c.quadraticCurveTo(0, -42, 34, -44); c.lineTo(28, -32); c.lineTo(36, -28); c.lineTo(28, -20); c.lineTo(34, -14); c.quadraticCurveTo(26, 6, 14, 8); c.closePath(); });
      shape(x, '#fff', INK, 4, oval(-22, 0, 17, 15)); shape(x, '#ffb21f', INK, 3, c => { c.moveTo(-35, -6); c.quadraticCurveTo(-52, -2, -48, 12); c.quadraticCurveTo(-42, 5, -34, 7); c.closePath(); }); shape(x, INK, null, 0, oval(-26, -1, 3.6, 4.4)); shape(x, null, INK, 4.5, c => { c.moveTo(-36, -11); c.lineTo(-19, -6); });
    },
    '🦇': x => { [-1, 1].forEach(s => shape(x, '#4a2c86', INK, 3.5, c => { c.moveTo(s * 10, 0); c.quadraticCurveTo(s * 24, -32, s * 50, -24); c.quadraticCurveTo(s * 44, -4, s * 46, 12); c.quadraticCurveTo(s * 36, 2, s * 31, 14); c.quadraticCurveTo(s * 23, 6, s * 12, 18); c.closePath(); })); [-1, 1].forEach(s => shape(x, '#6a45b8', INK, 3, poly([[s * 4, -14], [s * 16, -32], [s * 17, -8]]))); shape(x, '#6a45b8', INK, 4, oval(0, 4, 19, 20)); face2(x, 0, 6.5, 8.5, -1, true); fangs(x, 12, 2, 8, 7); },
    'art:barrel': x => { shape(x, '#a8642c', INK, 4, oval(0, 0, 41, 41)); shape(x, '#c98746', null, 0, oval(0, 0, 31, 31)); [-17, 0, 17].forEach(a => shape(x, null, '#7c4418', 3.5, c => { const h = Math.sqrt(31 * 31 - a * a); c.moveTo(a, -h); c.lineTo(a, h); })); shape(x, null, '#d9dfec', 5.5, oval(0, 0, 35, 35)); shape(x, '#c8102e', INK, 2.5, poly([[0, -13], [13, 0], [0, 13], [-13, 0]])); },
    'art:tower': x => { ['#c46a3a', '#d98a4e', '#b55b2d'].forEach((col, i) => { const y = 34 - i * 30, k = 1 - i * 0.14; shape(x, col, '#5c2710', 3.5, c => { c.moveTo(-14 * k, y - 20); c.bezierCurveTo(-34 * k, y - 10, -30 * k, y + 12, -15 * k, y + 14); c.lineTo(15 * k, y + 14); c.bezierCurveTo(30 * k, y + 12, 34 * k, y - 10, 14 * k, y - 20); c.closePath(); }); shape(x, null, '#ffe3b8', 3, c => { c.moveTo(-23 * k, y); for (let q = 1; q <= 6; q++) c.lineTo(-23 * k + q * 7.7 * k, y + (q % 2 ? -5 : 1)); }); }); },
    // powers
    '🧲': x => { x.rotate(0.35); shape(x, null, INK, 30, c => { c.moveTo(-23, 32); c.lineTo(-23, -4); c.arc(0, -4, 23, Math.PI, 0); c.lineTo(23, 32); }); shape(x, null, '#ff3355', 21, c => { c.moveTo(-23, 24); c.lineTo(-23, -4); c.arc(0, -4, 23, Math.PI, 0); c.lineTo(23, 24); }); [-23, 23].forEach(a => { x.fillStyle = '#eef2ff'; x.fillRect(a - 10.5, 18, 21, 17); }); shape(x, null, 'rgba(255,255,255,.65)', 5, c => c.arc(0, -4, 26, Math.PI * 1.15, Math.PI * 1.5)); },
    '⏰': x => { [-1, 1].forEach(s => { shape(x, '#ffb21f', INK, 3.5, oval(s * 23, -31, 13, 9, s * 0.65)); shape(x, null, INK, 7, c => { c.moveTo(s * 20, 32); c.lineTo(s * 28, 43); }); }); shape(x, '#ff4d6a', INK, 4, oval(0, 3, 37, 37)); shape(x, '#fff', INK, 2.5, oval(0, 3, 27, 27)); shape(x, null, INK, 5, c => { c.moveTo(0, -14); c.lineTo(0, 3); c.lineTo(12, 10); }); },
    '🍄': x => { shape(x, '#fff0d2', INK, 4, c => { c.moveTo(-17, 4); c.quadraticCurveTo(-23, 42, -13, 43); c.lineTo(13, 43); c.quadraticCurveTo(23, 42, 17, 4); c.closePath(); }); shape(x, '#ff3b4e', INK, 4, c => { c.moveTo(-45, 8); c.bezierCurveTo(-45, -58, 45, -58, 45, 8); c.quadraticCurveTo(0, 20, -45, 8); }); [[-22, -12, 9], [8, -26, 11], [29, -4, 7], [-2, -2, 6]].forEach(([a, b, r]) => shape(x, '#fff', null, 0, oval(a, b, r, r * 0.9))); face2(x, 23, 5, 8, 0); },
    '❤️': x => { const h = k => c => { c.moveTo(0, 40 * k); c.bezierCurveTo(-62 * k, 0, -44 * k, -44 * k, -20 * k, -38 * k); c.quadraticCurveTo(-6 * k, -36 * k, 0, -20 * k); c.quadraticCurveTo(6 * k, -36 * k, 20 * k, -38 * k); c.bezierCurveTo(44 * k, -44 * k, 62 * k, 0, 0, 40 * k); }; shape(x, '#ff2f55', '#7d0a26', 4.5, h(1)); shape(x, '#ff6d87', null, 0, h(0.62)); shape(x, '#fff', null, 0, oval(-23, -22, 8, 5, -0.7)); },
    '💔': x => { ART['❤️'](x); shape(x, null, INK, 7, c => { c.moveTo(4, -30); c.lineTo(-8, -12); c.lineTo(8, 2); c.lineTo(-5, 16); c.lineTo(2, 34); }); shape(x, null, '#fff', 3, c => { c.moveTo(4, -30); c.lineTo(-8, -12); c.lineTo(8, 2); c.lineTo(-5, 16); c.lineTo(2, 34); }); },
    '🛡️': x => { const p = k => c => { c.moveTo(0, -44 * k); c.quadraticCurveTo(20 * k, -32 * k, 38 * k, -32 * k); c.quadraticCurveTo(40 * k, 22 * k, 0, 46 * k); c.quadraticCurveTo(-40 * k, 22 * k, -38 * k, -32 * k); c.quadraticCurveTo(-20 * k, -32 * k, 0, -44 * k); }; shape(x, '#e8eefc', INK, 4, p(1)); shape(x, '#2b8cff', null, 0, p(0.78)); shape(x, '#6fb8ff', null, 0, c => { c.moveTo(0, -34); c.quadraticCurveTo(-16, -25, -30, -25); c.quadraticCurveTo(-31, 17, 0, 36); c.closePath(); }); shape(x, '#ffd23c', INK, 2.5, c => star5(c, 0, 0, 15)); },
    '⚡': x => { shape(x, '#ffd21f', '#8a4b00', 4.5, poly([[10, -48], [-30, 8], [-6, 8], [-14, 48], [30, -12], [5, -12], [22, -48]])); shape(x, '#fff6b0', null, 0, poly([[8, -38], [-18, 1], [-7, 1], [2, -14]])); },
    '🔥': x => { shape(x, '#ff4d1f', '#8c1606', 4, c => { c.moveTo(0, 46); c.bezierCurveTo(-46, 44, -40, 4, -22, -12); c.quadraticCurveTo(-18, 2, -9, 2); c.bezierCurveTo(-20, -26, 0, -38, 6, -50); c.bezierCurveTo(8, -30, 40, -14, 36, 18); c.quadraticCurveTo(32, 44, 0, 46); }); shape(x, '#ffb01f', null, 0, c => { c.moveTo(0, 42); c.bezierCurveTo(-28, 40, -26, 14, -12, 4); c.quadraticCurveTo(-6, 14, 0, 6); c.quadraticCurveTo(2, -10, 8, -16); c.bezierCurveTo(12, 0, 28, 8, 24, 24); c.quadraticCurveTo(20, 41, 0, 42); }); shape(x, '#fff3a8', null, 0, oval(1, 30, 9, 11)); },
    '🎯': x => { [[40, '#ff3355'], [30, '#fff'], [20, '#ff3355'], [9, '#fff27a']].forEach(([r, c], i) => shape(x, c, i ? null : INK, 4, oval(0, 0, r, r))); shape(x, null, INK, 6, c => { c.moveTo(0, 0); c.lineTo(34, -34); }); shape(x, '#2b8cff', INK, 2.5, poly([[28, -28], [44, -32], [36, -46], [30, -40]])); }
  });

  /* Salim: feet at (0,0), about 165 units tall */
  const SKIN = '#dda47a', SKIN_D = '#b87c52', HAIR = '#17110f';
  function star5(x, cx, cy, r) {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r;
      x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    x.closePath();
  }
  function drawSalim(x, outfit, o) {
    o = o || {};
    const step = Math.sin(o.walk || 0) * (o.move || 0), happy = o.happy || 0, look = o.look || 0;
    const robe = outfit === 'dishdasha';
    const shirt = { denim: '#5f86ab', oman: '#d3122a', dishdasha: '#ffffff', king: '#7c3aed' }[outfit] || '#5f86ab';
    const edge = { denim: '#34587c', oman: '#8c0a1b', dishdasha: '#a9b4c2', king: '#4c1d95' }[outfit] || '#34587c';
    if (outfit === 'king') shape(x, '#e11d48', '#9f1239', 2, poly([[-26, -90], [26, -90], [46 - step * 4, -14], [-46 - step * 4, -14]]));
    // legs + shoes
    [-1, 1].forEach(s => {
      const fx = s * 13 + step * 8 * s, lift = Math.max(0, step * s) * 7;
      if (!robe) shape(x, null, outfit === 'oman' ? SKIN : '#28324a', 13, c => { c.moveTo(s * 12, -42); c.lineTo(fx, -10 - lift); });
      else shape(x, null, SKIN, 9, c => { c.moveTo(s * 11, -20); c.lineTo(fx, -8 - lift); });
      shape(x, robe ? '#8a5a2b' : '#ffffff', '#1f2937', 2.5, oval(fx + s * 3, -5 - lift, 12, 6));
    });
    // raised arms
    [-1, 1].forEach(s => {
      const up = happy * 5, hx = s * 47, hy = -140 - up;
      shape(x, null, SKIN_D, 13, c => { c.moveTo(s * 28, -84); c.quadraticCurveTo(s * 50, -96, hx, hy); });
      shape(x, null, SKIN, 10, c => { c.moveTo(s * 28, -84); c.quadraticCurveTo(s * 50, -96, hx, hy); });
      const sl = robe ? -122 : -98;
      shape(x, null, edge, 23, c => { c.moveTo(s * 25, -82); c.quadraticCurveTo(s * 44, -92, s * (robe ? 47 : 42), sl); });
      shape(x, null, shirt, 19, c => { c.moveTo(s * 25, -82); c.quadraticCurveTo(s * 44, -92, s * (robe ? 47 : 42), sl); });
      shape(x, SKIN, SKIN_D, 2, oval(hx, hy - 4, 9, 9));
      [-0.7, 0, 0.7].forEach(a => shape(x, null, SKIN, 5, c => { c.moveTo(hx, hy - 8); c.lineTo(hx + Math.sin(a) * 13, hy - 8 - Math.cos(a) * 9); }));
    });
    // body
    if (robe) {
      shape(x, shirt, edge, 2.5, c => { c.moveTo(-28, -92); c.lineTo(28, -92); c.quadraticCurveTo(29, -40, 35, -12); c.quadraticCurveTo(0, -6, -35, -12); c.quadraticCurveTo(-29, -40, -28, -92); });
      shape(x, null, '#d5dbe4', 2, c => { c.moveTo(-12, -14); c.lineTo(-9, -48); c.moveTo(14, -14); c.lineTo(10, -44); });
      shape(x, null, '#b08d3c', 2.5, c => { c.moveTo(6, -90); c.lineTo(7, -68); });
      shape(x, '#b08d3c', null, 0, oval(7, -65, 3, 5));
    } else {
      shape(x, shirt, edge, 2.5, c => { c.moveTo(-29, -92); c.lineTo(29, -92); c.quadraticCurveTo(32, -60, 33, -32); c.quadraticCurveTo(0, -26, -33, -32); c.quadraticCurveTo(-32, -60, -29, -92); });
      if (outfit === 'oman') {
        shape(x, '#ffffff', null, 0, poly([[-31, -56], [31, -56], [32, -50], [-32, -50]]));
        shape(x, '#0b8a3e', null, 0, poly([[-32, -50], [32, -50], [33, -44], [-33, -44]]));
        x.fillStyle = '#fff'; x.font = '900 24px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', 0, -72);
      } else shape(x, outfit === 'king' ? '#fbbf24' : '#86a9c9', outfit === 'king' ? '#b45309' : '#eaf2f9', 2.5, c => star5(c, 0, -58, 17));
    }
    // neck, ears, head
    shape(x, SKIN_D, null, 0, oval(0, -92, 11, 9));
    [-1, 1].forEach(s => { shape(x, SKIN, SKIN_D, 2, oval(s * 32, -118, 7, 9)); shape(x, SKIN_D, null, 0, oval(s * 32, -118, 3, 5)); });
    shape(x, SKIN, SKIN_D, 2, c => { c.moveTo(-31, -132); c.bezierCurveTo(-33, -104, -20, -89, 0, -89); c.bezierCurveTo(20, -89, 33, -104, 31, -132); c.bezierCurveTo(28, -160, -28, -160, -31, -132); });
    // curly hair: a crown of round curls, short at the sides
    x.fillStyle = HAIR;
    shape(x, HAIR, null, 0, c => { c.moveTo(-32, -122); c.lineTo(-34, -142); c.quadraticCurveTo(0, -172, 34, -142); c.lineTo(32, -122); c.lineTo(27, -134); c.quadraticCurveTo(0, -144, -27, -134); });
    const curls = [[-33, -143, 10], [-27, -156, 12], [-12, -165, 13], [6, -167, 13], [22, -160, 12], [33, -147, 10], [-20, -140, 9], [-7, -142, 9], [7, -140, 10], [21, -139, 9]];
    curls.forEach(([a, b, r]) => circle(x, a, b, r));
    curls.forEach(([a, b, r]) => shape(x, null, '#54433d', 1.8, c => c.arc(a, b, r * 0.55, Math.PI * 1.05, Math.PI * 1.9)));
    // face
    [-1, 1].forEach(s => {
      shape(x, '#fff', null, 0, oval(s * 13, -118, 7.5, 8));
      shape(x, '#2a1509', null, 0, oval(s * 13 + look * 2.5, -118, 5.2, 6));
      shape(x, '#fff', null, 0, oval(s * 13 + look * 2.5 + 1.6, -120.5, 1.8, 1.8));
      shape(x, null, HAIR, 3.2, c => { c.moveTo(s * 6, -129 - happy * 2); c.quadraticCurveTo(s * 14, -133.5 - happy * 2, s * 22, -128 - happy * 2); });
      shape(x, 'rgba(220,90,70,.28)', null, 0, oval(s * 21, -107, 5, 3.5));
    });
    shape(x, null, SKIN_D, 2.2, c => { c.moveTo(-3.5, -109); c.quadraticCurveTo(0, -106, 3.5, -109); });
    if (happy > 0.15) {
      shape(x, '#7f1d1d', null, 0, c => { c.moveTo(-11, -103); c.quadraticCurveTo(0, -101, 11, -103); c.quadraticCurveTo(8, -91, 0, -91); c.quadraticCurveTo(-8, -91, -11, -103); });
      shape(x, '#fff', null, 0, c => { c.moveTo(-9, -102.4); c.quadraticCurveTo(0, -100.5, 9, -102.4); c.lineTo(7.5, -99); c.lineTo(-7.5, -99); });
    } else shape(x, null, '#8f3f34', 2.8, c => { c.moveTo(-8, -98); c.quadraticCurveTo(3, -94.5, 11, -101); });   // his smirk
    drawHat(x, outfit);
  }
  const salimPics = {};
  function salimPic(outfit) {
    if (salimPics[outfit]) return salimPics[outfit];
    const c = document.createElement('canvas'); c.width = 260; c.height = 400;
    const x = c.getContext('2d');
    x.translate(130, 392); x.scale(2, 2);
    drawSalim(x, outfit, { happy: outfit === 'denim' ? 0 : 1 });
    return (salimPics[outfit] = c.toDataURL());
  }

  /* Hats shared by all three friends (head centre is at 0,-118) */
  function drawHat(x, outfit) {
    if (outfit === 'dishdasha') {
      shape(x, '#fffdf5', '#b9a06a', 2, c => { c.moveTo(-31, -141); c.lineTo(-27, -170); c.quadraticCurveTo(0, -178, 27, -170); c.lineTo(31, -141); c.quadraticCurveTo(0, -150, -31, -141); });
      for (let i = -2; i <= 2; i++) {
        shape(x, i % 2 ? '#0b8a3e' : '#c8102e', null, 0, poly([[i * 11, -164], [i * 11 + 4.5, -157.5], [i * 11, -151], [i * 11 - 4.5, -157.5]]));
      }
    } else if (outfit === 'king') {
      shape(x, '#fbbf24', '#b45309', 2.5, poly([[-24, -158], [-28, -184], [-13, -172], [0, -190], [13, -172], [28, -184], [24, -158]]));
      [[-13, '#e11d48'], [0, '#2563eb'], [13, '#e11d48']].forEach(([a, col]) => shape(x, col, null, 0, oval(a, -164, 3, 3)));
    }
  }
  const FRIENDS = {
    khalid: { skin: '#e2ae86', dark: '#b98058', hair: '#2b1b15', shine: '#6a4838' },
    numair: { skin: '#c98e63', dark: '#98613d', hair: '#1b1210', shine: '#54403a' },
    adam: { skin: '#e6b48c', dark: '#b8825a', hair: '#3a2417', shine: '#7d563b' },
    nizar: { skin: '#dca57a', dark: '#a9744b', hair: '#20150f', shine: '#5d463a' }
  };
  /* turn: 0 = facing us, 1 = looking to the right */
  function drawHead(x, who, outfit, o) {
    const P = FRIENDS[who], t = o.turn || 0, happy = o.happy || 0, look = o.look || 0, f = t * 8;
    const khalid = who === 'khalid';
    const face = c => { c.moveTo(-31, -132); c.bezierCurveTo(-33, -104, -19 + f * 0.6, -87, f * 0.5, -87); c.bezierCurveTo(20 + f * 0.4, -87, 33, -104, 31, -132); c.bezierCurveTo(28, -160, -28, -160, -31, -132); };
    // Khalid's hair is longer: it falls behind his ears
    if (khalid) {
      shape(x, P.hair, null, 0, c => { c.moveTo(-36, -108); c.quadraticCurveTo(-46, -140, -30, -158); c.quadraticCurveTo(0, -178, 30, -158); c.quadraticCurveTo(46, -140, 36, -108); c.closePath(); });
      [-1, 1].forEach(s => [[37, -138, 8], [39, -125, 8], [36, -113, 7]].forEach(([a, b, r]) => { x.fillStyle = P.hair; circle(x, s * a, b, r); }));
    }
    [-1, 1].forEach(s => {
      if (t > 0.5 && s > 0) return;
      const ex = s * 32 + (t > 0.5 ? 10 : 0);
      if (t <= 0.5) { shape(x, P.skin, P.dark, 2, oval(ex, -116, 7, 9)); shape(x, P.dark, null, 0, oval(ex, -116, 3, 5)); }
    });
    shape(x, P.skin, P.dark, 2, face);
    if (khalid) {
      shape(x, P.hair, null, 0, c => {
        c.moveTo(-34, -122); c.quadraticCurveTo(-42, -154, -20, -164); c.quadraticCurveTo(4, -174, 26, -162); c.quadraticCurveTo(42, -150, 34, -122);
        c.quadraticCurveTo(31, -136, 22, -142); c.quadraticCurveTo(20, -134, 12, -131); c.quadraticCurveTo(13, -139, 7, -144);
        c.quadraticCurveTo(2, -134, -8, -130); c.quadraticCurveTo(-5, -139, -11, -143); c.quadraticCurveTo(-20, -139, -25, -130); c.quadraticCurveTo(-31, -130, -34, -122);
      });
      [[-24, -155, -8, -164, 4, -156], [-30, -143, -22, -152, -12, -148], [10, -163, 26, -160, 32, -146], [2, -150, 12, -154, 22, -147]].forEach(w =>
        shape(x, null, P.shine, 2.2, c => { c.moveTo(w[0], w[1]); c.quadraticCurveTo(w[2], w[3], w[4], w[5]); }));
    } else if (who === 'adam') {
      // Adam: short sides and a swept-up fringe
      shape(x, P.hair, null, 0, c => { c.moveTo(-33, -116); c.quadraticCurveTo(-40, -150, -26, -162); c.quadraticCurveTo(-14, -178, 2, -174); c.quadraticCurveTo(12, -184, 24, -173); c.quadraticCurveTo(42, -160, 33, -116); c.quadraticCurveTo(32, -134, 25, -142); c.quadraticCurveTo(10, -138, -2, -144); c.quadraticCurveTo(-14, -139, -25, -140); c.quadraticCurveTo(-31, -132, -33, -116); });
      [[-22, -148, -16, -164, 2, -166], [-6, -148, 2, -164, 18, -168], [12, -147, 20, -158, 28, -156]].forEach(w => shape(x, null, P.shine, 2.4, c => { c.moveTo(w[0], w[1]); c.quadraticCurveTo(w[2], w[3], w[4], w[5]); }));
      if (outfit === 'scout') {   // goggles pushed up on his forehead
        shape(x, null, '#1f2937', 6, c => { c.moveTo(-33, -141); c.quadraticCurveTo(0, -152, 33, -141); });
        [-1, 1].forEach(s => { shape(x, '#7fe3ff', '#f0c24b', 3.5, oval(s * 12, -148, 10.5, 8)); shape(x, 'rgba(255,255,255,.8)', null, 0, oval(s * 12 - 3, -151, 3.5, 2)); });
      }
    } else if (who === 'nizar') {
      // Nizar: thick wavy hair parted on one side
      shape(x, P.hair, null, 0, c => { c.moveTo(-34, -114); c.quadraticCurveTo(-41, -148, -28, -163); c.quadraticCurveTo(-8, -180, 16, -173); c.quadraticCurveTo(40, -164, 34, -114); c.quadraticCurveTo(32, -132, 27, -141); c.quadraticCurveTo(12, -136, 2, -147); c.quadraticCurveTo(-8, -134, -24, -137); c.quadraticCurveTo(-31, -130, -34, -114); });
      [[2, -148, 0, -162, 12, -169], [8, -146, 12, -158, 25, -160], [-4, -146, -12, -160, -4, -171], [-12, -141, -26, -150, -20, -163]].forEach(w => shape(x, null, P.shine, 2.4, c => { c.moveTo(w[0], w[1]); c.quadraticCurveTo(w[2], w[3], w[4], w[5]); }));
      if (outfit === 'inventor') {   // headset with a microphone
        shape(x, null, '#0f172a', 7, c => { c.moveTo(-36, -122); c.bezierCurveTo(-42, -190, 42, -190, 36, -122); }); shape(x, null, '#22d3ee', 3, c => { c.moveTo(-36, -122); c.bezierCurveTo(-42, -190, 42, -190, 36, -122); });
        [-1, 1].forEach(s => shape(x, '#22d3ee', '#0f172a', 3, boxPath(s * 37 - 7, -130, 14, 25, 6))); shape(x, null, '#0f172a', 3, c => { c.moveTo(-37, -106); c.quadraticCurveTo(-32, -90, -14, -92); }); shape(x, '#0f172a', null, 0, oval(-13, -92, 4.5, 3.5));
      }
    } else {
      // Numair: short at the sides, a tall crown of tight curls on top
      shape(x, P.hair, null, 0, c => { c.moveTo(-31, -119); c.quadraticCurveTo(-34, -134, -34, -148); c.quadraticCurveTo(-28, -174, 4, -176); c.quadraticCurveTo(32, -172, 34, -148); c.lineTo(31, -126); c.quadraticCurveTo(30, -136, 26, -139); c.quadraticCurveTo(4, -146, -20, -139); c.quadraticCurveTo(-25, -130, -26, -121); });
      const curls = [[-33, -147, 8], [-31, -158, 9], [-22, -167, 9], [-10, -173, 10], [4, -175, 10], [18, -170, 10], [29, -161, 9], [34, -149, 8], [-24, -146, 8], [-12, -148, 8], [0, -147, 9], [12, -147, 8], [23, -146, 8], [-14, -160, 9], [2, -162, 9], [17, -158, 9]];
      x.fillStyle = P.hair; curls.forEach(([a, b, r]) => circle(x, a, b, r));
      curls.forEach(([a, b, r]) => shape(x, null, P.shine, 1.6, c => c.arc(a, b, r * 0.5, Math.PI * 1.05, Math.PI * 1.95)));
      if (t > 0.5) { shape(x, P.skin, P.dark, 2, oval(-20, -115, 7, 9)); shape(x, P.dark, null, 0, oval(-20, -115, 3, 5)); }
    }
    // face
    [-1, 1].forEach(s => {
      const ex = s * (13 - t * 1.5) + f, w = t > 0.5 && s > 0 ? 0.85 : 1;
      shape(x, '#fff', null, 0, oval(ex, -117, 7.5 * w, khalid ? 7.6 : 6.8));
      shape(x, khalid ? '#3a2013' : '#25140b', null, 0, oval(ex + look * 2.6 + t * 1.6, -117, 5 * w, 5.8));
      shape(x, '#fff', null, 0, oval(ex + look * 2.6 + t * 1.6 + 1.5, -119.4, 1.8, 1.8));
      shape(x, null, P.hair, khalid ? 1.8 : 2.4, c => { c.moveTo(ex - 8 * w, -119); c.quadraticCurveTo(ex, -126.5, ex + 8 * w, -119); });
      shape(x, null, P.hair, khalid ? 2.6 : 3, c => { c.moveTo(ex - 8, -129 - happy * 2 - (s > 0 ? 1.5 : 0)); c.quadraticCurveTo(ex, -134 - happy * 2, ex + 8, -129 - happy * 2 - (s < 0 ? 1.5 : 0)); });
      if (khalid || happy > 0.3) shape(x, 'rgba(225,95,75,.3)', null, 0, oval(ex + s * 7, -106, 5, 3.4));
    });
    shape(x, null, P.dark, 2.4, c => { c.moveTo(f - 4, -108.5); c.quadraticCurveTo(f, -105, f + 4, -108.5); });
    if (khalid || happy > 0.3) {
      shape(x, '#7f1d1d', null, 0, c => { c.moveTo(f - 11, -102); c.quadraticCurveTo(f, -100, f + 11, -102); c.quadraticCurveTo(f + 8, -91, f, -91); c.quadraticCurveTo(f - 8, -91, f - 11, -102); });
      shape(x, '#fff', null, 0, c => { c.moveTo(f - 9, -101.4); c.quadraticCurveTo(f, -99.6, f + 9, -101.4); c.lineTo(f + 7, -97.8); c.lineTo(f - 7, -97.8); });
    } else shape(x, null, '#8a3f34', 3, c => { c.moveTo(f - 8, -99); c.quadraticCurveTo(f + 1, -95, f + 9, -100); });
    x.save(); x.translate(t * 2, 0); drawHat(x, outfit); x.restore();
  }

  /* Numair on his skateboard, facing right: wheels at y=0, about 190 units tall */
  const knee = (h, f, len, dir) => {   // where the knee goes between hip and foot
    const dx = f[0] - h[0], dy = f[1] - h[1], d = Math.min(Math.hypot(dx, dy), len * 2 - 0.1), up = Math.sqrt(len * len - d * d / 4);
    return [(h[0] + f[0]) / 2 + dir * dy / d * up, (h[1] + f[1]) / 2 - dir * dx / d * up];
  };
  const BOARDS = { sweater: ['#0ea5a4', '#ffd54f'], oman: ['#0b8a3e', '#ffffff'], dishdasha: ['#8a5a2b', '#f0c24b'], king: ['#fbbf24', '#e11d48'] };
  function drawBoard(x, outfit, roll) {
    const [deck, trim] = BOARDS[outfit] || BOARDS.sweater;
    [-25, 25].forEach(a => {
      shape(x, '#64748b', '#1f2937', 1.5, c => c.rect(a - 6, -11, 12, 4));
      shape(x, '#fff7e6', '#1f2937', 2.4, oval(a, -5.5, 5.5, 5.5));
      shape(x, null, '#c8102e', 2, c => { c.moveTo(a - Math.cos(roll) * 3.6, -5.5 - Math.sin(roll) * 3.6); c.lineTo(a + Math.cos(roll) * 3.6, -5.5 + Math.sin(roll) * 3.6); });
    });
    const line = c => { c.moveTo(-49, -21); c.quadraticCurveTo(-41, -14, -32, -13); c.lineTo(32, -13); c.quadraticCurveTo(41, -14, 49, -21); };
    shape(x, null, '#1f2937', 9.5, line); shape(x, null, deck, 6, line);
    [-16, 0, 16].forEach(a => shape(x, trim, null, 0, poly([[a - 6, -13], [a, -15.6], [a + 6, -13], [a, -10.4]])));
  }
  function drawNumair(x, outfit, o) {
    o = o || {};
    const P = FRIENDS.numair, robe = outfit === 'dishdasha', t = o.phase || 0, air = !!o.air;
    const top = { sweater: '#7a4a2e', oman: '#d3122a', dishdasha: '#ffffff', king: '#7c3aed' }[outfit] || '#7a4a2e';
    const edge = { sweater: '#4a2a18', oman: '#8c0a1b', dishdasha: '#a9b4c2', king: '#4c1d95' }[outfit] || '#4a2a18';
    const legCol = outfit === 'oman' ? P.skin : outfit === 'king' ? '#3b0764' : '#2b3550';
    // every few seconds he kicks the ground twice, then glides
    const cyc = (t * 0.16) % 3.2, kick = !air && cyc < 2 ? cyc % 1 : -1;
    const pushing = kick >= 0 ? Math.sin(Math.min(1, kick * 1.15) * Math.PI) : 0;
    const crouch = air ? 9 : 2 + Math.sin(t * 0.5) * 1.8 + pushing * 3;
    const limb = (col, w, a, b, c2) => shape(x, null, col, w, c => { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(c2[0], c2[1]); });
    const hipY = -57 + crouch, lean = air ? 0.02 : 0.08 + pushing * 0.14;
    const leg = (hip, foot, front, rot) => {
      const k = knee(hip, [foot[0], foot[1] - 4], 22, -1), f = [foot[0], foot[1] - 4];
      limb(front ? edge : '#1a2236', 15.5, hip, k, f); limb(robe ? P.skin : legCol, 12.5, hip, k, f);
      x.save(); x.translate(foot[0], foot[1]); x.rotate(rot || 0);
      shape(x, robe ? '#8a5a2b' : '#ffffff', '#1f2937', 2.4, c => { c.moveTo(-9, -8); c.lineTo(3, -9); c.quadraticCurveTo(16, -5, 15, 1); c.lineTo(-9, 1); c.closePath(); });
      if (!robe) shape(x, null, outfit === 'oman' ? '#0b8a3e' : '#c8102e', 2.2, c => { c.moveTo(-2, -5); c.lineTo(5, -2); });
      x.restore();
    };
    // the pushing foot swings from front to back along the ground
    const back = pushing > 0 ? [lerp(-19, kick < 0.5 ? 6 : -46, pushing), lerp(-17, -2, pushing)] : [-20, -17];
    const legs = () => { leg([-4, hipY], back, false, pushing * (kick > 0.5 ? 0.5 : 0)); leg([4, hipY], [19, -17], true, 0); };
    const upper = draw => { x.save(); x.translate(0, hipY + 46); x.translate(0, -46); x.rotate(lean); x.translate(0, 46); draw(); x.restore(); };
    const arm = front => {
      const w = Math.sin(t * 0.5 + (front ? 0 : 2)) * 0.16;
      const a = air ? (front ? -2.0 : 2.1) : (front ? -1.0 - pushing * 0.5 : 1.25 + pushing * 0.4) + w, b = a + (air ? (front ? -0.4 : 0.4) : front ? 0.35 : 0.5);
      const sh = [front ? -6 : 10, -84], el = [sh[0] + Math.sin(a) * 19, sh[1] + Math.cos(a) * 19], ha = [el[0] + Math.sin(b) * 18, el[1] + Math.cos(b) * 18];
      limb(edge, 17, sh, el, ha); limb(front ? top : edge, 13.5, sh, el, ha);
      if (outfit === 'sweater') shape(x, null, '#17110f', 3, c => { c.moveTo(el[0] - Math.cos(a) * 6, el[1] + Math.sin(a) * 6); c.lineTo(el[0] + Math.cos(a) * 6, el[1] - Math.sin(a) * 6); });
      shape(x, P.skin, P.dark, 2, oval(ha[0], ha[1], 7.5, 7.5));
    };
    if (outfit === 'king') upper(() => { const w = Math.sin(t * 1.2) * 6; shape(x, '#e11d48', '#9f1239', 2, c => { c.moveTo(2, -92); c.quadraticCurveTo(-34, -84, -66, -56 + w); c.quadraticCurveTo(-52, -42, -56, -28 - w); c.quadraticCurveTo(-24, -36, -4, -44); c.closePath(); }); });
    upper(() => arm(false));
    if (pushing > 0) { drawBoard(x, outfit, t * 3); legs(); } else { legs(); drawBoard(x, outfit, t * 3); }
    upper(() => {
      if (robe) {
        const w = Math.sin(t) * 4;
        shape(x, top, edge, 2.5, c => { c.moveTo(-20, -92); c.lineTo(24, -92); c.quadraticCurveTo(28, -52, 32, -22); c.quadraticCurveTo(0, -14, -40 - w, -20 + w); c.quadraticCurveTo(-23, -54, -20, -92); });
        shape(x, null, '#d5dbe4', 2, c => { c.moveTo(-16, -24); c.lineTo(-6, -52); c.moveTo(14, -24); c.lineTo(10, -50); });
        shape(x, null, '#b08d3c', 2.5, c => { c.moveTo(12, -90); c.lineTo(13, -70); }); shape(x, '#b08d3c', null, 0, oval(13, -67, 3, 5));
      } else {
        const torso = c => { c.moveTo(-20, -92); c.lineTo(24, -92); c.quadraticCurveTo(29, -66, 25, -40); c.quadraticCurveTo(2, -34, -22, -40); c.quadraticCurveTo(-25, -66, -20, -92); };
        shape(x, top, null, 0, torso);
        x.save(); x.beginPath(); torso(x); x.clip();
        if (outfit === 'sweater') [-79, -66, -53].forEach(b => shape(x, null, '#17110f', 3.6, c => { c.moveTo(-32, b); c.quadraticCurveTo(2, b + 6, 34, b - 1); }));
        if (outfit === 'oman') { x.fillStyle = '#fff'; x.fillRect(-34, -57, 70, 6); x.fillStyle = '#0b8a3e'; x.fillRect(-34, -51, 70, 6); }
        x.restore();
        shape(x, null, edge, 2.5, c => { torso(c); c.closePath(); });
        if (outfit === 'oman') { x.fillStyle = '#fff'; x.font = '900 20px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('9', 6, -70); }
        if (outfit === 'king') shape(x, '#fbbf24', '#b45309', 2, c => star5(c, 7, -64, 13));
      }
      shape(x, P.dark, null, 0, oval(4, -91, 10, 9));
      if (outfit === 'sweater') shape(x, '#8a5737', edge, 2.2, c => { c.moveTo(-13, -96); c.lineTo(6, -84); c.lineTo(22, -95); c.lineTo(19, -80); c.lineTo(7, -76); c.lineTo(-15, -82); c.closePath(); });
      arm(true);
      x.save(); x.translate(4, -91); x.rotate(-lean * 0.8); x.translate(0, 91); drawHead(x, 'numair', outfit, { turn: 1, happy: o.happy || 0 }); x.restore();
    });
  }

  /* Khalid's rocket: centre at (0,0), nose up, about 160 units tall */
  const ROCKETS = {
    cream:     { body: '#ffffff', shade: '#d5dce8', nose: '#c8102e', fin: '#0b8a3e', finD: '#065f2a', line: '#334155', band: '#c8102e', shirt: '#f3ead6' },
    oman:      { body: '#d3122a', shade: '#a00d20', nose: '#ffffff', fin: '#0b8a3e', finD: '#065f2a', line: '#5b0712', band: '#0b8a3e', shirt: '#d3122a' },
    dishdasha: { body: '#fff8e7', shade: '#e6d6ae', nose: '#c9992e', fin: '#8a5a2b', finD: '#5d3517', line: '#6b4a1b', band: '#1f7a45', shirt: '#ffffff' },
    king:      { body: '#7c3aed', shade: '#5b21b6', nose: '#fbbf24', fin: '#fbbf24', finD: '#b45309', line: '#2e1065', band: '#e11d48', shirt: '#7c3aed' }
  };
  function drawRocket(x, outfit, o) {
    o = o || {};
    const R = ROCKETS[outfit] || ROCKETS.cream, t = o.t || 0;
    // flames
    const fl = 26 + Math.sin(t * 38) * 6 + Math.sin(t * 23) * 4;
    shape(x, '#ff7043', null, 0, c => { c.moveTo(-19, 56); c.quadraticCurveTo(-20, 56 + fl * 0.7, 0, 60 + fl * 1.35); c.quadraticCurveTo(20, 56 + fl * 0.7, 19, 56); });
    shape(x, '#ffd54f', null, 0, c => { c.moveTo(-11, 56); c.quadraticCurveTo(-11, 56 + fl * 0.5, 0, 58 + fl * 0.85); c.quadraticCurveTo(11, 56 + fl * 0.5, 11, 56); });
    shape(x, '#475569', '#1e293b', 2.5, poly([[-17, 48], [17, 48], [21, 59], [-21, 59]]));
    // fins
    [-1, 1].forEach(s => shape(x, s < 0 ? R.fin : R.finD, R.line, 3, c => { c.moveTo(s * 34, 6); c.quadraticCurveTo(s * 62, 22, s * 60, 62); c.quadraticCurveTo(s * 46, 46, s * 24, 48); c.closePath(); }));
    const hull = c => { c.moveTo(0, -94); c.bezierCurveTo(40, -66, 50, -14, 25, 51); c.lineTo(-25, 51); c.bezierCurveTo(-50, -14, -40, -66, 0, -94); };
    shape(x, R.body, null, 0, hull);
    x.save(); x.beginPath(); hull(x); x.clip();
    x.fillStyle = R.shade; x.beginPath(); x.moveTo(16, -100); x.quadraticCurveTo(38, -20, 10, 60); x.lineTo(60, 60); x.lineTo(60, -100); x.fill();
    x.fillStyle = R.nose; x.fillRect(-60, -100, 120, 43);
    x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(14, -100, 50, 43);
    // woven Omani band
    x.fillStyle = R.band; x.fillRect(-60, 29, 120, 14);
    x.fillStyle = '#fff3d6'; x.fillRect(-60, 28, 120, 1.8); x.fillRect(-60, 42, 120, 1.8);
    for (let i = -3; i <= 3; i++) shape(x, '#fff3d6', null, 0, poly([[i * 11 - 4.5, 36], [i * 11, 31.5], [i * 11 + 4.5, 36], [i * 11, 40.5]]));
    x.restore();
    shape(x, null, R.line, 3, c => { hull(c); c.closePath(); });
    // Khalid in the window
    x.save(); x.beginPath(); x.arc(0, -16, 32, 0, TAU); x.clip();
    x.fillStyle = '#8fdcff'; x.fillRect(-40, -60, 80, 80);
    const hat = outfit === 'king' || outfit === 'dishdasha', k = hat ? 0.54 : 0.63;
    x.translate(0, hat ? 56 : 63); x.scale(k, k);
    shape(x, R.shirt, 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-48, -40); c.quadraticCurveTo(-46, -84, -14, -90); c.lineTo(14, -90); c.quadraticCurveTo(46, -84, 48, -40); });
    drawHead(x, 'khalid', outfit, { happy: o.happy || 0, look: o.look || 0 });
    x.restore();
    shape(x, 'rgba(255,255,255,.4)', null, 0, c => { c.arc(0, -16, 29, Math.PI * 1.02, Math.PI * 1.3); c.arc(0, -16, 23, Math.PI * 1.3, Math.PI * 1.02, true); });
    shape(x, null, R.line, 8, oval(0, -16, 33, 33));
    shape(x, null, '#e8b93c', 4.5, oval(0, -16, 33, 33));
  }
  const pics = {};
  function charPic(id, w, paint) {
    return outfit => {
      const key = id + outfit;
      if (pics[key]) return pics[key];
      const c = document.createElement('canvas'); c.width = w; c.height = 400;
      paint(c.getContext('2d'), outfit);
      return (pics[key] = c.toDataURL());
    };
  }
  const rocketPic = charPic('r', 280, (x, k) => { x.translate(140, 208); x.scale(2, 2); drawRocket(x, k, { t: 0.04, happy: 1 }); });
  const numairPic = charPic('n', 280, (x, k) => { x.translate(140, 388); x.scale(1.85, 1.85); drawNumair(x, k, { phase: 14, happy: 1 }); });
  // round portraits for the score display, menus and leaderboard
  const face = (id, paint) => { const f = charPic('f' + id, 400, (x, k) => { x.translate(200, 200); x.scale(4.3, 4.3); x.translate(0, 126 + (k === 'king' ? 10 : k === 'dishdasha' ? 5 : 0)); paint(x, k); }); return f; };
  const FACES = {
    fruits: face('s', (x, k) => drawSalim(x, k, { happy: 1 })),
    space: face('k', (x, k) => { shape(x, ROCKETS[k].shirt, 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-60, -40); c.quadraticCurveTo(-50, -84, -14, -90); c.lineTo(14, -90); c.quadraticCurveTo(50, -84, 60, -40); }); drawHead(x, 'khalid', k, { happy: 1 }); }),
    dodge: face('n', (x, k) => { shape(x, { sweater: '#7a4a2e', oman: '#d3122a', dishdasha: '#ffffff', king: '#7c3aed' }[k], 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-60, -40); c.quadraticCurveTo(-50, -84, -14, -90); c.lineTo(14, -90); c.quadraticCurveTo(50, -84, 60, -40); }); drawHead(x, 'numair', k, { happy: 1 }); })
  };

  /* Oman: painted once per time of day, then just copied every frame */
  const OMAN_TINT = [null, 'rgba(255,110,40,.2)', 'rgba(105,55,200,.36)', 'rgba(8,14,52,.62)'];
  function palm(x, px, base, h, lean) {
    const tx = px + lean, ty = base - h;
    shape(x, null, '#7a5230', h * 0.075, c => { c.moveTo(px, base); c.quadraticCurveTo(px, base - h * 0.5, tx, ty); });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI, L = h * 0.42, ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.55 + L * 0.42 * Math.abs(Math.cos(a));
      shape(x, i % 2 ? '#2f7d3b' : '#3f9a48', null, 0, c => { c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * L * 0.55, ty + Math.sin(a) * L * 0.75 - h * 0.05, ex, ey); c.quadraticCurveTo(tx + Math.cos(a) * L * 0.4, ty + Math.sin(a) * L * 0.4 + h * 0.03, tx, ty); });
    }
    [-1, 1].forEach(s => shape(x, '#b45309', null, 0, oval(tx + s * h * 0.05, ty + h * 0.08, h * 0.035, h * 0.06)));
  }
  // buildings standing on the line gy; lit windows are collected in `lights`
  function townKit(x, S, gy, lights) {
    const win = (a, b, w, h) => { x.fillStyle = '#5b4632'; x.fillRect(a, b, w, h); lights.push([a, b, w, h]); };
    const house = (cx, w, h, col) => {
      x.fillStyle = col; x.fillRect(cx - w / 2, gy - h, w, h + 4);
      for (let k = 0; k < 5; k++) x.fillRect(cx - w / 2 + k * w / 4.6, gy - h - 5 * S, w / 9, 6 * S);
      x.fillStyle = 'rgba(0,0,0,.09)'; x.fillRect(cx + w * 0.28, gy - h, w * 0.22, h);
      win(cx - w * 0.3, gy - h + 12 * S, 8 * S, 13 * S); win(cx + w * 0.05, gy - h + 12 * S, 8 * S, 13 * S);
      shape(x, '#8a5a2b', null, 0, c => { c.moveTo(cx - 7 * S, gy); c.lineTo(cx - 7 * S, gy - 15 * S); c.arc(cx, gy - 15 * S, 7 * S, Math.PI, 0); c.lineTo(cx + 7 * S, gy); });
    };
    const fort = cx => {
      x.fillStyle = '#c79a63'; x.fillRect(cx - 74 * S, gy - 56 * S, 148 * S, 60 * S);
      for (let k = 0; k < 10; k++) x.fillRect(cx - 74 * S + k * 15.4 * S, gy - 63 * S, 9 * S, 8 * S);
      shape(x, '#d9ae76', null, 0, poly([[cx - 40 * S, gy], [cx - 34 * S, gy - 122 * S], [cx + 34 * S, gy - 122 * S], [cx + 40 * S, gy]]));
      shape(x, 'rgba(90,50,15,.16)', null, 0, poly([[cx + 12 * S, gy], [cx + 10 * S, gy - 122 * S], [cx + 34 * S, gy - 122 * S], [cx + 40 * S, gy]]));
      x.fillStyle = '#d9ae76';
      for (let k = 0; k < 5; k++) shape(x, '#d9ae76', null, 0, c => { const a = cx - 36 * S + k * 15.6 * S; c.moveTo(a, gy - 121 * S); c.lineTo(a, gy - 130 * S); c.arc(a + 5 * S, gy - 130 * S, 5 * S, Math.PI, 0); c.lineTo(a + 10 * S, gy - 121 * S); });
      [-18, 0, 18].forEach(a => win(cx + a * S - 3 * S, gy - 98 * S, 6 * S, 13 * S));
      shape(x, '#6d3f17', '#4a2a0e', 2 * S, c => { c.moveTo(cx - 14 * S, gy); c.lineTo(cx - 14 * S, gy - 28 * S); c.arc(cx, gy - 28 * S, 14 * S, Math.PI, 0); c.lineTo(cx + 14 * S, gy); });
      // flag of Oman (emblem left out at this size)
      x.fillStyle = '#6b7280'; x.fillRect(cx - 1 * S, gy - 186 * S, 2.4 * S, 64 * S);
      const fx = cx + 1.4 * S, fy = gy - 185 * S;
      x.fillStyle = '#ffffff'; x.fillRect(fx, fy, 44 * S, 8.4 * S);
      x.fillStyle = '#c8102e'; x.fillRect(fx, fy + 8 * S, 44 * S, 8.4 * S);
      x.fillStyle = '#009639'; x.fillRect(fx, fy + 16 * S, 44 * S, 8 * S);
      x.fillStyle = '#c8102e'; x.fillRect(fx, fy, 12 * S, 24 * S);
    };
    const mosque = cx => {
      x.fillStyle = '#f7f1e3'; x.fillRect(cx - 52 * S, gy - 54 * S, 104 * S, 58 * S);
      shape(x, '#e0b84a', '#b98f2a', 1.5 * S, c => { c.moveTo(cx - 28 * S, gy - 54 * S); c.bezierCurveTo(cx - 44 * S, gy - 88 * S, cx - 12 * S, gy - 98 * S, cx, gy - 112 * S); c.bezierCurveTo(cx + 12 * S, gy - 98 * S, cx + 44 * S, gy - 88 * S, cx + 28 * S, gy - 54 * S); });
      const mx = cx + 64 * S;
      x.fillStyle = '#f7f1e3'; x.fillRect(mx - 8 * S, gy - 128 * S, 16 * S, 132 * S);
      x.fillStyle = '#e2d6b8'; x.fillRect(mx - 12 * S, gy - 98 * S, 24 * S, 6 * S); x.fillRect(mx - 12 * S, gy - 130 * S, 24 * S, 5 * S);
      shape(x, '#e0b84a', null, 0, c => { c.moveTo(mx - 9 * S, gy - 130 * S); c.quadraticCurveTo(mx - 9 * S, gy - 146 * S, mx, gy - 158 * S); c.quadraticCurveTo(mx + 9 * S, gy - 146 * S, mx + 9 * S, gy - 130 * S); });
      [-34, -11, 12, 34].forEach(a => { const ax = cx + a * S; shape(x, '#2b7a78', null, 0, c => { c.moveTo(ax - 6 * S, gy - 10 * S); c.lineTo(ax - 6 * S, gy - 30 * S); c.arc(ax, gy - 30 * S, 6 * S, Math.PI, 0); c.lineTo(ax + 6 * S, gy - 10 * S); }); lights.push([ax - 3 * S, gy - 28 * S, 6 * S, 16 * S]); });
    };
    return { house, fort, mosque };
  }
  function omanLayers(g, i) {
    const key = i + '|' + g.W + '|' + g.H + '|' + DPR;
    g._oman = g._oman || {};
    if (g._oman[key]) return g._oman[key];
    const W = g.W, H = g.H, S = g.S, gy = g.groundY, top = Math.max(0, gy - 330 * S), glow = i === 3;
    const layer = paint => {
      const c = document.createElement('canvas');
      c.width = Math.ceil((W + 80) * DPR); c.height = Math.ceil((H - top + 40) * DPR);
      const x = c.getContext('2d');
      x.scale(DPR, DPR); x.translate(40, -top);
      const lights = [];
      paint(x, lights);
      if (OMAN_TINT[i]) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = OMAN_TINT[i]; x.fillRect(-40, top, W + 80, H - top + 40); x.globalCompositeOperation = 'source-over'; }
      if (glow) { x.fillStyle = '#ffd76a'; lights.forEach(l => x.fillRect(l[0], l[1], l[2], l[3])); }
      return c;
    };
    // jagged Hajar mountains + sea
    const back = layer(x => {
      const ridge = (base, amp, col, col2, seed, w) => {
        const pts = [];
        for (let px = -60, n = 0; px < W + 60 + w; px += w, n++) {
          const r = Math.abs(Math.sin((n + 1) * seed) * 43.7) % 1;
          pts.push([px, base - amp * (n % 2 ? 0.62 + r * 0.38 : 0.2 + r * 0.34)]);
        }
        shape(x, col, null, 0, poly([[-60, base]].concat(pts, [[W + 60 + w, base]])));
        pts.forEach((p, n) => { if (n % 2 && pts[n + 1]) shape(x, col2, null, 0, poly([p, pts[n + 1], [pts[n + 1][0], base], [p[0] - w * 0.15, base], [p[0] + w * 0.22, p[1] + amp * 0.3]])); });
      };
      ridge(gy - 40 * S, 270 * S, '#b79a86', '#a58672', 2.3, 62 * S);
      ridge(gy - 40 * S, 165 * S, '#a07452', '#8a6042', 4.1, 48 * S);
      x.fillStyle = '#1f9bb5'; x.fillRect(-40, gy - 66 * S, W + 80, 70 * S);
      x.fillStyle = 'rgba(255,255,255,.35)';
      for (let k = 0; k < W / (26 * S); k++) x.fillRect(k * 26 * S + (k % 3) * 7 * S, gy - (58 - (k * 13) % 24) * S, 13 * S, 1.6 * S);
    });
    // town + ground
    const front = layer((x, lights) => {
      const { house, fort, mosque } = townKit(x, S, gy, lights);
      const wide = W / S > 620;
      if (wide) { house(W * 0.03, 60 * S, 58 * S, '#efe3cc'); house(W * 0.36, 72 * S, 66 * S, '#ffffff'); house(W * 0.56, 58 * S, 50 * S, '#efe3cc'); house(W * 0.93, 74 * S, 62 * S, '#ffffff'); palm(x, W * 0.42, gy, 120 * S, 10 * S); palm(x, W * 0.61, gy, 100 * S, -8 * S); }
      house(W * 0.47, 62 * S, 60 * S, '#fdf8ec');
      fort(W * 0.2); mosque(W * 0.74);
      palm(x, W * 0.02, gy + 4, 128 * S, 12 * S); palm(x, W * 0.54, gy + 4, 96 * S, 8 * S); palm(x, W * 0.985, gy + 4, 118 * S, -14 * S);
      // sand with a woven red/green pattern
      x.fillStyle = '#e3bd83'; x.fillRect(-40, gy, W + 80, H - gy + 40);
      x.fillStyle = '#a8231f'; x.fillRect(-40, gy + 15 * S, W + 80, 17 * S);
      x.fillStyle = '#fff3d6'; x.fillRect(-40, gy + 15 * S, W + 80, 2 * S); x.fillRect(-40, gy + 30 * S, W + 80, 2 * S);
      for (let k = -2, n = 0; k < W / (22 * S) + 2; k++, n++) {
        const a = k * 22 * S, b = gy + 23.5 * S;
        shape(x, n % 2 ? '#fff3d6' : '#1f7a45', null, 0, poly([[a - 8 * S, b], [a, b - 5.5 * S], [a + 8 * S, b], [a, b + 5.5 * S]]));
      }
    });
    const keys = Object.keys(g._oman);
    if (keys.length > 2) delete g._oman[keys[0]];
    return (g._oman[key] = { back, front, top });
  }
  function drawOman(g, ctx) {
    const W = g.W, S = g.S, gy = g.groundY, pa = g.pal;
    drawSky(g, ctx, pa.cur, g.t * 30 * S, gy);
    gulls(g, ctx, gy);
    const now = omanLayers(g, g.palI), was = pa.t < 1 ? omanLayers(g, g.palPrev) : null;
    const put = name => {
      const l = was || now, w = l[name].width / DPR, h = l[name].height / DPR;
      ctx.drawImage(l[name], -40, l.top, w, h);
      if (was) { ctx.globalAlpha = pa.t; ctx.drawImage(now[name], -40, now.top, w, h); ctx.globalAlpha = 1; }
    };
    put('back');
    const span = W + 160 * S;
    drawEmoji(ctx, 'art:dhow', ((g.t * 14 * S + W * 0.4) % span) - 80 * S, gy - 68 * S + Math.sin(g.t * 1.6) * 2 * S, 58 * S, Math.sin(g.t * 1.3) * 0.04, 1, 1, 1 - pa.cur.night * 0.35);
    put('front');
  }

  /* ─── Numair's world: Omani coast that scrolls for ever ───
     Three wide tiles (mountains, town, sand) are painted once, tinted for
     each time of day, and repeated side by side at different speeds. */
  const RUN_TILE = 1408;   // = 32 repeats of the 44-unit woven pattern
  function runBase(g) {
    const key = g.W + '|' + g.H + '|' + DPR;
    if (g._runBase && g._runBase.key === key) return g._runBase;
    g._run = {};
    const S = g.S, q = Math.min(DPR, 1.5), gy = g.groundY, px = Math.round(RUN_TILE * S * q), TW = px / q;
    const tile = (y0, y1, paint) => {
      const c = document.createElement('canvas'), h = Math.ceil((y1 - y0) * q);
      c.width = px; c.height = h;
      const x = c.getContext('2d'), lights = [];
      // painted three times so anything crossing an edge joins up
      [-TW, 0, TW].forEach(dx => { x.setTransform(q, 0, 0, q, dx * q, -y0 * q); paint(x, lights); });
      return { c, y: y0, w: TW, h: h / q, q, lights: lights.slice(0, lights.length / 3) };
    };
    const back = tile(gy - 300 * S, gy - 60 * S, x => {
      const ridge = (n, amp, col, col2, seed) => {
        const w = TW / n, base = gy - 60 * S, pts = [];
        for (let k = 0; k <= n; k++) { const r = Math.abs(Math.sin((k % n + 1) * seed) * 43.7) % 1; pts.push([k * w, base - amp * (k % 2 ? 0.62 + r * 0.38 : 0.2 + r * 0.34)]); }
        shape(x, col, null, 0, poly([[0, base]].concat(pts, [[TW, base]])));
        pts.forEach((p, k) => { if (k % 2) shape(x, col2, null, 0, poly([p, pts[k + 1], [pts[k + 1][0], base], [p[0] - w * 0.15, base], [p[0] + w * 0.22, p[1] + amp * 0.3]])); });
      };
      ridge(22, 230 * S, '#b79a86', '#a58672', 2.3);
      ridge(28, 140 * S, '#a07452', '#8a6042', 4.1);
    });
    const town = tile(gy - 200 * S, gy + 4 * S, (x, lights) => {
      const K = townKit(x, S, gy, lights), u = n => n * S;
      const stall = (cx, a, b) => {
        x.fillStyle = '#6d3f17'; x.fillRect(cx - u(40), gy - u(52), u(4), u(54)); x.fillRect(cx + u(36), gy - u(52), u(4), u(54));
        x.fillStyle = '#8a5a2b'; x.fillRect(cx - u(38), gy - u(22), u(76), u(24));
        [['#5b230b', -26], ['#e8a13a', -9], ['#2f7d3b', 8], ['#c8102e', 25]].forEach(([col, d]) => shape(x, col, null, 0, c => { c.moveTo(cx + u(d - 8), gy - u(22)); c.quadraticCurveTo(cx + u(d), gy - u(38), cx + u(d + 8), gy - u(22)); }));
        for (let k = 0; k < 8; k++) shape(x, k % 2 ? a : b, null, 0, c => { const l = cx - u(48) + k * u(12); c.moveTo(l + u(k < 4 ? 4 : 0), gy - u(68)); c.lineTo(l + u(12), gy - u(68)); c.lineTo(l + u(12), gy - u(50)); c.arc(l + u(6), gy - u(50), u(6), 0, Math.PI); c.closePath(); });
        lights.push([cx - u(2), gy - u(47), u(4), u(6)]);
      };
      const flags = (x0, x1, y) => {
        shape(x, null, '#5b4632', 1.4 * S, c => { c.moveTo(u(x0), gy - u(y)); c.quadraticCurveTo(u((x0 + x1) / 2), gy - u(y - 26), u(x1), gy - u(y)); });
        const n = Math.round((x1 - x0) / 14);
        for (let k = 1; k < n; k++) { const f = k / n, a = u(x0 + (x1 - x0) * f), b = gy - u(y - 52 * f * (1 - f)); shape(x, ['#c8102e', '#ffffff', '#0b8a3e'][k % 3], null, 0, poly([[a - u(4.5), b], [a + u(4.5), b], [a, b + u(10)]])); }
      };
      K.house(u(60), u(74), u(66), '#ffffff'); palm(x, u(122), gy + 4, u(118), u(10));
      K.fort(u(240)); palm(x, u(345), gy + 4, u(96), u(-8));
      K.house(u(405), u(62), u(54), '#efe3cc'); stall(u(490), '#c8102e', '#fff7e6'); stall(u(592), '#1f7a45', '#fff7e6'); K.house(u(682), u(70), u(74), '#fdf8ec');
      flags(436, 647, 92);
      palm(x, u(745), gy + 4, u(128), u(12)); K.mosque(u(850)); palm(x, u(962), gy + 4, u(104), u(-10));
      K.house(u(1090), u(66), u(58), '#ffffff'); stall(u(1180), '#e0a02e', '#fff7e6'); K.house(u(1270), u(76), u(68), '#efe3cc'); palm(x, u(1345), gy + 4, u(110), u(8));
      flags(1123, 1232, 88);
    });
    const sand = tile(gy, g.H + 40, x => {
      x.fillStyle = '#e3bd83'; x.fillRect(0, gy, TW, g.H - gy + 40);
      x.fillStyle = '#f2d5a4'; x.fillRect(0, gy, TW, 5 * S);
      x.fillStyle = '#a8231f'; x.fillRect(0, gy + 22 * S, TW, 20 * S);
      x.fillStyle = '#fff3d6'; x.fillRect(0, gy + 22 * S, TW, 2 * S); x.fillRect(0, gy + 40 * S, TW, 2 * S);
      for (let k = 0; k < RUN_TILE / 22; k++) { const a = k * 22 * S, b = gy + 32 * S; shape(x, k % 2 ? '#fff3d6' : '#1f7a45', null, 0, poly([[a - 8 * S, b], [a, b - 6 * S], [a + 8 * S, b], [a, b + 6 * S]])); }
      for (let k = 0; k < 40; k++) {   // ripples in the sand
        const a = k * 35.2 * S, b = gy + (58 + (k * 37) % 90) * S;
        shape(x, null, k % 3 ? '#d0a566' : '#f2d5a4', 3 * S, c => { c.moveTo(a, b); c.quadraticCurveTo(a + 13 * S, b - 5 * S, a + 26 * S, b); });
      }
    });
    return (g._runBase = { key, back, town, sand });
  }
  function runTiles(g, i) {
    const base = runBase(g);
    if (!OMAN_TINT[i]) return base;
    if (g._run[i]) return g._run[i];
    const tint = t => {
      const c = document.createElement('canvas'); c.width = t.c.width; c.height = t.c.height;
      const x = c.getContext('2d');
      x.drawImage(t.c, 0, 0);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = OMAN_TINT[i]; x.fillRect(0, 0, c.width, c.height);
      if (i === 3) { x.globalCompositeOperation = 'source-over'; x.setTransform(t.q, 0, 0, t.q, 0, -t.y * t.q); x.fillStyle = '#ffd76a'; t.lights.forEach(l => x.fillRect(l[0], l[1], l[2], l[3])); }
      return Object.assign({}, t, { c });
    };
    const keys = Object.keys(g._run);
    if (keys.length > 1) delete g._run[keys.find(k => +k !== g.palPrev)];
    return (g._run[i] = { back: tint(base.back), town: tint(base.town), sand: tint(base.sand) });
  }
  function drawCoast(g, ctx) {
    const W = g.W, S = g.S, gy = g.groundY, pa = g.pal, night = pa.cur.night;
    drawSky(g, ctx, pa.cur, g.scroll, gy);
    gulls(g, ctx, gy);
    const was = pa.t < 1 ? runTiles(g, g.palPrev) : null, now = runTiles(g, g.palI);
    const row = (t, off) => { for (let x = -(off % t.w); x < W + 40; x += t.w) if (x + t.w > -40) ctx.drawImage(t.c, x, t.y, t.w + 0.6, t.h); };
    const put = (name, speed) => {
      const off = g.scroll * speed + 40;
      row((was || now)[name], off);
      if (was) { ctx.globalAlpha = pa.t; row(now[name], off); ctx.globalAlpha = 1; }
    };
    put('back', 0.06);
    // sea
    ctx.fillStyle = '#1f9bb5'; ctx.fillRect(-40, gy - 62 * S, W + 80, 66 * S);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    const gap = 54 * S, o = (g.scroll * 0.12) % gap;
    for (let r = 0; r < 4; r++) for (let x = -o - 20 + r * 17 * S; x < W + 40; x += gap) ctx.fillRect(x + Math.sin(g.t * 1.5 + r) * 4 * S, gy - (56 - r * 13) * S, 15 * S, 1.8 * S);
    if (night > 0.02) { ctx.globalAlpha = night * 0.62; ctx.fillStyle = '#080e34'; ctx.fillRect(-40, gy - 62 * S, W + 80, 66 * S); ctx.globalAlpha = 1; }
    const span = W + 200 * S;
    for (let k = 0; k < 2; k++) {
      const x = span - ((g.scroll * 0.09 + g.t * 6 * S + k * span * 0.55) % span) - 100 * S;
      drawEmoji(ctx, 'art:dhow', x, gy - (66 - k * 6) * S + Math.sin(g.t * 1.6 + k) * 2 * S, (54 + k * 12) * S, Math.sin(g.t * 1.3 + k) * 0.04, 1, 1, 1 - night * 0.35);
    }
    put('town', 0.32);
    put('sand', 1);
  }
  function gulls(g, ctx, gy) {
    const S = g.S, a = 1 - g.pal.cur.night;
    if (a < 0.05) return;
    ctx.globalAlpha = a * 0.85; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4 * S; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const x = ((g.t * (22 + k * 5) * S + k * 137 * S) % (g.W + 80 * S)) - 40 * S, y = gy * (0.42 + (k * 0.07) % 0.16) + Math.sin(g.t + k * 2) * 8 * S;
      const w = (9 + k % 2 * 3) * S, f = Math.sin(g.t * 7 + k) * 4 * S;
      ctx.beginPath(); ctx.moveTo(x - w, y - f); ctx.quadraticCurveTo(x - w * 0.4, y - 5 * S, x, y); ctx.quadraticCurveTo(x + w * 0.4, y - 5 * S, x + w, y - f); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ─── Khalid's world: the night sky over the Omani desert ─── */
  function drawDesertNight(g, ctx) {
    const W = g.W, H = g.H, S = g.S;
    if (!g._bg) {
      const c = document.createElement('canvas'), q = Math.min(DPR, 1.5);
      c.width = Math.ceil((W + 80) * q); c.height = Math.ceil((H + 80) * q);
      const x = c.getContext('2d'); x.scale(q, q); x.translate(40, 40);
      const gr = x.createLinearGradient(0, 0, 0, H);
      [[0, '#050a24'], [0.45, '#161a52'], [0.72, '#46296e'], [0.88, '#a8486b'], [1, '#f08a4b']].forEach(s => gr.addColorStop(s[0], s[1]));
      x.fillStyle = gr; x.fillRect(-40, -40, W + 80, H + 80);
      // milky way
      x.save(); x.translate(W * 0.5, H * 0.36); x.rotate(-0.7);
      const L = Math.hypot(W, H) * 0.7, mw = x.createLinearGradient(0, -90 * S, 0, 90 * S);
      mw.addColorStop(0, 'rgba(150,170,255,0)'); mw.addColorStop(0.5, 'rgba(170,180,255,.17)'); mw.addColorStop(1, 'rgba(150,170,255,0)');
      x.fillStyle = mw; x.fillRect(-L, -90 * S, L * 2, 180 * S); x.restore();
      // crescent moon
      const mx = W * 0.8, my = H * 0.2, mr = 30 * S, glow = x.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.4);
      glow.addColorStop(0, 'rgba(255,240,190,.35)'); glow.addColorStop(1, 'rgba(255,240,190,0)');
      x.fillStyle = glow; x.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
      const mc = document.createElement('canvas'); mc.width = mc.height = Math.ceil(mr * 2 * q);
      const m = mc.getContext('2d'); m.scale(q, q);
      m.fillStyle = '#ffeeb5'; circle(m, mr, mr, mr); m.globalCompositeOperation = 'destination-out'; circle(m, mr * 1.42, mr * 0.8, mr * 0.84);
      x.drawImage(mc, mx - mr, my - mr, mr * 2, mr * 2);
      // land: mountains, fort, palms, dunes
      const by = H - 40 * S, lights = [];
      const pts = []; for (let k = 0, a = -60; a < W + 110 * S; a += 42 * S, k++) { const r = Math.abs(Math.sin((k + 1) * 3.7) * 43.7) % 1; pts.push([a, by - (k % 2 ? 66 + r * 42 : 24 + r * 26) * S]); }
      shape(x, '#5c2f63', null, 0, poly([[-60, H + 50]].concat(pts, [[W + 110 * S, H + 50]])));
      const dune = (y, amp, col, light, p) => {
        const top = a => y - amp * (0.5 + 0.5 * Math.sin(a / (W * 0.19 + 40 * S) + p));
        shape(x, col, null, 0, c2 => { c2.moveTo(-40, H + 50); for (let a = -40; a <= W + 40; a += 8) c2.lineTo(a, top(a)); c2.lineTo(W + 40, H + 50); });
        shape(x, null, light, 2 * S, c2 => { for (let a = -40; a <= W + 40; a += 8) a === -40 ? c2.moveTo(a, top(a)) : c2.lineTo(a, top(a)); });
      };
      dune(by + 2 * S, 22 * S, '#7a3b5c', '#c9707044', 0.6);
      const c3 = document.createElement('canvas'); c3.width = c.width; c3.height = c.height;
      const z = c3.getContext('2d'); z.scale(q, q); z.translate(40, 40);
      const K = townKit(z, S * 0.8, by + 4 * S, lights);
      K.fort(W * 0.24); K.mosque(W * 0.7); K.house(W * 0.48, 50 * S, 42 * S, '#fff');
      palm(z, W * 0.05, by + 8 * S, 92 * S, 8 * S); palm(z, W * 0.42, by + 8 * S, 74 * S, -6 * S); palm(z, W * 0.94, by + 8 * S, 96 * S, -10 * S);
      if (W / S > 620) { K.house(W * 0.36, 54 * S, 46 * S, '#fff'); K.house(W * 0.86, 56 * S, 48 * S, '#fff'); palm(z, W * 0.57, by + 8 * S, 86 * S, 8 * S); }
      z.globalCompositeOperation = 'source-atop'; z.fillStyle = 'rgba(44,18,62,.8)'; z.fillRect(-40, -40, W + 80, H + 80);
      z.globalCompositeOperation = 'source-over'; z.fillStyle = '#ffd76a'; lights.forEach(l => z.fillRect(l[0], l[1], l[2], l[3]));
      x.drawImage(c3, -40, -40, c.width / q, c.height / q);
      dune(H - 14 * S, 24 * S, '#4a2147', '#e58a6a66', 2.4);
      dune(H + 4 * S, 20 * S, '#30143a', '#b45c6a55', 4.4);
      g._bg = c;
    }
    ctx.drawImage(g._bg, -40, -40, W + 80, H + 80);
    // stars, fading out near the ground
    const streak = g.boss ? 3.5 : 1;
    for (const s of g.sf) {
      const a = s.z * 0.95 * clamp((0.86 - s.y) * 5, 0, 1);
      if (a <= 0) continue;
      ctx.globalAlpha = a; ctx.fillStyle = s.z > 0.85 ? '#ffe7a8' : '#fff';
      const sz = s.z * 2.4 * S;
      ctx.fillRect(s.x * W, s.y * H, sz, sz * streak);
    }
    ctx.globalAlpha = 1;
  }

  /* ═══════════════════════════════════════════
     GAME 1 — SALIM'S BREAD PARTY
     (its id stays 'fruits' so saved scores keep working)
  ═══════════════════════════════════════════ */
  const CRUMBS = ['#ffe9bf', '#e0a45a', '#b8732c'];
  const BREADS = ['art:slice', 'art:slice', 'art:brown', 'art:bun', 'art:bun', 'art:samoon', 'art:khubz'];
  const POW_FRUITS = { magnet: '🧲', slow: '⏰', big: '🍄', heart: '❤️' };

  const fruits = {
    id: 'fruits', title: "Salim's Bread Party", ar: 'خبز سالم', icon: '🍞', scoreIcon: '⭐', accent: '#f97316', song: 'fruits', day: true,
    hint: '👈 حرّك إصبعك يمين ويسار 👉',
    stars: [20, 60, 120], tiers: [1, 3, 5, 8, 11],
    twists: ['القنابل صارت تلاحقك!', 'انتبه: خبز محروق وخبز حار سريع!', 'هبّت العاصفة!', 'كل شي ينزل مرتين!'],
    art: salimPic,
    skins: [{ e: '⭐', k: 'denim', need: 0, n: 'سالم' }, { e: '⚽', k: 'oman', need: 50, n: 'المنتخب' },
            { e: '🤍', k: 'dishdasha', need: 150, n: 'الدشداشة' }, { e: '👑', k: 'king', need: 300, n: 'الملك' }],
    howto: [['art:slice', 'امسك الخبز والصمون قبل ما يطيح'], ['⭐', 'النجمة الذهبية = 5 نقاط'], ['💣', 'انتبه! لا تمسك القنبلة'], ['🎯', 'امسكها بالنص بالضبط = «ممتاز» ونقطة زيادة'], ['🔥', 'امسك ورا بعض = كومبو حتى x4'], ['art:burnt', 'الخبز المحروق يضيّع الكومبو — خلّه يطيح']],

    init(g) {
      g.lives = 3;
      g.b = { x: g.W / 2, tx: g.W / 2, squash: 0, tilt: 0, size: 0, y: 0, walk: 0, move: 0, happy: 0 };
      g.palI = g.palPrev = 0; g._oman = null;
      g.items = []; g.spawnT = 0.6; g.caught = 0; g.combo = 0; g.mult = 1; g.lastX = g.W / 2; g.rush = 0; g.wind = 0; g.windT = 5; g.smile = 0;
      g.pal = palAnim(0); g.clouds = makeClouds(g); g.nstars = makeNightStars(40);
      g.kl = g.kr = false;
      this.resize(g, 1, 1);
    },
    resize(g, fx, fy) {
      const S = g.S;
      g.groundY = g.H - 48 * S;
      g.b.size = 80 * S;
      g.b.y = g.groundY - 85 * S;   // chest height; hands are higher
      g.b.x *= fx; g.b.tx *= fx;
      g.items.forEach(it => { it.x *= fx; it.y *= fy; });
    },
    halfW(g) { return g.b.size * 0.5 * (g.has('big') ? 1.5 : 1); },
    pointer(g, type, x) { if (type !== 'up') g.b.tx = x; },
    key(g, type, k) {
      const d = type === 'down';
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { g.kl = d; return true; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { g.kr = d; return true; }
      return false;
    },
    onLevel(g, lvl) { if (lvl % 4 === 0) g.later(1.8, () => { g.rush = 6.5; g.spawnT = 0; g.banner('🥖 مطر الخبز!', 'arc-b-combo'); Sound.sfx.record(); }); g.palPrev = g.palI; g.palI = (lvl - 1) % PALS.length; palGo(g.pal, g.palI); },
    tall(g) { return 0.92 * g.S * (g.has('big') ? 1.4 : 1); },

    update(g, dt) {
      const b = g.b, hw = this.halfW(g);
      palTick(g.pal, dt);
      if (g.kl) b.tx -= g.W * 1.2 * dt;
      if (g.kr) b.tx += g.W * 1.2 * dt;
      b.tx = clamp(b.tx, hw * 0.7, g.W - hw * 0.7);
      const prev = b.x;
      b.x += (b.tx - b.x) * Math.min(1, dt * 16);
      b.tilt = lerp(b.tilt, clamp((b.x - prev) / (dt * g.W * 2.5), -0.35, 0.35), Math.min(1, dt * 10));
      b.squash = Math.max(0, b.squash - dt * 5);
      b.happy = Math.max(0, b.happy - dt * 1.8);
      const speed = Math.abs(b.x - prev) / dt;
      b.move = lerp(b.move, clamp(speed / (120 * g.S), 0, 1), Math.min(1, dt * 12));
      b.walk += Math.min(speed, 700 * g.S) * dt / (13 * g.S);

      g.spawnT -= dt;
      if (g.rush > 0) {   // a reward: raining bread, no bombs, and nothing is lost if it falls
        g.rush -= dt; if (g.spawnT <= 0) { g.spawnT = 0.17; this.drop(g, Math.random() < 0.12 ? 'gold' : 'fruit', g.W * (0.5 + 0.4 * Math.sin(g.t * 2.3)), 0.46, true); }
      } else if (g.spawnT <= 0) {
        g.spawnT = Math.max(0.3, 1 - 0.062 * (g.level - 1)) * rand(0.8, 1.15);
        this.spawn(g); if (g.level >= 11 && Math.random() < 0.3) this.spawn(g, true);
      }
      // the storm comes and goes
      if (g.level >= 8) { g.windT -= dt; if (g.windT <= 0) { g.windT = rand(5, 8); g.windTo = g.windTo ? 0 : pick([-1, 1]); if (g.windTo) Sound.sfx.jump2(); } }
      g.wind = lerp(g.wind, g.windTo || 0, Math.min(1, dt * 1.6));

      const ts = g.has('slow') ? 0.5 : 1;
      const magnet = g.has('magnet');
      const mouthY = g.groundY - 135 * this.tall(g);   // his hands
      for (let i = g.items.length - 1; i >= 0; i--) {
        const it = g.items[i];
        it.y += it.vy * dt * ts;
        it.x += (Math.cos(g.t * 2.2 + it.ph) * it.sw + g.wind * 95 * g.S) * dt * ts; it.x = clamp(it.x, it.size * 0.4, g.W - it.size * 0.4);
        if (it.k === 'bomb' && g.level >= 3 && it.y < mouthY - 90 * g.S) it.x += clamp(b.x - it.x, -1, 1) * Math.min(92, 26 + 6 * g.level) * g.S * dt * ts;   // it leans towards Salim
        if (it.hot && (it.tr = (it.tr || 0) - dt) <= 0) { it.tr = 0.03; g.burst(it.x, it.y - it.size * 0.3, { n: 1, light: true, colors: ['#ff8a1f'], size: 20 * g.S, life: 0.28 }); }
        if (it.k === 'gold' && (it.tr = (it.tr || 0) - dt) <= 0) { it.tr = 0.05; g.burst(it.x + rand(-9, 9) * g.S, it.y - it.size * 0.3, { n: 1, light: true, colors: ['#ffe14d'], size: 12 * g.S, life: 0.4 }); }
        it.rot += it.vr * dt * ts;
        if (magnet && it.k !== 'bomb' && it.k !== 'burnt' && it.y > g.H * 0.2) it.x += (b.x - it.x) * Math.min(1, dt * 5);
        if (it.y >= mouthY - it.size * 0.25 && it.y <= g.groundY - 40 * g.S && Math.abs(it.x - b.x) < hw + it.size * 0.2) {
          g.items.splice(i, 1);
          this.collect(g, it, mouthY);
          continue;
        }
        if (it.y - it.size > g.H) {
          g.items.splice(i, 1);
          if (it.k === 'fruit' && !it.free) this.miss(g, it);
        }
      }
    },

    spawn(g, extra) {
      const lvl = g.level, r = Math.random(), bombP = Math.min(0.075 + 0.017 * lvl, 0.27), burnP = lvl < 5 ? 0 : 0.1;
      // the next one is never further than Salim can run; the reach grows with the level
      const reach = g.W * Math.min(0.32 + 0.042 * lvl, 0.95), x = clamp(g.lastX + rand(-reach, reach), 40 * g.S, g.W - 40 * g.S);
      if (r < bombP) this.drop(g, 'bomb', Math.random() < 0.55 ? clamp(g.b.x + rand(-50, 50) * g.S, 40 * g.S, g.W - 40 * g.S) : x);
      else if (r < bombP + burnP) this.drop(g, 'burnt', rand(40 * g.S, g.W - 40 * g.S));
      else if (r < bombP + burnP + 0.055) { this.drop(g, 'gold', x, 1.15); g.lastX = x; }
      else if (r < bombP + burnP + 0.09) this.drop(g, 'pow', x, 0.8);
      else { const hot = !extra && lvl >= 5 && Math.random() < 0.13; this.drop(g, 'fruit', x, hot ? 1.55 : 1).hot = hot; if (hot) { g.items[g.items.length - 1].e = 'art:hot'; g.spawnT += 0.2; } g.lastX = x; }
    },
    drop(g, k, x, q, free) {
      const S = g.S, size = (k === 'gold' ? 52 : k === 'pow' ? 50 : 54) * S; let e = pick(BREADS), p = null;
      if (k === 'bomb') e = '💣'; if (k === 'gold') e = '⭐'; if (k === 'burnt') e = 'art:burnt';
      if (k === 'pow') { const opts = ['magnet', 'slow', 'big']; if (g.lives < g.maxLives) opts.push('heart', 'heart'); p = pick(opts); e = POW_FRUITS[p]; }
      const it = { k, e, p, size, free, x, y: -size, vy: g.H * (free ? q : Math.min(0.265 + 0.028 * (g.level - 1), 0.8) * rand(0.88, 1.16) * (q || 1)), rot: rand(-0.4, 0.4), vr: k === 'bomb' || k === 'gold' ? rand(-0.8, 0.8) : rand(-2, 2), sw: rand(10, 34 + 3 * Math.min(g.level, 10)) * S, ph: rand(0, TAU) };
      g.items.push(it); return it;
    },

    collect(g, it, mouthY) {
      const b = g.b, S = g.S;
      b.squash = 1; b.happy = it.k === 'bomb' ? 0 : 1;
      if (it.k === 'bomb') {
        g.boom(it.x, it.y, 62 * S);
        Sound.sfx.explode();
        g.combo = 0; g.mult = 1;
        g.hurt();
        return;
      }
      if (it.k === 'pow') { this.applyPow(g, it); return; }
      if (it.k === 'burnt') { b.happy = 0; g.combo = 0; g.mult = 1; g.score = Math.max(0, g.score - 3); g.text(it.x, mouthY - 34 * S, 'محروق! -3', '#ff8a80', 26 * S); g.burst(it.x, mouthY, { n: 9, smoke: true, colors: ['#3b323b'], speed: 90 * S, vy: -60 * S, size: 17 * S, life: 0.8 }); g.shake(5 * S, 0.2); Sound.sfx.locked(); return; }
      g.combo++;
      const m = g.combo >= 30 ? 4 : g.combo >= 18 ? 3 : g.combo >= 8 ? 2 : 1;
      if (m > g.mult) { g.mult = m; g.banner('كومبو x' + m + '!', 'arc-b-combo'); Sound.sfx.combo(m); g.punch(0.03 * m); g.burst(b.x, b.y, { n: 1, ring: true, colors: ['#ffd23c'], size: 150 * S, life: 0.45 }); }
      const gold = it.k === 'gold', bull = !it.free && Math.abs(it.x - b.x) < this.halfW(g) * 0.24;
      if (bull) { g.smile++; g.text(b.x, mouthY - 66 * S, 'ممتاز!', '#7df3ff', 22 * S); g.burst(it.x, mouthY, { n: 1, ring: true, colors: ['#7df3ff'], size: 46 * S, life: 0.3 }); }
      g.add(((gold ? 5 : 1) + (bull ? 1 : 0)) * g.mult, it.x, mouthY - 34 * S, gold ? '#ffd54f' : '#b9f6ca');
      if (gold) {
        g.burst(it.x, mouthY, { n: 18, colors: ['#ffd54f', '#fff59d', '#ffffff'], speed: 300 * S, size: 5 * S, life: 0.7, grav: 200 * S });
        g.hit(it.x, mouthY, '#ffe14d', 2); g.punch(0.025); Sound.sfx.gold();
      } else {
        g.burst(it.x, mouthY, { n: 10, colors: CRUMBS, speed: 230 * S, size: 5 * S, life: 0.5, grav: 700 * S, vy: -200 * S });
        g.hit(it.x, mouthY, '#ffd9a0', 0.8); Sound.sfx.catch(Math.min(g.combo, 14));
      }
      if (it.free) return;   // the bread rain gives points, not levels
      g.caught++;
      g.setLevel(1 + Math.floor(g.caught / 12));
      g.xp = (g.caught % 12) / 12;
    },

    applyPow(g, it) {
      const S = g.S;
      Sound.sfx.power();
      g.burst(it.x, it.y, { n: 16, colors: ['#ffffff', '#80deea', '#ffd54f'], speed: 260 * S, size: 5 * S, life: 0.6 });
      if (it.p === 'heart') { g.heal(); g.banner('+1 ❤️', 'arc-b-small'); }
      else if (it.p === 'magnet') { g.power('magnet', '🧲', 7); g.banner('🧲 مغناطيس!', 'arc-b-small'); }
      else if (it.p === 'slow') { g.power('slow', '⏰', 6); g.banner('⏰ بالبطيء!', 'arc-b-small'); }
      else if (it.p === 'big') { g.power('big', '🍄', 8); g.banner('🍄 سالم العملاق!', 'arc-b-small'); }
    },

    miss(g, it) {
      if (g.mult > 1) g.text(g.b.x, g.b.y - 85 * g.S, 'راح الكومبو!', '#ff8a80', 22 * g.S);
      g.combo = 0; g.mult = 1;
      g.text(clamp(it.x, 30, g.W - 30), g.H - 70 * g.S, '💔', '#ff5252', 30 * g.S);
      g.escaped();
    },

    render(g, ctx) {
      const S = g.S, b = g.b;
      drawOman(g, ctx);
      if (Math.abs(g.wind) > 0.05) {   // you can see which way it blows
        ctx.strokeStyle = 'rgba(255,255,255,' + 0.5 * Math.abs(g.wind) + ')'; ctx.lineWidth = 2.5 * S; ctx.lineCap = 'round'; ctx.beginPath();
        for (let i = 0; i < 14; i++) { const d = g.wind > 0 ? 1 : -1, sp = (260 + 230 * hash(i)) * S, L = (40 + 60 * hash(i + 9)) * S, w = g.W + 240 * S, p = (hash(i + 4) * w + g.t * sp) % w - 120 * S, px = d > 0 ? p : g.W - p, py = (0.12 + 0.6 * hash(i + 20)) * g.H + Math.sin(g.t * 2 + i) * 12 * S; ctx.moveTo(px, py); ctx.quadraticCurveTo(px - d * L * 0.5, py - 8 * S, px - d * L, py); } ctx.stroke();
      }
      // where it is going to land
      for (const it of g.items) { const f = clamp(it.y / g.groundY, 0, 1), bad = it.k === 'bomb' || it.k === 'burnt'; if (it.k === 'pow') continue; ctx.globalAlpha = 0.1 + 0.34 * f; ctx.fillStyle = bad ? '#c4001d' : '#3a1c06'; ctx.beginPath(); ctx.ellipse(it.x, g.groundY + 8 * S, it.size * (0.62 - 0.26 * f), 6 * S * (1.2 - 0.4 * f), 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      if (g.mult > 1) { const c = ['', '', '#ffd23c', '#ff8a1f', '#ff3d71'][g.mult]; glow(ctx, c, b.x, g.groundY - 70 * S, (95 + 12 * g.mult + 7 * Math.sin(g.t * 9)) * S, 0.3 + 0.09 * g.mult); }
      for (const it of g.items) {
        if (it.k === 'gold') {
          glow(ctx, '#ffd23c', it.x, it.y, it.size * (1.05 + Math.sin(g.t * 9 + it.ph) * 0.15), 0.75);
        } else if (it.k === 'pow') {
          bubble(ctx, g, it.x, it.y, it.size * 0.68, '#80deea');
        } else if (it.k === 'bomb') { const q = it.rot, fx = it.x + (Math.cos(q) * 0.41 + Math.sin(q) * 0.37) * it.size, fy = it.y + (Math.sin(q) * 0.41 - Math.cos(q) * 0.37) * it.size; glow(ctx, '#ff3d1f', it.x, it.y, it.size * 0.95, 0.3 + 0.2 * Math.sin(g.t * 14)); glow(ctx, '#ffd23c', fx, fy, (12 + 6 * Math.random()) * S, 1); }
        drawEmoji(ctx, it.e, it.x, it.y, it.size, it.k === 'pow' ? 0 : it.rot);
      }
      const hw = this.halfW(g);
      if (g.has('magnet')) {
        ctx.strokeStyle = 'rgba(128,222,234,.55)'; ctx.lineWidth = 3 * S;
        for (let i = 0; i < 3; i++) {
          const r = hw + ((g.t * 90 * S + i * 30 * S) % (90 * S));
          ctx.globalAlpha = 1 - (r - hw) / (90 * S);
          ctx.beginPath(); ctx.arc(b.x, b.y, r, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      const feet = g.groundY + 9 * S, k = this.tall(g), sq = b.squash;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(b.x, feet, hw * 0.85, 6 * S, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(b.x, feet - Math.abs(Math.sin(b.walk)) * b.move * 4 * S);
      ctx.rotate(b.tilt * 0.35);
      ctx.scale(k * (1 + sq * 0.07), k * (1 - sq * 0.07));
      drawSalim(ctx, g.skin, { walk: b.walk, move: b.move, happy: b.happy, look: clamp(b.tilt * 5, -1, 1) });
      ctx.restore();
    }
  };

  /* ═══════════════════════════════════════════
     GAME 2 — KHALID ROCKET HERO
  ═══════════════════════════════════════════ */
  const ENEMY = {
    grunt:   { e: '👾', hp: 1, sz: 44, sp: 0.13, pts: 1 },
    zig:     { e: '🛸', hp: 2, sz: 48, sp: 0.11, pts: 2 },
    shooter: { e: '👽', hp: 2, sz: 46, sp: 0.09, pts: 3 },
    meteor:  { e: '☄️', hp: 1, sz: 40, sp: 0.30, pts: 2 },
    tank:    { e: '🤖', hp: 5, sz: 62, sp: 0.06, pts: 5 },
    dart:    { e: 'art:dart', hp: 2, sz: 50, sp: 0.2, pts: 4 }
  };
  const SPACE_POW = { triple: '🔥', rapid: '⚡', shield: '🛡️', heart: '❤️' };
  const BOSSES = ['👹', '🐙', '🦑', '🐲'], BOSSN = ['الغول الفضائي', 'أخطبوط الظلام', 'الحبّار العملاق', 'تنين النار'];

  const space = {
    id: 'space', title: 'Khalid Rocket Hero', ar: 'صاروخ خالد', icon: '🚀', scoreIcon: '💥', accent: '#38bdf8', song: 'space',
    hint: '👆 اسحب إصبعك عشان تحرك المركبة — الإطلاق تلقائي!',
    stars: [25, 70, 150], special: '⚡', tiers: [1, 3, 6, 10, 14],
    twists: ['الصواريخ الغاطسة وصلت!', 'المدرّعات والقناصة!', 'أعداء أقوى وأسراب أكثر!', 'ولا لحظة راحة!'],
    art: rocketPic,
    skins: [{ e: '🚀', k: 'cream', need: 0, n: 'خالد' }, { e: '⚽', k: 'oman', need: 60, n: 'المنتخب' },
            { e: '🤍', k: 'dishdasha', need: 150, n: 'الدشداشة' }, { e: '👑', k: 'king', need: 300, n: 'الملك' }],
    howto: [['👾', 'احمِ عُمان! دمّر الأعداء قبل ما يوصلون تحت'], ['🔥', 'باور أب: طلقات ثلاثية ⚡ سرعة 🛡️ درع'], ['⚡', 'لما تمتلي الصاعقة اضغطها: تمسح الطلقات وتضرب الكل'], ['👹', 'كل 3 مستويات وحش بهجمات غير — اهزمه ومدفعك يقوى!'], ['art:dart', 'يوقف، يصوّب، ثم يغطس — ابعد عن الخط الأحمر']],

    init(g) {
      g.lives = 3; g.kills = 0; g.nit = 0.35; g.gun = 1; g.beams = []; g.recoil = 0;
      g.ship = { x: g.W / 2, y: g.H * 0.8, tx: g.W / 2, ty: g.H * 0.8, inv: 0, tilt: 0, size: 0, happy: 0 };
      g.bul = []; g.ebul = []; g.en = []; g.pows = []; g.boss = null;
      g.spawnT = 1; g.fireT = 0; g.flameT = 0; g.nextBoss = 3; g.bossesBeaten = 0;
      g.sf = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.2, 1) }));
      g.keys = {};
      this.resize(g, 1, 1);
    },
    resize(g, fx, fy) {
      const S = g.S;
      g.ship.size = 62 * S;
      ['x', 'tx'].forEach(k => { g.ship[k] *= fx; });
      ['y', 'ty'].forEach(k => { g.ship[k] *= fy; });
      [g.bul, g.ebul, g.en, g.pows, g.beams].forEach(list => list.forEach(o => { o.x *= fx; o.y *= fy; if (o.x0 !== undefined) o.x0 *= fx; }));
      if (g.boss) { g.boss.x *= fx; g.boss.y *= fy; }
      g._bg = null;
    },
    pointer(g, type, x, y, ptype) {
      if (type === 'up') return;
      g.ship.tx = x;
      g.ship.ty = y - (ptype === 'touch' ? 80 * g.S : 0);   // keep the ship above the finger
    },
    nitro(g) {   // the thunderbolt
      if (g.nit < 1) return; g.nit = 0; const S = g.S;
      Sound.sfx.explode(true); g.flash('#dff6ff', 0.6); g.shake(15 * S, 0.5); g.stop(0.08); g.punch(0.08); buzz(120); g.banner('⚡ صاعقة!', 'arc-b-small'); g.bolt = 0.45;
      g.ebul.forEach(b => g.burst(b.x, b.y, { n: 1, light: true, colors: ['#7df3ff'], size: 26 * S, life: 0.4 })); g.ebul.length = 0; g.beams.length = 0;
      g.zap = g.en.slice(0, 7).map(e => [e.x, e.y]).concat(g.boss ? [[g.boss.x, g.boss.y]] : []);
      for (let i = g.en.length - 1; i >= 0; i--) { const e = g.en[i]; if (!e) continue; e.hp -= 5; e.hitT = 0.12; if (e.hp <= 0) this.kill(g, e, i, true); }
      if (g.boss && g.boss.in) { g.boss.hp -= 14; g.boss.hitT = 0.15; if (g.boss.hp <= 0) this.bossDie(g); }
      g.nit = 0;
    },
    key(g, type, k) {
      const d = type === 'down';
      if (d && (k === ' ' || k === 'b' || k === 'B')) { this.nitro(g); return true; }
      const map = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'dn', s: 'dn', S: 'dn' };
      if (map[k]) { g.keys[map[k]] = d; return true; }
      return false;
    },

    update(g, dt) {
      const S = g.S, sh = g.ship, W = g.W, H = g.H;
      if (g.keys.l) sh.tx -= W * 1.1 * dt;
      if (g.keys.r) sh.tx += W * 1.1 * dt;
      if (g.keys.u) sh.ty -= H * 0.9 * dt;
      if (g.keys.dn) sh.ty += H * 0.9 * dt;
      sh.tx = clamp(sh.tx, sh.size * 0.5, W - sh.size * 0.5);
      sh.ty = clamp(sh.ty, H * 0.4, H - Math.max(sh.size * 0.95, W < 700 ? 172 : 0));   // never under the big button
      const px = sh.x;
      sh.x += (sh.tx - sh.x) * Math.min(1, dt * 14);
      sh.y += (sh.ty - sh.y) * Math.min(1, dt * 14);
      sh.tilt = lerp(sh.tilt, clamp((sh.x - px) / (dt * W * 1.5), -0.4, 0.4), Math.min(1, dt * 10));
      if (sh.inv > 0) sh.inv -= dt;
      sh.happy = Math.max(0, sh.happy - dt * 1.5);

      const warp = g.boss ? 1.7 : 1;
      for (const s of g.sf) { s.y += (0.04 + s.z * 0.22) * dt * warp; if (s.y > 1) { s.y -= 1; s.x = Math.random(); } }

      g.flameT -= dt;
      if (g.flameT <= 0) {
        g.flameT = 0.03;
        g.burst(sh.x + rand(-4, 4) * S, sh.y + sh.size * 0.95, { n: 1, light: true, colors: ['#ff8a1f', '#ff5a1f', '#ffd23c'], speed: 20 * S, vy: 300 * S, size: 17 * S, life: 0.3 });
        if (Math.random() < 0.3) g.burst(sh.x, sh.y + sh.size * 1.1, { n: 1, smoke: true, colors: ['#8b83b8'], vy: 170 * S, speed: 12 * S, size: 8 * S, life: 0.7 });
      }

      g.recoil = Math.max(0, g.recoil - dt * 9); if (g.bolt > 0) g.bolt -= dt;
      // auto-fire
      g.fireT -= dt;
      if (g.fireT <= 0) {
        g.fireT = g.has('rapid') ? 0.1 : 0.19;
        const v = H * 1.35, y0 = sh.y - sh.size * 0.9;
        const angs = g.has('triple') ? [-0.2, 0, 0.2] : [0];
        for (const a of angs) for (let q = 0; q < g.gun; q++) g.bul.push({ x: sh.x + (q - (g.gun - 1) / 2) * 13 * S, y: y0 + Math.abs(q - (g.gun - 1) / 2) * 8 * S, vx: Math.sin(a) * v, vy: -Math.cos(a) * v });
        g.recoil = 1; g.burst(sh.x, y0, { n: 1, light: true, colors: ['#ffe14d'], size: 20 * S, life: 0.07 });
        Sound.sfx.shoot();
      }
      for (let i = g.bul.length - 1; i >= 0; i--) {
        const b = g.bul[i]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < -20 || b.x < -20 || b.x > W + 20) g.bul.splice(i, 1);
      }

      // spawn
      if (!g.boss) {
        g.spawnT -= dt;
        if (g.spawnT <= 0) {
          g.spawnT = Math.max(0.27, 0.94 - 0.062 * (g.level - 1)) * rand(0.8, 1.2) * (g.level >= 14 ? 0.8 : 1);
          if (g.level >= 2 && Math.random() < (g.level >= 8 ? 0.2 : 0.12)) this.formation(g);
          else this.spawn(g, this.pickType(g.level));
        }
      }

      // enemies
      for (let i = g.en.length - 1; i >= 0; i--) {
        const e = g.en[i];
        e.t += dt; if (e.hitT > 0) e.hitT -= dt;
        if (e.type === 'zig') {
          e.y += e.vy * dt;
          e.x = clamp(e.x0 + Math.sin(e.t * 2.4 + e.ph) * W * 0.14, e.size * 0.5, W - e.size * 0.5);
        } else if (e.type === 'meteor') {
          e.y += e.vy * dt; e.x += e.vx * dt; e.rot += e.vr * dt;
          if (e.x < e.size * 0.5 || e.x > W - e.size * 0.5) e.vx *= -1;
        } else if (e.type === 'dart') {   // stops, aims, dives
          if (e.y < H * 0.17 && !e.go) e.y += H * 0.32 * dt;
          else if ((e.aim = (e.aim === undefined ? 1.05 : e.aim) - dt) > 0) { if (e.aim > 0.35) e.x += clamp(sh.x - e.x, -W * 0.5 * dt, W * 0.5 * dt); }
          else { if (!e.go) { e.go = 1; Sound.sfx.jump2(); } e.y += H * Math.min(1.25, 0.85 + 0.03 * g.level) * dt; if (e.y > H + e.size) { g.en.splice(i, 1); continue; } }
        } else if (e.type === 'shooter') {
          if (e.stay > 0 && e.y < e.stopY) e.y += e.vy * 2.2 * dt;
          else if (e.stay > 0) {
            e.stay -= dt;
            e.x = clamp(e.x + Math.sin(e.t * 1.5 + e.ph) * W * 0.25 * dt, e.size * 0.5, W - e.size * 0.5);
            e.fireT -= dt;
            if (e.fireT <= 0) {
              e.fireT = rand(1.5, 2.2) * Math.max(0.6, 1 - 0.03 * g.level);
              this.eshoot(g, e.x, e.y + e.size * 0.4, Math.atan2(sh.y - e.y, sh.x - e.x), H * Math.min(0.6, 0.38 + 0.015 * g.level));
              if (g.level >= 9) [-0.24, 0.24].forEach(a => this.eshoot(g, e.x, e.y + e.size * 0.4, Math.atan2(sh.y - e.y, sh.x - e.x) + a, H * 0.42));
            }
          } else e.y += e.vy * 1.5 * dt;
        } else e.y += e.vy * dt;

        if (e.y - e.size * 0.5 > H && e.type !== 'dart') {
          g.en.splice(i, 1);
          g.text(clamp(e.x, 30, W - 30), H - 50 * S, '💔', '#ff5252', 30 * S);
          g.escaped();
          continue;
        }
        if (sh.inv <= 0 && dist2(e.x, e.y, sh.x, sh.y) < Math.pow(e.size * 0.42 + sh.size * 0.3, 2)) {
          this.kill(g, e, i, false);
          this.damage(g);
        }
      }

      // boss
      const bo = g.boss;
      if (bo) {
        bo.t += dt; if (bo.hitT > 0) bo.hitT -= dt;
        const ty = H * 0.2;
        if (!bo.in) {
          bo.y += (ty - bo.y) * Math.min(1, dt * 1.5);
          if (Math.abs(bo.y - ty) < 4 * S) { bo.in = true; bo.t = 0; }
        } else {
          bo.x = W / 2 + Math.sin(bo.t * 0.7) * (W / 2 - bo.size * 0.6);
          bo.y = ty + Math.sin(bo.t * 1.6) * 18 * S;
          const rage = 1 - bo.hp / bo.max;
          if (rage > 0.5 && !bo.mad) { bo.mad = true; g.banner('😡 غضب!', 'arc-b-boss'); g.flash('#ff1744', 0.3); g.shake(10 * S, 0.4); g.punch(0.06); Sound.sfx.alarm(); }
          this.attack(g, bo, rage, dt);
          bo.minT -= dt;
          if (bo.minT <= 0) { bo.minT = Math.max(3.2, 5.8 - 0.4 * g.bossesBeaten); this.spawn(g, 'grunt', bo.x - 50 * S, bo.y); this.spawn(g, 'grunt', bo.x + 50 * S, bo.y); }
        }
        g.bossBar(bo.hp / bo.max);
        if (sh.inv <= 0 && dist2(bo.x, bo.y, sh.x, sh.y) < Math.pow(bo.size * 0.4 + sh.size * 0.3, 2)) this.damage(g);
      }

      // bullets vs enemies / boss
      for (let i = g.bul.length - 1; i >= 0; i--) {
        const b = g.bul[i];
        let hit = false;
        for (let j = g.en.length - 1; j >= 0; j--) {
          const e = g.en[j], r = e.size * 0.45;
          if (Math.abs(b.x - e.x) < r && Math.abs(b.y - e.y) < r) {
            hit = true; e.hp--; e.hitT = 0.08;
            g.hit(b.x, b.y, '#fff27a', 0.7);
            if (e.hp <= 0) this.kill(g, e, j, true); else Sound.sfx.hit();
            break;
          }
        }
        if (!hit && g.boss && g.boss.y > 0 && dist2(b.x, b.y, g.boss.x, g.boss.y) < Math.pow(g.boss.size * 0.42, 2)) {
          hit = true; g.boss.hp--; g.boss.hitT = 0.06;
          g.hit(b.x, b.y, '#ff80ab', 0.8);
          Sound.sfx.hit();
          if (g.boss.hp <= 0) this.bossDie(g);
        }
        if (hit) g.bul.splice(i, 1);
      }

      // enemy bullets
      for (let i = g.ebul.length - 1; i >= 0; i--) {
        const b = g.ebul[i]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y > H + 20 || b.y < -40 || b.x < -20 || b.x > W + 20) { g.ebul.splice(i, 1); continue; }
        if (sh.inv <= 0 && dist2(b.x, b.y, sh.x, sh.y) < Math.pow(b.r + sh.size * 0.28, 2)) { g.ebul.splice(i, 1); this.damage(g); }
      }

      for (let i = g.beams.length - 1; i >= 0; i--) {
        const q = g.beams[i], was = q.t; q.t += dt; if (was < 0.95 && q.t >= 0.95) { Sound.sfx.explode(); g.shake(6 * S, 0.3); }
        if (q.t > 0.95 && q.t < 1.4 && sh.inv <= 0 && Math.abs(q.x - sh.x) < q.w * 0.6 + sh.size * 0.2) this.damage(g); if (q.t > 1.5) g.beams.splice(i, 1);
      }

      // power-ups
      for (let i = g.pows.length - 1; i >= 0; i--) {
        const p = g.pows[i]; p.y += p.vy * dt; p.t += dt;
        if (p.y > H + 30) { g.pows.splice(i, 1); continue; }
        if (dist2(p.x, p.y, sh.x, sh.y) < Math.pow(sh.size * 0.5 + 26 * S, 2)) { g.pows.splice(i, 1); this.applyPow(g, p); }
      }
    },

    /* Every boss fights in its own way. The later ones mix in a second attack. */
    attack(g, bo, rage, dt) {
      const S = g.S, W = g.W, H = g.H, sh = g.ship, y = bo.y + bo.size * 0.35, k = bo.kind, more = g.bossesBeaten >= 4, sp = 1 + 0.06 * g.bossesBeaten;
      bo.fireT -= dt; const aim = Math.atan2(sh.y - y, sh.x - bo.x), puff = () => { g.burst(bo.x, y, { n: 1, light: true, colors: ['#ff4d8d'], size: 52 * S, life: 0.2 }); Sound.sfx.hit(); };
      if (k === 1) {   // a spiral with gaps
        if (bo.spin > 0) { bo.spin -= dt; if ((bo.st = (bo.st || 0) - dt) <= 0) { bo.st = 0.13; bo.sa = (bo.sa || 0) + 0.31; const n = bo.mad ? 5 : 4; for (let i = 0; i < n; i++) this.eshoot(g, bo.x, bo.y, bo.sa + i * TAU / n, H * 0.27 * sp); } }
        if (bo.fireT <= 0) { bo.fireT = bo.mad ? 3.1 : 3.8; bo.spin = 2; puff(); }
      } else if (k === 2) {   // columns of ink: first a warning, then the beam
        if (bo.fireT <= 0) { bo.fireT = bo.mad ? 1.9 : 2.5; const n = bo.mad ? 3 : 2; for (let i = 0; i < n; i++) g.beams.push({ x: i ? rand(0.1, 0.9) * W : clamp(sh.x, 30 * S, W - 30 * S), t: 0, w: 30 * S }); Sound.sfx.count(); }
        if ((bo.st = (bo.st === undefined ? 1.6 : bo.st) - dt) <= 0) { bo.st = 1.7; this.eshoot(g, bo.x, y, aim, H * 0.4 * sp); puff(); }
      } else if (k === 3) {   // walls of fire with one gap, and aimed fireballs
        if (bo.fireT <= 0) { bo.fireT = bo.mad ? 2.2 : 2.9; const n = Math.round(W / (34 * S)), gap = Math.floor(rand(1, n - 3)), wide = bo.mad ? 3 : 4; for (let i = 0; i <= n; i++) if (i < gap || i >= gap + wide) this.eshoot(g, i * W / n, y - 20 * S, Math.PI / 2, H * 0.26 * sp); puff(); }
        if ((bo.st = (bo.st === undefined ? 1.2 : bo.st) - dt) <= 0) { bo.st = 1.35; this.eshoot(g, bo.x, y, aim, H * 0.44 * sp); }
      } else if (bo.fireT <= 0) {   // a fan, and three quick shots at the rocket
        bo.fireT = (g.bossesBeaten ? 1.5 : 1.9) - rage * 0.5; bo.n = (bo.n || 0) + 1; puff();
        if (bo.n % 3 === 0) for (let i = 0; i < 3; i++) g.later(i * 0.14, () => g.boss === bo && this.eshoot(g, bo.x, bo.y + bo.size * 0.35, Math.atan2(sh.y - bo.y, sh.x - bo.x), H * 0.5 * sp));
        else { const n = (g.bossesBeaten ? 5 : 4) + Math.round(rage * (g.bossesBeaten ? 4 : 2)), off = bo.n % 2 ? 0 : 0.11; for (let i = 0; i < n; i++) this.eshoot(g, bo.x, y, Math.PI / 2 + off + (i - (n - 1) / 2) * 0.22, H * (0.34 + rage * 0.1) * sp); }
      }
      if (more && (bo.mx = (bo.mx === undefined ? 3 : bo.mx) - dt) <= 0) { bo.mx = 3.4; if (k === 2) for (let i = -2; i <= 2; i++) this.eshoot(g, bo.x, y, aim + i * 0.2, H * 0.36); else g.beams.push({ x: clamp(sh.x, 30 * S, W - 30 * S), t: 0, w: 28 * S }); }
    },
    pickType(l) {
      const pool = ['grunt', 'grunt', 'grunt'];
      pool.push('zig'); if (l >= 2) pool.push('zig', 'meteor');
      if (l >= 3) pool.push('dart');
      if (l >= 4) pool.push('dart', 'zig');
      if (l >= 6) pool.push('tank', 'shooter', 'shooter');
      if (l >= 8) pool.push('dart', 'tank', 'zig');
      if (l >= 10) pool.push('dart', 'shooter', 'tank');
      return pick(pool);
    },
    spawn(g, type, x, y) {
      const d = ENEMY[type], S = g.S, size = d.sz * S;
      const e = { type, e: d.e, hp: d.hp + (type === 'meteor' ? 0 : (g.level >= 5 ? 1 : 0) + (g.level >= 10 ? 1 : 0) + (g.level >= 12 ? Math.floor((g.level - 10) / 2) : 0) + (type === 'tank' ? Math.floor(g.level / 4) : 0)), size, pts: d.pts,
        x: x === undefined ? rand(size, g.W - size) : x, y: y === undefined ? -size : y,
        vy: g.H * d.sp * Math.min(2.15, 1.12 + 0.07 * (g.level - 1)), t: 0, ph: rand(0, TAU), hitT: 0, vx: 0, rot: 0, vr: 0 };
      e.max = e.hp; e.x0 = e.x;
      if (type === 'meteor') { e.vx = rand(-0.25, 0.25) * g.W; e.vr = rand(-4, 4); }
      if (type === 'shooter') { e.stopY = rand(0.12, 0.32) * g.H; e.fireT = rand(1, 2); e.stay = 7; }
      g.en.push(e);
    },
    formation(g) {
      const S = g.S, n = 5, cx = rand(g.W * 0.3, g.W * 0.7), gap = 52 * S;
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2;
        this.spawn(g, 'grunt', clamp(cx + off * gap, 30 * S, g.W - 30 * S), -40 * S - Math.abs(off) * 36 * S);
      }
    },
    eshoot(g, x, y, a, v) { g.ebul.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 7 * g.S }); },

    kill(g, e, idx, byPlayer) {
      const S = g.S;
      g.en.splice(idx, 1);
      const C = { grunt: ['#d9a6ff', '#a45bff'], zig: ['#ff83ab', '#7df3ff'], shooter: ['#8df5b2', '#3ddc7a'], tank: ['#bcd0f5', '#ff5a3c'], dart: ['#ff7f93', '#ffd23c'] }[e.type];
      g.boom(e.x, e.y, e.size * (e.type === 'tank' ? 1 : 0.72), C && ['#ffe14d'].concat(C), { smoke: '#4b3f78' });
      Sound.sfx.explode();
      g.shake((e.type === 'tank' ? 8 : 4) * S, 0.16); if (e.type === 'tank') g.stop(0.05);
      if (!byPlayer) return;
      g.add(e.pts, e.x, e.y, '#ffe082');
      g.kills++; g.ship.happy = 1; g.nit = Math.min(1, g.nit + (e.type === 'tank' ? 0.09 : 0.042));
      if (Math.random() < 0.09) this.dropPow(g, e.x, e.y);
      const lvl = 1 + Math.floor(g.kills / 14);
      if (lvl > g.level) {
        g.setLevel(lvl);
        if (lvl >= g.nextBoss && !g.boss) { g.nextBoss += 3; g.later(this.tiers.includes(lvl) ? 2.4 : 1.3, () => this.bossIn(g)); }
      }
      g.xp = (g.kills % 14) / 14;
    },
    bossIn(g) {
      if (g.boss) return;
      const S = g.S;
      const kind = g.bossesBeaten % BOSSES.length; strip(BOSSN[kind], 'الزعيم رقم ' + (g.bossesBeaten + 1), '#ff1744', BOSSES[kind]); els.bossname.textContent = BOSSN[kind];
      Sound.sfx.alarm(); g.flash('#ff1744', 0.25); buzz([80, 60, 80]);
      g.boss = { kind, e: BOSSES[kind], x: g.W / 2, y: -140 * S, size: 142 * S,
        hp: Math.round((36 + 38 * g.bossesBeaten + 2 * g.level) * (1 + 0.45 * (g.gun - 1))), max: 0, t: 0, fireT: 2, minT: 5, hitT: 0, in: false };
      g.boss.max = g.boss.hp;
    },
    bossDie(g) {
      const bo = g.boss, S = g.S;
      g.boss = null; g.bossBar(null); g.bossesBeaten++; g.beams.length = 0; g.slowly(1.1); g.stop(0.14); g.punch(0.14);
      if (g.gun < 3) g.later(1.6, () => { g.gun++; g.banner('🚀 مدفع أقوى!', 'arc-b-small'); Sound.sfx.power(); });
      for (let k = 0; k < 6; k++) {
        g.later(k * 0.12, () => {
          const x = bo.x + rand(-1, 1) * bo.size * 0.4, y = bo.y + rand(-1, 1) * bo.size * 0.4;
          g.boom(x, y, (58 + 9 * k) * S, k % 2 ? ['#ff83ab', '#e040fb', '#ffffff'] : 0);
          Sound.sfx.explode(true);
        });
      }
      g.shake(18 * S, 0.8); g.flash('#ffffff', 0.6); buzz(200);
      g.add(50 + 10 * g.level, bo.x, bo.y, '#ffd54f');
      g.banner('هزمت الزعيم! 🏆', 'arc-b-lvl');
      this.dropPow(g, bo.x - 30 * S, bo.y, 'heart');
      this.dropPow(g, bo.x + 30 * S, bo.y);
      g.ebul.length = 0;
    },
    dropPow(g, x, y, force) {
      const k = force || pick(['triple', 'rapid', 'shield', g.lives < g.maxLives ? 'heart' : 'triple']);
      g.pows.push({ k, e: SPACE_POW[k], x, y, vy: g.H * 0.16, t: 0 });
    },
    applyPow(g, p) {
      const S = g.S, sh = g.ship;
      Sound.sfx.power();
      g.burst(sh.x, sh.y, { n: 14, colors: ['#ffffff', '#80deea', '#ffd54f'], speed: 240 * S, size: 4 * S, life: 0.5 });
      if (p.k === 'triple') { g.power('triple', '🔥', 10); g.banner('🔥 طلقات ثلاثية!', 'arc-b-small'); }
      else if (p.k === 'rapid') { g.power('rapid', '⚡', 10); g.banner('⚡ إطلاق سريع!', 'arc-b-small'); }
      else if (p.k === 'shield') { g.power('shield', '🛡️', Infinity); g.banner('🛡️ درع!', 'arc-b-small'); }
      else { g.heal(); g.banner('+1 ❤️', 'arc-b-small'); }
    },
    damage(g) {
      const sh = g.ship, S = g.S;
      if (g.has('shield')) {
        g.drop('shield'); sh.inv = 1; Sound.sfx.shield();
        g.burst(sh.x, sh.y, { n: 1, ring: true, colors: ['#80deea'], size: sh.size * 1.8, life: 0.4 });
        return;
      }
      sh.inv = 1.6;
      g.boom(sh.x, sh.y, 50 * S);
      g.hurt();
    },

    render(g, ctx) {
      const S = g.S, H = g.H, sh = g.ship;
      drawDesertNight(g, ctx);

      // player bullets
      for (const b of g.bul) {
        ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(light('#ffb21f'), b.x - 9 * S, b.y - 24 * S, 18 * S, 46 * S); ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#fffbe0'; ctx.fillRect(b.x - 1.8 * S, b.y - 13 * S, 3.6 * S, 22 * S);
      }
      for (const q of g.beams) {
        if (q.t < 0.95) { const f = q.t / 0.95; ctx.fillStyle = 'rgba(255,40,90,' + (0.1 + 0.16 * f + 0.1 * Math.sin(q.t * 34)) + ')'; ctx.fillRect(q.x - q.w * 0.6, 0, q.w * 1.2, H); ctx.fillStyle = 'rgba(255,120,150,.9)'; ctx.fillRect(q.x - q.w * 0.6, 0, 2 * S, H); ctx.fillRect(q.x + q.w * 0.6 - 2 * S, 0, 2 * S, H); }
        else { const a = clamp((1.5 - q.t) / 0.25, 0, 1), w = q.w * (1.1 + 0.12 * Math.sin(q.t * 70)) * a; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(light('#ff2f7a'), q.x - w * 2.4, -H * 0.4, w * 4.8, H * 1.8); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ff5fa2'; ctx.fillRect(q.x - w * 0.6, 0, w * 1.2, H); ctx.fillStyle = '#fff'; ctx.fillRect(q.x - w * 0.28, 0, w * 0.56, H); }
      }
      // enemy bullets
      for (const b of g.ebul) {
        glow(ctx, '#ff2f7a', b.x, b.y, b.r * 3.1, 0.9);
        ctx.fillStyle = '#ff4081'; circle(ctx, b.x, b.y, b.r);
        ctx.fillStyle = '#fff'; circle(ctx, b.x, b.y, b.r * 0.45);
      }
      // power-ups
      for (const p of g.pows) {
        const bob = Math.sin(p.t * 5) * 4 * S;
        bubble(ctx, g, p.x, p.y + bob, 26 * S, '#80deea');
        drawEmoji(ctx, p.e, p.x, p.y + bob, 32 * S);
      }
      // enemies
      for (const e of g.en) {
        if (e.type === 'dart') { if (e.aim > 0 && e.aim < 1.05) { ctx.fillStyle = 'rgba(255,50,80,' + (0.14 + 0.2 * (1 - e.aim)) + ')'; ctx.fillRect(e.x - e.size * 0.3, e.y, e.size * 0.6, H - e.y); } if (e.go) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(light('#ff8a1f'), e.x - e.size * 0.35, e.y - e.size * 2.1, e.size * 0.7, e.size * 2); ctx.globalCompositeOperation = 'source-over'; } }
        if (e.type === 'meteor') { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(-Math.atan2(e.vx, e.vy)); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(light('#ff6a1f'), -e.size * 0.6, -e.size * 2.2, e.size * 1.2, e.size * 2.9); ctx.drawImage(light('#ffd23c'), -e.size * 0.32, -e.size * 1.5, e.size * 0.64, e.size * 1.9); ctx.restore(); }
        const w0 = e.type === 'meteor' ? 0 : Math.sin(e.t * (e.type === 'zig' ? 5 : 7) + e.ph) * 0.06, sway = e.type === 'zig' ? Math.cos(e.t * 2.4 + e.ph) * 0.22 : e.type === 'dart' && !e.go ? Math.sin(e.t * 22) * 0.05 : 0;
        drawEmoji(ctx, e.e, e.x, e.y, e.size * 1.08, e.rot + sway, 1 + w0, 1 - w0);
        if (e.hitT > 0) glow(ctx, '#ffffff', e.x, e.y, e.size * 0.75, 0.85);
        if (e.max > 1 && e.hp < e.max) {
          const w = e.size * 0.8;
          ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(e.x - w / 2, e.y - e.size * 0.62, w, 5 * S);
          ctx.fillStyle = '#76ff03'; ctx.fillRect(e.x - w / 2, e.y - e.size * 0.62, w * e.hp / e.max, 5 * S);
        }
      }
      // boss
      const bo = g.boss;
      if (bo) {
        glow(ctx, bo.mad ? '#ff1744' : ['#ff5a3c', '#ff57b0', '#3cc2ff', '#1fbf6b'][bo.kind], bo.x, bo.y, bo.size * (1.05 + 0.08 * Math.sin(g.t * (bo.mad ? 15 : 6))), 0.6);
        const wob = 1 + Math.sin(g.t * 4) * 0.04;
        drawEmoji(ctx, bo.e, bo.x + (bo.hitT > 0 ? rand(-2, 2) * S : 0), bo.y, bo.size, Math.sin(g.t * 2) * 0.08, wob, 2 - wob);
        if (bo.hitT > 0) glow(ctx, '#ffffff', bo.x, bo.y, bo.size * 0.6, 0.4);
      }
      // ship
      if (sh.inv <= 0 || Math.floor(sh.inv * 12) % 2 === 0) {
        if (g.has('shield')) {
          ctx.strokeStyle = 'rgba(128,222,234,' + (0.6 + Math.sin(g.t * 8) * 0.25) + ')';
          ctx.lineWidth = 3 * S;
          ctx.beginPath(); ctx.arc(sh.x, sh.y, sh.size * 1.08, 0, TAU); ctx.stroke();
        }
        ctx.save();
        ctx.translate(sh.x, sh.y + g.recoil * 3 * S); ctx.rotate(sh.tilt * 0.5);
        const k = sh.size / 62 * 0.7;
        ctx.scale(k, k);
        drawRocket(ctx, g.skin, { t: g.t, happy: sh.happy, look: clamp(sh.tilt * 5, -1, 1) });
        ctx.restore();
      }
      if (g.bolt > 0) {   // lightning from the rocket to everybody
        ctx.lineJoin = 'round'; (g.zap || []).forEach((z, n) => { const q = Math.floor(g.t * 30) + n * 7; ctx.beginPath(); ctx.moveTo(sh.x, sh.y - sh.size * 0.7); for (let i = 1; i <= 6; i++) { const f = i / 6, o = i === 6 ? 0 : (hash(q + i) - 0.5) * 60 * S; ctx.lineTo(lerp(sh.x, z[0], f) + o, lerp(sh.y - sh.size * 0.7, z[1], f)); } ctx.globalAlpha = clamp(g.bolt * 3, 0, 1); ctx.strokeStyle = 'rgba(90,200,255,.6)'; ctx.lineWidth = 11 * S; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5 * S; ctx.stroke(); }); ctx.globalAlpha = 1;
      }
    }
  };

  /* ═══════════════════════════════════════════
     GAME 3 — NUMAIR SKATE KING
  ═══════════════════════════════════════════ */
  const GROUND_OBS = ['art:pot', 'art:dates', 'art:burner', 'art:chest', 'art:rock'];
  const DODGE_POW = { shield: '🛡️', magnet: '🧲', heart: '❤️' };

  const dodge = {
    id: 'dodge', title: 'Numair Skate King', ar: 'سكيت نمير', icon: '🛹', scoreIcon: '🏁', accent: '#22c55e', song: 'dodge', day: true,
    hint: '👆 اضغط عشان تقفز — واضغط مرة ثانية في الهوا للقفزة الدبل!',
    stars: [300, 1000, 2000], tiers: [1, 3, 5, 8, 11],
    twists: ['طيور ونحل وصخور مزدوجة!', 'براميل تتدحرج عليك!', 'أبراج عالية — لازم قفزة دبل!', 'أقصى سرعة!'],
    art: numairPic,
    skins: [{ e: '🛹', k: 'sweater', need: 0, n: 'نُمير' }, { e: '⚽', k: 'oman', need: 300, n: 'المنتخب' },
            { e: '🤍', k: 'dishdasha', need: 1000, n: 'الدشداشة' }, { e: '👑', k: 'king', need: 2000, n: 'الملك' }],
    howto: [['👆', 'اضغط للقفز بالسكيت، ومرتين للشقلبة'], ['art:pot', 'اقفز فوق الجرار والمباخر'], ['🐝', 'انتبه من النحل والطيور فوق!'], ['art:tower', 'البرج العالي يحتاج قفزتين'], ['art:barrel', 'البرميل يتدحرج صوبك — اقفز بدري'], ['🔥', 'انزلق على الحديدة وطِر من المنصة = نقاط زيادة!']],

    init(g) {
      g.lives = 3; g.bonus = 0; g.rails = []; g.ramps = []; g.trail = []; g.trick = 0; g.dist = 0; g.coins = 0; g.scroll = 0;
      g.p = { x: 0, y: 0, vy: 0, onG: true, jumps: 0, rot: 0, spin: false, squash: 0, inv: 0, buf: 0, size: 0, happy: 0, stride: 0 };
      g.obs = []; g.coinsArr = []; g.pows = []; g.gap = 500 * g.S; g.dustT = 0; g.palI = g.palPrev = 0; g._run = g._runBase = null; g._kd = false;
      g.pal = palAnim(0); g.clouds = makeClouds(g); g.nstars = makeNightStars(40);
      g.groundY = 0;
      this.resize(g, 1, 1);
      g.p.y = g.groundY;
    },
    resize(g, fx) {
      const S = g.S, old = g.groundY;
      g.groundY = g.H * 0.8;
      g.p.size = 64 * S;
      g.p.x = Math.max(70 * S, g.W * 0.18);
      if (old) {
        const dy = g.groundY - old;
        g.p.y += dy;
        [g.obs, g.coinsArr, g.pows, g.rails, g.ramps].forEach(l => l.forEach(o => { o.x *= fx; o.y += dy; if (o.y0 !== undefined) o.y0 += dy; }));
      }
    },
    speed(g) { return g.S * Math.min(415 + 31 * (g.level - 1) + g.t * 0.9, 1240); },
    pointer(g, type) { if (type === 'down') this.press(g); },
    key(g, type, k) {
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        if (type === 'down') { if (!g._kd) { g._kd = true; this.press(g); } }
        else g._kd = false;
        return true;
      }
      return false;
    },
    press(g) {
      const p = g.p;
      if (p.onG) this.jump(g, 1);
      else if (p.jumps < 2) this.jump(g, 2);
      else p.buf = 0.14;
    },
    jump(g, n) {
      const p = g.p, S = g.S;
      p.vy = n === 1 ? -1000 * S : -900 * S;
      p.onG = false; p.jumps = n;
      if (n === 2) {
        p.spin = true; p.rot = 0; p.flip = 1; g.trick++;
        Sound.sfx.jump2();
        g.burst(p.x, p.y - p.size * 0.2, { n: 10, colors: ['#ffffff', '#b3e5fc'], speed: 180 * S, size: 4 * S, life: 0.35 });
      } else Sound.sfx.jump();
    },
    onLevel(g, lvl) { g.palPrev = g.palI; g.palI = (lvl - 1) % PALS.length; palGo(g.pal, g.palI); },

    update(g, dt) {
      const S = g.S, p = g.p, v = this.speed(g);
      palTick(g.pal, dt);
      g.scroll += v * dt;
      g.dist += v * dt / (42 * S);
      g.score = Math.floor(g.dist) + g.coins * 5 + g.bonus;
      g.setLevel(1 + Math.floor(g.dist / 250));
      g.xp = (g.dist % 250) / 250;

      // physics
      const y0 = p.y; p.vy += 2700 * S * dt;
      p.y += p.vy * dt; if (p.y < 125 * S && p.vy < 0) { p.y = 125 * S; p.vy = 0; }
      let floor = g.groundY; p.rail = null;   // he can land on a rail from above, and jump up through it
      for (const q of g.rails) if (Math.abs(q.x - p.x) < q.w / 2 && y0 <= q.y + 3 * S && p.vy >= 0) { floor = q.y; if (p.y >= q.y) p.rail = q; }
      if (p.y >= floor) {
        if (!p.onG) {
          p.squash = 1; Sound.sfx.land();
          g.burst(p.x, floor, { n: 6, smoke: true, colors: ['#f0d6a8'], speed: 130 * S, vy: -40 * S, size: 9 * S, life: 0.4 });
          if (p.rail) { this.reward(g, 10, 'انزلاق!'); Sound.sfx.gold(); }
          if (g.trick > 1 && !p.rail) { this.reward(g, 15 * g.trick, 'حركات x' + g.trick + '!'); g.punch(0.03); } if (!p.rail) g.trick = 0;
        }
        p.y = floor; p.vy = 0; p.onG = true; p.jumps = 0; p.spin = false; p.rot = 0;
        if (p.buf > 0) { p.buf = 0; this.jump(g, 1); }
      } else p.onG = false;
      if (p.rail && p.onG) { p.railT = (p.railT || 0) + dt; if (p.railT > 0.2) { p.railT = 0; this.reward(g, 5, '+5'); } g.burst(p.x + rand(-14, 14) * S, p.y, { n: 2, spark: true, colors: ['#ffe14d', '#ff8a1f', '#ffffff'], speed: 200 * S, vx: -v * 0.5, vy: -120 * S, size: 2.4 * S, life: 0.3 }); }
      p.buf = Math.max(0, p.buf - dt);
      if (p.spin) { p.rot += dt * 14; if (p.rot >= TAU * (p.flip || 1)) { p.rot = 0; p.spin = false; } }
      p.squash = Math.max(0, p.squash - dt * 5);
      if (p.inv > 0) p.inv -= dt;
      p.happy = Math.max(0, p.happy - dt * 1.5);
      p.stride += Math.min(v / S, 620) * dt / 29;   // wheels and kicks keep up with the ground

      g.trail.push([g.scroll, p.y - 7 * S]); if (g.trail.length > 26) g.trail.shift();
      if (v > 620 * S && Math.random() < 0.35) g.burst(g.W + 20 * S, rand(0.12, 0.95) * g.groundY, { n: 1, streak: true, colors: ['#ffffff'], vx: -v * 2.4, size: 2 * S, life: 0.5 });
      if (p.onG && !p.rail) {
        g.dustT -= dt;
        if (g.dustT <= 0) {
          g.dustT = 0.09;
          g.burst(p.x - p.size * 0.35, g.groundY - 2 * S, { n: 1, smoke: true, colors: ['#f0d6a8'], speed: 20 * S, vx: -v * 0.35, vy: -36 * S, size: 6 * S, life: 0.45 });
        }
      }

      g.gap -= v * dt;
      if (g.gap <= 0) this.spawnPattern(g, v);

      for (const l of [g.rails, g.ramps]) for (let i = l.length - 1; i >= 0; i--) { l[i].x -= v * dt; if (l[i].x + l[i].w < -20) l.splice(i, 1); }
      for (const q of g.ramps) if (!q.used && q.x - q.w * 0.1 < p.x && p.y > g.groundY - 34 * S) {   // up the ramp and away
        q.used = true; p.vy = -this.lift(g) * S; p.onG = false; p.jumps = 1; p.spin = true; p.rot = 0; p.flip = 2; g.trick += 2; Sound.sfx.jump2(); g.punch(0.04); g.text(p.x + 40 * S, p.y - 130 * S, 'طيران!', '#7df3ff', 30 * S); g.hit(p.x, p.y, '#7df3ff', 2);
      }

      // obstacles
      const L = p.x - p.size * 0.24, R = p.x + p.size * 0.24, T = p.y - p.size * 0.78, B = p.y - p.size * 0.1;
      for (let i = g.obs.length - 1; i >= 0; i--) {
        const o = g.obs[i];
        o.x -= (v + (o.vx || 0)) * dt; o.t += dt; if (o.roll) o.rot = -(o.t * (v + o.vx)) / (o.size * 0.42);
        if (!o.gone && o.x + o.w / 2 < L) { o.gone = true; if (!o.hit && p.inv <= 0 && !p.rail) { const d = o.fly ? Math.abs(T - (o.y + o.h / 2)) : o.y - o.h / 2 - B; if (!p.onG && d < 22 * S) { this.reward(g, 10, 'قريبة!'); } } }
        if (o.fly) o.y = o.y0 + Math.sin(o.t * 5) * 8 * S;
        if (o.x < -o.size) { g.obs.splice(i, 1); continue; }
        if (p.inv <= 0 && !o.hit && R > o.x - o.w / 2 && L < o.x + o.w / 2 && B > o.y - o.h / 2 && T < o.y + o.h / 2) {
          o.hit = true; this.damage(g, o);
        }
      }
      // coins
      const pcx = p.x, pcy = p.y - p.size * 0.45;
      const magnet = g.has('magnet');
      for (let i = g.coinsArr.length - 1; i >= 0; i--) {
        const c = g.coinsArr[i];
        c.x -= v * dt;
        if (magnet && dist2(c.x, c.y, pcx, pcy) < Math.pow(260 * S, 2)) {
          c.x += (pcx - c.x) * Math.min(1, dt * 9); c.y += (pcy - c.y) * Math.min(1, dt * 9);
        }
        if (c.x < -30) { g.coinsArr.splice(i, 1); continue; }
        if (dist2(c.x, c.y, pcx, pcy) < Math.pow(p.size * 0.45 + c.r, 2)) {
          g.coinsArr.splice(i, 1); g.coins++; p.happy = 1;
          Sound.sfx.coin();
          g.hit(c.x, c.y, '#ffd23c', 0.9);
          g.text(c.x, c.y - 10 * S, '+5', '#ffe082', 20 * S);
        }
      }
      // power-ups
      for (let i = g.pows.length - 1; i >= 0; i--) {
        const o = g.pows[i]; o.x -= v * dt; o.t += dt;
        if (o.x < -40) { g.pows.splice(i, 1); continue; }
        if (dist2(o.x, o.y, pcx, pcy) < Math.pow(p.size * 0.45 + 24 * S, 2)) {
          g.pows.splice(i, 1);
          Sound.sfx.power();
          g.burst(o.x, o.y, { n: 14, colors: ['#ffffff', '#80deea', '#ffd54f'], speed: 220 * S, size: 4 * S, life: 0.5 });
          if (o.k === 'shield') { g.power('shield', '🛡️', Infinity); g.banner('🛡️ درع!', 'arc-b-small'); }
          else if (o.k === 'magnet') { g.power('magnet', '🧲', 8); g.banner('🧲 مغناطيس!', 'arc-b-small'); }
          else { g.heal(); g.banner('+1 ❤️', 'arc-b-small'); }
        }
      }
    },

    lift(g) { return Math.min(1290, Math.sqrt(5400 * Math.max(110, g.groundY / g.S - 170))); },   // never out of the picture
    reward(g, n, txt) { g.bonus += n; g.p.happy = 1; g.text(g.p.x + 34 * g.S, g.p.y - 96 * g.S, txt[0] === '+' ? txt : txt + ' +' + n, '#7df3ff', 23 * g.S); },
    ground(g, e, x, size) { return { e, x, size, y: g.groundY - size * 0.42, w: size * 0.58, h: size * 0.7, t: 0 }; },
    spawnPattern(g, v) {
      const S = g.S, L = g.level, gy = g.groundY, x0 = g.W + 60 * S;
      const minGap = Math.max(300 * S, v * Math.max(0.64, 0.76 - 0.01 * L));
      let gap = minGap * rand(1, Math.max(1.35, 1.8 - 0.04 * L));
      const r = Math.random(), sz = 50 * S;
      if (r < 0.09) {   // a ramp, and a row of rocks to fly over
        g.ramps.push({ x: x0, y: gy, w: 92 * S, h: 40 * S }); for (let i = 0; i < 3; i++) g.obs.push(this.ground(g, 'art:rock', x0 + v * this.lift(g) / 2700 + (i - 1) * sz * 0.72, sz));
        for (let i = 0; i < 6; i++) { const f = (i + 1) / 7, u = this.lift(g), t = f * u / 1350; g.coinsArr.push({ x: x0 + v * t, y: gy - (u * t - 1350 * t * t + 40) * S, r: 14 * S, ph: rand(0, 6) }); }
        gap += v * 0.95;
      } else if (r < 0.18) {   // a rail over a rough stretch
        const w = v * rand(0.75, 1.05); g.rails.push({ x: x0 + w / 2 + 30 * S, y: gy - 74 * S, w }); for (let i = 0; i < 2; i++) g.obs.push(this.ground(g, pick(GROUND_OBS), x0 + w * (0.42 + 0.44 * i), 44 * S));
        this.coinRow(g, x0 + 80 * S, gy - 112 * S, Math.floor((w - 60 * S) / (52 * S)), 52); gap += w;
      } else if (L >= 8 && r < 0.32) { g.obs.push(this.ground(g, 'art:tower', x0, 104 * S)); this.coinArc(g, x0, v, 70); gap += v * 0.2; }   // needs two jumps
      else if (L >= 5 && r < 0.44) { const o = this.ground(g, 'art:barrel', x0 + v * 0.3, 54 * S); o.vx = Math.min(0.34 * v, 260 * S); o.roll = true; g.obs.push(o); gap += v * 0.32; }
      else if (L >= 3 && r < 0.58) {
        const size = 52 * S, hi = 150 * S;
        g.obs.push({ e: pick(['🐝', '🦅', '🦇']), x: x0 + (L >= 8 ? v * 0.2 : 0), y0: gy - hi, y: gy - hi, size, w: size * 0.62, h: size * 0.55, fly: true, vx: Math.min(150, 60 + 9 * L) * S, t: 0 });
        this.coinRow(g, x0, gy - 30 * S, 4);
      } else if (L >= 2 && r < 0.76) {
        const e = pick(GROUND_OBS), n = L >= 6 && Math.random() < 0.4 ? 3 : 2;
        for (let i = 0; i < n; i++) g.obs.push(this.ground(g, e, x0 + i * sz * 0.78, sz)); gap += sz * (n - 1);
        if (Math.random() < 0.5) this.coinArc(g, x0 + sz * 0.4, v);
      } else if (r < 0.86) g.obs.push(this.ground(g, 'art:pots', x0, 70 * S));
      else { g.obs.push(this.ground(g, pick(GROUND_OBS), x0, sz)); if (Math.random() < 0.45) this.coinArc(g, x0, v); }
      const r2 = Math.random();
      if (r2 < 0.07) {
        const k = pick(['shield', 'magnet', g.lives < g.maxLives ? 'heart' : 'shield']);
        g.pows.push({ k, e: DODGE_POW[k], x: x0 + gap * 0.5, y: gy - 110 * S, t: 0 });
      } else if (r2 < 0.32) this.coinRow(g, x0 + gap * 0.5, gy - 30 * S, 3);
      g.gap = gap;
    },
    coinArc(g, cx, v, up) {
      const S = g.S, n = 5, half = v * 0.3;
      for (let i = 0; i < n; i++) {
        const f = (i / (n - 1)) * 2 - 1;
        g.coinsArr.push({ x: cx + f * half, y: g.groundY - (205 + (up || 0) - f * f * 130) * S, r: 14 * S, ph: rand(0, 6) });
      }
    },
    coinRow(g, x, y, n, step) {
      const S = g.S;
      for (let i = 0; i < n; i++) g.coinsArr.push({ x: x + i * (step || 38) * S, y, r: 14 * S, ph: rand(0, 6) });
    },
    damage(g, o) {
      const p = g.p, S = g.S;
      if (g.has('shield')) {
        g.drop('shield'); p.inv = 1; Sound.sfx.shield();
        g.burst(p.x, p.y - p.size * 0.45, { n: 1, ring: true, colors: ['#80deea'], size: p.size * 1.8, life: 0.4 });
        return;
      }
      p.inv = 1.5;
      g.trick = 0; g.boom(o.x, o.y, 44 * S, 0, { bits: ['#c46a3a', '#ffe3b8', '#8a5a2b'] });
      p.vy = Math.min(p.vy, -450 * S); p.onG = false;
      g.hurt();
    },

    render(g, ctx) {
      const S = g.S, gy = g.groundY, p = g.p;
      drawCoast(g, ctx);
      for (const q of g.ramps) {   // painted wood, with arrows
        const a = q.x - q.w / 2, b = q.x + q.w / 2, t = gy - q.h; shape(ctx, 'rgba(0,0,0,.22)', null, 0, oval(q.x, gy + 4 * S, q.w * 0.56, 6 * S)); shape(ctx, '#d3122a', INK, 3.5 * S, c => { c.moveTo(a, gy + 3 * S); c.quadraticCurveTo(q.x + q.w * 0.1, gy, b, t); c.lineTo(b, gy + 3 * S); c.closePath(); }); shape(ctx, null, '#ffffff', 5 * S, c => { c.moveTo(a + 6 * S, gy); c.quadraticCurveTo(q.x + q.w * 0.1, gy - 2 * S, b - 2 * S, t + 2 * S); });
        for (let i = 0; i < 2; i++) { const px = b - (18 + i * 20) * S, py = gy - (i ? 9 : 16) * S; shape(ctx, '#ffd23c', null, 0, poly([[px - 6 * S, py + 6 * S], [px + 6 * S, py + 2 * S], [px + 2 * S, py - 7 * S]])); }
      }
      for (const q of g.rails) {
        const a = q.x - q.w / 2, b = q.x + q.w / 2; for (let k = 0; k <= 4; k++) { const px = lerp(a + 8 * S, b - 8 * S, k / 4); shape(ctx, '#465066', INK, 2.5 * S, boxPath(px - 4 * S, q.y, 8 * S, gy - q.y + 4 * S, 2)); }
        if (g.p.rail === q) glow(ctx, '#ffb21f', g.p.x, q.y, 60 * S, 0.8); shape(ctx, '#eef3ff', INK, 3 * S, boxPath(a, q.y - 1 * S, b - a, 9 * S, 4 * S)); ctx.fillStyle = '#e11d48'; for (let px = a + 14 * S; px < b - 18 * S; px += 44 * S) ctx.fillRect(px, q.y + 2 * S, 16 * S, 3.5 * S);
      }

      for (const c of g.coinsArr) {
        const sx = Math.abs(Math.cos(g.t * 5 + c.ph));
        drawEmoji(ctx, 'art:coin', c.x, c.y, c.r * 2.2, 0, Math.max(0.25, sx), 1);
      }
      for (const o of g.pows) {
        const bob = Math.sin(o.t * 5) * 5 * S;
        bubble(ctx, g, o.x, o.y + bob, 26 * S, '#80deea');
        drawEmoji(ctx, o.e, o.x, o.y + bob, 32 * S);
      }
      for (const o of g.obs) {
        if (!o.fly) {
          ctx.fillStyle = 'rgba(0,0,0,.2)';
          ctx.beginPath(); ctx.ellipse(o.x, gy + 3 * S, o.size * 0.4, 5 * S, 0, 0, TAU); ctx.fill();
        }
        if (o.roll) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2.5 * S; ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(o.x + (30 + k * 5) * S, o.y + (k - 1) * 13 * S); ctx.lineTo(o.x + (52 + k * 8) * S, o.y + (k - 1) * 13 * S); } ctx.stroke(); }
        const fl = o.fly ? Math.sin(o.t * 26) * 0.13 : 0; drawEmoji(ctx, o.e, o.x, o.y, o.size * (o.fly ? 1.12 : 1), o.rot || (o.fly ? Math.sin(o.t * 7) * 0.1 : 0), 1, 1 + fl);
      }
      // the ribbon behind his board
      if (g.trail.length > 3 && !calm()) { const T = g.trail, hot = p.rail || p.spin || this.speed(g) > 760 * S, col = p.rail ? '#ffb21f' : p.spin ? '#7df3ff' : g.has('magnet') ? '#ff5fa2' : '#ffffff'; ctx.lineCap = 'round'; ctx.strokeStyle = col; for (let k = 1; k < T.length; k++) { const f = k / T.length; ctx.globalAlpha = f * f * (hot ? 0.75 : 0.32); ctx.lineWidth = (hot ? 9 : 5) * f * S; ctx.beginPath(); ctx.moveTo(p.x - (g.scroll - T[k - 1][0]), T[k - 1][1]); ctx.lineTo(p.x - (g.scroll - T[k][0]), T[k][1]); ctx.stroke(); } ctx.globalAlpha = 1; }
      // player
      const h = Math.max(0, gy - p.y);
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath(); ctx.ellipse(p.x, gy + 3 * S, p.size * 0.32 * Math.max(0.4, 1 - h / (300 * S)), 6 * S, 0, 0, TAU); ctx.fill();
      if (p.inv <= 0 || Math.floor(p.inv * 12) % 2 === 0) {
        const cy = p.y - p.size * 0.8;   // middle of his body: he flips around it, board and all
        if (g.has('shield')) {
          ctx.strokeStyle = 'rgba(128,222,234,' + (0.6 + Math.sin(g.t * 8) * 0.25) + ')';
          ctx.lineWidth = 3 * S;
          ctx.beginPath(); ctx.arc(p.x, cy, p.size * 1.02, 0, TAU); ctx.stroke();
        }
        const k = p.size / 64 * 0.6, sq = p.squash;
        ctx.save();
        ctx.translate(p.x, cy);
        ctx.rotate(p.spin ? -p.rot : (p.onG ? 0 : clamp(p.vy / (4500 * S), -0.26, 0.16)));
        ctx.translate(0, p.size * 0.8 + 3 * S);
        ctx.scale(k * (1 + sq * 0.12), k * (1 - sq * 0.12));
        drawNumair(ctx, g.skin, { phase: p.stride, air: !p.onG, happy: p.happy });
        ctx.restore();
      }
    }
  };

  /* ═══════════════════════════════════════════
     GAME 4 — MARAM & SHEIKHA'S GARAGE
     Race across Oman: dodge what is on the road and arrive before the
     clock runs out. Every win counts towards the next car in the garage.
     World sizes: x is in half road widths (-1..1 = the road), z in metres,
     and art is drawn in "units" where half the road is 300 units wide.
  ═══════════════════════════════════════════ */
  SONGS.race = { bpm: 146,
    bass: [50,0,57,50,50,0,57,0, 50,0,57,50,50,0,57,0, 55,0,62,55,55,0,62,0, 51,0,58,51,50,0,57,0],
    lead: [74,0,75,78,79,0,78,75, 74,0,78,79,81,0,79,78, 82,81,79,0,81,79,78,0, 79,78,75,0,74,0,0,0] };

  function boxPath(a, b, w, h, r) { return x => {
    x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }; }

  /* The two girls: head centre at (0,-118), like their friends */
  const GIRLS = {
    maram: { skin: '#dda67c', dark: '#b37a50', hair: '#2a1611', shine: '#6b4334', bow: '#ff4f93', dress: '#e11d72' },
    sheikha: { skin: '#e8ba94', dark: '#bd8a63', hair: '#1d1213', shine: '#54404a', bow: '#f0c24b', dress: '#0ea5a4' },
    mayya: { bun: true, skin: '#e6b48c', dark: '#b8825a', hair: '#4a2a1a', shine: '#8a5a3c', bow: '#ffb02e', dress: '#ff7fb5' },
    malak: { crown: true, skin: '#efc6a4', dark: '#c08d68', hair: '#2a1a1c', shine: '#6a4a50', bow: '#b79bff', dress: '#a78bfa' }
  };
  function drawGirl(x, who, o) {
    o = o || {};
    const P = GIRLS[who], m = who === 'maram' || !!P.bun, look = o.look || 0, sway = o.sway || 0;
    if (m) {   // two curly bunches
      [-1, 1].forEach(s => {
        const bx = s * 43 + sway * 3;
        [[0, 0, 15], [s * 6, 13, 13], [s * 2, 25, 10], [-s * 6, 12, 10]].forEach(([a, b, r]) => { x.fillStyle = P.hair; circle(x, bx + a, -132 + b, r); });
        [[0, -2, 8], [s * 5, 12, 7]].forEach(([a, b, r]) => shape(x, null, P.shine, 2, c => c.arc(bx + a, -132 + b, r, Math.PI * 1.05, Math.PI * 1.9)));
      });
    } else {   // long hair falling over the shoulders
      shape(x, P.hair, null, 0, c => {
        c.moveTo(-34, -140); c.bezierCurveTo(-50, -112, -44, -84, -47 + sway * 4, -62); c.quadraticCurveTo(-30, -56, -20, -68);
        c.lineTo(20, -68); c.quadraticCurveTo(30, -56, 47 + sway * 4, -62); c.bezierCurveTo(44, -84, 50, -112, 34, -140); c.closePath();
      });
      [-1, 1].forEach(s => shape(x, null, P.shine, 2.2, c => { c.moveTo(s * 38, -118); c.quadraticCurveTo(s * 41, -96, s * 38, -74); }));
    }
    if (o.back) {
      shape(x, P.hair, null, 0, oval(0, -124, 36, 38));
      shape(x, null, P.shine, 2.4, c => { c.moveTo(-20, -148); c.quadraticCurveTo(-2, -158, 18, -148); });
    } else {
      [-1, 1].forEach(s => { shape(x, P.skin, P.dark, 2, oval(s * 32, -115, 6, 8)); shape(x, '#f0c24b', null, 0, oval(s * 33, -104, 2.8, 2.8)); });
      shape(x, P.skin, P.dark, 2, c => { c.moveTo(-31, -132); c.bezierCurveTo(-33, -104, -19, -87, 0, -87); c.bezierCurveTo(19, -87, 33, -104, 31, -132); c.bezierCurveTo(28, -160, -28, -160, -31, -132); });
      shape(x, P.hair, null, 0, m
        ? c => { c.moveTo(-34, -120); c.quadraticCurveTo(-42, -160, 0, -164); c.quadraticCurveTo(42, -160, 34, -120); c.quadraticCurveTo(31, -138, 20, -144); c.quadraticCurveTo(10, -132, -4, -141); c.quadraticCurveTo(-14, -130, -26, -138); c.quadraticCurveTo(-31, -132, -34, -120); }
        : c => { c.moveTo(-34, -112); c.quadraticCurveTo(-43, -162, 0, -164); c.quadraticCurveTo(43, -162, 34, -112); c.quadraticCurveTo(30, -138, 3, -149); c.quadraticCurveTo(-28, -138, -34, -112); });
      shape(x, null, P.shine, 2.2, c => { c.moveTo(-22, -151); c.quadraticCurveTo(-4, -160, 16, -153); });
      [-1, 1].forEach(s => {
        const ex = s * 13;
        shape(x, '#fff', null, 0, oval(ex, -116, 7.6, 8.4));
        shape(x, '#3a1d10', null, 0, oval(ex + look * 2.6, -116, 5.4, 6.6));
        shape(x, '#fff', null, 0, oval(ex + look * 2.6 + 1.7, -119, 2.1, 2.1));
        shape(x, null, P.hair, 2.4, c => { c.moveTo(ex - 8, -119); c.quadraticCurveTo(ex, -127, ex + 8, -119); c.moveTo(ex + s * 7.5, -120); c.lineTo(ex + s * 11.5, -124); });
        shape(x, null, P.hair, 2, c => { c.moveTo(ex - 7, -131); c.quadraticCurveTo(ex, -135, ex + 7, -131); });
        shape(x, 'rgba(235,90,110,.38)', null, 0, oval(s * 21, -105, 5.4, 3.6));
      });
      shape(x, null, P.dark, 2.2, c => { c.moveTo(-3, -108); c.quadraticCurveTo(0, -105.5, 3, -108); });
      shape(x, '#8c1d2f', null, 0, c => { c.moveTo(-10, -102); c.quadraticCurveTo(0, -100, 10, -102); c.quadraticCurveTo(7, -91, 0, -91); c.quadraticCurveTo(-7, -91, -10, -102); });
      shape(x, '#fff', null, 0, c => { c.moveTo(-8, -101.4); c.quadraticCurveTo(0, -99.6, 8, -101.4); c.lineTo(6, -98); c.lineTo(-6, -98); });
    }
    if (m) {
      [-1, 1].forEach(s => { const bx = s * 38, by = -143; [-1, 1].forEach(d => shape(x, P.bow, '#b01858', 1.6, poly([[bx, by], [bx + d * 11, by - 8], [bx + d * 11, by + 8]]))); shape(x, '#ffd1e4', null, 0, oval(bx, by, 3.4, 3.4)); });
    } else if (P.crown) {   // a flower crown
      for (let i = -3; i <= 3; i++) { const fx = i * 10.5, fy = -152 + i * i * 1.7, col = ['#ff7fb5', '#ffffff', '#b79bff'][(i + 3) % 3]; for (let k = 0; k < 5; k++) { const q = k / 5 * TAU; shape(x, col, 'rgba(90,40,90,.35)', 1, oval(fx + Math.cos(q) * 4.4, fy + Math.sin(q) * 4.4, 3.4, 3.4)); } shape(x, '#ffd54f', null, 0, oval(fx, fy, 2.6, 2.6)); }
    } else {   // gold headband with little coins, as worn with Omani dress
      shape(x, null, '#f0c24b', 4.5, c => { c.moveTo(-34, -140); c.quadraticCurveTo(0, -164, 34, -140); });
      if (!o.back) for (let i = -2; i <= 2; i++) shape(x, '#ffdc63', '#a86a06', 1, oval(i * 11, -146 + Math.abs(i) * 2.6, 3.6, 3.6));
    }
  }

  /* ─── the cars ─── wheels at y = 0, about 150 units wide */
  const CAR_SHAPES = {
    hatch: { hw: 64, belt: -58, roof: -116, cb: 54, ct: 43, head: 0.5 },
    sedan: { hw: 70, belt: -56, roof: -110, cb: 57, ct: 44, head: 0.47 },
    pickup: { hw: 73, belt: -68, roof: -126, cb: 57, ct: 48, head: 0.5 },
    suv: { hw: 73, belt: -72, roof: -132, cb: 64, ct: 56, head: 0.52 },
    sport: { hw: 78, belt: -50, roof: -98, cb: 58, ct: 42, head: 0.42 }
  };
  const CARS = {
    mini: { type: 'hatch', c: '#ff5fa2', d: '#b81e63', roof: '#fff3f8', band: '#ffffff', top: 1 },
    taxi: { type: 'sedan', c: '#ffffff', d: '#b9c0cc', roof: '#ff8a1f', band: '#ff8a1f', top: 1.02 },
    pickup: { type: 'pickup', c: '#f3e3bd', d: '#b89a5c', roof: '#f3e3bd', band: '#a8231f', top: 1.04 },
    jeep: { type: 'suv', c: '#3f8f5b', d: '#1d5433', roof: '#fff3d6', band: '#fff3d6', top: 1.06 },
    oman: { type: 'sedan', c: '#d3122a', d: '#7d0a18', roof: '#ffffff', band: '#0b8a3e', top: 1.08 },
    sport: { type: 'sport', c: '#1593ff', d: '#084a94', roof: '#0b2550', band: '#ffffff', top: 1.11 },
    royal: { type: 'suv', c: '#4c1d95', d: '#260a55', roof: '#f0c24b', band: '#f0c24b', top: 1.13 },
    gold: { type: 'sport', c: '#fbbf24', d: '#a15c07', roof: '#3b0764', band: '#e11d48', top: 1.17 },
    grey: { type: 'sedan', c: '#9aa5b8', d: '#5a6578', roof: '#9aa5b8', band: '#77839a', top: 1 },
    blue: { type: 'hatch', c: '#4a7fd0', d: '#264a86', roof: '#4a7fd0', band: '#3767b3', top: 1 },
    r1: { type: 'hatch', c: '#ff8a1f', d: '#a84d06', roof: '#fff3d6', band: '#fff3d6', top: 1 },
    r2: { type: 'sport', c: '#4f6bff', d: '#22309c', roof: '#101a5c', band: '#ffd54f', top: 1 },
    r3: { type: 'suv', c: '#17b890', d: '#0a6a52', roof: '#0a6a52', band: '#ffffff', top: 1 },
    boss: { type: 'suv', c: '#2b2140', d: '#120b1f', roof: '#c8102e', band: '#c8102e', top: 1 },
    truck: { type: 'pickup', c: '#f6f6f2', d: '#a9aca6', roof: '#f6f6f2', band: '#2f7d3b', top: 1 }
  };
  function drawCar(x, key, o) {
    o = o || {};
    const C = CARS[key] || CARS.mini, B = CAR_SHAPES[C.type], front = !!o.front, line = '#1b1f33', st = o.steer || 0, h = B.belt;
    // wheels
    [-1, 1].forEach(s => {
      shape(x, '#191b26', '#05060c', 2, boxPath(s * (B.hw - 15) - 14 + st * (front ? 5 : 2), -31, 28, 32, 7));
      for (let i = 0; i < 3; i++) shape(x, null, '#3b3f52', 2, c => { const y = -26 + ((i * 10 + (o.roll || 0)) % 30); c.moveTo(s * (B.hw - 15) - 9, y); c.lineTo(s * (B.hw - 15) + 9, y); });
    });
    if (C.type === 'sport' && !front) {   // spoiler
      [-1, 1].forEach(s => shape(x, C.d, line, 2, boxPath(s * 48 - 4, h - 17, 8, 20, 2)));
      shape(x, C.c, line, 2.5, boxPath(-74, h - 25, 148, 11, 5));
    }
    // cabin and window
    const cab = k => c => { c.moveTo(-B.cb + k, h + 4); c.lineTo(-B.ct + k * 0.6, B.roof + 7 + k * 0.8); c.quadraticCurveTo(-B.ct + k * 0.6, B.roof + k * 0.8, -B.ct + 8 + k * 0.6, B.roof + k * 0.8); c.lineTo(B.ct - 8 - k * 0.6, B.roof + k * 0.8); c.quadraticCurveTo(B.ct - k * 0.6, B.roof + k * 0.8, B.ct - k * 0.6, B.roof + 7 + k * 0.8); c.lineTo(B.cb - k, h + 4); c.closePath(); };
    shape(x, C.roof, line, 3, cab(0));
    x.save(); x.beginPath(); cab(7)(x); x.clip();
    x.fillStyle = front ? '#a9e4ff' : '#7fc3e6'; x.fillRect(-90, B.roof - 4, 180, 100);
    if (!o.empty) {
      const k = B.head, dx = B.ct * 0.5;
      [['maram', -1], ['sheikha', 1]].forEach(([w, s]) => {
        const side = front ? -s : s;
        x.save(); x.translate(side * dx, h + 4 + 84 * k + Math.sin((o.t || 0) * 9 + s) * 0.8); x.scale(k, k);
        if (front) shape(x, GIRLS[w].dress, null, 0, c => { c.moveTo(-46, -40); c.quadraticCurveTo(-44, -84, -12, -90); c.lineTo(12, -90); c.quadraticCurveTo(44, -84, 46, -40); });
        drawGirl(x, w, { back: !front, look: st, sway: -st });
        x.restore();
      });
    } else { x.fillStyle = '#20304a'; [-1, 1].forEach(s => circle(x, s * B.ct * 0.5, h - 10, 12)); }
    x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.moveTo(-B.ct + 4, B.roof); x.lineTo(-B.ct + 22, B.roof); x.lineTo(-B.cb + 6, h + 4); x.lineTo(-B.cb - 12, h + 4); x.fill();
    x.restore();
    shape(x, null, line, 2.2, cab(7));
    // extras on the roof
    if (key === 'taxi') { shape(x, '#ffd54f', line, 2, boxPath(-21, B.roof - 14, 42, 14, 4)); x.fillStyle = '#1b1f33'; x.font = '900 10px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TAXI', 0, B.roof - 6.6); }
    if (key === 'jeep') { shape(x, '#8a5a2b', line, 2, boxPath(-34, B.roof - 17, 40, 13, 3)); shape(x, '#c8102e', line, 2, boxPath(8, B.roof - 15, 26, 11, 5)); shape(x, null, line, 3, c => { c.moveTo(-46, B.roof - 3); c.lineTo(46, B.roof - 3); }); }
    if (key === 'oman') { x.fillStyle = '#6b7280'; x.fillRect(-1, B.roof - 33, 2.4, 34); [['#fff', 0], ['#c8102e', 6], ['#009639', 12]].forEach(([c, y]) => { x.fillStyle = c; x.fillRect(1.4, B.roof - 33 + y, 28, 6.2); }); x.fillStyle = '#c8102e'; x.fillRect(1.4, B.roof - 33, 7, 18.2); }
    if (key === 'royal') shape(x, '#fbbf24', '#8a5a10', 2, poly([[-17, B.roof], [-20, B.roof - 18], [-9, B.roof - 10], [0, B.roof - 23], [9, B.roof - 10], [20, B.roof - 18], [17, B.roof]]));
    // body
    shape(x, C.c, line, 3, c => { c.moveTo(-B.hw + 9, h); c.lineTo(B.hw - 9, h); c.quadraticCurveTo(B.hw, h + 2, B.hw, h + 14); c.lineTo(B.hw, -22); c.quadraticCurveTo(B.hw, -13, B.hw - 10, -13); c.lineTo(-B.hw + 10, -13); c.quadraticCurveTo(-B.hw, -13, -B.hw, -22); c.lineTo(-B.hw, h + 14); c.quadraticCurveTo(-B.hw, h + 2, -B.hw + 9, h); });
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(-B.hw + 12, h + 4, B.hw * 2 - 24, 3.5);
    x.fillStyle = C.band; x.fillRect(-B.hw + 1.5, h + 17, B.hw * 2 - 3, 6);
    shape(x, C.d, line, 2.4, boxPath(-B.hw - 2, -25, B.hw * 2 + 4, 13, 5));
    // lights
    [-1, 1].forEach(s => {
      const lx = s * (B.hw - 16);
      if (front) { shape(x, '#fff7cf', line, 2.4, oval(lx, h + 20, 11, 9)); shape(x, '#ffffff', null, 0, oval(lx - 2, h + 17, 4, 3)); }
      else { shape(x, o.brake ? '#ff5a5a' : '#c3122c', line, 2.2, boxPath(lx - 11, h + 12, 22, 14, 4)); shape(x, 'rgba(255,255,255,.55)', null, 0, oval(lx - 3, h + 16, 4, 2)); }
    });
    if (front) { shape(x, '#222a44', line, 2, boxPath(-25, h + 12, 50, 15, 5)); for (let i = -2; i <= 2; i++) { x.fillStyle = '#c9d3e6'; x.fillRect(i * 9 - 1, h + 14, 2, 11); } }
    else if (C.type === 'suv') { shape(x, '#191b26', '#05060c', 2, oval(0, h + 24, 19, 19)); shape(x, C.band, line, 2, oval(0, h + 24, 11, 11)); }
    // Omani number plate
    shape(x, '#ffd43b', line, 1.6, boxPath(-25, -29, 50, 15, 2.5));
    x.fillStyle = '#1b1f33'; x.font = '800 9px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('OMAN 24', 0, -21, 43);
  }
  const carPic = charPic('c', 400, (x, k) => { x.translate(200, 370); x.scale(2.35, 2.35); drawCar(x, k, { front: true }); });
  SONGS.world = { bpm: 104, bass: [48,0,0,55,0,0,52,0, 53,0,0,60,0,0,57,0, 45,0,0,52,0,0,48,0, 55,0,0,50,0,0,55,0], lead: [72,0,76,0,79,0,76,0, 77,0,81,0,79,0,0,0, 76,0,72,0,69,0,72,0, 74,0,79,0,74,0,0,0] };
  FACES.world = face('w', x => { x.translate(0, 6); x.scale(0.76, 0.76); [['malak', 26, -28], ['mayya', -27, -24]].forEach(([w, a, b]) => { x.save(); x.translate(a, b); shape(x, GIRLS[w].dress, 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-56, -20); c.quadraticCurveTo(-46, -84, -12, -90); c.lineTo(12, -90); c.quadraticCurveTo(46, -84, 56, -20); }); drawGirl(x, w); x.restore(); }); });
  FACES.race = face('g', x => {
    x.translate(0, 6); x.scale(0.76, 0.76);
    [['sheikha', 25, -30], ['maram', -27, -24]].forEach(([w, a, b]) => {
      x.save(); x.translate(a, b);
      shape(x, GIRLS[w].dress, 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-56, -20); c.quadraticCurveTo(-46, -84, -12, -90); c.lineTo(12, -90); c.quadraticCurveTo(46, -84, 56, -20); });
      drawGirl(x, w); x.restore();
    });
  });

  /* ─── things beside and on the road ───
     [width, height, sharpness, picture] with the ground at (0,0) */
  const artAt = (k, s) => x => { x.scale(s, s); x.translate(0, -44); ART[k](x); };
  function camel(x) {
    const C = '#c99657', D = '#7d5527';
    [[-36, 0], [-24, 4], [30, 0], [42, 4]].forEach(([a, b], i) => shape(x, i % 2 ? '#a87840' : C, D, 2.5, poly([[a - 6, -70], [a + 6, -70], [a + 4 + b, 0], [a - 4 + b, 0]])));
    shape(x, C, D, 3.5, c => { c.moveTo(-52, -92); c.quadraticCurveTo(-34, -108, -18, -112); c.quadraticCurveTo(0, -152, 18, -112); c.quadraticCurveTo(38, -108, 50, -96); c.quadraticCurveTo(66, -98, 68, -128); c.quadraticCurveTo(68, -150, 78, -154); c.lineTo(98, -146); c.quadraticCurveTo(104, -138, 92, -134); c.lineTo(84, -134); c.quadraticCurveTo(84, -76, 48, -64); c.quadraticCurveTo(0, -52, -46, -64); c.quadraticCurveTo(-60, -74, -52, -92); });
    shape(x, null, D, 4, c => { c.moveTo(-54, -86); c.quadraticCurveTo(-66, -72, -60, -52); });
    shape(x, '#a8231f', '#5f0f0d', 2.5, c => { c.moveTo(-26, -112); c.quadraticCurveTo(0, -156, 26, -112); c.lineTo(24, -76); c.lineTo(-24, -76); c.closePath(); });
    for (let i = -1; i <= 1; i++) shape(x, i ? '#fff3d6' : '#1f7a45', null, 0, poly([[i * 14 - 7, -94], [i * 14, -102], [i * 14 + 7, -94], [i * 14, -86]]));
    x.fillStyle = '#22140a'; circle(x, 82, -146, 2.6);
  }
  function tower(x) {   // round watchtower with the flag
    shape(x, '#d6aa70', '#8a6233', 3, poly([[-62, 0], [-48, -190], [48, -190], [62, 0]]));
    shape(x, 'rgba(90,50,15,.17)', null, 0, poly([[18, 0], [14, -190], [48, -190], [62, 0]]));
    for (let i = 0; i < 6; i++) shape(x, '#d6aa70', '#8a6233', 2.5, boxPath(-54 + i * 18.4, -212, 14, 25, 4));
    [-22, 16].forEach(a => shape(x, '#4a3018', null, 0, boxPath(a, -150, 12, 26, 5)));
    shape(x, '#6d3f17', '#4a2a0e', 3, c => { c.moveTo(-17, 0); c.lineTo(-17, -36); c.arc(0, -36, 17, Math.PI, 0); c.lineTo(17, 0); });
    x.fillStyle = '#6b7280'; x.fillRect(-2, -300, 4, 92);
    [['#fff', 0], ['#c8102e', 14], ['#009639', 28]].forEach(([c, y]) => { x.fillStyle = c; x.fillRect(2, -299 + y, 70, 14.4); });
    x.fillStyle = '#c8102e'; x.fillRect(2, -299, 18, 42);
  }
  function whiteHouse(col, wood, floors) {
    return x => {
      const H = 95 * floors + 25;
      shape(x, col, '#a79a83', 3, boxPath(-104, -H, 208, H + 4, 3));
      x.fillStyle = 'rgba(70,60,90,.1)'; x.fillRect(48, -H, 55, H);
      for (let i = 0; i < 9; i++) shape(x, col, '#a79a83', 2, boxPath(-103 + i * 23.2, -H - 17, 15, 20, 5));
      for (let f = 0; f < floors; f++) {
        const y = -H + 34 + f * 95, last = f === floors - 1;
        [-66, 0, 66].forEach((a, i) => {
          if (last && i === 1) { shape(x, wood, '#3f230d', 3, c => { c.moveTo(-20, 0); c.lineTo(-20, -48); c.arc(0, -48, 20, Math.PI, 0); c.lineTo(20, 0); }); return; }
          shape(x, '#2f6f86', '#6b5a3c', 3, c => { c.moveTo(a - 14, y + 42); c.lineTo(a - 14, y + 14); c.arc(a, y + 14, 14, Math.PI, 0); c.lineTo(a + 14, y + 42); c.closePath(); });
        });
        if (!last) { shape(x, wood, '#3f230d', 3, boxPath(-94, y + 40, 188, 24, 2)); for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(255,240,210,.45)'; x.fillRect(-88 + i * 15.6, y + 44, 5, 16); } }
      }
    };
  }
  const stall = (a, b, goods) => x => {
    [-1, 1].forEach(s => { x.fillStyle = '#6d3f17'; x.fillRect(s * 76 - 4, -130, 8, 130); });
    shape(x, '#8a5a2b', '#4a2a0e', 3, boxPath(-80, -54, 160, 54, 4));
    for (let i = 0; i < 7; i++) goods(x, -63 + i * 21, -58);
    for (let i = 0; i < 8; i++) shape(x, i % 2 ? a : b, 'rgba(60,30,10,.35)', 1.5, c => { const l = -92 + i * 23; c.moveTo(l * 0.86, -166); c.lineTo((l + 23) * 0.86, -166); c.lineTo(l + 23, -124); c.arc(l + 11.5, -124, 11.5, 0, Math.PI); c.closePath(); });
  };
  function coco(x) {   // Salalah's coconut palm
    const top = -285;
    shape(x, '#93734d', '#5c4527', 3, c => { c.moveTo(-14, 0); c.quadraticCurveTo(-16, -150, 18, top); c.lineTo(30, top + 4); c.quadraticCurveTo(4, -150, 14, 0); c.closePath(); });
    for (let i = 1; i < 9; i++) shape(x, null, '#6b5130', 2.5, c => { const y = -i * 30, m = 13 * Math.pow(i / 9.5, 2) * 2 - 6; c.moveTo(m - 7, y); c.lineTo(m + 12, y - 3); });
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.95 + i / 9 * 1.1), L = 112, ex = 24 + Math.cos(a) * L, ey = top + Math.sin(a) * L * 0.6 + 46 * Math.abs(Math.cos(a));
      shape(x, i % 2 ? '#1f7d3a' : '#36a24f', '#14592a', 1.5, c => { c.moveTo(24, top); c.quadraticCurveTo(24 + Math.cos(a) * L * 0.5, top + Math.sin(a) * L * 0.8 - 22, ex, ey); c.quadraticCurveTo(24 + Math.cos(a) * L * 0.45, top + Math.sin(a) * L * 0.42 + 8, 24, top); });
    }
    [[12, 12], [32, 16], [22, 24]].forEach(([a, b]) => shape(x, '#5c8f2f', '#355a16', 2, oval(a, top + b, 10, 12)));
  }
  function goat(x) {
    [-18, -8, 14, 24].forEach(a => { x.fillStyle = '#4a3a30'; x.fillRect(a, -26, 6, 26); });
    shape(x, '#f4ede2', '#7a6a58', 3, oval(2, -40, 34, 20)); shape(x, '#8a5a3a', null, 0, oval(-10, -44, 14, 10));
    shape(x, '#f4ede2', '#7a6a58', 3, oval(38, -62, 14, 11, 0.4)); shape(x, null, '#6b5a48', 4, c => { c.moveTo(32, -72); c.quadraticCurveTo(24, -88, 14, -84); });
    shape(x, '#8a5a3a', null, 0, oval(28, -58, 8, 4, 0.6)); x.fillStyle = '#1c130c'; circle(x, 42, -64, 2.4);
    shape(x, '#e8dccb', null, 0, poly([[42, -52], [50, -53], [45, -40]]));
  }
  function cow(x) {   // the cows of Dhofar wander over the road
    [-40, -28, 24, 36].forEach(a => { x.fillStyle = '#5a3a24'; x.fillRect(a, -34, 9, 34); });
    shape(x, '#8f5a34', '#4b2c16', 3.5, boxPath(-52, -86, 104, 56, 22)); shape(x, '#fff3e2', null, 0, oval(-16, -62, 17, 13)); shape(x, '#fff3e2', null, 0, oval(22, -72, 11, 8));
    shape(x, '#8f5a34', '#4b2c16', 3.5, oval(62, -86, 20, 17)); shape(x, '#f0bfa0', '#4b2c16', 2, oval(74, -79, 10, 8));
    [-1, 1].forEach(s => shape(x, null, '#efe2c8', 5, c => { c.moveTo(58 + s * 8, -101); c.quadraticCurveTo(58 + s * 17, -108, 58 + s * 15, -118); }));
    x.fillStyle = '#1c0f06'; circle(x, 64, -91, 3); shape(x, null, '#4b2c16', 4, c => { c.moveTo(-52, -74); c.quadraticCurveTo(-68, -60, -62, -36); });
  }
  const roadSign = txt => x => {
    x.fillStyle = '#7c8594'; x.fillRect(-52, -110, 7, 110); x.fillRect(45, -110, 7, 110);
    shape(x, '#0b7a3b', '#ffffff', 5, boxPath(-86, -190, 172, 92, 10));
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = "700 36px 'IBM Plex Sans Arabic',system-ui,sans-serif"; x.fillText(txt, 0, -154);
    x.font = '800 24px Inter,system-ui,sans-serif'; x.fillText('⬆', 0, -118);
  };
  const PROPS = {
    camel: [220, 170, 1.4, camel],
    tower: [190, 306, 1.2, tower],
    tent: [330, 150, 1, x => {
      shape(x, '#3b2a22', '#1c120d', 3, c => { c.moveTo(-158, 0); c.lineTo(-108, -78); c.quadraticCurveTo(-70, -84, -50, -118); c.quadraticCurveTo(-20, -92, 0, -92); c.quadraticCurveTo(24, -92, 54, -120); c.quadraticCurveTo(72, -84, 110, -78); c.lineTo(158, 0); c.closePath(); });
      shape(x, '#120b08', null, 0, poly([[-64, 0], [-52, -66], [52, -66], [64, 0]])); shape(x, '#a8231f', null, 0, poly([[-64, 0], [64, 0], [58, -14], [-58, -14]]));
      [-1, 1].forEach(s => { shape(x, null, '#fff3d6', 4, c => { c.moveTo(s * 72, -78); c.lineTo(s * 92, -4); }); shape(x, null, '#c8102e', 5, c => { c.moveTo(s * 86, -76); c.lineTo(s * 112, -4); }); });
      shape(x, '#c9962e', '#6e4a10', 2, oval(0, -14, 9, 12));
    }],
    ghaf: [230, 220, 1, x => {
      shape(x, null, '#6b4a2b', 15, c => { c.moveTo(-4, 0); c.quadraticCurveTo(8, -60, -6, -110); c.moveTo(2, -72); c.quadraticCurveTo(28, -98, 46, -122); });
      [[-52, -128, 42], [0, -152, 50], [54, -134, 40], [-22, -112, 34], [30, -112, 32]].forEach(([a, b, r], i) => { x.fillStyle = i % 2 ? '#7d9447' : '#667f39'; x.beginPath(); x.ellipse(a, b, r, r * 0.68, 0, 0, TAU); x.fill(); });
      [[-40, -140, 18], [14, -168, 20]].forEach(([a, b, r]) => shape(x, 'rgba(230,240,160,.3)', null, 0, oval(a, b, r, r * 0.5)));
    }],
    dune: [440, 120, 0.8, x => {
      shape(x, '#f0c983', null, 0, c => { c.moveTo(-216, 0); c.quadraticCurveTo(-90, -12, -10, -112); c.quadraticCurveTo(60, -30, 216, 0); });
      shape(x, '#d29f58', null, 0, c => { c.moveTo(-10, -112); c.quadraticCurveTo(-24, -48, 26, 0); c.lineTo(216, 0); c.quadraticCurveTo(60, -30, -10, -112); });
      [-150, -120].forEach(a => [-1, 0, 1].forEach(k => shape(x, null, '#8d9a4a', 4, c => { c.moveTo(a, 0); c.quadraticCurveTo(a + k * 5, -18, a + k * 14, -28); })));
    }],
    date: [230, 280, 1, x => palm(x, 0, 0, 215, 14)],
    h1: [226, 250, 1.1, whiteHouse('#fffaf0', '#7a4a22', 2)], h2: [226, 345, 1.1, whiteHouse('#f7ecd6', '#8b5a2e', 3)], h3: [226, 250, 1.1, whiteHouse('#e9f3f6', '#2b6d7c', 2)],
    lamp: [96, 260, 1.2, x => {
      x.fillStyle = '#23483f'; x.fillRect(-4, -220, 8, 220); shape(x, '#23483f', null, 0, boxPath(-12, -22, 24, 22, 4)); shape(x, null, '#23483f', 5, c => { c.moveTo(-32, -196); c.quadraticCurveTo(0, -222, 32, -196); });
      [-32, 32].forEach(a => { shape(x, '#ffe9a6', '#23483f', 3, poly([[a - 10, -190], [a + 10, -190], [a + 6, -164], [a - 6, -164]])); shape(x, '#e0b84a', null, 0, poly([[a - 13, -190], [a, -206], [a + 13, -190]])); });
      shape(x, '#e0b84a', null, 0, oval(0, -228, 8, 10));
    }],
    riyam: [330, 400, 1, x => {   // the giant incense burner above the corniche
      shape(x, '#a07452', '#6b4a30', 3, poly([[-160, 0], [-118, -78], [-58, -108], [62, -112], [120, -66], [160, 0]])); shape(x, '#8a6042', null, 0, poly([[0, 0], [62, -112], [120, -66], [160, 0]]));
      shape(x, '#ffffff', '#b8b09c', 3, poly([[-44, -104], [44, -104], [24, -190], [-24, -190]])); shape(x, '#ffffff', '#b8b09c', 3, c => { c.moveTo(-62, -262); c.quadraticCurveTo(-56, -186, 0, -184); c.quadraticCurveTo(56, -186, 62, -262); c.closePath(); });
      for (let i = -2; i <= 2; i++) shape(x, '#7fb8c4', null, 0, boxPath(i * 21 - 5, -250, 10, 32, 5));
      shape(x, '#fff', '#b8b09c', 3, c => { c.moveTo(-58, -264); c.quadraticCurveTo(-40, -330, 0, -340); c.quadraticCurveTo(40, -330, 58, -264); c.closePath(); }); shape(x, '#e0b84a', null, 0, oval(0, -350, 7, 12));
    }],
    souq: [206, 180, 1.2, stall('#c8102e', '#fff7e6', (x, a, b) => shape(x, ['#e8a13a', '#5b230b', '#2f7d3b', '#c8102e'][Math.abs(Math.round(a / 21)) % 4], null, 0, c => { c.moveTo(a - 12, b + 6); c.quadraticCurveTo(a, b - 20, a + 12, b + 6); }))],
    dhow: [250, 250, 1, x => { x.translate(0, -90); x.scale(2.4, 2.4); ART['art:dhow'](x); }],
    coco: [270, 400, 1, coco],
    fruit: [206, 180, 1.2, stall('#d9b36a', '#b98c45', (x, a, b) => { shape(x, Math.round(a / 21) % 2 ? '#6fa53a' : '#f2b632', 'rgba(50,60,10,.5)', 1.5, oval(a, b - 5, 10, 11)); })],
    banana: [190, 190, 1, x => {
      shape(x, null, '#6f8a3a', 16, c => { c.moveTo(0, 0); c.lineTo(0, -84); });
      [-1.25, -0.7, -0.2, 0.35, 0.85, 1.3].forEach((a, i) => { x.save(); x.translate(0, -80); x.rotate(a); shape(x, i % 2 ? '#3fae55' : '#2a8c43', '#1c6630', 2, c => { c.moveTo(0, 6); c.quadraticCurveTo(-26, -50, 0, -100); c.quadraticCurveTo(26, -50, 0, 6); }); shape(x, null, '#8fdc8f', 2, c => { c.moveTo(0, 0); c.lineTo(0, -90); }); x.restore(); });
    }],
    fall: [360, 270, 0.9, x => {   // a khareef waterfall
      shape(x, '#3b8f4d', '#24632f', 3, c => { c.moveTo(-176, 0); c.quadraticCurveTo(-160, -150, -78, -214); c.quadraticCurveTo(0, -260, 84, -210); c.quadraticCurveTo(160, -140, 176, 0); });
      shape(x, '#8c7a5e', null, 0, poly([[-52, 0], [-40, -196], [46, -196], [60, 0]])); shape(x, '#d9f4ff', null, 0, poly([[-34, 0], [-26, -198], [32, -198], [42, 0]]));
      [-18, 0, 18].forEach(a => shape(x, null, '#ffffff', 5, c => { c.moveTo(a, -190); c.lineTo(a * 1.2, -10); })); shape(x, 'rgba(255,255,255,.75)', null, 0, oval(2, -8, 62, 14));
    }],
    bush: [170, 90, 1, x => { [[-44, -26, 34], [2, -38, 42], [46, -26, 32]].forEach(([a, b, r], i) => { x.fillStyle = i % 2 ? '#3da652' : '#2c8741'; circle(x, a, b, r * 0.9); }); [[-30, -44], [14, -60], [50, -36], [-4, -26]].forEach(([a, b], i) => { x.fillStyle = i % 2 ? '#fff' : '#ff7fb0'; circle(x, a, b, 5); }); x.fillStyle = '#2c8741'; x.fillRect(-72, -14, 146, 14); }],
    sign0: [184, 200, 1.2, roadSign('بدية')], sign1: [184, 200, 1.2, roadSign('مطرح')], sign2: [184, 200, 1.2, roadSign('صلالة')],
    gate: [780, 400, 1, x => {   // the finish arch
      [-1, 1].forEach(s => { shape(x, '#f7f1e3', '#8a6233', 4, boxPath(s * 345 - 28, -300, 56, 300, 6)); shape(x, '#e0b84a', '#8a5a10', 3, c => { c.moveTo(s * 345 - 32, -300); c.quadraticCurveTo(s * 345 - 32, -350, s * 345, -372); c.quadraticCurveTo(s * 345 + 32, -350, s * 345 + 32, -300); c.closePath(); }); for (let i = 0; i < 5; i++) shape(x, i % 2 ? '#1f7a45' : '#c8102e', null, 0, poly([[s * 345 - 15, -50 - i * 52], [s * 345, -72 - i * 52], [s * 345 + 15, -50 - i * 52], [s * 345, -28 - i * 52]])); });
      x.fillStyle = '#0a0e28'; x.fillRect(-318, -300, 636, 92);
      for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#14182c'; x.fillRect(-318 + i * 19.9, -208 + j * 17, 20, 17); }
      x.fillStyle = '#ffd84d'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = "400 70px 'Lalezar','IBM Plex Sans Arabic',system-ui,sans-serif"; x.fillText('النهاية', 0, -254);
      shape(x, null, '#f0c24b', 6, c => c.rect(-318, -300, 636, 92));
    }],
    // on the road
    rock: [130, 110, 1.6, artAt('art:rock', 1.25)], pots: [130, 122, 1.6, artAt('art:pots', 1.25)], dates: [130, 118, 1.6, artAt('art:dates', 1.25)], chest: [130, 110, 1.6, artAt('art:chest', 1.2)],
    shrub: [150, 90, 1.6, x => {   // dry desert bush
      for (let i = 0; i < 15; i++) { const a = Math.PI * (1.06 + i / 14 * 0.88), L = 58 + (i * 37 % 17); shape(x, null, i % 3 ? '#8a7a3a' : '#6b5a28', 5, c => { c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a) * L * 0.4, Math.sin(a) * L * 0.8, Math.cos(a) * L, Math.sin(a) * L); }); shape(x, i % 2 ? '#a8a24e' : '#8b9440', null, 0, oval(Math.cos(a) * L, Math.sin(a) * L, 9, 7)); }
      shape(x, '#d9ab63', null, 0, oval(0, 0, 46, 7));
    }],
    log: [170, 80, 1.6, x => { shape(x, '#8a5a30', '#4a2c12', 3.5, boxPath(-74, -48, 140, 44, 20)); shape(x, null, '#6b421f', 3, c => { c.moveTo(-50, -34); c.lineTo(30, -34); c.moveTo(-34, -20); c.lineTo(38, -20); }); shape(x, '#d8a866', '#4a2c12', 3.5, oval(58, -26, 17, 22)); shape(x, null, '#8a5a30', 2.5, oval(58, -26, 9, 12)); shape(x, null, '#6b421f', 9, c => { c.moveTo(-20, -46); c.lineTo(-34, -70); }); }],
    kick: [240, 80, 1.4, x => {   // a little dune to jump from
      shape(x, '#f7d690', '#b98a45', 3, c => { c.moveTo(-116, 0); c.quadraticCurveTo(-88, -56, -62, -62); c.lineTo(62, -62); c.quadraticCurveTo(88, -56, 116, 0); c.closePath(); });
      shape(x, '#ffeab8', null, 0, c => { c.moveTo(-66, -60); c.lineTo(66, -60); c.quadraticCurveTo(76, -56, 82, -50); c.lineTo(-82, -50); c.quadraticCurveTo(-76, -56, -66, -60); });
      [-1, 0, 1].forEach(i => shape(x, '#c8102e', null, 0, poly([[i * 48 - 17, -10], [i * 48, -40], [i * 48 + 17, -10], [i * 48, -20]])));
    }],
    lap: [780, 330, 0.8, x => {   // the arch between two laps
      [-1, 1].forEach(s => shape(x, '#1f7a45', '#0c3f22', 4, boxPath(s * 345 - 18, -300, 36, 300, 6)));
      shape(x, '#0b8a3e', '#f0c24b', 7, boxPath(-350, -320, 700, 84, 14));
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = "400 62px 'Lalezar','IBM Plex Sans Arabic',system-ui,sans-serif"; x.fillText('⏱️ لفة جديدة ⏱️', 0, -276);
    }],
    pad: [200, 40, 1.4, x => {   // drive over it for a burst of speed
      shape(x, '#00d5ff', '#ffffff', 4, poly([[-92, 0], [-62, -30], [62, -30], [92, 0]]));
      [-1, 0, 1].forEach(i => shape(x, '#fff36b', null, 0, poly([[i * 44 - 17, -5], [i * 41, -26], [i * 44 + 17, -5], [i * 42, -12]])));
    }],
    flag: [70, 130, 1.6, x => { x.fillStyle = '#7a4a22'; x.fillRect(-3, -122, 6, 122); shape(x, '#c8102e', '#7d0a18', 2, poly([[3, -120], [34, -106], [3, -90]])); shape(x, '#f0cb88', null, 0, oval(0, 0, 14, 4)); }],
    cone: [90, 104, 1.6, x => { shape(x, '#e85d1a', '#7e2b06', 3, boxPath(-36, -12, 72, 12, 4)); shape(x, '#ff7a2b', '#7e2b06', 3, poly([[-25, -12], [-6, -96], [6, -96], [25, -12]])); shape(x, '#fff', null, 0, poly([[-18.5, -40], [-13.5, -62], [13.5, -62], [18.5, -40]])); }],
    goat: [130, 100, 1.6, goat], cow: [180, 126, 1.5, cow],
    sand: [210, 46, 1.3, x => { shape(x, '#e9bf78', '#b98a45', 2.5, c => { c.moveTo(-100, 0); c.quadraticCurveTo(-50, -20, -14, -40); c.quadraticCurveTo(40, -22, 100, 0); }); shape(x, null, '#cf9d57', 3, c => { c.moveTo(-52, -9); c.quadraticCurveTo(-10, -20, 30, -9); }); }],
    puddle: [210, 34, 1.3, x => { shape(x, '#8ecbe6', '#5a9dbb', 2.5, oval(0, -15, 98, 13)); shape(x, 'rgba(255,255,255,.7)', null, 0, oval(-28, -18, 28, 3)); }]
  };
  ['grey', 'blue', 'truck', 'taxi', 'jeep', 'pickup', 'r1', 'r2', 'r3', 'boss'].forEach(k => { PROPS['car:' + k] = [170, 140, 1.5, x => drawCar(x, k, { empty: true })]; });
  const propPics = {};
  function propPic(k) {
    if (propPics[k]) return propPics[k];
    const [w, h, q, paint] = PROPS[k], c = document.createElement('canvas');
    c.width = Math.ceil(w * q); c.height = Math.ceil((h + 8) * q);
    const x = c.getContext('2d'); x.scale(q, q); x.translate(w / 2, h + 2); paint(x);
    return (propPics[k] = { c, w, h: h + 8, low: 6 });
  }

  /* ─── the three roads ─── */
  const ROADS = [
    { ar: 'رمال الشرقية', sky: ['#3fa9ea', '#ffe7bd'], haze: '#f8dba6', g: ['#ecc380', '#e4b76f'], dirt: true, edge: ['#f8dda6', '#f3d294'], tar: ['#d6a262', '#d6a262'], dust: ['#f3d49a', '#dcae66'],
      left: ['dune', 'date', 'camel', 'tent', 'dune', 'ghaf', 'tower', 'ghaf', 'camel'], right: ['ghaf', 'dune', 'tent', 'camel', 'date', 'dune', 'camel', 'ghaf', 'tower'],
      hard: ['rock', 'shrub', 'dates', 'rock', 'log'], cars: ['truck', 'jeep', 'pickup'], soft: 'sand', walk: ['camel', 'camel', 'goat'] },
    { ar: 'كورنيش مطرح', sky: ['#2f9fe8', '#d3f2ff'], haze: '#d6eef4', g: ['#e2d3b6', '#d9c8a8'], edge: ['#1f7a45', '#fff3d6'], tar: ['#4a4f5f', '#464b5a'], dust: ['#e8dcc4', '#c9b997'], sea: ['#1f9bb5', '#2aa9c2'],
      right: ['h1', 'h2', 'souq', 'h3', 'h2', 'riyam', 'h1', 'souq', 'h3', 'date'], hard: ['pots', 'cone', 'chest', 'dates', 'pots'], soft: 'puddle', walk: ['goat'] },
    { ar: 'صلالة الخضراء', sky: ['#7fb4c4', '#e6f3ee'], haze: '#dff0e6', g: ['#4bab57', '#43a050'], edge: ['#f0c24b', '#fff7e6'], tar: ['#474d58', '#434954'], dust: ['#d6ecf5', '#a9d3e4'], rain: true,
      left: ['coco', 'bush', 'fruit', 'coco', 'fall', 'banana', 'coco', 'bush', 'banana'], right: ['bush', 'coco', 'banana', 'coco', 'bush', 'fruit', 'coco', 'fall', 'coco'],
      hard: ['cone', 'rock', 'dates', 'pots'], soft: 'puddle', walk: ['cow', 'camel', 'cow', 'goat'] }
  ];
  const ZP = 8, ZFAR = 190, SEG = 5;   // the car is 8 m in front of the camera
  const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };
  const bend = (s, r) => Math.min(1, s / 200) * 0.0017 * (Math.sin(s / 118 + r * 2) + 0.7 * Math.sin(s / 53 + r));

  // mountains, dunes and hills on the horizon: painted once per road
  function raceTile(g, i) {
    const key = i + '|' + g.W + '|' + g.H + '|' + DPR;
    g._rt = g._rt || {};
    if (g._rt[key]) return g._rt[key];
    const S = g.S, L = Math.max(g.W, 620 * S), hh = 230 * S, q = Math.min(DPR, 1.5), c = document.createElement('canvas');
    c.width = Math.ceil(L * q); c.height = Math.ceil(hh * q);
    const x = c.getContext('2d');
    const wave = (h, base, n, ph, col, rim) => { const y = a => hh - S * (base + h * (0.5 + 0.32 * Math.sin(a / L * TAU * n + ph) + 0.18 * Math.sin(a / L * TAU * (n * 2 + 1) + ph * 2))); shape(x, col, null, 0, k => { k.moveTo(0, hh); for (let a = 0; a <= L + 6; a += 6) k.lineTo(a, y(a)); k.lineTo(L + 6, hh); }); if (rim) shape(x, null, rim, 2 * S, k => { for (let a = 0; a <= L + 6; a += 6) a ? k.lineTo(a, y(a)) : k.moveTo(a, y(a)); }); return y; };
    const zig = (n, h, base, col, dark, sd) => { const w = L / n, b = hh - base * S, P = []; for (let k = 0; k <= n; k++) { const r = Math.abs(Math.sin(((k % n) + 1) * sd) * 43.7) % 1; P.push([k * w, b - h * S * (k % 2 ? 0.6 + 0.4 * r : 0.2 + 0.32 * r)]); } shape(x, col, null, 0, poly([[0, hh]].concat(P, [[L, hh]]))); P.forEach((p, k) => { if (k % 2 && P[k + 1]) shape(x, dark, null, 0, poly([p, P[k + 1], [P[k + 1][0], hh], [p[0] - w * 0.1, hh], [p[0] + w * 0.2, p[1] + h * S * 0.3]])); }); return P; };
    const at = (px, py, k, name) => { const p = propPic(name); x.drawImage(p.c, px - p.w * k / 2, py - p.h * k + p.low * k, p.w * k, p.h * k); };
    // drawn three times so that the picture joins up with itself
    [-L, 0, L].forEach(o => {
      x.setTransform(q, 0, 0, q, o * q, 0);
      if (i === 0) {
        wave(78, 46, 2, 1, '#e7b069'); const y1 = wave(58, 22, 3, 4, '#efc07a', '#fbdca4');
        for (let k = 0; k < 5; k++) at(L * 0.2 + k * 25 * S, y1(L * 0.2 + k * 25 * S) + 2, 0.115 * S, 'camel');
        at(L * 0.72, y1(L * 0.72) + 4 * S, 0.24 * S, 'tower'); [0.66, 0.79, 0.82].forEach(f => at(L * f, y1(L * f) + 4 * S, 0.24 * S, 'date'));
        wave(26, 0, 4, 2.2, '#e4b26a', '#f7d394');
      } else if (i === 1) {
        const P = zig(14, 158, 8, '#b08f78', '#96755f', 2.3); zig(18, 98, 6, '#94694a', '#7d553a', 4.1);
        const K = townKit(x, S * 0.52, hh - 104 * S, []);
        shape(x, '#8a6042', null, 0, poly([[L * 0.2 - 92 * S, hh], [L * 0.2 - 48 * S, hh - 106 * S], [L * 0.2 + 48 * S, hh - 106 * S], [L * 0.2 + 100 * S, hh]])); K.fort(L * 0.2);
        const T = townKit(x, S * 0.66, hh, []);
        [0.03, 0.1, 0.34, 0.42, 0.49, 0.56, 0.86, 0.94].forEach((f, k) => T.house(L * f, (48 + 14 * hash(k)) * S, (34 + 30 * hash(k + 9)) * S, ['#ffffff', '#f3e7d0', '#e8f1f4'][k % 3]));
        T.mosque(L * 0.7); [0.28, 0.62, 0.8].forEach(f => palm(x, L * f, hh, 62 * S, 5 * S));
      } else {
        wave(84, 60, 2, 2, '#5f9f86'); wave(66, 34, 3, 0.6, '#3f9259', '#7fc48a'); at(L * 0.4, hh - 28 * S, 0.34 * S, 'fall');
        x.fillStyle = 'rgba(240,250,248,.5)'; [[0.12, 74, 90], [0.55, 92, 120], [0.86, 70, 80]].forEach(([f, b, r]) => { x.beginPath(); x.ellipse(L * f, hh - b * S, r * S, 13 * S, 0, 0, TAU); x.fill(); });
        wave(34, 4, 4, 3, '#35a04c', '#8fdc8f'); [0.08, 0.14, 0.31, 0.58, 0.66, 0.79, 0.93].forEach((f, k) => at(L * f, hh, (0.2 + 0.07 * hash(k)) * S, 'coco'));
      }
    });
    const ks = Object.keys(g._rt); if (ks.length > 3) delete g._rt[ks[0]];
    return (g._rt[key] = { c, w: L, h: hh });
  }

  // sky, land, road and everything standing on it; `mid` is called when it is the car's turn
  function drawRoad(g, ctx, mid) {
    const { W, H, S, hor, carY, RW } = g, R = ROADS[g.road], cx = g.cx, pos = g.pos;
    const dy = carY - hor, yOf = z => hor + dy * ZP / z;
    // how far the road has bent at every step ahead
    const N = 80, off = g._off || (g._off = new Float32Array(N + 1));
    { let a = 0, b = 0; for (let i = 1; i <= N; i++) { a += bend(pos + i * SEG, g.road) * SEG; b += a * SEG; off[i] = b; } }
    const offAt = z => { const f = clamp(z / SEG, 0, N - 1), i = f | 0; return off[i] + (off[i + 1] - off[i]) * (f - i); };
    const xOf = (x, z) => cx + (x - g.cam + offAt(z)) * RW * ZP / z;

    const key = g.road + '|' + hor; if (g._sk !== key) { const s = ctx.createLinearGradient(0, 0, 0, hor); s.addColorStop(0, R.sky[0]); s.addColorStop(1, R.sky[1]); g._sg = s; g._sk = key; }
    ctx.fillStyle = g._sg; ctx.fillRect(-40, -40, W + 80, hor + 42);
    const sunX = W * 0.76 - g.bg * 0.05, sunY = hor * (0.36 + 0.7 * Math.min(1, (g.sky || 0) / 1.5));   // it sets while we race
    ctx.fillStyle = '#fff1a8';
    [[2.1, 0.18], [1.45, 0.3], [1, R.rain ? 0.55 : 1]].forEach(([r, a]) => { ctx.globalAlpha = a; circle(ctx, sunX, sunY, 26 * S * r); });
    ctx.fillStyle = R.rain ? '#e4eef0' : '#ffffff'; ctx.globalAlpha = 1;
    const span = W + 300 * S; for (const c of g.clouds) cloud(ctx, ((c.x - g.t * 14 * c.v * 6 - g.bg * c.v) % span + span) % span - 150 * S, c.y * hor * 1.5, c.s * S);
    ctx.globalAlpha = 1;
    const T = raceTile(g, g.road); for (let a = -(((g.bg % T.w) + T.w) % T.w); a < W + 40; a += T.w) if (a + T.w > -40) ctx.drawImage(T.c, a, hor - T.h + 1, T.w + 0.6, T.h);

    ctx.fillStyle = R.g[0]; ctx.fillRect(-40, hor, W + 80, H - hor + 40);
    const quad = (col, a1, a2, z1, z2) => { const y1 = Math.round(yOf(z1)), y2 = Math.round(yOf(z2)), o = 1.5; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(xOf(a1, z1), y1 + o); ctx.lineTo(xOf(a2, z1), y1 + o); ctx.lineTo(xOf(a2, z2), y2); ctx.lineTo(xOf(a1, z2), y2); ctx.fill(); };
    const zmin = ZP * dy / (H - hor + 24), first = Math.floor((pos + zmin) / SEG);
    for (let i = first + 40; i >= first; i--) if ((i >> 1) & 1) { const y2 = Math.round(yOf(Math.max(zmin, (i + 1) * SEG - pos))); ctx.fillStyle = R.g[1]; ctx.fillRect(-40, y2, W + 80, Math.round(yOf(Math.max(zmin, i * SEG - pos))) - y2); }
    for (let i = first + 74; i >= first; i--) {
      const z1 = Math.max(zmin, i * SEG - pos), z2 = (i + 1) * SEG - pos; if (z2 <= z1) continue;
      const odd = ((i >> 1) & 1), far = z1 > ZFAR;
      if (R.sea) { const y1 = Math.round(yOf(z1)), y2 = Math.round(yOf(z2)); ctx.fillStyle = R.sea[odd && !far ? 1 : 0]; ctx.beginPath(); ctx.moveTo(-60, y1); ctx.lineTo(Math.max(-60, xOf(-1.42, z1)), y1); ctx.lineTo(Math.max(-60, xOf(-1.42, z2)), y2); ctx.lineTo(-60, y2); ctx.fill(); }
      if (R.dirt) {   // off-road: a sand track with ragged banks and tyre ruts
        const y1 = Math.round(yOf(z1)) + 1.5, y2 = Math.round(yOf(z2)), i1 = z1 > i * SEG - pos ? i + (z1 - i * SEG + pos) / SEG : i;
        const rag = (k, s) => { const f = Math.floor(k), a = hash(f * 1.3 + s), b = hash((f + 1) * 1.3 + s); return a + (b - a) * (k - f); };
        const strip = (col, l1, r1, l2, r2) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(xOf(l1, z1), y1); ctx.lineTo(xOf(r1, z1), y1); ctx.lineTo(xOf(r2, z2), y2); ctx.lineTo(xOf(l2, z2), y2); ctx.fill(); };
        const L1 = 1 + 0.12 * rag(i1, 3), L2 = 1 + 0.12 * rag(i + 1, 3), R1 = 1 + 0.12 * rag(i1, 8), R2 = 1 + 0.12 * rag(i + 1, 8);
        strip(R.edge[0], -L1 - 0.09, R1 + 0.09, -L2 - 0.09, R2 + 0.09);
        strip('#b98548', -L1, R1, -L2, R2);
        strip(R.tar[0], -L1 + 0.045, R1 - 0.045, -L2 + 0.045, R2 - 0.045);
        if (!far) {
          const wob = (k, q) => 0.13 * Math.sin(k * 0.21 + q) + 0.06 * Math.sin(k * 0.53 + q * 2);
          [[-0.45, 1], [0.38, 4.4]].forEach(([x0, q]) => [-0.13, 0.13].forEach(d => {   // two cars went before us
            const a = x0 + d + wob(i1, q), b = x0 + d + wob(i + 1, q);
            strip('#c18d4f', a - 0.038, a + 0.038, b - 0.038, b + 0.038); strip('#e6bb80', a + 0.038, a + 0.052, b + 0.038, b + 0.052);
            if (z1 < 34) { ctx.fillStyle = '#a97840'; for (let k = 0; k < 6; k++) { const zm = i * SEG - pos + (k + 0.5) * SEG / 6; if (zm < zmin) continue; const f = (k + 0.5) / 6, p = ZP / zm, xm = xOf(x0 + d + lerp(wob(i, q), wob(i + 1, q), f), zm), hw = 0.03 * RW * p; ctx.fillRect(xm - hw, yOf(zm), hw * 2, Math.max(0.8, 9 * RW / 300 * p * p)); } }
          }));
          const spot = (px, zz, w, h, col) => { if (zz < zmin * 0.8) return; const p = RW * ZP / zz; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(xOf(px, zz), yOf(zz), w * p, h * p * Math.min(1, 1.3 * ZP / zz), 0, 0, TAU); ctx.fill(); };
          if (z1 < 110) {
            if (hash(i * 2.3) < 0.3) { const s = hash(i * 5.1) < 0.5 ? -1 : 1; spot(s * 1.02, z1 + 1, 0.3, 0.05, '#f3d294'); spot(s * 1.05, z1 + 1.2, 0.22, 0.03, '#fae3b2'); }   // sand blown over the track
            if (hash(i * 7.7) < 0.35) spot(hash(i * 3.3) * 1.5 - 0.75, z1 + 2, 0.13, 0.014, '#e6bb80');
          }
          if (z1 < 60) for (let k = 0; k < 3; k++) spot(hash(i * 3.1 + k * 7) * 1.8 - 0.9, z1 + k * 1.6, 0.008 + 0.012 * hash(i + k), 0.008 + 0.006 * hash(i + k), k ? '#99703f' : '#7d5a34');
        }
        continue;
      }
      quad(R.edge[far ? 1 : odd], -1.12, -0.97, z1, z2); quad(R.edge[far ? 1 : odd], 0.97, 1.12, z1, z2);
      quad(R.tar[far ? 0 : odd], -1, 1, z1, z2);
      if (!far) {
        quad('#ffd75e', -0.955, -0.93, z1, z2); quad('#ffd75e', 0.93, 0.955, z1, z2);
        if (odd) { quad('#f5f3ea', -0.345, -0.315, z1, z2); quad('#f5f3ea', 0.315, 0.345, z1, z2); }
      }
    }
    if (R.sea) {   // the corniche railing runs along the water
      const up = (z, h) => yOf(z) - h * RW / 300 * ZP / z, i0 = Math.floor((pos + zmin * 0.6) / 4), X = -1.34;
      for (let i = i0 + 38; i >= i0; i--) {
        const z1 = Math.max(zmin * 0.6, i * 4 - pos), z2 = (i + 1) * 4 - pos; if (z2 <= z1 || z1 > ZFAR) continue;
        const a = xOf(X, z1), b = xOf(X, z2), k = RW / 300 * ZP / z1;
        ctx.strokeStyle = '#3aa0b8'; ctx.lineWidth = 3.4 * k; ctx.beginPath(); ctx.moveTo(a, up(z1, 30)); ctx.lineTo(b, up(z2, 30)); ctx.stroke();
        ctx.strokeStyle = '#fbf6e9'; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.moveTo(a, up(z1, 60)); ctx.lineTo(b, up(z2, 60)); ctx.moveTo(b, up(z2, 0)); ctx.lineTo(b, up(z2, 62)); ctx.stroke();
        ctx.fillStyle = '#e0b84a'; circle(ctx, b, up(z2, 66), 6.5 * RW / 300 * ZP / z2);
      }
    }
    // haze where the road meets the sky
    const hz = ctx.createLinearGradient(0, hor - 12 * S, 0, hor + 34 * S); hz.addColorStop(0, R.haze + '00'); hz.addColorStop(0.3, R.haze + 'cc'); hz.addColorStop(1, R.haze + '00');
    ctx.fillStyle = hz; ctx.fillRect(-40, hor - 12 * S, W + 80, 46 * S);

    const list = [], add = (k, x, z, flip, o) => { if (z > zmin * 0.8 && z < ZFAR) list.push({ k, x, z, flip, o }); };
    const side = (names, s, gap, lead) => { for (let i = Math.floor(pos / gap); i * gap < pos + ZFAR; i++) { const k = names[(i * 5 + (hash(i + s) * 3 | 0)) % names.length], w = PROPS[k][0] / 600; add(k, s * (1.3 + w + lead * hash(i * 1.7 + s)), i * gap + 3 - pos, s > 0 && k[0] !== 'h'); } };
    if (R.sea) {
      for (let i = Math.floor(pos / 26); i * 26 < pos + ZFAR; i++) add('lamp', -1.25, i * 26 - pos);
      for (let i = Math.floor(pos / 46); i * 46 < pos + ZFAR; i++) add('dhow', -2.7 - 2.6 * hash(i), i * 46 - pos);
      side(R.right, 1, 11, 0.14);
    } else {
      if (R.dirt) for (let i = Math.floor(pos / 20); i * 20 < pos + 130; i++) { add('flag', -1.2, i * 20 - pos); add('flag', 1.2, i * 20 + 10 - pos); }
      side(R.left, -1, 13, 1.1); side(R.right, 1, 14, 1.1); }
    add('sign' + g.road, 1.42, 150 - pos); add('sign' + g.road, 1.42, 700 - pos);
    if (g.len) { add('gate', 0, g.len - pos + ZP); for (let i = 1; i < 3; i++) add('lap', 0, g.lapLen * i - pos + ZP); }
    if (g.riv) for (const r of g.riv) add(r.k, r.x, r.s - pos, false, r);
    for (const o of g.ob) add(o.k, o.x, o.s - pos, o.flip, o);
    list.sort((a, b) => b.z - a.z);
    let done = !mid;
    for (const e of list) {
      if (!done && e.z < ZP) { done = true; mid(); }
      const p = ZP / e.z, u = RW / 300 * p, x = xOf(e.x, e.z), y = yOf(e.z), o = e.o;
      ctx.globalAlpha = Math.min(1, (ZFAR - e.z) / 40);
      if (o && o.pick) {
        const by = y - (52 + (o.up || 0) + 7 * Math.sin(g.t * 5 + o.s)) * u, r = 40 * u;
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.2, 0, 0, TAU); ctx.fill();
        if (o.pick === 'coin') { const c = coinPic(), k = Math.max(0.25, Math.abs(Math.cos(g.t * 5 + o.s * 0.3))); ctx.drawImage(c, x - r * k, by - r, r * 2 * k, r * 2); }
        else { const c = iconPic(o.icon); ctx.fillStyle = 'rgba(255,255,255,.35)'; circle(ctx, x, by, r * 1.35); ctx.strokeStyle = '#f0c24b'; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.arc(x, by, r * 1.35, 0, TAU); ctx.stroke(); ctx.drawImage(c, x - r, by - r, r * 2, r * 2); }
        continue;
      }
      const P = propPic(e.k), w = P.w * u, h = P.h * u;
      if (x + w < -40 || x - w > W + 40) continue;
      if (o && !o.soft) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.42, 9 * u, 0, 0, TAU); ctx.fill(); }
      if (o && o.name && e.z < 110) {   // who is that?
        const fs = clamp(34 * u, 11, 24), ty = y - h - 8 * u - (o.hop || 0) * u;
        ctx.font = "700 " + fs + "px 'IBM Plex Sans Arabic',system-ui,sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.28; ctx.strokeStyle = 'rgba(8,11,34,.85)'; ctx.strokeText(o.name, x, ty); ctx.fillStyle = o.col; ctx.fillText(o.name, x, ty);
      }
      const lift = o && o.fly ? o.fly * 420 * u : 0;
      if (e.flip || lift) { ctx.save(); ctx.translate(x, y - lift); if (lift) ctx.rotate(o.fly * 5 * (o.x > g.x ? 1 : -1)); if (e.flip) ctx.scale(-1, 1); ctx.drawImage(P.c, -w / 2, -h + P.low * u, w, h); ctx.restore(); }
      else ctx.drawImage(P.c, x - w / 2, y - h + P.low * u + (o && o.v0 ? Math.abs(Math.sin(g.t * 9)) * -3 * u : 0), w, h);
    }
    ctx.globalAlpha = 1;
    if (!done) mid();
    if (R.rain && !calm()) {   // the khareef drizzle
      ctx.strokeStyle = 'rgba(235,248,255,.42)'; ctx.lineWidth = 1.4 * S; ctx.beginPath();
      for (let i = 0; i < 46; i++) { const a = (hash(i) * W * 1.2 + g.t * 60 * S) % (W * 1.2) - W * 0.1, b = (hash(i + 90) * H + g.t * (520 + 240 * hash(i + 40)) * S) % (H + 30) - 20; ctx.moveTo(a, b); ctx.lineTo(a - 4 * S, b + 15 * S); }
      ctx.stroke();
    }
  }
  const iconPics = {};
  function coinPic() { if (!iconPics.coin) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); x.scale(1.3, 1.3); ART['art:coin'](x); iconPics.coin = c; } return iconPics.coin; }
  function iconPic(e) { if (!iconPics[e]) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); if (ART[e]) { x.translate(64, 64); x.scale(1.1, 1.1); ART[e](x); } else { x.font = '92px ' + EMOJI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70); } iconPics[e] = c; } return iconPics[e]; }

  const LANES = [-0.64, 0, 0.64];
  const RACE_POW = { time: '⏰', turbo: '⚡', shield: '🛡️', fix: '🔧', magnet: '🧲' };
  const RIVALS = [{ k: 'car:r1', name: 'سالم', col: '#ffc98a', top: 0.98 }, { k: 'car:r2', name: 'خالد', col: '#b9c5ff', top: 1.02 }, { k: 'car:r3', name: 'نُمير', col: '#9ff0d8', top: 1.05 }];
  const MEDAL = ['', '🥇', '🥈', '🥉', '4️⃣'], RACE_EV = ['🌪️ عاصفة رملية!', '🚕 زحمة مطرح!', '🌫️ ضباب الخريف!'];
  const race = {
    id: 'race', title: 'Maram & Sheikha Garage', ar: 'ورشة مرام وشيخة', icon: '🏎️', scoreIcon: '🏁', accent: '#ff5fa2', song: 'race', day: true, tiers: [1, 3, 5, 8, 11],
    twists: ['المنافسين صاروا أسرع!', 'زحمة عوائق — ركّز!', 'ما يستنّونك أبداً!', 'سباق الأبطال!'],
    hint: '👈 حرّك إصبعك عشان تسوق — اسبق سالم وخالد ونُمير، واضغط ⚡ للنيترو!',
    stars: [200, 800, 2000], wins: true,
    art: carPic,
    skins: [{ e: '🚗', k: 'mini', need: 0, n: 'الوردية' }, { e: '🚕', k: 'taxi', need: 1, n: 'التاكسي' }, { e: '🛻', k: 'pickup', need: 3, n: 'البيك أب' }, { e: '🚙', k: 'jeep', need: 5, n: 'البر' },
            { e: '⚽', k: 'oman', need: 8, n: 'المنتخب' }, { e: '🏎️', k: 'sport', need: 12, n: 'السريعة' }, { e: '👑', k: 'royal', need: 17, n: 'الملكية' }, { e: '🏆', k: 'gold', need: 25, n: 'الذهبية' }],
    howto: [['🥇', '٣ لفات ضد سالم وخالد ونُمير — المركز الأول يفتح سيارات!'], ['⚡', 'انحراف، قُرب من العوائق، وعملات = يمتلي النيترو'], ['🔥', 'سوق ورا منافسك بالضبط: الهوا يسحبك وتسرع!'], ['⏱️', 'كل لفة تعطيك وقت زيادة — وحاول تكسر أسرع لفة'], ['👹', 'كل ثالث سباق يجي الوحش ويرمي عليك العوائق!']], special: '⚡',

    init(g) {
      g.lives = 3; g.nit = 0.4; g.hop = g.hv = 0; g.x = g.tx = g.cam = 0; g.v = 0; g.pos = 0; g.bg = 0; g.ob = []; g.inv = 0; g.steer = 0; g.roll = 0; g.metres = 0; g.dustT = 0;
      g.wins0 = Store.get('wins_race', 0) | 0; g.keys = {}; g._rt = null; g._sk = null; g.clouds = makeClouds(g);
      this.resize(g); this.stage(g, 0);
      // paint the scenery of all three roads during the countdown, so that nothing stutters later
      ROADS.forEach((R, i) => setTimeout(() => { raceTile(g, i); (R.left || ['dhow', 'lamp']).concat(R.right, R.hard, R.soft, R.walk, 'sign' + i, 'gate').forEach(propPic); }, 250 + i * 450));
    },
    resize(g) {
      g.hor = Math.round(g.H * 0.42); g.carY = Math.round(g.H * 0.86); g.RW = Math.min(g.W * 0.46, g.H * 0.6); g.cx = g.W / 2; g._sk = null; g._rt = null;
    },
    stage(g, n) {
      g.n = n; g.road = n % 3; g.sky = 0; g.pos = 0; g.ob = []; g.arrived = 0; g.ev = 0;
      g.vBase = 36.5 + 2.3 * Math.min(n, 14);
      g.lapLen = Math.round(g.vBase * 14); g.len = g.lapLen * 3; g.lap = 1; g.lapT = 0; g.wob = 0;
      g.perLap = 14 * Math.max(0.93, 1.09 - 0.018 * n);
      g.time = g.perLap + 5; g.tMax = 60; g.next = 95; g.beep = 0; g.combo = 0;
      const boss = n % 3 === 2;
      g.riv = RIVALS.map((r, i) => Object.assign({}, r, { riv: true, hw: 0.23, i, x: LANES[i], tx: LANES[i], s: ZP + 16 + i * 15, v: 0, top: r.top + 0.01 + 0.0115 * Math.min(n, 14), think: 1 + i * 0.4, bump: 0, front: true }));
      if (boss) Object.assign(g.riv[2], { k: 'car:boss', name: '👹 الوحش', col: '#ff8a80', boss: true, top: 1.07 + 0.0115 * Math.min(n, 14), drop: 3 });
      g.place = 4;
      g.banner(boss ? '👹 الوحش يتحداك!' : ROADS[g.road].ar, 'arc-b-place');
    },
    nitro(g) {   // the big button
      if (g.nit < 1 || g.arrived) return;
      g.nit = 0; g.power('turbo', '⚡', 3.4); g.banner('⚡ نيترو!', 'arc-b-small'); Sound.sfx.power(); g.flash('#7df3ff', 0.4); g.shake(9 * g.S, 0.45); g.punch(0.12); g.stop(0.05); g.burst(this.screenX(g), g.carY - 30 * g.S, { n: 1, ring: true, colors: ['#7df3ff'], size: 190 * g.S, life: 0.4 });
    },
    vmax(g) { return g.vBase * (CARS[g.skin] || CARS.mini).top * (g.has('turbo') ? 1.4 : g.slip > 0.3 ? 1.055 : 1); },
    view(g) { return { z: 1 + 0.075 * (g.zoom || 0), x: g.cx, y: lerp(g.hor, g.carY, 0.35) }; },
    pointer(g, type, px) { if (type !== 'up') g.tx = clamp((px - g.W / 2) / (g.RW * 0.98), -0.82, 0.82); },
    key(g, type, k) {
      const d = type === 'down';
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { g.keys.l = d; return true; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { g.keys.r = d; return true; }
      if (d && (k === 'ArrowUp' || k === ' ' || k === 'n')) { this.nitro(g); return true; }
      return false;
    },

    update(g, dt) {
      const S = g.S;
      if (g.ev > 0) { g.ev -= dt; if (g.road === 0) g.tx += Math.sin(g.t * 1.3) * 0.55 * dt; }   // the wind pushes the car
      if (g.keys.l) g.tx -= 2.3 * dt;
      if (g.keys.r) g.tx += 2.3 * dt;
      g.tx = clamp(g.tx, -0.82, 0.82);
      const bx = g.x;
      g.x += (g.tx - g.x) * Math.min(1, 10 * dt);
      g.steer = lerp(g.steer, clamp((g.x - bx) / dt * 0.55, -1, 1), Math.min(1, 10 * dt));
      g.cam = lerp(g.cam, g.x * 0.42, Math.min(1, 6 * dt));
      g.v += (this.vmax(g) - g.v) * Math.min(1, (g.v < this.vmax(g) ? 0.95 : 1.6) * dt);
      if (g.inv > 0) g.inv -= dt;
      const step = g.v * dt;
      g.zoom = lerp(g.zoom || 0, g.has('turbo') && !calm() ? 1 : 0, Math.min(1, dt * 3.5));
      {   // drifting: smoke, sparks and a little nitro
        const hard = Math.abs(g.steer) > 0.5 && g.v > 20 && !g.hop, cx = this.screenX(g), u = g.RW / 300, w = g.steer > 0 ? -1 : 1;
        if (hard) { g.nit = Math.min(1, g.nit + 0.22 * dt); [-1, 1].forEach(q => { g.burst(cx + q * 56 * u, g.carY - 4 * S, { n: 1, smoke: true, colors: [ROADS[g.road].dirt ? '#e9c892' : '#f1f3fa'], speed: 40 * S, vx: w * 90 * S, vy: -30 * S, size: 13 * u, life: 0.55 }); }); if (Math.random() < 0.5) g.burst(cx - w * 58 * u, g.carY - 3 * S, { n: 2, spark: true, colors: ['#ffe14d', '#ff8a1f'], speed: 190 * S, vx: w * 230 * S, vy: -90 * S, size: 2.6 * S, life: 0.3 }); }
        // the wind behind a rival pulls us along
        const ahead = !g.arrived && g.riv.some(r => { const d = r.s - g.pos - ZP; return d > 3.6 && d < 24 && Math.abs(r.x - g.x) < 0.3; }), was = g.slip || 0; g.slip = clamp(was + (ahead ? 1.4 : -2.5) * dt, 0, 1); if (g.slip > 0.3) g.nit = Math.min(1, g.nit + 0.1 * dt); if (was <= 0.3 && g.slip > 0.3) { g.text(cx, g.carY - 165 * u, 'سحب الهوا!', '#7df3ff', 22 * S); Sound.sfx.jump2(); }
        if (g.has('turbo')) [-1, 1].forEach(q => g.burst(cx + q * 40 * u, g.carY - 22 * u, { n: 1, light: true, colors: [pick(['#4dc9ff', '#7df3ff', '#ff8a1f'])], vy: 150 * S, speed: 30 * S, size: 30 * u, life: 0.24 }));
      }
      if (g.hop > 0 || g.hv > 0) {
        g.hop += g.hv * dt; g.hv -= 900 * dt;
        if (g.hop <= 0) { g.hop = g.hv = 0; Sound.sfx.land(); g.shake(4 * S, 0.12); g.burst(this.screenX(g), g.carY, { n: 20, colors: ROADS[g.road].dust, speed: 230 * S, vy: -60 * S, size: 7 * S, life: 0.55 }); }
      }
      g.pos += step; g.metres += step; g.roll += step * 14;
      g.bg += bend(g.pos, g.road) * step * 420 * S;
      g.score += step / 10;

      g.dustT -= dt;
      if (g.dustT <= 0 && g.v > 10 && !g.hop) {
        const dirt = ROADS[g.road].dirt; g.dustT = dirt ? 0.03 : 0.05;
        const u = g.RW / 300, cx = this.screenX(g);
        [-1, 1].forEach(s => g.burst(cx + s * 50 * u, g.carY - 3 * S, { n: 1, colors: g.has('turbo') ? ['#ffb74d', '#fff176', '#ff7043'] : ROADS[g.road].dust, speed: 26 * S, vx: s * (dirt ? 60 : 26) * S, vy: (dirt ? -30 : 40) * S, size: (g.has('turbo') ? 7 : dirt ? 8 : 5) * S, life: dirt ? 0.6 : 0.35 }));
      }

      if (!g.arrived) {
        g.time -= dt; g.lapT += dt;
        g.xp = clamp(g.pos / g.len, 0, 1); g.sky = Math.min(2, g.xp * 2.4);
        if (g.lap < 3 && g.pos >= g.lapLen * g.lap) this.lapDone(g);
        const sec = Math.ceil(g.time);
        if (sec <= 5 && sec > 0 && sec !== g.beep) { g.beep = sec; Sound.sfx.count(); }
        if (g.time <= 0) { g.time = 0; g.banner('⏰ خلص الوقت!', 'arc-b-boss'); over(); return; }
        if (g.pos >= g.len) { this.arrive(g); }
        g.next -= step;
        if (g.next <= 0 && g.pos + 170 < g.len - 15) this.row(g);
      }

      const me = g.pos + ZP, u = g.RW / 300;
      this.rivals(g, dt, me);
      for (let i = g.ob.length - 1; i >= 0; i--) {
        const o = g.ob[i];
        if (o.v0) o.s += Math.min(o.v0, g.v * 0.8) * dt;
        if (o.vx) { o.x += o.vx * dt; if (Math.abs(o.x) > 0.72) { o.vx *= -1; o.x = clamp(o.x, -0.72, 0.72); o.flip = o.vx < 0; } }
        if (o.fly) { o.fly += dt * 1.8; o.s += g.v * 1.5 * dt; if (o.fly > 1.2) { g.ob.splice(i, 1); continue; } }
        if (o.pick === 'coin' && g.has('magnet') && o.s < me + 26) { o.x += (g.x - o.x) * Math.min(1, 7 * dt); if (o.up && o.s < me + 8) o.up = 0; }
        if (!o.gone && o.s < me - 1.7) {   // it is behind us: was that close?
          o.gone = true;
          if (!o.hit && !o.pick && !o.kick && !o.pad && !o.soft && !g.hop && g.inv <= 0 && !g.arrived && Math.abs(o.x - g.x) < 0.42 + o.hw) {
            g.combo++; g.nit = Math.min(1, g.nit + 0.16); const c = Math.min(5, g.combo);
            g.score += 5 * c; g.text(this.screenX(g) + (o.x > g.x ? 1 : -1) * 90 * u, g.carY - 100 * u, 'قريبة! +' + 5 * c, '#7df3ff', 21 * S); Sound.sfx.combo(c); g.hit(this.screenX(g) + (o.x > g.x ? 1 : -1) * 66 * u, g.carY - 50 * u, '#7df3ff', 1.2);
          }
        }
        if (o.s < g.pos + 2) { g.ob.splice(i, 1); continue; }
        if (o.hit || o.s > me + 2.2 || o.s < me - 1.6 || Math.abs(o.x - g.x) > (o.pick ? (o.up && g.hop < 30 ? -1 : 0.36) : 0.19 + o.hw)) continue;
        if (o.pick) { g.ob.splice(i, 1); this.grab(g, o); continue; }
        if (g.hop > 45 && !o.v0) continue;   // flying over it
        if (o.pad) { o.hit = true; g.v = this.vmax(g) * 1.35; g.nit = Math.min(1, g.nit + 0.12); g.text(this.screenX(g), g.carY - 150 * u, 'سرعة!', '#7df3ff', 26 * S); Sound.sfx.jump2(); continue; }
        if (o.kick) { o.hit = true; if (!g.hop) { g.hv = 400; g.hop = 1; g.add(10, this.screenX(g), g.carY - 150 * u, '#ffe082'); Sound.sfx.jump ? Sound.sfx.jump() : Sound.sfx.power(); } continue; }
        o.hit = true;
        const cx = this.screenX(g);
        if (g.has('turbo') && !o.soft) { o.fly = 0.01; g.add(10, cx, g.carY - 130 * u, '#ffe082'); Sound.sfx.explode(); g.boom(cx + (o.x - g.x) * 60 * u, g.carY - 70 * u, 60 * u); g.shake(7 * S, 0.16); g.stop(0.04); }
        else if (o.soft) { if (g.has('turbo')) continue; g.v *= 0.62; g.burst(cx, g.carY - 10 * u, { n: 18, colors: ROADS[g.road].dust, speed: 260 * S, vy: -120 * S, grav: 500 * S, size: 6 * S, life: 0.6 }); g.text(cx, g.carY - 140 * u, o.k === 'sand' ? 'رمل!' : 'ماي!', '#ffffff', 26 * S); Sound.sfx.land(); }
        else if (g.inv <= 0) this.crash(g, o);
      }
    },
    screenX(g) { return g.cx + (g.x - g.cam) * g.RW; },

    lapDone(g) {
      const t = Math.round(g.lapT * 10) / 10, best = Store.get('lap_race', 0), rec = !best || t < best;
      if (rec) Store.set('lap_race', t);
      g.lapT = 0; g.lap++; g.time = Math.min(g.tMax, g.time + g.perLap);
      g.banner((g.lap === 3 ? '🔥 آخر لفة! ' : '⏱️ لفة ' + g.lap + ' ') + '+' + Math.round(g.perLap) + ' ثانية', 'arc-b-small');
      g.later(0.9, () => g.text(g.W / 2, g.H * 0.36, (rec ? '⭐ أسرع لفة: ' : 'وقت اللفة: ') + t + ' ث', rec ? '#ffe082' : '#ffffff', 24 * g.S));
      g.add(20, g.W / 2, g.H * 0.45, '#ffe082'); Sound.sfx.levelup(); g.flash('#ffffff', 0.18);
      if (g.lap === 2) g.later(2.2, () => { g.ev = 7; g.banner(RACE_EV[g.road], 'arc-b-boss'); Sound.sfx.alarm(); });
    },
    rivals(g, dt, me) {
      const u = g.RW / 300, S = g.S;
      for (const r of g.riv) {
        const gap = r.s - me;
        // they wait a little for us, and hurry when we are far in front
        let want = g.vBase * r.top * (gap > 80 ? Math.min(0.97, 0.89 + 0.012 * g.n) : gap > 40 ? Math.min(1, 0.96 + 0.006 * g.n) : gap < -60 ? 1.24 : gap < -16 ? 1.12 : 1.02);
        // from the fourth race on they have nitro too
        if (g.n >= 3 && !g.arrived) { r.nt = (r.nt === undefined ? rand(4, 9) : r.nt) - dt; if (r.nt <= 0) { r.nt = rand(0.8, 1.25) * Math.max(4.2, 11 - 0.75 * g.n); r.boost = 2.4; if (Math.abs(gap) < 45) { Sound.sfx.jump2(); g.text(g.W / 2, g.H * 0.4, r.name + ': نيترو!', r.col, 21 * S); } } }
        if (r.boost > 0) { r.boost -= dt; want = Math.max(want, g.vBase * r.top) * (1.16 + 0.012 * Math.min(g.n, 12)); }
        if (r.slow > 0) { r.slow -= dt; want *= 0.55; }
        if (gap < -2 && gap > -13 && Math.abs(r.x - g.x) < 0.5) { want = Math.min(want, g.v * 0.98); r.think = Math.min(r.think, 0.1); }
        r.v += (want - r.v) * Math.min(1, 1.1 * dt);
        r.s += (g.arrived ? Math.max(r.v, g.v * 0.9) : r.v) * dt;
        r.think -= dt;
        const wall = g.ob.find(o => !o.pick && !o.pad && !o.fly && o.s > r.s && o.s < r.s + 26 && Math.abs(o.x - r.tx) < 0.42);
        if (r.think <= 0 || (wall && !r.dodging)) {
          r.think = rand(1.1, 2.6);
          const ok = LANES.filter(l => !g.ob.some(o => !o.pick && !o.pad && o.s > r.s - 3 && o.s < r.s + 34 && Math.abs(o.x - l) < 0.42) && !g.riv.some(q => q !== r && Math.abs(q.s - r.s) < 12 && Math.abs(q.tx - l) < 0.4) && !(Math.abs(gap) < 14 && Math.abs(l - g.x) < 0.45));
          if (ok.length) r.tx = pick(ok);
        }
        r.dodging = !!wall;
        r.x += clamp(r.tx - r.x, -1.5 * dt, 1.5 * dt);
        if (r.boss && gap > 24 && gap < 110 && !g.arrived && (r.drop -= dt) <= 0) {   // the monster throws things on the road
          r.drop = Math.max(1.5, 2.8 - g.n * 0.08);
          g.ob.push({ k: pick(ROADS[g.road].hard), x: r.x, s: r.s - 5, hw: 0.19 });
        }
        if (r.bump > 0) r.bump -= dt;
        if (!g.arrived && r.bump <= 0 && Math.abs(gap) < 3.6 && Math.abs(r.x - g.x) < 0.43 && g.hop < 45) {
          r.bump = 0.8;
          const cx = this.screenX(g), side = r.x > g.x ? 1 : -1;
          g.hit(cx + side * 60 * u, g.carY - 50 * u, '#ffe14d', 2); g.burst(cx + side * 60 * u, g.carY - 50 * u, { n: 14, spark: true, colors: ['#fff59d', '#ffffff', '#ffb74d'], speed: 460 * S, size: 3 * S, life: 0.4 }); g.stop(0.04); Sound.sfx.hit(); g.shake(6 * S, 0.18);
          if (g.has('turbo')) { r.slow = 1.6; r.tx = clamp(r.x + side * 0.6, -0.7, 0.7); g.add(15, cx, g.carY - 140 * u, '#ffe082'); }
          else { if (gap > 0) { g.v *= 0.8; r.v *= 1.08; } else r.slow = 0.5; g.tx = clamp(g.tx - side * 0.22, -0.82, 0.82); }
        }
        const front = r.s > me;
        if (front !== r.front && !g.arrived) {
          r.front = front;
          if (!front && !r.beaten) { r.beaten = true; g.nit = Math.min(1, g.nit + 0.15); g.score += r.boss ? 60 : 25; g.text(g.W / 2, g.H * 0.4, 'سبقت ' + r.name + '! +' + (r.boss ? 60 : 25), r.col, 25 * S); Sound.sfx.gold(); g.punch(0.035); }
          else if (front) g.text(g.W / 2, g.H * 0.4, r.name + ' سبقك!', '#ff8a80', 23 * S);
        }
      }
      if (!g.arrived) g.place = 1 + g.riv.filter(r => r.s > me).length;
    },

    row(g) {   // one line of things across the road: there is always a free lane
      const n = g.n, s = g.pos + 185, R = ROADS[g.road], moving = g.ob.some(o => o.v0 || o.vx), free = [0, 1, 2].sort(() => Math.random() - 0.5);
      const secs = Math.max(0.6, 1.36 - 0.077 * n) * rand(0.85, 1.25), c = Math.random();
      const put = (k, l, o) => g.ob.push(Object.assign({ k, x: LANES[l], s, hw: 0.19 }, o));
      const rush = g.ev > 0 && g.road === 1;
      if (!rush && Math.random() < 0.13) put('pad', free.pop(), { pad: true, hw: 0.24 });
      else if (rush) { put('car:' + pick(['grey', 'blue', 'truck', 'taxi']), free.pop(), { v0: g.vBase * 0.4, hw: 0.23 }); if (Math.random() < 0.5) put('car:' + pick(['grey', 'taxi']), free.pop(), { v0: g.vBase * 0.4, hw: 0.23 }); }
      else if (!moving && c < 0.2) put('car:' + pick(R.cars || ['grey', 'blue', 'truck', 'taxi']), free.pop(), { v0: g.vBase * 0.42, hw: 0.23 });
      else if (!moving && c < 0.2 + 0.1 + Math.min(0.08, n * 0.02)) { const w = pick(R.walk), d = Math.random() < 0.5 ? -1 : 1; g.ob.push({ k: w, x: -d * 0.7, s, vx: d * rand(0.12, 0.2), flip: d < 0, hw: 0.2 }); free.length = 0; g.next = g.vBase * 0.5; }
      else if (R.dirt && c < 0.52 && !g.ob.some(o => o.kick)) {   // jump from the dune, or drive around
        const l = free.pop(); put('kick', l, { kick: true, hw: 0.26 }); put(pick(R.hard), l, { s: s + g.vBase * 0.42 });
        for (let i = 0; i < 3; i++) g.ob.push({ pick: 'coin', x: LANES[l], s: s + g.vBase * (0.25 + i * 0.15), up: 105 });
      }
      else if (c < 0.46) put(R.soft, free.pop(), { soft: true, hw: 0.2 });
      else {
        put(pick(R.hard), free.pop());
        if (!moving && Math.random() < Math.min(0.72, 0.24 + 0.07 * n)) put(pick(R.hard), free.pop());
      }
      if (free.length) {
        const l = free[0], r = Math.random();
        if (r < 0.1) { const k = pick(['time', 'turbo', 'shield', 'fix', 'magnet', 'magnet'].filter(q => q !== 'fix' || g.lives < g.maxLives)); g.ob.push({ pick: k, icon: RACE_POW[k], x: LANES[l], s: s + 6 }); }
        else if (r < 0.62) for (let i = 0; i < 4; i++) g.ob.push({ pick: 'coin', x: LANES[l], s: s - 8 + i * 7 });
      }
      g.next = Math.max(g.next, 0) + g.vBase * secs;
    },
    grab(g, o) {
      const S = g.S, cx = this.screenX(g), y = g.carY - 80 * g.RW / 300;
      if (o.pick === 'coin') { g.add(5, cx, y - 40 * S, '#ffe082'); g.nit = Math.min(1, g.nit + 0.045); Sound.sfx.coin(); g.hit(cx, y, '#ffd23c', 1); return; }
      Sound.sfx.power(); g.burst(cx, y, { n: 16, colors: ['#ffffff', '#ff8fc0', '#ffd54f'], speed: 250 * S, size: 5 * S, life: 0.6 });
      if (o.pick === 'time') { g.time = Math.min(g.tMax, g.time + 5); g.banner('⏰ +5 ثواني', 'arc-b-small'); }
      else if (o.pick === 'turbo') { g.power('turbo', '⚡', 4); g.banner('⚡ تيربو!', 'arc-b-small'); }
      else if (o.pick === 'magnet') { g.power('magnet', '🧲', 8); g.banner('🧲 مغناطيس!', 'arc-b-small'); }
      else if (o.pick === 'shield') { g.power('shield', '🛡️', Infinity); g.banner('🛡️ درع!', 'arc-b-small'); }
      else { g.heal(); g.banner('🔧 تصلّحت! +1 ❤️', 'arc-b-small'); }
    },
    crash(g, o) {
      const S = g.S, cx = this.screenX(g), y = g.carY - 60 * g.RW / 300;
      o.fly = 0.01;
      if (g.has('shield')) { g.drop('shield'); g.inv = 1; Sound.sfx.shield(); g.burst(cx, y, { n: 1, ring: true, colors: ['#80deea'], size: 120 * S, life: 0.4 }); return; }
      g.inv = 1.7; g.v *= 0.35; g.combo = 0;
      g.boom(cx, y, 82 * S); Sound.sfx.explode(); g.hurt();
    },
    arrive(g) {
      const S = g.S, left = Math.ceil(g.time), first = g.place === 1, now = (Store.get('wins_race', 0) | 0) + (first ? 1 : 0);
      g.arrived = 1; g.xp = 1; if (first) Store.set('wins_race', now);
      { const t = Math.round(g.lapT * 10) / 10, b = Store.get('lap_race', 0); if (!b || t < b) Store.set('lap_race', t); }
      g.ob = g.ob.filter(o => o.pick);
      g.banner(first ? '🥇 المركز الأول!' : MEDAL[g.place] + ' وصلت ' + ['', '', 'الثاني', 'الثالث', 'الرابع'][g.place], 'arc-b-lvl');
      if (!first) g.later(1, () => g.banner('الأول بس يفتح سيارات — حاول!', 'arc-b-small'));
      g.add([0, 150, 80, 50, 30][g.place] + left * 5, g.W / 2, g.H * 0.5, '#ffd54f');
      Sound.sfx.record(); buzz(80);
      g.burst(g.W / 2, -10, { n: 90, spreadX: g.W / 2, colors: ['#c8102e', '#ffffff', '#009639', '#ffd54f', '#ff5fa2'], speed: 160 * S, vy: 140 * S, grav: 260 * S, size: 9 * S, life: 2.2, confetti: true });
      const car = first && this.skins.find(s => s.need === now);
      if (car) g.later(1, () => { g.banner('🔓 سيارة جديدة: ' + car.n + '!', 'arc-b-small'); Sound.sfx.power(); });
      g.later(2.4, () => { g.setLevel(g.n + 2); this.stage(g, g.n + 1); });
    },
    hud(g) {
      const s = Math.ceil(g.time);
      setText('raceT', els.raceT, String(s));
      setText('raceP', els.raceP, MEDAL[g.place] + ' ' + g.place + '/4 · لفة ' + g.lap + '/3');
      g.riv.forEach((r, i) => { const p = Math.round(clamp((r.s - ZP) / g.len, 0, 1) * 200) / 2; if (hudCache['rv' + i] !== p) { hudCache['rv' + i] = p; const d = els['rv' + i]; d.style.left = p + '%'; d.style.background = r.col; } });
      const f = Math.round(g.xp * 200) / 200;
      if (hudCache.raceF !== f) { hudCache.raceF = f; els.raceCar.style.left = f * 100 + '%'; }
      const low = s <= 8 && !g.arrived; if (hudCache.raceL !== low) { hudCache.raceL = low; els.race.classList.toggle('low', low); }
    },

    render(g, ctx) {
      const S = g.S, u = g.RW / 300;
      drawRoad(g, ctx, () => {
        const x = this.screenX(g), dusk = g.sky < 1 ? g.sky : 2 - g.sky, dark = clamp(g.sky - 1, 0, 1);
        if (dusk > 0.02) { ctx.globalAlpha = dusk; ctx.fillStyle = 'rgba(255,96,30,.27)'; ctx.fillRect(-40, -40, g.W + 80, g.H + 80); }
        if (dark > 0.02) {
          ctx.globalAlpha = dark; ctx.fillStyle = 'rgba(8,14,60,.56)'; ctx.fillRect(-40, -40, g.W + 80, g.H + 80);
          ctx.fillStyle = '#ffffff';
          for (let i = 0; i < 34; i++) { ctx.globalAlpha = dark * (0.45 + 0.5 * Math.sin(g.t * 3 + i * 2)) ** 2; circle(ctx, hash(i) * g.W, hash(i + 50) * g.hor * 0.46, (0.8 + hash(i + 9)) * S); }
          ctx.globalAlpha = dark; ctx.fillStyle = '#fff4c4'; circle(ctx, g.W * 0.2, g.hor * 0.42, 19 * S); ctx.fillStyle = 'rgba(214,196,130,.55)'; circle(ctx, g.W * 0.2 - 5 * S, g.hor * 0.42 - 4 * S, 4 * S); circle(ctx, g.W * 0.2 + 6 * S, g.hor * 0.42 + 5 * S, 3 * S);
          const b = ctx.createLinearGradient(0, g.carY - 60 * u, 0, lerp(g.hor, g.carY, 0.3)); b.addColorStop(0, 'rgba(255,240,180,.42)'); b.addColorStop(1, 'rgba(255,240,180,0)');
          ctx.fillStyle = b; [-1, 1].forEach(s => { ctx.beginPath(); const f = 0.36, tx = lerp(g.cx - g.cam * g.RW * 0.3, x, 0.5) + s * 26 * u, ty = lerp(g.hor, g.carY, f); ctx.moveTo(x + s * 30 * u, g.carY - 40 * u); ctx.lineTo(x + s * 66 * u, g.carY - 40 * u); ctx.lineTo(tx + 62 * u, ty); ctx.quadraticCurveTo(tx, ty - 34 * u, tx - 62 * u, ty); ctx.fill(); });
          ctx.globalAlpha = 1;
        }
        if (g.inv > 0 && Math.floor(g.inv * 12) % 2 === 1) return;
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(x, g.carY, (86 - g.hop * 0.25) * u, 12 * u, 0, 0, TAU); ctx.fill();
        ctx.save();
        const dirt = ROADS[g.road].dirt && !g.hop;
        ctx.translate(x, g.carY - g.hop * u - Math.abs(Math.sin(g.metres * (dirt ? 0.42 : 0.9))) * (dirt ? 7 : 2.2) * u); ctx.rotate(g.steer * 0.09 + (dirt ? 0.022 * Math.sin(g.metres * 0.31) : 0)); ctx.transform(1, 0, -g.steer * 0.1, 1, 0, 0); ctx.scale(u * 1.06, u * 1.06);
        drawCar(ctx, g.skin, { steer: g.steer, t: g.t, roll: g.roll % 30, brake: g.v < this.vmax(g) * 0.6 });
        ctx.restore();
        if (g.has('shield')) { ctx.strokeStyle = 'rgba(128,222,234,' + (0.6 + 0.25 * Math.sin(g.t * 8)) + ')'; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.ellipse(x, g.carY - 58 * u, 104 * u, 84 * u, 0, 0, TAU); ctx.stroke(); }
      });
      if (g.ev > 0 && g.road !== 1) {   // sandstorm or khareef fog
        const a = Math.min(1, g.ev, 7 - g.ev);
        if (g.road === 0) {
          ctx.globalAlpha = a; ctx.fillStyle = 'rgba(226,170,92,.34)'; ctx.fillRect(-40, -40, g.W + 80, g.H + 80);
          ctx.strokeStyle = 'rgba(255,232,180,.6)'; ctx.lineWidth = 2 * S; ctx.beginPath();
          for (let i = 0; i < 40; i++) { const px = (hash(i) * g.W * 1.4 + g.t * (500 + 400 * hash(i + 3)) * S) % (g.W * 1.4) - g.W * 0.2, py = hash(i + 60) * g.H; ctx.moveTo(px, py); ctx.lineTo(px - (30 + 40 * hash(i + 7)) * S, py + 5 * S); } ctx.stroke();
        } else {
          const f = ctx.createLinearGradient(0, g.hor - 90 * S, 0, g.carY - 90 * u); f.addColorStop(0, 'rgba(228,240,238,.5)'); f.addColorStop(0.35, 'rgba(228,240,238,.88)'); f.addColorStop(1, 'rgba(228,240,238,0)');
          ctx.globalAlpha = a; ctx.fillStyle = f; ctx.fillRect(-40, 0, g.W + 80, g.H);
        }
        ctx.globalAlpha = 1;
      }
      const rush = Math.max(g.zoom || 0, clamp((g.v - 44) / 36, 0, 0.5), (g.slip || 0) * 0.5);
      if (rush > 0.04 && !calm()) {
        ctx.strokeStyle = 'rgba(255,255,255,' + 0.55 * rush + ')'; ctx.lineWidth = 2.5 * S; ctx.beginPath();
        for (let i = 0; i < 26; i++) { const a = hash(i) * TAU, r = (hash(i + 30) + g.t * 2.2) % 1, d = Math.max(g.W, g.H) * (0.25 + r * 0.55); ctx.moveTo(g.cx + Math.cos(a) * d, g.hor + Math.sin(a) * d); ctx.lineTo(g.cx + Math.cos(a) * d * 1.13, g.hor + Math.sin(a) * d * 1.13); }
        ctx.stroke();
      }
    }
  };

  // the menu poster: the girls drive towards us through all three places
  function paintRace(c, s, car, dt) {
    const { W, H, S } = s;
    if (!s.ob) { s.ob = []; s.pos = 5200; s.bg = 0; s.cam = 0; s.x = 0; s.hor = H * 0.5; s.carY = H - 24 * S; s.RW = H * 0.98; s.cx = W * 0.27; }
    s.road = Math.floor(s.t / 6 + 0.6) % 3;
    s.pos -= 26 * dt; if (s.pos < 900) s.pos = 5200;
    s.bg -= bend(s.pos, s.road) * 26 * dt * 420 * S;
    drawRoad(s, c, null);
    c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(s.cx, s.carY + 2, 88 * S, 11 * S, 0, 0, TAU); c.fill();
    c.save(); c.translate(s.cx, s.carY - Math.abs(Math.sin(s.t * 11)) * 1.6 * S); c.scale(S * 1.22, S * 1.22); drawCar(c, car, { front: true, t: s.t, steer: Math.sin(s.t * 1.1) * 0.7, roll: 30 - (s.t * 90) % 30 }); c.restore();
  }

  /* ═══════════════════════════════════════════
     GAME 5 — ADAM'S FORT HERO
     Adam guards an Omani fort with his cannon. 15 levels in three places,
     three difficulties, a boss every fifth level, and a new power to
     choose after each level.
  ═══════════════════════════════════════════ */
  SONGS.fort = { bpm: 140,
    bass: [45,0,45,52,45,0,52,0, 45,0,45,52,45,0,52,0, 41,0,48,41,41,0,48,0, 43,0,50,43,40,0,47,0],
    lead: [69,0,69,72,76,0,74,72, 71,0,72,74,72,0,69,0, 65,0,69,72,77,0,76,72, 74,72,71,0,68,71,76,0] };
  const FCOL = {   // Adam's shirts, cannons and what they shoot
    scout: { shirt: '#2563eb', edge: '#173c94', gun: '#4b5563', trim: '#f0c24b', ball: ['#ffb02e', '#fff3b0'] },
    oman: { shirt: '#d3122a', edge: '#8c0a1b', gun: '#0b8a3e', trim: '#ffffff', ball: ['#ff4d5e', '#ffffff'] },
    dishdasha: { shirt: '#ffffff', edge: '#a9b4c2', gun: '#8a5a2b', trim: '#f0c24b', ball: ['#2dd4bf', '#eafffb'] },
    king: { shirt: '#7c3aed', edge: '#4c1d95', gun: '#e0a91f', trim: '#e11d48', ball: ['#d16bff', '#ffffff'] }
  };
  // from the waist up, standing behind the wall: ground at y = 0
  function drawAdam(x, k, o) {
    o = o || {};
    const C = FCOL[k] || FCOL.scout, P = FRIENDS.adam;
    const arm = (sx, hx, hy) => { shape(x, null, C.edge, 19, c => { c.moveTo(sx, -72); c.lineTo(hx, hy); }); shape(x, null, C.shirt, 15, c => { c.moveTo(sx, -72); c.lineTo(hx, hy); }); shape(x, P.skin, P.dark, 2, oval(hx, hy, 9, 9)); };
    arm(-24, -44, o.cheer ? -118 : -34);
    shape(x, C.shirt, C.edge, 3, c => { c.moveTo(-34, 4); c.quadraticCurveTo(-38, -60, -30, -80); c.quadraticCurveTo(-14, -91, 0, -91); c.quadraticCurveTo(14, -91, 30, -80); c.quadraticCurveTo(38, -60, 34, 4); c.closePath(); });
    if (k === 'scout') shape(x, '#ffd54f', '#b45309', 1.5, c => star5(c, 0, -52, 13));
    if (k === 'oman') { x.fillStyle = '#fff'; x.fillRect(-34, -56, 68, 8); x.fillStyle = '#0b8a3e'; x.fillRect(-34, -48, 68, 8); }
    if (k === 'dishdasha') shape(x, null, '#c9a24a', 2.5, c => { c.moveTo(0, -88); c.lineTo(0, -58); });
    if (k === 'king') shape(x, '#fbbf24', '#b45309', 2, c => c.rect(-7, -88, 14, 92));
    drawHead(x, 'adam', k, { happy: o.happy === undefined ? 1 : o.happy, look: o.look || 0 });
    arm(24, o.cheer ? 44 : 50, o.cheer ? -120 : -58);
  }
  // the cannon: pivot at (0,0), pointing up
  function drawCannon(x, k, a, kick) {
    const C = FCOL[k] || FCOL.scout;
    x.save(); x.rotate(a); x.translate(0, (kick || 0) * 12);
    shape(x, C.gun, '#14182c', 4, c => { c.moveTo(-27, 26); c.quadraticCurveTo(-31, -20, -20, -96); c.lineTo(20, -96); c.quadraticCurveTo(31, -20, 27, 26); c.quadraticCurveTo(0, 46, -27, 26); });
    shape(x, 'rgba(255,255,255,.25)', null, 0, c => { c.moveTo(-18, 16); c.quadraticCurveTo(-21, -20, -13, -90); c.lineTo(-5, -90); c.quadraticCurveTo(-10, -20, -7, 16); c.closePath(); });
    [-4, -52].forEach(y => shape(x, C.trim, '#14182c', 2.5, boxPath(-28 + (y < -10 ? 4 : 0), y, 56 - (y < -10 ? 8 : 0), 10, 4)));
    shape(x, C.trim, '#14182c', 3.5, boxPath(-26, -108, 52, 17, 6)); shape(x, '#0a0c18', null, 0, oval(0, -106, 15, 4.5));
    x.restore();
    [-1, 1].forEach(s => { shape(x, '#8a5a2b', '#3f230d', 4, oval(s * 40, 24, 21, 27)); shape(x, null, '#5d3817', 4, c => { for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4; c.moveTo(s * 40 + Math.cos(q) * 17, 24 + Math.sin(q) * 22); c.lineTo(s * 40 - Math.cos(q) * 17, 24 - Math.sin(q) * 22); } }); shape(x, C.trim, '#3f230d', 2.5, oval(s * 40, 24, 6, 7)); });
  }

  /* the robots; feet at (0,0) */
  const eyes = (x, y, r, w, col) => [-1, 1].forEach(s => { shape(x, '#fff', '#14182c', 2, oval(s * w, y, r, r)); shape(x, col || '#14182c', null, 0, oval(s * (w - 1.5), y + r * 0.2, r * 0.5, r * 0.55)); });
  const BOTS = {
    bot: { w: 90, h: 100, hp: 2, v: 0.085, r: 34, pts: 10, col: ['#ff7043', '#ffd180'], paint: x => {
      [-1, 1].forEach(s => { shape(x, '#546e7a', '#14182c', 3, boxPath(s * 16 - 8, -20, 16, 20, 5)); shape(x, null, '#546e7a', 8, c => { c.moveTo(s * 28, -50); c.lineTo(s * 40, -34); }); });
      shape(x, '#ff7043', '#7a2508', 3.5, boxPath(-32, -78, 64, 62, 18)); shape(x, '#ffe0c2', '#7a2508', 2, boxPath(-23, -68, 46, 26, 11)); eyes(x, -55, 9, 11);
      shape(x, null, '#7a2508', 3, c => { c.moveTo(-9, -30); c.lineTo(-3, -26); c.lineTo(3, -30); c.lineTo(9, -26); c.moveTo(0, -78); c.lineTo(0, -90); }); shape(x, '#ffee58', '#7a2508', 2, oval(0, -93, 5.5, 5.5)); } },
    run: { w: 80, h: 80, hp: 1, v: 0.165, r: 28, pts: 15, col: ['#ffee58', '#ffffff'], paint: x => {
      shape(x, '#37474f', '#14182c', 3, oval(0, -14, 14, 14)); shape(x, '#90a4ae', null, 0, oval(0, -14, 5, 5)); shape(x, '#ffd600', '#7a5c00', 3.5, c => { c.moveTo(-26, -28); c.quadraticCurveTo(-28, -68, 0, -70); c.quadraticCurveTo(28, -68, 26, -28); c.closePath(); });
      eyes(x, -48, 9, 11); shape(x, null, '#7a5c00', 4, c => { c.moveTo(-20, -63); c.lineTo(-6, -56); c.moveTo(20, -63); c.lineTo(6, -56); }); } },
    drone: { w: 120, h: 70, hp: 2, v: 0.1, r: 34, pts: 20, fly: 95, col: ['#4dd0e1', '#ffffff'], paint: x => {
      [-1, 1].forEach(s => { shape(x, null, '#37474f', 6, c => { c.moveTo(s * 18, -34); c.lineTo(s * 42, -46); }); shape(x, 'rgba(180,230,240,.75)', '#37474f', 1.5, oval(s * 42, -51, 17, 4.5)); });
      shape(x, '#26c6da', '#0b4f5a', 3.5, oval(0, -28, 27, 22)); shape(x, '#fff', '#0b4f5a', 2.5, oval(0, -29, 14, 13)); shape(x, '#e11d48', null, 0, oval(0, -27, 7, 7)); shape(x, '#fff', null, 0, oval(2.5, -30, 2.3, 2.3)); } },
    tank: { w: 130, h: 110, hp: 8, v: 0.048, r: 46, pts: 40, col: ['#8bc34a', '#dcedc8'], paint: x => {
      shape(x, '#263238', '#0b0f14', 3, boxPath(-52, -26, 104, 26, 12)); for (let i = -2; i <= 2; i++) shape(x, '#78909c', null, 0, oval(i * 20, -13, 7, 7));
      shape(x, '#7cb342', '#33501a', 4, boxPath(-42, -84, 84, 60, 16)); eyes(x, -64, 10, 15);
      shape(x, '#b0bec5', '#37474f', 4, c => { c.moveTo(-30, -48); c.lineTo(30, -48); c.lineTo(26, -20); c.quadraticCurveTo(0, -4, -26, -20); c.closePath(); }); shape(x, '#c8102e', '#37474f', 2, poly([[0, -44], [12, -31], [0, -18], [-12, -31]])); } },
    throw: { w: 110, h: 110, hp: 4, v: 0.075, r: 40, pts: 30, col: ['#ba68c8', '#ffffff'], paint: x => {
      [-1, 1].forEach(s => shape(x, '#5b3a73', '#1c0c29', 3, boxPath(s * 18 - 9, -18, 18, 18, 5))); shape(x, '#ab47bc', '#4a1259', 3.5, c => { c.moveTo(-34, -14); c.quadraticCurveTo(-42, -80, 0, -84); c.quadraticCurveTo(42, -80, 34, -14); c.closePath(); });
      eyes(x, -58, 9, 12, '#e11d48'); shape(x, '#14182c', null, 0, oval(0, -32, 14, 9)); shape(x, null, '#5b3a73', 10, c => { c.moveTo(32, -56); c.lineTo(42, -82); }); shape(x, '#23263a', '#0a0c18', 3, oval(42, -92, 13, 13)); shape(x, '#ff9800', null, 0, oval(48, -105, 4, 4)); } },
    shield: { w: 100, h: 100, hp: 3, v: 0.07, r: 38, pts: 35, col: ['#2b8cff', '#e8f4ff'], paint: x => {
      [-1, 1].forEach(s => shape(x, '#37474f', '#14182c', 3, boxPath(s * 17 - 9, -20, 18, 20, 5))); shape(x, '#2b6fd6', '#0c2a5c', 3.5, boxPath(-34, -84, 68, 68, 15)); shape(x, '#6fb0ff', null, 0, boxPath(-28, -79, 56, 12, 6)); shape(x, '#14182c', null, 0, boxPath(-26, -64, 52, 20, 8)); [-1, 1].forEach(s => shape(x, '#7df3ff', null, 0, boxPath(s * 12 - 7, -59, 14, 9, 4)));
      shape(x, '#ffd23c', '#0c2a5c', 2.5, c => star5(c, 0, -30, 11)); shape(x, null, '#0c2a5c', 4, c => { c.moveTo(0, -84); c.lineTo(0, -94); }); } },
    split: { w: 110, h: 100, hp: 4, v: 0.08, r: 40, pts: 35, col: ['#d94bff', '#ffd6ff'], paint: x => {   // two robots in one
      [-1, 1].forEach(s => { shape(x, '#37474f', '#14182c', 3, oval(s * 22, -12, 14, 12)); shape(x, s < 0 ? '#b23be0' : '#ff5fc4', '#4a0f5c', 3.5, c => { c.moveTo(s * 2, -20); c.lineTo(s * 2, -78); c.quadraticCurveTo(s * 42, -86, s * 44, -46); c.quadraticCurveTo(s * 44, -20, s * 2, -20); }); shape(x, '#fff', '#14182c', 2, oval(s * 21, -54, 11, 12)); shape(x, '#14182c', null, 0, oval(s * 19, -51, 5, 6)); shape(x, null, '#4a0f5c', 4.5, c => { c.moveTo(s * 34, -74); c.lineTo(s * 10, -66); }); });
      shape(x, null, '#fff27a', 5, c => { c.moveTo(0, -84); [[-6, -70], [6, -58], [-6, -46], [6, -34], [0, -18]].forEach(p => c.lineTo(p[0], p[1])); }); } },
    boss: { w: 300, h: 260, hp: 45, v: 0.06, r: 105, pts: 300, col: ['#ff1744', '#ffea00', '#ffffff'], paint: x => {   // the giant robot scorpion
      shape(x, null, '#5b1020', 26, c => { c.moveTo(0, -110); c.quadraticCurveTo(-10, -225, 62, -222); }); shape(x, null, '#c8102e', 18, c => { c.moveTo(0, -110); c.quadraticCurveTo(-10, -225, 62, -222); }); shape(x, '#ffd54f', '#5b1020', 4, poly([[56, -242], [108, -214], [62, -200]]));
      [-1, 1].forEach(s => { [0, 1, 2].forEach(i => shape(x, null, '#5b1020', 11, c => { c.moveTo(s * 48, -60 + i * 10); c.lineTo(s * (92 + i * 10), -76 + i * 26); c.lineTo(s * (106 + i * 9), -8 + i * 3); })); shape(x, null, '#5b1020', 20, c => { c.moveTo(s * 50, -92); c.lineTo(s * 104, -122); }); shape(x, '#e11d38', '#5b1020', 5, c => { c.moveTo(s * 96, -108); c.quadraticCurveTo(s * 98, -172, s * 142, -168); c.lineTo(s * 122, -140); c.lineTo(s * 148, -134); c.quadraticCurveTo(s * 138, -100, s * 96, -108); }); });
      shape(x, '#e11d38', '#5b1020', 6, oval(0, -70, 72, 58)); shape(x, '#ff6b7d', null, 0, oval(-20, -98, 26, 11, -0.4)); eyes(x, -82, 17, 25, '#14182c'); shape(x, null, '#5b1020', 7, c => { c.moveTo(-46, -112); c.lineTo(-14, -98); c.moveTo(46, -112); c.lineTo(14, -98); });
      shape(x, '#2b0a12', '#5b1020', 3, boxPath(-32, -52, 64, 22, 9)); for (let i = -2; i <= 2; i++) shape(x, '#fff', null, 0, poly([[i * 12 - 5, -51], [i * 12 + 5, -51], [i * 12, -40]])); } },
    gift: { w: 90, h: 130, hp: 1, r: 38, col: ['#ffd54f', '#ff5fa2', '#4dd0e1'], paint: x => {
      shape(x, null, '#6b7280', 2, c => { c.moveTo(-32, -92); c.lineTo(-12, -36); c.moveTo(32, -92); c.lineTo(12, -36); }); for (let i = 0; i < 4; i++) shape(x, i % 2 ? '#fff' : '#c8102e', '#5b1020', 1.5, c => { c.moveTo(0, -128); c.quadraticCurveTo(-40 + i * 20, -122, -40 + i * 20, -90); c.lineTo(-20 + i * 20, -90); c.quadraticCurveTo(-20 + i * 20, -122, 0, -128); });
      shape(x, '#ff5fa2', '#8c1450', 3, boxPath(-21, -40, 42, 38, 5)); x.fillStyle = '#ffd54f'; x.fillRect(-5, -39, 10, 36); x.fillRect(-20, -26, 40, 9); } },
    bomb: { w: 50, h: 56, hp: 1, r: 27, col: ['#ff9800', '#ffeb3b'], paint: x => { shape(x, '#23263a', '#0a0c18', 3, oval(0, -22, 19, 19)); shape(x, 'rgba(255,255,255,.4)', null, 0, oval(-6, -29, 6, 4, -0.5)); shape(x, null, '#a16207', 4, c => { c.moveTo(8, -39); c.quadraticCurveTo(14, -48, 20, -45); }); shape(x, '#ff9800', '#ffeb3b', 3, oval(21, -46, 4, 4)); } }
  };
  Object.keys(BOTS).forEach(k => { const b = BOTS[k]; PROPS['bot:' + k] = [b.w + 14, b.h + 10, k === 'boss' ? 1.4 : 1.8, b.paint]; });

  const FPLACES = ['شاطئ مطرح', 'جبال نزوى', 'صحراء الليل'];
  function fortBack(g, i) {   // everything that does not move, painted once
    const key = i + '|' + g.W + '|' + g.H + '|' + DPR;
    if (g._fb && g._fb.key === key) return g._fb.c;
    const { W, H, S } = g, hor = g.hor, wall = g.wall, c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    const x = c.getContext('2d'); x.scale(DPR, DPR);
    const grad = (a, b, y0, y1) => { const q = x.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    const at = (px, py, k, n) => { const p = propPic(n); x.drawImage(p.c, px - p.w * k / 2, py - p.h * k + p.low * k, p.w * k, p.h * k); };
    x.fillStyle = [grad('#2f9fe8', '#d3f2ff', 0, hor), grad('#f58a4b', '#ffe3ae', 0, hor), grad('#0b1040', '#4a3a86', 0, hor)][i]; x.fillRect(0, 0, W, hor + 2);
    if (i === 2) { x.fillStyle = '#fff'; for (let k = 0; k < 70; k++) { x.globalAlpha = 0.35 + 0.6 * hash(k); circle(x, hash(k + 3) * W, hash(k + 40) * hor * 0.8, (0.6 + hash(k + 7)) * S); } x.globalAlpha = 1; x.fillStyle = '#fff1b8'; circle(x, W * 0.8, hor * 0.42, 24 * S); x.fillStyle = '#171a52'; circle(x, W * 0.8 + 10 * S, hor * 0.42 - 5 * S, 20 * S); }
    else { x.fillStyle = '#fff1a8'; [[2, 0.2], [1.4, 0.35], [1, 1]].forEach(([r, a]) => { x.globalAlpha = a; circle(x, W * 0.78, hor * 0.5, 24 * S * r); }); x.globalAlpha = 1; x.fillStyle = '#fff'; x.globalAlpha = 0.9; [[0.12, 0.62, 0.8], [0.5, 0.5, 0.6]].forEach(([a, b, k]) => { x.globalAlpha = 1; cloud(x, a * W, b * hor, k * S); }); x.globalAlpha = 1; }
    const peaks = (n, h, col, dark, sd) => { const P = []; for (let k = 0; k <= n; k++) { const r = Math.abs(Math.sin((k + 1) * sd) * 43.7) % 1; P.push([k * W / n, hor - h * S * (k % 2 ? 0.6 + 0.4 * r : 0.2 + 0.3 * r)]); } shape(x, col, null, 0, poly([[0, hor + 2]].concat(P, [[W, hor + 2]]))); P.forEach((p, k) => { if (k % 2 && P[k + 1]) shape(x, dark, null, 0, poly([p, P[k + 1], [P[k + 1][0], hor + 2], [p[0], hor + 2]])); }); };
    const nn = Math.max(6, Math.round(W / (62 * S)) & ~1);
    if (i === 0) { peaks(nn, 70, '#b08f78', '#96755f', 2.3); x.fillStyle = grad('#1f9bb5', '#4fc3d6', hor - 26 * S, hor + 26 * S); x.fillRect(0, hor - 26 * S, W, 54 * S); at(W * 0.18, hor + 6 * S, 0.34 * S, 'dhow'); at(W * 0.62, hor - 4 * S, 0.22 * S, 'dhow'); }
    if (i === 1) { peaks(nn, 120, '#a8765a', '#8a5a43', 3.1); peaks(nn + 4, 70, '#875338', '#6d3f28', 4.7); }
    if (i === 2) { [[56, '#3a2f6b', 1], [30, '#4d3b76', 3]].forEach(([h, col, p]) => shape(x, col, null, 0, k => { k.moveTo(0, hor + 2); for (let a = 0; a <= W + 8; a += 8) k.lineTo(a, hor - h * S * (0.6 + 0.4 * Math.sin(a / W * 7 + p))); k.lineTo(W + 8, hor + 2); })); }
    const top = i === 0 ? hor + 24 * S : hor;
    x.fillStyle = [grad('#f6dca4', '#e3b56c', top, wall), grad('#d9b27c', '#b98852', top, wall), grad('#7a5f92', '#4d3a6e', top, wall)][i]; x.fillRect(0, top, W, H - top);
    if (i === 0) { x.fillStyle = 'rgba(255,255,255,.8)'; for (let a = 0; a < W; a += 26 * S) { x.beginPath(); x.ellipse(a + 13 * S, top, 15 * S, 3.5 * S, 0, 0, TAU); x.fill(); } }
    // three paths lead to the fort
    [-0.62, 0, 0.62].forEach(p => { const a = g.at(p, 1), b = g.at(p, 0); x.fillStyle = ['rgba(190,135,70,.28)', 'rgba(110,65,30,.25)', 'rgba(20,10,50,.25)'][i]; x.beginPath(); x.moveTo(a[0] - 9 * S, a[1]); x.lineTo(a[0] + 9 * S, a[1]); x.lineTo(b[0] + 44 * S, b[1] + 60 * S); x.lineTo(b[0] - 44 * S, b[1] + 60 * S); x.fill(); });
    for (let k = 0; k < 40; k++) { const d = hash(k + 5), p = g.at(hash(k) * 2.4 - 1.2, d); x.fillStyle = ['rgba(150,100,40,.35)', 'rgba(80,45,20,.35)', 'rgba(20,10,50,.35)'][i]; x.beginPath(); x.ellipse(p[0], p[1], 5 * S * p[2] * (1 + hash(k + 2)), 2.2 * S * p[2], 0, 0, TAU); x.fill(); }
    const deco = [['date', 'h1', 'coco', 'date'], ['date', 'tower', 'ghaf', 'date'], ['tent', 'camel', 'ghaf', 'date']][i];
    [[-1.32, 0.86], [1.34, 0.72], [-1.4, 0.45], [1.42, 0.3]].forEach(([p, d], k) => { const q = g.at(p, d); at(q[0], q[1], q[2] * 0.72 * S, deco[k]); });
    if (i === 2) { x.fillStyle = 'rgba(14,12,60,.28)'; x.fillRect(0, hor - 60 * S, W, H); }
    g._fb = { key, c }; return c;
  }
  function fortWall(g, x) {   // the wall that Adam stands behind
    const { W, H, S } = g, y = g.wall + 34 * S, n = Math.ceil(W / (46 * S)) + 1, w = W / (n - 0.4);
    for (let i = 0; i < n; i++) shape(x, '#d9ae76', '#8a6233', 3, c => { const a = i * w - 2 * S; c.moveTo(a, y + 4); c.lineTo(a, y - 16 * S); c.arc(a + w * 0.3, y - 16 * S, w * 0.3, Math.PI, 0); c.lineTo(a + w * 0.6, y + 4); });
    x.fillStyle = '#cf9f63'; x.fillRect(0, y, W, H - y); x.fillStyle = '#8a6233'; x.fillRect(0, y, W, 3);
    x.strokeStyle = 'rgba(110,70,30,.35)'; x.lineWidth = 2; x.beginPath(); for (let r = 0; r * 24 * S < H - y; r++) { const b = y + (r + 1) * 24 * S; x.moveTo(0, b); x.lineTo(W, b); for (let a = (r % 2) * 32 * S; a < W; a += 64 * S) { x.moveTo(a, b - 24 * S); x.lineTo(a, b); } } x.stroke();
    // every lost heart leaves a hole in the wall
    for (let i = 0; g.M && i < Math.min(5, g.maxLives - g.lives); i++) { const q = [0.16, 0.82, 0.32, 0.68, 0.06][i] * W, v = y + (26 + 16 * hash(i + 3)) * S; shape(x, '#5c3a1c', '#3c2410', 2.5 * S, c => { for (let k = 0; k < 9; k++) { const a = k * TAU / 9, r = (13 + 11 * hash(k + i * 11)) * S; c.lineTo(q + Math.cos(a) * r * 1.4, v + Math.sin(a) * r * 0.8); } c.closePath(); }); shape(x, null, '#3c2410', 2.5 * S, c => { [-1, 1].forEach(d => { c.moveTo(q + d * 20 * S, v); c.lineTo(q + d * 38 * S, v - 9 * S); c.lineTo(q + d * 50 * S, v + 5 * S); c.lineTo(q + d * 66 * S, v - 3 * S); }); }); }
  }

  const FUPS = {   // chosen after each level
    dmg: ['💥', 'كور أقوى', 'ضرر أكثر'], rate: ['🔥', 'رمي أسرع', 'كور أكثر بالثانية'], twin: ['✌️', 'مدفع إضافي', 'كورة زيادة كل رمية'],
    boom: ['🧨', 'كور متفجرة', 'تصيب اللي حولها'], heart: ['❤️', 'صلّح القلعة', 'قلب زيادة'], bomb: ['💣', 'قنبلة أسرع', 'تتعبى أسرع'], slow: ['🧊', 'رمل ثقيل', 'الروبوتات أبطأ']
  };
  const FMODE = {
    mid: { sp: 1.12, hp: 1.15, gh: 0.23, gq: 0.056, gs: 0.05, sw: 1.65, lives: 4, mul: 0.75, x: 0 },
    hard: { sp: 1.24, hp: 1.22, gh: 0.26, gq: 0.075, gs: 0.056, sw: 1.9, lives: 3, mul: 1, x: 3 },
    max: { sp: 1.3, hp: 1.28, gh: 0.28, gq: 0.09, gs: 0.06, sw: 1.98, lives: 3, mul: 1.3, x: 5 }
  };
  const FLEVELS = 15;
  const fortStars = m => Store.get('fort_st_' + m, []) || [];
  const fortPic = charPic('a', 280, (x, k) => { x.translate(118, 392); x.scale(1.9, 1.9); drawAdam(x, k); x.save(); x.translate(58, -36); x.scale(0.62, 0.62); drawCannon(x, k, 0.35); x.restore(); });
  FACES.fort = face('a', (x, k) => { shape(x, (FCOL[k] || FCOL.scout).shirt, 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-60, -40); c.quadraticCurveTo(-50, -84, -14, -90); c.lineTo(14, -90); c.quadraticCurveTo(50, -84, 60, -40); }); drawHead(x, 'adam', k, { happy: 1 }); });

  const fort = {
    id: 'fort', title: "Adam's Fort Hero", ar: 'قلعة آدم', icon: '🏰', scoreIcon: '💥', accent: '#38a3ff', song: 'fort', day: true, special: '💣',
    hint: '👆 المس الروبوتات عشان ترمي عليها — واحمِ القلعة! لا ترمي على الجمل 🐪',
    stars: [600, 3000, 8000], levels: FLEVELS,
    modes: [{ k: 'mid', e: '😎', ar: 'وسط' }, { k: 'hard', e: '🔥', ar: 'صعب' }, { k: 'max', e: '💀', ar: 'مستحيل' }],
    tierNow(g) { return modeTier(this, g); },
    art: fortPic,
    skins: [{ e: '⭐', k: 'scout', need: 0, n: 'آدم' }, { e: '⚽', k: 'oman', need: 600, n: 'المنتخب' }, { e: '🕌', k: 'dishdasha', need: 2500, n: 'الدشداشة' }, { e: '👑', k: 'king', need: 6000, n: 'الملك' }],
    howto: [['👆', 'المس واسحب — المدفع يرمي مكان إصبعك'], ['🎁', 'ارمِ الصندوق الطاير وخذ قوة'], ['💣', 'اضغط القنبلة لما تمتلي وتنظف الساحة'], ['🛡️', 'روبوت الدرع: اكسر درعه أول. والبنفسجي ينقسم اثنين!'], ['🦂', 'العقرب يجي كل ٥ مراحل — وكل مرة أخطر!']],

    init(g) {
      const m = modeOf(this), M = Object.assign({}, FMODE[m]);
      g.mode = m; g.M = M; g.lives = M.lives; g.maxLives = M.lives; g.nit = 0; g.keys = {};
      g.en = []; g.shots = []; g.up = { dmg: 0, rate: 0, twin: 0, boom: 0, bomb: 0, slow: 0 }; g.fire = false; g.cool = 0; g.kick = 0; g.kills = 0; g.camelT = 9; g.giftT = 8; g.pick3 = null; g.cheer = 0; g._fb = null;
      this.resize(g); g.ax = g.W / 2; g.ay = lerp(g.hor, g.wall, 0.5); g.ang = 0;
      const L = clamp(Store.get('lv_fort_' + m, 1) | 0, 1, FLEVELS);
      ['dmg', 'rate', 'twin', 'rate', 'boom', 'dmg', 'bomb', 'rate', 'twin', 'dmg', 'slow', 'rate', 'boom', 'dmg'].slice(0, Math.floor((L - 1) * 0.8)).forEach(k => g.up[k]++);   // starting later: some powers are ready
      g.level = L; this.begin(g, L);
    },
    resize(g, fx, fy) {
      g.hor = Math.round(g.H * 0.27); g.wall = Math.round(g.H * 0.83); g._fb = null;
      const near = 1, far = 1 / 3.4;
      g.at = (ex, d) => { const p = 1 / (1 + 2.4 * d), f = (p - far) / (near - far); return [g.W / 2 + ex * Math.min(g.W * 0.44, 460 * g.S) * (0.42 + 0.58 * f), g.hor + 14 * g.S + (g.wall - g.hor - 14 * g.S) * f, p]; };
      if (fx && g.ax) { g.ax *= fx; g.ay *= fy; g.shots = []; }
    },
    begin(g, L) {
      g.L = L; g.lost = 0; g.done = false; g.xp = 0;
      const pool = ['bot', 'bot'];
      pool.push('run'); if (L >= 2) pool.push('drone'); if (L >= 3) pool.push('tank', 'bot'); if (L >= 5) pool.push('throw', 'run'); if (L >= 9) pool.push('drone', 'throw', 'tank');
      g.boss = null; g.bossDue = L % 5 === 0;
      const X = L + g.M.x; if (X >= 7) pool.push('shield', 'bot'); if (X >= 10) pool.push('split', 'bot'); if (X >= 14) pool.push('split', 'tank'); if (g.tierSet) g.climb(modeTier(this, g), ['', '', 'دروع وانقسام!', 'أمواج ما توقف!', 'آخر امتحان للقلعة!'][modeTier(this, g) - 1]);
      const n = Math.min(54, Math.round((8 + L * 2) * (0.6 + 0.4 * g.M.sw))) - (g.bossDue ? 6 : 0);
      g.wave = Array.from({ length: n }, (_, i) => i === 2 && L > 1 ? pool[Math.min(pool.length - 1, L)] : pick(pool)); g.total = n + (g.bossDue ? 8 : 0); g.gone = 0; g.spawnT = 1.2;
      if (!g.bossDue) g.banner('المرحلة ' + L, 'arc-b-lvl');
      if (L === 1 || L % 5 === 1) g.later(1.3, () => g.banner(FPLACES[Math.floor((L - 1) / 5) % 3], 'arc-b-small'));
      if (g.bossDue) { Sound.sfx.alarm(); g.later(0.2, () => { strip(['العقرب الآلي', 'العقرب القاذف', 'ملك العقارب'][Math.min(2, L / 5 - 1)], ['يرمي قنابل — فجّرها بالجو!', 'ثلاث قنابل مرة وحدة!', 'قنابل ودروع وغضب!'][Math.min(2, L / 5 - 1)], '#ff1744', '🦂'); }); els.bossname.textContent = ['العقرب الآلي', 'العقرب القاذف', 'ملك العقارب'][Math.min(2, L / 5 - 1)]; }
    },
    foe(g, k, ex, d) {
      const B = BOTS[k], hp = k === 'boss' ? B.hp * 1.4 * g.M.hp * (1 + (g.L - 5) * g.M.gh + (g.L - 5) * (g.L - 5) * g.M.gq) : Math.max(1, B.hp * g.M.hp * (1 + (g.L - 1) * g.M.gh + (g.L - 1) * (g.L - 1) * g.M.gq));
      const e = { k, x: ex === undefined ? rand(-0.95, 0.95) : ex, d: d === undefined ? 1 : d, hp, max: hp, v: B.v * g.M.sp * (1 + g.L * g.M.gs) * rand(0.9, 1.1), t: rand(0, 6), hit: 0, fly: B.fly || 0, th: 2 }; if (k === 'shield') e.sh = 2 + Math.floor(g.L / 5);
      g.en.push(e); return e;
    },
    pos(g, e) { const p = g.at(e.x, e.d), k = p[2] * g.S * 1.25; return { x: p[0], y: p[1] - (e.fly ? (e.fly + 14 * Math.sin(e.t * 3)) * k : 0) - (e.lift || 0) * k, k, gy: p[1] }; },

    pointer(g, type, px, py, pt) {
      if (g.pick3) {
        if (type === 'down' && g.pick3.t > 0.45) { const i = this.cards(g).findIndex(c => px > c.x && px < c.x + c.w && py > c.y && py < c.y + c.h); if (i >= 0) this.choose(g, i); }
        g.fire = false; return;
      }
      if (type === 'up') { g.fire = false; return; }
      g.ax = px; g.ay = Math.min(py - (pt === 'mouse' ? 0 : 26 * g.S), g.wall - 6 * g.S);   // a little above the finger, so that you can see
      if (type === 'down' || pt !== 'mouse') g.fire = true;
    },
    key(g, type, k) {
      const d = type === 'down', m = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', ' ': 'f' }[k];
      if (g.pick3) { if (d && k >= '1' && k <= '3') this.choose(g, +k - 1); return true; }
      if (m) { g.keys[m] = d; return true; }
      if (d && (k === 'b' || k === 'B' || k === 'Enter')) { this.nitro(g); return true; }
      return false;
    },
    nitro(g) {   // the big bomb
      if (g.nit < 1 || g.pick3) return;
      g.nit = 0; g.flash('#fff7d0', 0.7); g.shake(16 * g.S, 0.5); Sound.sfx.explode(true); buzz(120); g.banner('💣 بووم!', 'arc-b-boss');
      g.stop(0.09); g.punch(0.1); for (let i = 0; i < 9; i++) g.later(i * 0.05, () => { const p = g.at(rand(-1, 1), rand(0.05, 0.9)); g.boom(p[0], p[1] - 20 * g.S, 95 * g.S * p[2] + 20, 0, { clean: true }); });
      g.en.slice().forEach(e => { if (e.k !== 'gift' && e.k !== 'camel') this.damage(g, e, e.k === 'boss' ? 14 : 99); });
    },
    choose(g, i) {
      const k = g.pick3.keys[i]; if (!k) return;
      if (k === 'heart') g.heal(); else g.up[k]++;
      Sound.sfx.power(); g.pick3 = null; g.level = g.L; g.setLevel(g.L + 1); this.begin(g, g.L + 1);
    },
    cards(g) {
      const { W, H, S } = g, w = Math.min(W * 0.29, 150 * S), h = w * 1.42, gap = Math.min(W * 0.025, 14 * S), x0 = W / 2 - w * 1.5 - gap, y = H * 0.5 - h * 0.4;
      return [0, 1, 2].map(i => ({ x: x0 + i * (w + gap), y, w, h }));
    },
    shoot(g) {
      const S = g.S, n = 1 + g.up.twin + (g.has('triple') ? 2 : 0), cx = g.W / 2, cy = g.wall + 40 * S, a = Math.atan2(g.ax - cx, cy - g.ay), dm = 1 + g.up.dmg * 0.5;
      for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * 0.085, r = 100 * S; g.shots.push({ x: cx + Math.sin(b) * r, y: cy - Math.cos(b) * r, vx: Math.sin(b) * 1150 * S, vy: -Math.cos(b) * 1150 * S, dm, aim: g.ay }); }
      g.kick = 1; g.ang = a; Sound.sfx.shoot(); { const fx = cx + Math.sin(a) * 112 * S, fy = cy - Math.cos(a) * 112 * S; g.burst(fx, fy, { n: 1, light: true, colors: ['#ffc21a'], size: 46 * S, life: 0.09 }); g.burst(fx, fy, { n: 2, smoke: true, colors: ['#f4ead6'], speed: 70 * S, vx: Math.sin(a) * 120 * S, vy: -Math.cos(a) * 120 * S, size: 9 * S, life: 0.4 }); }
    },
    damage(g, e, n, sx, sy) {
      const S = g.S, B = BOTS[e.k], p = this.pos(g, e); e.hit = 0.12;
      if (e.sh > 0 && n < 50) { e.sh--; const hx = p.x, hy = p.y - 40 * p.k; g.hit(sx || hx, sy || hy, '#7df3ff', 1.3); Sound.sfx.shield(); if (e.sh <= 0) { g.text(hx, hy - 50 * p.k, 'انكسر الدرع!', '#7df3ff', 20 * S); g.burst(hx, hy, { n: 14, confetti: true, colors: ['#7df3ff', '#ffffff', '#2b8cff'], speed: 300 * S, grav: 500 * S, size: 8 * S * p.k + 3, life: 0.7 }); Sound.sfx.explode(); g.stop(0.03); } return; }
      e.hp -= n;
      const mx = p.x, my = p.y - B.h * 0.45 * p.k;
      if (e.hp > 0) { Sound.sfx.hit(); g.hit(sx || mx, sy || my, B.col[0], 0.9); if (e.k !== 'boss' && e.k !== 'tank') e.d = Math.min(1, e.d + 0.004); return; }
      const i = g.en.indexOf(e); if (i >= 0) g.en.splice(i, 1);
      Sound.sfx.explode(e.k === 'boss');
      g.burst(mx, my, { n: e.k === 'boss' ? 90 : 18, colors: B.col.concat('#37474f'), speed: (e.k === 'boss' ? 520 : 260) * S, grav: 420 * S, size: 7 * S * (0.6 + p.k), life: 0.7, confetti: true });
      g.boom(mx, my, Math.min(150 * S, B.w * p.k * 0.62 + 10), 0, { clean: true }); if (e.k === 'tank' || e.k === 'split') { g.stop(0.045); g.shake(6 * S, 0.2); }
      if (e.k === 'split') [-1, 1].forEach(q => { const c = this.foe(g, 'run', clamp(e.x + q * 0.22, -0.95, 0.95), Math.min(1, e.d + 0.05)); c.extra = true; });
      if (e.k === 'gift') { this.gift(g, mx, my); return; }
      if (e.k === 'bomb') { g.add(5, mx, my, '#ffcc80'); return; }
      g.kills++; g.nit = Math.min(1, g.nit + (0.03 + 0.012 * g.up.bomb) / g.M.sw * (e.k === 'tank' ? 2 : 1));
      g.mult = g.kills >= 40 ? 4 : g.kills >= 20 ? 3 : g.kills >= 8 ? 2 : 1;
      g.add(Math.round(B.pts * g.mult * g.M.mul), mx, my, '#ffe082');
      if (e.k === 'boss') { g.boss = null; g.bossDue = false; g.bossBar(null); g.gone += 8; g.cheer = 2.5; g.shake(20 * S, 0.8); g.stop(0.15); g.slowly(1.2); g.punch(0.14); for (let q = 0; q < 6; q++) g.later(q * 0.14, () => g.boom(mx + rand(-90, 90) * S, my + rand(-80, 60) * S, 70 * S)); g.banner('🏆 هزمت العقرب!', 'arc-b-lvl'); g.en.slice().forEach(q => { if (q.k !== 'gift' && q.k !== 'camel') this.damage(g, q, 99); }); }
      else if (!e.extra) g.gone++;
    },
    gift(g, x, y) {
      const k = pick(['freeze', 'triple', 'rapid', 'triple', 'freeze'].concat(g.lives < g.maxLives ? ['heart', 'heart'] : []));
      Sound.sfx.power();
      if (k === 'heart') { g.heal(); g.banner('❤️ قلب زيادة!', 'arc-b-small'); }
      if (k === 'freeze') { g.power('freeze', '❄️', 5); g.banner('❄️ تجميد!', 'arc-b-small'); g.flash('#b3ecff', 0.4); }
      if (k === 'triple') { g.power('triple', '🎯', 8); g.banner('🎯 رمية ثلاثية!', 'arc-b-small'); }
      if (k === 'rapid') { g.power('rapid', '🔥', 7); g.banner('🔥 رمي سريع!', 'arc-b-small'); }
    },
    broke(g) {   // the wall shakes and pushes the nearest ones back: a moment to breathe
      g.kills = 0; g.mult = 1; g.lost++; g.hurt(); g.en.forEach(e => { if (e.k !== 'boss' && e.k !== 'bomb' && e.k !== 'camel' && e.k !== 'gift' && e.d < 0.5) e.d = Math.min(0.62, e.d + 0.24); });
      g.burst(g.W / 2, g.wall, { n: 1, ring: true, colors: ['#ffe082'], size: g.W * 0.6, life: 0.5 }); g.spawnT = Math.max(g.spawnT, 1);
    },

    update(g, dt) {
      const S = g.S;
      if (g.kick > 0) g.kick = Math.max(0, g.kick - dt * 9);
      if (g.cheer > 0) g.cheer -= dt;
      if (g.pick3) { g.pick3.t += dt; return; }
      const K = g.keys, sp = 620 * S * dt;
      if (K.l) g.ax -= sp; if (K.r) g.ax += sp; if (K.u) g.ay -= sp; if (K.d) g.ay += sp;
      g.ax = clamp(g.ax, 0, g.W); g.ay = clamp(g.ay, g.hor * 0.35, g.wall - 6 * S);
      { const a = Math.atan2(g.ax - g.W / 2, g.wall + 40 * S - g.ay); g.ang += (a - g.ang) * Math.min(1, 18 * dt); }
      g.cool -= dt;
      if ((g.fire || K.f) && g.cool <= 0) { g.cool = 1 / ((4.6 + g.up.rate * 0.9) * (g.has('rapid') ? 1.8 : 1)); this.shoot(g); }

      // who comes next?
      const ice = g.has('freeze') ? 0.18 : 1, slow = ice * Math.pow(0.9, g.up.slow);
      g.spawnT -= dt * (g.has('freeze') ? 0.3 : 1);
      if (g.wave.length && g.spawnT <= 0 && !(g.bossDue && !g.boss && g.wave.length < 5)) { this.foe(g, g.wave.pop()); g.spawnT = Math.max(0.6, 1.8 - g.L * 0.075) / g.M.sw * rand(0.6, 1.3); }
      if (g.bossDue && !g.boss && g.wave.length < 5) { g.boss = this.foe(g, 'boss', 0, 1); g.bossBar(1); Sound.sfx.alarm(); g.shake(14 * S, 0.6); g.punch(0.06); }
      if ((g.giftT -= dt) <= 0) { g.giftT = rand(11, 17); const s = pick([-1, 1]); const e = this.foe(g, 'gift', -s * 1.25, 0.5); e.hp = 1; e.vx = s * 0.22; e.lift = 150; }
      if (g.L >= 3 && (g.camelT -= dt) <= 0) { g.camelT = rand(12, 20); const s = pick([-1, 1]); g.en.push({ k: 'camel', x: -s * 1.4, d: rand(0.3, 0.6), hp: 9, vx: s * 0.2, t: 0, hit: 0, v: 0 }); }

      for (let i = g.en.length - 1; i >= 0; i--) {
        const e = g.en[i]; if (!e) continue;
        e.t += dt * ice; if (e.hit > 0) e.hit -= dt;
        if (e.k === 'gift' || e.k === 'camel') { e.x += e.vx * dt; if (Math.abs(e.x) > 1.5) g.en.splice(i, 1); continue; }
        if (e.k === 'bomb') { e.f += dt / 2.1 * slow; e.d = lerp(e.d0, 0, e.f); if (e.x1 !== undefined) e.x = lerp(e.x0, e.x1, e.f); e.lift = 150 * Math.sin(clamp(e.f, 0, 1) * Math.PI); if (e.f >= 1) { g.en.splice(i, 1); const p = g.at(e.x, 0); g.boom(p[0], p[1], 70 * S); Sound.sfx.explode(); this.broke(g); if (!g.lives) return; } continue; }
        if (e.k === 'boss') {
          if (e.d > 0.42) e.d -= e.v * dt * slow * 1.5; else e.d -= 0.0075 * dt * slow * g.M.sp;
          e.x = Math.sin(e.t * 0.55) * 0.55;
          if (e.hp < e.max * 0.4 && !e.mad) { e.mad = true; g.banner('😡 غضب!', 'arc-b-boss'); g.flash('#ff1744', 0.3); g.shake(12 * S, 0.5); Sound.sfx.alarm(); }
          if ((e.th -= dt * slow) <= 0) {
            e.th = Math.max(1.6, 3.1 - g.L * 0.06) / g.M.sp * (e.mad ? 0.78 : 1); const act = Math.min(3, g.L / 5), n = act === 1 ? 1 : act === 2 ? (e.mad ? 3 : 2) : 3;
            for (let q = 0; q < n; q++) g.en.push({ k: 'bomb', x: e.x, x0: e.x, x1: clamp(e.x + (q - (n - 1) / 2) * 0.62, -0.95, 0.95), d: e.d, d0: e.d, f: -0.12 * q, hp: 1, t: 0, hit: 0 });
            if (Math.random() < 0.5) this.foe(g, act === 3 && Math.random() < 0.4 ? 'shield' : 'run', clamp(e.x + rand(-0.4, 0.4), -0.9, 0.9), e.d).extra = true;
          }
          g.bossBar(e.hp / e.max);
        } else {
          if (e.k === 'throw' && e.d < 0.5 && e.n !== 0) { if (e.n === undefined) e.n = 3; if ((e.th -= dt * slow) <= 0) { e.th = 2.4 / g.M.sp; e.n--; g.en.push({ k: 'bomb', x: e.x, d: e.d, d0: e.d, f: 0, hp: 1, t: 0, hit: 0 }); } }
          else e.d -= e.v * dt * slow;
          if (e.k === 'drone') e.x = clamp(e.x + Math.cos(e.t * 1.9) * 0.55 * dt * slow, -1, 1);
          if (e.k === 'run') e.x = clamp(e.x + Math.sin(e.t * 4) * 0.35 * dt * slow, -1, 1);
        }
        if (e.d <= 0) {
          g.en.splice(i, 1); const p = g.at(e.x, 0); g.burst(p[0], p[1] - 20 * S, { n: 20, colors: ['#d9ae76', '#8a6233', '#fff'], speed: 260 * S, grav: 500 * S, size: 7 * S, life: 0.6 });
          if (e.k === 'boss') { g.boss = null; g.bossDue = false; g.bossBar(null); g.gone += 8; } else if (!e.extra) g.gone++;
          this.broke(g); if (!g.lives) return;
        }
      }
      // cannon balls
      for (let i = g.shots.length - 1; i >= 0; i--) {
        const b = g.shots[i]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < -20 || b.x < -20 || b.x > g.W + 20) { g.shots.splice(i, 1); continue; }
        let best = null, bd = 1e9;
        for (const e of g.en) {
          const B = e.k === 'camel' ? { h: 150, r: 50 } : BOTS[e.k], p = this.pos(g, e), k = e.k === 'camel' ? p.k * 0.62 : p.k, my = p.y - B.h * 0.45 * k, r = (B.r + 11) * k + 7 * S;
          const q = dist2(b.x, b.y, p.x, my); if (q < r * r && q < bd && (e.k !== 'camel' || Math.abs(b.aim - my) < r)) { best = e; bd = q; }   // only a shot aimed at the camel counts
        }
        if (!best) continue;
        g.shots.splice(i, 1);
        if (best.k === 'camel') { if (best.hit > 0) continue; best.hit = 1; g.kills = 0; g.mult = 1; g.score = Math.max(0, g.score - 20); g.text(b.x, b.y - 20 * S, 'لا! الجمل صديقنا 🐪', '#ff8a80', 22 * S); Sound.sfx.locked(); continue; }
        this.damage(g, best, b.dm, b.x, b.y);
        if (g.up.boom) { const R = (44 + 22 * g.up.boom) * S; g.burst(b.x, b.y, { n: 1, ring: true, colors: ['#ffcc80'], size: R, life: 0.25 }); g.en.slice().forEach(e => { if (e === best || e.k === 'camel' || e.k === 'gift') return; const p = this.pos(g, e); if (dist2(b.x, b.y, p.x, p.y - BOTS[e.k].h * 0.45 * p.k) < R * R) this.damage(g, e, b.dm * 0.5); }); }
      }
      g.score = Math.min(g.score, 99999);   // the most that the scoreboard accepts
      g.xp = clamp(g.gone / g.total, 0, 1);
      if (!g.done && !g.wave.length && !g.bossDue && !g.en.some(e => e.k !== 'gift' && e.k !== 'camel')) this.clear(g);
    },
    clear(g) {
      g.done = true; g.xp = 1; g.cheer = 2; g.fire = false;
      const st = g.lost === 0 ? 3 : g.lost === 1 ? 2 : 1, all = fortStars(g.mode).slice();
      if (g.L <= FLEVELS) { all[g.L - 1] = Math.max(all[g.L - 1] || 0, st); Store.set('fort_st_' + g.mode, all); }
      if (g.L < FLEVELS) Store.set('lv_fort_' + g.mode, g.L + 1);
      Sound.sfx.record(); g.banner(g.L === FLEVELS ? '👑 بطل القلعة!' : '⭐'.repeat(st), 'arc-b-lvl'); g.add(Math.round((40 + 20 * st) * g.M.mul), g.W / 2, g.H * 0.5, '#ffd54f');
      g.burst(g.W / 2, -10, { n: 70, spreadX: g.W / 2, colors: ['#c8102e', '#ffffff', '#009639', '#ffd54f'], speed: 160 * g.S, vy: 140 * g.S, grav: 260 * g.S, size: 9 * g.S, life: 2, confetti: true });
      g.later(1.7, () => { const ks = Object.keys(FUPS).filter(k => k === 'heart' ? g.lives < g.maxLives : g.up[k] < (k === 'twin' ? 2 : k === 'boom' || k === 'slow' ? 4 : 6)).sort(() => Math.random() - 0.5); if (g.lives < g.maxLives) ks.sort((a, b) => (b === 'heart') - (a === 'heart')); g.pick3 = { t: 0, keys: ks.slice(0, 3).sort(() => Math.random() - 0.5), st }; g.shots.length = 0; });
    },

    render(g, ctx) {
      const { W, H, S } = g, C = FCOL[g.skin] || FCOL.scout;
      ctx.drawImage(fortBack(g, Math.floor((g.L - 1) / 5) % 3), 0, 0, W, H);
      const L = g.en.slice().sort((a, b) => b.d - a.d);
      for (const e of L) {
        const p = this.pos(g, e), cam = e.k === 'camel', P = propPic(cam ? 'camel' : 'bot:' + e.k), k = p.k * (cam ? 0.62 : 1) * (e.hit > 0 && !cam ? 1.1 : 1), walk = e.fly || e.k === 'bomb' || e.k === 'gift' ? 0 : Math.abs(Math.sin(e.t * (e.k === 'run' ? 14 : 7))) * 5 * k;
        ctx.fillStyle = 'rgba(0,0,0,.24)'; ctx.beginPath(); ctx.ellipse(p.x, p.gy, P.w * 0.36 * k, 7 * k, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(p.x, p.y - walk); ctx.rotate(e.k === 'gift' ? Math.sin(e.t * 2) * 0.12 : e.k === 'bomb' ? e.t * 5 : Math.sin(e.t * 7) * 0.06); if (cam && e.vx < 0) ctx.scale(-1, 1);
        ctx.drawImage(P.c, -P.w * k / 2, -P.h * k + P.low * k, P.w * k, P.h * k);
        ctx.restore();
        if (e.sh > 0) { ctx.save(); ctx.translate(p.x, p.y - 34 * k); ctx.scale(k * (e.hit > 0 ? 1.12 : 1), k); shape(ctx, 'rgba(110,215,255,.5)', '#eafcff', 4, c => { c.moveTo(-40, -44); c.quadraticCurveTo(0, -60, 40, -44); c.quadraticCurveTo(46, 14, 0, 42); c.quadraticCurveTo(-46, 14, -40, -44); }); shape(ctx, null, 'rgba(255,255,255,.85)', 5, c => { c.moveTo(-27, -36); c.quadraticCurveTo(-30, -6, -18, 14); }); ctx.restore(); }
        if (e.k === 'bomb') { const w = g.at(e.x1 === undefined ? e.x : e.x1, 0); ctx.strokeStyle = 'rgba(255,40,60,' + (0.4 + 0.4 * Math.sin(e.t * 16)) + ')'; ctx.lineWidth = 4 * S; ctx.beginPath(); ctx.ellipse(w[0], w[1] + 4 * S, 34 * S, 10 * S, 0, 0, TAU); ctx.stroke(); }
        if (g.has('freeze') && !cam && e.k !== 'gift') { ctx.globalAlpha = 0.42; ctx.fillStyle = '#9be8ff'; circle(ctx, p.x, p.y - BOTS[e.k].h * 0.45 * k, BOTS[e.k].r * 1.15 * k); ctx.globalAlpha = 1; }
        if (e.max > 3 && e.hp < e.max && e.k !== 'boss' && e.k !== 'gift') { const w = 54 * k; ctx.fillStyle = '#14182c'; ctx.fillRect(p.x - w / 2 - 1.5, p.y - BOTS[e.k].h * k - 11, w + 3, 7); ctx.fillStyle = '#69f0ae'; ctx.fillRect(p.x - w / 2, p.y - BOTS[e.k].h * k - 9.5, w * Math.max(0, e.hp / e.max), 4); }
      }
      for (const b of g.shots) { const f = clamp((b.y - g.hor) / (g.wall - g.hor), 0, 1), r = (6 + 8 * f + g.up.dmg * 0.7) * S; glow(ctx, '#ffb21f', b.x, b.y, r * 2.8, 0.8); ctx.globalAlpha = 0.35; ctx.fillStyle = C.ball[0]; for (let i = 1; i < 4; i++) circle(ctx, b.x - b.vx * i * 0.011, b.y - b.vy * i * 0.011, r * (1 - i * 0.2)); ctx.globalAlpha = 1; circle(ctx, b.x, b.y, r); ctx.fillStyle = C.ball[1]; circle(ctx, b.x - r * 0.25, b.y - r * 0.25, r * 0.5); }
      if (g.state !== 'over' && !g.pick3) {   // aim
        const r = (g.fire ? 19 : 24) * S; ctx.strokeStyle = 'rgba(10,14,40,.6)'; ctx.lineWidth = 6 * S; for (let q = 0; q < 2; q++) { ctx.beginPath(); ctx.arc(g.ax, g.ay, r, 0, TAU); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.moveTo(g.ax + Math.cos(a) * r * 0.6, g.ay + Math.sin(a) * r * 0.6); ctx.lineTo(g.ax + Math.cos(a) * r * 1.4, g.ay + Math.sin(a) * r * 1.4); } ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6 * S; }
      }
      fortCrew(g, ctx, g.skin, { a: g.ang, kick: g.kick, cheer: g.cheer > 0 });
      if (g.pick3) this.menu(g, ctx);
    },
    menu(g, ctx) {
      const { W, H, S } = g, C = this.cards(g), a = Math.min(1, g.pick3.t * 4), F = "'Lalezar','IBM Plex Sans Arabic',system-ui,sans-serif";
      ctx.fillStyle = 'rgba(6,9,30,' + 0.72 * a + ')'; ctx.fillRect(-40, -40, W + 80, H + 80);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillStyle = '#ffd84d'; ctx.font = '400 ' + 38 * S + 'px ' + F; ctx.fillText('اختار قوة جديدة!', W / 2, C[0].y - 62 * S);
      for (let i = 0; i < 3; i++) drawEmoji(ctx, '⭐', W / 2 + (i - 1) * 34 * S, C[0].y - 24 * S, 28 * S, 0, 1, 1, i < g.pick3.st ? 1 : 0.2);
      C.forEach((c, i) => {
        const k = g.pick3.keys[i]; if (!k) return; const U = FUPS[k], y = c.y + (1 - a) * 40 * S + Math.sin(g.pick3.t * 3 + i) * 3 * S;
        shape(ctx, '#1d2558', '#f0c24b', 3.5 * S, boxPath(c.x, y, c.w, c.h, 16 * S)); shape(ctx, 'rgba(255,255,255,.08)', null, 0, boxPath(c.x + 6 * S, y + 6 * S, c.w - 12 * S, c.h * 0.46, 12 * S));
        drawEmoji(ctx, U[0], c.x + c.w / 2, y + c.h * 0.27, c.w * 0.46, 0, 1, 1);
        ctx.fillStyle = '#fff'; ctx.font = '400 ' + c.w * 0.185 + 'px ' + F; ctx.fillText(U[1], c.x + c.w / 2, y + c.h * 0.62, c.w * 0.9);
        ctx.fillStyle = '#b9c5ff'; ctx.font = "600 " + c.w * 0.105 + "px 'IBM Plex Sans Arabic',system-ui,sans-serif"; ctx.fillText(U[2], c.x + c.w / 2, y + c.h * 0.77, c.w * 0.9);
        const n = g.up[k]; if (n) for (let q = 0; q < n; q++) { ctx.fillStyle = '#ffd54f'; circle(ctx, c.x + c.w / 2 + (q - (n - 1) / 2) * 9 * S, y + c.h * 0.9, 3 * S); }
      });
    }
  };
  function fortCrew(g, x, k, o) {
    const S = g.S, W = g.W;
    x.save(); x.translate(W / 2 - 92 * S, g.wall + 72 * S + (o.cheer ? -Math.abs(Math.sin((g.t || 0) * 9)) * 10 * S : 0)); x.scale(S * 0.86, S * 0.86); drawAdam(x, k, { look: clamp(o.a * 1.4, -1, 1), cheer: o.cheer }); x.restore();
    x.save(); x.translate(W / 2, g.wall + 40 * S); x.scale(S * 0.92, S * 0.92); drawCannon(x, k, o.a, o.kick); x.restore();
    fortWall(g, x);
  }
  function paintFort(c, s, k, dt) {   // the menu poster
    const { W, H, S } = s;
    if (!s.at) { s.hor = H * 0.4; s.wall = H * 0.74; s.at = (ex, d) => { const p = 1 / (1 + 2.4 * d), f = (p - 1 / 3.4) / (1 - 1 / 3.4); return [W * 0.5 + ex * W * 0.46 * (0.42 + 0.58 * f), s.hor + 8 * S + (s.wall - s.hor - 8 * S) * f, p]; }; s.foes = [['bot', -0.2, 0.75], ['tank', 0.75, 0.6], ['run', 0.2, 0.35], ['drone', 0.5, 0.9]]; }
    c.drawImage(fortBack(s, 0), 0, 0, W, H);
    const aim = Math.sin(s.t * 1.1) * 0.45, y0 = s.wall + 40 * S, x0 = W * 0.27;
    s.foes.forEach(([n, ex, d0], i) => { const d = 1 - ((s.t * 0.09 + d0) % 1) * 0.86, q = s.at(ex, d), P = propPic('bot:' + n), z = q[2] * S; c.drawImage(P.c, q[0] - P.w * z / 2, q[1] - P.h * z + P.low * z - (n === 'drone' ? 80 * z : Math.abs(Math.sin(s.t * 7 + i)) * 4 * z), P.w * z, P.h * z); });
    for (let i = 0; i < 2; i++) { const f = (s.t * 1.5 + i / 2) % 1; c.fillStyle = FCOL[k].ball[0]; circle(c, x0 + 30 * S + Math.sin(aim) * f * H * 0.7, y0 - 70 * S - Math.cos(aim) * f * H * 0.5, (12 - 7 * f) * S); }
    c.save(); c.translate(x0 - 62 * S, s.wall + 64 * S); c.scale(S * 1.05, S * 1.05); drawAdam(c, k, { look: aim }); c.restore();
    c.save(); c.translate(x0 + 30 * S, y0); c.scale(S * 0.9, S * 0.9); drawCannon(c, k, aim, Math.max(0, 1 - ((s.t * 3) % 1) * 3)); c.restore();
    fortWall(s, c);
  }

  /* ═══════════════════════════════════════════
     GAME 6 — NIZAR ROBOTIC
     Build a robot from parts, then take it on a journey through five places in Oman
     to bring back the lost gems. For ages 9 and up: every part costs power cells and
     every part is a tool (the claw flies to hooks, the drill opens rock …).
     The road is made of tiles; x goes right and y goes down, both in tiles.
     Everything that moves depends only on the clock, so a level is the same every time.
  ═══════════════════════════════════════════ */
  SONGS.robot = { bpm: 132,
    bass: [40,0,47,0,43,0,47,0, 40,0,47,0,45,0,47,0, 36,0,43,0,40,0,43,0, 38,0,45,0,42,0,45,0],
    lead: [64,0,67,71,0,69,67,0, 64,0,67,71,74,0,71,0, 72,0,71,67,0,64,67,0, 66,0,69,74,0,78,74,0] };
  const ELEM = { fire: ['🔥', '#ff7a1a', 'نار'], ice: ['❄️', '#5cd4ff', 'جليد'], elec: ['⚡', '#ffe23d', 'كهرباء'] };
  const PAINTS = [['#e11d38', '#7d0a1a'], ['#2f6bff', '#12307f'], ['#12a866', '#07532f'], ['#ffc21a', '#8f6200'], ['#8b45f0', '#431a86'], ['#ff7a1a', '#8c3a02'], ['#f2f5fa', '#76829a'], ['#2c3246', '#0b0e1a'], ['#ff66b0', '#97215a'], ['#19c6d6', '#075f6b']];
  // c = power cells, p = price in gears
  const PARTS = {
    head: {
      antenna: { n: 'اللاقط', c: 1, p: 0, d: 'سهم يدلّك على الجواهر', find: 1 },
      visor: { n: 'المغناطيس', c: 2, p: 60, d: 'يسحب التروس لعندك', mag: 3.4 },
      dome: { n: 'الفارس', c: 2, p: 80, d: 'خوذة تتحمّل أول ضربة', helm: 1 },
      horn: { n: 'الثور', c: 3, p: 130, d: 'يكسر الصناديق وهو يركض', ram: 1 },
      brain: { n: 'العبقري', c: 3, p: 180, d: 'القوة تتعبى أسرع بكثير', sup: 1.7 },
      falcon: { n: 'الصقر', c: 4, p: 270, d: 'سهم الجواهر ومغناطيس', find: 1, mag: 3.4 }
    },
    body: {
      steel: { n: 'الفولاذ', c: 2, p: 0, d: 'متوازن', hp: 0 },
      light: { n: 'الريشة', c: 1, p: 0, d: 'أسرع لكن قلب أقل', hp: -1, spd: 1.1 },
      fire: { n: 'الفرن', c: 3, p: 140, d: 'النار ما تأثّر فيه، وقلب زيادة', hp: 1, el: 'fire' },
      ice: { n: 'الثلاجة', c: 3, p: 140, d: 'الجليد ما يأثّر فيه، وقلب زيادة', hp: 1, el: 'ice' },
      elec: { n: 'البطارية', c: 3, p: 140, d: 'الكهرباء ما تأثّر فيه، وقلب زيادة', hp: 1, el: 'elec' },
      tank: { n: 'الدبابة', c: 4, p: 210, d: 'قلبين زيادة لكن أبطأ', hp: 2, spd: 0.92 }
    },
    arm: {
      fist: { n: 'القبضات', c: 1, p: 0, d: 'تكسر الصناديق' },
      blade: { n: 'خنجر النار', c: 2, p: 60, d: 'يحرق الأغصان الشائكة', el: 'fire', opens: 'v' },
      claw: { n: 'المخلب', c: 2, p: 90, d: 'يطير بك للخطّافات العالية', opens: 'h' },
      cannon: { n: 'مدفع الثلج', c: 3, p: 120, d: 'يصيب الأهداف من بعيد', el: 'ice', opens: 't' },
      drill: { n: 'المثقاب', c: 3, p: 150, d: 'يحفر الصخر', el: 'elec', opens: 'r' },
      hammer: { n: 'المطرقة', c: 4, p: 190, d: 'تكسر الصخر وتنوّم كل اللي حولك', opens: 'r', slam: 1 }
    },
    leg: {
      boots: { n: 'الأحذية', c: 1, p: 0, d: 'عادية' },
      wheels: { n: 'العجلات', c: 2, p: 50, d: 'سرعة عالية', spd: 1.22, jmp: 0.95 },
      spring: { n: 'النوابض', c: 2, p: 70, d: 'قفزة مزدوجة', jmp: 1.05, air: 1 },
      spider: { n: 'العنكبوت', c: 3, p: 130, d: 'يتعلّق بالجدران ويقفز منها', cling: 1 },
      jet: { n: 'النفّاث', c: 4, p: 220, d: 'قفزة مزدوجة وطيران خفيف', spd: 1.08, air: 1, glide: 1 }
    },
    pow: {
      wave: { n: 'موجة النار', c: 1, p: 0, e: '🔥', d: 'تفتح الطريق قدّامك', el: 'fire' },
      heal: { n: 'درع الطاقة', c: 2, p: 60, e: '🛡️', d: 'قلب زيادة وحماية ٥ ثواني' },
      ice: { n: 'التجميد', c: 2, p: 90, e: '❄️', d: 'يوقف كل الأخطار ٥ ثواني', el: 'ice' },
      bolt: { n: 'البرق', c: 3, p: 140, e: '⚡', d: 'اندفاعة تعدّي كل شي', el: 'elec' },
      storm: { n: 'الإعصار', c: 3, p: 170, e: '🌪️', d: 'يرفعك لفوق فوق' },
      laser: { n: 'الليزر', c: 4, p: 260, e: '🔆', d: 'يكسر الصخر والأغصان كلها' }
    }
  };
  const SLOTS = [['head', '🤖', 'الرأس'], ['body', '🛡️', 'الجسم'], ['arm', '🔧', 'الأداة'], ['leg', '🦿', 'الأرجل'], ['pow', '✨', 'القوة'], ['col', '🎨', 'اللون']];
  const BUILD0 = { head: 'antenna', body: 'steel', arm: 'fist', leg: 'boots', pow: 'wave', col: 1, name: 'رعد' };
  const RNAMES = ['رعد', 'صقر', 'برق', 'نمر', 'بركان', 'فولاذ', 'عاصفة', 'ذيب', 'شهاب', 'تنين', 'سيف', 'إعصار'];
  const bd = (head, body, arm, leg, pow, col, name) => ({ head, body, arm, leg, pow, col, name });
  function botStats(b) {
    const H = PARTS.head[b.head], B = PARTS.body[b.body], L = PARTS.leg[b.leg], A = PARTS.arm[b.arm];
    return { hp: B.hp, spd: 6.2 * (L.spd || 1) * (B.spd || 1), jmp: 3.35 * (L.jmp || 1), air: L.air || 0, glide: L.glide, cling: L.cling, el: B.el, find: H.find, mag: H.mag || 0, helm: H.helm || 0, ram: H.ram, sup: H.sup || 1, opens: A.opens, slam: A.slam };
  }
  const botCells = b => ['head', 'body', 'arm', 'leg', 'pow'].reduce((n, s) => n + PARTS[s][b[s]].c, 0);

  /* ── drawing a robot: feet at (0,0), facing right ── */
  const IRON = '#aab4c6', IRON2 = '#6d7890', DK = '#161a2b';
  const seg = (x, col, w, pts) => { shape(x, null, DK, w + 6, c => pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))); shape(x, null, col, w, c => pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))); };
  function botLegs(x, k, P, o) {
    const ph = o.walk || 0, m = o.move || 0, air = o.air;
    if (k === 'boots') [-1, 1].forEach(s => {
      const a = ph + (s > 0 ? Math.PI : 0), fx = s * 19 + Math.sin(a) * 25 * m, fy = air ? -6 - (s > 0 ? 12 : 0) : -Math.max(0, Math.cos(a)) * 15 * m, h = [s * 15, -66], n = knee(h, [fx, fy - 14], 28, -1);
      seg(x, IRON, 12, [h, n, [fx, fy - 14]]); shape(x, IRON2, DK, 3, oval(n[0], n[1], 9, 9));
      shape(x, P[0], DK, 3.5, c => { c.moveTo(fx - 17, fy); c.lineTo(fx - 15, fy - 20); c.lineTo(fx + 8, fy - 22); c.quadraticCurveTo(fx + 27, fy - 16, fx + 28, fy); c.closePath(); });
    });
    else if (k === 'wheels') {
      shape(x, P[1], DK, 3.5, poly([[-24, -68], [24, -68], [40, -34], [-40, -34]])); shape(x, '#2a3044', DK, 4, boxPath(-56, -38, 112, 38, 19));
      [-36, 0, 36].forEach(a => { shape(x, IRON, DK, 2.5, oval(a, -19, 13, 13)); shape(x, null, IRON2, 3, c => { for (let i = 0; i < 3; i++) { const q = ph * 1.6 + i * TAU / 3; c.moveTo(a, -19); c.lineTo(a + Math.cos(q) * 10, -19 + Math.sin(q) * 10); } }); });
    } else if (k === 'spring') [-1, 1].forEach(s => {
      const fx = s * 22 + Math.sin(ph + (s > 0 ? 2 : 0)) * 14 * m, fy = -Math.abs(Math.sin(ph + s)) * 13 * m + (air ? 8 : 0);
      shape(x, null, DK, 8, c => { for (let i = 0; i <= 8; i++) c.lineTo(lerp(s * 15, fx, i / 8) + (i % 2 ? 11 : -11), lerp(-66, fy - 12, i / 8)); }); shape(x, null, '#e8edf6', 4, c => { for (let i = 0; i <= 8; i++) c.lineTo(lerp(s * 15, fx, i / 8) + (i % 2 ? 11 : -11), lerp(-66, fy - 12, i / 8)); });
      shape(x, P[0], DK, 3.5, boxPath(fx - 20, fy - 14, 42, 14, 6));
    });
    else if (k === 'spider') {
      [-2, -1, 1, 2].forEach(i => { const s = Math.sign(i), far = Math.abs(i) === 2, a = ph + i * 1.7, fx = s * (far ? 66 : 32) + Math.sin(a) * 12 * m, fy = -Math.max(0, Math.cos(a)) * 10 * m + (air ? -8 : 0); seg(x, far ? IRON2 : IRON, 8, [[s * 14, -58], [s * (far ? 58 : 38), -72], [fx, fy - 5]]); shape(x, P[0], DK, 2.5, oval(s * (far ? 58 : 38), -72, 7, 7)); });
      shape(x, P[1], DK, 3.5, oval(0, -58, 33, 15));
    } else {
      const fl = 26 + 12 * Math.sin((o.t || 0) * 34) + (air ? 20 : 0);
      shape(x, 'rgba(255,140,30,.9)', null, 0, c => { c.moveTo(-15, -24); c.quadraticCurveTo(0, -20 + fl * 1.5, 15, -24); }); shape(x, '#fff3a8', null, 0, c => { c.moveTo(-8, -24); c.quadraticCurveTo(0, -20 + fl * 0.8, 8, -24); });
      shape(x, P[0], DK, 3.5, c => { c.moveTo(-32, -68); c.lineTo(32, -68); c.quadraticCurveTo(28, -34, 18, -24); c.lineTo(-18, -24); c.quadraticCurveTo(-28, -34, -32, -68); }); shape(x, IRON, DK, 3, boxPath(-20, -30, 40, 9, 4));
      [-1, 1].forEach(s => shape(x, P[1], DK, 3, poly([[s * 28, -62], [s * 52, -28], [s * 23, -38]])));
    }
  }
  function botBody(x, k, P, o) {
    const w = k === 'tank' ? 56 : k === 'light' ? 34 : 45, T = o.t || 0;
    if (k === 'ice') [[-46, -128, -0.7], [46, -128, 0.7], [-52, -98, -1.3], [52, -98, 1.3]].forEach(([a, b, r]) => { x.save(); x.translate(a, b); x.rotate(r); shape(x, '#c6f4ff', '#2b7ba0', 3, poly([[-9, 6], [0, -28], [9, 6]])); x.restore(); });
    if (k === 'elec') [-1, 1].forEach(s => { shape(x, '#ffe23d', DK, 3, boxPath(s * 26 - 8, -152, 16, 18, 3)); });
    if (k === 'light') shape(x, P[0], DK, 3.5, c => { c.moveTo(-36, -138); c.lineTo(36, -138); c.quadraticCurveTo(38, -110, 18, -96); c.lineTo(24, -62); c.lineTo(-24, -62); c.lineTo(-18, -96); c.quadraticCurveTo(-38, -110, -36, -138); });
    else shape(x, P[0], DK, 4, boxPath(-w, -140, w * 2, 80, k === 'tank' ? 16 : 20));
    shape(x, 'rgba(255,255,255,.28)', null, 0, boxPath(-w + 7, -134, w * 1.1, 9, 4)); if (k !== 'light') shape(x, P[1], null, 0, boxPath(-w + 4, -76, w * 2 - 8, 12, 5));
    if (k === 'tank') { [-1, 1].forEach(s => { [-128, -84].forEach(y => shape(x, IRON, DK, 2, oval(s * 45, y, 5, 5))); shape(x, IRON, DK, 3.5, oval(s * 55, -128, 17, 15)); }); }
    const el = PARTS.body[k].el, gl = el ? ELEM[el][1] : '#7df3ff';
    if (k === 'fire') { shape(x, '#3a0d05', DK, 3.5, boxPath(-26, -122, 52, 38, 8)); const f = 4 * Math.sin(T * 13); shape(x, '#ff7a1a', null, 0, c => { c.moveTo(-20, -87); c.quadraticCurveTo(-20, -106, -9, -114 - f); c.quadraticCurveTo(-6, -104, 1, -118 + f); c.quadraticCurveTo(12, -108, 12, -112 - f); c.quadraticCurveTo(22, -98, 20, -87); }); shape(x, '#ffe23d', null, 0, oval(0, -91, 10, 6)); }
    else if (k === 'elec') { shape(x, '#1b2036', DK, 3.5, boxPath(-26, -124, 52, 44, 8)); shape(x, '#ffe23d', '#8f6200', 2, poly([[5, -121], [-14, -99], [-2, -99], [-6, -83], [14, -106], [2, -106]])); }
    else { shape(x, '#1b2036', DK, 3, oval(0, -104, 17, 17)); x.globalAlpha *= 0.7 + 0.3 * Math.sin(T * 4); shape(x, gl, null, 0, oval(0, -104, 11, 11)); x.globalAlpha = 1; shape(x, 'rgba(255,255,255,.8)', null, 0, oval(-4, -108, 3.5, 3)); }
  }
  function botHead(x, k, P, o) {   // neck at (0,0)
    const T = o.t || 0, ey = o.ko ? '#5a6478' : o.mad ? '#ff3b3b' : '#6ff5ff';
    shape(x, IRON2, DK, 3, boxPath(-10, -8, 20, 14, 3));
    const eye = (a, b, r) => { if (o.ko) shape(x, null, '#fff', 3.5, c => { c.moveTo(a - r, b - r); c.lineTo(a + r, b + r); c.moveTo(a + r, b - r); c.lineTo(a - r, b + r); }); else { shape(x, ey, null, 0, oval(a, b, r, r * 1.15)); shape(x, '#fff', null, 0, oval(a - r * 0.3, b - r * 0.4, r * 0.35, r * 0.35)); } };
    if (k === 'antenna') { shape(x, null, DK, 4, c => { c.moveTo(0, -52); c.lineTo(0, -68); }); shape(x, Math.sin(T * 6) > 0 ? '#ff5252' : '#ffd54f', DK, 2.5, oval(0, -73, 6.5, 6.5)); shape(x, P[0], DK, 4, boxPath(-32, -54, 64, 48, 15)); shape(x, '#141a30', null, 0, boxPath(-20, -45, 48, 25, 10)); eye(-4, -32, 6.5); eye(16, -32, 6.5); shape(x, null, DK, 3, c => { c.moveTo(-2, -14); c.lineTo(16, -14); }); }
    if (k === 'visor') { shape(x, P[0], DK, 4, c => { c.moveTo(-31, -8); c.quadraticCurveTo(-38, -58, 2, -58); c.quadraticCurveTo(36, -56, 33, -8); c.closePath(); }); shape(x, '#141a30', DK, 3, boxPath(-14, -44, 56, 19, 8)); if (o.ko) eye(18, -35, 6); else { shape(x, ey, null, 0, boxPath(-8, -38, 44, 7, 3)); shape(x, '#fff', null, 0, oval(18 + 13 * Math.sin(T * 4), -34.5, 4, 3.4)); } shape(x, P[1], DK, 3, oval(-22, -28, 9, 12)); shape(x, null, IRON, 3, c => { c.moveTo(-24, -40); c.lineTo(-30, -66); }); }
    if (k === 'dome') { shape(x, IRON, DK, 4, c => { c.moveTo(-32, -6); c.lineTo(-32, -34); c.quadraticCurveTo(-30, -62, 2, -62); c.quadraticCurveTo(34, -62, 35, -34); c.lineTo(35, -6); c.closePath(); }); shape(x, '#141a30', DK, 3, poly([[-12, -40], [36, -40], [36, -28], [-12, -28]])); eye(2, -34, 4.5); eye(24, -34, 4.5); shape(x, null, DK, 3, c => { for (let i = 0; i < 4; i++) { c.moveTo(4 + i * 8, -22); c.lineTo(4 + i * 8, -10); } }); shape(x, P[0], DK, 3, c => { c.moveTo(4, -62); c.quadraticCurveTo(-6, -92, -38, -78); c.quadraticCurveTo(-22, -74, -22, -56); c.closePath(); }); }
    if (k === 'horn') { [-1, 1].forEach(s => shape(x, '#fff3d6', DK, 3.5, c => { c.moveTo(s * 24, -46); c.quadraticCurveTo(s * 52, -46, s * 50, -80); c.quadraticCurveTo(s * 36, -62, s * 15, -58); c.closePath(); })); shape(x, P[0], DK, 4, c => { c.moveTo(-30, -50); c.quadraticCurveTo(0, -64, 32, -50); c.lineTo(28, -6); c.lineTo(-22, -6); c.closePath(); }); shape(x, '#141a30', null, 0, poly([[-12, -42], [6, -34], [6, -26], [-14, -31]])); shape(x, '#141a30', null, 0, poly([[30, -42], [12, -34], [12, -26], [30, -31]])); eye(-4, -33, 4.5); eye(21, -33, 4.5); shape(x, null, '#ffd54f', 3.5, c => c.arc(9, -13, 7, 0.1, Math.PI - 0.1)); }
    if (k === 'brain') { shape(x, 'rgba(170,240,255,.55)', DK, 3.5, c => { c.moveTo(-32, -28); c.bezierCurveTo(-40, -82, 42, -82, 34, -28); c.closePath(); }); shape(x, '#ff9ec4', '#a83c6c', 2.5, c => { c.moveTo(-20, -32); c.bezierCurveTo(-32, -48, -14, -62, -4, -56); c.bezierCurveTo(6, -66, 28, -56, 24, -44); c.quadraticCurveTo(28, -34, 20, -32); c.closePath(); }); shape(x, null, '#a83c6c', 2, c => { c.moveTo(0, -56); c.quadraticCurveTo(6, -46, 0, -34); c.moveTo(-14, -48); c.quadraticCurveTo(-6, -46, -8, -38); c.moveTo(12, -50); c.quadraticCurveTo(10, -42, 18, -40); }); shape(x, P[0], DK, 4, boxPath(-34, -30, 70, 25, 10)); eye(4, -18, 5.5); eye(22, -18, 5.5); shape(x, 'rgba(255,255,255,.8)', null, 0, oval(-15, -58, 5, 9, 0.5)); }
    if (k === 'falcon') { shape(x, P[1], DK, 3, poly([[-14, -52], [-58, -72], [-36, -50], [-60, -46], [-30, -32]])); shape(x, P[0], DK, 4, c => { c.moveTo(-30, -6); c.quadraticCurveTo(-38, -58, 4, -60); c.quadraticCurveTo(32, -58, 34, -34); c.lineTo(26, -6); c.closePath(); }); shape(x, '#ffc21a', DK, 3.5, c => { c.moveTo(26, -42); c.quadraticCurveTo(58, -38, 52, -10); c.quadraticCurveTo(42, -24, 26, -20); c.closePath(); }); shape(x, '#fff', DK, 2, oval(9, -36, 12, 10)); eye(12, -35, 5.5); shape(x, null, DK, 5, c => { c.moveTo(-6, -50); c.lineTo(24, -42); }); }
  }
  // q: -1 wound up … 0 resting … 1 stretched out
  function botArm(x, k, P, q, o) {
    const sh = [14, -120], T = o.t || 0, up = Math.max(0, -q), out = Math.max(0, q);
    if (k === 'blade' || k === 'hammer') {
      const a = q < 0 ? lerp(-0.5, -2.2, up) : lerp(-0.5, k === 'hammer' ? 1.15 : 0.55, out), h = [sh[0] + Math.cos(a) * (36 + 14 * out), sh[1] + 12 + Math.sin(a) * (34 + 10 * out)];
      seg(x, IRON, 12, [sh, knee(sh, h, 27, 1), h]); x.save(); x.translate(h[0], h[1]); x.rotate(a + (k === 'hammer' ? 0.35 : 0.1));
      if (k === 'blade') { shape(x, '#ff9b3d', null, 0, c => { c.moveTo(8, -15 - 3 * Math.sin(T * 20)); c.quadraticCurveTo(62, -28, 104, 4); c.quadraticCurveTo(60, 14, 8, 14); }); shape(x, '#f3f7ff', DK, 3.5, c => { c.moveTo(8, -9); c.quadraticCurveTo(60, -18, 95, 6); c.quadraticCurveTo(56, 4, 8, 9); c.closePath(); }); shape(x, '#c9952c', DK, 3, boxPath(3, -17, 9, 34, 4)); shape(x, '#7a4a1e', DK, 3, boxPath(-17, -6, 20, 12, 4)); }
      else { shape(x, '#8a5a2b', DK, 3, boxPath(-18, -5, 86, 10, 4)); shape(x, IRON, DK, 4, boxPath(50, -33, 36, 66, 8)); shape(x, P[0], DK, 3, boxPath(50, -10, 36, 20, 2)); }
      x.restore(); shape(x, P[0], DK, 3, oval(h[0], h[1], 11, 11));
    } else {
      const reach = k === 'claw' ? 145 : k === 'fist' ? 48 : k === 'drill' ? 34 : -9, h = [sh[0] + 32 - 24 * up + reach * out, sh[1] + 22 - 6 * out - 4 * up];
      if (k === 'claw' && out > 0.05) shape(x, null, DK, 7, c => { c.moveTo(sh[0], sh[1]); c.lineTo(h[0], h[1]); });
      if (k === 'claw' && out > 0.05) shape(x, null, '#ffd54f', 3, c => { c.moveTo(sh[0], sh[1]); c.lineTo(h[0], h[1]); }); else seg(x, IRON, 13, [sh, [(sh[0] + h[0]) / 2 - 2, (sh[1] + h[1]) / 2 + 10 * (1 - out)], h]);
      x.save(); x.translate(h[0], h[1]);
      if (k === 'fist') { shape(x, P[0], DK, 4, boxPath(-8, -21, 40, 42, 13)); shape(x, null, DK, 3, c => { [-9, 1, 11].forEach(y => { c.moveTo(16, y); c.lineTo(31, y); }); }); shape(x, 'rgba(255,255,255,.4)', null, 0, boxPath(-2, -17, 20, 6, 3)); }
      if (k === 'cannon') { shape(x, '#5cd4ff', DK, 4, boxPath(-14, -19, 66, 38, 11)); shape(x, '#dff8ff', DK, 3, boxPath(42, -23, 15, 46, 5)); shape(x, '#0b3350', null, 0, oval(56, 0, 4, 14)); shape(x, '#fff', null, 0, oval(12, -8, 12, 4)); }
      if (k === 'drill') { shape(x, '#ffe23d', DK, 4, boxPath(-10, -20, 24, 40, 7)); const s = (T * (Math.abs(q) > 0.05 ? 60 : 5)) % 12; shape(x, IRON, DK, 3.5, poly([[14, -19], [66, 0], [14, 19]])); shape(x, null, '#4b566e', 3, c => { for (let i = 0; i < 4; i++) { const a = 16 + i * 12 + s; if (a < 60) { const r = 18 * (1 - (a - 14) / 52); c.moveTo(a, -r); c.lineTo(a + 5, r); } } }); }
      if (k === 'claw') { const g2 = out > 0.6 ? 0.15 : 0.6; [-1, 1].forEach(s => { x.save(); x.rotate(s * g2); shape(x, P[0], DK, 3.5, c => { c.moveTo(-4, 0); c.quadraticCurveTo(12, s * 30, 42, s * 8); c.quadraticCurveTo(20, s * 12, 9, 0); c.closePath(); }); x.restore(); }); shape(x, IRON, DK, 3, oval(0, 0, 11, 11)); }
      x.restore();
    }
    shape(x, P[1], DK, 3.5, oval(sh[0], sh[1], 14, 14));
  }
  function drawBot(x, b, o) {
    o = o || {}; const P = PAINTS[b.col] || PAINTS[0], bob = o.ko ? 0 : Math.sin((o.t || 0) * 4) * 1.6 + (b.leg === 'jet' ? Math.sin((o.t || 0) * 3) * 4 - 6 : 0), q = o.q || 0;
    x.save(); if (o.ko) { x.rotate(-1.45 * o.ko); x.translate(0, 34 * o.ko); }
    botLegs(x, b.leg, P, o);
    x.translate(0, bob); x.translate(0, -62); x.rotate((o.lean || 0) + q * 0.13 - (o.block ? 0.1 : 0)); x.translate(0, 62);
    { const h = o.block ? [40, -100] : [-34 + 8 * Math.sin((o.walk || 0)) * (o.move || 0), -84]; seg(x, IRON2, 11, [[-14, -120], [o.block ? 8 : -36, -100], h]); shape(x, P[1], DK, 3, oval(h[0], h[1], 11, 11)); }
    botBody(x, b.body, P, o);
    x.save(); x.translate(2, -140); x.rotate(-(o.lean || 0) * 0.5 + (o.hurt ? -0.25 : 0)); botHead(x, b.head, P, o); x.restore();
    botArm(x, b.arm, P, q, o);
    if (o.block) { x.globalAlpha = 0.45 + 0.3 * (o.gd === undefined ? 1 : o.gd); shape(x, o.gd < 0.35 ? '#ff6a6a' : '#6fe3ff', '#ffffff', 4, c => { c.moveTo(58, -172); c.quadraticCurveTo(100, -100, 58, -22); c.quadraticCurveTo(74, -100, 58, -172); }); x.globalAlpha = 1; }
    x.restore();
  }
  const partPics = {};
  function partPic(slot, k, col) {
    const key = slot + k + (slot === 'pow' ? '' : col); if (partPics[key]) return partPics[key];
    const c = document.createElement('canvas'); c.width = c.height = 150; const x = c.getContext('2d'), P = PAINTS[col], o = { t: 0.3 };
    if (slot === 'pow') { x.font = '92px ' + EMOJI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(PARTS.pow[k].e, 75, 82); }
    else if (slot === 'head') { x.translate(k === 'falcon' ? 78 : 72, 128); x.scale(1.4, 1.4); botHead(x, k, P, o); }
    else if (slot === 'body') { x.translate(75, 192); x.scale(1.15, 1.15); botBody(x, k, P, o); }
    else if (slot === 'leg') { x.translate(75, 128); x.scale(1.25, 1.25); botLegs(x, k, P, o); }
    else { const z = { fist: 1.7, claw: 1.5, cannon: 1.32, drill: 1.25 }[k] || 1.04, up = k === 'blade' ? 138 : k === 'hammer' ? 134 : 104; x.translate(k === 'fist' ? 8 : 5, 75 + up * z); x.scale(z, z); botArm(x, k, P, 0, o); }
    return (partPics[key] = c.toDataURL());
  }

  /* Nizar, from the waist up, with his remote control */
  const NCOL = { inventor: ['#334155', '#0f172a'], oman: ['#d3122a', '#8c0a1b'], dishdasha: ['#ffffff', '#a9b4c2'], king: ['#7c3aed', '#4c1d95'] };
  function drawNizar(x, k, o) {
    o = o || {}; const C = NCOL[k] || NCOL.inventor, P = FRIENDS.nizar, j = Math.sin((o.t || 0) * 11) * 1.5;
    shape(x, C[0], C[1], 3, c => { c.moveTo(-34, 4); c.quadraticCurveTo(-38, -60, -30, -80); c.quadraticCurveTo(-14, -91, 0, -91); c.quadraticCurveTo(14, -91, 30, -80); c.quadraticCurveTo(38, -60, 34, 4); c.closePath(); });
    if (k === 'inventor') { shape(x, '#22d3ee', '#0e7490', 2, c => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? 10 : 14; c.lineTo(Math.cos(a) * r - 0, -62 + Math.sin(a) * r); } c.closePath(); }); shape(x, C[0], null, 0, oval(0, -62, 5, 5)); }
    if (k === 'oman') { x.fillStyle = '#fff'; x.fillRect(-34, -62, 68, 7); x.fillStyle = '#0b8a3e'; x.fillRect(-34, -55, 68, 7); }
    if (k === 'king') shape(x, '#fbbf24', '#b45309', 2, c => c.rect(-7, -88, 14, 92));
    drawHead(x, 'nizar', k, { happy: o.happy === undefined ? 1 : o.happy, look: o.look || 0 });
    [-1, 1].forEach(s => { const h = o.cheer ? [s * 46, -128 + j] : [s * 17, -26 + (s > 0 ? j : -j)]; [[C[1], 19], [C[0], 15]].forEach(([c0, w]) => shape(x, null, c0, w, c => { c.moveTo(s * 25, -72); c.quadraticCurveTo(s * 50, o.cheer ? -80 : -44, h[0], h[1]); })); });
    if (!o.cheer) { shape(x, '#1f2937', '#0b0f19', 3, boxPath(-23, -40, 46, 25, 8)); shape(x, '#ff5252', null, 0, oval(11, -28, 4.5, 4.5)); shape(x, '#7df3ff', null, 0, oval(-11, -28, 5.5, 5.5)); shape(x, null, '#9ca3af', 2.5, c => { c.moveTo(0, -40); c.lineTo(5, -58); }); }
    [-1, 1].forEach(s => shape(x, P.skin, P.dark, 2, o.cheer ? oval(s * 46, -128 + j, 9, 9) : oval(s * 21, -25 + (s > 0 ? j : -j), 9, 9)));
  }
  const nizarPic = charPic('z', 280, (x, k) => { x.save(); x.translate(178, 385); x.scale(1.22, 1.22); drawBot(x, Object.assign({}, BUILD0, { head: 'falcon', arm: 'fist', body: 'elec', col: k === 'oman' ? 0 : k === 'king' ? 4 : k === 'dishdasha' ? 6 : 1 }), { t: 0.3 }); x.restore(); x.translate(86, 392); x.scale(1.42, 1.42); drawNizar(x, k); });
  FACES.robot = face('z', (x, k) => { shape(x, (NCOL[k] || NCOL.inventor)[0], 'rgba(0,0,0,.35)', 2.5, c => { c.moveTo(-60, -40); c.quadraticCurveTo(-50, -84, -14, -90); c.lineTo(14, -90); c.quadraticCurveTo(50, -84, 60, -40); }); drawHead(x, 'nizar', k, { happy: 1 }); });

  /* ── the five places ── */
  const PLACES = [
    { ar: 'رمال وهيبة', e: '🏜️', el: '', run: 'عاصفة رملية', sky: ['#2f9be6', '#bfe6f5', '#ffe9c4'], rock: ['#d9a35c', '#a9702f'], cap: '#f6d48e', edge: '#7a4a1c', side: ['shrub', 'date', 'rock', 'ghaf', 'camel', 'shrub', 'tent'], tip: 'اقفز فوق الحفر والأشواك!' },
    { ar: 'وادي شاب', e: '🏞️', el: '', run: 'السيل', water: ['#28c3cf', '#0b7f95'], sky: ['#1f9ed8', '#a5e6ee', '#e8f8e6'], rock: ['#b98a62', '#7b5233'], cap: '#6cc05a', edge: '#4a2f1b', side: ['date', 'bush', 'coco', 'banana', 'goat', 'bush', 'date'], tip: 'انتبه للماي، وانتظر المنصات المتحركة' },
    { ar: 'كهف الهوتة', e: '🦇', el: 'ice', run: 'الصخرة العملاقة', dark: 1, water: ['#5a4bff', '#1e1470'], sky: ['#0c0a2c', '#1c1650', '#33246e'], rock: ['#4d4286', '#2b2358'], cap: '#8b7be0', edge: '#130e33', side: ['x', 'x', 'x', 'x'], tip: 'لا توقف تحت الإبر الجليدية!' },
    { ar: 'قلعة نزوى', e: '🏰', el: 'fire', run: 'الترس الحديدي', sky: ['#e8684a', '#ffb36b', '#ffe3ac'], rock: ['#d0a066', '#94653a'], cap: '#efcd94', edge: '#5e3716', brick: 1, side: ['pots', 'date', 'lamp', 'chest', 'date', 'dates', 'lamp'], tip: 'عدّ مع النار: لما تنطفي… اعبر!' },
    { ar: 'جبل شمس', e: '🌌', el: 'elec', run: 'الروبوت العملاق', wind: 1, sky: ['#070a2c', '#23246b', '#7a4a94'], rock: ['#5f6a92', '#343d63'], cap: '#dfe9ff', edge: '#161b38', side: ['rock', 'ghaf', 'lamp', 'goat', 'rock', 'shrub'], tip: 'الرياح تدفعك — لا تستعجل القفزة' }
  ];
  /* Pieces of road. The last line is the ground; the lines above it are the air.
     # ground   = platform   ^ spikes   o gear   ? gem (if the level asks for it)   X secret gem   H heart
     c crates   v thorns   r rock   d gate   t target   h hook   l lever and D door   s spring
     m…n platform that travels   M/N lift   f platform that breaks   F fire   E electricity   I icicle
     b crab   a bat   R barrels       capital B, A and * only on hard and impossible */
  const ROAD = {
    flat: ['....o.o.o...', '############'],
    rest: ['.....H......', '............', '############'],
    hop: ['....oo......oo......', '....................', '..........*.........', '####..######...#####'],
    hop2: ['...ooo..?..ooo......', '....................', '....................', '###...###...##...###'],
    hop3: ['.........?..........', '....................', '........##....oo....', '........##..........', '####...###...#######'],
    steps: ['.............?......', '............####....', '.......oo...####....', '......####..####....', '......####..####..b.', '####################'],
    spikes: ['.....o.......oo..?..', '....................', '.....^...*...^^.....', '####################'],
    spikes2: ['....ooo....ooo...?..', '....................', '....^^^..*..^^^..B..', '####################'],
    patrol: ['....ooo.....ooo..?..', '....................', '.....b.......b......', '####################'],
    nest: ['...........?........', '..........===.......', '....oo..............', '...====.............', '......b.......b.....', '####################'],
    isles: ['......o....o........', '....................', '.....===..===...?...', '..............===...', '####............####'],
    crates: ['......?.............', '.....cc......o......', '.....cc......c......', '.....cc..B...c......', '####################'],
    wall: ['.......##...........', '.......##...........', '.......##....?......', '.......##...........', '.......cc....oo.....', '.......cc..*........', '####################'],
    door: ['.............D......', '.........l...D......', '........===..D..?...', '.............D......', '....===......D..oo..', '..........b..D......', '####################'],
    ride: ['.......oo..?........', '....................', '....................', '.....m.......n......', '####...........#####'],
    lift: ['............o?o.....', '.......N..######....', '..........######....', '..........######....', '..........######....', '..........######....', '.......M..######..b.', '####################'],
    crumb: ['.....oo..oo..oo..?..', '....................', '.....ff..ff..ff.....', '####............####'],
    spring: ['............?o......', '...........#####....', '...........#####....', '...........#####....', '...........#####....', '...........#####....', '........s..#####.*..', '####################'],
    jets: ['.....o....o....o....', '..................?.', '....................', '.....F....F....F....', '####################'],
    jets2: ['......o......o......', '................?...', '....................', '......F......F......', '###..###...####..###'],
    beams: ['...o....o....o......', '.................?..', '.....E....E....E....', '####################'],
    ice: ['.....I...I....I..I..', '....................', '....................', '....................', '....................', '..................?.', '...o...o....o.......', '...........*........', '####################'],
    bats: ['.....o......o....?..', '......a.......a.....', '....................', '..........*.........', '####################'],
    barrels: ['....oo....oo..?.....', '....................', '..........^.......R.', '####################'],
    climb: ['............?.......', '...........===......', '....................', '.......===..........', '....................', '..........===.......', '....................', '......===...........', '..........b....B....', '####################'],
    leap: ['......oo........oo......', '..........?.............', '...s.........s..........', '####......####......####'],
    crumb2: ['...........oo?......', '...........ff.......', '.......ff......a....', '....ff.........ff...', '###...............##'],
    ride2: ['.........o..........', '....^...^^...^..?...', '....................', '.....m.......n......', '####...........#####'],
    storm: ['.....o....o....o....', '..................?.', '.....E..........E...', '..........F.........', '####################'],
    vine: ['........#######.....', '........v.....#.....', '........v..X..#.....', '......#########.....', '....................', '..===.........o.o...', '..........b.........', '####################'],
    rock: ['........#######.....', '........r.....#.....', '........r..X..#.....', '......#########.....', '....................', '..===.........o.o...', '..............b.....', '####################'],
    hook: ['..........h.........', '.............X......', '............====....', '....................', '....................', '....................', '....................', '......oo............', '........b...........', '####################'],
    target: ['........#######.....', '........d.....#.t...', '........d..X..#.....', '......#########.....', '....................', '..===.........o.o...', '..........b.........', '####################'],
    end: ['...............', '.........Z.....', '###############']
  };
  const TOOL = { vine: 'blade', rock: 'drill', hook: 'claw', target: 'cannon' };
  /* a piece with * holds a gem; | is a checkpoint; a number raises the road */
  const TRIPS = [
    'flat hop spikes* | steps patrol* | vine crates hop end',
    'flat isles* patrol | door hop2 | rock crumb* nest spikes end',
    'flat hop spikes* | steps hop2 crates | spikes2* hop patrol | hop2* spikes hop end',
    'flat ride isles* | patrol spring* | hook crumb ride hop2 end',
    'flat lift* hop2 bats | ride nest | rest target door* isles spikes2 end',
    'flat hop spikes2 | hop2* crates steps | isles* spikes hop2 | crumb spring* hop end',
    'flat ice* spikes2 | bats hop2 lift | rest vine crumb ice* isles end',
    'flat climb* ice | wall bats hop3 | rest rock ride2* ice crumb end',
    'flat spikes2 hop2* | crates steps hop3 | bats* crumb spikes2 | hop3 spring* hop2 end',
    'flat jets* patrol | door jets2 wall | rest hook barrels* lift crumb end',
    'flat barrels climb* | jets2 ride2 door | rest target jets crumb2* hop3 end',
    'flat hop3 spikes2* | wall crumb steps | hop2* spikes2 spring | crumb* hop3 crates hop2 end',
    'flat beams* hop3 | bats storm ride2 | rest vine barrels crumb2* lift end',
    'flat storm climb* | jets2 beams leap | rest hook door crumb2* barrels ride2 end',
    'flat hop3 spikes2* leap | wall crumb hop2 bats | crumb2* spikes2 spring hop3 | rest leap* crumb steps hop3 end'
  ];
  const TMODE = { nor: { hp: 4, sp: 1, ch: 1, mul: 1 }, pro: { hp: 3, sp: 1.18, ch: 1.07, mul: 1.4, hard: 1 }, leg: { hp: 2, sp: 1.36, ch: 1.13, mul: 1.8, hard: 1, few: 1 } };
  const ROWS = 30, HW = 0.36, TALL = 1.7, GRAV = 48;

  function makeTrip(n, M) {   // n = 1…15
    const place = Math.floor((n - 1) / 3) % 5, P = PLACES[place], chase = n % 3 === 0;
    const L = { n, M, place, P, chase, w: 0, map: [], gid: {}, low: [], gear: [], gem: [], heart: [], en: [], jet: [], beam: [], ice: [], spike: [], spring: [], mover: [], crumb: [], cp: [], hook: [], target: [], lever: [], barrel: [], secret: '', wind: !!P.wind };
    for (let r = 0; r < ROWS; r++) L.map.push([]);
    let base = 19, i = 0, gate = 0, groups = 0;
    TRIPS[n - 1].split(' ').forEach((word, wi, all) => {
      if (word === '|') { L.cp.push({ x: L.w + 1.5, y: base }); word = 'pole'; }
      const star = word.endsWith('*'), name = star ? word.slice(0, -1) : word, seg = name === 'pole' ? ['...', '###'] : ROAD[name], W = seg[seg.length - 1].length, x0 = L.w; i++;
      if (TOOL[name]) L.secret = TOOL[name];
      if (wi && name !== 'pole' && name !== 'end' && all[wi - 1] !== '|') { const q = [0, 1, -1, 2, -2, 1, -1][Math.floor(hash(n * 17 + i * 5) * 7)]; base = clamp(base + (chase ? Math.sign(q) : q), 16, 21); }
      for (let c = 0; c < W; c++) for (let r = 0; r < ROWS; r++) L.map[r][x0 + c] = '.';
      const doorCols = {};
      seg.forEach((line, k) => {
        const r = base - (seg.length - 1 - k), last = k === seg.length - 1;
        for (let c = 0; c < W; c++) {
          let ch = line[c]; const x = x0 + c, mx = x + 0.5;
          if (last) { L.low[x] = base; const f = ch === '#' ? '#' : P.water ? '~' : '.'; for (let q = r; q < ROWS; q++) L.map[q][x] = f; continue; }
          if (ch === '.') continue;
          if (ch === 'B' || ch === 'A') { if (!M.hard) continue; ch = ch.toLowerCase(); }
          if (ch === '*') { if (!M.hard) continue; ch = '^'; }
          if (ch === '?') { if (star) L.gem.push({ x: mx, y: r + 0.5 }); continue; }
          if ('#='.includes(ch)) L.map[r][x] = ch;
          else if ('cvrd'.includes(ch)) { L.map[r][x] = ch; const near = L.gid[(r - 1) + ',' + x] || L.gid[r + ',' + (x - 1)] || ch + (++groups); L.gid[r + ',' + x] = near; }
          else if (ch === 'D') { for (let q = doorCols[x] === undefined ? 0 : r; q <= r; q++) { L.map[q][x] = 'D'; L.gid[q + ',' + x] = 'D' + (gate + 1); } doorCols[x] = 1; }
          else if (ch === 'l') L.lever.push({ x: mx, y: r + 1, id: 'D' + (gate + 1) });
          else if (ch === 'o') L.gear.push({ x: mx, y: r + 0.5 });
          else if (ch === 'X') L.gem.push({ x: mx, y: r + 0.5, secret: true });
          else if (ch === 'H') L.heart.push({ x: mx, y: r + 0.5 });
          else if (ch === '^') L.spike.push({ x: mx, y: r + 1 });
          else if (ch === 's') L.spring.push({ x: mx, y: r + 1 });
          else if (ch === 'F') L.jet.push({ x: mx, y: r + 1, ph: L.jet.length * 0.9 });
          else if (ch === 'E') L.beam.push({ x: mx, y: base, ph: L.beam.length * 0.8 });
          else if (ch === 'I') L.ice.push({ x: mx, y: r, gy: base });
          else if (ch === 'h') L.hook.push({ x: mx, y: r + 0.5 });
          else if (ch === 't') L.target.push({ x: mx, y: r + 0.5, seg: x0 });
          else if (ch === 'f') { const p = L.crumb[L.crumb.length - 1]; if (p && p.y === r && p.x + p.w === x) p.w++; else L.crumb.push({ x, y: r, w: 1 }); }
          else if (ch === 'm') L.mover.push({ x0: mx, x1: x0 + line.indexOf('n') + 0.5, y0: r, y1: r, T: 5.6 });
          else if (ch === 'M') L.mover.push({ x0: mx, x1: mx, y0: r, y1: base - (seg.length - 1 - seg.findIndex(q => q[c] === 'N')), T: 5.2 });
          else if (ch === 'b' || ch === 'a') L.en.push({ k: ch, x: mx, y: ch === 'b' ? r + 1 : r + 0.3, ph: hash(x * 3 + n) * 4 });
          else if (ch === 'R') L.barrel.push({ x: mx, y: r + 1 });
          else if (ch === 'Z') L.end = { x: mx, y: r + 1 };
        }
      });
      if (Object.keys(doorCols).length) gate++;
      if (name === 'target') L.target[L.target.length - 1].id = 'd' + groups;
      L.w += W;
    });
    L.start = { x: 2.5, y: 19 };
    // how far each crab may walk, and each barrel may roll
    const solid = (c, r) => c < 0 || c >= L.w || '#cvrdD'.includes(L.map[r][c]), dry = (c, r) => solid(c, r) && !L.spike.some(s => Math.floor(s.x) === c && s.y === r);
    L.en.forEach(e => { if (e.k === 'a') { e.x0 = e.x - 2.6; e.x1 = e.x + 2.6; return; } const c = Math.floor(e.x), r = e.y; let a = c, b = c; while (c - a < 4 && !solid(a - 1, r - 1) && dry(a - 1, r)) a--; while (b - c < 4 && !solid(b + 1, r - 1) && dry(b + 1, r)) b++; e.x0 = a + 0.5; e.x1 = b + 0.5; });
    L.barrel.forEach(b => { let a = Math.floor(b.x); while (a > 0 && b.x - a < 22 && !solid(a - 1, b.y - 1) && solid(a - 1, b.y)) a--; b.x1 = a + 0.4; });
    return L;
  }
  /* where things are at the time t */
  const wobble = (t, T) => { const q = ((t / T) % 1 + 1) % 1; return q < 0.5 ? q * 2 : 2 - q * 2; };
  const soft = v => v * v * (3 - 2 * v);
  const moverAt = (m, t) => { const q = soft(clamp(wobble(t, m.T) * 1.3 - 0.15, 0, 1)); return [lerp(m.x0, m.x1, q), lerp(m.y0, m.y1, q)]; };
  const enemyAt = (L, e, t) => { const s = L.M.sp * (e.k === 'a' ? 2.6 : 1.9), d = Math.max(0.01, e.x1 - e.x0), q = wobble(t + e.ph, 2 * d / s), q2 = wobble(t + e.ph + 0.02, 2 * d / s); return [lerp(e.x0, e.x1, q), e.k === 'a' ? e.y + Math.sin((t + e.ph) * 2.4) * 1.15 : e.y, q2 >= q ? 1 : -1]; };
  const jetAt = (L, j, t) => { const T = 2.9 / Math.sqrt(L.M.sp), q = (t + j.ph) % T, on = 1.25; return q < on ? 1 : q > T - 0.4 ? 0.3 : 0; };      // 1 burning, 0.3 about to
  const beamAt = (L, b, t) => { const T = 3 / Math.sqrt(L.M.sp), q = (t + b.ph) % T, on = 1.35; return q < on ? 1 : q > T - 0.45 ? 0.3 : 0; };
  const gustAt = (L, t) => (L.wind ? clamp(Math.sin(t * 0.8) * 2.4 - 1.2, 0, 1) : 0);
  function barrelsAt(L, b, t) { const v = 4.2 * L.M.sp, T = 2.5, a = []; for (let q = t % T; b.x - v * q > b.x1; q += T) a.push([b.x - v * q, b.y - 0.45]); return a; }

  function newBot(L, st, hp) { return { st, x: L.start.x, y: L.start.y, vx: 0, vy: 0, face: 1, on: true, coy: 0, jb: 0, jumps: 0, inv: 0, knock: 0, at: 0, sp: 0, hp, max: hp, helm: st.helm, shield: 0, frz: 0, lag: 0, t: 0, dash: 0, cp: -1, br: {}, cx: -8, cw: 0, got: 0, gems: 0 }; }
  /* One step of the journey. It changes only p; ev tells the picture what happened. */
  function stepBot(L, p, I, dt, ev) {
    const st = p.st, map = L.map, set = (k, v) => { p.br = Object.assign({}, p.br, { [k]: v === undefined ? 1 : v }); };
    p.t += dt; if (p.frz > 0) { p.frz -= dt; p.lag += dt; }
    const t = p.t - p.lag, cold = p.frz > 0;
    ['inv', 'shield', 'jb', 'knock', 'dash', 'need'].forEach(k => { if (p[k] > 0) p[k] -= dt; });
    const cell = (c, r) => { if (c < 0 || c >= L.w) return '#'; if (r < 0) r = 0; if (r >= ROWS) return '.'; const ch = map[r][c]; return 'cvrdD'.includes(ch) && p.br[L.gid[r + ',' + c]] ? '.' : ch; };
    const hard = (c, r) => '#cvrdD'.includes(cell(c, r));
    const crash = (c, r, by) => {   // tries to open what is in this cell
      const ch = cell(c, r); if (!'cvr'.includes(ch) || ch === '.') return false;
      if (ch === 'c' || by === 'all' || st.opens === ch || (by === 'fire' && ch === 'v')) { set(L.gid[r + ',' + c]); p.sp = Math.min(1, p.sp + 0.02); ev('break', c + 0.5, r + 0.5, ch); return true; }
      if (!(p.need > 0)) { p.need = 1.6; ev('need', c + 0.5, r, ch); } return false;
    };
    const sleep = (i, x, y) => { set('e' + i); p.sp = Math.min(1, p.sp + 0.08 * st.sup); ev('sleep', x, y); };
    const each = fn => L.en.forEach((e, i) => { if (!p.br['e' + i] && Math.abs(e.x - p.x) < 24) { const q = enemyAt(L, e, t); fn(e, i, q[0], q[1]); } });
    const back = why => { if (p.won) return; p.hp--; ev(why, p.x, p.y); const c = p.cp >= 0 ? L.cp[p.cp] : L.start; p.x = c.x; p.y = c.y; p.vx = p.vy = 0; p.inv = 1.6; p.zip = p.shot = p.wave = null; p.dash = 0; p.knock = 0; p.helm = Math.max(p.helm, st.helm); if (L.chase) { p.cx = p.x - 10.5; p.cw = 1.5; } };
    const ouch = (kind, x) => {
      if (p.inv > 0 || p.shield > 0 || p.dash > 0) return;
      if (kind === st.el) { if (!(p.need > 0)) { p.need = 1.6; ev('immune', p.x, p.y - 1, kind); } return; }
      p.inv = 1.4; p.zip = null;
      if (p.helm) { p.helm = 0; ev('helm', p.x, p.y - 1.6); return; }
      p.hp--; p.vy = -9; p.vx = (p.x >= x ? 1 : -1) * 6; p.knock = 0.22; ev('hurt', p.x, p.y - 1, kind);
    };

    // tools
    if (I.a && !(p.at > 0)) {
      p.at = 0.36; p.hit = false; ev('swing', p.x, p.y);
      if (st.opens === 'h') { let best = null; L.hook.forEach(h => { const d = Math.hypot(h.x - p.x, h.y - p.y + 1); if (d < 9.5 && h.y < p.y - 1 && (!best || d < best.d)) best = { x: h.x, y: h.y, d }; }); if (best) { p.zip = best; p.face = best.x >= p.x ? 1 : -1; ev('zip', best.x, best.y); } }
      if (st.opens === 't') { const T = L.target.find(q => !p.br[q.id] && Math.abs(q.x - p.x) < 15 && Math.abs(q.y - p.y) < 8); if (T) p.face = T.x >= p.x ? 1 : -1; const sx = p.x + p.face * 0.8, sy = p.y - 1, d = T ? Math.hypot(T.x - sx, T.y - sy) : 1; p.shot = { x: sx, y: sy, vx: T ? (T.x - sx) / d * 15 : p.face * 15, vy: T ? (T.y - sy) / d * 15 : 0, t: 0, aim: T }; ev('shot', sx, sy); }
      const miss = (list, k) => { const q = list.find(o => Math.abs(o.x - p.x) < 6 && Math.abs(o.y - p.y) < 9); if (q && st.opens !== k && !p.br[q.id] && !(p.need > 0)) { p.need = 1.6; ev('need', q.x, q.y, k); } }; miss(L.hook, 'h'); miss(L.target, 't');
    }
    if (p.at > 0) {
      p.at -= dt;
      if (p.at < 0.27 && !p.hit) {
        p.hit = true; const reach = 1.45; let done = false;
        for (let q = 0.4; q <= reach && !done; q += 0.5) for (let r = 0; r < 2 && !done; r++) done = crash(Math.floor(p.x + p.face * q), Math.floor(p.y - 0.4 - r), 'arm');
        each((e, i, x, y) => { if ((x - p.x) * p.face > -0.3 && Math.abs(x - p.x) < reach + 0.4 && Math.abs(y - p.y + 0.6) < 1.5) sleep(i, x, y); else if (st.slam && p.on && Math.abs(x - p.x) < 4.2 && Math.abs(y - p.y) < 1.6) sleep(i, x, y); });
        if (st.slam && p.on) ev('slam', p.x + p.face, p.y);
      }
    }
    if (p.shot) { const s = p.shot; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; each((e, i, x, y) => { if (p.shot && Math.hypot(x - s.x, y - 0.5 - s.y) < 0.8) { sleep(i, x, y); p.shot = null; } }); if (p.shot && s.aim && Math.hypot(s.aim.x - s.x, s.aim.y - s.y) < 0.5) { set(s.aim.id); ev('target', s.x, s.y); p.shot = null; } if (p.shot && (s.t > 1.1 || (!s.aim && hard(Math.floor(s.x), Math.floor(s.y))))) { crash(Math.floor(s.x), Math.floor(s.y), 'arm'); ev('puff', s.x, s.y); p.shot = null; } }
    // the super power
    p.sp = Math.min(1, p.sp + 0.008 * st.sup * dt);
    if (I.s && p.sp >= 1) {
      p.sp = 0; const k = p.pow; ev('power', p.x, p.y - 1, k);
      if (k === 'wave') p.wave = { x: p.x, y: p.y, d: p.face, t: 0 };
      if (k === 'heal') { p.hp = Math.min(p.max, p.hp + 1); p.shield = 5; }
      if (k === 'ice') p.frz = 5;
      if (k === 'bolt') { p.dash = 0.62; p.vy = 0; }
      if (k === 'storm') { p.vy = -26.5; p.on = false; p.jumps = 1; p.shield = Math.max(p.shield, 1.2); p.free = 1; }
      if (k === 'laser') { for (let q = 0.5; q < 14; q += 0.5) for (let r = 0; r < 2; r++) crash(Math.floor(p.x + p.face * q), Math.floor(p.y - 0.4 - r), 'all'); each((e, i, x, y) => { if ((x - p.x) * p.face > 0 && Math.abs(x - p.x) < 14 && Math.abs(y - p.y + 0.6) < 2) sleep(i, x, y); }); p.ray = 0.45; }
    }
    if (p.ray > 0) p.ray -= dt;
    if (p.wave) { const w = p.wave; w.t += dt; w.x += w.d * 13 * dt; for (let r = 0; r < 3; r++) crash(Math.floor(w.x), Math.floor(w.y - 0.4 - r), 'fire'); each((e, i, x, y) => { if (Math.abs(x - w.x) < 1 && Math.abs(y - w.y) < 2.6) sleep(i, x, y); }); if (w.t > 1.05 || cell(Math.floor(w.x), Math.floor(w.y - 0.5)) === '#') p.wave = null; }

    // moving
    if (p.zip) {
      const dx = p.zip.x - p.x, dy = p.zip.y - (p.y - 1.5), d = Math.hypot(dx, dy); p.on = false; p.inv = Math.max(p.inv, 0.2);
      if (d < 0.55 || (p.zip.n = (p.zip.n || 0) + dt) > 1.2) { p.zip = null; p.vy = -11; p.vx = p.face * 6; p.jumps = 0; p.free = 1; } else { p.x += dx / d * 17 * dt; p.y += dy / d * 17 * dt; p.vx = p.vy = 0; }
    } else {
      let want = (I.r ? 1 : 0) - (I.l ? 1 : 0); if (want && p.knock <= 0) p.face = want;
      const gust = cold ? 0 : gustAt(L, t); want = want * st.spd - gust * 1.9;
      if (p.dash > 0) { p.vx = p.face * 17; p.vy = 0; if (L.chase) p.cw = Math.max(p.cw, 0.1); }
      else if (p.knock <= 0) { const a = (p.on ? 58 : 40) * dt; p.vx += clamp(want - p.vx, -a, a); }
      if (I.j) p.jb = 0.13; p.coy = p.on ? 0.1 : p.coy - dt;
      const side = c => hard(Math.floor(p.x + c * (HW + 0.08)), Math.floor(p.y - 0.4)) || hard(Math.floor(p.x + c * (HW + 0.08)), Math.floor(p.y - 1.4)), grip = st.cling && !p.on && p.vy > -4 ? (side(1) ? 1 : side(-1) ? -1 : 0) : 0;
      if (p.jb > 0 && p.dash <= 0) {
        const V = Math.sqrt(2 * GRAV * st.jmp);
        if (p.coy > 0) { p.vy = -V; p.jb = 0; p.coy = 0; p.on = false; p.jumps = 0; p.free = 0; ev('jump', p.x, p.y); }
        else if (grip) { p.vy = -V * 0.95; p.vx = -grip * 7; p.knock = 0.13; p.face = -grip; p.jb = 0; p.jumps = 0; p.free = 0; ev('jump2', p.x, p.y); }
        else if (p.jumps < st.air) { p.vy = -V * 0.88; p.jb = 0; p.jumps++; p.free = 0; ev('jump2', p.x, p.y); }
      }
      if (p.dash <= 0) { p.vy += GRAV * (p.vy < -5 && !I.J && !p.free ? 2.1 : 1) * dt; if (p.vy >= 0) p.free = 0; }
      p.vy = Math.min(p.vy, st.glide && I.J ? 3.6 : grip && (I.l || I.r) ? 2.6 : 20); p.fly = st.glide && I.J && p.vy > 2;
      // sideways
      p.x += p.vx * dt; const dir = p.vx > 0 ? 1 : -1, c = Math.floor(p.x + dir * HW);
      for (let r = Math.floor(p.y - 0.05); r >= Math.floor(p.y - TALL); r--) if (hard(c, r)) {
        if ((st.ram || p.dash > 0) && cell(c, r) === 'c' && crash(c, r, 'arm')) continue;
        if (p.dash > 0 && crash(c, r, 'all')) continue;
        p.x = dir > 0 ? c - HW - 0.001 : c + 1 + HW + 0.001; p.vx = 0; break;
      }
      // up and down
      const y0 = p.y, was = p.on, fell = p.vy; p.y += p.vy * dt; p.on = false; p.ride = -1;
      const c0 = Math.floor(p.x - HW + 0.04), c1 = Math.floor(p.x + HW - 0.04);
      if (p.vy < 0) { const r = Math.floor(p.y - TALL); if (hard(c0, r) || hard(c1, r)) { p.y = r + 1 + TALL + 0.001; p.vy = 0; } }
      else {
        const land = y => { p.y = y; p.vy = 0; p.on = true; };
        for (let r = Math.floor(y0 + 0.001); r <= Math.floor(p.y) && !p.on; r++) for (let q = c0; q <= c1; q++) if (hard(q, r) ? true : cell(q, r) === '=' && y0 <= r + 0.02) { land(r); break; }
        L.crumb.forEach((f, i) => { const b = p.br['f' + i], age = b === undefined ? -1 : p.t - b; if (age > 3.2) { const k = Object.assign({}, p.br); delete k['f' + i]; p.br = k; } if (age > 0.55 && age <= 3.2) return; if (p.x + HW > f.x && p.x - HW < f.x + f.w && y0 <= f.y + 0.06 && p.y >= f.y) { land(f.y); if (age < 0) { set('f' + i, p.t); ev('crumb', f.x + f.w / 2, f.y); } } });
        L.mover.forEach((m, i) => { if (Math.abs(m.x0 - p.x) > 20) return; const a = moverAt(m, t), b = moverAt(m, cold ? t : t - dt); if (Math.abs(p.x - a[0]) < 1.5 + HW * 0.8 && y0 <= Math.max(a[1], b[1]) + 0.12 && p.y >= a[1] - 0.14 && p.vy >= 0) { land(a[1]); p.x += a[0] - b[0]; p.ride = i; } });
        if (p.on && !was && fell > 9) ev('land', p.x, p.y);
      }
      if (p.on) { p.jumps = 0; p.free = 0; }
      L.spring.forEach((s, i) => { if (Math.abs(p.x - s.x) < 0.75 && p.y > s.y - 0.55 && p.y < s.y + 0.1 && p.vy >= 0) { p.vy = -27; p.on = false; p.jumps = 0; p.free = 1; p.boing = p.t; p.bi = i; ev('spring', s.x, s.y); } });
    }

    // dangers
    const mid = p.y - 0.85;
    each((e, i, x, y) => {
      const h = e.k === 'b' ? 0.8 : 0.5, top = y - h; if (Math.abs(x - p.x) > HW + 0.42 || p.y < top || p.y - TALL > y) return;
      if (p.vy > 1.5 && p.y < top + 0.55) { sleep(i, x, y); p.vy = I.J ? -15 : -11; p.free = 1; p.jumps = 0; } else if (cold) return; else ouch('bite', x);
    });
    L.spike.forEach(s => { if (Math.abs(s.x - p.x) < HW + 0.26 && p.y > s.y - 0.42 && p.y < s.y + 0.3) ouch('spike', s.x); });
    if (!cold) {
      L.jet.forEach(j => { if (Math.abs(j.x - p.x) < HW + 0.26 && p.y > j.y - 3.1 && p.y - TALL < j.y && jetAt(L, j, t) === 1) ouch('fire', j.x); });
      L.beam.forEach(b => { if (Math.abs(b.x - p.x) < HW + 0.14 && p.y <= b.y + 0.1 && beamAt(L, b, t) === 1) ouch('elec', b.x); });
      L.barrel.forEach(b => { if (Math.abs(b.x - p.x) < 24) barrelsAt(L, b, t).forEach(([x, y]) => { if (Math.hypot(x - p.x, y - clamp(y, p.y - TALL, p.y)) < 0.45 + HW * 0.7) ouch('barrel', x); }); });
      L.ice.forEach((q, i) => { const k = 'i' + i, b = p.br[k]; if (b === undefined) { if (Math.abs(q.x - p.x) < 1.5 && p.y > q.y) { set(k, t); ev('crack', q.x, q.y); } return; } const a = t - b - 0.42, y = q.y + 1 + 17 * Math.max(0, a) * Math.max(0, a); if (a > 0 && y < q.gy && Math.abs(q.x - p.x) < HW + 0.24 && y > p.y - TALL && y - 1 < p.y) ouch('ice', q.x); if (a > 0 && y >= q.gy && !p.br[k + 'x']) { set(k + 'x'); ev('shatter', q.x, q.gy); } if (a > 3.4) { const z = Object.assign({}, p.br); delete z[k]; delete z[k + 'x']; p.br = z; } });
    }

    // good things
    const near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.y - mid) < r + 0.55;
    L.gear.forEach((o, i) => { if (!p.br['o' + i] && Math.abs(o.x - p.x) < 5 && near(o, st.mag || 0.62)) { set('o' + i); p.got++; p.sp = Math.min(1, p.sp + 0.036 * st.sup); ev('gear', o.x, o.y); } });
    L.gem.forEach((o, i) => { if (!p.br['g' + i] && near(o, 0.72)) { set('g' + i); p.gems++; p.sp = Math.min(1, p.sp + 0.15); ev('gem', o.x, o.y); } });
    L.heart.forEach((o, i) => { if (!p.br['h' + i] && near(o, 0.7) && p.hp < p.max) { set('h' + i); p.hp++; ev('heart', o.x, o.y); } });
    L.lever.forEach(o => { if (!p.br[o.id] && Math.abs(o.x - p.x) < 0.75 && Math.abs(o.y - p.y) < 0.9) { set(o.id); ev('lever', o.x, o.y); } });
    L.cp.forEach((c, i) => { if (i > p.cp && p.x > c.x && p.x < c.x + 6 && !(L.M.few && i % 2 === 0 && L.cp.length > 1)) { p.cp = i; p.helm = st.helm; ev('flag', c.x, c.y); } });
    // what is behind you
    if (L.chase && !p.won) { if (p.cw > 0) p.cw -= dt; else if (p.x > 6 || p.cp >= 0) { const gap = p.x - p.cx; p.cx += (gap > 13 ? 7.5 : (3.15 + 0.095 * L.n) * L.M.ch) * (cold ? 0.15 : 1) * dt; } if (p.cx > p.x - 0.5) back('caught'); }
    if (p.y > (L.low[clamp(Math.floor(p.x), 0, L.w - 1)] || 20) + 1.3 && cell(Math.floor(p.x), Math.min(ROWS - 1, Math.floor(p.y))) !== '#') back(L.P.water ? 'splash' : 'fall');
    if (Math.abs(L.end.x - p.x) < 0.7 && p.y > L.end.y - 4) p.won = true;
  }

  /* ── painting the places ── */
  const gradY = (x, cols, y0, y1) => { const q = x.createLinearGradient(0, y0, 0, y1); cols.forEach((c, i) => q.addColorStop(i / (cols.length - 1), c)); return q; };
  const putPic = (x, n, px, py, s) => { const p = propPic(n); x.drawImage(p.c, px - p.w * s / 2, py - p.h * s + p.low * s, p.w * s, p.h * s); };
  function crystal(x, px, py, s, a, c) { x.save(); x.translate(px, py); x.rotate(a); shape(x, c[0], c[2], 2, poly([[-9 * s, 0], [-11 * s, -26 * s], [0, -44 * s], [11 * s, -26 * s], [9 * s, 0]])); shape(x, c[1], null, 0, poly([[-9 * s, 0], [-11 * s, -26 * s], [0, -44 * s], [-1 * s, 0]])); x.restore(); }
  const CRYS = [['#7df3ff', '#d4fbff', '#1d6f96'], ['#ff8be0', '#ffd6f5', '#8a2a78'], ['#a48bff', '#dcd2ff', '#46308f']];
  /* sky and two layers of scenery that slide at their own speed; o needs W and H */
  function tripBack(o, i) {
    const q = Math.min(DPR, 2), key = i + '|' + o.W + '|' + o.H + '|' + q; if (o._tb && o._tb.key === key) return o._tb;
    const { W, H } = o, P = PLACES[i], u = clamp(H / 760, 0.42, 1.15), TW = Math.round(Math.max(900 * u, 520)), gy = H * 0.7;
    const sheet = (w, h, paint) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * q); c.height = Math.ceil(h * q); const x = c.getContext('2d'); x.scale(q, q); paint(x); return c; };
    const loop = paint => sheet(TW, H, x => [-TW, 0, TW].forEach(d => { x.save(); x.translate(d, 0); paint(x); x.restore(); }));
    const ridge = (x, n, y, amp, a, b, seed) => { const w = TW / n, pts = []; for (let k = 0; k <= n; k++) pts.push([k * w, y - amp * (k % 2 ? 0.6 + 0.4 * hash((k % n) + seed) : 0.12 + 0.3 * hash((k % n) + seed))]); shape(x, a, null, 0, poly([[0, H]].concat(pts, [[TW, H]]))); pts.forEach((p, k) => { if (k % 2) shape(x, b, null, 0, poly([p, pts[k + 1], [pts[k + 1][0], H], [p[0] + w * 0.1, H], [p[0] + w * 0.2, p[1] + amp * 0.32]])); }); };
    const hills = (x, y, amp, col, k, seed) => shape(x, col, null, 0, c => { c.moveTo(-2, H); for (let a = 0; a <= 60; a++) { const f = a / 60 * TAU; c.lineTo(a / 60 * TW, y - amp * (0.5 + 0.32 * Math.sin(f * k + seed) + 0.18 * Math.sin(f * (k + 2) + seed * 2))); } c.lineTo(TW + 2, H); });
    const sky = sheet(W, H, x => {
      x.fillStyle = gradY(x, P.sky, 0, gy); x.fillRect(0, 0, W, H);
      const sun = (a, b, r, c) => { [2.6, 1.8, 1].forEach((z, n) => { x.globalAlpha = [0.14, 0.24, 1][n]; x.fillStyle = c; circle(x, W * a, H * b, r * z * u); }); x.globalAlpha = 1; };
      if (i === 0) sun(0.76, 0.2, 40, '#fff2b0'); if (i === 1) sun(0.24, 0.17, 34, '#fffbe0'); if (i === 3) sun(0.62, 0.46, 58, '#fff0b8');
      if (i === 4) { x.fillStyle = '#fff'; for (let n = 0; n < 130; n++) { x.globalAlpha = 0.3 + 0.7 * hash(n); circle(x, hash(n + 3) * W, hash(n + 44) * gy, 0.6 + hash(n + 8) * 1.5); } x.save(); x.translate(W * 0.5, H * 0.3); x.rotate(-0.5); x.globalAlpha = 0.16; for (let n = 0; n < 6; n++) { x.fillStyle = '#c9b8ff'; x.fillRect(-W, -90 * u + n * 15 * u, W * 2, (180 - n * 30) * u); } x.restore(); x.globalAlpha = 1; sun(0.74, 0.19, 36, '#fff1c4'); x.fillStyle = 'rgba(200,180,120,.35)'; circle(x, W * 0.74 - 10 * u, H * 0.19 + 8 * u, 7 * u); circle(x, W * 0.74 + 12 * u, H * 0.19 - 8 * u, 5 * u); }
      if (i === 2) for (let n = 0; n < 26; n++) { x.globalAlpha = 0.5; x.fillStyle = CRYS[n % 3][0]; circle(x, hash(n) * W, hash(n + 9) * H, 1 + hash(n + 2) * 1.6); } x.globalAlpha = 1;
      if (i < 2 || i === 3) { x.globalAlpha = i === 3 ? 0.55 : 0.9; [[0.16, 0.12, 1], [0.52, 0.28, 0.7], [0.9, 0.36, 0.85]].forEach(([a, b, z]) => { x.save(); x.fillStyle = '#fff'; cloud(x, W * a, H * b, 0.85 * z * u); x.restore(); }); x.globalAlpha = 1; }
    });
    const far = loop(x => {
      if (i === 0) { hills(x, gy + 10 * u, 190 * u, '#efc184', 2, 1); hills(x, gy + 40 * u, 130 * u, '#e4ab66', 3, 4); [0.2, 0.27, 0.34].forEach(a => putPic(x, 'camel', TW * a, gy - 38 * u, 0.3 * u)); putPic(x, 'tower', TW * 0.74, gy - 18 * u, 0.55 * u); }
      if (i === 1) { ridge(x, 8, gy + 30 * u, 470 * u, '#c39a73', '#a87d58', 3); ridge(x, 12, gy + 40 * u, 210 * u, '#96a868', '#7a9156', 9); putPic(x, 'fall', TW * 0.63, gy + 30 * u, 1.15 * u); }
      if (i === 2) { shape(x, '#241b55', null, 0, c => { c.moveTo(0, 0); for (let n = 0; n <= 24; n++) c.lineTo(n / 24 * TW, (n % 2 ? 120 + 130 * hash(n % 24) : 34) * u); c.lineTo(TW, 0); }); shape(x, '#241b55', null, 0, c => { c.moveTo(0, H); for (let n = 0; n <= 20; n++) c.lineTo(n / 20 * TW, gy + (n % 2 ? -110 * hash(n + 4) : 26) * u); c.lineTo(TW, H); }); for (let n = 0; n < 7; n++) crystal(x, TW * (0.08 + n * 0.135), gy + 20 * u, (0.9 + hash(n) * 0.9) * u, (hash(n + 5) - 0.5) * 0.7, CRYS[n % 3]); }
      if (i === 3) { ridge(x, 10, gy + 10 * u, 250 * u, '#c98462', '#b06c50', 5); putPic(x, 'tower', TW * 0.5, gy + 14 * u, 1.35 * u); putPic(x, 'h1', TW * 0.24, gy + 14 * u, 0.72 * u); putPic(x, 'h2', TW * 0.8, gy + 14 * u, 0.68 * u); putPic(x, 'riyam', TW * 0.04, gy + 14 * u, 0.55 * u); }
      if (i === 4) { ridge(x, 8, gy + 10 * u, 400 * u, '#39407a', '#2a2f61', 7); ridge(x, 12, gy + 30 * u, 200 * u, '#4d558f', '#3a4176', 2); }
      x.globalCompositeOperation = 'source-atop'; x.globalAlpha = i === 2 || i === 4 ? 0.3 : 0.36; x.fillStyle = P.sky[2]; x.fillRect(0, 0, TW, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    });
    const near = loop(x => {
      const y = gy + 70 * u, row = (l, s) => l.forEach((n, k) => putPic(x, n, TW * (k + 0.5) / l.length, y + 8 * u, s * u * (0.85 + 0.3 * hash(k + i))));
      if (i === 0) { hills(x, y + 10 * u, 74 * u, '#dba05a', 2, 2.4); row(['date', 'ghaf', 'tent', 'date', 'shrub', 'date'], 0.62); }
      if (i === 1) { row(['date', 'coco', 'banana', 'date', 'coco', 'bush'], 0.72); hills(x, y + 16 * u, 34 * u, '#5a9c50', 4, 1); }
      if (i === 2) { shape(x, '#1a1345', null, 0, c => { c.moveTo(0, H); for (let n = 0; n <= 16; n++) c.lineTo(n / 16 * TW, y + (n % 2 ? -90 * hash(n % 16 + 21) : 20) * u); c.lineTo(TW, H); }); for (let n = 0; n < 5; n++) crystal(x, TW * (0.12 + n * 0.2), y + 14 * u, 1.5 * u, (hash(n + 15) - 0.5) * 0.8, CRYS[(n + 1) % 3]); }
      if (i === 3) { row(['date', 'h3', 'date', 'h1', 'lamp', 'date', 'h2'], 0.56); x.fillStyle = '#b98253'; x.fillRect(0, y, TW, H); for (let a = 0; a < TW; a += TW / 26) x.fillRect(a, y - 13 * u, TW / 44, 15 * u); }
      if (i === 4) { ridge(x, 14, y + 20 * u, 120 * u, '#262c5c', '#1c2149', 11); row(['ghaf', 'lamp', 'ghaf', 'h1', 'lamp'], 0.5); }
      x.globalCompositeOperation = 'source-atop'; x.globalAlpha = i === 2 || i === 4 ? 0.22 : 0.2; x.fillStyle = P.sky[2]; x.fillRect(0, 0, TW, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    });
    sky.top = 0; far.top = i === 2 ? 0 : 0.08; near.top = i === 2 ? 0.3 : 0.36; return (o._tb = { key, sky, far, near, TW, H });
  }
  function paintBack(o, ctx, i, sx, sy) {
    const b = tripBack(o, i); ctx.drawImage(b.sky, 0, 0, o.W, o.H);
    [[b.far, 0.16, 0.1], [b.near, 0.36, 0.2]].forEach(([c, v, w]) => { const dy = Math.round(clamp(sy * w, -70, 40)); for (let a = -(((sx * v) % b.TW) + b.TW) % b.TW; a < o.W; a += b.TW) { const l = Math.max(0, -Math.floor(a)), r = Math.min(b.TW, Math.ceil(o.W - a)), k = c.width / b.TW, t = c.top * b.H; if (r > l && dy > 0 && !t) ctx.drawImage(c, l * k, 0, (r - l) * k, 2, Math.floor(a) + l, 0, r - l, dy + 1); if (r > l) ctx.drawImage(c, l * k, t * k, (r - l) * k, c.height - t * k, Math.floor(a) + l, dy + t, r - l, b.H - t); }  if (dy < 0) { ctx.drawImage(c, 0, c.height - 2, 2, 2, 0, b.H + dy - 1, o.W, -dy + 2); } });
  }
  /* the ground, painted five columns at a time and kept */
  const CHUNK = 5;
  function tripChunk(g, n) {
    const L = g.trip, T = g.T, q = Math.min(DPR, 2), key = L.n + '|' + T + '|' + q; if (g._tc !== key) { g._tc = key; g._chunks = new Map(); }
    let c = g._chunks.get(n); if (c) return c;
    if (g._chunks.size > 9) g._chunks.delete(g._chunks.keys().next().value);
    const P = L.P, top = 6, x0 = n * CHUNK, m = L.map, W = CHUNK * T; c = document.createElement('canvas'); c.width = Math.ceil((W + 2) * q); c.height = Math.ceil((ROWS - top) * T * q);
    const x = c.getContext('2d'); x.scale(q, q); x.translate(-x0 * T, -top * T); const is = (a, r) => (a < 0 || a >= L.w ? true : r >= 0 && r < ROWS && m[r][a] === '#');
    const H = a => hash(a * 1.37 + L.n);
    for (let a = x0 - 1; a <= x0 + CHUNK; a++) for (let r = top; r < ROWS; r++) {   // little things growing on the ground, behind the robot
      if (!is(a, r) || is(a, r - 1) || a < 0 || a >= L.w || H(a * 3 + r) > 0.24) continue; const free = [L.spike, L.jet, L.spring, L.beam, L.lever, L.barrel, L.cp].every(l => l.every(o => Math.abs(o.x - a - 0.5) > 1.6)) && Math.abs(L.end.x - a) > 4 && !'=cvrdD'.includes((m[r - 1] || [])[a]) && !'cvrdD'.includes((m[r - 1] || [])[a + 1] || '.') && !'cvrdD'.includes((m[r - 1] || [])[a - 1] || '.');
      if (!free) continue; let k = P.side[Math.floor(H(a * 7 + r) * P.side.length)]; const flat = [-1, 1].every(d => is(a + d, r) && !is(a + d, r - 1)); if (!flat && ['tent', 'camel', 'h1', 'h2', 'h3', 'chest'].includes(k)) continue;
      if (k === 'x') { crystal(x, (a + 0.3) * T, (r + 0.1) * T, T / 62, -0.25, CRYS[a % 3]); crystal(x, (a + 0.72) * T, (r + 0.1) * T, T / 46, 0.18, CRYS[(a + 1) % 3]); }
      else putPic(x, k, (a + 0.5) * T, (r + 0.06) * T, T / ({ camel: 92, tent: 88, date: 76, ghaf: 78, coco: 92, banana: 90, lamp: 84 }[k] || 104));
    }
    for (let a = x0 - 1; a <= x0 + CHUNK; a++) for (let r = top; r < ROWS; r++) {
      if (is(a, r)) {
        const px = a * T, py = r * T; let deep = 0; while (deep < 7 && is(a, r - 1 - deep)) deep++;
        x.fillStyle = mixHex(P.rock[0], P.rock[1], clamp(deep / 7, 0, 1)); x.fillRect(px - 0.5, py - 0.5, T + 1, T + 1);
        if (P.brick) { x.strokeStyle = 'rgba(80,45,15,.24)'; x.lineWidth = 1.5; const o = (r % 2) * T / 2; x.beginPath(); x.moveTo(px, py + T / 2); x.lineTo(px + T, py + T / 2); x.moveTo(px + ((T / 4 + o) % T), py); x.lineTo(px + ((T / 4 + o) % T), py + T / 2); x.moveTo(px + ((T * 0.75 + o) % T), py + T / 2); x.lineTo(px + ((T * 0.75 + o) % T), py + T); x.stroke(); }
        else {
          x.strokeStyle = 'rgba(0,0,0,.09)'; x.lineWidth = T * 0.09; x.beginPath(); x.moveTo(px, py + T * (0.45 + 0.16 * Math.sin(a * 0.8 + r))); x.lineTo(px + T, py + T * (0.45 + 0.16 * Math.sin((a + 1) * 0.8 + r))); x.stroke();
          const h = H(a * 5 + r * 13); if (h < 0.22) { x.fillStyle = 'rgba(255,255,255,.13)'; x.beginPath(); x.ellipse(px + T * (0.3 + h), py + T * 0.7, T * 0.15, T * 0.09, h * 3, 0, TAU); x.fill(); x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); x.ellipse(px + T * (0.75 - h), py + T * 0.28, T * 0.11, T * 0.07, 0, 0, TAU); x.fill(); } if (P.dark && h > 0.95) crystal(x, px + T / 2, py + T * 0.8, T / 90, h * 9, CRYS[Math.abs(a) % 3]);
        }
      } else if (m[r] && m[r][a] === '=' ) {   // a wooden (or crystal) shelf
        const px = a * T, py = r * T, l = m[r][a - 1] === '=', e = m[r][a + 1] === '='; shape(x, P.dark ? '#7a68d8' : '#a8703a', P.edge, 2.5, boxPath(px - (l ? 6 : 0), py, T + (l ? 6 : 0) + (e ? 6 : 0), T * 0.36, T * 0.1)); x.fillStyle = P.cap; x.fillRect(px - (l ? 1 : -3), py, T + (l ? 1 : -3) + (e ? 1 : -3), T * 0.12); x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + T * 0.5, py + T * 0.14); x.lineTo(px + T * 0.5, py + T * 0.34); x.stroke();
      }
    }
    for (let a = x0 - 1; a <= x0 + CHUNK; a++) for (let r = top; r < ROWS; r++) if (is(a, r)) {   // the outline and the soft top
      const px = a * T, py = r * T; x.strokeStyle = P.edge; x.lineWidth = Math.max(2, T * 0.065); x.lineCap = 'round'; x.beginPath(); if (!is(a - 1, r)) { x.moveTo(px, py); x.lineTo(px, py + T); } if (!is(a + 1, r)) { x.moveTo(px + T, py); x.lineTo(px + T, py + T); } if (!is(a, r + 1) && r < ROWS - 1) { x.moveTo(px, py + T); x.lineTo(px + T, py + T); } x.stroke();
      if (!is(a, r - 1)) { const l = !is(a - 1, r), e = !is(a + 1, r), o = T * 0.08; shape(x, P.cap, null, 0, k => { k.moveTo(px - (l ? o : 1), py + T * 0.04); k.lineTo(px + T + (e ? o : 1), py + T * 0.04); k.lineTo(px + T + (e ? o : 1), py + T * 0.2); for (let z = 3; z >= 0; z--) k.quadraticCurveTo(px + T * (z + 0.5) / 4, py + T * (0.3 + 0.16 * H(a * 4 + z)), px + T * z / 4 - (z ? 0 : l ? o : 1), py + T * 0.2); }); x.beginPath(); x.moveTo(px - (l ? o : 0), py + T * 0.02); x.lineTo(px + T + (e ? o : 0), py + T * 0.02); x.stroke(); x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(px, py + T * 0.07, T, T * 0.05); }
    }
    g._chunks.set(n, c); return c;
  }
  const mixHex = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join() + ')'; };
  /* the treasure of each place: a cut gem */
  const GEMC = [['#ffb02e', '#fff0a8', '#a45a00'], ['#1fd6c1', '#c9fff6', '#0a6f68'], ['#a36bff', '#e9dcff', '#4d1f9e'], ['#ff4f62', '#ffd0d0', '#971226'], ['#4aa8ff', '#dcf0ff', '#124f9b']];
  function drawGem(x, s, i, t) {
    const C = GEMC[i], w = Math.cos(t * 2.2) * 0.22 + 0.86; x.save(); x.scale(s * w, s);
    shape(x, C[0], C[2], 0.09, poly([[-0.5, -0.12], [-0.28, -0.42], [0.28, -0.42], [0.5, -0.12], [0, 0.5]])); shape(x, C[1], null, 0, poly([[-0.22, -0.12], [-0.12, -0.38], [0.12, -0.38], [0.22, -0.12]])); shape(x, 'rgba(255,255,255,.45)', null, 0, poly([[-0.46, -0.12], [-0.22, -0.12], [0, 0.46]])); shape(x, null, C[2], 0.05, c => { c.moveTo(-0.5, -0.12); c.lineTo(0.5, -0.12); c.moveTo(-0.22, -0.12); c.lineTo(0, 0.5); c.lineTo(0.22, -0.12); }); x.restore();
  }
  function drawGear(x, s, t) { x.save(); x.scale(s * Math.max(0.25, Math.abs(Math.cos(t * 2.6))), s); shape(x, '#ffc93c', '#8a5200', 0.08, c => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 4 < 2 ? 0.46 : 0.34; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); }); shape(x, '#fff3c4', '#8a5200', 0.06, oval(0, 0, 0.15, 0.15)); x.restore(); }
  /* Nizar follows on a flying disc */
  function drawPilot(x, s, skin, o) {
    x.save(); x.scale(s, s); shape(x, 'rgba(125,243,255,.35)', null, 0, poly([[-26, 16], [26, 16], [44, 54], [-44, 54]])); drawNizar(x, skin, o);
    shape(x, '#2f3b66', '#0b1030', 4, oval(0, 8, 64, 17)); shape(x, '#22d3ee', null, 0, oval(0, 4, 50, 8)); [-42, 0, 42].forEach((a, i) => shape(x, Math.floor((o.t || 0) * 5 + i) % 3 ? '#ffd54f' : '#ff5252', null, 0, oval(a, 14, 4.5, 4))); x.restore();
  }

  const robot = {
    id: 'robot', title: 'Nizar Robotic', ar: 'روبوتات نزار', icon: '🤖', scoreIcon: '⚙️', accent: '#22d3ee', song: 'robot', hint: '', pad: true, day: false,
    stars: [800, 3000, 7000], levels: 15, bossIcon: '🌪️', bossEvery: 3,
    modes: [{ k: 'nor', e: '😎', ar: 'وسط' }, { k: 'pro', e: '🔥', ar: 'صعب' }, { k: 'leg', e: '💀', ar: 'مستحيل' }],
    tierNow(g) { return modeTier(this, g); },
    art: nizarPic,
    skins: [{ e: '🛠️', k: 'inventor', need: 0, n: 'المخترع' }, { e: '⚽', k: 'oman', need: 800, n: 'المنتخب' }, { e: '🕌', k: 'dishdasha', need: 2500, n: 'الدشداشة' }, { e: '👑', k: 'king', need: 6000, n: 'الملك' }],
    howto: [['🗺️', 'سافر مع روبوتك في ٥ أماكن من عُمان ورجّع الجواهر الضايعة'], ['🔧', 'ركّب روبوتك: كل قطعة لها فايدة في الطريق، وتاخذ خلايا طاقة 🔋'], ['💎', 'في كل مرحلة ٣ جواهر — والجوهرة السرّية تحتاج الأداة الصح!'], ['🌪️', 'كل ثالث مرحلة مطاردة: اركض ولا توقف!'], ['⚙️', 'اجمع التروس: تعبّي القوة الخارقة وتشتري قطع جديدة'], ['⌨️', 'كمبيوتر: الأسهم للحركة، مسافة للقفز، X للأداة، V للقوة']],
    PARTS, ELEM, make: makeTrip, step: stepBot, stats: botStats,

    init(g) {
      const m = modeOf(this), M = TMODE[m];
      g.mode = m; g.M = M; g.keys = {}; g.state = 'play'; g.tab = 'arm'; g.sel = null; g.cam = { x: 0, y: 0 }; g.wind = [];
      g.b = Object.assign({}, BUILD0, Store.get('robot_build', null) || {});
      ['head', 'body', 'arm', 'leg', 'pow'].forEach(s => { if (!PARTS[s][g.b[s]] || !this.owns(s, g.b[s])) g.b[s] = BUILD0[s]; });
      if (!PAINTS[g.b.col]) g.b.col = 1;
      if (botCells(g.b) > this.cap()) Object.assign(g.b, BUILD0, { col: g.b.col, name: g.b.name });
      g.level = g.L = clamp(Store.get('lv_robot_' + m, 1) | 0, 1, 15);
      this.resize(g); this.lab(g);
    },
    resize(g) {
      const tall = g.H > g.W; g.T = Math.round(tall ? Math.min(g.W / 8, (g.H - 190) / 10) : Math.min(g.H / 9.4, g.W / 13)); g.fy = tall ? g.H - 250 : g.H * (g.H < 480 ? 0.72 : 0.74); g.k = g.T / 105;
      g._tb = null; if (g.p) this.camera(g, 1);
    },

    /* ── the workshop ── */
    owns(s, k) { return s === 'col' || PARTS[s][k].p === 0 || (Store.get('robot_own', []) || []).includes(s + ':' + k); },
    cap() { return Math.min(15, 8 + Math.floor((Store.get('robot_top', 0) | 0) / 2)); },
    lab(g) {
      g.phase = 'lab'; g.p = null; g.keys = {}; g.powers = {}; g.sel = null; g.xp = 0; g.trip = makeTrip(g.L, g.M); g.lives = this.hearts(g);
      els.trek.hidden = true; els.pad.hidden = true; els.lab.hidden = false; this.drawLab(g); els.lab.scrollTop = 0;
      if (!els.lab._on) { els.lab._on = 1; els.lab.addEventListener('click', e => { const b = e.target.closest('[data-lab]'); if (b && game === robot && g0().phase === 'lab' && g0().state === 'play') this.tap(g0(), b.dataset.lab, b.dataset.v); }); }
    },
    hearts(g) { return Math.max(1, g.M.hp + botStats(g.b).hp); },
    tap(g, a, v) {
      if (a === 'tab') { g.tab = v; g.sel = null; Sound.sfx.click(); }
      else if (a === 'name') { g.b.name = RNAMES[(RNAMES.indexOf(g.b.name) + 1) % RNAMES.length]; Sound.sfx.click(); }
      else if (a === 'col') { g.b.col = +v; Sound.sfx.catch(+v); }
      else if (a === 'go') { if (botCells(g.b) <= this.cap()) { Store.set('robot_build', g.b); this.begin(g); } return; }
      else if (a === 'part') {
        const s = g.tab, p = PARTS[s][v];
        if (!this.owns(s, v)) {
          const have = Store.get('robot_gears', 0) | 0, nc = botCells(Object.assign({}, g.b, { [s]: v }));
          if (have < p.p) { g.say = 'تحتاج ' + (p.p - have) + ' ⚙️ زيادة — اجمعها في الرحلة!'; Sound.sfx.locked(); }
          else if (g.sel !== v) { g.sel = v; g.say = 'اضغط مرة ثانية عشان تشتري «' + p.n + '» بـ ' + p.p + ' ⚙️' + (nc > this.cap() ? ' — انتبه: يحتاج ' + nc + ' 🔋 وعندك ' + this.cap() : ''); Sound.sfx.click(); }
          else { Store.set('robot_gears', have - p.p); Store.set('robot_own', (Store.get('robot_own', []) || []).concat(s + ':' + v)); g.sel = null; g.say = '🎉 صارت لك «' + p.n + '»!'; Sound.sfx.record(); }
          this.drawLab(g); return;
        }
        const t = Object.assign({}, g.b, { [s]: v });
        if (botCells(t) > this.cap() && botCells(t) > botCells(g.b)) { g.say = '🔋 الخلايا ما تكفي! خفّف قطعة ثانية أول.'; Sound.sfx.locked(); }
        else { g.b = t; g.say = ''; Sound.sfx.power(); g.pop = 0.35; }
      }
      Store.set('robot_build', g.b); g.lives = this.hearts(g); this.drawLab(g);
    },
    drawLab(g) {
      const b = g.b, L = g.trip, P = L.P, st = botStats(b), cap = this.cap(), used = botCells(b), s = g.tab, need = L.secret && PARTS.arm[L.secret], has = need && need.opens === st.opens, dg = P.el && ELEM[P.el];
      const bar = (n, v, c) => `<div class="lab-bar"><span>${n}</span><i><b style="width:${Math.round(clamp(v, 0.06, 1) * 100)}%;background:${c}"></b></i></div>`;
      const cards = s === 'col'
        ? PAINTS.map((p, i) => `<button type="button" class="lab-col${b.col === i ? ' on' : ''}" data-lab="col" data-v="${i}" style="background:linear-gradient(145deg,${p[0]},${p[1]})" aria-label="لون ${i + 1}"></button>`).join('')
        : Object.keys(PARTS[s]).map(k => { const p = PARTS[s][k], own = this.owns(s, k), best = s === 'arm' && need && p.opens === need.opens || s === 'body' && P.el && p.el === P.el; return `<button type="button" class="lab-part${b[s] === k ? ' on' : ''}${own ? '' : ' lock'}${g.sel === k ? ' ask' : ''}${best ? ' best' : ''}" data-lab="part" data-v="${k}"><img src="${partPic(s, k, b.col)}" alt=""><b>${p.n}</b><small>${p.d}</small><span>${own ? '🔋'.repeat(p.c) : '🔒 ' + p.p + ' ⚙️'}</span></button>`; }).join('');
      els.lab.innerHTML = `
        <div class="lab-a">
          <div class="lab-trip${L.chase ? ' run' : ''}"><canvas width="600" height="210" data-c="map"></canvas><div><small>المرحلة ${g.L} ${L.chase ? '— مطاردة!' : ''}</small><b>${P.ar} ${P.e}</b></div></div>
          <div class="lab-me"><canvas width="360" height="360" data-c="me"></canvas><div class="lab-st"><button type="button" class="lab-name" data-lab="name" aria-label="غيّر الاسم">${b.name} 🎲</button>
            ${bar('❤️ القلوب', this.hearts(g) / 6, '#ff5d73')}${bar('👟 السرعة', (st.spd - 4) / 4.3, '#38d6ff')}${bar('⬆️ القفز', (st.jmp + st.air * 1.8 + (st.cling ? 1 : 0)) / 5.4, '#7be08a')}
            <p class="${L.chase ? 'bad' : has ? 'good' : ''}">${L.chase ? '🌪️ ' + P.run + ' وراك — السرعة تفيدك!' : has ? '✅ أداتك تفتح الجوهرة السرّية' : '💎 الجوهرة السرّية تحتاج: ' + need.n}</p>${dg ? `<p class="${st.el === P.el ? 'good' : 'bad'}">${st.el === P.el ? '✅ جسمك محمي من ' : '⚠️ انتبه: أخطار '}${dg[2]} ${dg[0]}</p>` : ''}</div></div>
        </div>
        <div class="lab-b">
          <div class="lab-tabs" role="tablist">${SLOTS.map(([k, e, n]) => `<button type="button" role="tab" aria-selected="${k === s}" data-lab="tab" data-v="${k}">${e}<small>${n}</small></button>`).join('')}</div>
          <div class="lab-grid${s === 'col' ? ' cols' : ''}">${cards}</div>
          <div class="lab-say" aria-live="polite">${g.say || (s === 'col' ? 'اختار لون روبوتك' : 'اختار القطع اللي تنفعك في الطريق')}</div>
          <div class="lab-foot"><div class="lab-cells${used >= cap ? ' full' : ''}"><small>الخلايا ${used}/${cap}</small><i>${Array.from({ length: cap }, (_, i) => `<u class="${i < used ? 'on' : ''}"></u>`).join('')}</i><small>⚙️ ${Store.get('robot_gears', 0) | 0}</small></div><button type="button" class="lab-go" data-lab="go">🗺️ يلا نسافر!</button></div>
        </div>`;
      const x = els.lab.querySelector('[data-c="map"]').getContext('2d'), o = g._mini || (g._mini = {}); o.W = 600; o.H = 210; paintBack(o, x, L.place, 260 + g.L * 170, 0);
      { const got = Store.get('robot_gem_' + g.mode, {}) || {}, a = got[g.L] || [0, 0, 0]; a.forEach((v, i) => { x.save(); x.translate(70 + i * 66, 74); if (!v) x.globalAlpha = 0.45; drawGem(x, 56, L.place, v ? 0 : 0.8); x.restore(); }); }
    },

    /* ── the journey ── */
    begin(g) {
      els.lab.hidden = true; els.trek.hidden = false; els.pad.hidden = false; g.say = ''; hudCache.d = {};
      g.stats = botStats(g.b); g.trip = makeTrip(g.L, g.M); g.p = newBot(g.trip, g.stats, this.hearts(g)); g.p.pow = g.b.pow; g.lives = g.p.hp; g.maxLives = 9;
      g.phase = 'ready'; g.rt = 1.5; g.xp = 0; g.walk = 0; g.ghost = []; g.pilot = { x: 0, y: 17 }; g.cam = { x: 0, y: 0 }; this.camera(g, 1); g.chaseT = 0; g.warned = 0; g.jb = g.ab = g.sb = false; this.day = !g.trip.P.dark && g.trip.place !== 4;
      els.pad.querySelector('[data-pad="s"] span').textContent = PARTS.pow[g.b.pow].e; const A = els.pad.querySelector('[data-pad="a"]'); A.innerHTML = '<img src="' + partPic('arm', g.b.arm, g.b.col) + '" alt=""><small>' + PARTS.arm[g.b.arm].n + '</small>';
      els.trek.style.setProperty('--gem', GEMC[g.trip.place][0]); g.climb(modeTier(this, g), 'الطريق صار أصعب!');
      const P = g.trip.P; if (g.trip.chase) { strip('مطاردة!', P.run + ' وراك — اركض!', '#ff7a1a', '🌪️'); Sound.sfx.alarm(); } else { strip(P.ar, P.tip, '#22d3ee', P.e); Sound.sfx.go(); }
      if (!Store.get('robot_tut', 0)) { Store.set('robot_tut', 1); [[2.6, '⬆️ اضغط مطوّل = قفزة أعلى'], [9, '💤 اقفز فوق العقارب عشان تنام'], [17, '⚙️ التروس تعبّي قوتك الخارقة']].forEach(([t, s]) => g.later(t, () => g.phase === 'go' && g.banner(s, 'arc-b-small'))); }
    },
    press(g, k, d) { if (g.phase === 'lab' && d) return; if (d && !g.keys[k]) { if (k === 'j') g.jb = true; if (k === 'a') g.ab = true; if (k === 's') g.sb = true; } g.keys[k] = d; },
    key(g, type, k) {
      const m = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'j', ' ': 'j', a: 'l', d: 'r', w: 'j', x: 'a', X: 'a', z: 'a', v: 's', V: 's', c: 's', 'ء': 'a', 'ر': 's' }[k];
      if (g.phase === 'lab') { if (type === 'down' && k === 'Enter') { this.tap(g, 'go'); return true; } return false; }
      if (m) { this.press(g, m, type === 'down'); return true; } return false;
    },
    camera(g, dt) {
      const p = g.p, T = g.T, w = g.W / T, want = clamp(p.x - w * (g.trip.chase ? 0.46 : p.face > 0 ? 0.36 : 0.5) + clamp(p.vx, -8, 8) * 0.1, 0, Math.max(0, g.trip.w - w)), dy = p.y - g.fy / T, c = g.cam, ox = c.x, oy = c.y, f = dt >= 1 ? 1 : Math.min(1, dt * 5);
      c.x += (want - c.x) * f; const low = 21.6 - g.fy / T + 1; if (p.on || Math.abs(dy - c.y) > 2.4 || dt >= 1) c.y += (Math.min(dy, low) - c.y) * (dt >= 1 ? 1 : Math.min(1, dt * 4));
      const mx = (ox - c.x) * T, my = (oy - c.y) * T; if (dt < 1) { g.parts.forEach(q => { q.x += mx; q.y += my; }); g.texts.forEach(q => { q.x += mx; q.y += my; }); }
    },
    update(g, dt) {
      if (g.pop > 0) g.pop -= dt;
      if (g.phase === 'lab') return;
      const p = g.p, L = g.trip, K = g.keys;
      if (g.phase === 'ready') { g.rt -= dt; if (g.rt <= 0) g.phase = 'go'; }
      const go = g.phase === 'go', I = go ? { l: K.l, r: K.r, J: K.j, j: g.jb, a: g.ab, s: g.sb } : g.phase === 'won' ? { r: g.wt < 0.4 } : {}; if (go || g.phase === 'ready') g.jb = g.ab = g.sb = false; if (go && g.bot) g.bot(g, I);
      const x0 = p.x; if (g.phase !== 'gone') stepBot(L, p, I, dt, (n, x, y, z) => this.event(g, n, x, y, z));
      g.lives = Math.max(0, p.hp); g.walk += (p.x - x0) * p.face * 2.1; this.camera(g, dt);
      g.pilot.x += clamp(p.x - x0, -0.5, 0.5) * 0.92; g.pilot.x += (p.x - p.face * Math.min(2.3, g.W / g.T * 0.22) - g.pilot.x) * Math.min(1, dt * 2.4); g.pilot.y += (p.y - 3.5 - g.pilot.y) * Math.min(1, dt * 2.4); if (Math.abs(g.pilot.x - p.x) > 14) g.pilot.x = p.x - 3;
      g.xp = clamp(p.x / L.end.x, 0, 1); const X = x => (x - g.cam.x) * g.T, Y = y => (y - g.cam.y) * g.T, S = g.T / 45;
      if (p.on && Math.abs(p.vx) > 4 && (g.dust = (g.dust || 0) - dt) < 0) { g.dust = 0.09; g.burst(X(p.x - p.face * 0.3), Y(p.y) - 3, { n: 1, smoke: true, colors: [L.P.cap], speed: 26 * S, vy: -24 * S, size: 6 * S, life: 0.4 }); }
      if (p.dash > 0 || (g.stats.spd > 7 && Math.abs(p.vx) > 6.6)) { if ((g.gh = (g.gh || 0) - dt) < 0) { g.gh = 0.05; g.ghost.push({ x: p.x, y: p.y, f: p.face, t: 0.25 }); } } g.ghost = g.ghost.filter(q => (q.t -= dt) > 0);
      if (p.fly) g.burst(X(p.x), Y(p.y), { n: 1, colors: ['#ffb02e', '#7df3ff'], speed: 40 * S, vy: 120 * S, size: 5 * S, life: 0.3 });
      const gu = p.frz > 0 ? 0 : gustAt(L, p.t - p.lag); if (gu > 0.05 && Math.random() < gu) g.burst(g.W + 10, rand(0, g.H * 0.8), { n: 1, streak: true, colors: ['#dfe9ff'], vx: -900 * S, size: 2.4 * S, life: 0.9 }); if (gu > 0.3 && !g.gust) { g.gust = 1; Sound.sfx.alarm && 0; } if (gu < 0.05) g.gust = 0;
      if (L.chase && go) { const gap = p.x - p.cx; if (gap < 5.5) { if (gap < 3.5) g.shake((4 - gap) * 1.6 * S, 0.1); if (g.warned < p.t) { g.warned = p.t + 4; g.text(g.W / 2, clamp(g.H * 0.2, 84, 170), 'أسرع!', '#ff5d73', Math.max(26, 34 * S)); buzz(40); } } if (Math.random() < 0.7) { const cx = X(p.cx) - g.T * 0.4; if (cx > -80) g.burst(cx, Y(p.y - rand(-1, 5)), { n: 1, smoke: true, colors: [['#e8c07c', '#bfeef5', '#8b7be0', '#a89c90', '#6b7390'][L.place]], vx: 120 * S, speed: 90 * S, size: 24 * S, life: 0.6 }); } }
      if (p.won && go) this.win(g); if (g.phase === 'won') { g.wt += dt; p.vx *= 0.9; }
      if (p.hp <= 0 && g.phase === 'go') { g.phase = 'gone'; g.gears = p.got; Store.set('robot_gears', (Store.get('robot_gears', 0) | 0) + p.got); g.lives = 1; g.hurt(); g.banner('خلصت الطاقة!', 'arc-b-boss'); g.boom(X(p.x), Y(p.y - 0.9), g.T * 1.3); }
    },
    event(g, n, x, y, z) {
      const X = (x - g.cam.x) * g.T, Y = (y - g.cam.y) * g.T, S = g.T / 45, s = Sound.sfx, M = g.M, say = (t, c, k) => g.text(X, Y - 30 * S, t, c, (k || 20) * S);
      const pts = v => { v = Math.round(v * M.mul); g.score = Math.min(99999, g.score + v); return v; };
      if (n === 'jump') { s.jump(); g.burst(X, Y, { n: 5, smoke: true, colors: [g.trip.P.cap], speed: 60 * S, size: 7 * S, life: 0.35 }); }
      else if (n === 'jump2') { s.jump2(); g.burst(X, Y, { n: 1, ring: true, colors: ['#ffffff'], size: 34 * S, life: 0.3 }); }
      else if (n === 'land') { s.land(); g.burst(X, Y, { n: 8, smoke: true, colors: [g.trip.P.cap], speed: 110 * S, size: 9 * S, life: 0.4 }); }
      else if (n === 'spring') { s.jump2(); g.burst(X, Y, { n: 10, spark: true, colors: ['#ffe23d', '#ffffff'], speed: 420 * S, vy: -200 * S, size: 3 * S, life: 0.35 }); }
      else if (n === 'gear') { s.coin(g.p.got % 8); pts(5); g.hit(X, Y, '#ffd54f', 0.9); }
      else if (n === 'gem') { s.record(); const v = pts(60); say('+' + v, GEMC[g.trip.place][1], 28); g.banner('💎 ' + g.p.gems + '/3', 'arc-b-small'); g.stop(0.06); g.punch(0.05); g.burst(X, Y, { n: 2, ring: true, colors: [GEMC[g.trip.place][0]], size: 90 * S, life: 0.5 }); g.burst(X, Y, { n: 26, spark: true, colors: GEMC[g.trip.place].slice(0, 2).concat('#ffffff'), speed: 560 * S, size: 3.4 * S, life: 0.6 }); }
      else if (n === 'heart') { s.power(); say('+❤️', '#ff8a9c', 26); }
      else if (n === 'flag') { s.levelup(); say('نقطة حفظ!', '#7dff9b', 22); g.burst(X, Y - 60 * S, { n: 18, confetti: true, colors: ['#c8102e', '#ffffff', '#009639'], speed: 240 * S, grav: 420 * S, size: 7 * S, life: 1 }); }
      else if (n === 'lever') { s.power(); say('انفتح الباب!', '#7dff9b', 22); g.shake(5 * S, 0.3); }
      else if (n === 'target') { s.explode(); say('إصابة!', '#7dff9b', 22); g.boom(X, Y, 36 * S); }
      else if (n === 'break') { s.explode(); g.shake(5 * S, 0.15); g.stop(0.03); const c = { c: ['#b9813f', '#e8b56a', '#7a4a1e'], v: ['#3f8a3a', '#ff7a1a', '#ffe23d'], r: ['#8d8496', '#5f586b', '#c9c2d4'] }[z]; g.burst(X, Y, { n: 22, confetti: true, colors: c, speed: 420 * S, grav: 900 * S, size: 13 * S, life: 0.8 }); g.burst(X, Y, { n: 6, smoke: true, colors: [c[0]], speed: 120 * S, size: 18 * S, life: 0.5 }); pts(3); }
      else if (n === 'sleep') { s.hit(); const v = pts(10); say('💤 +' + v, '#bfe9ff', 21); g.burst(X, Y - 14 * S, { n: 1, ring: true, colors: ['#bfe9ff'], size: 50 * S, life: 0.35 }); g.stop(0.03); }
      else if (n === 'need') { s.locked(); const k = Object.values(PARTS.arm).find(a => a.opens === z); say('🔒 تحتاج ' + (k ? k.n : ''), '#ffe082', 19); }
      else if (n === 'immune') say('محمي!', '#7df3ff', 19);
      else if (n === 'helm') { s.shield(); say('الخوذة حمتك!', '#ffe082', 21); g.shake(6 * S, 0.2); }
      else if (n === 'hurt' || n === 'fall' || n === 'caught' || n === 'splash') {
        if (n === 'splash') g.burst(X, Y - 20 * S, { n: 26, colors: ['#bff3ff', '#ffffff', g.trip.P.water[0]], speed: 330 * S, vy: -260 * S, grav: 900 * S, size: 7 * S, life: 0.8 }); if (n === 'hurt') { g.hit(X, Y, z === 'elec' ? '#ffe23d' : z === 'fire' ? '#ff7a1a' : '#ff5d73', 3); }
        if (g.p.hp > 0) { g.lives = g.p.hp + 1; g.hurt(); } if (n !== 'hurt' && g.p.hp > 0) g.warp = 1;
      }
      else if (n === 'swing') { if (g.stats.opens !== 't') s.jump(); }
      else if (n === 'slam') { s.land(); g.shake(8 * S, 0.2); g.burst(X, Y, { n: 1, ring: true, colors: ['#ffe082'], size: 110 * S, life: 0.35 }); g.burst(X, Y, { n: 10, smoke: true, colors: [g.trip.P.cap], speed: 260 * S, size: 12 * S, life: 0.4 }); }
      else if (n === 'shot') s.shoot(); else if (n === 'zip') s.jump2(); else if (n === 'puff') g.hit(X, Y, '#9be8ff', 2);
      else if (n === 'crumb') { s.hit(); } else if (n === 'crack') s.count(); else if (n === 'shatter') { if (X > -50 && X < g.W + 50) { s.hit(); g.burst(X, Y, { n: 12, confetti: true, colors: ['#c6f4ff', '#ffffff', '#7cc7ee'], speed: 260 * S, grav: 700 * S, size: 8 * S, life: 0.5 }); } }
      else if (n === 'power') { const P = PARTS.pow[z], c = P.el ? ELEM[P.el][1] : '#ffffff'; s.power(); g.punch(0.08); g.stop(0.05); g.flash(c, 0.3); g.banner(P.e + ' ' + P.n + '!', 'arc-b-small'); g.burst(X, Y, { n: 2, ring: true, colors: [c], size: 130 * S, life: 0.45 }); g.burst(X, Y, { n: 24, spark: true, colors: [c, '#ffffff'], speed: 680 * S, size: 3.6 * S, life: 0.5 }); }
    },
    win(g) {
      const L = g.L, p = g.p, S = g.S, st = clamp(p.gems, 1, 3), key = 'robot_st_' + g.mode, all = (Store.get(key, []) || []).slice(), first = !all[L - 1], last = L === 15; g.phase = 'won'; g.wt = 0; g.keys = {}; p.inv = 99;
      all[L - 1] = Math.max(all[L - 1] || 0, st); Store.set(key, all); Store.set('robot_top', Math.max(Store.get('robot_top', 0) | 0, L)); if (L < 15) Store.set('lv_robot_' + g.mode, L + 1);
      { const got = Store.get('robot_gem_' + g.mode, {}) || {}, a = (got[L] || [0, 0, 0]).slice(); g.trip.gem.forEach((_, i) => { if (p.br['g' + i]) a[i] = 1; }); got[L] = a; Store.set('robot_gem_' + g.mode, got); }
      const gears = p.got + Math.round((25 + 5 * L) * (first ? 1 : 0.4)), pts = Math.round((100 + 25 * L + p.hp * 20 + Math.max(0, 120 - p.t)) * g.M.mul); Store.set('robot_gears', (Store.get('robot_gears', 0) | 0) + gears); g.score = Math.min(99999, g.score + pts);
      Sound.sfx.levelup(); g.flash('#ffffff', 0.4); g.punch(0.1); const X = (g.trip.end.x - g.cam.x) * g.T, Y = (p.y - 1.5 - g.cam.y) * g.T; g.burst(X, Y, { n: 40, spark: true, colors: [GEMC[g.trip.place][0], '#ffffff', '#ffe23d'], speed: 800 * S, size: 4 * S, life: 0.8 });
      g.later(0.9, () => { Sound.sfx.record(); g.banner(last ? '👑 رجّعت كل الجواهر!' : '⭐'.repeat(st), 'arc-b-lvl'); g.text(g.W / 2, g.H * 0.4, '+' + pts + '   ⚙️ +' + gears, '#ffe082', 27 * S); g.burst(g.W / 2, -10, { n: 80, spreadX: g.W / 2, colors: ['#c8102e', '#ffffff', '#009639', '#ffd54f'], speed: 160 * S, vy: 140 * S, grav: 260 * S, size: 9 * S, life: 2, confetti: true }); });
      g.later(3, () => { if (last) { over(); return; } g.say = '⚙️ جمعت ' + gears + ' ترس!' + (first && L % 2 === 0 && this.cap() < 15 ? ' 🔋 وخلية طاقة جديدة!' : p.gems < 3 ? ' ارجع لباقي الجواهر متى ما تبي' : ' 💎 كل الجواهر!'); g.L++; g.level = g.L; this.lab(g); });
    },
    hud(g) {
      if (!g.p) return; const D = hudCache.d || (hudCache.d = {}), p = g.p, L = g.trip, set = (k, v, fn) => { if (D[k] !== v) { D[k] = v; fn(v); } }, q = v => Math.round(clamp(v / L.end.x, 0, 1) * 200) / 2;
      set('g', L.gem.map((_, i) => (p.br['g' + i] ? 1 : 0)).join(''), v => { els.tGems.innerHTML = [...v].map((c, i) => `<i class="${c === '1' ? 'on' : ''}${L.gem[i].secret ? ' sec' : ''}"></i>`).join(''); });
      set('x', q(p.x), v => { els.tMe.style.left = v + '%'; els.tFill.style.width = v + '%'; }); set('c', L.chase ? q(Math.max(0, p.cx)) : -1, v => { els.tRun.hidden = v < 0; els.tRun.style.left = v + '%'; });
      set('p', Math.round(p.sp * 50) * 2, v => { const b = els.pad.querySelector('[data-pad="s"]'); b.style.setProperty('--p', v / 100); b.classList.toggle('full', v >= 100); });
    },

    render(g, ctx) {
      const { W, H, T } = g, L = g.trip, P = L.P, c = g.cam;
      if (g.phase === 'lab') {
        ctx.fillStyle = '#0b1030'; ctx.fillRect(0, 0, W, H); const cv = els.lab.querySelector('[data-c="me"]'); if (!cv) return; const x = cv.getContext('2d'), Q = performance.now() / 1000; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 360, 360);
        const z = 1.42 * (1 + 0.12 * Math.max(0, g.pop || 0) * Math.sin((g.pop || 0) * 30)); x.fillStyle = 'rgba(34,211,238,.25)'; x.beginPath(); x.ellipse(170, 326, 130, 22, 0, 0, TAU); x.fill(); x.strokeStyle = '#22d3ee'; x.lineWidth = 3; x.stroke(); x.translate(168, 326); x.scale(z, z); const cy = Q % 4; drawBot(x, g.b, { t: Q, walk: Q * 6, move: cy > 2 ? 0.8 : 0, q: cy < 0.35 ? -cy / 0.35 : cy < 0.45 ? lerp(-1, 1, (cy - 0.35) * 10) : cy < 0.9 ? 1 - (cy - 0.45) / 0.45 : 0 }); return;
      }
      const p = g.p, t = p.t - p.lag, X = x => (x - c.x) * T, Y = y => (y - c.y) * T, vis = (o, m) => o.x > c.x - (m || 2) && o.x < c.x + W / T + (m || 2), cold = p.frz > 0;
      const at = (x, y, fn, s) => { ctx.save(); ctx.translate(X(x), Y(y)); ctx.scale(T * (s || 1), T * (s || 1)); fn(ctx); ctx.restore(); };
      paintBack(g, ctx, L.place, c.x * T, c.y * T - 4 * T);
      // the gate at the end
      if (vis(L.end, 5)) at(L.end.x, L.end.y, x => { const q = Math.sin(g.t * 3) * 0.06; [[1.45, 0.25], [1.15, 0.5], [0.85, 0.9]].forEach(([r, a], i) => { x.globalAlpha = a; x.fillStyle = GEMC[L.place][i === 2 ? 1 : 0]; x.beginPath(); x.ellipse(0, -1.75, r * 0.72 + q, r * 1.18 + q, 0, 0, TAU); x.fill(); }); x.globalAlpha = 1; [-1, 1].forEach(s => shape(x, '#f7f1e3', '#7a5a2c', 0.07, boxPath(s * 1.35 - 0.22, -3, 0.44, 3, 0.08))); shape(x, '#c8102e', '#7a5a2c', 0.07, boxPath(-1.8, -3.55, 3.6, 0.62, 0.12)); for (let i = -3; i <= 3; i++) shape(x, i % 2 ? '#fff' : '#12a866', null, 0, poly([[i * 0.48, -3.46], [i * 0.48 + 0.17, -3.24], [i * 0.48, -3.02], [i * 0.48 - 0.17, -3.24]])); });
      L.cp.forEach((q, i) => { if (!vis(q)) return; const on = p.cp >= i, off = L.M.few && i % 2 === 0 && L.cp.length > 1; if (off) return; at(q.x, q.y, x => { shape(x, '#e5e7eb', '#475569', 0.05, boxPath(-0.05, -2.5, 0.1, 2.5, 0.04)); const w = Math.sin(g.t * 6) * 0.06, h = on ? -2.4 : -1.1; if (on) { [['#ffffff', 0], ['#c8102e', 0.26], ['#009639', 0.52]].forEach(([k, a]) => shape(x, k, null, 0, z => { z.moveTo(0.05, h + a); z.quadraticCurveTo(0.6, h + a + w * 2, 1.15, h + a + w); z.lineTo(1.15, h + a + 0.27 + w); z.quadraticCurveTo(0.6, h + a + 0.27 + w * 2, 0.05, h + a + 0.27); })); shape(x, '#c8102e', null, 0, z => z.rect(0.05, h, 0.28, 0.79)); } else shape(x, '#94a3b8', '#475569', 0.04, poly([[0.05, h], [0.85, h + 0.3], [0.05, h + 0.6]])); }); });
      // things in the air and on the walls behind him
      L.hook.forEach(h => { if (vis(h)) { const can = g.stats.opens === 'h' && Math.hypot(h.x - p.x, h.y - p.y + 1) < 9.5; if (can) glow(ctx, '#ffe23d', X(h.x), Y(h.y), T * (1.1 + 0.15 * Math.sin(g.t * 6)), 0.8); at(h.x, h.y, x => { shape(x, null, '#4b5563', 0.1, z => { z.moveTo(0, -9); z.lineTo(0, -0.4); }); shape(x, null, '#1f2937', 0.26, z => z.arc(0, 0, 0.36, 0, TAU)); shape(x, null, '#ffc93c', 0.15, z => z.arc(0, 0, 0.36, 0, TAU)); }); } });
      L.target.forEach(h => { if (vis(h)) at(h.x, h.y, x => { const hit = p.br[h.id]; ['#ffffff', '#e11d38', '#ffffff', hit ? '#22c55e' : '#e11d38'].forEach((k, i) => shape(x, k, i ? null : '#3b0a12', 0.06, oval(0, 0, 0.6 - i * 0.15, 0.6 - i * 0.15))); }); });
      // ground
      ctx.imageSmoothingEnabled = true; for (let n = Math.floor(c.x / CHUNK); n <= Math.floor((c.x + W / T) / CHUNK); n++) { if (n < 0 || n * CHUNK >= L.w) continue; const s = tripChunk(g, n), q = Math.min(DPR, 2); ctx.drawImage(s, Math.round(X(n * CHUNK) * q) / q, Math.round(Y(6) * q) / q, s.width / q, s.height / q); }
      // doors, crates, thorns, rock
      const c0 = Math.max(0, Math.floor(c.x)), c1 = Math.min(L.w - 1, Math.ceil(c.x + W / T)), r0 = Math.max(0, Math.floor(c.y)), r1 = Math.min(ROWS - 1, Math.ceil(c.y + H / T));
      for (let a = c0; a <= c1; a++) for (let r = r0; r <= r1; r++) { const ch = L.map[r][a]; if (!'cvrdD'.includes(ch) || p.br[L.gid[r + ',' + a]]) continue; at(a, r, x => {
        if (ch === 'c') { shape(x, '#c98d48', '#5b3413', 0.07, boxPath(0.03, 0.03, 0.94, 0.94, 0.1)); shape(x, null, '#8a5a2b', 0.12, z => { z.moveTo(0.16, 0.84); z.lineTo(0.84, 0.16); }); shape(x, null, '#e8b56a', 0.05, z => z.rect(0.16, 0.16, 0.68, 0.68)); }
        else if (ch === 'v') { shape(x, null, '#1d4f22', 0.3, z => { z.moveTo(0.5, -0.05); z.bezierCurveTo(0.05, 0.3, 0.95, 0.7, 0.5, 1.05); }); shape(x, null, '#4da047', 0.18, z => { z.moveTo(0.5, -0.05); z.bezierCurveTo(0.05, 0.3, 0.95, 0.7, 0.5, 1.05); }); [[0.3, 0.25, -1], [0.72, 0.68, 1], [0.6, 0.12, 1], [0.38, 0.86, -1]].forEach(([u, w, s]) => shape(x, '#e7f7c8', '#1d4f22', 0.03, poly([[u, w - 0.08], [u + s * 0.26, w], [u, w + 0.08]]))); }
        else if (ch === 'r') { shape(x, '#8d8496', '#3b3545', 0.07, poly([[0.04, 0.2], [0.3, 0.02], [0.8, 0.05], [0.97, 0.35], [0.93, 0.85], [0.6, 0.98], [0.12, 0.92]])); shape(x, null, '#5f586b', 0.06, z => { z.moveTo(0.3, 0.1); z.lineTo(0.48, 0.45); z.lineTo(0.3, 0.8); z.moveTo(0.48, 0.45); z.lineTo(0.85, 0.55); }); }
        else { shape(x, '#3d4a78', '#0f1630', 0.06, z => z.rect(0.08, -0.02, 0.84, 1.04)); shape(x, r % 2 ? '#ffd54f' : '#e11d38', null, 0, poly([[0.16, 0.3], [0.84, 0.05], [0.84, 0.4], [0.16, 0.65]])); }
      }); }
      L.lever.forEach(o => { if (vis(o)) { const on = p.br[o.id]; if (!on) glow(ctx, '#ffe23d', X(o.x), Y(o.y - 0.7), T * 0.9, 0.55 + 0.25 * Math.sin(g.t * 5)); at(o.x, o.y, x => { x.save(); x.translate(0, -0.15); x.rotate(on ? 0.7 : -0.7); shape(x, '#cbd5e1', '#1f2937', 0.05, boxPath(-0.06, -1, 0.12, 1, 0.05)); shape(x, on ? '#22c55e' : '#e11d38', '#1f2937', 0.05, oval(0, -1.02, 0.2, 0.2)); x.restore(); shape(x, '#475569', '#1f2937', 0.05, boxPath(-0.42, -0.26, 0.84, 0.26, 0.08)); }); } });
      L.spring.forEach((o, i) => { if (!vis(o)) return; const a = p.bi === i && p.boing ? p.t - p.boing : 9, h = 0.42 + (a < 0.4 ? 0.5 * Math.sin(a * 24) * (1 - a / 0.4) : 0); at(o.x, o.y, x => { shape(x, null, '#1f2937', 0.13, z => { for (let k = 0; k <= 5; k++) z.lineTo(k % 2 ? 0.28 : -0.28, -h * k / 5); }); shape(x, null, '#e5e7eb', 0.07, z => { for (let k = 0; k <= 5; k++) z.lineTo(k % 2 ? 0.28 : -0.28, -h * k / 5); }); shape(x, '#ff4f62', '#5b0a18', 0.06, boxPath(-0.55, -h - 0.16, 1.1, 0.2, 0.09)); }); });
      L.spike.forEach(o => { if (vis(o)) at(o.x, o.y, x => { [-0.33, 0, 0.33].forEach(a => { shape(x, P.dark ? '#d9cfff' : '#e8edf6', '#2b3146', 0.05, poly([[a - 0.17, 0.05], [a, -0.62], [a + 0.17, 0.05]])); shape(x, 'rgba(60,70,110,.35)', null, 0, poly([[a, -0.55], [a + 0.14, 0.03], [a + 0.02, 0.03]])); }); }); });
      const plank = (x, y, w, shake, col) => at(x + (shake ? Math.sin(g.t * 70) * 0.04 : 0), y, z => { shape(z, col[0], col[1], 0.07, boxPath(-w / 2, 0, w, 0.4, 0.14)); shape(z, col[2], null, 0, boxPath(-w / 2 + 0.08, 0.04, w - 0.16, 0.1, 0.05)); });
      L.crumb.forEach((f, i) => { if (!vis(f, 4)) return; const b = p.br['f' + i], a = b === undefined ? -1 : p.t - b; if (a > 1.4) return; plank(f.x + f.w / 2, f.y + (a > 0.55 ? 14 * (a - 0.55) * (a - 0.55) : 0), f.w, a >= 0 && a <= 0.55, ['#b08a68', '#4a2f1b', '#d8b590']); at(f.x + f.w / 2, f.y + (a > 0.55 ? 14 * (a - 0.55) * (a - 0.55) : 0), z => shape(z, null, '#4a2f1b', 0.05, k => { k.moveTo(-0.3, 0.02); k.lineTo(-0.1, 0.2); k.lineTo(-0.25, 0.38); k.moveTo(0.35, 0.02); k.lineTo(0.25, 0.22); })); });
      L.mover.forEach(m => { const [a, b] = moverAt(m, t); if (!vis({ x: a }, 3)) return; ctx.setLineDash([T * 0.12, T * 0.2]); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(X(m.x0), Y(m.y0 + 0.2)); ctx.lineTo(X(m.x1), Y(m.y1 + 0.2)); ctx.stroke(); ctx.setLineDash([]); plank(a, b, 3, false, ['#3b82c4', '#0f2a4a', '#a8dcff']); [-1, 1].forEach(s => at(a + s, b + 0.44, z => { shape(z, '#ffb02e', null, 0, z2 => { z2.moveTo(-0.14, 0); z2.quadraticCurveTo(0, 0.4 + 0.14 * Math.sin(g.t * 30 + s), 0.14, 0); }); })); });
      // gears, hearts and gems
      L.gear.forEach((o, i) => { if (!p.br['o' + i] && vis(o)) at(o.x, o.y + Math.sin(g.t * 3 + o.x) * 0.06, x => drawGear(x, 0.8, g.t + o.x * 0.2)); });
      L.heart.forEach((o, i) => { if (!p.br['h' + i] && vis(o)) { glow(ctx, '#ff5d73', X(o.x), Y(o.y), T * 0.9, 0.6); drawEmoji(ctx, '❤️', X(o.x), Y(o.y + Math.sin(g.t * 3) * 0.1), T * 0.8, 0, 1, 1); } });
      L.gem.forEach((o, i) => { if (p.br['g' + i] || !vis(o)) return; const y = o.y + Math.sin(g.t * 2.4 + i) * 0.12; glow(ctx, GEMC[L.place][0], X(o.x), Y(y), T * (1.25 + 0.15 * Math.sin(g.t * 4)), 0.75); at(o.x, y, x => drawGem(x, 1.05, L.place, g.t + i)); });
      // creatures
      L.en.forEach((e, i) => { if (!vis({ x: e.x0 }, 8)) return; const z = p.br['e' + i], k = 'e' + i, now = enemyAt(L, e, t), q = z ? (g.nap && g.nap[k]) || now : now; g.nap = g.nap || {}; if (z && !g.nap[k]) g.nap[k] = now; if (!z) delete g.nap[k]; at(q[0], z && e.k === 'a' ? L.low[Math.floor(q[0])] || q[1] : q[1], x => { x.scale(q[2], 1); (e.k === 'b' ? crab : bat)(x, g.t, z, L.place, cold); }); if (z) drawEmoji(ctx, '💤', X(q[0]) + T * 0.4, Y((e.k === 'a' ? L.low[Math.floor(q[0])] || q[1] : q[1]) - 1.1 - 0.1 * Math.sin(g.t * 3)), T * 0.5, 0, 1, 1); });
      // Nizar on his disc, then the robot
      { const n = g.pilot; ctx.save(); ctx.translate(X(n.x), Y(n.y) + Math.sin(g.t * 2.2) * T * 0.12); drawPilot(ctx, T / 118, g.skin, { t: g.t, happy: p.inv > 0.6 && g.phase === 'go' ? 0.2 : 1, look: clamp((p.x - n.x) / 3, -1, 1), cheer: g.phase === 'won' }); ctx.restore(); }
      g.ghost.forEach(q => { ctx.save(); ctx.globalAlpha = q.t; ctx.translate(X(q.x), Y(q.y)); ctx.scale(q.f * T * 0.0092, T * 0.0092); drawBot(ctx, g.b, { t: g.t, air: 1 }); ctx.restore(); });
      if (g.phase !== 'gone' && !(g.phase === 'won' && g.wt > 0.75)) {
        const s = T * 0.0092 * (g.phase === 'won' ? Math.max(0, 1 - g.wt / 0.75) : 1), px = X(p.x), py = Y(p.y) + 2; let gy = Math.floor(p.y); while (gy < ROWS && !'#='.includes((L.map[gy] || [])[Math.floor(p.x)] || '.') && gy - p.y < 7) gy++; if (gy - p.y < 7) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(px, Y(p.on ? p.y : gy) + 2, T * 0.5 * (1 - Math.min(0.6, (gy - p.y) / 9)), T * 0.08, 0, 0, TAU); ctx.fill(); }
        if (p.sp >= 1) glow(ctx, '#ffe23d', px, py - T, T * (1.5 + 0.12 * Math.sin(g.t * 9)), 0.5); if (P.dark) glow(ctx, '#fff0b8', px, py - T, T * 2.6, 0.35);
        if (p.zip) { shape(ctx, null, '#1f2937', T * 0.13, z => { z.moveTo(px, py - T * 1.1); z.lineTo(X(p.zip.x), Y(p.zip.y)); }); shape(ctx, null, '#ffd54f', T * 0.06, z => { z.moveTo(px, py - T * 1.1); z.lineTo(X(p.zip.x), Y(p.zip.y)); }); }
        ctx.save(); ctx.translate(px, py); ctx.scale(s * p.face, s); if (p.inv > 0 && p.inv < 5 && Math.floor(p.inv * 14) % 2) ctx.globalAlpha = 0.45;
        const q = p.at > 0 ? (p.at > 0.27 ? -(0.36 - p.at) / 0.09 : p.at > 0.2 ? lerp(1, -1, (p.at - 0.2) / 0.07) : p.at / 0.2) : p.dash > 0 ? 0.8 : 0; drawBot(ctx, g.b, { t: g.t, walk: g.walk, move: p.on ? Math.min(1, Math.abs(p.vx) / 4) : 0, air: !p.on, q, hurt: p.knock > 0, mad: p.at > 0, lean: clamp(p.vx * p.face / 42, -0.18, 0.24) + (p.dash > 0 ? 0.3 : 0) });
        ctx.globalAlpha = 1; if (p.helm) shape(ctx, 'rgba(255,226,61,.0)', 'rgba(255,226,61,.75)', 5, z => z.arc(2, -172, 48, Math.PI * 1.05, Math.PI * 1.95)); if (p.shield > 0) shape(ctx, 'rgba(110,227,255,.22)', 'rgba(220,252,255,.95)', 5, oval(0, -98, 100, 122)); ctx.restore();
      }
      if (p.shot) { glow(ctx, '#5cd4ff', X(p.shot.x), Y(p.shot.y), T, 0.9); ctx.fillStyle = '#e8fbff'; circle(ctx, X(p.shot.x), Y(p.shot.y), T * 0.24); }
      if (p.wave) { const w = p.wave; glow(ctx, '#ff5a1a', X(w.x), Y(w.y - 1), T * 2.4, 0.8); for (let i = 4; i >= 0; i--) { const h = (2.5 - i * 0.35 + 0.2 * Math.sin(w.t * 30 + i)) * T, a = X(w.x - w.d * i * 0.4), b = Y(w.y); ctx.globalAlpha = 1 - i * 0.17; shape(ctx, i % 2 ? '#ffb02e' : '#ff5a1a', null, 0, z => { z.moveTo(a - T * 0.5, b); z.quadraticCurveTo(a - T * 0.4, b - h * 0.6, a + w.d * T * 0.3, b - h); z.quadraticCurveTo(a + T * 0.6, b - h * 0.4, a + T * 0.5, b); }); } ctx.globalAlpha = 1; }
      if (p.ray > 0) { const a = X(p.x + p.face * 0.6), e = X(p.x + p.face * 14), y = Y(p.y - 1), h = T * 0.8 * (p.ray / 0.45); [['rgba(255,77,240,.4)', 1.8], ['#ff4df0', 1], ['#ffffff', 0.45]].forEach(([k, z]) => { ctx.fillStyle = k; ctx.fillRect(Math.min(a, e), y - h * z / 2, Math.abs(e - a), h * z); }); }
      // fire, electricity, ice, barrels
      L.jet.forEach(j => { if (!vis(j)) return; const on = cold ? 0 : jetAt(L, j, t); at(j.x, j.y, x => { if (on === 1) { [[1, '#ff5a1a'], [0.72, '#ffb02e'], [0.4, '#fff3a8']].forEach(([w, k], i) => { const h = 3.1 - i * 0.5 + 0.2 * Math.sin(g.t * 34 + i); shape(x, k, null, 0, z => { z.moveTo(-0.32 * w, -0.2); z.bezierCurveTo(-0.6 * w, -h * 0.5, -0.2 * w, -h * 0.8, Math.sin(g.t * 21) * 0.1, -h); z.bezierCurveTo(0.25 * w, -h * 0.8, 0.6 * w, -h * 0.5, 0.32 * w, -0.2); }); }); } else if (on) shape(x, '#ffb02e', null, 0, z => { z.moveTo(-0.2, -0.2); z.quadraticCurveTo(0, -0.9 + 0.2 * Math.sin(g.t * 40), 0.2, -0.2); }); shape(x, cold ? '#9be8ff' : '#4b5563', '#111827', 0.06, boxPath(-0.42, -0.26, 0.84, 0.32, 0.08)); }); if (on === 1) glow(ctx, '#ff7a1a', X(j.x), Y(j.y - 1.4), T * 2.2, 0.55); });
      L.beam.forEach(b => { if (!vis(b)) return; const on = cold ? 0 : beamAt(L, b, t), x = X(b.x), y1 = Y(b.y), y0 = Math.min(-10, Y(b.y - 12)); if (on === 1) { glow(ctx, '#7df3ff', x, y1 - T * 1.5, T * 2, 0.6); [['rgba(125,243,255,.45)', 0.5], ['#fff36b', 0.2], ['#ffffff', 0.08]].forEach(([k, w]) => { ctx.strokeStyle = k; ctx.lineWidth = T * w; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x, y1 - T * 0.3); for (let i = 1; y1 - i * T * 0.6 > y0; i++) ctx.lineTo(x + (hash(i + Math.floor(g.t * 24) * 7) - 0.5) * T * 0.5, y1 - i * T * 0.6); ctx.stroke(); }); } else if (on) { ctx.strokeStyle = 'rgba(255,243,107,.7)'; ctx.lineWidth = 2; ctx.setLineDash([5, 9]); ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y0); ctx.stroke(); ctx.setLineDash([]); } at(b.x, b.y, z => { shape(z, cold ? '#9be8ff' : '#37406b', '#0b1030', 0.06, boxPath(-0.4, -0.3, 0.8, 0.36, 0.1)); shape(z, on ? '#fff36b' : '#7a83ad', '#0b1030', 0.05, oval(0, -0.34, 0.2, 0.2)); }); });
      L.ice.forEach((q, i) => { if (!vis(q)) return; const b = p.br['i' + i], a = b === undefined ? -1 : t - b, f = Math.max(0, a - 0.42), y = q.y + 17 * f * f; if (a >= 0 && y + 1 >= q.gy) return; at(q.x + (a >= 0 && a < 0.42 ? Math.sin(g.t * 80) * 0.06 : 0), y, x => { if (a < 0.42) shape(x, null, '#6d8fd0', 0.05, z => { z.moveTo(-0.5, -0.35); z.lineTo(0.5, -0.35); }); shape(x, '#c6f4ff', '#2b6fa0', 0.06, poly([[-0.36, -0.35], [0.36, -0.35], [0.12, 0.5], [0, 1.05], [-0.14, 0.45]])); shape(x, '#ffffff', null, 0, poly([[-0.2, -0.28], [-0.04, -0.28], [-0.06, 0.4]])); }); });
      L.barrel.forEach(b => { if (!vis({ x: b.x - 10 }, 14)) return; at(b.x, b.y, x => { shape(x, '#3b4366', '#0b1030', 0.07, boxPath(-0.2, -1.5, 1.2, 1.5, 0.14)); shape(x, '#0b1030', null, 0, oval(-0.1, -0.62, 0.3, 0.55)); shape(x, '#ff5252', null, 0, oval(0.5, -1.2, 0.12, 0.12)); }); barrelsAt(L, b, t).forEach(([x, y]) => { ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(-t * 9); drawEmoji(ctx, 'art:barrel', 0, 0, T * 0.98, 0, 1, 1); ctx.restore(); }); });
      // water in the gaps
      if (P.water) for (let a = c0; a <= c1; a++) if (L.map[Math.min(ROWS - 1, L.low[a])][a] === '~') { const y = Y(L.low[a] + 0.45), w = i => Math.sin((a + i) * 1.9 + g.t * 2.6) * T * 0.07; ctx.globalAlpha = 0.86; ctx.fillStyle = P.water[0]; ctx.beginPath(); ctx.moveTo(X(a) - 0.6, y + w(0)); ctx.quadraticCurveTo(X(a + 0.5), y + w(0.5), X(a + 1) + 0.6, y + w(1)); ctx.lineTo(X(a + 1) + 0.6, H + 20); ctx.lineTo(X(a) - 0.6, H + 20); ctx.fill(); ctx.fillStyle = P.water[1]; ctx.globalAlpha = 0.5; ctx.fillRect(X(a) - 0.6, y + T * 0.9, T + 1.2, H); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = T * 0.06; ctx.beginPath(); ctx.moveTo(X(a), y + w(0)); ctx.quadraticCurveTo(X(a + 0.5), y + w(0.5), X(a + 1), y + w(1)); ctx.stroke(); ctx.globalAlpha = 1; }
      if (L.chase) this.chaser(g, ctx, X(p.cx), Y(p.y), t);
      if (P.dark) { if (!g._dk || g._dk.T !== T) { const k = g._dk = document.createElement('canvas'), z = k.getContext('2d'); k.T = T; k.width = k.height = 170; const q = z.createRadialGradient(85, 85, 26, 85, 85, 85); q.addColorStop(0, 'rgba(6,3,26,0)'); q.addColorStop(1, 'rgba(6,3,26,.66)'); z.fillStyle = q; z.fillRect(0, 0, 170, 170); } const r = T * 8.5, a = X(p.x) - r, b = Y(p.y - 1) - r; ctx.drawImage(g._dk, a, b, r * 2, r * 2); ctx.fillStyle = 'rgba(6,3,26,.66)'; if (a > -60) ctx.fillRect(-60, -60, a + 60, H + 120); if (a + r * 2 < W + 60) ctx.fillRect(a + r * 2, -60, W, H + 120); if (b > -60) ctx.fillRect(a, -60, r * 2, b + 60); if (b + r * 2 < H + 60) ctx.fillRect(a, b + r * 2, r * 2, H); }
      if (cold) { ctx.globalAlpha = 0.2 * Math.min(1, p.frz); ctx.fillStyle = '#9be8ff'; ctx.fillRect(-60, -60, W + 120, H + 120); ctx.globalAlpha = 1; }
      // an arrow to the nearest gem
      if (g.stats.find && g.phase === 'go') { let b = null; L.gem.forEach((o, i) => { if (p.br['g' + i]) return; const d = Math.abs(o.x - p.x); if (!b || d < b.d) b = { o, d }; }); if (b && !(vis(b.o, -0.5) && Y(b.o.y) > 90) && b.d < 60) { const a = Math.atan2(b.o.y - p.y + 1, b.o.x - p.x), ax = X(p.x) + Math.cos(a) * T * 2, ay = Y(p.y - 1) + Math.sin(a) * T * 1.9; ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.scale(T, T); ctx.globalAlpha = 0.75 + 0.25 * Math.sin(g.t * 6); shape(ctx, GEMC[L.place][0], '#ffffff', 0.07, poly([[0.42, 0], [-0.14, -0.3], [-0.02, 0], [-0.14, 0.3]])); ctx.restore(); } }
      if (g.warp > 0) { g.warp -= 0.05; ctx.globalAlpha = Math.max(0, g.warp); ctx.fillStyle = '#060318'; ctx.fillRect(-60, -60, W + 120, H + 120); ctx.globalAlpha = 1; }
    },
    chaser(g, x, px, py, t) {   // what runs after you
      const T = g.T, H = g.H, i = g.trip.place; if (px < -T * 4) return;
      if (i === 0) { x.fillStyle = 'rgba(214,160,86,.88)'; x.fillRect(-60, -60, px + 60 - T * 0.9, H + 120); for (let a = 0; a < 15; a++) { x.fillStyle = a % 2 ? 'rgba(236,190,118,.85)' : 'rgba(190,132,62,.8)'; circle(x, px - T * (1 + 0.5 * Math.sin(t * 6 + a * 2)), H * a / 14, T * (0.95 + 0.3 * Math.sin(t * 5 + a))); } [[-0.5], [0.5]].forEach(([a]) => shape(x, '#7a3f10', null, 0, oval(px - T * 1.2 + a * T * 0.8, py - T * 2.6, T * 0.17, T * 0.32))); shape(x, '#7a3f10', null, 0, oval(px - T * 1.2, py - T * 1.6, T * 0.5, T * (0.3 + 0.12 * Math.sin(t * 12)))); }
      else if (i === 1) { const w = H; x.fillStyle = 'rgba(24,150,176,.92)'; x.beginPath(); x.moveTo(-60, w + 60); x.lineTo(-60, py - T * 6); x.quadraticCurveTo(px - T * 2, py - T * 6.4, px + T * 0.4, py - T * (4.6 + 0.3 * Math.sin(t * 8))); x.quadraticCurveTo(px - T * 1.6, py - T * 3.6, px - T * 0.6, w + 60); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = T * 0.26; x.lineCap = 'round'; x.beginPath(); x.moveTo(-60, py - T * 6); x.quadraticCurveTo(px - T * 2, py - T * 6.4, px + T * 0.4, py - T * (4.6 + 0.3 * Math.sin(t * 8))); x.stroke(); for (let a = 0; a < 9; a++) { x.fillStyle = 'rgba(255,255,255,.85)'; circle(x, px - T * (0.9 + 0.4 * Math.sin(t * 9 + a * 3)), py - T * 3.4 + a * T * 0.7, T * (0.28 + 0.14 * Math.sin(t * 11 + a))); } }
      else if (i === 2 || i === 3) { const R = T * 2.7, cy = py - R + T * 0.1; x.save(); x.translate(px - R, cy); x.rotate(t * 2.6); if (i === 2) { shape(x, '#6a5fa8', '#1a1345', T * 0.1, z => { for (let a = 0; a < 14; a++) { const r = R * (0.93 + 0.1 * hash(a)); z.lineTo(Math.cos(a / 14 * TAU) * r, Math.sin(a / 14 * TAU) * r); } z.closePath(); }); [[0.4, 0.3, 0.26], [-0.5, 0.1, 0.34], [0.1, -0.55, 0.22], [-0.2, 0.6, 0.18]].forEach(([a, b, r]) => shape(x, '#4d4286', null, 0, oval(a * R, b * R, r * R, r * R * 0.8))); } else { shape(x, '#7d8799', '#1f2937', T * 0.1, z => { for (let a = 0; a < 48; a++) { const r = a % 4 < 2 ? R * 1.05 : R * 0.86; z.lineTo(Math.cos(a / 48 * TAU) * r, Math.sin(a / 48 * TAU) * r); } z.closePath(); }); shape(x, '#a9b4c6', '#1f2937', T * 0.08, oval(0, 0, R * 0.62, R * 0.62)); for (let a = 0; a < 5; a++) shape(x, '#4b5563', null, 0, oval(Math.cos(a / 5 * TAU) * R * 0.4, Math.sin(a / 5 * TAU) * R * 0.4, R * 0.12, R * 0.12)); shape(x, '#e11d38', '#1f2937', T * 0.06, oval(0, 0, R * 0.17, R * 0.17)); } x.restore(); }
      else { x.save(); x.translate(px - T * 1.9, py + 2); const s = T * 0.031; x.scale(s, s); glow(x, '#ff1744', 0, -130, 190, 0.6); drawBot(x, bd('horn', 'tank', 'claw', 'wheels', 'wave', 0, ''), { t, walk: t * 14, move: 1, q: 0.6 * Math.sin(t * 7), mad: 1, lean: 0.16 }); x.restore(); }
    }
  };
  function crab(x, t, nap, i, cold) {   // the small desert scorpion that walks on the ground
    const C = [['#e0672d', '#7a2a0c'], ['#ff6b57', '#8a1d14'], ['#7a5cff', '#2a1477'], ['#c0392b', '#4f0f0a'], ['#5b8def', '#173a86']][i], w = nap || cold ? 0 : Math.sin(t * 16) * 0.06;
    [-1, 1].forEach(s => [0.12, 0.3].forEach((a, k) => shape(x, null, C[1], 0.08, z => { z.moveTo(s * a, -0.2); z.lineTo(s * (a + 0.2), -0.24 + w * (k ? 1 : -1)); z.lineTo(s * (a + 0.24), 0); })));
    shape(x, null, C[1], 0.2, z => { z.moveTo(-0.36, -0.34); z.quadraticCurveTo(-0.92, -0.5, -0.62, nap ? -0.5 : -1.02); }); shape(x, null, C[0], 0.12, z => { z.moveTo(-0.36, -0.34); z.quadraticCurveTo(-0.92, -0.5, -0.62, nap ? -0.5 : -1.02); }); shape(x, '#fff3a8', C[1], 0.05, poly([[-0.68, nap ? -0.55 : -1.08], [-0.36, nap ? -0.5 : -1.05], [-0.6, nap ? -0.38 : -0.88]]));
    shape(x, C[0], C[1], 0.07, oval(0, -0.34, 0.48, 0.3)); shape(x, 'rgba(255,255,255,.3)', null, 0, oval(-0.08, -0.48, 0.24, 0.08)); [0.3].forEach(a => { shape(x, C[0], C[1], 0.06, oval(0.58, -0.3 + w, 0.17, 0.14)); shape(x, '#fff', null, 0, poly([[0.62, -0.32 + w], [0.8, -0.42 + w], [0.8, -0.2 + w]])); });
    if (nap) shape(x, null, '#1b1020', 0.05, z => { z.moveTo(0.08, -0.4); z.lineTo(0.2, -0.4); z.moveTo(0.28, -0.4); z.lineTo(0.4, -0.4); }); else [0.14, 0.34].forEach(a => { shape(x, '#fff', C[1], 0.04, oval(a, -0.44, 0.1, 0.12)); shape(x, '#1b1020', null, 0, oval(a + 0.03, -0.43, 0.05, 0.06)); });
  }
  function bat(x, t, nap, i, cold) {
    const f = nap ? 0.5 : cold ? 0 : Math.sin(t * 15) * 0.4, C = i === 2 ? ['#8b5cf6', '#2e1065'] : i === 4 ? ['#4f6bd8', '#151e52'] : ['#7c6248', '#2f2013'], y = nap ? -0.3 : -0.25;
    [-1, 1].forEach(s => shape(x, C[1], C[1], 0.05, z => { z.moveTo(s * 0.18, y); z.quadraticCurveTo(s * 0.6, y - 0.55 + f, s * 1.05, y - 0.2 + f); z.quadraticCurveTo(s * 0.8, y + 0.02 + f * 0.6, s * 0.7, y + 0.2 + f * 0.5); z.quadraticCurveTo(s * 0.5, y + 0.05, s * 0.18, y + 0.22); }));
    [-1, 1].forEach(s => shape(x, C[0], C[1], 0.05, poly([[s * 0.08, y - 0.22], [s * 0.24, y - 0.52], [s * 0.28, y - 0.12]]))); shape(x, C[0], C[1], 0.06, oval(0, y, 0.32, 0.3)); if (nap) shape(x, null, '#fff', 0.05, z => { z.moveTo(-0.17, y); z.lineTo(-0.05, y); z.moveTo(0.05, y); z.lineTo(0.17, y); }); else [-0.11, 0.13].forEach(a => { shape(x, '#fff36b', null, 0, oval(a, y - 0.03, 0.08, 0.1)); shape(x, '#1b1020', null, 0, oval(a + 0.02, y - 0.02, 0.035, 0.05)); }); [-0.07, 0.07].forEach(a => shape(x, '#fff', null, 0, poly([[a - 0.04, y + 0.14], [a, y + 0.26], [a + 0.04, y + 0.14]])));
  }
  function paintRobot(c, s, skin, dt) {   // the menu poster: the robot runs through the sands while Nizar flies along
    const { W, H } = s, i = Math.floor(s.t / 9) % 5; s.b1 = s.b1 || bd('falcon', 'elec', 'claw', 'boots', 'wave', 1, ''); s.go = (s.go || 0) + 170 * dt * H / 330;
    const T = H / 6.4, gy = H * 0.86, P = PLACES[i], x0 = W > H * 2 ? W * 0.4 : W * 0.4; s.pb = s.pb || {}; const o = s.pb[i] || (s.pb[i] = { W, H }); paintBack(o, c, i, s.go, 40);
    c.fillStyle = P.rock[0]; c.fillRect(0, gy, W, H - gy); c.fillStyle = P.rock[1]; c.fillRect(0, gy + T * 0.5, W, H); c.fillStyle = P.cap; c.fillRect(0, gy, W, T * 0.2); c.fillStyle = P.edge; c.fillRect(0, gy - 1.5, W, 3);
    for (let a = -((s.go) % (T * 3.4)); a < W + T; a += T * 3.4) { c.save(); c.translate(a, gy - T * 2.5 - Math.sin(s.t * 3 + a) * 4); c.scale(T, T); drawGear(c, 0.7, s.t); c.restore(); }
    const hop = Math.max(0, Math.sin(s.t * 2.2)), y = gy + 3 - hop * T * 1.5; c.save(); c.translate(W > 600 ? W * 0.62 : W * 0.84, gy - T * 1.5 + Math.sin(s.t * 2) * 5); c.scale(T, T); drawGem(c, 1.15, i, s.t); c.restore();
    c.save(); c.translate(x0 - T * 2, gy - T * 2.25 + Math.sin(s.t * 2.2) * 6); drawPilot(c, T / 105, skin, { t: s.t, look: 1 }); c.restore();
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x0, gy + 4, T * 0.6 * (1 - hop * 0.4), T * 0.09, 0, 0, TAU); c.fill(); c.save(); c.translate(x0, y); c.scale(T * 0.0122, T * 0.0122); drawBot(c, s.b1, { t: s.t, walk: s.t * 11, move: hop > 0.05 ? 0 : 1, air: hop > 0.05, lean: 0.12 }); c.restore();
  }
  // the fights of the old game are over: the journey starts at its first level, and every part and gear stays
  if (!Store.get('robot_trek', 0)) { Store.set('robot_trek', 1); ['nor', 'pro', 'leg'].forEach(m => { Store.set('lv_robot_' + m, 1); Store.set('robot_st_' + m, []); }); Store.set('tier_robot', 0); Store.set('robot_tut', 0); }

  const g0 = () => g;
  let game = null;   // the game being played, if any
  const GAMES = { fruits, space, dodge, race, fort, robot, world: { id: 'world', title: "Mayya & Malak World", ar: 'عالم ميّا وملاك', icon: '🎨', accent: '#ff7fb5', stars: [1, 2, 3], skins: [{ e: '🎨', k: 'art', need: 0 }], howto: [] } };

  /* ═══════════════════════════════════════════
     LIVE SCENES — the real game worlds, used as posters in the menus
  ═══════════════════════════════════════════ */
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  function sceneFor(id, W, H) {
    const S = clamp(H / 340, 0.5, 0.95);
    const s = { W, H, S, t: 2.4, scroll: 700 * S, groundY: H - (id === 'dodge' ? 40 : 30) * S, boss: null, pal: palAnim(0), palI: 0, palPrev: 0, nstars: makeNightStars(30) };
    s.clouds = makeClouds(s);
    s.sf = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.2, 1) }));
    return s;
  }
  function paintScene(c, id, s, outfit, dt) {
    const { W, H, S } = s, gy = s.groundY, cx = W * 0.26;   // the title sits on the right
    s.t += dt; s.scroll += 300 * S * dt;
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const put = (y, k, rot, draw) => { c.save(); c.translate(cx, y); c.rotate(rot); c.scale(k, k); draw(); c.restore(); };
    const shade = () => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(cx, gy + 5 * S, 34 * S, 5 * S, 0, 0, TAU); c.fill(); };
    if (id === 'fruits') {
      drawOman(s, c);
      const hands = gy - 175 * S * 1.2;
      ['art:slice', 'art:bun', 'art:khubz'].forEach((e, i) => {
        const f = ((s.t * 0.42 + i / 3) % 1), x = cx + Math.sin(i * 2.6 + 1) * 48 * S * (1 - f);
        drawEmoji(c, e, x, lerp(-30 * S, hands + 10 * S, f), 44 * S, s.t * 1.4 + i * 2, 1, 1, clamp((1 - f) * 8, 0, 1));
      });
      shade();
      put(gy + 6 * S, S * 1.2, 0, () => drawSalim(c, outfit, { walk: s.t * 5, move: 0.35, happy: 0.7 + 0.3 * Math.sin(s.t * 4), look: Math.sin(s.t * 1.3) }));
    } else if (id === 'space') {
      for (const p of s.sf) { p.y += (0.03 + p.z * 0.12) * dt; if (p.y > 1) p.y -= 1; }
      drawDesertNight(s, c);
      const y = H * 0.56 + Math.sin(s.t * 1.7) * 7 * S;
      for (let i = 0; i < 2; i++) { const by = y - 95 * S - ((s.t * 210 * S + i * 80 * S) % (160 * S)); c.fillStyle = 'rgba(255,235,59,.35)'; c.fillRect(cx - 4 * S, by - 12 * S, 8 * S, 22 * S); c.fillStyle = '#fffde7'; c.fillRect(cx - 1.5 * S, by - 10 * S, 3 * S, 18 * S); }
      drawEmoji(c, '🛸', W * 0.62 + Math.sin(s.t * 0.9) * W * 0.12, H * 0.78 + Math.cos(s.t * 1.4) * 6 * S, 38 * S, Math.sin(s.t * 2) * 0.12);
      put(y, S * 1.25, Math.sin(s.t * 1.1) * 0.09, () => drawRocket(c, outfit, { t: s.t, happy: 1, look: Math.sin(s.t * 1.1) }));
    } else if (id === 'race') paintRace(c, s, outfit, dt);
    else if (id === 'fort') paintFort(c, s, outfit, dt);
    else if (id === 'robot') paintRobot(c, s, outfit, dt);
    else if (id === 'world') { if (KIT.world) KIT.world(c, s, dt); }
    else {
      drawCoast(s, c);
      for (let i = 0; i < 3; i++) { const x = W * 0.52 + i * 36 * S; drawEmoji(c, 'art:coin', x, gy - 34 * S - Math.sin(s.t * 3 + i) * 5 * S, 28 * S, 0, Math.max(0.25, Math.abs(Math.cos(s.t * 3 + i * 0.6))), 1); }
      const h = (s.t % 3.4) - 2.5, up = h > 0 ? Math.sin(h / 0.9 * Math.PI) * 46 * S : 0;   // a little ollie now and then
      shade();
      put(gy + 5 * S - up, S * 1.12, up ? -0.12 : 0, () => drawNumair(c, outfit, { phase: s.t * 11, air: up > 3 * S, happy: 1 }));
    }
    c.restore();
  }
  // paints a <canvas>; with live=true it keeps moving until it leaves the page
  function mountScene(cv, id, live) {
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    const q = Math.min(window.devicePixelRatio || 1, 2), x = cv.getContext('2d'), s = sceneFor(id, W, H);
    cv.width = Math.round(W * q); cv.height = Math.round(H * q);
    let before = performance.now();
    const draw = dt => { x.setTransform(q, 0, 0, q, 0, 0); paintScene(x, id, s, currentSkin(GAMES[id]).k, dt); };
    draw(0);
    cv._redraw = () => draw(0);
    if (!live || calm()) return;
    (function tick(now) {
      if (!cv.isConnected) return;
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - before) / 1000)); before = now;
      if (!game && cv.offsetParent !== null) draw(dt);
    })(before);
  }


  /* ═══════════════════════════════════════════
     ENGINE / STAGE
  ═══════════════════════════════════════════ */
  const STEP = 1 / 60;
  const FUN = "'Lalezar','IBM Plex Sans Arabic',system-ui,sans-serif";
  /* One ladder of difficulty for every game. There is no easy step: it begins at medium. */
  const TIERS = [['وسط', '#ffd54f'], ['صعب', '#ff9f43'], ['صعب جداً', '#ff6b3d'], ['خارق', '#ff3d71'], ['مستحيل', '#c44bff']];
  const lights = new Map();
  function light(col) {   // a soft ball of light, drawn with 'lighter'
    let c = lights.get(col); if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = col; const hex = x.fillStyle.length === 7 ? x.fillStyle : '#ffffff', q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, hex); q.addColorStop(0.25, hex + 'aa'); q.addColorStop(1, hex + '00'); x.fillStyle = q; x.clearRect(0, 0, 64, 64); x.fillRect(0, 0, 64, 64); if (lights.size > 60) lights.clear(); lights.set(col, c); return c;
  }
  function glow(ctx, col, x, y, r, a) { if (!(game && game.day)) ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a === undefined ? 1 : a; ctx.drawImage(light(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  // games with chosen modes: every mode starts one step higher on the ladder, every five levels go up one
  const modeTier = (G, g) => clamp(1 + G.modes.findIndex(m => m.k === g.mode) + Math.floor((g.L - 1) / 5), 1, 5);
  const modeOf = G => { const m = Store.get('mode_' + G.id, ''); return G.modes.some(q => q.k === m) ? m : G.modes[0].k; };
  let stage = null, canvas = null, ctx = null;
  const els = {};
  let g = null, raf = 0, last = 0, acc = 0, activePointer = null;
  let powersKey = '';
  const hudCache = {};
  let heart = '';

  function build() {
    if (stage) return;
    stage = document.createElement('div');
    stage.className = 'arc';
    stage.id = 'arcade';
    stage.hidden = true;
    stage.dir = 'ltr';
    stage.setAttribute('role', 'application');
    stage.innerHTML = `
      <canvas class="arc-canvas"></canvas>
      <div class="arc-hud">
        <div class="arc-hud-l">
          <div class="arc-id">
            <span class="arc-face" data-el="face"></span>
            <div class="arc-id-in">
              <div class="arc-score"><span data-el="scoreIco">⭐</span><b data-el="score">0</b><i class="arc-mult" data-el="mult" hidden></i></div>
              <div class="arc-lives" data-el="lives"></div>
            </div>
          </div>
        </div>
        <div class="arc-hud-c">
          <div class="arc-level" data-el="level">LV 1</div>
          <div class="arc-xp"><i data-el="xp"></i></div>
          <div class="arc-tier" data-el="tier" dir="rtl"></div>
        </div>
        <div class="arc-hud-r">
          <button class="arc-btn" type="button" data-act="mute" data-el="muteBtn" aria-label="Sound">🔊</button>
          <button class="arc-btn" type="button" data-act="pause" aria-label="Pause">⏸</button>
          <button class="arc-btn arc-x" type="button" data-act="exit" aria-label="إغلاق">✕</button>
        </div>
      </div>
      <div class="arc-frame" aria-hidden="true"><i></i><i></i></div>
      <div class="arc-powers" data-el="powers"></div>
      <div class="arc-boss" data-el="boss" hidden><span data-el="bossname">الزعيم</span><div class="arc-boss-bar"><i data-el="bossbar"></i></div></div>
      <div class="arc-race" data-el="race" dir="rtl" hidden>
        <div class="arc-race-top"><span data-el="raceP"></span><b>⏱️ <i data-el="raceT">0</i></b></div>
        <div class="arc-route" dir="ltr"><s data-el="rv0"></s><s data-el="rv1"></s><s data-el="rv2"></s><i data-el="raceCar">🚗</i><u>🏁</u></div>
      </div>
      <div class="arc-banners" data-el="banners"></div>
      <div class="arc-trek" data-el="trek" dir="ltr" hidden><div class="trek-gems" data-el="tGems"></div><div class="trek-road"><u data-el="tFill"></u><s data-el="tRun">🌪️</s><i data-el="tMe">🤖</i><b>🏁</b></div></div>
      <div class="arc-lab" data-el="lab" dir="rtl" hidden></div>
      <div class="arc-pad" data-el="pad" dir="ltr" hidden>
        <div class="pad-lr" data-pad="lr"><span>◀</span><span>▶</span></div>
        <div class="pad-r trek"><button type="button" data-pad="s" class="pad-s" aria-label="القوة الخارقة"><span>🔥</span></button><button type="button" data-pad="a" class="pad-tool" aria-label="استخدم الأداة"></button><button type="button" data-pad="j" class="pad-a" aria-label="اقفز">⬆️<small>اقفز</small></button></div>
      </div>
      <button class="arc-special" type="button" data-el="special" aria-label="القوة الخاصة" hidden><span></span></button>
      <div class="arc-hint" data-el="hint"></div>
      <div class="arc-modal" data-el="pause" hidden>
        <div class="arc-card" dir="rtl">
          <div class="arc-card-face" data-el="pauseFace"></div>
          <div class="arc-card-title">استراحة!</div>
          <button class="arc-big" type="button" data-act="resume">▶ كمّل اللعب</button>
          <div class="arc-row">
            <button class="arc-mid" type="button" data-act="restart">🔄 من جديد</button>
            <button class="arc-mid" type="button" data-act="music" data-el="musicBtn">🎵</button>
          </div>
          <button class="arc-link" type="button" data-act="exit">🚪 خروج</button>
        </div>
      </div>
      <div class="arc-modal" data-el="over" hidden>
        <div class="arc-card arc-card-over" dir="rtl">
          <div class="arc-record" data-el="record" hidden>🎉 رقم قياسي جديد! 🎉</div>
          <div class="arc-card-face"><span data-el="overFace"></span><i data-el="overEmoji">🏆</i></div>
          <div class="arc-card-title" data-el="overTitle"></div>
          <div class="arc-stars" data-el="stars"><span>⭐</span><span>⭐</span><span>⭐</span></div>
          <div class="arc-final" data-el="final">0</div>
          <div class="arc-best">🏆 أفضل نتيجة: <b data-el="best">0</b></div>
          <div class="arc-reach" data-el="reach"></div>
          <div class="arc-next" data-el="next"></div>
          <div class="arc-unlock" data-el="unlock" hidden></div>
          <div class="arc-stamp" data-el="stamp" hidden></div>
          <button class="arc-big" type="button" data-act="restart">🔄 العب مرة ثانية</button>
          <button class="arc-try" type="button" data-act="try" data-el="try"></button>
          <button class="arc-link" type="button" data-act="exit">🏠 رجوع للقائمة</button>
        </div>
      </div>`;
    document.body.appendChild(stage);
    canvas = stage.querySelector('canvas');
    ctx = canvas.getContext('2d', { alpha: false });
    stage.querySelectorAll('[data-el]').forEach(e => { els[e.dataset.el] = e; });

    stage.addEventListener('click', onClick);
    // pointerdown, so that a second finger works while the first one is steering
    els.special.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (g && g.state === 'play' && game.nitro) game.nitro(g); });
    // the buttons under the thumbs: several fingers at once, and a thumb may slide between left and right
    const held = {}, tell = (k, d) => { if (g && game.press && (g.state === 'play' || !d)) game.press(g, k, d); };
    const side = e => { const b = els.pad.querySelector('.pad-lr').getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? 'l' : 'r'; };
    els.pad.addEventListener('pointerdown', e => { const b = e.target.closest('[data-pad]'); if (!b) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } const lr = b.dataset.pad === 'lr', k = lr ? side(e) : b.dataset.pad; held[e.pointerId] = { k, lr, b }; b.classList.add(lr ? 'on-' + k : 'on'); tell(k, true); });
    els.pad.addEventListener('pointermove', e => { const h = held[e.pointerId]; if (!h || !h.lr) return; const k = side(e); if (k !== h.k) { tell(h.k, false); h.b.classList.remove('on-' + h.k); h.k = k; h.b.classList.add('on-' + k); tell(k, true); } });
    ['pointerup', 'pointercancel'].forEach(t => els.pad.addEventListener(t, e => { const h = held[e.pointerId]; if (!h) return; delete held[e.pointerId]; h.b.classList.remove('on', 'on-l', 'on-r'); tell(h.k, false); }));
    els.pad.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('resize', () => { if (game) resizeCanvas(); });
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('blur', () => pause());
    const fsChange = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) pause(); };
    document.addEventListener('fullscreenchange', fsChange);
    document.addEventListener('webkitfullscreenchange', fsChange);
  }

  let sharp = 3, ema = 0.016, slowFor = 0;
  function resizeCanvas() {
    const W = Math.max(1, stage.clientWidth), H = Math.max(1, stage.clientHeight);
    const newDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, sharp, Math.sqrt(5.2e6 / (W * H))));   // as sharp as the phone can take
    if (newDpr !== DPR) { DPR = newDpr; sprites.clear(); }
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    const S = clamp(Math.min(W, H) / 420, 0.8, 1.6);
    if (g) {
      const fx = W / g.W, fy = H / g.H;
      g.W = W; g.H = H; g.S = S; g._skyKey = null;
      game.resize(g, fx, fy);
      if (g.state === 'paused') render();
    }
    return { W, H, S };
  }

  function runtime(dim) {
    const r = {
      W: dim.W, H: dim.H, S: dim.S, t: 0, score: 0, lives: 3, maxLives: 5, level: 1, xp: 0, mult: 1,
      state: 'countdown', countdown: 3, cd: 4, endT: 0,
      parts: [], texts: [], timers: [], powers: {}, tier: 1, topTier: 1, stopT: 0, slowT: 0, punchA: 0, near: 1,
      shakeT: 0, shakeA: 0, flashA: 0, flashC: '#fff', skin: '⭐'
    };
    r.add = (n, x, y, color) => { r.score += n; if (x !== undefined) addText(x, y, '+' + n, color || '#fff', 26 * r.S); };
    r.text = (x, y, s, color, size) => addText(x, y, s, color, size || 24 * r.S);
    r.burst = burst;
    r.shake = (a, t) => { if (calm()) return; r.shakeA = Math.max(r.shakeT > 0 ? r.shakeA * r.shakeT / r.shakeD : 0, a); r.shakeT = r.shakeD = Math.max(r.shakeT, t || 0.25); };
    r.stop = t => { if (!calm()) r.stopT = Math.max(r.stopT, t); };      // the picture holds its breath on a hard hit
    r.slowly = t => { if (!calm()) r.slowT = Math.max(r.slowT, t); };
    r.punch = a => { if (!calm()) r.punchA = Math.max(r.punchA, a); };   // the camera jumps in
    /* a full cartoon explosion: light, flame, ring, sparks, smoke and bits */
    r.boom = (x, y, R, cols, o) => {
      o = o || {}; const C = cols || ['#ffe14d', '#ff8a1f', '#ff4d1f'];
      burst(x, y, { n: 5, smoke: true, colors: [o.smoke || '#5b5470'], speed: R * 1.6, vy: -R * 0.8, size: R * 0.42, life: 0.75 });   // first, so that it stays behind the flame
      burst(x, y, { n: 1, light: true, colors: [C[0]], size: R * 2.6, life: 0.26 }); burst(x, y, { n: 1, emoji: '💥', size: R * 1.9, life: 0.3, grow: true });
      burst(x, y, { n: 1, ring: true, colors: ['#ffffff'], size: R * 1.7, life: 0.32 }); burst(x, y, { n: Math.round(8 + R / 7), spark: true, colors: C.concat('#ffffff'), speed: R * 13, size: 3 * r.S, life: 0.38 });
      if (!o.clean) burst(x, y, { n: 7, confetti: true, colors: o.bits || C, speed: R * 7, grav: 700 * r.S, size: 8 * r.S, life: 0.8 });
    };
    r.hit = (x, y, col, k) => { k = k || 1; burst(x, y, { n: 1, light: true, colors: [col], size: 34 * r.S * k, life: 0.14 }); burst(x, y, { n: 4, spark: true, colors: [col, '#ffffff'], speed: 330 * r.S * k, size: 2.4 * r.S, life: 0.22 }); };
    r.climb = (t, sub) => {   // up one step of the ladder
      t = clamp(t, 1, 5); if (t <= r.tier && r.tierSet) return; const first = !r.tierSet; r.tierSet = true; r.tier = t; r.topTier = Math.max(r.topTier, t);
      Store.set('tier_' + game.id, Math.max(Store.get('tier_' + game.id, 0) | 0, t)); if (first) return;
      strip(TIERS[t - 1][0] + '!', sub || '', TIERS[t - 1][1], '🔥'); Sound.sfx.alarm(); r.flash(TIERS[t - 1][1], 0.3); r.punch(0.08); buzz([40, 40, 80]);
    };
    r.flash = (c, a) => { if (calm()) return; r.flashC = c; r.flashA = a === undefined ? 0.35 : a; };
    r.banner = banner;
    r.hurt = () => {
      r.lives--;
      Sound.sfx.hurt(); buzz(120);
      r.shake(14 * r.S, 0.4); r.flash('#ff1744', 0.35); r.stop(0.09); r.punch(0.05);
      if (r.lives <= 0) { r.lives = 0; over(); return true; }
      return false;
    };
    // something slipped past: costs a heart, but a group only costs one
    r.escaped = () => { if (r.t < (r.graceT || 0)) return; r.graceT = r.t + 1; r.hurt(); };
    r.heal = () => { r.lives = Math.min(r.maxLives, r.lives + 1); };
    r.power = (k, icon, secs) => { r.powers[k] = { icon, t: secs, max: secs }; };
    r.has = k => !!r.powers[k];
    r.drop = k => { delete r.powers[k]; };
    r.later = (secs, fn) => r.timers.push({ t: secs, fn });
    r.setLevel = lvl => {
      if (lvl <= r.level) return;
      r.level = lvl;
      const T = game.tiers ? game.tiers.filter(t => lvl >= t).length : 0;
      if (T > r.tier) r.climb(T, game.twists[T - 2]); else if (!game.hud && game.tiers) banner('المستوى ' + lvl, 'arc-b-lvl');   // the race shows the name of the road instead
      Sound.sfx.levelup();
      Sound.setRate(Math.min(1.35, 1 + (lvl - 1) * 0.04));
      if (T <= r.tier) r.flash('#ffffff', 0.18);
      if (game.onLevel) game.onLevel(r, lvl);
    };
    r.bossBar = frac => {
      if (frac === null) { els.boss.hidden = true; return; }
      els.boss.hidden = false;
      els.bossbar.style.transform = 'scaleX(' + clamp(frac, 0, 1) + ')';
    };
    return r;
  }

  function addText(x, y, s, color, size) {
    if (g.texts.length > 40) g.texts.shift();
    g.texts.push({ x, y, s, color, size, life: 0.9, max: 0.9 });
  }
  function burst(x, y, o) {
    const n = o.n || 8, P = g.parts;
    for (let i = 0; i < n && P.length < 500; i++) {
      const a = rand(0, TAU), sp = (o.speed || 0) * rand(0.3, 1);
      const life = (o.life || 0.5) * rand(0.7, 1.15);
      P.push({
        x: x + (o.spreadX ? rand(-o.spreadX, o.spreadX) : 0), y,
        vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
        life, max: life, size: o.size || 4, grav: o.grav || 0,
        color: o.colors ? pick(o.colors) : '#fff',
        emoji: o.emoji, ring: o.ring, grow: o.grow, sq: o.confetti, light: o.light, spark: o.spark, smoke: o.smoke, streak: o.streak,
        rot: rand(0, TAU), vr: o.confetti ? rand(-8, 8) : 0
      });
    }
  }
  // a ribbon across the screen: a new step of the ladder, or a boss coming in
  function strip(title, sub, col, icon) {
    els.banners.querySelectorAll('.arc-strip').forEach(e => e.remove());
    const b = document.createElement('div'); b.className = 'arc-strip'; b.dir = 'rtl'; b.style.setProperty('--c', col);
    b.innerHTML = '<div><img src="' + sprite(icon, 96).c.toDataURL() + '" alt=""><p><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</p></div>'; els.banners.appendChild(b); setTimeout(() => b.remove(), 2300);
  }
  function banner(text, cls) {
    const b = document.createElement('div');
    b.className = 'arc-banner ' + (cls || '');
    b.textContent = text; b.dir = /[\u0600-\u06ff]/.test(text) ? 'rtl' : 'ltr';
    const box = els.banners;
    box.querySelectorAll('.arc-banner').forEach((e, i, all) => { if (i < all.length - 1) e.remove(); });
    box.appendChild(b);
    setTimeout(() => b.remove(), 1600);
  }

  function engineUpdate(dt) {
    const P = g.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.life -= dt;
      if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
      if (p.spark || p.smoke) { const k = Math.max(0, 1 - (p.spark ? 5 : 2.4) * dt); p.vx *= k; p.vy *= k; }
    }
    for (let i = g.texts.length - 1; i >= 0; i--) {
      const t = g.texts[i];
      t.life -= dt; t.y -= 55 * g.S * dt;
      if (t.life <= 0) g.texts.splice(i, 1);
    }
    if (g.shakeT > 0) g.shakeT -= dt;
    if (g.punchA > 0.0005) g.punchA *= Math.max(0, 1 - 7 * dt); else g.punchA = 0;
    if (g.flashA > 0) g.flashA = Math.max(0, g.flashA - dt * 1.6);
    if (g.state === 'play') {
      for (let i = g.timers.length - 1; i >= 0; i--) {
        const t = g.timers[i]; t.t -= dt;
        if (t.t <= 0) { g.timers.splice(i, 1); t.fn(); }
      }
      for (const k in g.powers) {
        const p = g.powers[k];
        if (p.t !== Infinity) { p.t -= dt; if (p.t <= 0) delete g.powers[k]; }
      }
    }
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.save();
    {
      const sh = g.shakeT > 0 ? g.shakeA * Math.pow(g.shakeT / g.shakeD, 1.4) : 0, T = performance.now() / 1000, W = g.W, H = g.H;
      let z = 1 + g.punchA + sh * 2.4 / Math.min(W, H); if (g.intro > 0) z += 0.22 * g.intro * g.intro;
      if (game.view) { const v = game.view(g); if (v && v.z > 1.0005) { ctx.translate(v.x, v.y); ctx.scale(v.z, v.z); ctx.translate(-v.x, -v.y); } }
      if (z > 1.0005) { ctx.translate(W / 2 + sh * Math.sin(T * 71), H / 2 + sh * Math.sin(T * 83 + 1)); ctx.rotate(sh * 0.0009 * Math.sin(T * 59)); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); }
    }
    game.render(g, ctx);
    // particles
    for (const p of g.parts) {
      const a = p.life / p.max;
      if (p.light) glow(ctx, p.color, p.x, p.y, p.size * (1.15 - a * 0.35), a);
      else if (p.spark) {
        if (!game.day) ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, a * 1.5); ctx.strokeStyle = p.color; ctx.lineWidth = p.size * (0.4 + a * 0.6); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
      } else if (p.streak) { ctx.globalAlpha = a * 0.4; ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, -p.vx * 0.055, p.size); }
      else if (p.smoke) { ctx.globalAlpha = a * 0.5; ctx.fillStyle = p.color; circle(ctx, p.x, p.y, p.size * (1.7 - a)); }
      else if (p.emoji) {
        const sc = p.grow ? 0.6 + (1 - a) * 0.8 : 0.5 + a * 0.5;
        drawEmoji(ctx, p.emoji, p.x, p.y, p.size, p.rot * 0.1, sc, sc, Math.min(1, a * 1.6));
      } else if (p.ring) {
        ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = 2 + 4 * a;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.15 - a * 0.7), 0, TAU); ctx.stroke();
      } else if (p.sq) {
        ctx.globalAlpha = Math.min(1, a * 2); ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.globalAlpha = a; ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * (0.4 + 0.6 * a));
      }
    }
    ctx.globalAlpha = 1;
    // floating text
    if (g.texts.length) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const t of g.texts) {
        const a = Math.min(1, (t.life / t.max) * 2);
        const pop = 1 + Math.max(0, (t.life - t.max + 0.16)) * 4.5;
        ctx.globalAlpha = a;
        ctx.font = Math.round(t.size * pop * 1.12) + 'px ' + FUN;
        ctx.lineWidth = Math.max(4, t.size * 0.24); ctx.strokeStyle = INK;
        ctx.direction = /[\u0600-\u06ff]/.test(t.s) ? 'rtl' : 'ltr'; ctx.strokeText(t.s, t.x, t.y);
        ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y);
      }
      ctx.globalAlpha = 1; ctx.direction = 'ltr';
    }
    ctx.restore();
    if (g.flashA > 0) {
      ctx.globalAlpha = g.flashA; ctx.fillStyle = g.flashC;
      ctx.fillRect(0, 0, g.W, g.H); ctx.globalAlpha = 1;
    }
  }

  function setText(key, el, val) {
    if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; }
  }
  function hud() {
    setText('score', els.score, String(Math.floor(g.score)));
    const shown = Math.max(3, g.lives);
    const lk = g.lives + '/' + shown;
    if (hudCache.lives !== lk) {
      const was = hudCache.lives === undefined ? g.lives : parseInt(hudCache.lives, 10); hudCache.lives = lk; if (!heart) heart = sprite('❤️', 40).c.toDataURL();
      els.lives.innerHTML = Array.from({ length: shown }, (_, i) => '<img src="' + heart + '" alt="" class="' + (i < g.lives ? (i >= was ? 'new' : '') : i < was ? 'off lost' : 'off') + '">').join('');
      els.lives.setAttribute('aria-label', 'القلوب: ' + g.lives); stage.classList.toggle('last-heart', g.lives === 1 && g.state !== 'over');
    }
    setText('level', els.level, (game.hud && game.id === 'race' ? 'السباق ' : 'المستوى ') + (game.levels ? g.L : game.id === 'race' ? g.n + 1 : g.level));
    if (hudCache.tier !== g.tier) { hudCache.tier = g.tier; const T = TIERS[g.tier - 1]; els.tier.style.setProperty('--c', T[1]); els.tier.innerHTML = '<b>' + T[0] + '</b><i>' + TIERS.map((_, i) => '<u class="' + (i < g.tier ? 'on' : '') + '"></u>').join('') + '</i>'; }
    const xp = Math.round(g.xp * 100) / 100;
    if (hudCache.xp !== xp) { hudCache.xp = xp; els.xp.style.transform = 'scaleX(' + xp + ')'; }
    if (hudCache.mult !== g.mult) {
      hudCache.mult = g.mult;
      els.mult.hidden = g.mult <= 1;
      els.mult.textContent = 'x' + g.mult;
      els.mult.classList.remove('pop'); void els.mult.offsetWidth; els.mult.classList.add('pop');
    }
    if (game.hud) game.hud(g);
    if (game.special) { const f = Math.floor(g.nit * 50) / 50; if (hudCache.nit !== f) { hudCache.nit = f; els.special.style.setProperty('--p', f); els.special.classList.toggle('full', f >= 1); } }
    const keys = Object.keys(g.powers).join(',');
    if (keys !== powersKey) {
      powersKey = keys;
      els.powers.innerHTML = Object.keys(g.powers).map(k => '<div class="arc-power" data-pw="' + k + '"><span>' + (ART[g.powers[k].icon] ? '<img src="' + sprite(g.powers[k].icon, 48).c.toDataURL() + '" alt="">' : g.powers[k].icon) + '</span></div>').join('');
    }
    if (keys) {
      els.powers.querySelectorAll('.arc-power').forEach(el => {
        const p = g.powers[el.dataset.pw]; if (!p) return;
        const f = p.t === Infinity ? 1 : clamp(p.t / p.max, 0, 1);
        el.style.setProperty('--p', f.toFixed(3));
        el.classList.toggle('ending', p.t !== Infinity && p.t < 2);
      });
    }
  }
  function resetHud() {
    Object.keys(hudCache).forEach(k => delete hudCache[k]);
    powersKey = ''; els.powers.innerHTML = '';
    els.scoreIco.textContent = game.scoreIcon;
    els.race.hidden = game.id !== 'race';
    els.special.hidden = !game.special; if (game.special) els.special.firstChild.innerHTML = '<img src="' + sprite(game.special, 72).c.toDataURL() + '" alt="">'; stage.classList.remove('last-heart');
    ['face', 'pauseFace', 'overFace'].forEach(k => { els[k].innerHTML = faceImg(game); });
    els.muteBtn.textContent = Sound.muted ? '🔇' : '🔊';
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!g) return;
    let d = (now - last) / 1000;
    last = now;
    if (d > 0.1) d = 0.1;
    if (d < 0) d = 0;
    if (g.state === 'paused') return;

    if (g.state === 'countdown') {
      g.countdown -= d;
      const n = Math.ceil(g.countdown);
      if (n !== g.cd) {
        g.cd = n;
        if (n > 0) { banner(String(n), 'arc-b-count'); Sound.sfx.count(); }
        else {
          banner('يلا!', 'arc-b-go'); Sound.sfx.go(); g.punch(0.06);
          g.state = 'play'; acc = 0;
          els.hint.classList.remove('show');
        }
      }
      g.intro = calm() ? 0 : clamp((g.countdown - 0.4) / 2.6, 0, 1);
      engineUpdate(d);
    } else if (g.state === 'play') {
      g.intro = 0;
      ema += (d - ema) * 0.04; slowFor = ema > 1 / 42 ? slowFor + d : 0;
      if (slowFor > 1.5 && DPR > 1.3 && !window.KEEP_SHARP) { sharp = Math.max(1.25, DPR * 0.75); slowFor = 0; ema = 0.016; resizeCanvas(); }   // a slower phone: fewer dots, same game
      if (g.stopT > 0) { g.stopT -= d; render(); return; }
      if (g.slowT > 0) { g.slowT -= d; d *= 0.35; }
      acc += d;
      let steps = 0;
      while (acc >= STEP && steps < 8) {
        g.t += STEP;
        game.update(g, STEP);
        engineUpdate(STEP);
        acc -= STEP; steps++;
        if (g.state !== 'play') break;
      }
      if (steps >= 8) acc = 0;
    } else {
      engineUpdate(g.state === 'ending' && !calm() ? d * 0.4 : d);
      if (g.state === 'ending') { g.endT -= d; if (g.endT <= 0) showOver(); }
    }
    render();
    hud();
  }

  function start() {
    els.over.hidden = true; els.pause.hidden = true; els.boss.hidden = true; els.trek.hidden = els.lab.hidden = els.pad.hidden = true;
    els.banners.innerHTML = '';
    const dim = resizeCanvas();
    g = runtime(dim);
    { const sk = currentSkin(game); g.skin = sk.k || sk.e; }
    game.init(g); g.climb(game.tierNow ? game.tierNow(g) : 1);
    resetHud();
    els.hint.textContent = game.hint;
    els.hint.classList.toggle('show', !!game.hint);
    Sound.music(game.song);
    last = performance.now(); acc = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function over() {
    if (!g || g.state !== 'play') return;
    g.state = 'ending'; g.endT = 1.1;
    Sound.stopMusic(); Sound.sfx.gameover(); buzz([60, 40, 160]);
    els.boss.hidden = true;
  }

  function showOver() {
    g.state = 'over';
    const id = game.id, score = Math.floor(g.score);
    const prevBest = bestOf(id);
    const isRecord = score > prevBest;
    const best = Math.max(prevBest, score);
    if (isRecord) Store.set('best_' + id, best);
    Store.set('plays_' + id, Store.get('plays_' + id, 0) + 1);
    const stars = game.stars.filter(s => score >= s).length;
    const had = game.wins ? g.wins0 : prevBest, has = game.wins ? earnedOf(game) : best;
    const unlocked = game.skins.filter(s => s.need > had && s.need <= has);
    try { if (score > 0 && typeof window.saveScore === 'function') window.saveScore(id, playerName(), score); }
    catch (e) { console.warn('saveScore failed', e); }

    els.overEmoji.textContent = ['😅', '🙂', '😎', '🏆'][stars];
    els.overTitle.textContent = ['حاول مرة ثانية!', 'حلو! كمّل!', 'ما شاء الله عليك!', 'أسطوري! 👑'][stars];
    els.best.textContent = best;
    const nextStar = game.stars.find(s => score < s);
    els.reach.style.setProperty('--c', TIERS[g.topTier - 1][1]); els.reach.innerHTML = 'وصلت إلى <b>' + TIERS[g.topTier - 1][0] + '</b>';
    els.next.textContent = nextStar ? '⭐ النجمة الجاية: ' + nextStar + ' نقطة' : '🌟 جبت كل النجوم!';
    els.record.hidden = !(isRecord && score > 0);
    if (unlocked.length) {
      els.unlock.hidden = false;
      els.unlock.textContent = (game.wins ? '🔓 فتحت سيارة جديدة: ' : '🔓 فتحت شخصية جديدة: ') + unlocked.map(skinName).join(' · ');
    } else els.unlock.hidden = true;
    // a first or better star is stamped in the passport; and one more game to try, the least played first
    els.stamp.hidden = !(stars > game.stars.filter(s => prevBest >= s).length);
    els.stamp.innerHTML = faceImg(game) + '<span>ختم جديد في جوازك!</span>';
    const nx = Object.keys(GAMES).filter(k => k !== id && k !== 'world').sort((a, b) => Store.get('plays_' + a, 0) - Store.get('plays_' + b, 0))[0];
    els.try.dataset.id = nx; els.try.innerHTML = faceImg(GAMES[nx]) + '<span>جرّب ' + GAMES[nx].ar + '</span>';
    const spans = els.stars.children;
    for (let i = 0; i < 3; i++) {
      spans[i].className = '';
      void spans[i].offsetWidth;
      if (i < stars) { spans[i].className = 'on'; spans[i].style.animationDelay = (0.35 + i * 0.25) + 's'; }
    }
    els.over.hidden = false; stage.classList.remove('last-heart');
    const t0 = performance.now();
    (function count(now) {
      const k = Math.min(1, (now - t0) / 900);
      els.final.textContent = Math.round(score * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && !els.over.hidden) requestAnimationFrame(count);
    })(t0);
    if (isRecord && score > 0) {
      setTimeout(() => Sound.sfx.record(), 400);
      if (g) burst(g.W / 2, -20, { n: 140, spreadX: g.W / 2, colors: ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ffffff'], speed: 160 * g.S, vy: 120 * g.S, grav: 260 * g.S, size: 10 * g.S, life: 3, confetti: true });
    }
  }

  function pause() {
    if (!g || (g.state !== 'play' && g.state !== 'countdown')) return;
    g.state = 'paused';
    els.pause.hidden = false;
    els.musicBtn.textContent = Sound.musicOn ? '🎵 الموسيقى: شغالة' : '🎵 الموسيقى: طافية';
    Sound.pauseMusic();
  }
  function resume() {
    if (!g || g.state !== 'paused') return;
    els.pause.hidden = true;
    if (g.phase === 'lab') g.state = 'play'; else { g.state = 'countdown'; g.countdown = 3; g.cd = 4; }
    last = performance.now();
    Sound.resumeMusic();
  }

  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act !== 'mute') Sound.sfx.click();
    if (act === 'pause') pause();
    else if (act === 'resume') resume();
    else if (act === 'restart') start();
    else if (act === 'exit') close();
    else if (act === 'try') { const k = btn.dataset.id; if (window.closePanel) window.closePanel(); else close(true); if (window.openGame) window.openGame(k); }
    else if (act === 'mute') { Sound.toggleMute(); els.muteBtn.textContent = Sound.muted ? '🔇' : '🔊'; if (!Sound.muted) Sound.sfx.click(); }
    else if (act === 'music') {
      Sound.toggleMusic();
      els.musicBtn.textContent = Sound.musicOn ? '🎵 الموسيقى: شغالة' : '🎵 الموسيقى: طافية';
    }
  }

  const localPos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function onPointerDown(e) {
    if (!g || (g.state !== 'play' && g.state !== 'countdown')) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    activePointer = e.pointerId;
    const [x, y] = localPos(e);
    if (game.pointer) game.pointer(g, g.state === 'play' ? 'down' : 'move', x, y, e.pointerType);
  }
  function onPointerMove(e) {
    if (!g || (g.state !== 'play' && g.state !== 'countdown') || !game.pointer) return;
    if (e.pointerType !== 'mouse' && e.pointerId !== activePointer) return;
    const [x, y] = localPos(e);
    game.pointer(g, 'move', x, y, e.pointerType);
  }
  function onPointerUp(e) {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (g && game.pointer) { const [x, y] = localPos(e); game.pointer(g, 'up', x, y, e.pointerType); }
  }
  function onKeyDown(e) {
    if (!stage || stage.hidden || !g) return;
    const k = e.key;
    if (k === 'Escape' || k === 'p' || k === 'P') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (g.state === 'paused') resume(); else if (g.state === 'over') close(); else pause();
      return;
    }
    if (g.state === 'over' && (k === 'Enter' || k === ' ')) { e.preventDefault(); start(); return; }
    if ((g.state === 'play' || g.state === 'countdown') && game.key && game.key(g, 'down', k)) e.preventDefault();
    e.stopImmediatePropagation();
  }
  function onKeyUp(e) {
    if (!stage || stage.hidden || !g) return;
    if (game.key && game.key(g, 'up', e.key)) e.preventDefault();
  }

  function enterFullscreen() {
    const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (!req) return;
    try { const p = req.call(stage, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
  function exitFullscreen() {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
    const ex = document.exitFullscreen || document.webkitExitFullscreen;
    try { const p = ex && ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }

  function open(id) {
    const def = GAMES[id];
    if (!def) return;
    build();
    Sound.ensure();
    game = def;
    stage.hidden = false;
    stage.style.setProperty('--acc', def.accent);
    stage.dataset.game = id;
    document.body.classList.add('game-running');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    enterFullscreen();
    start();
  }

  function close(silent) {
    if (!stage || stage.hidden) return;
    cancelAnimationFrame(raf); raf = 0;
    Sound.stopMusic();
    const id = game && game.id;
    g = null; game = null;
    stage.hidden = true;
    document.body.classList.remove('game-running');
    exitFullscreen();
    updateCards();
    if (!silent && id) document.querySelectorAll('.gl-mount[data-game="' + id + '"]').forEach(m => mountLobby(m, id));
  }

  /* ═══════════════════════════════════════════
     LOBBY (inside the site's panel)
  ═══════════════════════════════════════════ */
  const earnedOf = G => (G.wins ? Store.get('wins_' + G.id, 0) | 0 : bestOf(G.id));   // cars open with wins, characters with points
  function skinIndex(G) {
    const best = earnedOf(G);
    let i = Store.get('skin_' + G.id, 0) | 0;
    if (!G.skins[i] || G.skins[i].need > best) i = 0;
    return i;
  }
  const currentSkin = G => G.skins[skinIndex(G)];

  const skinLook = (G, s) => (G.art ? '<img class="gl-art" src="' + G.art(s.k) + '" alt="" />' : s.e);
  const faceImg = G => '<img class="face" src="' + FACES[G.id](currentSkin(G).k) + '" alt="" />';
  const artImg = k => '<img src="' + sprite(k, 64).c.toDataURL() + '" width="34" height="34" alt="" />';
  const skinName = s => s.e + (s.n ? ' ' + s.n : '');

  function lobbyHTML(G) {
    const best = bestOf(G.id), have = earnedOf(G), sel = skinIndex(G);
    const earned = G.stars.filter(s => best >= s).length;
    const plays = Store.get('plays_' + G.id, 0);
    return `
      <div class="gl" style="--acc:${G.accent}">
        <div class="gl-hero">
          <canvas class="gl-scene" aria-hidden="true"></canvas>
          <div class="gl-logo"><b lang="ar">${G.ar}</b><span>${G.title}</span></div>
        </div>
        <div class="gl-stats" dir="rtl">
          <div><small>أفضل نتيجة</small><b>🏆 ${best}</b></div>
          <div><small>النجوم</small><b class="gl-stars">${[0, 1, 2].map(i => `<span class="${i < earned ? 'on' : ''}">⭐</span>`).join('')}</b></div>
          <div><small>${G.wins ? 'مرات الفوز' : 'لعبت'}</small><b>${G.wins ? '🏁 ' + have : '🎮 ' + plays}</b></div>
        </div>
        <div class="gl-ladder" dir="rtl" role="img" aria-label="الصعوبة تزيد من وسط إلى مستحيل. أعلى درجة وصلتها: ${(Store.get('tier_' + G.id, 0) | 0) ? TIERS[(Store.get('tier_' + G.id, 0) | 0) - 1][0] : 'لا شي بعد'}">${TIERS.map((t, i) => `<div style="--c:${t[1]};--h:${i}" class="${i < (Store.get('tier_' + G.id, 0) | 0) ? 'on' : ''}"><i></i><span>${t[0]}</span></div>`).join('')}</div>
        ${G.modes ? `<div class="gl-section-title" dir="rtl">اختار الصعوبة والمرحلة</div><div class="gl-modes" dir="rtl">${G.modes.map(m => `<button type="button" data-mode="${m.k}">${m.e} ${m.ar}</button>`).join('')}</div><div class="gl-levels" dir="rtl"></div>` : ''}
        <div class="gl-section-title" dir="rtl">${G.wins ? 'اختار سيارتك من الورشة' : 'اختار شخصيتك'}</div>
        <div class="gl-skins">
          ${G.skins.map((s, i) => {
            const locked = have < s.need;
            return `<button type="button" class="gl-skin${i === sel ? ' sel' : ''}${locked ? ' locked' : ''}" data-skin="${i}" aria-label="${s.n || s.e}${locked ? ' 🔒' : ''}">
              <span class="gl-skin-e">${skinLook(G, s)}</span>
              ${locked ? `<span class="gl-lock">🔒 ${s.need}${G.wins ? ' 🏁' : ''}</span>` : (s.n ? `<span class="gl-skin-n">${s.n}</span>` : '<span class="gl-skin-n">✔</span>')}
            </button>`;
          }).join('')}
        </div>
        <div class="gl-toast" dir="rtl"></div>
        <div class="gl-play-row">
          <input class="gl-name" maxlength="16" placeholder="اكتب اسمك..." value="${esc(savedName())}" dir="auto" autocomplete="off" enterkeyhint="go" />
          <button type="button" class="gl-play">▶ العب!</button>
        </div>
        <div class="gl-section-title" dir="rtl">كيف تلعب؟</div>
        <div class="gl-howto" dir="rtl">
          ${G.howto.map(([e, t]) => `<div class="gl-how"><span>${ART[e] ? artImg(e) : e}</span><p>${t}</p></div>`).join('')}
        </div>
        <div class="game-board" id="board_${G.id}"></div>
      </div>`;
  }

  function mountLobby(root, id) {
    const G = GAMES[id];
    if (!G || !root) return;
    root.innerHTML = lobbyHTML(G);
    const scene = root.querySelector('.gl-scene');
    mountScene(scene, id, true);
    const toast = root.querySelector('.gl-toast');
    let toastTimer = 0;
    root.querySelectorAll('.gl-skin').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = +btn.dataset.skin, s = G.skins[i];
        if (earnedOf(G) < s.need) {
          btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake');
          Sound.sfx.locked();
          toast.textContent = G.wins ? '🔒 افتح ' + skinName(s) + ' — مرات الفوز المطلوبة: ' + s.need : '🔒 سجّل ' + s.need + ' نقطة عشان تفتح ' + skinName(s);
          toast.classList.add('show');
          clearTimeout(toastTimer);
          toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
          return;
        }
        Store.set('skin_' + id, i);
        root.querySelectorAll('.gl-skin').forEach(b => b.classList.toggle('sel', b === btn));
        if (scene._redraw) scene._redraw();
        Sound.sfx.click();
      });
    });
    if (G.modes) root.querySelector('.gl-levels').after(root.querySelector('.gl-play-row'));
    if (G.modes) {
      const box = root.querySelector('.gl-levels');
      const draw = () => {
        const m = modeOf(G), st = Store.get(id + '_st_' + m, []) || [], open = Math.min(G.levels, st.length + 1), cur = clamp(Store.get('lv_' + id + '_' + m, 1) | 0, 1, open);
        root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
        box.innerHTML = Array.from({ length: G.levels }, (_, i) => `<button type="button" data-lv="${i + 1}" class="${i + 1 === cur ? 'sel' : ''}${(i + 1) % (G.bossEvery || 5) ? '' : ' boss'}" ${i + 1 > open ? 'disabled' : ''} aria-label="المرحلة ${i + 1}"><b>${i + 1 > open ? '🔒' : (i + 1) % (G.bossEvery || 5) ? i + 1 : G.bossIcon || '🦂'}</b><small>${'★'.repeat(st[i] || 0) + '☆'.repeat(3 - (st[i] || 0))}</small></button>`).join('');
      };
      draw();
      root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { Store.set('mode_' + id, b.dataset.mode); Sound.sfx.click(); draw(); }));
      box.addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (!b || b.disabled) return; Store.set('lv_' + id + '_' + modeOf(G), +b.dataset.lv); Sound.sfx.click(); draw(); });
    }
    const input = root.querySelector('.gl-name');
    const play = () => { saveName(input.value.trim()); open(id); };
    root.querySelector('.gl-play').addEventListener('click', play);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); play(); } });
    if (typeof window.refreshBoard === 'function') {
      try { window.refreshBoard(id, 'board_' + id); } catch (e) { console.warn('refreshBoard failed', e); }
    }
  }

  function updateCards() {
    document.querySelectorAll('[data-char]').forEach(el => { const G = GAMES[el.dataset.char]; if (G) el.innerHTML = faceImg(G); });
    document.querySelectorAll('[data-scene]').forEach(cv => mountScene(cv, cv.dataset.scene, false));
    document.querySelectorAll('[data-best]').forEach(el => {
      const b = bestOf(el.dataset.best);
      el.textContent = b > 0 ? '🏆 ' + b : '✨ جديد';
    });
    window.dispatchEvent(new Event('salim:progress'));
  }

  let posterTimer = 0, posterW = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === posterW) return;   // phones fire this when the address bar hides
    posterW = window.innerWidth; clearTimeout(posterTimer); posterTimer = setTimeout(() => { if (!game) updateCards(); }, 250);
  });

  // what Mayya & Malak's world (studio.js) borrows from here
  const KIT = { Store, shape, oval, poly, circle, star5, camel, girl: drawGirl, car: drawCar, pic: propPic, mountScene, face: id => FACES[id](GAMES[id] && GAMES[id].skins ? currentSkin(GAMES[id]).k : 'art'),
    emoji: (x, e, a, b, s) => { x.save(); x.font = s * 0.86 + 'px ' + EMOJI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, a, b + s * 0.05); x.restore(); },
    lines: (w, ink) => { LINES = w; if (ink) INKC = ink; }, worldReady: () => updateCards() };
  window.Arcade = { kit: KIT, open, close, mountLobby, updateCards, playerName, games: GAMES, sound: Sound };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateCards);
  else updateCards();
})();
