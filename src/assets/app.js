/* ═══════════════════════════════════════════════
   SalimTrx — public site renderer
   Content comes from Supabase (edited in admin.html),
   with content.json as the fallback.
   ═══════════════════════════════════════════════ */
(function () {
  const S = window.SalimShared;
  const { esc, safeUrl, nl2br } = S;
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LAYOUTS = ['tiles', 'posters', 'people', 'list', 'timeline', 'feature', 'links'];
  let current = null;
  let ageTimer = null;
  let spy = null;

  /* ── Theme ───────────────────────────── */
  function syncThemeIcon() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('themeIconMoon').hidden = dark;
    $('themeIconSun').hidden = !dark;
  }
  $('themeBtn').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('salimtrx:theme', next); } catch (e) {}
    syncThemeIcon();
  });
  syncThemeIcon();
  $('year').textContent = new Date().getFullYear();

  /* ── Helpers ─────────────────────────── */
  function normalize(c) {
    c = c && typeof c === 'object' ? c : {};
    c.settings = Object.assign({ showArcade: true, showVisits: true }, c.settings || {});
    c.profile = c.profile || {};
    c.sections = Array.isArray(c.sections) ? c.sections : [];
    c.sections.forEach((s, i) => {
      s.id = s.id || ('section-' + i);
      s.items = Array.isArray(s.items) ? s.items : [];
      if (!LAYOUTS.includes(s.layout)) s.layout = 'tiles';
    });
    return c;
  }
  function isShown(s) { return s.visible !== false && s.items.length > 0; }
  function domId(s) { return 'sec-' + String(s.id).replace(/[^a-zA-Z0-9_-]/g, '') ; }

  /* Bundled pictures have small WebP copies; uploaded ones are used as they are */
  function pic(src) {
    return safeUrl(src).replace(/^(pic\/[\w-]+)\.(?:png|jpe?g)$/i, '$1.webp');
  }

  function img(src, alt, cls) {
    const u = pic(src);
    if (!u) return '';
    return `<img src="${esc(u)}" alt="${esc(alt || '')}" loading="lazy" decoding="async"${cls ? ` class="${cls}"` : ''} data-fallback />`;
  }
  function stars(r) {
    const n = Math.max(0, Math.min(5, parseInt(r, 10) || 0));
    if (!n) return '';
    return `<div class="stars" aria-label="${n} من 5">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></div>`;
  }
  function fmtDate(d) {
    if (!d) return '';
    const dt = new Date(d.length <= 10 ? d + 'T00:00:00' : d);
    if (isNaN(dt)) return esc(d);
    return dt.toLocaleDateString('ar-OM-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function yearsWord(n) {
    if (n === 1) return 'سنة';
    if (n === 2) return 'سنتين';
    if (n >= 3 && n <= 10) return n + ' سنوات';
    return n + ' سنة';
  }
  function ageParts(birth) {
    const now = new Date();
    let years = now.getFullYear() - birth.getFullYear();
    let last = new Date(birth); last.setFullYear(birth.getFullYear() + years);
    if (last > now) { years--; last = new Date(birth); last.setFullYear(birth.getFullYear() + years); }
    const days = Math.floor((now - last) / 86400000);
    return { years, days, now };
  }

  // Broken image → show an emoji tile instead of a broken icon
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.hasAttribute('data-fallback')) {
      const span = document.createElement('span');
      span.className = 'emoji';
      span.textContent = t.dataset.emoji || '🖼️';
      t.replaceWith(span);
    }
  }, true);

  /* ── Hero + player card ──────────────── */
  function renderHero(p, c) {
    $('heroPill').textContent = [p.name, p.location].filter(Boolean).join('، ');
    const words = String(p.handle || 'SALIM TRX').trim().split(/\s+/);
    $('heroHandle').innerHTML = words.map((w) => `<span class="line">${esc(w)}</span>`).join('');
    $('heroHandle').setAttribute('aria-label', words.join(' '));
    $('heroTagline').textContent = p.tagline || '';
    $('heroBio').innerHTML = nl2br(p.bio || '');
    $('heroPlay').hidden = $('quickPlay').hidden = !c.settings.showArcade;

    const card = p.card || {};
    const st = Array.isArray(card.stats) ? card.stats.slice(0, 6) : [];
    let age = '';
    if (p.birthdate) {
      const b = new Date(p.birthdate + 'T00:00:00');
      if (!isNaN(b)) age = ageParts(b).years;
    }
    $('playerCard').innerHTML = `
      <div class="pc-top">
        <div class="pc-rating">${esc(card.rating != null ? card.rating : '')}</div>
        <div class="pc-pos">${esc(card.position || '')}</div>
        <div class="pc-flag" aria-hidden="true">🇴🇲</div>
        ${card.club ? `<div class="pc-club">${esc(card.club)}</div>` : ''}
      </div>
      ${age !== '' ? `<div class="pc-age">AGE ${esc(age)}</div>` : ''}
      ${img(p.avatar, '', 'pc-avatar')}
      <div class="pc-bottom">
        <div class="pc-name">${esc(p.handle || '')}</div>
        <div class="pc-stats">${st.map((s) => `<div class="pc-stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>
      </div>`;
    $('playerCard').setAttribute('aria-label', `بطاقة لاعب: ${p.handle || ''}، تقييم ${card.rating || ''}، مركز ${card.position || ''}`);
  }

  function startAge(p) {
    clearInterval(ageTimer);
    const wrap = $('ageTicker');
    if (!p.birthdate) { wrap.hidden = true; return; }
    const birth = new Date(p.birthdate + 'T00:00:00');
    if (isNaN(birth)) { wrap.hidden = true; return; }
    wrap.hidden = false;
    const tick = () => {
      const a = ageParts(birth);
      $('ageText').textContent = `${yearsWord(a.years)} و ${a.days} يوم و`;
      const n = a.now;
      $('ageClock').textContent = [n.getHours(), n.getMinutes(), n.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':');
    };
    tick();
    ageTimer = setInterval(tick, 1000);
  }

  function initTilt() {
    const card = $('playerCard');
    const wrap = card.parentElement;
    if (reduceMotion || !window.matchMedia('(pointer: fine)').matches || wrap._tilt) return;
    wrap._tilt = true;
    wrap.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--tilt-y', (x * 10).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-x', (-y * 10).toFixed(2) + 'deg');
    });
    wrap.addEventListener('pointerleave', () => {
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--tilt-x', '0deg');
    });
  }

  /* ── About ───────────────────────────── */
  function renderAbout(p, c) {
    const photo = pic(p.photo || p.avatar);
    $('aboutPhoto').hidden = !photo;
    if (photo) $('aboutPhoto').src = photo;
    $('aboutName').textContent = p.name || '';
    $('aboutNicks').innerHTML = (p.nicknames || []).map((n, i) => `<span class="chip ${i === 0 ? 'chip-accent' : 'chip-gold'}">${esc(n)}</span>`).join('');
    $('aboutBio').innerHTML = nl2br(p.bio || '');
    $('aboutTags').innerHTML = (p.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join('');
    $('aboutGoalsWrap').hidden = !(p.goals || []).length;
    $('aboutGoals').innerHTML = (p.goals || []).map((t) => `<span class="chip chip-accent">${esc(t)}</span>`).join('');
    $('aboutDevicesWrap').hidden = !(p.devices || []).length;
    $('aboutDevices').innerHTML = (p.devices || []).map((d) => `<span class="device">${img(d.image, '')}${esc(d.name)}</span>`).join('');

    const facts = [];
    if (p.birthdate) {
      const b = new Date(p.birthdate + 'T00:00:00');
      if (!isNaN(b)) facts.push(['العمر', yearsWord(ageParts(b).years)]);
    }
    const count = (id) => { const s = c.sections.find((x) => x.id === id && isShown(x)); return s ? s.items.length : 0; };
    if (count('games')) facts.push(['لعبة مفضلة', count('games')]);
    if (count('pets')) facts.push(['حيوان أليف', count('pets')]);
    if (count('achievements')) facts.push(['إنجاز', count('achievements')]);
    else if (count('movies')) facts.push(['فيلم مفضل', count('movies')]);
    $('aboutFacts').hidden = !facts.length;
    $('aboutFacts').innerHTML = facts.map(([k, v]) => `<div class="fact"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  }

  /* ── Section layouts ─────────────────── */
  function itemTag(it, cls, idx, sid, allowDialog) {
    const link = safeUrl(it.link);
    if (allowDialog && it.description) {
      return { open: `<button type="button" class="${cls}" data-item="${esc(sid)}:${idx}">`, close: '</button>' };
    }
    if (link) {
      const ext = /^https?:/i.test(link);
      return { open: `<a class="${cls}" href="${esc(link)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>`, close: '</a>' };
    }
    return { open: `<div class="${cls}">`, close: '</div>' };
  }
  function media(it, alt) {
    const u = pic(it.image);
    if (u) return `<img src="${esc(u)}" alt="${esc(alt || '')}" loading="lazy" decoding="async" data-fallback data-emoji="${esc(it.emoji || '🖼️')}" />`;
    return `<span class="emoji" aria-hidden="true">${esc(it.emoji || '✨')}</span>`;
  }

  const R = {
    tiles(s) {
      return `<div class="tiles">${s.items.map((it, i) => {
        const t = itemTag(it, 'tile', i, s.id, true);
        const rk = s.ranked ? `<span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">#${i + 1}</span>` : '';
        return `${t.open}${rk}<div class="tile-media">${media(it, it.title)}</div>
          <div class="tile-text"><div class="tile-title">${esc(it.title)}</div>
          ${it.subtitle ? `<div class="tile-sub">${esc(it.subtitle)}</div>` : ''}${stars(it.rating)}</div>
          ${it.description ? '<span class="tile-more">اعرف أكثر</span>' : ''}${t.close}`;
      }).join('')}</div>`;
    },
    posters(s) {
      return `<div class="posters">${s.items.map((it, i) => {
        const t = itemTag(it, 'poster', i, s.id, true);
        return `${t.open}<div class="poster-media">${media(it, it.title)}${s.ranked ? `<span class="poster-num" aria-hidden="true">${i + 1}</span>` : ''}</div>
          <div class="poster-title">${esc(it.title)}</div>${it.subtitle ? `<div class="poster-sub">${esc(it.subtitle)}</div>` : ''}${t.close}`;
      }).join('')}</div>`;
    },
    people(s) {
      return `<div class="people">${s.items.map((it, i) => {
        const long = (it.description || '').length > 90;
        const t = itemTag(it, 'person', i, s.id, long);
        return `${t.open}<div class="person-media">${media(it, it.title)}</div>
          <div class="person-text"><div class="person-title">${esc(it.title)}</div>
          ${it.subtitle ? `<div class="person-sub">${esc(it.subtitle)}</div>` : ''}${stars(it.rating)}
          ${it.description && !long ? `<p class="person-desc">${nl2br(it.description)}</p>` : ''}</div>${t.close}`;
      }).join('')}</div>`;
    },
    list(s) {
      return `<div class="list">${s.items.map((it, i) => {
        const t = itemTag(it, 'row', i, s.id, false);
        return `${t.open}<div class="row-icon">${media(it, '')}</div><div><div class="row-title">${esc(it.title)}</div>
          ${it.subtitle ? `<div class="tile-sub">${esc(it.subtitle)}</div>` : ''}
          ${it.description ? `<p class="row-desc">${nl2br(it.description)}</p>` : ''}</div>${t.close}`;
      }).join('')}</div>`;
    },
    timeline(s) {
      const items = s.items.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      return `<ol class="timeline">${items.map((it) => {
        const link = safeUrl(it.link);
        return `<li class="tl-item"><span class="tl-dot" aria-hidden="true">${esc(it.emoji || '🏆')}</span>
          <div class="tl-card">${it.date ? `<div class="tl-date">${fmtDate(it.date)}</div>` : ''}
          <div class="tl-title">${esc(it.title)}</div>${it.subtitle ? `<div class="tl-sub">${esc(it.subtitle)}</div>` : ''}
          ${it.description ? `<p class="tl-desc">${nl2br(it.description)}</p>` : ''}
          ${safeUrl(it.image) ? img(it.image, it.title, 'tl-img') : ''}
          ${link ? `<a class="tl-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">شوف أكثر</a>` : ''}</div></li>`;
      }).join('')}</ol>`;
    },
    feature(s) {
      const [main, ...rest] = s.items;
      const head = main.image
        ? img(main.image, '')
        : `<span class="emoji" aria-hidden="true">${esc(main.emoji || '⭐')}</span>`;
      const link = safeUrl(main.link);
      return `<div class="feature"><article class="feature-card">
          <div class="feature-head">${head}<div><div class="feature-name">${esc(main.emoji && main.image ? main.title + ' ' + main.emoji : main.title)}</div>
          ${main.subtitle ? `<div class="feature-sub">${esc(main.subtitle)}</div>` : ''}</div></div>
          ${main.description ? `<blockquote class="feature-quote">«${nl2br(main.description)}»</blockquote>` : ''}
          ${link ? `<a class="btn btn-ghost btn-sm" style="margin-top:18px" href="${esc(link)}" target="_blank" rel="noopener noreferrer">شوف أكثر</a>` : ''}
        </article>
        ${rest.length ? `<ul class="facts-list">${rest.map((it) => `<li><span class="emoji" aria-hidden="true">${esc(it.emoji || '✦')}</span><span>${esc(it.title)}${it.description ? `<br><span class="tile-sub">${nl2br(it.description)}</span>` : ''}</span></li>`).join('')}</ul>` : ''}
      </div>`;
    },
    links(s) {
      const ig = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.6" cy="6.4" r="1" fill="currentColor" stroke="none"/></svg>';
      return `<div class="links">${s.items.map((it) => {
        const link = safeUrl(it.link);
        const isIg = /instagram\.com/i.test(link);
        const icon = isIg ? `<span class="ig-icon">${ig}</span>` : `<span class="sec-icon">${it.image ? img(it.image, '') : esc(it.emoji || '🔗')}</span>`;
        return `<article class="link-card"><div class="link-top">${icon}<div>
            <div class="link-handle">${esc(it.title)}</div>${it.subtitle ? `<span class="chip ${isIg ? 'chip-gold' : ''}" style="margin-top:4px">${esc(it.subtitle)}</span>` : ''}</div></div>
          ${it.description ? `<p class="link-desc">${nl2br(it.description)}</p>` : ''}
          ${link ? `<a class="btn btn-primary btn-sm" href="${esc(link)}" target="_blank" rel="noopener noreferrer">افتح الحساب</a>` : ''}
        </article>`;
      }).join('')}</div>`;
    }
  };

  function renderSections(c) {
    const html = c.sections.filter(isShown).map((s) => `
      <section class="section" id="${domId(s)}" aria-labelledby="${domId(s)}-t">
        <div class="container">
          <div class="sec-head">
            <span class="sec-icon" aria-hidden="true">${esc(s.icon || '✨')}</span>
            <div><h2 id="${domId(s)}-t">${esc(s.title)}</h2>${s.subtitle ? `<p>${esc(s.subtitle)}</p>` : ''}</div>
          </div>
          ${(R[s.layout] || R.tiles)(s)}
        </div>
      </section>`).join('');
    $('sections').innerHTML = html;
  }

  function renderNav(c) {
    const links = [];
    if (c.settings.showArcade) links.push(['arcade', '🎮', 'العب الألعاب']);
    links.push(['about', '👦', 'عن سالم']);
    c.sections.filter(isShown).forEach((s) => links.push([domId(s), s.icon || '✨', s.title]));
    $('sectionNav').innerHTML = links.map(([id, ic, t]) =>
      `<a class="nav-chip" href="#${id}" data-spy="${id}"><span aria-hidden="true">${esc(ic)}</span>${esc(t)}</a>`).join('');
    $('arcade').hidden = !c.settings.showArcade;

    if (spy) spy.disconnect();
    const chips = {};
    $('sectionNav').querySelectorAll('[data-spy]').forEach((a) => { chips[a.dataset.spy] = a; });
    spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        Object.values(chips).forEach((a) => a.classList.remove('is-active'));
        const a = chips[en.target.id];
        if (a) {
          a.classList.add('is-active');
          const bar = $('sectionNav');
          const ar = a.getBoundingClientRect(), br = bar.getBoundingClientRect();
          if (ar.left < br.left || ar.right > br.right) bar.scrollBy({ left: ar.left - br.left - 24, behavior: reduceMotion ? 'auto' : 'smooth' });
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    Object.keys(chips).forEach((id) => { const el = $(id); if (el) spy.observe(el); });
  }

  /* ── Item dialog ─────────────────────── */
  const dlg = $('itemDialog');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-item]');
    if (!b || !current) return;
    const [sid, idx] = b.dataset.item.split(':');
    const s = current.sections.find((x) => String(x.id) === sid);
    const it = s && s.items[+idx];
    if (!it) return;
    $('dlgMedia').innerHTML = media(it, it.title);
    $('dlgTitle').textContent = [it.emoji && it.image ? it.emoji : '', it.title].filter(Boolean).join(' ');
    $('dlgSub').textContent = it.subtitle || '';
    $('dlgDesc').innerHTML = nl2br(it.description || '');
    const link = safeUrl(it.link);
    $('dlgActions').innerHTML = link ? `<a class="btn btn-primary btn-sm" href="${esc(link)}" target="_blank" rel="noopener noreferrer">اعرف أكثر</a>` : '';
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  });
  $('dlgClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  /* ── Render all ──────────────────────── */
  function render(raw) {
    const c = normalize(JSON.parse(JSON.stringify(raw)));
    current = c;
    const p = c.profile;
    document.title = (p.handle || 'SalimTrx').replace(/\s+/g, '') === 'SALIMTRX' ? 'SalimTrx' : (p.handle || 'SalimTrx');
    renderHero(p, c);
    startAge(p);
    renderAbout(p, c);
    renderSections(c);
    renderNav(c);
    initTilt();
    document.body.classList.remove('loading');
    window.dispatchEvent(new CustomEvent('salim:content', { detail: c }));
  }

  /* ── Visits ──────────────────────────── */
  async function loadVisits(c) {
    if (!c.settings.showVisits) { $('visits').hidden = true; return; }
    try {
      let n;
      let seen = false;
      try { seen = sessionStorage.getItem('salimtrx:seen') === '1'; } catch (e) {}
      if (!seen) {
        n = await S.withTimeout(S.rpc('salim_hit_visit'), 5000);
        try { sessionStorage.setItem('salimtrx:seen', '1'); } catch (e) {}
      } else {
        const rows = await S.withTimeout(S.rest('salim_stats?key=eq.visits&select=value'), 5000);
        n = rows && rows[0] ? rows[0].value : null;
      }
      if (n == null) return;
      $('visitsNum').textContent = Number(n).toLocaleString('en');
      $('visits').hidden = false;
    } catch (e) { /* offline: keep hidden */ }
  }

  /* ── Boot ────────────────────────────── */
  async function boot() {
    const cached = S.readCache();
    let shown = null;
    if (cached) { render(cached); shown = cached; }
    let next = null;
    try {
      const remote = await S.fetchRemoteContent(4500);
      if (remote) { next = remote.data; S.writeCache(next); }
      else { next = await S.fetchDefaultContent(); try { localStorage.removeItem('salimtrx:content'); } catch (e) {} }
    } catch (e) {
      if (!shown) { try { next = await S.fetchDefaultContent(); } catch (e2) {} }
    }
    if (next && JSON.stringify(next) !== JSON.stringify(shown)) render(next);
    if (current) loadVisits(current);
  }
  boot();
})();
