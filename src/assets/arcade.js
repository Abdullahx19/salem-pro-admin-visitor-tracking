/* SalimTrx arcade glue: game lobby overlay + shared leaderboard
   (Supabase, with a localStorage fallback). The games live in games.js. */
let _arcadeReturnFocus = null;
let _arcadeOpenKey = null;

let _arcadeOpening = false;
function openGame(key) {
  if (_arcadeOpening || (key !== 'world' && !Arcade.games[key])) return;
  const go = () => { _arcadeOpening = false; _openGame(key); };
  if (window.irisTo) { _arcadeOpening = true; window.irisTo(key, go); } else go();
}
function _openGame(key) {
  if (key === 'world') { window.Studio.open(); return; }   // Mayya & Malak's world is not a score game
  const overlay = document.getElementById('gameOverlay');
  const body = document.getElementById('gameBody');
  _arcadeReturnFocus = document.activeElement;
  _arcadeOpenKey = key;
  body.innerHTML = `<div class="gl-mount" data-game="${key}"></div>`;
  overlay.hidden = false;
  document.body.classList.add('no-scroll');
  Arcade.mountLobby(body.firstElementChild, key);
}

function closePanel() {
  Arcade.close(true);
  document.body.classList.remove('no-scroll');
  document.getElementById('gameOverlay').hidden = true;
  document.getElementById('gameBody').innerHTML = '';
  const k = _arcadeOpenKey; _arcadeOpenKey = null;
  if (k) renderMainBoard(k, true);
  if (_arcadeReturnFocus && _arcadeReturnFocus.focus) _arcadeReturnFocus.focus({ preventScroll: true });
}

/* ── Score storage ─────────────────────── */
let _pendingSave = Promise.resolve();

function _localScores(game) {
  try { return JSON.parse(localStorage.getItem('scores_' + game) || '[]'); } catch (e) { return []; }
}
function _saveLocal(game, name, score) {
  const scores = _localScores(game);
  const entry = { name, score, date: new Date().toISOString() };
  const idx = scores.findIndex((s) => s.name === name);
  if (idx >= 0) { if (score > scores[idx].score) scores[idx] = entry; } else scores.push(entry);
  scores.sort((a, b) => b.score - a.score);
  try { localStorage.setItem('scores_' + game, JSON.stringify(scores.slice(0, 50))); } catch (e) {}
}

function saveScore(game, name, score) {
  const pname = String(name || '').trim().slice(0, 16) || 'لاعب';
  try { localStorage.setItem('salimtrx:player', pname === 'لاعب' ? '' : pname); } catch (e) {}
  _saveLocal(game, pname, score);
  const S = window.SalimShared;
  _pendingSave = S.withTimeout(S.rpc('salim_submit_score', { p_game: game, p_name: pname, p_score: score }), 6000).catch(() => {});
  return _pendingSave;
}

async function _fetchScores(game) {
  const S = window.SalimShared;
  try {
    await _pendingSave;
    const rows = await S.withTimeout(S.rest(`salim_scores?game=eq.${encodeURIComponent(game)}&select=name,score,updated_at&order=score.desc,updated_at.asc&limit=10`), 5000);
    return { rows: (rows || []).map((r) => ({ name: r.name, score: r.score, date: r.updated_at })), shared: true };
  } catch (e) {
    return { rows: _localScores(game).slice(0, 10), shared: false };
  }
}

function _scoreTable(rows, shared) {
  const S = window.SalimShared;
  if (!rows.length) return '<div class="lb-empty">ما في نتائج بعد — العب وكن الأول! 🎮</div>';
  const medal = (i) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1));
  const fmt = (d) => { const dt = new Date(d); return isNaN(dt) ? S.esc(d || '') : dt.toLocaleDateString('ar-OM-u-nu-latn', { day: 'numeric', month: 'short' }); };
  return `<table class="lb-table">
    <thead><tr><th class="rank-cell">#</th><th>اللاعب</th><th>النقاط</th><th>التاريخ</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td class="rank-cell">${medal(i)}</td><td>${S.esc(r.name)}</td><td class="num">${S.esc(r.score)}</td><td class="date">${fmt(r.date)}</td></tr>`).join('')}</tbody>
  </table>${shared ? '' : '<p class="lb-empty" style="padding:10px 0 0">النتائج المعروضة من هذا الجهاز فقط.</p>'}`;
}

async function refreshBoard(game, boardId) {
  const el = document.getElementById(boardId);
  if (!el) return;
  const { rows, shared } = await _fetchScores(game);
  if (!document.getElementById(boardId)) return;
  el.innerHTML = `<div class="board-title">🏆 أفضل اللاعبين</div>${_scoreTable(rows, shared)}`;
}

let _mainBoardKey = 'fruits';
async function renderMainBoard(game, force) {
  if (game) _mainBoardKey = game;
  document.querySelectorAll('#boardTabs [data-board]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.board === _mainBoardKey)));
  const el = document.getElementById('boardBody');
  if (!el) return;
  if (!el.innerHTML || force !== true) el.innerHTML = '<div class="lb-empty">يحمّل النتائج...</div>';
  const key = _mainBoardKey;
  const { rows, shared } = await _fetchScores(key);
  if (key === _mainBoardKey) el.innerHTML = _scoreTable(rows, shared);
}

(function initArcade() {
  document.querySelectorAll('.game-card[data-game]').forEach((b) => b.addEventListener('click', () => openGame(b.dataset.game)));
  document.querySelectorAll('#boardTabs [data-board]').forEach((b) => b.addEventListener('click', () => renderMainBoard(b.dataset.board)));
  document.getElementById('gameClose').addEventListener('click', closePanel);
  document.getElementById('gameOverlay').addEventListener('click', (e) => { if (e.target.id === 'gameOverlay') closePanel(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('gameOverlay').hidden && !document.body.classList.contains('game-running')) closePanel();
  });
  renderMainBoard('fruits');
})();
