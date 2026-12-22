/* The front page around the 3D island: the dock of faces, the place card, the pet hunt,
   the passport and the dive. The island itself is assets/island.js (source: island/). */
(function () {
  const $ = id => document.getElementById(id), KIT = Arcade.kit, Store = KIT.Store, snd = Arcade.sound;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ORDER = ['fruits', 'race', 'fort', 'space', 'robot', 'dodge', 'world'];
  const COLORS = { fruits: '#f59e0b', race: '#ff5fa2', fort: '#3b82f6', space: '#7c6bff', robot: '#17b6d4', dodge: '#12b981', world: '#f472b6' };
  const INKS = { fruits: '#a14f00', race: '#b3125f', fort: '#1d4ed8', space: '#4c35c9', robot: '#0b6f83', dodge: '#087a53', world: '#a8257a' };
  const esc = window.SalimShared.esc, root = document.documentElement, isle = $('top'), stage = $('isle');
  const card = id => document.querySelector('.game-card[data-game="' + id + '"]'), txt = (id, q) => card(id).querySelector(q).textContent.trim();
  const INFO = {}; ORDER.forEach(id => { INFO[id] = { ar: txt(id, '.game-title b'), d: txt(id, '.game-desc') }; });
  const face = id => KIT.face(id);
  const starsOf = id => { const v = id === 'world' ? Store.get('world_stars', 0) | 0 : Store.get('best_' + id, 0), t = id === 'world' ? [1, 10, 25] : Arcade.games[id].stars; return t.filter(s => v >= s).length; };
  const starRow = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  let world = null, sel = null;

  /* ── dock and place card ── */
  const dock = $('dock');
  dock.innerHTML = ORDER.map(id => `<button type="button" class="dk g-${id}" data-place="${id}" style="--c:${COLORS[id]}" aria-pressed="false" aria-label="${esc(INFO[id].ar)}"><img src="${face(id)}" alt="" draggable="false" /></button>`).join('');
  dock.addEventListener('click', e => { const b = e.target.closest('[data-place]'); if (b) go(b.dataset.place); });
  function go(id) {
    snd.ensure(); snd.sfx.click();
    if (sel === id) { play(id); return; }   // a second tap goes straight in
    if (world) world.select(id); else show(id);
  }
  function show(id) {
    sel = id; isle.classList.toggle('at-place', !!id);
    dock.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.place === id)));
    const slot = $('isleSlot');
    if (!id) slot.innerHTML = `<div class="isle-hint">${world ? 'اضغط على أي مكان في الجزيرة، ولفّها بإصبعك' : 'اختار لعبتك من أصحاب سالم'}</div>`;
    else {
      const n = starsOf(id);
      slot.innerHTML = `<div class="isle-card" style="--c:${COLORS[id]}"><h2>${esc(INFO[id].ar)}<span class="isle-stars" role="img" aria-label="${n} من 3 نجوم">${[0, 1, 2].map(i => `<span class="${i < n ? 'on' : ''}">★</span>`).join('')}</span></h2><p>${esc(INFO[id].d)}</p><button type="button" class="isle-go">${id === 'world' ? 'ادخل' : 'العب'}</button></div>`;
      slot.querySelector('.isle-go').addEventListener('click', () => play(id));
    }
    fit();
  }
  function fit() { if (world) world.insets(sel ? 70 : $('isleTitle').getBoundingClientRect().bottom - isle.getBoundingClientRect().top + (innerWidth > 900 ? 46 : 14), $('isleFoot').offsetHeight + (sel ? 6 : -14)); }
  function play(id) { if (world) world.dive(); window.openGame(id); }

  /* ── the lens that closes and opens again ── */
  window.irisTo = (id, then) => {
    if (calm || !CSS.registerProperty || document.hidden) { then(); return; }
    const d = document.createElement('div'), w = innerWidth, h = innerHeight, R = Math.hypot(w, h) * .62; d.className = 'iris'; d.style.cssText = `--x:${w / 2}px;--y:${h * .45}px;--c:${INKS[id] || '#14123f'}`; document.body.appendChild(d);
    const close = d.animate([{ '--iris': R + 'px' }, { '--iris': '0px' }], { duration: 380, easing: 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' });
    let done = false; const mid = () => { if (done) return; done = true; try { then(); } finally { const o = d.animate([{ '--iris': '0px' }, { '--iris': R + 'px' }], { duration: 420, delay: 60, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'both' }); o.onfinish = () => d.remove(); setTimeout(() => d.remove(), 900); } };
    close.onfinish = mid; setTimeout(mid, 600);
  };

  /* ── pets ── */
  const PETS = { Toast: 'تحت النخيل، بين مخبز سالم والورشة', Muffin: 'ينتظر الخبز عند مخبز سالم', Mango: 'واقف فوق قوس قزح', Flame: 'ينط في البحر قريب من منحدر نُمير', Sushi: 'فوق منحدر السكيت', Mocha: 'على سطح ورشة مرام وشيخة', Cake: 'جنب صاروخ خالد', Oreo: 'على جدار قلعة آدم' };
  const names = Object.keys(PETS), petPic = n => 'pic/' + n.toLowerCase() + '.webp', found = () => (Store.get('pets', []) || []).filter(n => PETS[n]);
  const petCount = () => { $('petNum').textContent = found().length + '/' + names.length; };
  let popT = 0;
  function pop(html, ms) { document.querySelectorAll('.pet-pop').forEach(p => p.remove()); const d = document.createElement('div'); d.className = 'pet-pop'; d.setAttribute('role', 'status'); d.innerHTML = html; document.body.appendChild(d); clearTimeout(popT); popT = setTimeout(() => d.remove(), ms); }
  function onPet(n, fresh) {
    snd.ensure(); if (!fresh) { snd.sfx.click(); return; }
    const l = found(); if (!l.includes(n)) l.push(n); Store.set('pets', l); petCount(); snd.sfx.record(); const b = $('petBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
    const all = l.length === names.length;
    pop(`<img src="${petPic(n)}" alt="" /><b>لقيت <bdi>${n}</bdi>!</b><span>${all ? 'لقيتهم كلهم!' : 'باقي ' + (names.length - l.length)}</span>`, 1900);
    if (all) setTimeout(() => { if (world) { world.select(null); world.gold(); world.fireworks(9); } snd.sfx.levelup(); pop('<b>بطل الجزيرة!</b><span>لقيت كل حيوانات سالم، وصارت سيارته ذهبية</span>', 4200); }, 2000);
    passport();
  }
  const petDlg = $('petDialog');
  $('petBtn').addEventListener('click', () => {
    const l = found(); $('petGrid').innerHTML = names.map(n => `<button type="button" class="${l.includes(n) ? '' : 'hid'}" data-pet="${n}"><img src="${petPic(n)}" alt="" />${l.includes(n) ? `<bdi>${n}</bdi>` : '؟'}</button>`).join('');
    $('petHint').textContent = l.length === names.length ? 'لقيتهم كلهم! سيارة سالم الذهبية تلف الجزيرة.' : 'اضغط على أي حيوان مخفي عشان تعرف وين يختبي.'; petDlg.showModal();
  });
  $('petGrid').addEventListener('click', e => { const b = e.target.closest('[data-pet]'); if (b) $('petHint').textContent = b.classList.contains('hid') ? PETS[b.dataset.pet] : 'لقيته! ' + PETS[b.dataset.pet]; });
  petDlg.addEventListener('click', e => { if (e.target === petDlg || e.target.closest('.dlg-close')) petDlg.close(); });

  /* ── passport ── */
  const RANKS = [[21, 'أسطورة عُمان'], [16, 'قبطان الجزيرة'], [10, 'بطل الجزيرة'], [5, 'مغامر'], [1, 'مستكشف'], [0, 'زائر جديد']];
  const total = () => ORDER.reduce((n, id) => n + starsOf(id), 0), rank = () => RANKS.find(r => total() >= r[0])[1];
  const who = () => { const n = String(Arcade.playerName() || '').trim(); return n && n !== 'لاعب' ? n : ''; };
  let before = null;
  function passport() {
    const now = {}, l = found(); ORDER.forEach(id => { now[id] = starsOf(id); });
    $('passId').innerHTML = `<h3>جواز المغامرات</h3><div class="pass-who"><span><img src="${face('fruits')}" alt="" /></span><dl><div><dt>الاسم</dt><dd>${esc(who() || 'اكتب اسمك لما تلعب')}</dd></div><div><dt>اللقب</dt><dd>${rank()}</dd></div><div><dt>النجوم</dt><dd>${total()} من 21</dd></div></dl></div><div class="pass-pets" role="img" aria-label="لقيت ${l.length} من ${names.length} حيوانات">${names.map(n => l.includes(n) ? `<img src="${petPic(n)}" alt="" loading="lazy" />` : '<i></i>').join('')}</div><button type="button" class="btn btn-primary btn-sm pass-save">احفظ الجواز صورة</button>`;
    $('passId').querySelector('.pass-save').addEventListener('click', savePass);
    $('passStamps').innerHTML = ORDER.map((id, i) => `<button type="button" class="stamp${now[id] ? ' got' : ''}${before && now[id] > before[id] ? ' new' : ''}" data-stamp="${id}" style="--s:${INKS[id]};--r:${[-9, 6, -4, 11, -7, 8, -5][i]}deg" aria-label="${esc(INFO[id].ar)}، ${now[id]} من 3 نجوم"><span><img src="${face(id)}" alt="" /></span>${esc(INFO[id].ar)}<small>${starRow(now[id])}</small></button>`).join('');
    before = now; if (sel) { const s = $('isleSlot').querySelectorAll('.isle-stars span'); s.forEach((q, i) => q.classList.toggle('on', i < now[sel])); }
  }
  $('passStamps').addEventListener('click', e => { const b = e.target.closest('[data-stamp]'); if (b) window.openGame(b.dataset.stamp); });
  async function savePass() {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; }), c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = 1080, H = c.height = 1350, l = found();
    const F = await Promise.all(ORDER.map(id => load(face(id)))), P = await Promise.all(l.map(n => load(petPic(n)))); await document.fonts.load('80px Lalezar', 'جواز').catch(() => {});
    const T = (s, a, b, z, col) => { x.font = z + 'px Lalezar, sans-serif'; x.fillStyle = col; x.fillText(s, a, b); }, disc = (im, a, b, r) => { x.save(); x.beginPath(); x.arc(a, b, r, 0, 7); x.clip(); x.fillStyle = '#cfe9f6'; x.fill(); if (im) { const k = 2 * r / Math.min(im.width, im.height); x.drawImage(im, a - im.width * k / 2, b - r, im.width * k, im.height * k); } x.restore(); };
    x.fillStyle = '#7a1024'; x.fillRect(0, 0, W, H); x.fillStyle = '#fbf3dc'; x.beginPath(); x.roundRect(36, 36, W - 72, H - 72, 40); x.fill(); x.textAlign = 'center'; x.direction = 'rtl';
    T('جواز المغامرات', W / 2, 165, 104, '#7a1024'); T(who() || 'صديق سالم', W / 2, 265, 72, '#2b1a10'); T(rank() + '، ' + total() + ' من 21 نجمة', W / 2, 335, 46, '#765b41');
    ORDER.forEach((id, i) => { const row = i < 4 ? 0 : 1, a = W / 2 + (row ? (5 - i) * 300 : (1.5 - i) * 238), b = 490 + row * 320, n = starsOf(id); x.save(); x.translate(a, b); if (n) { x.rotate([-9, 6, -4, 11, -7, 8, -5][i] * Math.PI / 180); disc(F[i], 0, 0, 82); x.strokeStyle = INKS[id]; x.lineWidth = 8; x.beginPath(); x.arc(0, 0, 90, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 100, 0, 7); x.stroke(); } else { x.globalAlpha = .3; disc(F[i], 0, 0, 78); x.globalAlpha = 1; x.strokeStyle = '#c4ac7c'; x.lineWidth = 4; x.setLineDash([12, 10]); x.beginPath(); x.arc(0, 0, 90, 0, 7); x.stroke(); } x.restore(); T(INFO[id].ar, a, b + 142, 32, n ? INKS[id] : '#765b41'); x.font = '34px sans-serif'; x.fillText(starRow(n), a, b + 182); });
    names.forEach((n, i) => { const a = W - 145 - i * 113, k = l.indexOf(n); if (k >= 0) disc(P[k], a, 1130, 46); x.strokeStyle = k >= 0 ? '#7a1024' : '#c4ac7c'; x.lineWidth = 5; x.setLineDash(k >= 0 ? [] : [10, 9]); x.beginPath(); x.arc(a, 1130, 48, 0, 7); x.stroke(); }); x.setLineDash([]);
    T('جزيرة سالم', W / 2, 1265, 54, '#7a1024');
    c.toBlob(async b => { const f = new File([b], 'salim-passport.png', { type: 'image/png' }); if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
  }
  window.addEventListener('salim:progress', passport);

  /* ── the island ── */
  function start() {
    let ok = false;
    try { world = window.SalimIsland && SalimIsland.mount(stage, { still: calm, night: root.dataset.theme === 'dark', colors: COLORS, faces: Object.fromEntries(ORDER.map(id => [id, face(id)])), found: found(), gold: found().length === names.length, onPick: id => { if (sel !== id) go(id); else play(id); }, onSelect: show, onPet, onLeave: true }); ok = !!world; } catch (e) { console.warn('island', e); world = null; }
    if (!ok) { fallback(); return; }
    window.salimIsland = world; show(null); requestAnimationFrame(() => requestAnimationFrame(() => stage.querySelector('canvas').classList.add('on')));
    new MutationObserver(() => world.night(root.dataset.theme === 'dark')).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    const busy = () => { const b = document.body.classList.contains('no-scroll') || document.body.classList.contains('game-running'); world.hold(b); if (!b) world.back(); }; new MutationObserver(busy).observe(document.body, { attributes: true, attributeFilter: ['class'] }); busy();
    new ResizeObserver(fit).observe($('isleFoot'));
  }
  function fallback() { stage.textContent = ''; stage.style.backgroundImage = 'url(pic/island.webp)'; $('petBtn').hidden = true; show(null); }
  const s = document.createElement('script'); s.src = 'assets/island.js?v=1'; s.onload = start; s.onerror = fallback;
  const load = () => document.body.appendChild(s); if (document.readyState === 'complete') load(); else window.addEventListener('load', load);

  /* ── the dive: a submarine follows the scroll ── */
  const line = $('diveLine'); let tick = 0;
  addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; const top = isle.offsetHeight, h = root.scrollHeight - innerHeight - top; line.style.setProperty('--dive', Math.max(0, Math.min(1, (scrollY - top) / h)).toFixed(4)); }); }, { passive: true });
  window.addEventListener('salim:content', e => { if (!e.detail.settings.showArcade) isle.classList.add('no-arcade'); });
  petCount(); show(null); passport();
})();
