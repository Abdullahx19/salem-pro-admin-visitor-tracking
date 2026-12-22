/* SalimTrx — shared config + helpers (used by the site and the admin panel) */
(function () {
  const SB_URL = 'https://nnephlqlztgwoivoenbh.supabase.co';
  const SB_KEY = 'sb_publishable_rio673hmH51fqLKk9blFlQ_A4j_Rehs';
  const CACHE_KEY = 'salimtrx:content';

  function headers(extra) {
    return Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, extra || {});
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))
    ]);
  }

  async function rest(path, opts) {
    const res = await fetch(SB_URL + '/rest/v1/' + path, Object.assign({ headers: headers() }, opts || {}));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  function rpc(name, args) {
    return rest('rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) });
  }

  /* Content: Supabase first, then the bundled default file */
  async function fetchRemoteContent(ms) {
    const rows = await withTimeout(rest('salim_content?id=eq.main&select=data,updated_at'), ms || 4000);
    if (Array.isArray(rows) && rows[0] && rows[0].data) return { data: rows[0].data, updatedAt: rows[0].updated_at };
    return null;
  }
  async function fetchDefaultContent() {
    const res = await fetch('content.json', { cache: 'no-cache' });
    return res.json();
  }
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
  }

  async function uploadImage(pin, file) {
    const fd = new FormData();
    fd.append('pin', pin);
    fd.append('file', file);
    const res = await fetch(SB_URL + '/functions/v1/salim-upload', {
      method: 'POST',
      headers: { apikey: SB_KEY },
      body: fd
    });
    let body = null;
    try { body = await res.json(); } catch (e) {}
    return body || { ok: false, error: 'server' };
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* Allow only http(s) links and relative paths */
  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';
    if (s.startsWith('//')) return '';
    return s;
  }

  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

  window.SalimShared = {
    SB_URL, SB_KEY, rest, rpc, withTimeout,
    fetchRemoteContent, fetchDefaultContent, readCache, writeCache, uploadImage,
    esc, safeUrl, nl2br
  };
})();
