/* ═══════════════════════════════════════════════════════════════
   MAYYA & MALAK'S WORLD — drawing, colouring, puzzles and memory
   Uses the drawings and sounds of games.js (window.Arcade.kit).
   Everything is kept on this device only.
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const K = Arcade.kit, { shape, oval, poly, circle } = K, TAU = Math.PI * 2, snd = Arcade.sound;
  const W = 900, H = 1080;
  const Store = K.Store, get = (k, d) => Store.get('world_' + k, d), set = (k, v) => Store.set('world_' + k, v);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const btn = (cls, html, label, fn) => { const b = el('button', cls, html); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', e => { snd.sfx.click(); fn(e); }); return b; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let root = null, body = null, title = null, backBtn = null, view = 'home', leave = null, focusBack = null;

  /* ─────────── stars open new sticker packs ─────────── */
  const PACKS = [
    [0, ['🌸', '🦋', '⭐', '❤️', '🌈', '☀️', '🐱', '🍓']], [3, ['🐪', '🌴', '🐬', '🐢', '🌙', '🥥', '☕', '🇴🇲']],
    [8, ['👑', '💎', '🎀', '🧁', '🍦', '🎈', '🦄', '🧚‍♀️']], [15, ['🐼', '🦊', '🐰', '🐥', '🍭', '🪄', '🎠', '🏰']]
  ];
  const stars = () => get('stars', 0) | 0;
  function reward(n, text) {
    const before = stars(), now = before + n; set('stars', now); snd.sfx.record();
    const pack = PACKS.find(p => p[0] > before && p[0] <= now);
    const t = el('div', 'st-toast', `<b>${text}</b><span>+${n} ⭐${pack ? ' — 🎁 ملصقات جديدة!' : ''}</span>`);
    root.appendChild(t); setTimeout(() => t.remove(), 2600); confetti(); paintStars();
  }
  const paintStars = () => { const s = root && root.querySelector('.st-stars'); if (s) s.textContent = '⭐ ' + stars(); };
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = el('div', 'st-conf'); for (let i = 0; i < 46; i++) { const p = document.createElement('i'); p.style.cssText = `left:${Math.random() * 100}%;background:${['#ff5fa2', '#ffd54f', '#7cdcff', '#a78bfa', '#69f0ae'][i % 5]};animation-delay:${Math.random() * 0.5}s;--x:${Math.random() * 120 - 60}px`; box.appendChild(p); }
    root.appendChild(box); setTimeout(() => box.remove(), 2800);
  }

  /* ─────────── colouring pages: black lines, white areas ─────────── */
  const INK = '#2a2140';
  const L = (x, path, lw) => shape(x, '#fff', INK, lw || 7, path), N = (x, path, lw) => shape(x, null, INK, lw || 6, path);
  const flower = (x, a, b, r, n) => { for (let i = 0; i < (n || 6); i++) { const q = i / (n || 6) * TAU; L(x, oval(a + Math.cos(q) * r, b + Math.sin(q) * r, r * 0.62, r * 0.48, q), 5); } L(x, oval(a, b, r * 0.52, r * 0.52), 5); };
  const sun = (x, a, b, r) => { for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; L(x, poly([[a + Math.cos(q - 0.15) * r * 1.12, b + Math.sin(q - 0.15) * r * 1.12], [a + Math.cos(q) * r * 1.6, b + Math.sin(q) * r * 1.6], [a + Math.cos(q + 0.15) * r * 1.12, b + Math.sin(q + 0.15) * r * 1.12]]), 5); } L(x, oval(a, b, r, r)); N(x, c => { c.arc(a, b + r * 0.1, r * 0.45, 0.3, Math.PI - 0.3); }, 5); x.fillStyle = INK; circle(x, a - r * 0.32, b - r * 0.15, r * 0.09); circle(x, a + r * 0.32, b - r * 0.15, r * 0.09); };
  const cloud = (x, a, b, k) => L(x, c => { c.moveTo(a - 90 * k, b); c.bezierCurveTo(a - 150 * k, b, a - 130 * k, b - 70 * k, a - 75 * k, b - 58 * k); c.bezierCurveTo(a - 60 * k, b - 125 * k, a + 45 * k, b - 120 * k, a + 50 * k, b - 62 * k); c.bezierCurveTo(a + 120 * k, b - 76 * k, a + 140 * k, b, a + 85 * k, b); c.closePath(); });
  const hill = (x, y, h, p) => L(x, c => { c.moveTo(-20, y); c.quadraticCurveTo(W * p, y - h, W + 20, y); c.lineTo(W + 20, H + 20); c.lineTo(-20, H + 20); c.closePath(); });
  const palm = (x, a, b, h) => { L(x, c => { c.moveTo(a - 20, b); c.quadraticCurveTo(a - 12, b - h * 0.5, a + 14, b - h); c.lineTo(a + 40, b - h); c.quadraticCurveTo(a + 18, b - h * 0.5, a + 24, b); c.closePath(); }); for (let i = 1; i < 5; i++) N(x, c => { c.moveTo(a - 14 + i * 4, b - i * h / 5.5); c.lineTo(a + 24 + i * 1, b - i * h / 5.5 - 6); }, 4); [-2.9, -2.35, -1.75, -1.2, -0.6, -0.05].forEach(q => L(x, c => { const s = 140, tx = a + 27, ty = b - h, ex = tx + Math.cos(q) * s, ey = ty + Math.sin(q) * s * 0.7 + 34; c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(q) * s * 0.6, ty + Math.sin(q) * s * 0.95 - 24, ex, ey); c.quadraticCurveTo(tx + Math.cos(q) * s * 0.5, ty + Math.sin(q) * s * 0.4 + 12, tx, ty); }, 5)); [[8, 14], [38, 18], [23, 30]].forEach(([i, j]) => L(x, oval(a + i, b - h + j, 15, 17), 5)); };
  // the cartoon girls and animals of the other games, as line drawings
  const lined = (x, a, b, k, fn) => { x.save(); x.translate(a, b); x.scale(k, k); K.lines(5.5 / k, INK); try { fn(x); } finally { K.lines(0); } x.restore(); };
  const PAGES = [
    { e: '👧', n: 'ميّا وملاك', paint: x => {
      hill(x, 860, 120, 0.5); sun(x, 760, 150, 60); cloud(x, 210, 190, 0.9);
      [['mayya', 265], ['malak', 635]].forEach(([w, a]) => { L(x, c => { c.moveTo(a - 62, 640); c.quadraticCurveTo(a, 610, a + 62, 640); c.lineTo(a + 150, 960); c.quadraticCurveTo(a, 1010, a - 150, 960); c.closePath(); }); N(x, c => { c.moveTo(a - 122, 862); c.quadraticCurveTo(a, 905, a + 122, 862); c.moveTo(a - 134, 906); c.quadraticCurveTo(a, 952, a + 134, 906); c.moveTo(a - 60, 700); c.quadraticCurveTo(a, 726, a + 60, 700); }); for (let i = -2; i <= 2; i++) L(x, poly([[a + i * 48 - 15, 896 - Math.abs(i) * 6], [a + i * 48, 880 - Math.abs(i) * 6], [a + i * 48 + 15, 896 - Math.abs(i) * 6], [a + i * 48, 912 - Math.abs(i) * 6]]), 4); [-1, 1].forEach(s => { L(x, c => { c.moveTo(a + s * 60, 640); c.quadraticCurveTo(a + s * 125, 700, a + s * 135, 790); c.lineTo(a + s * 98, 798); c.quadraticCurveTo(a + s * 84, 740, a + s * 52, 712); c.closePath(); }); L(x, oval(a + s * 118, 806, 21, 21)); }); lined(x, a, 890, 2.75, c => K.girl(c, w)); });
      flower(x, 450, 900, 26); flower(x, 60, 1000, 30); flower(x, 850, 1010, 30); } },
    { e: '🐪', n: 'الجمل', paint: x => { sun(x, 170, 170, 66); hill(x, 700, 190, 0.3); hill(x, 850, 150, 0.8); palm(x, 740, 850, 520); lined(x, 330, 945, 3.6, c => K.camel(c)); flower(x, 790, 960, 30); } },
    { e: '⛵', n: 'السفينة', paint: x => { sun(x, 730, 170, 70); cloud(x, 230, 230, 1); L(x, c => { c.moveTo(470, 720); c.lineTo(488, 230); c.lineTo(506, 230); c.lineTo(500, 720); }); L(x, c => { c.moveTo(180, 620); c.quadraticCurveTo(360, 400, 540, 220); c.quadraticCurveTo(730, 420, 700, 620); c.quadraticCurveTo(440, 560, 180, 620); }); N(x, c => { c.moveTo(300, 480); c.quadraticCurveTo(500, 410, 668, 460); c.moveTo(410, 350); c.quadraticCurveTo(530, 310, 624, 330); }); L(x, c => { c.moveTo(90, 690); c.quadraticCurveTo(450, 790, 830, 630); c.quadraticCurveTo(800, 860, 650, 890); c.lineTo(290, 890); c.quadraticCurveTo(140, 850, 90, 690); }); N(x, c => { c.moveTo(112, 752); c.quadraticCurveTo(450, 836, 806, 712); }); for (let i = 0; i < 6; i++) L(x, oval(250 + i * 84, 822 - i * 4, 17, 17), 5); [860, 935, 1010].forEach((y, r) => L(x, c => { c.moveTo(-20, y); for (let i = 0; i < 8; i++) c.quadraticCurveTo(-20 + i * 120 + 60 - r * 20, y - 60, 100 + i * 120 - r * 20, y); c.lineTo(W + 80, H + 20); c.lineTo(-20, H + 20); c.closePath(); })); } },
    { e: '🏰', n: 'القلعة', paint: x => { cloud(x, 190, 190, 0.9); cloud(x, 700, 250, 0.75); hill(x, 860, 90, 0.5); [[90, 480, 200], [610, 480, 200]].forEach(([a, y, w]) => { L(x, c => c.rect(a, y, w, 420)); for (let i = 0; i < 4; i++) L(x, c => c.rect(a - 8 + i * 56, y - 44, 38, 46)); L(x, c => { c.moveTo(a + 70, y + 160); c.lineTo(a + 70, y + 110); c.arc(a + 100, y + 110, 30, Math.PI, 0); c.lineTo(a + 130, y + 160); c.closePath(); }); }); L(x, poly([[290, 900], [310, 370], [590, 370], [610, 900]])); for (let i = 0; i < 5; i++) L(x, c => c.rect(296 + i * 63, 318, 44, 54)); [380, 520].forEach(a => L(x, c => { c.moveTo(a - 26, 530); c.lineTo(a - 26, 470); c.arc(a, 470, 26, Math.PI, 0); c.lineTo(a + 26, 530); c.closePath(); })); L(x, c => { c.moveTo(370, 900); c.lineTo(370, 720); c.arc(450, 720, 80, Math.PI, 0); c.lineTo(530, 900); c.closePath(); }); N(x, c => { c.moveTo(450, 640); c.lineTo(450, 900); }); x.fillStyle = INK; circle(x, 432, 780, 8); circle(x, 468, 780, 8); L(x, c => c.rect(444, 110, 12, 210)); L(x, c => c.rect(456, 112, 170, 38)); L(x, c => c.rect(456, 150, 170, 38)); L(x, c => c.rect(456, 188, 170, 38)); L(x, c => c.rect(456, 112, 46, 114)); [[80, 990], [250, 1010], [650, 1010], [820, 985]].forEach(([a, b]) => flower(x, a, b, 27)); } },
    { e: '🦋', n: 'الفراشة', paint: x => { [-1, 1].forEach(s => { const m = v => 450 + s * v; L(x, c => { c.moveTo(m(20), 420); c.bezierCurveTo(m(120), 130, m(420), 90, m(405), 330); c.bezierCurveTo(m(395), 510, m(170), 560, m(20), 520); c.closePath(); }); L(x, c => { c.moveTo(m(20), 530); c.bezierCurveTo(m(190), 560, m(360), 610, m(300), 780); c.bezierCurveTo(m(250), 910, m(80), 800, m(20), 620); c.closePath(); }); L(x, oval(m(262), 300, 78, 70)); L(x, oval(m(262), 300, 38, 34)); L(x, oval(m(130), 430, 34, 40, s * 0.5)); L(x, oval(m(200), 690, 54, 60)); L(x, oval(m(200), 690, 25, 28)); L(x, oval(m(345), 420, 24, 24)); N(x, c => { c.moveTo(m(12), 350); c.bezierCurveTo(m(20), 250, m(80), 220, m(105), 215); }); L(x, oval(m(112), 210, 15, 15)); }); L(x, oval(450, 560, 32, 190)); [470, 530, 590, 650].forEach(y => N(x, c => { c.moveTo(421, y); c.quadraticCurveTo(450, y + 16, 479, y); })); L(x, oval(450, 380, 46, 46)); x.fillStyle = INK; circle(x, 434, 374, 6); circle(x, 466, 374, 6); N(x, c => c.arc(450, 384, 18, 0.3, 2.8), 5); flower(x, 130, 950, 42, 7); flower(x, 450, 980, 46, 8); flower(x, 770, 950, 42, 7); } },
    { e: '🐢', n: 'السلحفاة', paint: x => { [[120, 180, 20], [180, 110, 13], [760, 220, 24], [700, 130, 14]].forEach(([a, b, r]) => L(x, oval(a, b, r, r), 5)); [[230, 420, -0.6], [640, 720, 0.5], [230, 720, 0.6]].forEach(([a, b, r]) => L(x, oval(a, b, 118, 46, r))); L(x, oval(660, 390, 150, 50, -0.65)); L(x, oval(720, 540, 86, 74)); x.fillStyle = INK; circle(x, 750, 522, 11); N(x, c => { c.moveTo(728, 572); c.quadraticCurveTo(756, 590, 786, 564); }); L(x, oval(430, 570, 262, 205)); L(x, poly([[430, 460], [530, 515], [530, 625], [430, 682], [330, 625], [330, 515]])); [[430, 460, 430, 366], [530, 515, 640, 452], [530, 625, 640, 690], [430, 682, 430, 774], [330, 625, 222, 690], [330, 515, 222, 452]].forEach(l => N(x, c => { c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); })); [[110, 900, 0.9], [330, 960, 1.2], [770, 920, 1]].forEach(([a, b, k]) => [-1, 0, 1].forEach(i => L(x, c => { c.moveTo(a + i * 34 - 12, H + 10); c.bezierCurveTo(a + i * 34 - 50, b + 40, a + i * 50 + 30, b, a + i * 40, b - 110 * k); c.bezierCurveTo(a + i * 50 + 70, b, a + i * 34, b + 60, a + i * 34 + 22, H + 10); c.closePath(); }))); } },
    { e: '🧁', n: 'الكيكة', paint: x => { L(x, poly([[250, 640], [650, 640], [585, 980], [315, 980]])); for (let i = 1; i < 6; i++) N(x, c => { c.moveTo(250 + i * 66.6, 642); c.lineTo(315 + i * 45, 978); }); L(x, c => { c.moveTo(220, 645); c.bezierCurveTo(140, 640, 150, 520, 250, 520); c.lineTo(650, 520); c.bezierCurveTo(750, 520, 760, 640, 680, 645); c.quadraticCurveTo(630, 690, 580, 648); c.quadraticCurveTo(515, 695, 450, 648); c.quadraticCurveTo(385, 695, 320, 648); c.quadraticCurveTo(270, 690, 220, 645); }); L(x, c => { c.moveTo(270, 522); c.bezierCurveTo(200, 515, 215, 410, 310, 410); c.lineTo(590, 410); c.bezierCurveTo(685, 410, 700, 515, 630, 522); c.closePath(); }); L(x, c => { c.moveTo(335, 412); c.bezierCurveTo(280, 390, 340, 310, 400, 310); c.quadraticCurveTo(470, 300, 470, 230); c.quadraticCurveTo(560, 300, 545, 330); c.bezierCurveTo(610, 330, 620, 395, 565, 412); c.closePath(); }); L(x, oval(462, 205, 48, 46)); N(x, c => { c.moveTo(466, 162); c.quadraticCurveTo(480, 100, 540, 90); }); [[300, 580], [420, 600], [540, 575], [620, 600], [350, 465], [480, 470], [580, 460], [430, 365], [510, 380]].forEach(([a, b], i) => L(x, oval(a, b, 23, 9, i * 0.9), 5)); [[130, 220], [760, 200], [110, 800], [790, 820]].forEach(([a, b]) => L(x, c => K.star5(c, a, b, 48))); } },
    { e: '🌈', n: 'قوس قزح', paint: x => { [400, 345, 290, 235, 180].forEach(r => L(x, c => { c.arc(450, 640, r, Math.PI, 0); c.closePath(); })); L(x, c => { c.arc(450, 640, 125, Math.PI, 0); c.closePath(); }); cloud(x, 140, 700, 1.15); cloud(x, 760, 700, 1.15); hill(x, 880, 150, 0.5); [[150, 960, 34], [330, 1000, 40], [560, 990, 38], [760, 970, 34]].forEach(([a, b, r]) => flower(x, a, b, r, 7)); L(x, c => { c.moveTo(450, 640); c.bezierCurveTo(360, 560, 380, 510, 450, 565); c.bezierCurveTo(520, 510, 540, 560, 450, 640); }); [[130, 150], [450, 110], [770, 150]].forEach(([a, b]) => L(x, c => K.star5(c, a, b, 42))); } }
  ];

  /* ─────────── pictures for the puzzles ─────────── */
  const sky = (x, a, b, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 900, 900); };
  const at = (x, n, a, b, k) => { const p = K.pic(n); x.drawImage(p.c, a - p.w * k / 2, b - p.h * k + p.low * k, p.w * k, p.h * k); };
  const girl = (x, who, a, b, k, col, wand) => { x.save(); x.translate(a, b); x.scale(k, k); [-1, 1].forEach(s => { shape(x, null, col[1], 21, c => { c.moveTo(s * 24, -72); c.quadraticCurveTo(s * 56, -60, s * (s > 0 && wand ? 66 : 54), s > 0 && wand ? -92 : -28); }); shape(x, null, col[0], 17, c => { c.moveTo(s * 24, -72); c.quadraticCurveTo(s * 56, -60, s * (s > 0 && wand ? 66 : 54), s > 0 && wand ? -92 : -28); }); shape(x, '#e6b48c', '#b8825a', 2, oval(s * (s > 0 && wand ? 67 : 54), s > 0 && wand ? -98 : -20, 9, 9)); }); shape(x, col[0], col[1], 3, c => { c.moveTo(-30, -82); c.quadraticCurveTo(0, -94, 30, -82); c.lineTo(62, 40); c.quadraticCurveTo(0, 60, -62, 40); c.closePath(); }); shape(x, null, '#ffd54f', 4, c => { c.moveTo(-54, 14); c.quadraticCurveTo(0, 34, 54, 14); }); for (let i = -2; i <= 2; i++) shape(x, '#fff', null, 0, poly([[i * 20 - 6, 32 - Math.abs(i) * 2], [i * 20, 25 - Math.abs(i) * 2], [i * 20 + 6, 32 - Math.abs(i) * 2], [i * 20, 39 - Math.abs(i) * 2]])); K.girl(x, who); if (wand) { x.save(); x.translate(67, -98); x.rotate(0.35); if (wand === 'pencil') { shape(x, '#ffb02e', '#8a5a10', 2.5, c => c.rect(-6, -62, 12, 76)); shape(x, '#ffe0b2', '#8a5a10', 2, poly([[-6, -62], [6, -62], [0, -80]])); shape(x, '#ff5fa2', '#8a5a10', 2, c => c.rect(-6, 10, 12, 9)); } else { shape(x, '#8a5a2b', '#4a2c12', 2, c => c.rect(-3.5, -50, 7, 66)); shape(x, '#c9d3e6', '#4a5568', 2, c => c.rect(-7, -60, 14, 12)); shape(x, '#7cdcff', '#2b7ba0', 2, c => { c.moveTo(-7, -60); c.quadraticCurveTo(-10, -78, 0, -88); c.quadraticCurveTo(10, -78, 7, -60); }); } x.restore(); } x.restore(); };
  const PINK = ['#ff7fb5', '#b8326e'], VIO = ['#a78bfa', '#5b3fc0'];
  const bloom = (x, a, b, r, col) => { for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; x.fillStyle = col; circle(x, a + Math.cos(q) * r, b + Math.sin(q) * r, r * 0.62); } x.fillStyle = '#ffe26a'; circle(x, a, b, r * 0.6); };
  const fly = (x, a, b, k, col, f) => { x.save(); x.translate(a, b); x.scale(k, k); [-1, 1].forEach(s => { x.save(); x.scale(s * (f === undefined ? 1 : f), 1); shape(x, col, '#5b2a55', 2.5, oval(16, -10, 16, 13, -0.5)); shape(x, col, '#5b2a55', 2.5, oval(12, 11, 11, 10, 0.5)); shape(x, 'rgba(255,255,255,.6)', null, 0, oval(17, -10, 6, 5)); x.restore(); }); shape(x, '#4a2545', null, 0, oval(0, 0, 3.4, 16)); x.restore(); };
  function garden(x, w, h, t) {   // also the poster on the home page
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9ad8ff'); g.addColorStop(0.7, '#ffe3f3'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const u = h / 340;
    ['#ff7f8f', '#ffb56b', '#ffe26a', '#8be28b', '#7cc8ff', '#b79bff'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 13 * u; x.globalAlpha = 0.85; x.beginPath(); x.arc(w * 0.62, h * 0.82, (210 - i * 13) * u, Math.PI, 0); x.stroke(); }); x.globalAlpha = 1;
    x.fillStyle = '#fff'; [[0.1, 0.2, 1], [0.88, 0.16, 0.8]].forEach(([a, b, k], i) => { const px = a * w + Math.sin(t * 0.4 + i * 2) * 14 * u, py = b * h; [[-26, 0, 18], [0, -10, 25], [28, 0, 19]].forEach(([p, q, r]) => circle(x, px + p * k * u, py + q * k * u, r * k * u)); x.fillRect(px - 26 * k * u, py, 54 * k * u, 18 * k * u); });
    [['#9be08f', 0.7, 26, 1], ['#6fcf7c', 0.8, 18, 2.6]].forEach(([c, y, a, p]) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w + 8; i += 8) x.lineTo(i, h * y - a * u * Math.sin(i / w * 6 + p)); x.lineTo(w + 8, h); x.fill(); });
    for (let i = 0; i < 16; i++) bloom(x, ((i * 97) % 100) / 100 * w, h * (0.86 + 0.12 * ((i * 53) % 10) / 10), (4 + (i % 3)) * u, ['#ff7fb5', '#fff', '#b79bff', '#ffb56b'][i % 4]);
  }
  const PICS = [
    { n: 'ميّا وملاك', paint: x => { garden(x, 900, 900, 1); girl(x, 'mayya', 280, 780, 3, PINK, 'pencil'); girl(x, 'malak', 630, 780, 3, VIO, 'brush'); fly(x, 130, 300, 3, '#ffd54f'); fly(x, 770, 380, 2.6, '#ff9ed0'); } },
    { n: 'الصحراء', paint: x => { sky(x, '#ff9a5a', '#ffe6b0', 560); x.fillStyle = '#fff1a8'; circle(x, 640, 270, 95); [['#e8ac62', 560, 90, 1], ['#d99548', 680, 60, 3]].forEach(([c, y, a, p]) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 900); for (let i = 0; i <= 900; i += 10) x.lineTo(i, y - a * Math.sin(i / 160 + p)); x.lineTo(900, 900); x.fill(); }); at(x, 'tent', 690, 760, 1.15); at(x, 'date', 130, 690, 1.5); at(x, 'camel', 360, 850, 2.4); at(x, 'camel', 520, 640, 0.9); } },
    { n: 'مطرح', paint: x => { sky(x, '#55b8ff', '#dff5ff', 480); [[0, 470, 200, 180, '#a98467'], [160, 470, 380, 130, '#8f6b50'], [420, 470, 640, 190, '#b08f78'], [620, 470, 920, 140, '#8f6b50']].forEach(([a, b, c, d, col]) => { shape(x, col, null, 0, poly([[a - 60, b + 40], [(a + c) / 2, d], [c + 60, b + 40]])); }); at(x, 'tower', 460, 330, 0.7); ['h1', 'h2', 'h3', 'h1'].forEach((n, i) => at(x, n, 130 + i * 215, 560, 0.95)); x.fillStyle = '#22a4bd'; x.fillRect(0, 550, 900, 350); x.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 26; i++) { x.beginPath(); x.ellipse((i * 173) % 900, 590 + (i * 67) % 290, 46, 5, 0, 0, TAU); x.fill(); } at(x, 'dhow', 620, 760, 1.3); at(x, 'dhow', 260, 880, 1.9); } },
    { n: 'صلالة', paint: x => { sky(x, '#8cc7cf', '#e9f7f0', 500); x.fillStyle = '#5aa678'; x.beginPath(); x.moveTo(0, 900); for (let i = 0; i <= 900; i += 10) x.lineTo(i, 440 - 90 * Math.sin(i / 170 + 1)); x.lineTo(900, 900); x.fill(); at(x, 'fall', 450, 660, 1.55); x.fillStyle = '#46b05a'; x.fillRect(0, 640, 900, 260); at(x, 'coco', 130, 760, 1.35); at(x, 'coco', 800, 780, 1.45); at(x, 'banana', 300, 740, 1); at(x, 'bush', 640, 760, 1.2); at(x, 'cow', 450, 860, 1.7); at(x, 'fruit', 170, 890, 0.9); } },
    { n: 'السيارة', paint: x => { sky(x, '#6fc6ff', '#ffeec9', 560); x.fillStyle = '#f0ca86'; x.fillRect(0, 540, 900, 360); at(x, 'dune', 180, 560, 1.4); at(x, 'dune', 720, 570, 1.7); at(x, 'tower', 760, 600, 0.9); at(x, 'date', 110, 640, 1.2); shape(x, '#565a68', null, 0, poly([[60, 900], [380, 560], [520, 560], [840, 900]])); x.save(); x.translate(450, 850); x.scale(3.3, 3.3); K.car(x, 'mini', { front: true }); x.restore(); } },
    { n: 'البحر', paint: x => { sky(x, '#5fd0f0', '#0b5f9e', 900); x.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 24; i++) circle(x, (i * 211) % 900, (i * 137) % 760, 6 + (i % 4) * 5); x.fillStyle = '#f0d59a'; x.beginPath(); x.moveTo(0, 900); for (let i = 0; i <= 900; i += 10) x.lineTo(i, 780 - 24 * Math.sin(i / 110)); x.lineTo(900, 900); x.fill(); [['🐬', 270, 250, 230], ['🐢', 620, 440, 220], ['🐠', 180, 520, 130], ['🐠', 760, 220, 110], ['🐙', 330, 690, 170], ['🪸', 90, 790, 150], ['🪸', 800, 800, 170], ['🐚', 560, 830, 80], ['⭐', 440, 850, 70]].forEach(([e, a, b, s]) => K.emoji(x, e, a, b, s)); } }
  ];
  const picCache = {};
  const picture = i => { if (picCache[i]) return picCache[i]; const c = canvas(900, 900); PICS[i].paint(c.getContext('2d')); return (picCache[i] = c); };

  /* ─────────── shell ─────────── */
  function open() {
    snd.ensure(); focusBack = document.activeElement;
    if (!root) {
      root = el('div', 'st'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'عالم ميّا وملاك'); root.dir = 'rtl';
      const bar = el('div', 'st-bar'); backBtn = btn('st-ic st-back', '➜', 'رجوع', home); title = el('h2', 'st-title'); bar.append(backBtn, title, el('span', 'st-stars'), btn('st-ic st-x', '✕', 'إغلاق', close)); body = el('div', 'st-body'); root.append(bar, body); document.body.appendChild(root);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) { e.preventDefault(); view === 'home' ? close() : home(); } });
    }
    root.hidden = false; document.body.classList.add('no-scroll'); snd.music('world'); home(); root.querySelector('.st-x').focus({ preventScroll: true });
  }
  function close() { go(null); root.hidden = true; document.body.classList.remove('no-scroll'); snd.stopMusic(); window.dispatchEvent(new Event('salim:progress')); if (focusBack && focusBack.focus) focusBack.focus({ preventScroll: true }); }
  function go(v, name) { if (leave) { leave(); leave = null; } view = v; body.innerHTML = ''; body.className = 'st-body st-v-' + v; body.scrollTop = 0; backBtn.style.visibility = v === 'home' ? 'hidden' : ''; title.textContent = name || ''; paintStars(); }

  function home() {
    go('home', 'عالم ميّا وملاك');
    const cv = el('canvas', 'st-hero'); body.appendChild(cv);
    const doors = el('div', 'st-doors');
    [['draw', '🖍️', 'ارسمي', 'ألوان وفرش سحرية', () => editor(null)], ['color', '🎨', 'لوّني', PAGES.length + ' رسمات جاهزة', pages], ['puz', '🧩', 'البازل', 'ركّبي الصورة', puzzles], ['mem', '🃏', 'الذاكرة', 'طابقي الصور', memoryMenu], ['gal', '🖼️', 'معرضي', 'رسماتي المحفوظة', gallery]].forEach(([k, e, n, d, fn]) => doors.appendChild(btn('st-door st-d-' + k, `<span>${e}</span><b>${n}</b><small>${d}</small>`, '', fn)));
    body.appendChild(doors);
    const next = PACKS.find(p => p[0] > stars()); body.appendChild(el('p', 'st-note', next ? `اجمعي ${next[0]} ⭐ عشان تفتحي ملصقات جديدة ${next[1].slice(0, 3).join('')}` : '👑 فتحتوا كل الملصقات!'));
    const s = K.mountScene(cv, 'world', true); void s;
  }

  /* ─────────── drawing and colouring ─────────── */
  const COLORS = ['#ff2d55', '#ff7a1a', '#ffc400', '#fff04d', '#7ed321', '#0fa958', '#00c2b8', '#4fc3ff', '#1f6bff', '#6a3df0', '#b84dff', '#ff66b8', '#ffb3d1', '#ffd7b0', '#c98e63', '#7a4a2b', '#ffffff', '#b8bfcc', '#6b7280', '#1c1530'];
  const TOOLS = [['pen', '✏️', 'قلم'], ['crayon', '🖍️', 'شمع'], ['rainbow', '🌈', 'قوس'], ['glitter', '✨', 'لمعة'], ['neon', '💡', 'نيون'], ['fill', '🪣', 'دلو'], ['stamp', '🌸', 'ملصق'], ['erase', '🧽', 'ممحاة']];
  function editor(page, from) {
    go(page ? 'edit' : 'draw', page ? page.n : 'ارسمي'); backBtn.onclick = null;
    let tool = page ? 'fill' : 'pen', color = COLORS[page ? 11 : 8], size = 1, mirror = false, stampE = '🌸', hue = 0, dirty = false, last = null, id = null, done = false, trail = [];
    const wrap = el('div', 'st-paper'), paint = canvas(W, H), line = canvas(W, H), x = paint.getContext('2d', { willReadFrequently: true }), lx = line.getContext('2d', { willReadFrequently: true });
    line.className = 'st-line'; wrap.append(paint, line); const undo = [];
    if (page) page.paint(lx);
    if (from) { const im = new Image(); im.onload = () => { x.drawImage(im, 0, 0, W, H); }; im.src = from; }
    const lineA = page ? lx.getImageData(0, 0, W, H).data : null;
    // a colouring page has white areas in its own layer: keep only the ink on top
    if (page) { const d = lx.getImageData(0, 0, W, H), p = d.data; for (let i = 0; i < p.length; i += 4) { const lum = (p[i] + p[i + 1] + p[i + 2]) / 3, a = p[i + 3] / 255; const ink = a * Math.max(0, Math.min(1, (255 - lum) / 200)); p[i] = 42; p[i + 1] = 33; p[i + 2] = 64; p[i + 3] = ink * 255; lineA[i + 3] = p[i + 3]; } lx.putImageData(d, 0, 0); }
    const snap = () => { const c = undo.length > 9 ? undo.shift() : canvas(W, H), q = c.getContext('2d'); q.clearRect(0, 0, W, H); q.drawImage(paint, 0, 0); undo.push(c); dirty = true; };
    const px = () => [7, 16, 34, 62][size];
    const pt = e => { const r = paint.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const each = fn => { fn(v => v); if (mirror) fn(v => W - v); };
    function seg(a, b) {
      const w = px(), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      trail.push(b); for (let i = trail.length - 1, l = 0; i > 0; i--) { l += Math.hypot(trail[i][0] - trail[i - 1][0], trail[i][1] - trail[i - 1][1]); if (l > w * 3) { trail.splice(0, i - 1); break; } }
      x.lineCap = x.lineJoin = 'round';
      each(m => {
        const ln = (c, lw) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); x.moveTo(m(a[0]), a[1]); x.lineTo(m(b[0]) + 0.01, b[1]); x.stroke(); };
        if (tool === 'erase') { x.globalCompositeOperation = 'destination-out'; ln('#000', w * 1.7); x.globalCompositeOperation = 'source-over'; }
        else if (tool === 'rainbow') ln(`hsl(${hue} 95% 60%)`, w * 1.3);
        else if (tool === 'neon') { x.save(); x.shadowColor = color; x.shadowBlur = w * 1.3; ln(color, w * 0.9); x.restore(); x.strokeStyle = '#fff'; x.lineWidth = w * 0.32; x.beginPath(); trail.forEach(q => x.lineTo(m(q[0]) + 0.01, q[1])); x.stroke(); }
        else if (tool === 'crayon') { x.fillStyle = color; for (let i = 0, n = Math.max(3, d * w / 26); i < n; i++) { const f = Math.random(), q = Math.random() * TAU, r = Math.sqrt(Math.random()) * w * 0.75; x.globalAlpha = 0.25 + Math.random() * 0.5; circle(x, m(a[0] + (b[0] - a[0]) * f + Math.cos(q) * r), a[1] + (b[1] - a[1]) * f + Math.sin(q) * r, 1.2 + Math.random() * w * 0.09); } x.globalAlpha = 1; }
        else if (tool === 'glitter') { for (let i = 0, n = Math.max(1, d / 9); i < n; i++) { const f = Math.random(), a1 = m(a[0] + (b[0] - a[0]) * f + (Math.random() - 0.5) * w * 2.2), b1 = a[1] + (b[1] - a[1]) * f + (Math.random() - 0.5) * w * 2.2, r = 3 + Math.random() * w * 0.32; x.fillStyle = [color, '#fff6c2', '#ffd54f', '#ffffff'][i % 4 | 0]; x.beginPath(); for (let k = 0; k < 8; k++) { const q = k / 8 * TAU, rr = k % 2 ? r * 0.35 : r; x.lineTo(a1 + Math.cos(q) * rr, b1 + Math.sin(q) * rr); } x.fill(); } }
        else ln(color, w);
      });
      hue = (hue + d * 0.5) % 360;
    }
    function fill(p) {
      const sx = Math.round(p[0]), sy = Math.round(p[1]); if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
      const im = x.getImageData(0, 0, W, H), d = im.data, s = (sy * W + sx) * 4, seen = new Uint8Array(W * H), c = parseInt(color.slice(1), 16), R = c >> 16, G = c >> 8 & 255, B = c & 255;
      const r0 = d[s], g0 = d[s + 1], b0 = d[s + 2], a0 = d[s + 3];
      let start = sy * W + sx;
      if (lineA && lineA[start * 4 + 3] > 90) return;   // right on a line
      const same = lineA ? i => lineA[i * 4 + 3] < 90 : i => { const k = i * 4; if (a0 < 40) return d[k + 3] < 120; return d[k + 3] > 100 && Math.abs(d[k] - r0) + Math.abs(d[k + 1] - g0) + Math.abs(d[k + 2] - b0) < 90; };
      const st = [start], out = []; seen[start] = 1;
      while (st.length) { const i = st.pop(); out.push(i); const cx = i % W; if (cx > 0 && !seen[i - 1] && same(i - 1)) { seen[i - 1] = 1; st.push(i - 1); } if (cx < W - 1 && !seen[i + 1] && same(i + 1)) { seen[i + 1] = 1; st.push(i + 1); } if (i >= W && !seen[i - W] && same(i - W)) { seen[i - W] = 1; st.push(i - W); } if (i < W * (H - 1) && !seen[i + W] && same(i + W)) { seen[i + W] = 1; st.push(i + W); } }
      const put = i => { const k = i * 4; d[k] = R; d[k + 1] = G; d[k + 2] = B; d[k + 3] = 255; };
      let edge = out; for (let n = 0; n < 3; n++) { const nx = []; for (const i of edge) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j]) { seen[j] = 1; nx.push(j); } edge = nx; nx.forEach(put); }   // a little under the line, so no white rim is left
      out.forEach(put); x.putImageData(im, 0, 0); snd.sfx.catch(out.length % 9);
    }
    function down(e) {
      if (id !== null) return; e.preventDefault(); id = e.pointerId; try { line.setPointerCapture(id); } catch (er) { /* ignore */ }
      const p = pt(e); snap();
      if (tool === 'fill') { fill(p); if (mirror) fill([W - p[0], p[1]]); }
      else if (tool === 'stamp') { const s = [80, 130, 200, 300][size]; each(m => K.emoji(x, stampE, m(p[0]), p[1], s)); snd.sfx.jump(); }
      else { last = p; trail = [p]; seg(p, p); }
    }
    function move(e) { if (e.pointerId !== id || !last) return; const L2 = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; (L2.length ? L2 : [e]).forEach(q => { const p = pt(q); seg(last, p); last = p; }); }
    function up(e) { if (e.pointerId === id) { id = null; last = null; } }
    line.addEventListener('pointerdown', down); line.addEventListener('pointermove', move); line.addEventListener('pointerup', up); line.addEventListener('pointercancel', up); line.addEventListener('contextmenu', e => e.preventDefault());

    const merged = (w) => { const c = canvas(w, Math.round(w * H / W)), q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.drawImage(paint, 0, 0, c.width, c.height); if (page) q.drawImage(line, 0, 0, c.width, c.height); return c; };
    const save = () => {
      const all = get('art', []) || []; all.unshift({ t: Date.now(), d: merged(540).toDataURL('image/jpeg', 0.82) });
      while (all.length > 12) all.pop();
      let ok = false; while (all.length && !ok) { try { localStorage.setItem('stx_world_art', JSON.stringify(all)); ok = true; } catch (e) { if (all.length < 2) break; all.pop(); } }
      dirty = false; if (!ok) { toast('ما قدرت أحفظ — الذاكرة ممتلئة'); return; }
      if (done) { toast('🖼️ انحفظت في معرضي'); snd.sfx.gold(); } else { done = true; reward(1, page ? '🎨 لوحة رائعة!' : '🖍️ رسمة جميلة!'); }
    };
    const acts = el('div', 'st-acts'); acts.append(
      btn('st-act', '↩️<small>رجّعي</small>', '', () => { const c = undo.pop(); if (!c) return; x.clearRect(0, 0, W, H); x.drawImage(c, 0, 0); }),
      btn('st-act', '🪞<small>مرآة</small>', '', e => { mirror = !mirror; e.currentTarget.classList.toggle('on', mirror); wrap.classList.toggle('mir', mirror); }),
      btn('st-act', '🗑️<small>امسحي</small>', '', () => { snap(); x.clearRect(0, 0, W, H); }),
      btn('st-act st-save', '💾<small>احفظي</small>', '', save));
    const sizes = el('div', 'st-sizes'); [0, 1, 2, 3].forEach(i => { const b = btn(i === size ? 'on' : '', `<i style="--d:${[7, 12, 19, 27][i]}px"></i>`, 'حجم ' + (i + 1), () => { size = i; [...sizes.children].forEach((c, j) => c.classList.toggle('on', j === i)); }); sizes.appendChild(b); });
    const pal = el('div', 'st-pal'), stick = el('div', 'st-pal st-stick');
    COLORS.forEach(c => { const b = btn(c === color ? 'on' : '', '', 'لون ' + c, () => { color = c; [...pal.children].forEach(q => q.classList.toggle('on', q === b)); if (tool === 'stamp' || tool === 'erase' || tool === 'rainbow') pickTool(page ? 'fill' : 'pen'); }); b.style.background = c; pal.appendChild(b); });
    PACKS.forEach(([need, list]) => list.forEach(e => { const lock = stars() < need, b = btn((e === stampE ? 'on' : '') + (lock ? ' lock' : ''), lock ? `🔒<small>${need}⭐</small>` : e, '', () => { if (lock) { toast(`اجمعي ${need} ⭐ عشان تفتحيها`); return; } stampE = e; [...stick.children].forEach(q => q.classList.toggle('on', q === b)); }); stick.appendChild(b); }));
    const tools = el('div', 'st-tools');
    const pickTool = t => { tool = t; [...tools.children].forEach((b, i) => b.classList.toggle('on', TOOLS[i][0] === t)); pal.hidden = t === 'stamp'; stick.hidden = t !== 'stamp'; };
    TOOLS.forEach(([k, e, n]) => tools.appendChild(btn('', `${e}<small>${n}</small>`, '', () => pickTool(k))));
    const row = el('div', 'st-row'); row.append(sizes, acts);
    const desk = el('div', 'st-desk'); desk.append(row, tools, pal, stick); const area = el('div', 'st-area'); area.appendChild(wrap); body.append(area, desk); pickTool(tool);
    const fit = () => { const k = Math.max(0.1, Math.min((area.clientWidth - 16) / W, (area.clientHeight - 16) / H)); wrap.style.width = Math.floor(W * k) + 'px'; wrap.style.height = Math.floor(H * k) + 'px'; }; fit(); const ro = new ResizeObserver(fit); ro.observe(area);
    leave = () => { ro.disconnect(); if (dirty && undo.length > 2) { save(); } };   // never lose a drawing
  }
  function toast(s) { const t = el('div', 'st-toast st-small', `<b>${s}</b>`); root.appendChild(t); setTimeout(() => t.remove(), 1900); }

  function pages() {
    go('pages', 'اختاري رسمة'); const g = el('div', 'st-grid');
    PAGES.forEach(p => { const c = canvas(W / 3, H / 3), q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, W, H); q.scale(1 / 3, 1 / 3); p.paint(q); const b = btn('st-card', '', p.n, () => editor(p)); b.append(c, el('b', '', p.e + ' ' + p.n)); g.appendChild(b); }); body.appendChild(g);
  }

  function gallery() {
    go('gal', 'معرضي'); const all = get('art', []) || [];
    if (!all.length) { body.appendChild(el('p', 'st-empty', '<span>🖼️</span>المعرض فاضي!<br>ارسمي أول لوحة واحفظيها.')); body.appendChild(btn('st-big', '🖍️ ارسمي الحين', '', () => editor(null))); return; }
    const g = el('div', 'st-grid');
    all.forEach((a, i) => { const c = el('div', 'st-card st-frame'), im = new Image(); im.src = a.d; im.alt = 'رسمتي ' + (i + 1); const r = el('div', 'st-mini');
      r.append(btn('', '🧩', 'بازل', () => puzzle(im, 3, 'رسمتي')), btn('', '📤', 'مشاركة أو تنزيل', () => share(a.d)), btn('', '🗑️', 'حذف', e => { const b = e.currentTarget; if (b.dataset.sure) { const l = get('art', []); l.splice(l.findIndex(q => q.t === a.t), 1); set('art', l); gallery(); } else { b.dataset.sure = 1; b.textContent = 'أكيد؟'; setTimeout(() => { delete b.dataset.sure; b.textContent = '🗑️'; }, 2500); } }));
      c.append(im, r); g.appendChild(c); }); body.appendChild(g);
  }
  async function share(d) {
    try { const b = await (await fetch(d)).blob(), f = new File([b], 'rasmati.jpg', { type: 'image/jpeg' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = d; a.download = 'rasmati.jpg'; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ─────────── jigsaw puzzles ─────────── */
  let pzSize = 3;
  function puzzles() {
    go('puz', 'البازل'); const seg = el('div', 'st-seg'), done = get('puz', {}) || {};
    [[2, 'سهل ٤'], [3, 'وسط ٩'], [4, 'صعب ١٦'], [5, 'خبيرة ٢٥']].forEach(([n, t]) => { const b = btn(n === pzSize ? 'on' : '', t, '', () => { pzSize = n; puzzles(); }); seg.appendChild(b); }); body.appendChild(seg);
    const g = el('div', 'st-grid');
    PICS.forEach((p, i) => { const c = canvas(300, 300); c.getContext('2d').drawImage(picture(i), 0, 0, 300, 300); const b = btn('st-card', '', p.n, () => puzzle(picture(i), pzSize, p.n, i)); b.append(c, el('b', '', (done[i + '_' + pzSize] ? '✅ ' : '') + p.n)); g.appendChild(b); });
    body.appendChild(g);
  }
  function puzzle(src, n, name, key) {
    go('play', name); const H = 1240, T = 700, ox = (W - T) / 2, oy = 20, s = T / n, pad = s * 0.3;
    const pic = canvas(T, T), pc = pic.getContext('2d'); { const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height, m = Math.min(iw, ih); pc.drawImage(src, (iw - m) / 2, (ih - m) / 2, m, m, 0, 0, T, T); }
    const R = () => (Math.random() < 0.5 ? 1 : -1), vt = [], hz = []; for (let r = 0; r < n; r++) { vt.push(Array.from({ length: n - 1 }, R)); hz.push(Array.from({ length: n }, R)); }
    // one side of a piece, with a knob: from (0,0) to (s,0), bulging to -y when k = 1
    const side = (c, k, ax, ay, dx, dy) => { const P = (u, v) => [ax + dx * u + dy * v * k, ay + dy * u - dx * v * k], q = (a, b, e) => c.bezierCurveTo(...P(...a), ...P(...b), ...P(...e)); if (!k) { c.lineTo(ax + dx, ay + dy); return; } q([0.2, 0.02], [0.42, -0.04], [0.4, 0.05]); q([0.36, 0.1], [0.34, 0.24], [0.5, 0.24]); q([0.66, 0.24], [0.64, 0.1], [0.6, 0.05]); q([0.58, -0.04], [0.8, 0.02], [1, 0]); };
    const pieces = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const cv = canvas(Math.ceil(s + pad * 2), Math.ceil(s + pad * 2)), q = cv.getContext('2d'); q.translate(pad, pad); q.beginPath(); q.moveTo(0, 0);
      side(q, r ? -hz[r - 1][c] : 0, 0, 0, s, 0); side(q, c < n - 1 ? vt[r][c] : 0, s, 0, 0, s); side(q, r < n - 1 ? hz[r][c] : 0, s, s, -s, 0); side(q, c ? -vt[r][c - 1] : 0, 0, s, 0, -s); q.closePath();
      q.save(); q.clip(); q.drawImage(pic, -c * s, -r * s); q.restore(); q.strokeStyle = 'rgba(255,255,255,.75)'; q.lineWidth = 5; q.stroke(); q.strokeStyle = 'rgba(40,20,70,.65)'; q.lineWidth = 2; q.stroke();
      pieces.push({ cv, hx: ox + c * s, hy: oy + r * s, x: 0, y: 0, on: false });
    }
    const top = oy + T + 40, room = H - top - s - 16;
    pieces.slice().sort(() => Math.random() - 0.5).forEach((p, i, a) => { const cols = Math.min(a.length, Math.max(3, Math.ceil(a.length / 3))), rows = Math.ceil(a.length / cols); p.x = 20 + (i % cols) * (W - 40 - s) / Math.max(1, cols - 1) + (Math.random() - 0.5) * 14; p.y = top + (rows > 1 ? Math.floor(i / cols) / (rows - 1) : 0.4) * Math.max(0, room) + (Math.random() - 0.5) * 10; });
    const cv = canvas(W, H), x = cv.getContext('2d'); cv.className = 'st-pz'; const area = el('div', 'st-area'); area.appendChild(cv); body.appendChild(area);
    let drag = null, dx = 0, dy = 0, pid = null, win = 0, peek = false, t0 = Date.now();
    const draw = () => { x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(ox - 10, oy - 10, T + 20, T + 20); x.globalAlpha = peek || win ? 1 : n < 4 ? 0.24 : 0.12; x.drawImage(pic, ox, oy); x.globalAlpha = 1; x.strokeStyle = '#ff7fb5'; x.lineWidth = 6; x.strokeRect(ox - 8, oy - 8, T + 16, T + 16); if (win) return; pieces.filter(p => p.on).concat(pieces.filter(p => !p.on && p !== drag), drag || []).forEach(p => { if (!p.on) { x.shadowColor = 'rgba(40,20,70,.4)'; x.shadowBlur = p === drag ? 26 : 9; x.shadowOffsetY = p === drag ? 14 : 4; } x.drawImage(p.cv, p.x - pad, p.y - pad); x.shadowColor = 'transparent'; x.shadowBlur = x.shadowOffsetY = 0; }); };
    const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    cv.addEventListener('pointerdown', e => { if (win || drag) return; e.preventDefault(); const [a, b] = pt(e); for (let i = pieces.length - 1; i >= 0; i--) { const p = pieces[i]; if (!p.on && a > p.x - 8 && a < p.x + s + 8 && b > p.y - 8 && b < p.y + s + 8) { drag = p; pid = e.pointerId; dx = a - p.x; dy = b - p.y; pieces.splice(i, 1); pieces.push(p); try { cv.setPointerCapture(pid); } catch (er) { /* ignore */ } snd.sfx.click(); draw(); return; } } });
    cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== pid) return; const [a, b] = pt(e); drag.x = Math.max(-s * 0.4, Math.min(W - s * 0.6, a - dx)); drag.y = Math.max(-s * 0.3, Math.min(H - s * 0.6, b - dy)); draw(); });
    const drop = e => { if (!drag || e.pointerId !== pid) return; const p = drag; drag = null; if (Math.hypot(p.x - p.hx, p.y - p.hy) < s * 0.36) { p.x = p.hx; p.y = p.hy; p.on = true; snd.sfx.coin(); if (pieces.every(q => q.on)) { win = 1; const m = get('puz', {}) || {}; if (key !== undefined) { m[key + '_' + n] = 1; set('puz', m); } reward(n - 1, '🧩 أحسنتي! ' + Math.max(1, Math.round((Date.now() - t0) / 1000)) + ' ثانية'); setTimeout(() => { if (view === 'play' && cv.isConnected) body.appendChild(btn('st-big st-again', '🧩 بازل ثاني', '', puzzles)); }, 900); } } draw(); };
    cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); cv._pz = { pieces, s, W, H };
    const eye = el('button', 'st-eye', '👁️'); eye.type = 'button'; eye.setAttribute('aria-label', 'شوفي الصورة'); const show = v => () => { peek = v; draw(); }; eye.addEventListener('pointerdown', show(true)); ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => eye.addEventListener(k, show(false))); root.querySelector('.st-bar').insertBefore(eye, root.querySelector('.st-stars'));
    const fit = () => { const k = Math.max(0.1, Math.min((area.clientWidth - 16) / W, (area.clientHeight - 16) / H)); cv.style.width = Math.floor(W * k) + 'px'; cv.style.height = Math.floor(H * k) + 'px'; }; fit(); const ro = new ResizeObserver(fit); ro.observe(area); leave = () => { ro.disconnect(); eye.remove(); }; draw();
  }

  /* ─────────── memory cards ─────────── */
  const CARDS = ['👧', '🐪', '🌴', '⛵', '🦋', '🐢', '🐬', '🌙', '🧁', '🌈', '☕', '👑', '🐱', '🍓', '🦄'];
  function memoryMenu() {
    go('mem', 'الذاكرة'); body.appendChild(el('p', 'st-empty', '<span>🃏</span>اقلبي بطاقتين متشابهتين!'));
    [[3, '😊 سهل — ٦ بطاقات'], [6, '😎 وسط — ١٢ بطاقة'], [10, '🔥 صعب — ٢٠ بطاقة']].forEach(([n, t]) => { const best = get('mem_' + n, 0); body.appendChild(btn('st-big', t + (best ? `<small>أفضل: ${best} محاولة</small>` : ''), '', () => memory(n))); });
  }
  function memory(n) {
    go('cards', 'الذاكرة'); const g = el('div', 'st-mem'); g.style.setProperty('--c', n === 3 ? 2 : n === 6 ? 3 : 4); g.style.setProperty('--r', n === 3 ? 3 : n === 6 ? 4 : 5);
    const pickd = CARDS.slice(1).sort(() => Math.random() - 0.5).slice(0, n - 1).concat('👧'), deck = pickd.concat(pickd).sort(() => Math.random() - 0.5);
    let up = [], tries = 0, left = n, busy = false; const info = el('p', 'st-note', 'المحاولات: 0');
    deck.forEach(e => { const b = el('button', 'st-mc', `<i></i><b>${e === '👧' ? `<img src="${K.face('world')}" alt="ميّا وملاك">` : e}</b>`); b.type = 'button'; b.dataset.e = e; b.setAttribute('aria-label', 'بطاقة');
      b.addEventListener('click', () => { if (busy || b.classList.contains('up')) return; b.classList.add('up'); snd.sfx.click(); up.push(b); if (up.length < 2) return; tries++; info.textContent = 'المحاولات: ' + tries; const [p, q] = up; up = [];
        if (p.dataset.e === q.dataset.e) { left--; setTimeout(() => { p.classList.add('ok'); q.classList.add('ok'); snd.sfx.gold(); }, 250); if (!left) { const best = get('mem_' + n, 0); if (!best || tries < best) set('mem_' + n, tries); setTimeout(() => { if (!g.isConnected) return; reward(n === 3 ? 1 : n === 6 ? 2 : 3, '🃏 ذاكرة قوية!'); body.appendChild(btn('st-big', '🔄 مرة ثانية', '', () => memory(n))); }, 700); } }
        else { busy = true; setTimeout(() => { p.classList.remove('up'); q.classList.remove('up'); busy = false; }, 850); } });
      g.appendChild(b); }); body.append(info, g);
  }

  /* the poster in the menus */
  K.world = (c, s, dt) => {
    const { W: w, H: h } = s, t = s.t, u = h / 340, small = w < 420; garden(c, w, h, t);
    const cx = w * 0.27, k = 1.08 * u;
    girl(c, 'malak', cx + 74 * u, h * 0.86 + Math.sin(t * 2 + 1) * 3 * u, k * 0.96, VIO, 'brush'); girl(c, 'mayya', cx - 58 * u, h * 0.89 + Math.sin(t * 2) * 3 * u, k, PINK, 'pencil');
    [['#ffd54f', 0.55, 0.3, 1], ['#ff9ed0', 0.9, 0.5, 2], ['#7cdcff', 0.7, 0.66, 3]].forEach(([col, a, b, p]) => fly(c, w * a + Math.sin(t * 0.8 + p) * 26 * u, h * b + Math.cos(t * 1.1 + p) * 12 * u, u * 0.95, col, 0.55 + 0.45 * Math.abs(Math.sin(t * 7 + p)))); void small; void dt;
  };
  K.worldReady();
  window.Studio = { open, close, _t: { PAGES, PICS, editor, puzzle, memory, gallery, home, reward } };
})();
