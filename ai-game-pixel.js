// AI 游戏板块：独立像素风小游戏，不依赖首页其他交互
(() => {
  const section = document.getElementById('ai-game');
  const canvas = document.getElementById('pixelCanvas');
  if (!section || !canvas) return;

  const ctx = canvas.getContext('2d');
  const coinEl = document.getElementById('pixelCoin');
  const stepEl = document.getElementById('pixelStep');
  const stateEl = document.getElementById('pixelState');
  const playBtn = document.getElementById('pixelPlayBtn');
  const demoBtn = document.getElementById('pixelDemoBtn');

  const MAP = [
    '###############',
    '#P....#......G#',
    '#.##..#.####..#',
    '#.....#....#..#',
    '###.#####..#..#',
    '#...#......#..#',
    '#.###.####.##..',
    '#.....#.......#',
    '###############'
  ];
  const TILE = 32;
  const ROWS = MAP.length;
  const COLS = MAP[0].length;

  const keyOf = (x, y) => `${x},${y}`;
  const findChar = (ch) => {
    for (let y = 0; y < ROWS; y++) {
      const x = MAP[y].indexOf(ch);
      if (x !== -1) return { x, y };
    }
    return null;
  };

  const start = findChar('P');
  const goal = findChar('G');
  if (!start || !goal || MAP.some((row) => row.length !== COLS)) return;

  const coinSpots = [
    { x: 5, y: 1 },
    { x: 3, y: 3 },
    { x: 11, y: 7 }
  ].filter(({ x, y }) => MAP[y][x] !== '#');

  const state = {
    player: { ...start },
    collected: new Set(),
    steps: 0,
    mode: 'READY',
    timer: null
  };

  const DIRS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0]
  };

  const isWall = (x, y) => x < 0 || y < 0 || x >= COLS || y >= ROWS || MAP[y][x] === '#';

  function bfs(from, to) {
    const queue = [{ x: from.x, y: from.y, path: [] }];
    const seen = new Set([keyOf(from.x, from.y)]);
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) return cur.path;
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = keyOf(nx, ny);
        if (isWall(nx, ny) || seen.has(k)) continue;
        seen.add(k);
        queue.push({ x: nx, y: ny, path: [...cur.path, [dx, dy]] });
      }
    }
    return null;
  }

  function buildDemoPath() {
    let pos = { ...start };
    const moves = [];
    const remaining = coinSpots.map((coin) => ({ ...coin }));
    while (remaining.length) {
      let best = null;
      remaining.forEach((coin, i) => {
        const path = bfs(pos, coin);
        if (path && (!best || path.length < best.path.length)) best = { i, path, coin };
      });
      if (!best) return null;
      moves.push(...best.path);
      pos = { ...best.coin };
      remaining.splice(best.i, 1);
    }
    const tail = bfs(pos, goal);
    return tail ? moves.concat(tail) : null;
  }

  function drawFloor(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = '#0a1029';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#111b3f';
    ctx.fillRect(px, py, TILE, 2);
    ctx.fillRect(px, py, 2, TILE);
    ctx.fillStyle = '#172555';
    ctx.fillRect(px + 8, py + 8, 2, 2);
    ctx.fillRect(px + 22, py + 20, 2, 2);
  }

  function drawWall(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = '#1b2758';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#4458a1';
    ctx.fillRect(px + 1, py + 1, 30, 4);
    ctx.fillRect(px + 1, py + 5, 4, 26);
    ctx.fillStyle = '#121a40';
    ctx.fillRect(px + 5, py + 5, 26, 26);
    ctx.fillStyle = '#2b3a75';
    ctx.fillRect(px + 9, py + 9, 6, 6);
    ctx.fillRect(px + 19, py + 17, 6, 6);
  }

  function drawGoal(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = '#dce8ff';
    ctx.fillRect(px + 12, py + 5, 3, 23);
    ctx.fillStyle = '#ff4fd8';
    ctx.fillRect(px + 15, py + 6, 13, 9);
    ctx.fillStyle = '#ff9be7';
    ctx.fillRect(px + 15, py + 15, 9, 6);
    ctx.fillStyle = '#ffd85a';
    ctx.fillRect(px + 10, py + 26, 11, 3);
  }

  function drawCoin(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = '#ffd85a';
    ctx.fillRect(px + 10, py + 10, 12, 12);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(px + 12, py + 12, 4, 4);
    ctx.fillStyle = '#c98b1e';
    ctx.fillRect(px + 10, py + 20, 12, 2);
  }

  function drawPlayer(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    const body = state.mode === 'DEMO' ? '#ff8ee4' : '#7dffa8';
    const shade = state.mode === 'DEMO' ? '#a42f86' : '#2f9c6a';
    ctx.fillStyle = shade;
    ctx.fillRect(px + 4, py + 6, 24, 24);
    ctx.fillStyle = body;
    ctx.fillRect(px + 6, py + 4, 20, 22);
    ctx.fillStyle = '#0a1029';
    ctx.fillRect(px + 10, py + 11, 4, 4);
    ctx.fillRect(px + 18, py + 11, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px + 11, py + 12, 2, 2);
    ctx.fillRect(px + 19, py + 12, 2, 2);
    ctx.fillStyle = '#0a1029';
    ctx.fillRect(px + 13, py + 19, 6, 2);
  }

  function draw() {
    ctx.fillStyle = '#080e24';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (MAP[y][x] === '#') drawWall(x, y);
        else drawFloor(x, y);
      }
    }
    drawGoal(goal.x, goal.y);
    coinSpots.forEach((coin) => {
      if (!state.collected.has(keyOf(coin.x, coin.y))) drawCoin(coin.x, coin.y);
    });
    drawPlayer(state.player.x, state.player.y);
  }

  function updateHud() {
    coinEl.textContent = `${state.collected.size}/${coinSpots.length}`;
    stepEl.textContent = String(state.steps).padStart(2, '0');
    stateEl.textContent = state.mode;
  }

  function reset(mode = 'READY') {
    stopDemo();
    state.player = { ...start };
    state.collected.clear();
    state.steps = 0;
    state.mode = mode;
    updateHud();
    draw();
  }

  function stopDemo() {
    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  function move(dx, dy) {
    if (state.mode === 'CLEAR') return;
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (isWall(nx, ny)) return;
    if (state.mode === 'READY') state.mode = 'PLAY';
    state.player = { x: nx, y: ny };
    state.steps += 1;

    const here = keyOf(nx, ny);
    if (state.collected.has(here) === false && coinSpots.some((c) => keyOf(c.x, c.y) === here)) {
      state.collected.add(here);
    }

    if (nx === goal.x && ny === goal.y) {
      state.mode = state.collected.size === coinSpots.length ? 'CLEAR' : 'COINS!';
    }
    updateHud();
    draw();
  }

  function playDemo() {
    reset('DEMO');
    const path = buildDemoPath();
    if (!path || !path.length) {
      state.mode = 'NO ROUTE';
      updateHud();
      return;
    }
    let i = 0;
    const tick = () => {
      if (i >= path.length) return;
      const [dx, dy] = path[i++];
      move(dx, dy);
      state.timer = setTimeout(tick, 190);
    };
    tick();
  }

  playBtn.addEventListener('click', () => {
    reset('PLAY');
    canvas.focus({ preventScroll: true });
  });

  demoBtn.addEventListener('click', () => {
    playDemo();
    canvas.focus({ preventScroll: true });
  });

  window.addEventListener('keydown', (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.matches('input, textarea, select')) return;
    const box = section.getBoundingClientRect();
    const inView = box.top < innerHeight * 0.65 && box.bottom > innerHeight * 0.35;
    if (!inView) return;

    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      reset(state.mode === 'DEMO' ? 'DEMO' : 'READY');
      return;
    }
    const dir = DIRS[event.key];
    if (!dir) return;
    event.preventDefault();
    stopDemo();
    move(dir[0], dir[1]);
  });

  function updateNavTheme() {
    const box = section.getBoundingClientRect();
    const active = box.top <= innerHeight * 0.5 && box.bottom >= innerHeight * 0.5;
    document.body.classList.toggle('pixel-nav', active);
  }

  addEventListener('scroll', updateNavTheme, { passive: true });
  addEventListener('resize', updateNavTheme);
  updateNavTheme();
  reset();
})();
