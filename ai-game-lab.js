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

  // ===== 第二板块：训练方案配置器 =====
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
