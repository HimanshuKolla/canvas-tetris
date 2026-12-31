(() => {
  "use strict";

  // ====== Constants ======
  const COLS = 10;
  const ROWS = 20;
  const SIZE = 30; // pixels per cell, so the board is 300 x 600
  const BOARD_W = COLS * SIZE;
  const BOARD_H = ROWS * SIZE;
  const MIN_SCALE = 0.5; // smallest the board shrinks to on small screens

  // Rotation tries these [dx, dy] offsets in order (wall kicks). Upward kicks let pieces,
  // especially the I piece, rotate while resting on the floor or on other blocks.
  const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1], [0, -2]];

  // Holding a key: wait DAS ms, then repeat every ARR ms (standard Tetris handling)
  const DAS = 170;
  const ARR = 50;
  const SOFT_DROP_REPEAT = 50;

  const COLORS = {
    I: "#06b6d4",
    J: "#3b82f6",
    L: "#f59e0b",
    O: "#facc15",
    S: "#22c55e",
    T: "#a855f7",
    Z: "#ef4444",
  };

  const SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    O: [
      [1, 1],
      [1, 1],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  };

  const LINE_SCORES = [0, 100, 300, 500, 800];

  // ====== Canvas & UI ======
  const canvas = document.getElementById("game");
  const nextCanvas = document.getElementById("next");
  const ctx = canvas.getContext("2d");
  const nctx = nextCanvas.getContext("2d");
  const wrap = document.querySelector(".wrap");
  const stats = document.querySelector(".stats");
  const boardPanel = document.querySelector(".board-panel");
  const touchbar = document.querySelector(".touchbar");
  const elScore = document.getElementById("score");
  const elLines = document.getElementById("lines");
  const elLevel = document.getElementById("level");
  const btnStart = document.getElementById("btnStart");
  const btnPause = document.getElementById("btnPause");
  const btnRestart = document.getElementById("btnRestart");

  let previewSize = 120;

  /**
   * Size a canvas for the screen's real pixel density so it stays sharp,
   * including fractional scaling like 125% and 150% on Windows laptops.
   * `scale` shrinks the canvas on small screens. Drawing code always uses
   * the logical size (e.g. 300 x 600 for the board).
   */
  function setupHiDPI(c, logicalW, logicalH, scale = 1) {
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(logicalW * scale * dpr);
    c.height = Math.round(logicalH * scale * dpr);
    c.style.width = Math.round(logicalW * scale) + "px";
    c.style.height = Math.round(logicalH * scale) + "px";
    c.getContext("2d").setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  }

  const px = (el, prop) => parseFloat(getComputedStyle(el)[prop]) || 0;

  /** Work out how much to shrink the board so the whole game fits on screen without scrolling. */
  function boardScale() {
    const compact = window.matchMedia("(max-width: 800px)").matches;
    const panelPadX = px(boardPanel, "paddingLeft") + px(boardPanel, "paddingRight") + 2;
    const panelPadY = px(boardPanel, "paddingTop") + px(boardPanel, "paddingBottom") + 2;
    const wrapPadY = px(wrap, "paddingTop") + px(wrap, "paddingBottom");
    const touchH = touchbar.offsetHeight ? touchbar.offsetHeight + px(touchbar, "marginTop") : 0;

    let availH = window.innerHeight - wrapPadY - panelPadY - touchH - 4;
    let availW = Infinity;
    if (compact) {
      // Stats sit above the board on narrow screens
      availH -= stats.offsetHeight + px(stats.parentElement, "rowGap");
      availW = wrap.clientWidth - px(wrap, "paddingLeft") - px(wrap, "paddingRight") - panelPadX;
    }
    const scale = Math.min(1, availW / BOARD_W, availH / BOARD_H);
    return Math.max(MIN_SCALE, scale);
  }

  function setupCanvases() {
    const compact = window.matchMedia("(max-width: 800px)").matches;
    previewSize = compact ? 72 : 120;
    setupHiDPI(nextCanvas, previewSize, previewSize);
    setupHiDPI(canvas, BOARD_W, BOARD_H, boardScale());
    drawNext();
  }

  // ====== Helpers ======
  const emptyRow = () => Array(COLS).fill(0);
  const emptyBoard = () => Array.from({ length: ROWS }, emptyRow);

  function rotateCW(matrix) {
    const n = matrix.length;
    const result = matrix.map((row) => row.map(() => 0));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        result[x][n - 1 - y] = matrix[y][x];
      }
    }
    return result;
  }

  // ====== Pieces ======
  class Piece {
    constructor(type) {
      this.type = type;
      this.matrix = SHAPES[type].map((row) => row.slice());
      this.x = Math.floor((COLS - this.matrix.length) / 2);
      this.y = -this.topOffset(); // start with the first filled row at the top edge
    }

    topOffset() {
      const index = this.matrix.findIndex((row) => row.some((v) => v));
      return index === -1 ? 0 : index;
    }

    /** Rotate clockwise, trying small nudges (wall and floor kicks) if it collides. */
    rotate() {
      const original = this.matrix;
      this.matrix = rotateCW(original);
      for (const [dx, dy] of KICKS) {
        this.x += dx;
        this.y += dy;
        if (!collides(this)) return true;
        this.x -= dx;
        this.y -= dy;
      }
      this.matrix = original;
      return false;
    }
  }

  /** 7-bag randomizer: every set of 7 pieces contains each tetromino exactly once. */
  class Bag {
    constructor() {
      this.queue = [];
    }

    refill() {
      const pieces = Object.keys(SHAPES);
      for (let i = pieces.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
      }
      this.queue.push(...pieces);
    }

    next() {
      if (!this.queue.length) this.refill();
      return this.queue.shift();
    }
  }

  // ====== Game state ======
  const bag = new Bag();
  let board = emptyBoard();
  let current = new Piece(bag.next());
  let nextType = bag.next();
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = levelSpeed(level);
  let lastTime = 0;
  let dropTimer = 0;
  let started = false;
  let paused = true;
  let over = false;

  /** Pieces can only be moved while a game is actually running. */
  const isPlaying = () => started && !paused && !over;

  function levelSpeed(lv) {
    return Math.max(100, 1000 - (lv - 1) * 80);
  }

  function collides(piece) {
    const m = piece.matrix;
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m.length; x++) {
        if (!m[y][x]) continue;
        const bx = piece.x + x;
        const by = piece.y + y;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && board[by][bx]) return true;
      }
    }
    return false;
  }

  /** Write the piece into the board. Returns true if any of it was still above the top. */
  function merge(piece) {
    const m = piece.matrix;
    let aboveTop = false;
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m.length; x++) {
        if (!m[y][x]) continue;
        const by = piece.y + y;
        if (by >= 0) board[by][piece.x + x] = piece.type;
        else aboveTop = true;
      }
    }
    return aboveTop;
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (board[y].every((cell) => cell)) {
        board.splice(y, 1);
        board.unshift(emptyRow());
        cleared++;
        y++; // check the same row again, since everything above shifted down
      }
    }
    if (!cleared) return;

    score += LINE_SCORES[cleared] * level;
    lines += cleared;
    const newLevel = Math.floor(lines / 10) + 1;
    if (newLevel !== level) {
      level = newLevel;
      dropInterval = levelSpeed(level);
    }
    updateHUD();
  }

  function spawn() {
    current = new Piece(nextType);
    nextType = bag.next();
    if (collides(current)) gameOver();
    drawNext();
  }

  function lockPiece() {
    const aboveTop = merge(current);
    // A piece that locks with any part above the board ends the game ("lock out")
    if (aboveTop) {
      gameOver();
      return;
    }
    clearLines();
    spawn();
  }

  // ====== Actions (all ignored unless a game is running) ======
  function move(dir) {
    if (!isPlaying()) return;
    current.x += dir;
    if (collides(current)) current.x -= dir;
  }

  function rotate() {
    if (!isPlaying()) return;
    current.rotate();
  }

  function softDrop() {
    if (!isPlaying()) return;
    current.y++;
    if (collides(current)) {
      current.y--;
      lockPiece();
    }
    dropTimer = 0; // a manual drop restarts the gravity timer
  }

  function hardDrop() {
    if (!isPlaying()) return;
    let distance = 0;
    while (!collides(current)) {
      current.y++;
      distance++;
    }
    current.y--;
    distance--;
    score += Math.max(0, distance) * 2;
    lockPiece();
    updateHUD();
    dropTimer = 0;
  }

  // ====== Drawing ======
  function updateHUD() {
    elScore.textContent = score;
    elLines.textContent = lines;
    elLevel.textContent = level;
  }

  function drawCell(context, px, py, size, type) {
    context.fillStyle = COLORS[type];
    context.fillRect(px, py, size, size);
    context.fillStyle = "rgba(255,255,255,0.12)";
    context.fillRect(px + 2, py + 2, size - 4, 2);
    context.fillStyle = "rgba(0,0,0,0.25)";
    context.fillRect(px + 2, py + size - 4, size - 4, 2);
  }

  function drawPiece(piece) {
    const m = piece.matrix;
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m.length; x++) {
        if (m[y][x]) drawCell(ctx, (piece.x + x) * SIZE, (piece.y + y) * SIZE, SIZE, piece.type);
      }
    }
  }

  function drawGrid() {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = "#94a3b8";
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * SIZE, 0);
      ctx.lineTo(x * SIZE, BOARD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * SIZE);
      ctx.lineTo(BOARD_W, y * SIZE);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBoard() {
    ctx.clearRect(0, 0, BOARD_W, BOARD_H);
    drawGrid();

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (board[y][x]) drawCell(ctx, x * SIZE, y * SIZE, SIZE, board[y][x]);
      }
    }

    if (started) {
      // Ghost piece: where the current piece would land
      const ghost = new Piece(current.type);
      ghost.matrix = current.matrix;
      ghost.x = current.x;
      ghost.y = current.y;
      while (!collides(ghost)) ghost.y++;
      ghost.y--;
      ctx.save();
      ctx.globalAlpha = 0.25;
      drawPiece(ghost);
      ctx.restore();

      drawPiece(current);
    }

    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (!started) overlay(touch ? "Tap Start to begin" : "Press Start or Space to begin");
    else if (over) overlay(touch ? "Game Over (tap Restart)" : "Game Over (R to restart)");
    else if (paused) overlay(touch ? "Paused (tap Pause)" : "Paused (P to resume)");
  }

  function overlay(text) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.fillStyle = "#e5e7eb";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 20px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(text, BOARD_W / 2, BOARD_H / 2);
    ctx.restore();
  }

  function drawNext() {
    nctx.clearRect(0, 0, previewSize, previewSize);
    const shape = SHAPES[nextType];

    // Trim empty rows and columns so the piece is centred properly
    const filledRows = shape.map((row, y) => (row.some((v) => v) ? y : -1)).filter((y) => y >= 0);
    const filledCols = shape[0].map((_, x) => (shape.some((row) => row[x]) ? x : -1)).filter((x) => x >= 0);
    const rows = filledRows.length;
    const cols = filledCols.length;

    const pad = Math.round(previewSize / 10);
    const maxCell = Math.round(previewSize / 4.3);
    const cell = Math.floor(Math.min((previewSize - pad * 2) / cols, (previewSize - pad * 2) / rows, maxCell));
    const offsetX = Math.floor((previewSize - cols * cell) / 2);
    const offsetY = Math.floor((previewSize - rows * cell) / 2);

    filledRows.forEach((y, row) => {
      filledCols.forEach((x, col) => {
        if (shape[y][x]) drawCell(nctx, offsetX + col * cell, offsetY + row * cell, cell, nextType);
      });
    });
  }

  // ====== Game flow ======
  function gameOver() {
    over = true;
    paused = true;
    heldKeys.clear();
  }

  function start() {
    if (over) {
      reset();
      return;
    }
    started = true;
    paused = false;
  }

  function togglePause() {
    if (!started || over) return;
    paused = !paused;
    heldKeys.clear();
  }

  /** Pause automatically when the player switches tabs or windows. */
  function autoPause() {
    if (isPlaying()) {
      paused = true;
      heldKeys.clear();
    }
  }

  function reset() {
    board = emptyBoard();
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = levelSpeed(level);
    current = new Piece(bag.next());
    nextType = bag.next();
    started = true;
    paused = false;
    over = false;
    dropTimer = 0;
    heldKeys.clear();
    updateHUD();
    drawNext();
  }

  // ====== Keyboard input with hold-to-repeat ======
  // key code -> { action, delay before the first repeat, repeat rate }
  const REPEATABLE = {
    ArrowLeft: { action: () => move(-1), delay: DAS, rate: ARR },
    ArrowRight: { action: () => move(1), delay: DAS, rate: ARR },
    ArrowDown: { action: softDrop, delay: SOFT_DROP_REPEAT, rate: SOFT_DROP_REPEAT },
  };

  const SINGLE_PRESS = {
    ArrowUp: rotate,
    KeyZ: rotate,
    // Space hard-drops while playing, starts or resumes otherwise, and does nothing on the
    // Game Over screen so a player still mashing Space doesn't restart by accident
    Space: () => {
      if (isPlaying()) hardDrop();
      else if (!over) start();
    },
    KeyP: togglePause,
    KeyR: reset,
  };

  const heldKeys = new Map(); // code -> ms until the next repeat

  function onKeyDown(e) {
    // Leave browser shortcuts (Ctrl+R, Cmd+W, F5...) alone
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const repeatable = REPEATABLE[e.code];
    const single = SINGLE_PRESS[e.code];
    if (!repeatable && !single) return;

    e.preventDefault(); // stop arrows and Space from scrolling the page
    if (e.repeat) return; // the game loop handles held keys itself

    if (repeatable) {
      // Left and right cancel each other, so the most recent press wins
      if (e.code === "ArrowLeft") heldKeys.delete("ArrowRight");
      if (e.code === "ArrowRight") heldKeys.delete("ArrowLeft");
      repeatable.action();
      heldKeys.set(e.code, repeatable.delay);
    } else {
      single();
    }
  }

  function onKeyUp(e) {
    heldKeys.delete(e.code);
  }

  function processHeldKeys(dt) {
    if (!isPlaying()) return;
    for (const [code, remaining] of heldKeys) {
      const { action, rate } = REPEATABLE[code];
      let timeLeft = remaining - dt;
      while (timeLeft <= 0 && isPlaying()) {
        action();
        timeLeft += rate;
      }
      if (heldKeys.has(code)) heldKeys.set(code, timeLeft);
    }
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", autoPause);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) autoPause();
  });

  // ====== Touch and button controls ======
  // Touch buttons reuse the keyboard handling, so holding them repeats just like holding a key
  const TOUCH_KEYS = { left: "ArrowLeft", right: "ArrowRight", soft: "ArrowDown", rotate: "ArrowUp", hard: "Space" };

  document.querySelectorAll(".tbtn").forEach((btn) => {
    const code = TOUCH_KEYS[btn.dataset.act];
    const release = () => heldKeys.delete(code);

    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault(); // react instantly and don't focus or zoom
      try { btn.setPointerCapture(e.pointerId); } catch {} // keep receiving pointerup if the finger slides off
      if (REPEATABLE[code]) {
        REPEATABLE[code].action();
        heldKeys.set(code, REPEATABLE[code].delay);
      } else {
        SINGLE_PRESS[code]();
      }
    });
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("contextmenu", (e) => e.preventDefault()); // long-press menu on phones
  });

  // Blur after clicking so a focused button doesn't also react to the Space key
  btnStart.addEventListener("click", () => { start(); btnStart.blur(); });
  btnPause.addEventListener("click", () => { togglePause(); btnPause.blur(); });
  btnRestart.addEventListener("click", () => { reset(); btnRestart.blur(); });

  // Re-fit when the window resizes, the phone rotates, or the page moves to a screen with
  // different scaling. Also re-fit once the page and fonts have loaded, since text can
  // change the height of the panels around the board.
  window.addEventListener("resize", setupCanvases);
  window.addEventListener("load", setupCanvases);
  if (document.fonts) document.fonts.ready.then(setupCanvases);

  // ====== Main loop ======
  function update(time) {
    const dt = Math.min(time - lastTime, 100); // cap large gaps, e.g. after switching tabs
    lastTime = time;

    if (isPlaying()) {
      processHeldKeys(dt);
      dropTimer += dt;
      while (dropTimer >= dropInterval && isPlaying()) {
        dropTimer -= dropInterval;
        softDrop();
      }
    }

    drawBoard();
    requestAnimationFrame(update);
  }

  // ====== Self-tests (basic sanity checks, see the browser console) ======
  function selfTests() {
    try {
      console.assert(Object.keys(SHAPES).length === 7, "Should have 7 tetrominoes");
      const o = new Piece("O");
      console.assert(o.matrix.length === o.matrix[0].length, "Piece matrix should be square");
      const wall = new Piece("I");
      wall.x = -1;
      console.assert(collides(wall), "Piece past the left wall should collide");
      const testBag = new Bag();
      const seven = new Set(Array.from({ length: 7 }, () => testBag.next()));
      console.assert(seven.size === 7, "7-bag should give each piece once per bag");
      console.log("[Tetris] Self-tests passed");
    } catch (err) {
      console.error("[Tetris] Self-tests failed", err);
    }
  }

  setupCanvases();
  updateHUD();
  selfTests();
  requestAnimationFrame((time) => {
    lastTime = time;
    update(time);
  });
})();
