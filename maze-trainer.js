/* 迷宫训练 2.0：DIY 迷宫 + Q-learning 自主训练 + 独立 / 多智能体速度对比 */
(() => {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const key = (x, y) => `${x},${y}`;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 上 右 下 左
  const ALPHA = 0.5;
  const GAMMA = 0.88;
  const STEP_COST = -1;
  const WALL_HIT = -6;
  const GOAL_REWARD = 100;
  const SHAPE = 2;
  const EPS_DECAY = 0.9;

  const DEFAULT_MAP = [
    '###########',
    '#S....#...#',
    '#.###.#.#.#',
    '#.#...#.#.#',
    '#.#.###.#.#',
    '#...#.....#',
    '###.#.###.#',
    '#.....#..G#',
    '###########'
  ];

  // ---------- 迷宫数据 ----------
  const maze = {
    rows: 9,
    cols: 11,
    walls: new Set(),
    start: { x: 1, y: 1 },
    goal: { x: 9, y: 7 }
  };

  function loadMap(map) {
    maze.rows = map.length;
    maze.cols = map[0].length;
    maze.walls = new Set();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (map[y][x] === '#') maze.walls.add(key(x, y));
        if (map[y][x] === 'S') maze.start = { x, y };
        if (map[y][x] === 'G') maze.goal = { x, y };
      }
    }
  }

  function isWall(x, y) {
    return x < 0 || y < 0 || x >= maze.cols || y >= maze.rows || maze.walls.has(key(x, y));
  }

  function walkableCount() {
    let n = 0;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) if (!isWall(x, y)) n++;
    }
    return n;
  }

  function bfsPath(from, to) {
    const q = [{ x: from.x, y: from.y, path: [] }];
    const seen = new Set([key(from.x, from.y)]);
    while (q.length) {
      const cur = q.shift();
      if (cur.x === to.x && cur.y === to.y) return cur.path;
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (isWall(nx, ny) || seen.has(k)) continue;
        seen.add(k);
        q.push({ x: nx, y: ny, path: [...cur.path, { x: nx, y: ny }] });
      }
    }
    return null;
  }

  function resizeMaze(newRows, newCols) {
    const oldWalls = maze.walls;
    maze.rows = newRows;
    maze.cols = newCols;
    maze.walls = new Set();
    oldWalls.forEach((k) => {
      const [x, y] = k.split(',').map(Number);
      if (x < newCols && y < newRows) maze.walls.add(k);
    });
    maze.start.x = clamp(maze.start.x, 0, newCols - 1);
    maze.start.y = clamp(maze.start.y, 0, newRows - 1);
    maze.goal.x = clamp(maze.goal.x, 0, newCols - 1);
    maze.goal.y = clamp(maze.goal.y, 0, newRows - 1);
    maze.walls.delete(key(maze.start.x, maze.start.y));
    maze.walls.delete(key(maze.goal.x, maze.goal.y));
    if (maze.start.x === maze.goal.x && maze.start.y === maze.goal.y) {
      maze.goal.x = clamp(newCols - 2, 0, newCols - 1);
    }
  }

  // ---------- 编辑器绘制 ----------
  const editCanvas = $('editCanvas');
  const editCtx = editCanvas.getContext('2d');
  const EDIT_CELL = 30;

  function drawEdit() {
    buildDistField();
    const cell = EDIT_CELL;
    editCanvas.width = maze.cols * cell;
    editCanvas.height = maze.rows * cell;
    const ctx = editCtx;
    ctx.fillStyle = '#080e24';
    ctx.fillRect(0, 0, editCanvas.width, editCanvas.height);
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const px = x * cell;
        const py = y * cell;
        if (isWall(x, y)) {
          ctx.fillStyle = '#4458a1';
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = '#263568';
          ctx.fillRect(px + 3, py + 3, cell - 6, cell - 6);
          ctx.fillStyle = '#5b70bd';
          ctx.fillRect(px + 3, py + 3, cell - 6, 3);
        } else {
          ctx.fillStyle = '#101a3d';
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = '#172555';
          ctx.fillRect(px + cell / 2 - 1, py + cell / 2 - 1, 2, 2);
        }
        ctx.strokeStyle = 'rgba(64,82,150,.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + .5, py + .5, cell - 1, cell - 1);
      }
    }
    drawMarker(ctx, maze.start.x, maze.start.y, '#7dffa8', 'S', cell);
    drawMarker(ctx, maze.goal.x, maze.goal.y, '#ff4fd8', 'G', cell);
    const total = walkableCount();
    $('editorStat').textContent = `墙 ${maze.walls.size} · 可走 ${total}`;
    const path = bfsPath(maze.start, maze.goal);
    const check = $('routeCheck');
    if (path) {
      check.className = 'route-check';
      check.textContent = `● 起点与终点连通，最短 ${path.length} 步，可以开始训练`;
    } else {
      check.className = 'route-check bad';
      check.textContent = '● 起点与终点被障碍隔开，请擦掉一些墙';
    }
  }

  function drawMarker(ctx, x, y, color, letter, cell) {
    const px = x * cell;
    const py = y * cell;
    ctx.fillStyle = color;
    ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#071022';
    ctx.font = `bold ${Math.floor(cell * 0.66)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, px + cell / 2, py + cell / 2 + 1);
  }

  function paintAt(x, y, tool) {
    if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return;
    if (tool === 'wall') {
      if ((x === maze.start.x && y === maze.start.y) || (x === maze.goal.x && y === maze.goal.y)) return;
      maze.walls.add(key(x, y));
    } else if (tool === 'erase') {
      maze.walls.delete(key(x, y));
    } else if (tool === 'start') {
      if (isWall(x, y) || (x === maze.goal.x && y === maze.goal.y)) return;
      maze.start = { x, y };
    } else if (tool === 'goal') {
      if (isWall(x, y) || (x === maze.start.x && y === maze.start.y)) return;
      maze.goal = { x, y };
    }
    invalidateTraining();
    drawEdit();
  }

  let currentTool = 'wall';
  document.querySelectorAll('.tool').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentTool = btn.dataset.tool;
    });
  });

  function cellFromEvent(e) {
    const rect = editCanvas.getBoundingClientRect();
    const sx = editCanvas.width / rect.width;
    const sy = editCanvas.height / rect.height;
    const px = (e.clientX - rect.left) * sx;
    const py = (e.clientY - rect.top) * sy;
    return { x: Math.floor(px / EDIT_CELL), y: Math.floor(py / EDIT_CELL) };
  }
  let painting = false;
  editCanvas.addEventListener('pointerdown', (e) => {
    painting = true;
    editCanvas.setPointerCapture(e.pointerId);
    const { x, y } = cellFromEvent(e);
    paintAt(x, y, currentTool);
  });
  editCanvas.addEventListener('pointermove', (e) => {
    if (!painting) return;
    const { x, y } = cellFromEvent(e);
    paintAt(x, y, currentTool);
  });
  editCanvas.addEventListener('pointerup', () => { painting = false; });
  editCanvas.addEventListener('pointercancel', () => { painting = false; });

  $('rowsRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('rowsVal').textContent = v;
    $('sizeText').textContent = `${v} × ${$('colsRange').value}`;
    resizeMaze(v, Number($('colsRange').value));
    invalidateTraining();
    drawEdit();
  });
  $('colsRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('colsVal').textContent = v;
    $('sizeText').textContent = `${$('rowsRange').value} × ${v}`;
    resizeMaze(Number($('rowsRange').value), v);
    invalidateTraining();
    drawEdit();
  });
  $('clearBtn').addEventListener('click', () => {
    maze.walls.clear();
    invalidateTraining();
    drawEdit();
  });
  $('defaultBtn').addEventListener('click', () => {
    loadMap(DEFAULT_MAP);
    $('rowsRange').value = maze.rows;
    $('colsRange').value = maze.cols;
    $('rowsVal').textContent = maze.rows;
    $('colsVal').textContent = maze.cols;
    $('sizeText').textContent = `${maze.rows} × ${maze.cols}`;
    invalidateTraining();
    drawEdit();
  });
  $('randomBtn').addEventListener('click', () => {
    const rows = Number($('rowsRange').value);
    const cols = Number($('colsRange').value);
    const map = [];
    for (let y = 0; y < rows; y++) {
      let row = '';
      for (let x = 0; x < cols; x++) {
        const border = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
        row += border ? '#' : Math.random() < 0.22 ? '#' : '.';
      }
      map.push(row);
    }
    const sx = 1, sy = 1, gx = cols - 2, gy = rows - 2;
    map[sy] = map[sy].substring(0, sx) + 'S' + map[sy].substring(sx + 1);
    map[gy] = map[gy].substring(0, gx) + 'G' + map[gy].substring(gx + 1);
    loadMap(map);
    // 挖通一条路，保证可训练
    const open = bfsPath(maze.start, maze.goal);
    if (!open) carvePath(map, sx, sy, gx, gy);
    loadMap(map);
    invalidateTraining();
    drawEdit();
  });

  function carvePath(map, sx, sy, gx, gy) {
    // 先用 BFS 只走"可挖"的格子（墙也能挖），找一条从 S 到 G 的捷径
    const q = [{ x: sx, y: sy, path: [] }];
    const seen = new Set([key(sx, sy)]);
    while (q.length) {
      const cur = q.shift();
      if (cur.x === gx && cur.y === gy) {
        cur.path.forEach((p) => {
          if (p.x === sx && p.y === sy) return;
          if (p.x === gx && p.y === gy) return;
          map[p.y] = map[p.y].substring(0, p.x) + '.' + map[p.y].substring(p.x + 1);
        });
        return;
      }
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (nx < 0 || ny < 0 || nx >= map[0].length || ny >= map.length || seen.has(k)) continue;
        seen.add(k);
        q.push({ x: nx, y: ny, path: [...cur.path, { x: nx, y: ny }] });
      }
    }
  }

  // ---------- Q-learning 引擎 ----------
  // 每个可走格到终点的最短步数场，用作奖励塑形（比曼哈顿距离更能绕开死胡同）
  let distField = null;
  function buildDistField() {
    const n = maze.rows * maze.cols;
    const d = new Int32Array(n).fill(9999);
    const g = maze.goal.y * maze.cols + maze.goal.x;
    d[g] = 0;
    const q = [g];
    for (let head = 0; head < q.length; head++) {
      const cur = q[head];
      const x = cur % maze.cols;
      const y = Math.floor(cur / maze.cols);
      const cd = d[cur];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (isWall(nx, ny)) continue;
        const ns = ny * maze.cols + nx;
        if (d[ns] > cd + 1) { d[ns] = cd + 1; q.push(ns); }
      }
    }
    distField = d;
  }

  function makeQ() {
    return new Float32Array(maze.rows * maze.cols * 4);
  }
  const qIndex = (s, a) => s * 4 + a;
  const stateOf = (x, y) => y * maze.cols + x;

  function bestAction(q, s) {
    let bestV = -Infinity;
    const ties = [];
    for (let a = 0; a < 4; a++) {
      const v = q[qIndex(s, a)];
      if (v > bestV + 1e-6) { bestV = v; ties.length = 0; ties.push(a); }
      else if (Math.abs(v - bestV) <= 1e-6) ties.push(a);
    }
    return ties[Math.floor(Math.random() * ties.length)];
  }

  function step(agent, q, eps) {
    const s = stateOf(agent.x, agent.y);
    let a;
    if (Math.random() < eps) a = Math.floor(Math.random() * 4);
    else a = bestAction(q, s);
    const [dx, dy] = DIRS[a];
    const nx = agent.x + dx;
    const ny = agent.y + dy;
    let reward = STEP_COST; // 每步小幅代价，鼓励尽快到达
    let done = false;
    if (isWall(nx, ny)) {
      reward = WALL_HIT;
    } else {
      // 用 BFS 距离场塑形：靠近终点加分、远离扣分，能绕开死胡同
      const oldDist = distField ? distField[s] : 9999;
      const newDist = distField ? distField[stateOf(nx, ny)] : 9999;
      reward += (oldDist - newDist) * SHAPE;
      agent.x = nx;
      agent.y = ny;
      agent.path.push({ x: nx, y: ny });
      agent.visited.add(key(nx, ny));
      if (nx === maze.goal.x && ny === maze.goal.y) {
        reward = GOAL_REWARD;
        done = true;
      }
    }
    const s2 = stateOf(agent.x, agent.y);
    let maxNext = 0;
    if (!done) for (let a2 = 0; a2 < 4; a2++) maxNext = Math.max(maxNext, q[qIndex(s2, a2)]);
    const idx = qIndex(s, a);
    q[idx] += ALPHA * (reward + GAMMA * maxNext - q[idx]);
    return done;
  }

  function makeRunner(sharedQ) {
    return {
      q: sharedQ || makeQ(),
      epsStart: 1,
      round: 0,
      episodes: 0,     // 累计探索的 episode 数（多智能体每轮 +3）
      steps: [],       // 每轮步数
      success: [],     // 每轮是否成功
      visited: new Set(),
      learnRound: null,
      lastPath: [],
      lastAgent: null
    };
  }

  function runEpisode(runner, agentCount, eps) {
    const q = runner.q;
    const optimal = bfsPath(maze.start, maze.goal);
    const maxSteps = Math.max((optimal ? optimal.length : maze.rows + maze.cols) * 3, maze.rows + maze.cols);
    let totalSteps = 0;
    let successCount = 0;
    const paths = [];
    for (let i = 0; i < agentCount; i++) {
      // 多智能体用相同探索率，差异只在“经验汇入同一张共享 Q 表”
      const agentEps = eps;
      const agent = {
        x: maze.start.x,
        y: maze.start.y,
        path: [{ x: maze.start.x, y: maze.start.y }],
        visited: runner.visited
      };
      let done = false;
      let s = 0;
      while (!done && s < maxSteps) {
        done = step(agent, q, agentEps);
        s++;
      }
      totalSteps += s;
      if (agent.x === maze.goal.x && agent.y === maze.goal.y) successCount++;
      paths.push(agent.path);
    }
    runner.lastPath = paths[paths.length - 1] || [];
    const lead = paths[0] ? paths[0][paths[0].length - 1] : maze.start;
    runner.lastAgent = { x: lead.x, y: lead.y };
    runner.round++;
    runner.episodes += agentCount;
    runner.steps.push(Math.round(totalSteps / agentCount));
    runner.success.push(successCount / agentCount);
    checkLearned(runner);
  }

  function checkLearned(runner) {
    if (runner.learnRound !== null || runner.round < 5) return;
    const optimal = bfsPath(maze.start, maze.goal);
    if (!optimal) return;
    const recent = runner.steps.slice(-5);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const recentSuccess = runner.success.slice(-5).reduce((a, b) => a + b, 0) / 5;
    if (avg <= Math.max(optimal.length * 1.25, optimal.length + 1) && recentSuccess >= 0.9) {
      runner.learnRound = runner.round;
    }
  }

  // ---------- 可视化 ----------
  function drawArena(canvas, runner, color) {
    if (!runner) {
      const ctx = canvas.getContext('2d');
      canvas.width = maze.cols * 22;
      canvas.height = maze.rows * 22;
      ctx.fillStyle = '#080e24';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const cell = 22;
    canvas.width = maze.cols * cell;
    canvas.height = maze.rows * cell;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#080e24';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const px = x * cell;
        const py = y * cell;
        if (isWall(x, y)) {
          ctx.fillStyle = '#1b2758';
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = '#334499';
          ctx.fillRect(px + 2, py + 2, cell - 4, 3);
        } else {
          ctx.fillStyle = '#0d1535';
          ctx.fillRect(px, py, cell, cell);
          const s = stateOf(x, y);
          let maxQ = 0;
          for (let a = 0; a < 4; a++) maxQ = Math.max(maxQ, runner.q[qIndex(s, a)]);
          if (maxQ > 0) {
            ctx.fillStyle = `rgba(92,232,255,${clamp(maxQ / 90, 0, .5)})`;
            ctx.fillRect(px, py, cell, cell);
          }
        }
      }
    }
    // 起点 / 终点
    ctx.fillStyle = '#7dffa8';
    ctx.fillRect(maze.start.x * cell + 2, maze.start.y * cell + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#ff4fd8';
    ctx.fillRect(maze.goal.x * cell + 2, maze.goal.y * cell + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#071022';
    ctx.font = `bold ${Math.floor(cell * 0.6)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', maze.start.x * cell + cell / 2, maze.start.y * cell + cell / 2 + 1);
    ctx.fillText('G', maze.goal.x * cell + cell / 2, maze.goal.y * cell + cell / 2 + 1);
    // 最后一条路径
    if (runner.lastPath && runner.lastPath.length > 1) {
      ctx.strokeStyle = runner.learnRound !== null ? color : 'rgba(255,216,90,.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      runner.lastPath.forEach((p, i) => {
        const cx = p.x * cell + cell / 2;
        const cy = p.y * cell + cell / 2;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
    // 当前 agent
    if (runner.lastAgent) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(runner.lastAgent.x * cell + 4, runner.lastAgent.y * cell + 4, cell - 8, cell - 8);
      ctx.fillStyle = color;
      ctx.fillRect(runner.lastAgent.x * cell + 7, runner.lastAgent.y * cell + 7, cell - 14, cell - 14);
    }
  }

  function drawCurve() {
    const canvas = $('curveCanvas');
    canvas.width = 900;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#080e24';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const padL = 40, padR = 14, padT = 14, padB = 28;
    const W = canvas.width - padL - padR;
    const H = canvas.height - padT - padB;
    const budget = Number($('budgetRange').value);
    const runners = [
      { r: soloRunner, color: '#5ce8ff', on: $('soloCheck').checked },
      { r: multiRunner, color: '#ff4fd8', on: $('multiCheck').checked }
    ].filter((o) => o.r && o.on);
    let maxY = 10;
    runners.forEach((o) => o.r.steps.forEach((v) => { maxY = Math.max(maxY, v); }));
    maxY = Math.ceil(maxY / 10) * 10;
    // 网格
    ctx.strokeStyle = '#1b2758';
    ctx.lineWidth = 1;
    ctx.font = '10px monospace';
    ctx.fillStyle = '#5e74a8';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (H * i) / 4;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(canvas.width - padR, y); ctx.stroke();
      ctx.fillText(String(Math.round(maxY * (1 - i / 4))), padL - 6, y);
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
      const x = padL + (W * i) / 5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + H); ctx.stroke();
      ctx.fillText(String(Math.round((budget * i) / 5)), x, canvas.height - 12);
    }
    // 曲线（移动平均，窗口 3）
    runners.forEach((o) => {
      ctx.strokeStyle = o.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const arr = o.r.steps;
      arr.forEach((v, i) => {
        const win = arr.slice(Math.max(0, i - 2), i + 1);
        const smooth = win.reduce((a, b) => a + b, 0) / win.length;
        const x = padL + (W * i) / Math.max(1, budget - 1);
        const y = padT + H * (1 - smooth / maxY);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    if (!runners.length) {
      ctx.fillStyle = '#5e74a8';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('勾选训练模式并开始训练后显示曲线', canvas.width / 2, canvas.height / 2);
    }
  }

  function updateMetrics() {
    const budget = Number($('budgetRange').value);
    const updateSide = (runner, prefix, enabled) => {
      if (!enabled) return;
      $(prefix + 'Ep').textContent = `${runner.round} / ${budget}`;
      const recent = runner.steps.slice(-8);
      const avg = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : '—';
      $(prefix + 'Steps').textContent = String(avg);
      const recentS = runner.success.slice(-10);
      const rate = recentS.length ? Math.round((recentS.reduce((a, b) => a + b, 0) / recentS.length) * 100) : 0;
      $(prefix + 'Rate').textContent = `${rate}%`;
      const cover = Math.round((runner.visited.size / Math.max(1, walkableCount())) * 100);
      $(prefix + 'Cover').textContent = `${cover}%`;
      const optimal = bfsPath(maze.start, maze.goal);
      if (runner.round && optimal) {
        const progress = typeof avg === 'number' ? clamp(Math.round((optimal.length / Math.max(1, avg)) * 100), 0, 100) : 0;
        $(prefix + 'LearnBar').style.width = `${progress}%`;
      }
      $(prefix + 'Note').textContent = runner.learnRound !== null
        ? `✓ 第 ${runner.learnRound} 轮学会稳定路线`
        : runner.round ? '仍在试错：正在用奖励修正 Q 值…' : '等待训练…';
    };
    updateSide(soloRunner, 'solo', $('soloCheck').checked);
    updateSide(multiRunner, 'multi', $('multiCheck').checked);
  }

  // 后期平均步数：反映“学成后”的实际效率，比二元“是否学会”更稳定
  function lateAvg(runner, n) {
    if (!runner || !runner.steps.length) return null;
    const tail = runner.steps.slice(-Math.min(n, runner.steps.length));
    return Math.round(tail.reduce((a, b) => a + b, 0) / tail.length);
  }

  function drawVerdict() {
    const box = $('verdict');
    const sOn = $('soloCheck').checked;
    const mOn = $('multiCheck').checked;
    if (!sOn && !mOn) {
      box.innerHTML = '<div class="verdict-empty">请至少勾选一种训练模式。</div>';
      return;
    }
    if ((sOn && !soloRunner) || (mOn && !multiRunner)) {
      box.innerHTML = '<div class="verdict-empty">开始训练后，这里会给出两种模式的速度对比结论。</div>';
      return;
    }
    const optimal = bfsPath(maze.start, maze.goal);
    const optLen = optimal ? optimal.length : 0;
    const sAvg = sOn ? lateAvg(soloRunner, 12) : null;
    const mAvg = mOn ? lateAvg(multiRunner, 12) : null;

    if (!sOn || !mOn) {
      const r = sOn ? soloRunner : multiRunner;
      const avg = sOn ? sAvg : mAvg;
      const name = sOn ? '独立训练' : '多智能体交互';
      box.innerHTML = `<div class="verdict-body">
        <div class="verdict-card win"><b>${name}</b><span>训练 ${r.round} 轮 · 后期平均 ${avg} 步</span></div>
        <div class="verdict-card"><b>最短路线</b><span>${optLen} 步</span></div>
        <div class="verdict-conclusion">只运行了一种模式。把另一个模式也勾上，就能在同一张迷宫上直接对比收敛速度。</div></div>`;
      return;
    }

    const sLrn = soloRunner.learnRound;
    const mLrn = multiRunner.learnRound;
    let conclusion;
    if (sLrn !== null && mLrn !== null) {
      if (mLrn < sLrn) conclusion = `多智能体第 <b>${mLrn}</b> 轮学会稳定路线，独立训练第 <b>${sLrn}</b> 轮才学会 —— 共享经验让收敛快了约 <b>${(sLrn / mLrn).toFixed(1)}×</b>。`;
      else if (sLrn < mLrn) conclusion = `这次独立训练第 <b>${sLrn}</b> 轮先学会，多智能体第 <b>${mLrn}</b> 轮学会。可再跑一次：Q-learning 有随机性，但多智能体共享经验通常更稳、更快。`;
      else conclusion = `两种模式都在第 <b>${sLrn}</b> 轮学会，这次打平。试着把迷宫画复杂一些，差距会更明显。`;
    } else if (mLrn !== null) {
      conclusion = `多智能体第 <b>${mLrn}</b> 轮就学会了稳定路线，独立训练到 ${soloRunner.round} 轮仍未稳定 —— 这正是多智能体共享经验带来的加速。`;
    } else if (sLrn !== null) {
      conclusion = `独立训练第 <b>${sLrn}</b> 轮学会，多智能体本轮尚未稳定（可再跑一次）。通常多智能体收敛更快。`;
    } else {
      conclusion = `两种模式都还在收敛中，但后期平均步数已能看出差距。增大预算或把迷宫画简单些，能更快看到「学会」的轮次。`;
    }
    const mWins = mLrn !== null && (sLrn === null || mLrn <= sLrn) || (mLrn === null && sLrn === null && mAvg !== null && sAvg !== null && mAvg <= sAvg);
    const sWins = sLrn !== null && mLrn === null;
    box.innerHTML = `
      <div class="verdict-body">
        <div class="verdict-card ${sWins ? 'win' : ''}"><b>独立训练</b><span>${sLrn !== null ? `第 ${sLrn} 轮学会` : `后期平均 ${sAvg} 步`}</span></div>
        <div class="verdict-card ${mWins ? 'win' : ''}"><b>多智能体交互</b><span>${mLrn !== null ? `第 ${mLrn} 轮学会` : `后期平均 ${mAvg} 步`}</span></div>
        <div class="verdict-card"><b>每轮计算量</b><span>独立 1× · 多智能体 3×</span></div>
        <div class="verdict-conclusion">${conclusion} 多智能体每轮投入 3 个探索者把经验汇入同一张 Q 表，用更多计算换来了更快的收敛 —— 这也是评估智能体时必须写清「训练预算」的原因。</div>
      </div>`;
  }

  // ---------- 训练循环 ----------
  let soloRunner = null;
  let multiRunner = null;
  let timer = null;
  let running = false;
  let paused = false;

  function invalidateTraining() {
    stopTraining();
    soloRunner = null;
    multiRunner = null;
    timer = null;
    $('trainStatus').textContent = '迷宫已修改，学习已重置 · 点开始重新训练';
    $('trainBtn').disabled = false;
    $('pauseBtn').disabled = true;
    drawArena($('soloCanvas'), null);
    drawArena($('multiCanvas'), null);
    drawCurve();
    drawVerdict();
    updateSideDisabled();
  }

  function updateSideDisabled() {
    $('soloCell').classList.toggle('disabled', !$('soloCheck').checked);
    $('multiCell').classList.toggle('disabled', !$('multiCheck').checked);
  }

  function syncCheck() {
    updateSideDisabled();
    if (!running) drawVerdict();
  }
  $('soloCheck').addEventListener('change', syncCheck);
  $('multiCheck').addEventListener('change', syncCheck);

  function buildRunners() {
    if ($('soloCheck').checked) soloRunner = makeRunner();
    else soloRunner = null;
    if ($('multiCheck').checked) {
      const shared = makeQ();
      multiRunner = makeRunner(shared); // 三个智能体共享同一张 Q 表
    } else multiRunner = null;
  }

  function tick() {
    if (!running || paused) return;
    const budget = Number($('budgetRange').value);
    const sOn = $('soloCheck').checked;
    const mOn = $('multiCheck').checked;
    const round = (sOn && soloRunner ? soloRunner.round : 0) || (mOn && multiRunner ? multiRunner.round : 0);
    if (round >= budget) { finish(); return; }
    const eps0 = Number($('epsRange').value) / 100;
    // 探索率按各自实际跑过的 episode 数衰减：多智能体每轮 3 次探索，收敛更快
    const epsFor = (runner) => Math.max(0.05, eps0 * Math.pow(EPS_DECAY, runner ? runner.episodes : 0));
    if (sOn && soloRunner) runEpisode(soloRunner, 1, epsFor(soloRunner));
    if (mOn && multiRunner) runEpisode(multiRunner, 3, epsFor(multiRunner));
    if (sOn && soloRunner) drawArena($('soloCanvas'), soloRunner, '#5ce8ff');
    if (mOn && multiRunner) drawArena($('multiCanvas'), multiRunner, '#ff4fd8');
    updateMetrics();
    drawCurve();
    const shownEps = sOn && soloRunner ? epsFor(soloRunner) : epsFor(multiRunner);
    $('trainStatus').textContent = `训练中 · 第 ${round + 1} / ${budget} 轮 · ε=${shownEps.toFixed(2)}`;
    const speed = Number($('speedRange').value);
    const delay = Math.round(420 / speed);
    timer = setTimeout(tick, delay);
  }

  function startTraining() {
    if (!$('soloCheck').checked && !$('multiCheck').checked) {
      $('trainStatus').textContent = '请先勾选至少一种训练模式';
      return;
    }
    if (!bfsPath(maze.start, maze.goal)) {
      $('trainStatus').textContent = '起点与终点不连通，请先修改迷宫';
      return;
    }
    if (soloRunner || multiRunner) {
      // 继续已暂停的训练
      running = true;
      paused = false;
      $('trainBtn').disabled = true;
      $('pauseBtn').disabled = false;
      $('trainStatus').textContent = '继续训练…';
      tick();
      return;
    }
    buildRunners();
    running = true;
    paused = false;
    $('trainBtn').disabled = true;
    $('pauseBtn').disabled = false;
    $('trainStatus').textContent = '训练中…';
    drawVerdict();
    tick();
  }

  function stopTraining() {
    running = false;
    paused = false;
    if (timer) { clearTimeout(timer); timer = null; }
    $('trainBtn').disabled = false;
    $('pauseBtn').disabled = true;
  }

  function finish() {
    stopTraining();
    drawVerdict();
    $('trainStatus').textContent = '完成 · 已在对比区生成速度结论';
  }

  $('trainBtn').addEventListener('click', startTraining);
  $('pauseBtn').addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    $('pauseBtn').textContent = paused ? '▶ 继续' : '⏸ 暂停';
    $('trainStatus').textContent = paused ? '已暂停' : '继续训练…';
    if (!paused) tick();
  });
  $('resetTrainBtn').addEventListener('click', () => {
    stopTraining();
    soloRunner = null;
    multiRunner = null;
    $('pauseBtn').textContent = '⏸ 暂停';
    drawArena($('soloCanvas'), null);
    drawArena($('multiCanvas'), null);
    updateSideDisabled();
    ['soloEp','soloSteps','soloRate','soloCover','multiEp','multiSteps','multiRate','multiCover'].forEach((id) => {
      $(id).textContent = id.endsWith('Rate') || id.endsWith('Cover') ? '0%' : id.endsWith('Ep') ? '0' : '—';
    });
    $('soloLearnBar').style.width = '0%';
    $('multiLearnBar').style.width = '0%';
    $('soloNote').textContent = '等待训练…';
    $('multiNote').textContent = '等待训练…';
    drawCurve();
    drawVerdict();
    $('trainStatus').textContent = '学习已重置 · 点开始重新训练';
  });
  $('budgetRange').addEventListener('input', (e) => { $('budgetVal').textContent = e.target.value; });
  $('speedRange').addEventListener('input', (e) => { $('speedVal').textContent = e.target.value; });
  $('epsRange').addEventListener('input', (e) => { $('epsVal').textContent = e.target.value; });

  // ---------- 初始化 ----------
  loadMap(DEFAULT_MAP);
  drawEdit();
  drawArena($('soloCanvas'), null);
  drawArena($('multiCanvas'), null);
  drawCurve();
  drawVerdict();
  updateSideDisabled();
})();
