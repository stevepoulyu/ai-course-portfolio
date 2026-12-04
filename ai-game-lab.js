// AI 游戏探索二级页：四个课件主题的可交互演示 + 工坊配置器
(() => {
  const active = { tab: 'chess' };

  // ===== 主题切换 =====
  const tabs = [...document.querySelectorAll('.lab-tab')];
  const panels = [...document.querySelectorAll('.lab-panel')];
  function activateTab(name) {
    active.tab = name;
    tabs.forEach((btn) => {
      const on = btn.dataset.tab === name;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    panels.forEach((panel) => {
      const on = panel.dataset.panel === name;
      panel.classList.toggle('active', on);
      panel.hidden = !on;
    });
  }
  tabs.forEach((btn) => btn.addEventListener('click', () => activateTab(btn.dataset.tab)));
  activateTab('chess');

  // ===== 01 下棋：极小极大 + Alpha-Beta 剪枝 =====
  const ticCells = [...document.querySelectorAll('.tic-cell')];
  const ticNodes = document.getElementById('ticNodes');
  const ticPrunes = document.getElementById('ticPrunes');
  const ticResult = document.getElementById('ticResult');
  const ticStatus = document.getElementById('ticStatus');
  const ticReset = document.getElementById('ticReset');
  const TIC_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  let ticBoard = Array(9).fill('');
  let ticOver = false;

  function ticWinner(b) {
    for (const line of TIC_LINES) {
      const [i, j, k] = line;
      if (b[i] && b[i] === b[j] && b[i] === b[k]) return { player: b[i], line };
    }
    return b.every(Boolean) ? { player: 'DRAW', line: [] } : null;
  }

  function ticRender(line = []) {
    ticCells.forEach((cell, i) => {
      const mark = ticBoard[i];
      cell.textContent = mark;
      cell.className = 'tic-cell' + (mark ? ' ' + mark.toLowerCase() : '') + (line.includes(i) ? ' win' : '');
      cell.disabled = ticOver || Boolean(mark);
    });
  }

  function ticMinimax(b, depth, maximizing, alpha, beta, stats) {
    stats.nodes += 1;
    const result = ticWinner(b);
    if (result) {
      if (result.player === 'O') return 10 - depth;
      if (result.player === 'X') return depth - 10;
      return 0;
    }
    if (maximizing) {
      let best = -Infinity;
      for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = 'O';
        const score = ticMinimax(b, depth + 1, false, alpha, beta, stats);
        b[i] = '';
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) { stats.prunes += 1; break; }
      }
      return best;
    }
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = 'X';
      const score = ticMinimax(b, depth + 1, true, alpha, beta, stats);
      b[i] = '';
      best = Math.min(best, score);
      beta = Math.min(beta, best);
      if (beta <= alpha) { stats.prunes += 1; break; }
    }
    return best;
  }

  function ticFinish(result) {
    ticOver = true;
    ticResult.textContent = result.player === 'DRAW' ? '平局' : (result.player === 'X' ? '你赢了' : 'AI 赢了');
    ticStatus.textContent = '棋局结束';
  }

  function ticAI() {
    const stats = { nodes: 0, prunes: 0 };
    let best = -Infinity;
    let candidates = [];
    for (let i = 0; i < 9; i++) {
      if (ticBoard[i]) continue;
      ticBoard[i] = 'O';
      const score = ticMinimax(ticBoard, 0, false, -Infinity, Infinity, stats);
      ticBoard[i] = '';
      if (score > best) { best = score; candidates = [i]; }
      else if (score === best) candidates.push(i);
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    ticBoard[pick] = 'O';
    ticNodes.textContent = String(stats.nodes);
    ticPrunes.textContent = String(stats.prunes);
    const result = ticWinner(ticBoard);
    if (result) ticFinish(result);
    ticRender(result ? result.line : []);
  }

  ticCells.forEach((cell) => {
    cell.addEventListener('click', () => {
      const i = Number(cell.dataset.cell);
      if (ticOver || ticBoard[i]) return;
      ticBoard[i] = 'X';
      const result = ticWinner(ticBoard);
      if (result) {
        ticFinish(result);
        ticRender(result.line);
        return;
      }
      ticAI();
    });
  });

  ticReset.addEventListener('click', () => {
    ticBoard = Array(9).fill('');
    ticOver = false;
    ticNodes.textContent = '0';
    ticPrunes.textContent = '0';
    ticResult.textContent = '进行中';
    ticStatus.textContent = '你执 X，AI 执 O';
    ticRender();
  });
  ticRender();

  // ===== 02 强化学习：接球 Q-learning =====
  const rlCanvas = document.getElementById('rlCanvas');
  const rlCtx = rlCanvas.getContext('2d');
  const rlEpisodeEl = document.getElementById('rlEpisode');
  const rlRewardEl = document.getElementById('rlReward');
  const rlActionEl = document.getElementById('rlAction');
  const rlEpsilonNow = document.getElementById('rlEpsilonNow');
  const rlEps = document.getElementById('rlEps');
  const rlAgentBtn = document.getElementById('rlAgentBtn');
  const rlModeText = document.getElementById('rlModeText');
  const rlResetBtn = document.getElementById('rlReset');
  const rlLeft = document.getElementById('rlLeft');
  const rlRight = document.getElementById('rlRight');
  const ACTION_NAMES = ['左移', '不动', '右移'];
  const rl = {
    mode: 'MANUAL', eps: 0.3, q: Array(24).fill(0),
    episode: 0, total: 0, lastAction: '—',
    ball: { x: 180, y: 20, vy: 2.4 }, paddle: 180, manualDir: 0
  };

  function rlResetBall() {
    rl.ball = { x: 28 + Math.random() * 304, y: 18, vy: 2.1 + Math.random() * 0.9 };
  }

  function rlStateOf(x) {
    return Math.max(0, Math.min(7, Math.floor(x / 45)));
  }

  function rlChooseAction(s) {
    if (Math.random() < rl.eps) return Math.floor(Math.random() * 3);
    const base = s * 3;
    let best = rl.q[base], pick = 0;
    for (let a = 1; a < 3; a++) {
      if (rl.q[base + a] > best) { best = rl.q[base + a]; pick = a; }
    }
    return pick;
  }

  function rlApplyAction(a) {
    rl.paddle = Math.max(30, Math.min(330, rl.paddle + (a - 1) * 7));
  }

  function rlDraw() {
    const c = rlCtx;
    c.fillStyle = '#080e24';
    c.fillRect(0, 0, rlCanvas.width, rlCanvas.height);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#ff4fd8' : '#5ce8ff';
      c.fillRect(20 + i * 42, 32, 30, 10);
    }
    c.fillStyle = '#dce8ff';
    c.fillRect(Math.round(rl.ball.x) - 5, Math.round(rl.ball.y) - 5, 10, 10);
    c.fillStyle = '#7dffa8';
    c.fillRect(Math.round(rl.paddle) - 28, 190, 56, 10);
    c.fillStyle = '#263568';
    c.fillRect(0, 202, rlCanvas.width, 2);
    c.fillStyle = '#8297c4';
    c.font = '12px monospace';
    c.fillText(rl.mode === 'AGENT' ? 'AGENT LEARNING' : 'MANUAL CONTROL', 12, 18);
  }

  function rlUpdateStats() {
    rlEpisodeEl.textContent = String(rl.episode);
    rlRewardEl.textContent = String(rl.total);
    rlActionEl.textContent = rl.lastAction;
    rlEpsilonNow.textContent = rl.eps.toFixed(2);
  }

  function rlStep() {
    const s = rlStateOf(rl.ball.x);
    let a;
    if (rl.mode === 'AGENT') {
      a = rlChooseAction(s);
      rlApplyAction(a);
    } else {
      a = rl.manualDir < 0 ? 0 : (rl.manualDir > 0 ? 2 : 1);
      rlApplyAction(a);
    }
    rl.lastAction = ACTION_NAMES[a];
    rl.ball.y += rl.ball.vy;

    if (rl.ball.y >= 184) {
      const hit = Math.abs(rl.ball.x - rl.paddle) < 32;
      const reward = hit ? 1 : -1;
      rlResetBall();
      if (rl.mode === 'AGENT') {
        const nextS = rlStateOf(rl.ball.x);
        const idx = s * 3 + a;
        const maxNext = Math.max(rl.q[nextS * 3], rl.q[nextS * 3 + 1], rl.q[nextS * 3 + 2]);
        rl.q[idx] += 0.25 * (reward + 0.9 * maxNext - rl.q[idx]);
      }
      rl.episode += 1;
      rl.total += reward;
      rl.lastAction = `${ACTION_NAMES[a]} ${reward > 0 ? '+1' : '-1'}`;
    }
    rlDraw();
    rlUpdateStats();
  }

  function rlLoop() {
    if (!document.hidden && active.tab === 'rl') rlStep();
    requestAnimationFrame(rlLoop);
  }
  requestAnimationFrame(rlLoop);

  rlEps.addEventListener('input', () => { rl.eps = Number(rlEps.value) / 100; rlUpdateStats(); });
  rlAgentBtn.addEventListener('click', () => {
    rl.mode = rl.mode === 'AGENT' ? 'MANUAL' : 'AGENT';
    rlAgentBtn.textContent = rl.mode === 'AGENT' ? '切回手动' : '切换智能体';
    rlModeText.textContent = rl.mode === 'AGENT' ? '智能体学习中' : '手动模式';
    rl.manualDir = 0;
  });
  rlResetBtn.addEventListener('click', () => {
    rl.q = Array(24).fill(0);
    rl.episode = 0; rl.total = 0; rl.lastAction = '—'; rl.paddle = 180;
    rlResetBall(); rlUpdateStats(); rlDraw();
  });
  function bindHold(el, dir) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); rl.manualDir = dir; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => el.addEventListener(evt, () => { rl.manualDir = 0; }));
  }
  bindHold(rlLeft, -1);
  bindHold(rlRight, 1);
  rlDraw(); rlUpdateStats();

  // ===== 03 多智能体：捉迷藏对抗 =====
  const multiCanvas = document.getElementById('multiCanvas');
  const multiCtx = multiCanvas.getContext('2d');
  const multiStateEl = document.getElementById('multiState');
  const multiStepsEl = document.getElementById('multiSteps');
  const multiDistEl = document.getElementById('multiDist');
  const multiResetBtn = document.getElementById('multiReset');
  const multiToolBtn = document.getElementById('multiTool');
  const multi = {
    cols: 9, rows: 7, cw: 36, ch: 28, ox: 18, oy: 12,
    walls: new Set(['2,1', '2,2', '6,4', '6,5']),
    toolWalls: ['4,2', '4,3', '4,4'],
    tool: false, seeker: { x: 1, y: 5 }, hider: { x: 7, y: 1 }, steps: 0, caught: false
  };

  function multiWallSet() {
    const set = new Set(multi.walls);
    if (multi.tool) multi.toolWalls.forEach((k) => set.add(k));
    return set;
  }

  function multiValid(x, y, walls) {
    return x >= 0 && y >= 0 && x < multi.cols && y < multi.rows && !walls.has(`${x},${y}`);
  }

  function multiDistances(walls) {
    const dist = Array.from({ length: multi.rows }, () => Array(multi.cols).fill(Infinity));
    const queue = [{ x: multi.seeker.x, y: multi.seeker.y, d: 0 }];
    dist[multi.seeker.y][multi.seeker.x] = 0;
    while (queue.length) {
      const cur = queue.shift();
      for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (!multiValid(nx, ny, walls) || dist[ny][nx] !== Infinity) continue;
        dist[ny][nx] = cur.d + 1;
        queue.push({ x: nx, y: ny, d: cur.d + 1 });
      }
    }
    return dist;
  }

  function multiDraw() {
    const c = multiCtx;
    const walls = multiWallSet();
    c.fillStyle = '#080e24';
    c.fillRect(0, 0, multiCanvas.width, multiCanvas.height);
    for (let y = 0; y < multi.rows; y++) {
      for (let x = 0; x < multi.cols; x++) {
        const px = multi.ox + x * multi.cw, py = multi.oy + y * multi.ch;
        const key = `${x},${y}`;
        c.fillStyle = '#101a3d';
        c.fillRect(px, py, multi.cw - 2, multi.ch - 2);
        c.strokeStyle = '#1d2a58';
        c.strokeRect(px + .5, py + .5, multi.cw - 3, multi.ch - 3);
        if (walls.has(key)) {
          c.fillStyle = multi.tool && multi.toolWalls.includes(key) ? '#ffd85a' : '#34478b';
          c.fillRect(px + 3, py + 3, multi.cw - 8, multi.ch - 8);
        }
      }
    }
    const hx = multi.ox + multi.hider.x * multi.cw, hy = multi.oy + multi.hider.y * multi.ch;
    c.fillStyle = '#5ce8ff';
    c.fillRect(hx + 8, hy + 6, 20, 16);
    c.fillStyle = '#0a1029';
    c.fillRect(hx + 13, hy + 11, 3, 3);
    c.fillRect(hx + 21, hy + 11, 3, 3);

    const sx = multi.ox + multi.seeker.x * multi.cw, sy = multi.oy + multi.seeker.y * multi.ch;
    c.fillStyle = '#ff8ee4';
    c.fillRect(sx + 8, sy + 6, 20, 16);
    c.fillStyle = '#0a1029';
    c.fillRect(sx + 13, sy + 11, 3, 3);
    c.fillRect(sx + 21, sy + 11, 3, 3);
    c.fillStyle = '#ffd85a';
    c.fillRect(sx + 15, sy + 3, 6, 3);
  }

  function multiUpdate() {
    const walls = multiWallSet();
    const dist = multiDistances(walls);
    const d = dist[multi.hider.y][multi.hider.x];
    multiDistEl.textContent = Number.isFinite(d) ? String(d) : '—';
    multiStepsEl.textContent = String(multi.steps);
    multiStateEl.textContent = multi.caught ? '抓到了！' : '对抗中';
    multiDraw();
  }

  function multiReset() {
    multi.seeker = { x: 1, y: 5 };
    multi.hider = { x: 7, y: 1 };
    multi.steps = 0;
    multi.caught = false;
    multiUpdate();
  }

  function multiMove(dx, dy) {
    if (multi.caught) return;
    const walls = multiWallSet();
    const nx = multi.seeker.x + dx, ny = multi.seeker.y + dy;
    if (!multiValid(nx, ny, walls)) return;
    multi.seeker = { x: nx, y: ny };
    multi.steps += 1;
    if (multi.seeker.x === multi.hider.x && multi.seeker.y === multi.hider.y) {
      multi.caught = true;
      multiUpdate();
      return;
    }
    const dist = multiDistances(walls);
    const current = dist[multi.hider.y][multi.hider.x];
    let best = current, choices = [];
    for (const [hx, hy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      const tx = multi.hider.x + hx, ty = multi.hider.y + hy;
      if (!multiValid(tx, ty, walls)) continue;
      if (tx === multi.seeker.x && ty === multi.seeker.y) continue;
      if (dist[ty][tx] > best) { best = dist[ty][tx]; choices = [{ x: tx, y: ty }]; }
      else if (dist[ty][tx] === best) choices.push({ x: tx, y: ty });
    }
    if (choices.length) multi.hider = choices[Math.floor(Math.random() * choices.length)];
    const manhattan = Math.abs(multi.seeker.x - multi.hider.x) + Math.abs(multi.seeker.y - multi.hider.y);
    if (manhattan <= 1) multi.caught = true;
    multiUpdate();
  }

  multiResetBtn.addEventListener('click', multiReset);
  multiToolBtn.addEventListener('click', () => {
    multi.tool = !multi.tool;
    multiToolBtn.textContent = `工具挡板：${multi.tool ? '开' : '关'}`;
    multiReset();
  });
  multiReset();

  // ===== 04 智能体评估 =====
  const evalCalc = document.getElementById('evalCalc');
  const evalBudget = document.getElementById('evalBudget');
  const evalBudgetText = document.getElementById('evalBudgetText');
  const evalBars = document.getElementById('evalBars');
  const evalAvg = document.getElementById('evalAvg');
  const evalEff = document.getElementById('evalEff');

  function calcEval() {
    const rows = [1, 2, 3].map((i) => {
      const r = Number(document.getElementById(`rand${i}`).value);
      const h = Number(document.getElementById(`human${i}`).value);
      const a = Number(document.getElementById(`agent${i}`).value);
      const raw = h !== r ? ((a - r) / (h - r)) * 100 : 0;
      const norm = Number.isFinite(raw) ? Math.max(-100, Math.min(100, raw)) : 0;
      return { name: `GAME ${'ABC'[i - 1]}`, norm };
    });
    const avg = rows.reduce((sum, row) => sum + row.norm, 0) / rows.length;
    const budget = Number(evalBudget.value);
    evalBudgetText.textContent = `${budget} 百万帧`;
    evalBars.innerHTML = rows.map((row) => {
      const width = Math.max(0, Math.min(100, row.norm));
      return `<div class="eval-bar-row"><span>${row.name}</span><div class="eval-bar-track"><div class="eval-bar-fill ${row.norm >= 70 ? 'good' : ''}" style="width:${width}%"></div></div><span>${row.norm.toFixed(0)}%</span></div>`;
    }).join('');
    evalAvg.textContent = `${avg.toFixed(1)}%`;
    evalEff.textContent = `${(avg / budget).toFixed(2)}% / M`;
  }
  evalBudget.addEventListener('input', () => { evalBudgetText.textContent = `${evalBudget.value} 百万帧`; });
  evalCalc.addEventListener('click', calcEval);
  calcEval();

  // ===== 板块二：我的游戏 · GTA 6 NPC 态度引擎 =====
  const gtaDialogues = {
    vendor: {
      hostile: ['你再来我就叫人了！', '我记着你呢，别靠近。'],
      wary: ['想买什么？别乱碰。', '你到底要干嘛？'],
      neutral: ['看看今天的新货？', '嘿，要点什么？'],
      friendly: ['老朋友！给你留了好东西。', '今天给你算便宜点！']
    },
    rider: {
      hostile: ['再敢靠近试试！', '我这人记仇，别来烦我。'],
      wary: ['别挡路，我要走了。', '你找我有事？'],
      neutral: ['哟，哥们。', '有话快说。'],
      friendly: ['你还算讲道理，兜一圈？', '下次带你飙一段。']
    },
    cop: {
      hostile: ['站住！别再往前走。', '我已经记下你了。'],
      wary: ['这里最近不太平，注意点。', '有什么事？'],
      neutral: ['巡逻中，没事别逗留。', '晚上好好开车。'],
      friendly: ['不错，继续保持。', '需要帮忙就喊我。']
    }
  };
  const gtaSpecial = {
    steal: { vendor: '抢劫啦！有人抢东西！', rider: '我的车！你给我站住！', cop: '停下！把东西放下，手放视线内！' },
    taunt: { vendor: '你嘴放干净点！', rider: '想打架是不是？', cop: '别找麻烦，先生。' }
  };
  const gtaActions = [
    { id: 'wave', label: '打招呼', hint: '善意示意', reward: { vendor: 7, rider: 5, cop: 3 }, alert: 0 },
    { id: 'tip', label: '给小费', hint: '花钱换好感', reward: { vendor: 12, rider: 6, cop: 2 }, alert: 0 },
    { id: 'help', label: '帮忙', hint: '解决麻烦', reward: { vendor: 10, rider: 9, cop: 14 }, alert: -2 },
    { id: 'taunt', label: '挑衅', hint: '语言冲突', reward: { vendor: -15, rider: -19, cop: -22 }, alert: 12 },
    { id: 'steal', label: '抢车', hint: '严重违法', reward: { vendor: -22, rider: -28, cop: -32 }, alert: 28 },
    { id: 'ignore', label: '无视', hint: '冷处理', reward: { vendor: -3, rider: -3, cop: -1 }, alert: 1 }
  ];
  const gta = {
    npcs: [
      { id: 'vendor', name: '街头小贩', color: '#ffd85a', attitude: 8, history: [8] },
      { id: 'rider', name: '摩托骑手', color: '#ff8ee4', attitude: -4, history: [-4] },
      { id: 'cop', name: '巡逻警察', color: '#5ce8ff', attitude: 0, history: [0] }
    ],
    selected: 'vendor', interactions: 0, totalReward: 0, alert: 0,
    usedActions: new Set(), tiersVisited: new Set(), memory: [],
    branch: '等待你的第一个行为', dialogue: '“今天想看点什么？”'
  };

  function gtaTier(value) {
    if (value <= -40) return { key: 'hostile', label: '敌对', color: '#ff4fd8' };
    if (value < 0) return { key: 'wary', label: '警惕', color: '#ff9b6b' };
    if (value < 40) return { key: 'neutral', label: '中立', color: '#5ce8ff' };
    return { key: 'friendly', label: '友好', color: '#7dffa8' };
  }

  function gtaDrawScene() {
    const canvas = document.getElementById('gtaCanvas');
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    [['#241a4d', 0, 40], ['#42235e', 40, 72], ['#a94279', 72, 104], ['#ff9b6b', 104, 132]]
      .forEach(([color, y0, y1]) => { c.fillStyle = color; c.fillRect(0, y0, W, y1 - y0); });
    c.fillStyle = '#ffe7a3';
    c.beginPath(); c.arc(370, 86, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#dc6673';
    for (let y = 90; y < 116; y += 6) c.fillRect(340, y, 60, 2);
    for (let i = 0; i < 14; i++) {
      const bx = i * 36, bh = 20 + ((i * 17) % 30);
      c.fillStyle = '#3b2352'; c.fillRect(bx, 132 - bh, 30, bh);
      c.fillStyle = i % 2 ? '#ffd85a' : '#7de7ff';
      for (let wy = 132 - bh + 6; wy < 128; wy += 9) c.fillRect(bx + 6, wy, 4, 3);
    }
    c.fillStyle = '#10162f'; c.fillRect(0, 132, W, H - 132);
    c.fillStyle = '#2a3568'; c.fillRect(0, 132, W, 3);
    c.fillStyle = '#1a2448';
    for (let y = 142; y < H; y += 12) c.fillRect(0, y, W, 1);
    function palm(px, py) {
      c.fillStyle = '#6b3b52';
      for (let i = 0; i < 52; i += 4) c.fillRect(px + i / 5, py - i, 4, 4);
      c.fillStyle = '#2a7a6e';
      const tx = px + 10, ty = py - 52;
      [[-20,-6],[-14,-14],[-6,-20],[6,-20],[14,-14],[20,-6]].forEach(([dx, dy]) => c.fillRect(tx + dx / 2, ty + dy / 2, 8, 4));
    }
    palm(26, 214); palm(452, 220);
    c.fillStyle = '#d94f8c'; c.fillRect(186, 196, 128, 26);
    c.fillStyle = '#7de7ff'; c.fillRect(204, 180, 92, 18);
    c.fillStyle = '#1d2a58'; c.fillRect(210, 184, 80, 12);
    c.fillStyle = '#080e24'; c.fillRect(196, 218, 20, 10); c.fillRect(282, 218, 20, 10);
    function person(x, y, color, accent) {
      c.fillStyle = accent; c.fillRect(x + 6, y - 38, 20, 16);
      c.fillStyle = color; c.fillRect(x + 2, y - 22, 28, 24);
      c.fillStyle = '#0a1029'; c.fillRect(x + 8, y - 33, 3, 3); c.fillRect(x + 21, y - 33, 3, 3);
      c.fillStyle = '#10162f'; c.fillRect(x + 5, y + 2, 8, 14); c.fillRect(x + 19, y + 2, 8, 14);
    }
    person(100, 196, '#5ce8ff', '#ffd85a');
    const npc = gta.npcs.find((n) => n.id === gta.selected);
    const tier = gtaTier(npc.attitude);
    person(344, 196, npc.color, tier.color);
    c.fillStyle = '#0a1029'; c.fillRect(322, 142, 72, 10);
    c.fillStyle = '#34478b'; c.fillRect(324, 144, 68, 6);
    const half = Math.round(34 * Math.abs(npc.attitude) / 100);
    c.fillStyle = tier.color;
    if (npc.attitude >= 0) c.fillRect(358, 144, half, 6); else c.fillRect(358 - half, 144, half, 6);
    c.fillStyle = '#eaf6ff'; c.fillRect(357, 143, 2, 8);
    const text = gta.dialogue.replace(/[“”]/g, '');
    c.font = '12px "Zpix Local", monospace';
    const lines = [];
    for (let i = 0; i < text.length; i += 14) lines.push(text.slice(i, i + 14));
    const bw = 200, bh = 16 + lines.length * 16, bx = 246, by = 126 - bh;
    c.fillStyle = '#0d1638'; c.fillRect(bx, by, bw, bh);
    c.strokeStyle = '#ffd85a'; c.lineWidth = 2; c.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    c.fillStyle = '#fff';
    lines.forEach((line, i) => c.fillText(line, bx + 8, by + 16 + i * 16));
    c.fillStyle = '#5ce8ff'; c.fillText('YOU', 86, 226);
    c.fillStyle = tier.color; c.fillText(tier.label, 364, 226);
  }

  function gtaDrawSpark() {
    const canvas = document.getElementById('gtaSpark');
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    c.fillStyle = '#080e24'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#263568'; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
    const npc = gta.npcs.find((n) => n.id === gta.selected);
    const slice = npc.history.slice(-40);
    if (slice.length < 2) return;
    const step = W / (slice.length - 1);
    c.strokeStyle = gtaTier(npc.attitude).color; c.lineWidth = 2; c.beginPath();
    slice.forEach((value, i) => {
      const x = i * step, y = H / 2 - (value / 100) * (H / 2 - 4);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    });
    c.stroke();
  }

  function gtaRenderNpcs() {
    const host = document.getElementById('gtaNpcList');
    host.innerHTML = gta.npcs.map((n) => {
      const tier = gtaTier(n.attitude);
      const half = Math.abs(n.attitude) / 2;
      const left = n.attitude >= 0 ? 50 : 50 - half;
      return `<button type="button" class="gta-npc ${n.id === gta.selected ? 'active' : ''}" data-npc="${n.id}" aria-pressed="${n.id === gta.selected}">
        <span class="gta-npc-name">${n.name} · ${tier.label}</span>
        <span class="gta-npc-track"><span class="gta-npc-fill" style="margin-left:${left}%;width:${Math.max(2, half)}%;background:${tier.color}"></span></span>
        <span class="gta-npc-value">态度 ${n.attitude > 0 ? '+' : ''}${n.attitude}</span>
      </button>`;
    }).join('');
    host.querySelectorAll('.gta-npc').forEach((btn) => btn.addEventListener('click', () => {
      gta.selected = btn.dataset.npc;
      const npc = gta.npcs.find((n) => n.id === gta.selected);
      gta.dialogue = `“${gtaDialogues[npc.id][gtaTier(npc.attitude).key][0]}”`;
      document.getElementById('gtaSceneState').textContent = `${npc.name} · ${gtaTier(npc.attitude).label}`;
      gtaUpdate();
    }));
  }

  function gtaUpdate() {
    const npc = gta.npcs.find((n) => n.id === gta.selected);
    document.getElementById('gtaDialogue').textContent = gta.dialogue;
    document.getElementById('gtaInteractions').textContent = String(gta.interactions);
    document.getElementById('gtaAttitude').textContent = `${npc.attitude > 0 ? '+' : ''}${npc.attitude}`;
    document.getElementById('gtaTotalReward').textContent = `${gta.totalReward > 0 ? '+' : ''}${gta.totalReward}`;
    document.getElementById('gtaAlert').textContent = `${gta.alert}%`;
    document.getElementById('gtaBranch').textContent = gta.branch;
    document.getElementById('gtaMulti').textContent = `三人独立记分，旁观行为也会影响态度。当前城市警戒 ${gta.alert}%。`;
    const memHost = document.getElementById('gtaMemory');
    document.getElementById('gtaMemoryCount').textContent = `${gta.memory.length} 条记忆`;
    memHost.innerHTML = gta.memory.length
      ? gta.memory.map((m) => `<li class="${m.delta > 0 ? 'positive' : 'negative'}"><b>${m.npc}</b> · ${m.action} ${m.delta > 0 ? '+' : ''}${m.delta} → ${m.tier}：“${m.line}”${m.ripples ? ' · 旁听：' + m.ripples : ''}</li>`).join('')
      : '<li class="gta-empty">还没有互动记录。选一个行为试试。</li>';
    const values = gta.npcs.map((n) => n.attitude);
    const depth = Math.min(gta.memory.length, 10) / 10 * 30;
    const spread = (Math.max(...values) - Math.min(...values)) / 200 * 25;
    const variety = gta.usedActions.size / gtaActions.length * 25;
    const tiers = gta.tiersVisited.size / 4 * 20;
    const score = Math.round(depth + spread + variety + tiers);
    document.getElementById('gtaScore').textContent = String(score);
    document.getElementById('gtaScoreBar').style.width = `${score}%`;
    document.getElementById('gtaScoreDetail').textContent = `记忆 ${Math.min(gta.memory.length, 10)}/10 · 分化 ${Math.round(spread)}/25 · 行为 ${gta.usedActions.size}/6 · 分层 ${gta.tiersVisited.size}/4`;
    gtaRenderNpcs();
    gtaDrawScene();
    gtaDrawSpark();
  }

  function gtaInteract(id) {
    const action = gtaActions.find((a) => a.id === id);
    const npc = gta.npcs.find((n) => n.id === gta.selected);
    let delta = action.reward[npc.id];
    if (delta > 0 && npc.attitude <= -40) delta = Math.round(delta * 0.5);
    if (delta < 0 && npc.attitude >= 40) delta = Math.round(delta * 0.5);
    npc.attitude = Math.max(-100, Math.min(100, npc.attitude + delta));
    npc.history.push(npc.attitude);
    const ripples = [];
    gta.npcs.forEach((other) => {
      if (other.id === npc.id) return;
      let drift = 0;
      if (action.id === 'steal' || action.id === 'taunt') drift = other.id === 'cop' ? -5 : -3;
      else if (['tip', 'help', 'wave'].includes(action.id)) drift = 1;
      if (drift) {
        other.attitude = Math.max(-100, Math.min(100, other.attitude + drift));
        ripples.push(`${other.name} ${drift > 0 ? '+' : ''}${drift}`);
      }
      other.history.push(other.attitude);
    });
    gta.alert = Math.max(0, Math.min(100, gta.alert + action.alert + (['steal', 'taunt'].includes(action.id) ? 4 : 0)));
    const tier = gtaTier(npc.attitude);
    const pool = gtaDialogues[npc.id][tier.key];
    const line = (gtaSpecial[action.id] && gtaSpecial[action.id][npc.id]) || pool[Math.floor(Math.random() * pool.length)];
    gta.dialogue = `“${line}”`;
    gta.branch = `${action.label} → ${tier.label} → ${line.slice(0, 8)}…`;
    gta.interactions += 1;
    gta.totalReward += delta;
    gta.usedActions.add(action.id);
    gta.tiersVisited.add(tier.key);
    gta.memory.unshift({ npc: npc.name, action: action.label, delta, tier: tier.label, line, ripples: ripples.join('、') });
    gta.memory = gta.memory.slice(0, 8);
    document.getElementById('gtaSceneState').textContent = `${npc.name} · ${tier.label}`;
    gtaUpdate();
  }

  function gtaReset() {
    [8, -4, 0].forEach((value, i) => { gta.npcs[i].attitude = value; gta.npcs[i].history = [value]; });
    gta.selected = 'vendor';
    gta.interactions = 0; gta.totalReward = 0; gta.alert = 0;
    gta.usedActions.clear(); gta.tiersVisited.clear(); gta.memory = [];
    gta.branch = '等待你的第一个行为';
    gta.dialogue = '“今天想看点什么？”';
    document.getElementById('gtaSceneState').textContent = '街头场景 · 待互动';
    gtaUpdate();
  }

  document.getElementById('gtaActions').innerHTML = gtaActions.map((a, i) =>
    `<button type="button" class="lab-btn ${i === 4 ? 'lab-btn-primary' : ''}" data-action="${a.id}">${a.label}<small>${a.hint}</small></button>`
  ).join('');
  document.querySelectorAll('#gtaActions [data-action]').forEach((btn) => btn.addEventListener('click', () => gtaInteract(btn.dataset.action)));
  document.getElementById('gtaReset').addEventListener('click', gtaReset);
  gtaReset();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { gtaDrawScene(); gtaDrawSpark(); });

  // ===== 板块三：训练方案配置器 =====
  const planConfig = {
    chess: {
      name: '下棋智能体',
      obs: '棋盘局面、合法落子、当前轮次',
      act: '选择一个合法落点',
      base: '随机玩家 / 已知算法 / 人类棋手'
    },
    catch: {
      name: '接球智能体',
      obs: '小球位置分桶、托板位置、是否接住',
      act: '左移 / 不动 / 右移',
      base: '随机移动托板 / 人类玩家'
    },
    hide: {
      name: '捉迷藏智能体',
      obs: '自身位置、对手位置、障碍与工具挡板',
      act: '上 / 下 / 左 / 右 / 使用工具',
      base: '随机躲避者 / 另一版策略'
    }
  };
  const planGame = document.getElementById('planGame');
  const planWin = document.getElementById('planWin');
  const planLose = document.getElementById('planLose');
  const planEps = document.getElementById('planEps');
  const planBudget = document.getElementById('planBudget');
  const planBuild = document.getElementById('planBuild');
  const planOutput = document.getElementById('planOutput');
  const planName = document.getElementById('planName');

  planBuild.addEventListener('click', () => {
    const cfg = planConfig[planGame.value];
    planName.textContent = cfg.name;
    planOutput.textContent =
      `[训练方案] ${cfg.name}\n\n` +
      `观察空间  ${cfg.obs}\n` +
      `动作空间  ${cfg.act}\n` +
      `奖励设计  胜利 ${planWin.value} / 失败 ${planLose.value}\n` +
      `探索率 ε  ${Number(planEps.value) / 100}\n` +
      `训练预算  ${planBudget.value} 百万帧\n` +
      `对照基线  ${cfg.base}\n\n` +
      `评估方式  每款游戏单独标准化，再统计多任务平均；\n` +
      `          同时记录训练帧数，避免只看最高分。`;
  });
  planBuild.click();

  // ===== 键盘：只在对应面板激活时接管方向键 =====
  addEventListener('keydown', (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.matches('input, textarea, select')) return;
    const key = event.key;
    if (active.tab === 'rl' && ['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'].includes(key)) {
      event.preventDefault();
      rl.manualDir = (key === 'ArrowLeft' || key === 'a' || key === 'A') ? -1 : 1;
    } else if (active.tab === 'multi') {
      const dirs = {
        ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
        w: [0,-1], s: [0,1], a: [-1,0], d: [1,0],
        W: [0,-1], S: [0,1], A: [-1,0], D: [1,0]
      };
      if (dirs[key]) {
        event.preventDefault();
        multiMove(dirs[key][0], dirs[key][1]);
      }
    }
  });

  addEventListener('keyup', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'].includes(event.key)) rl.manualDir = 0;
  });
})();
