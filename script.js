(() => {
  'use strict';

  const SIZE = 4;
  const STATE_KEY = 'runia0-2048-state';
  const BEST_KEY = 'runia0-2048-best';
  const MAX_UNDO = 20;

  const $ = (id) => document.getElementById(id);
  const gridEl = $('grid');
  const tilesEl = $('tiles');
  const boardEl = $('board');
  const scoreEl = $('score');
  const bestEl = $('best');
  const addEl = $('score-add');
  const overlay = $('overlay');
  const overlayTitle = $('overlay-title');
  const continueBtn = $('continue');
  const undoBtn = $('undo');

  let grid, score, won, over, keepPlaying, history;
  let best = 0;
  let nextId = 1;
  const els = new Map(); // tile id -> DOM element

  // localStorage bazı ortamlarda kapalı olabilir; hata vermesin
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* yoksay */ } },
  };

  // Arka plandaki boş hücreler
  for (let i = 0; i < SIZE * SIZE; i++) gridEl.appendChild(document.createElement('div'));

  const emptyGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const makeTile = (value, r, c, flag = null) => ({ id: nextId++, value, r, c, flag });

  function emptyCells() {
    const out = [];
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (!grid[r][c]) out.push([r, c]);
    return out;
  }

  function addRandom() {
    const cells = emptyCells();
    if (!cells.length) return;
    const [r, c] = cells[Math.floor(Math.random() * cells.length)];
    grid[r][c] = makeTile(Math.random() < 0.9 ? 2 : 4, r, c, 'new');
  }

  function clearTiles() {
    tilesEl.innerHTML = '';
    els.clear();
  }

  function newGame() {
    grid = emptyGrid();
    score = 0;
    won = false;
    over = false;
    keepPlaying = false;
    history = [];
    clearTiles();
    addRandom();
    addRandom();
    hideOverlay();
    render();
    save();
  }

  // Bir satır/sütundaki hücreleri, hareket yönünün kenarından başlayarak sıralar
  function lineCells(dir, i) {
    const cells = [];
    for (let k = 0; k < SIZE; k++) {
      if (dir === 'left') cells.push([i, k]);
      else if (dir === 'right') cells.push([i, SIZE - 1 - k]);
      else if (dir === 'up') cells.push([k, i]);
      else cells.push([SIZE - 1 - k, i]);
    }
    return cells;
  }

  function snapshot() {
    return {
      cells: grid.map((row) => row.map((t) => (t ? t.value : 0))),
      score,
      won,
      keepPlaying,
    };
  }

  function loadSnapshot(s) {
    grid = emptyGrid();
    s.cells.forEach((row, r) =>
      row.forEach((v, c) => { if (v) grid[r][c] = makeTile(v, r, c); })
    );
    score = s.score || 0;
    won = !!s.won;
    keepPlaying = !!s.keepPlaying;
  }

  function move(dir) {
    if (over || (won && !keepPlaying)) return;

    const before = snapshot();
    let moved = false;
    let gained = 0;
    let reached2048 = false;
    const removed = [];

    for (let i = 0; i < SIZE; i++) {
      const cells = lineCells(dir, i);
      const tiles = cells.map(([r, c]) => grid[r][c]).filter(Boolean);

      // Birleşmeleri hesapla (her taş bir hamlede yalnızca bir kez birleşir)
      const result = [];
      for (const t of tiles) {
        const last = result[result.length - 1];
        if (last && !last.other && last.tile.value === t.value) last.other = t;
        else result.push({ tile: t, other: null });
      }

      cells.forEach(([r, c]) => { grid[r][c] = null; });

      result.forEach((e, k) => {
        const [r, c] = cells[k];
        if (e.tile.r !== r || e.tile.c !== c) moved = true;
        e.tile.r = r;
        e.tile.c = c;
        e.tile.flag = null;

        if (e.other) {
          moved = true;
          e.other.r = r;
          e.other.c = c;
          removed.push(e.tile, e.other);
          const v = e.tile.value * 2;
          grid[r][c] = makeTile(v, r, c, 'merged');
          gained += v;
          if (v === 2048) reached2048 = true;
        } else {
          grid[r][c] = e.tile;
        }
      });
    }

    if (!moved) return;

    history.push(before);
    if (history.length > MAX_UNDO) history.shift();

    score += gained;
    addRandom();
    render(removed);
    if (gained) showGain(gained);

    if (reached2048 && !won) {
      won = true;
      setTimeout(() => showOverlay('win'), 250);
    } else if (!canMove()) {
      over = true;
      setTimeout(() => showOverlay('lose'), 300);
    }
    save();
  }

  function canMove() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = grid[r][c];
        if (!t) return true;
        if (c < SIZE - 1 && grid[r][c + 1] && grid[r][c + 1].value === t.value) return true;
        if (r < SIZE - 1 && grid[r + 1][c] && grid[r + 1][c].value === t.value) return true;
      }
    }
    return false;
  }

  function render(removed = []) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = grid[r][c];
        if (!t) continue;
        let el = els.get(t.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'tile' + (t.flag ? ' ' + t.flag : '');
          el.dataset.v = t.value > 2048 ? 'super' : String(t.value);
          const digits = String(t.value).length;
          if (digits >= 3) el.classList.add('d' + Math.min(digits, 5));
          const inner = document.createElement('div');
          inner.className = 'tile-inner';
          inner.textContent = t.value;
          el.appendChild(inner);
          el.style.setProperty('--r', t.r);
          el.style.setProperty('--c', t.c);
          tilesEl.appendChild(el);
          els.set(t.id, el);
        } else {
          el.style.setProperty('--r', t.r);
          el.style.setProperty('--c', t.c);
        }
      }
    }

    // Birleşen eski taşlar hedefe kayıp sonra silinir
    for (const t of removed) {
      const el = els.get(t.id);
      if (!el) continue;
      el.classList.add('gone');
      el.style.setProperty('--r', t.r);
      el.style.setProperty('--c', t.c);
      els.delete(t.id);
      setTimeout(() => el.remove(), 120);
    }

    scoreEl.textContent = score;
    if (score > best) {
      best = score;
      store.set(BEST_KEY, String(best));
    }
    bestEl.textContent = best;
    undoBtn.disabled = history.length === 0;
  }

  function showGain(v) {
    addEl.textContent = '+' + v;
    addEl.classList.remove('show');
    void addEl.offsetWidth; // animasyonu yeniden başlat
    addEl.classList.add('show');
  }

  function showOverlay(type) {
    overlay.className = 'overlay ' + type;
    overlayTitle.textContent = type === 'win' ? 'Kazandın! 🎉' : 'Oyun Bitti';
    continueBtn.hidden = type !== 'win';
    overlay.hidden = false;
  }

  function hideOverlay() {
    overlay.hidden = true;
  }

  function undo() {
    if (!history.length) return;
    loadSnapshot(history.pop());
    over = false;
    hideOverlay();
    clearTiles();
    render();
    save();
  }

  function save() {
    store.set(STATE_KEY, JSON.stringify({ ...snapshot(), over, history }));
  }

  function loadState() {
    const raw = store.get(STATE_KEY);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      if (!Array.isArray(data.cells) || data.cells.length !== SIZE) return false;
      loadSnapshot(data);
      history = Array.isArray(data.history) ? data.history.slice(-MAX_UNDO) : [];
      over = !!data.over;
      if (!emptyCells().length && !canMove()) over = true;
      if (emptyCells().length === SIZE * SIZE) return false;
      return true;
    } catch {
      return false;
    }
  }

  // ---------- Kontroller ----------
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
    W: 'up', S: 'down', A: 'left', D: 'right',
  };

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'u' || e.key === 'U') { undo(); return; }
    const dir = KEYS[e.key];
    if (dir) {
      e.preventDefault();
      move(dir);
    }
  });

  // Mobil kaydırma
  let touchStart = null;
  boardEl.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { touchStart = null; return; }
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });

  boardEl.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  boardEl.addEventListener('touchend', (e) => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  });

  $('new').addEventListener('click', newGame);
  $('retry').addEventListener('click', newGame);
  undoBtn.addEventListener('click', undo);
  continueBtn.addEventListener('click', () => {
    keepPlaying = true;
    hideOverlay();
    save();
  });

  // ---------- Başlat ----------
  best = parseInt(store.get(BEST_KEY), 10) || 0;
  if (loadState()) {
    render();
    if (over) showOverlay('lose');
    else if (won && !keepPlaying) showOverlay('win');
  } else {
    newGame();
  }
})();
