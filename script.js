/*
 * 2048 — Runia0
 * ES5 ile yazıldı: iOS 9 (iPhone 4S) dahil eski tarayıcılarda da çalışır.
 */
(function () {
  'use strict';

  var SIZE = 4;
  var STATE_KEY = 'runia0-2048-state';
  var BEST_KEY = 'runia0-2048-best';
  var MAX_UNDO = 20;

  function $(id) { return document.getElementById(id); }
  var appEl = $('app');
  var gridEl = $('grid');
  var tilesEl = $('tiles');
  var boardEl = $('board');
  var scoreEl = $('score');
  var bestEl = $('best');
  var addEl = $('score-add');
  var overlay = $('overlay');
  var overlayTitle = $('overlay-title');
  var continueBtn = $('continue');
  var undoBtn = $('undo');

  var grid, score, won, over, keepPlaying, history;
  var best = 0;
  var nextId = 1;
  var els = {};          // tile id -> DOM element
  var geo = { gap: 8, cell: 60 };

  // localStorage bazı ortamlarda (ör. gizli sekme) kapalı olabilir
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* yoksay */ } }
  };

  // ---------- Yerleşim (px ile, eski Safari için) ----------
  var bgCells = [];
  for (var i = 0; i < SIZE * SIZE; i++) {
    var cell = document.createElement('div');
    cell.className = 'cell';
    gridEl.appendChild(cell);
    bgCells.push(cell);
  }

  function setTransform(el, x, y) {
    var v = 'translate(' + x + 'px,' + y + 'px)';
    el.style.webkitTransform = v;
    el.style.transform = v;
  }

  function posX(c) { return geo.gap + c * (geo.cell + geo.gap); }

  function fontFor(value) {
    var d = String(value).length;
    var f = d <= 2 ? 0.42 : d === 3 ? 0.34 : d === 4 ? 0.27 : 0.22;
    return Math.round(geo.cell * f) + 'px';
  }

  function layout() {
    var w = Math.min(window.innerWidth * 0.92, 460);
    var hLimit = window.innerHeight - 175;
    if (hLimit > 240) w = Math.min(w, hLimit);
    var size = Math.floor(w);
    geo.gap = Math.max(5, Math.round(size * 0.03));
    geo.cell = (size - geo.gap * 5) / SIZE;

    appEl.style.width = size + 'px';
    boardEl.style.width = size + 'px';
    boardEl.style.height = size + 'px';

    for (var k = 0; k < bgCells.length; k++) {
      var cEl = bgCells[k];
      cEl.style.width = geo.cell + 'px';
      cEl.style.height = geo.cell + 'px';
      setTransform(cEl, posX(k % SIZE), posX(Math.floor(k / SIZE)));
    }

    for (var id in els) {
      if (!els.hasOwnProperty(id)) continue;
      var el = els[id];
      el.style.width = geo.cell + 'px';
      el.style.height = geo.cell + 'px';
      el.firstChild.style.fontSize = fontFor(el.getAttribute('data-n'));
      setTransform(el, posX(+el.getAttribute('data-c')), posX(+el.getAttribute('data-r')));
    }
  }

  // ---------- Oyun mantığı ----------
  function emptyGrid() {
    var g = [];
    for (var r = 0; r < SIZE; r++) {
      g.push([]);
      for (var c = 0; c < SIZE; c++) g[r].push(null);
    }
    return g;
  }

  function makeTile(value, r, c, flag) {
    return { id: nextId++, value: value, r: r, c: c, flag: flag || null };
  }

  function emptyCells() {
    var out = [];
    for (var r = 0; r < SIZE; r++)
      for (var c = 0; c < SIZE; c++)
        if (!grid[r][c]) out.push([r, c]);
    return out;
  }

  function addRandom() {
    var cells = emptyCells();
    if (!cells.length) return;
    var p = cells[Math.floor(Math.random() * cells.length)];
    grid[p[0]][p[1]] = makeTile(Math.random() < 0.9 ? 2 : 4, p[0], p[1], 'new');
  }

  function clearTiles() {
    tilesEl.innerHTML = '';
    els = {};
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
    render([]);
    save();
  }

  // Bir satır/sütunun hücreleri, hareket yönündeki kenardan başlayarak
  function lineCells(dir, i) {
    var cells = [];
    for (var k = 0; k < SIZE; k++) {
      if (dir === 'left') cells.push([i, k]);
      else if (dir === 'right') cells.push([i, SIZE - 1 - k]);
      else if (dir === 'up') cells.push([k, i]);
      else cells.push([SIZE - 1 - k, i]);
    }
    return cells;
  }

  function snapshot() {
    var cells = [];
    for (var r = 0; r < SIZE; r++) {
      cells.push([]);
      for (var c = 0; c < SIZE; c++) cells[r].push(grid[r][c] ? grid[r][c].value : 0);
    }
    return { cells: cells, score: score, won: won, keepPlaying: keepPlaying };
  }

  function loadSnapshot(s) {
    grid = emptyGrid();
    for (var r = 0; r < SIZE; r++)
      for (var c = 0; c < SIZE; c++)
        if (s.cells[r] && s.cells[r][c]) grid[r][c] = makeTile(s.cells[r][c], r, c);
    score = s.score || 0;
    won = !!s.won;
    keepPlaying = !!s.keepPlaying;
  }

  function move(dir) {
    if (over || (won && !keepPlaying)) return;

    var before = snapshot();
    var moved = false;
    var gained = 0;
    var reached2048 = false;
    var removed = [];

    for (var i = 0; i < SIZE; i++) {
      var cells = lineCells(dir, i);
      var tiles = [];
      var k, r, c;
      for (k = 0; k < SIZE; k++) {
        var t = grid[cells[k][0]][cells[k][1]];
        if (t) tiles.push(t);
      }

      // Birleşmeler (her taş bir hamlede yalnızca bir kez birleşir)
      var result = [];
      for (k = 0; k < tiles.length; k++) {
        var last = result[result.length - 1];
        if (last && !last.other && last.tile.value === tiles[k].value) last.other = tiles[k];
        else result.push({ tile: tiles[k], other: null });
      }

      for (k = 0; k < SIZE; k++) grid[cells[k][0]][cells[k][1]] = null;

      for (k = 0; k < result.length; k++) {
        var e = result[k];
        r = cells[k][0];
        c = cells[k][1];
        if (e.tile.r !== r || e.tile.c !== c) moved = true;
        e.tile.r = r;
        e.tile.c = c;
        e.tile.flag = null;

        if (e.other) {
          moved = true;
          e.other.r = r;
          e.other.c = c;
          removed.push(e.tile, e.other);
          var v = e.tile.value * 2;
          grid[r][c] = makeTile(v, r, c, 'merged');
          gained += v;
          if (v === 2048) reached2048 = true;
        } else {
          grid[r][c] = e.tile;
        }
      }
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
      setTimeout(function () { showOverlay('win'); }, 250);
    } else if (!canMove()) {
      over = true;
      setTimeout(function () { showOverlay('lose'); }, 300);
    }
    save();
  }

  function canMove() {
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var t = grid[r][c];
        if (!t) return true;
        if (c < SIZE - 1 && grid[r][c + 1] && grid[r][c + 1].value === t.value) return true;
        if (r < SIZE - 1 && grid[r + 1][c] && grid[r + 1][c].value === t.value) return true;
      }
    }
    return false;
  }

  function placeTile(el, t) {
    el.setAttribute('data-r', t.r);
    el.setAttribute('data-c', t.c);
    setTransform(el, posX(t.c), posX(t.r));
  }

  function createTileEl(t) {
    var el = document.createElement('div');
    el.className = 'tile' + (t.flag ? ' ' + t.flag : '');
    el.setAttribute('data-v', t.value > 2048 ? 'super' : String(t.value));
    el.setAttribute('data-n', t.value);
    el.style.width = geo.cell + 'px';
    el.style.height = geo.cell + 'px';
    var inner = document.createElement('div');
    inner.className = 'tile-inner';
    inner.style.fontSize = fontFor(t.value);
    inner.appendChild(document.createTextNode(String(t.value)));
    el.appendChild(inner);
    placeTile(el, t);
    tilesEl.appendChild(el);
    els[t.id] = el;
  }

  function render(removed) {
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var t = grid[r][c];
        if (!t) continue;
        if (els[t.id]) placeTile(els[t.id], t);
        else createTileEl(t);
      }
    }

    // Birleşen eski taşlar hedefe kayıp sonra silinir
    for (var k = 0; k < removed.length; k++) {
      var old = removed[k];
      var el = els[old.id];
      if (!el) continue;
      el.className += ' gone';
      placeTile(el, old);
      delete els[old.id];
      scheduleRemove(el);
    }

    scoreEl.innerHTML = score;
    if (score > best) {
      best = score;
      store.set(BEST_KEY, String(best));
    }
    bestEl.innerHTML = best;
    undoBtn.disabled = history.length === 0;
  }

  function scheduleRemove(el) {
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 130);
  }

  function showGain(v) {
    addEl.innerHTML = '+' + v;
    addEl.className = 'score-add';
    void addEl.offsetWidth; // animasyonu yeniden başlat
    addEl.className = 'score-add show';
  }

  function showOverlay(type) {
    overlay.className = 'overlay ' + type;
    overlayTitle.innerHTML = type === 'win' ? 'Kazandın! 🎉' : 'Oyun Bitti';
    continueBtn.style.display = type === 'win' ? '' : 'none';
    overlay.style.display = '';
  }

  function hideOverlay() {
    overlay.style.display = 'none';
  }

  function undo() {
    if (!history.length) return;
    loadSnapshot(history.pop());
    over = false;
    hideOverlay();
    clearTiles();
    render([]);
    save();
  }

  function save() {
    var s = snapshot();
    s.over = over;
    s.history = history;
    store.set(STATE_KEY, JSON.stringify(s));
  }

  function loadState() {
    var raw = store.get(STATE_KEY);
    if (!raw) return false;
    try {
      var data = JSON.parse(raw);
      if (!data || !data.cells || data.cells.length !== SIZE) return false;
      loadSnapshot(data);
      if (emptyCells().length === SIZE * SIZE) return false;
      history = (data.history && data.history.slice) ? data.history.slice(-MAX_UNDO) : [];
      over = !!data.over || !canMove();
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- Kontroller ----------
  var KEY_DIRS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    Up: 'up', Down: 'down', Left: 'left', Right: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
    W: 'up', S: 'down', A: 'left', D: 'right'
  };
  var KEYCODE_DIRS = { 38: 'up', 40: 'down', 37: 'left', 39: 'right', 87: 'up', 83: 'down', 65: 'left', 68: 'right' };

  document.addEventListener('keydown', function (e) {
    var key = e.key || '';
    var code = e.keyCode || e.which;
    if ((e.ctrlKey || e.metaKey) && (key.toLowerCase() === 'z' || code === 90)) {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === 'u' || key === 'U' || code === 85) { undo(); return; }
    var dir = KEY_DIRS[key] || KEYCODE_DIRS[code];
    if (dir) {
      e.preventDefault();
      move(dir);
    }
  });

  // Dokunmatik kaydırma
  var touchStart = null;
  boardEl.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { touchStart = null; return; }
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, false);

  boardEl.addEventListener('touchmove', function (e) {
    e.preventDefault(); // sayfanın kaymasını engelle
  }, false);

  boardEl.addEventListener('touchend', function (e) {
    if (!touchStart) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touchStart.x;
    var dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  }, false);

  // Ana ekran uygulaması olarak açıldığında sayfanın sağa sola kaymasını engelle
  document.addEventListener('touchmove', function (e) {
    if (window.navigator.standalone) e.preventDefault();
  }, false);

  $('new').addEventListener('click', newGame, false);
  $('retry').addEventListener('click', newGame, false);
  undoBtn.addEventListener('click', undo, false);
  continueBtn.addEventListener('click', function () {
    keepPlaying = true;
    hideOverlay();
    save();
  }, false);

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 100);
  }
  window.addEventListener('resize', onResize, false);
  window.addEventListener('orientationchange', onResize, false);

  // ---------- Başlat ----------
  layout();
  best = parseInt(store.get(BEST_KEY), 10) || 0;
  if (loadState()) {
    render([]);
    if (over) showOverlay('lose');
    else if (won && !keepPlaying) showOverlay('win');
  } else {
    newGame();
  }

  // Modern tarayıcılarda çevrimdışı çalışma (iOS 9 bunun yerine offline.appcache kullanır)
  if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* yoksay */ });
  }
})();
