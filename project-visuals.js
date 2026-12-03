// ===== 第二层项目可视化：协作流程 / 知识图谱 / 奖励曲线 =====
// 全部使用原生 SVG，不依赖外部图表库，方便部署到 GitHub Pages。
(function () {
  'use strict';

  const flowSteps = [
    { title: '说出想法', icon: '✦', text: '先描述目标和约束，不急着要一个“标准答案”。例如：做一个浅色、有沉浸感的个人网站。' },
    { title: '拆解任务', icon: '⌘', text: '把大目标拆成页面结构、视觉风格、资源准备和交互实现，再按依赖关系排顺序。' },
    { title: '执行实现', icon: '▶', text: 'Agent 写代码、找素材、处理资源；我检查结果，明确哪些地方满意、哪些需要调整。' },
    { title: '反馈问题', icon: '↺', text: '具体指出问题，而不是只说“不对”。比如视频无法嵌入、留白过多、文字需要更突出。' },
    { title: '迭代收敛', icon: '✧', text: '小步修改、及时预览。每一轮都验证一次，直到作品同时满足功能与审美。' }
  ];

  const knowledgeNodes = {
    ml: { title: '机器学习', group: 'root', text: '让程序从数据或经验中学习规律，而不是把每条规则都手写出来。' },
    supervised: { title: '监督学习', group: 'branch', text: '用“输入 → 正确答案”的样本训练模型。代表任务：分类与回归。' },
    unsupervised: { title: '无监督学习', group: 'branch', text: '数据没有现成答案，模型自己寻找结构。代表任务：聚类与降维。' },
    reinforcement: { title: '强化学习', group: 'branch', text: '智能体通过行动获得奖励或惩罚，逐步学会更优策略。' },
    classification: { title: '分类', group: 'leaf', text: '预测离散类别，例如判断一封邮件是否为垃圾邮件。' },
    regression: { title: '回归', group: 'leaf', text: '预测连续数值，例如根据房屋特征估计价格。' },
    clustering: { title: '聚类', group: 'leaf', text: '把相似的样本分到同一组，例如用户分群。' },
    dimensionality: { title: '降维', group: 'leaf', text: '在尽量保留信息的前提下减少特征数量，便于可视化与计算。' },
    reward: { title: '奖励信号', group: 'leaf', text: '环境对行动的反馈。奖励设计会影响智能体最终学到的行为。' },
    policy: { title: '策略', group: 'leaf', text: '给定状态时选择行动的规则，强化学习要优化的核心对象。' },
    exploration: { title: '探索与利用', group: 'leaf', text: '尝试新行动可能发现更高奖励，沿用已知行动则更稳定，需要平衡。' }
  };

  function flowVisual() {
    const xs = [78, 246, 414, 582, 714];
    const nodes = flowSteps.map((s, i) => `
      <g class="flow-node" data-flow="${i}" tabindex="0" role="button" aria-label="查看${s.title}详情" transform="translate(${xs[i]},158)">
        <circle class="node-halo" r="43"></circle>
        <circle class="node-circle" r="34"></circle>
        <text class="node-icon" text-anchor="middle" y="8">${s.icon}</text>
        <text class="node-title" text-anchor="middle" y="65">${s.title}</text>
      </g>`).join('');
    const arrows = xs.slice(0, -1).map((x, i) => `
      <g class="flow-arrow"><line x1="${x + 44}" y1="158" x2="${xs[i + 1] - 46}" y2="158"></line>
      <path d="M${xs[i + 1] - 53} 152 L${xs[i + 1] - 45} 158 L${xs[i + 1] - 53} 164"></path></g>`).join('');
    return `
      <div class="visual-panel flow-panel">
        <div class="visual-topline"><span>一次作品是怎样诞生的</span><span class="visual-kbd">点击节点查看</span></div>
        <svg class="flow-svg" viewBox="0 0 792 270" role="group" aria-label="人机协作流程图">
          <defs><linearGradient id="flowLine" x1="0" x2="1"><stop stop-color="#9caee8"/><stop offset="1" stop-color="#d7a9c8"/></linearGradient></defs>
          <path class="feedback-path" d="M714 205 C714 246 78 246 78 205" marker-end="url(#flowArrow)"></path>
          <text class="feedback-label" x="396" y="243" text-anchor="middle">反馈不是终点，而是下一轮迭代的起点</text>
          <defs><marker id="flowArrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#9caee8"></path></marker></defs>
          ${arrows}${nodes}
        </svg>
        <div class="visual-detail" id="flowDetail" aria-live="polite">
          <span class="detail-index" id="flowDetailIndex">01</span>
          <div><strong id="flowDetailTitle">说出想法</strong><p id="flowDetailText">${flowSteps[0].text}</p></div>
        </div>
      </div>`;
  }

  function graphVisual() {
    const edges = [
      ['ml', 'supervised'], ['ml', 'unsupervised'], ['ml', 'reinforcement'],
      ['supervised', 'classification'], ['supervised', 'regression'],
      ['unsupervised', 'clustering'], ['unsupervised', 'dimensionality'],
      ['reinforcement', 'reward'], ['reinforcement', 'policy'], ['reinforcement', 'exploration']
    ];
    const pos = {
      ml: [396, 48], supervised: [139, 152], unsupervised: [396, 152], reinforcement: [653, 152],
      classification: [74, 269], regression: [202, 269], clustering: [330, 269],
      dimensionality: [461, 269], reward: [585, 269], policy: [704, 269], exploration: [778, 269]
    };
    const lines = edges.map(([a, b]) => `<line class="graph-edge" x1="${pos[a][0]}" y1="${pos[a][1]}" x2="${pos[b][0]}" y2="${pos[b][1]}"></line>`).join('');
    const nodes = Object.entries(knowledgeNodes).map(([key, n]) => {
      const [x, y] = pos[key];
      const w = key === 'ml' ? 150 : n.group === 'branch' ? 142 : 112;
      const h = key === 'ml' ? 50 : n.group === 'branch' ? 46 : 38;
      return `<g class="graph-node graph-${n.group}" data-node="${key}" tabindex="0" role="button" aria-label="查看${n.title}详情" transform="translate(${x},${y})">
        <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}"></rect>
        <text text-anchor="middle" y="6">${n.title}</text>
      </g>`;
    }).join('');
    return `
      <div class="visual-panel graph-panel">
        <div class="visual-topline"><span>三种学习方式，一张图串起来</span><span class="visual-kbd">点击节点探索</span></div>
        <svg class="graph-svg" viewBox="0 0 852 322" role="group" aria-label="机器学习知识图谱">
          ${lines}${nodes}
        </svg>
        <div class="visual-detail" id="graphDetail" aria-live="polite">
          <span class="detail-index" id="graphDetailIndex">MAP</span>
          <div><strong id="graphDetailTitle">机器学习</strong><p id="graphDetailText">${knowledgeNodes.ml.text}</p></div>
        </div>
      </div>`;
  }

  function chartVisual() {
    // 明确标注为演示数据：用固定序列模拟波动下降、总体上升的训练过程。
    const raw = Array.from({ length: 121 }, (_, i) => {
      const trend = -78 + 106 * (1 - Math.exp(-i / 38));
      const wave = Math.sin(i * 1.73) * 6 + Math.cos(i * 0.61) * 4;
      return Math.round((trend + wave) * 10) / 10;
    });
    const average = raw.map((_, i) => {
      const part = raw.slice(Math.max(0, i - 8), i + 1);
      return Math.round(part.reduce((a, b) => a + b, 0) / part.length * 10) / 10;
    });
    const maxRound = raw.length - 1;
    return `
      <div class="visual-panel chart-panel">
        <div class="visual-topline"><span>智能体如何一步步学得更好</span><span class="demo-badge">交互演示 · 非实验数据</span></div>
        <div class="visual-tabs" role="tablist" aria-label="AI 游戏展示方式">
          <button type="button" role="tab" id="curveTab" aria-controls="curvePane" aria-selected="true" data-visual-tab="curve">奖励曲线</button>
          <button type="button" role="tab" id="mazeTab" aria-controls="mazePane" aria-selected="false" tabindex="-1" data-visual-tab="maze">迷宫智能体 <span>NEW</span></button>
        </div>
        <div id="curvePane" role="tabpanel" aria-labelledby="curveTab">
        <div class="chart-readout"><span>第 <strong id="roundValue">120</strong> 轮</span><span>单轮奖励 <strong id="rewardValue">${raw[maxRound].toFixed(1)}</strong></span><span>滑动均值 <strong id="averageValue">${average[maxRound].toFixed(1)}</strong></span></div>
        <svg class="chart-svg" viewBox="0 0 792 300" role="img" aria-label="强化学习奖励曲线演示图">
          <defs><linearGradient id="rewardGradient" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7187c9"/><stop offset="1" stop-color="#7187c9" stop-opacity="0"/></linearGradient></defs>
          <g class="chart-grid">
            ${[40, 95, 150, 205, 260].map(y => `<line x1="58" y1="${y}" x2="760" y2="${y}"></line>`).join('')}
          </g>
          <g class="chart-axis"><text x="42" y="44" text-anchor="end">30</text><text x="42" y="99" text-anchor="end">15</text><text x="42" y="154" text-anchor="end">0</text><text x="42" y="209" text-anchor="end">-15</text><text x="42" y="264" text-anchor="end">-30</text><text x="58" y="284">0</text><text x="760" y="284" text-anchor="end">训练轮次</text></g>
          <path id="rewardArea" class="reward-area"></path>
          <path id="rawPath" class="raw-path"></path>
          <path id="averagePath" class="average-path"></path>
          <g id="chartMarker" class="chart-marker"><line y1="34" y2="260"></line><circle r="5"></circle></g>
          <rect id="chartHit" x="58" y="30" width="702" height="234" fill="transparent" tabindex="0" role="slider" aria-label="查看训练轮次" aria-valuemin="0" aria-valuemax="120" aria-valuenow="120"></rect>
        </svg>
        <div class="chart-legend"><span><i class="legend-raw"></i>单轮奖励</span><span><i class="legend-average"></i>9 轮滑动均值</span><span class="chart-tip">在图上移动或拖动滑块查看</span></div>
        <label class="chart-slider-label" for="roundSlider">拖动回看训练过程<input id="roundSlider" type="range" min="0" max="120" value="120" step="1"></label>
        </div>
        <div id="mazePane" role="tabpanel" aria-labelledby="mazeTab" hidden>${mazeVisual()}</div>
      </div>`;
  }

  function mazeVisual() {
    const rows = [
      '.........',
      '.###.###.',
      '.#...#...',
      '.#.#.#.#.',
      '...#...#.',
      '.###.#.#.',
      '.........'
    ];
    const size = 48, ox = 108, oy = 18;
    const cells = [];
    rows.forEach((row, r) => [...row].forEach((cell, c) => {
      const x = ox + c * size, y = oy + r * size;
      const cls = cell === '#' ? 'maze-wall' : 'maze-floor';
      const marker = r === 6 && c === 0 ? '<text class="maze-start-label" x="24" y="31" text-anchor="middle">起</text>'
        : r === 0 && c === 8 ? '<text class="maze-goal-label" x="24" y="31" text-anchor="middle">终</text>' : '';
      cells.push(`<g transform="translate(${x},${y})"><rect class="${cls}" width="48" height="48" rx="7"></rect>${marker}</g>`);
    }));
    return `
      <div class="maze-layout">
        <div class="maze-stage">
          <svg class="maze-svg" viewBox="0 0 648 366" role="img" aria-label="九列七行的迷宫，智能体从左下角出发，到达右上角终点">
            <defs><filter id="agentGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
            ${cells.join('')}
            <path id="mazeTrail" class="maze-trail" d=""></path>
            <g id="mazeAgent" class="maze-agent" transform="translate(${ox + 24},${oy + 6 * size + 24})" filter="url(#agentGlow)">
              <circle r="12"></circle><circle class="agent-eye" cx="-4" cy="-2" r="1.6"></circle><circle class="agent-eye" cx="4" cy="-2" r="1.6"></circle><path d="M-4 4 Q0 7 4 4"></path>
            </g>
          </svg>
        </div>
        <div class="maze-side">
          <div class="maze-status" id="mazeStatus" role="status" aria-live="polite">准备好了吗？智能体会从零开始，通过试错学习路线。</div>
          <div class="maze-metrics">
            <div><span>训练轮次</span><strong id="mazeEpisode">0 <small>/ 80</small></strong></div>
            <div><span>本轮步数</span><strong id="mazeSteps">0</strong></div>
            <div><span>探索比例 ε</span><strong id="mazeEpsilon">100%</strong></div>
            <div><span>历史最短</span><strong id="mazeBest">—</strong></div>
          </div>
          <div class="epsilon-track" title="探索比例随训练下降"><i id="epsilonBar"></i></div>
          <div class="maze-controls">
            <button type="button" id="mazeStart" class="maze-primary">开始训练</button>
            <button type="button" id="mazeReset" class="maze-reset">重置</button>
            <label>速度<select id="mazeSpeed"><option value="420">慢</option><option value="170" selected>中</option><option value="45">快</option></select></label>
          </div>
          <p class="maze-explain">Q-learning 真实更新：撞墙 -1，普通移动 -0.1，到达终点 +10。训练完成后自动演示学到的策略。</p>
        </div>
      </div>`;
  }

  const builders = { agent: flowVisual, 'machine-learning': graphVisual, 'ai-game': chartVisual };

  function activateNode(host, kind, key) {
    const isFlow = kind === 'flow';
    const item = isFlow ? flowSteps[Number(key)] : knowledgeNodes[key];
    if (!item) return;
    host.querySelectorAll(isFlow ? '[data-flow]' : '[data-node]').forEach(el => el.classList.toggle('selected', el === host.querySelector(isFlow ? `[data-flow="${key}"]` : `[data-node="${key}"]`)));
    const prefix = isFlow ? 'flowDetail' : 'graphDetail';
    document.getElementById(prefix + 'Title').textContent = item.title;
    document.getElementById(prefix + 'Text').textContent = item.text;
    if (isFlow) document.getElementById(prefix + 'Index').textContent = String(Number(key) + 1).padStart(2, '0');
    else document.getElementById(prefix + 'Index').textContent = knowledgeNodes[key].group === 'branch' ? '01' : '02';
  }

  function mountFlow(host) {
    host.querySelectorAll('[data-flow]').forEach(el => {
      el.addEventListener('click', () => activateNode(host, 'flow', el.dataset.flow));
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault(); e.stopPropagation();
          activateNode(host, 'flow', el.dataset.flow);
        }
      });
    });
    activateNode(host, 'flow', 0);
  }

  function mountGraph(host) {
    host.querySelectorAll('[data-node]').forEach(el => {
      el.addEventListener('click', () => activateNode(host, 'graph', el.dataset.node));
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateNode(host, 'graph', el.dataset.node); }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault(); e.stopPropagation();
          const nodes = [...host.querySelectorAll('[data-node]')];
          const next = nodes[(nodes.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1) + nodes.length) % nodes.length];
          next.focus(); activateNode(host, 'graph', next.dataset.node);
        }
      });
      const node = knowledgeNodes[el.dataset.node];
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `${node.title}：${node.text}`;
      el.appendChild(title);
    });
    activateNode(host, 'graph', 'ml');
  }

  function mountChart(host) {
    const raw = Array.from({ length: 121 }, (_, i) => Math.round((-78 + 106 * (1 - Math.exp(-i / 38)) + Math.sin(i * 1.73) * 6 + Math.cos(i * 0.61) * 4) * 10) / 10);
    const avg = raw.map((_, i) => { const a = raw.slice(Math.max(0, i - 8), i + 1); return Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10; });
    const x = i => 58 + i / 120 * 702;
    const y = v => 154 - v * 3.8;
    const path = values => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    host.querySelector('#rawPath').setAttribute('d', path(raw));
    host.querySelector('#averagePath').setAttribute('d', path(avg));
    host.querySelector('#rewardArea').setAttribute('d', path(avg) + ` L${x(120)},260 L${x(0)},260 Z`);
    const marker = host.querySelector('#chartMarker');
    const slider = host.querySelector('#roundSlider');
    const hit = host.querySelector('#chartHit');
    function update(i) {
      i = Math.max(0, Math.min(120, Math.round(i)));
      marker.setAttribute('transform', `translate(${x(i)},0)`);
      marker.querySelector('circle').setAttribute('cy', y(avg[i]));
      host.querySelector('#roundValue').textContent = i;
      host.querySelector('#rewardValue').textContent = raw[i].toFixed(1);
      host.querySelector('#averageValue').textContent = avg[i].toFixed(1);
      slider.value = i;
      hit.setAttribute('aria-valuenow', i);
      hit.setAttribute('aria-valuetext', `第 ${i} 轮，单轮奖励 ${raw[i].toFixed(1)}，滑动均值 ${avg[i].toFixed(1)}`);
    }
    function fromPointer(e) {
      const rect = hit.getBoundingClientRect();
      update((e.clientX - rect.left) / rect.width * 120);
    }
    let dragging = false;
    hit.addEventListener('pointermove', fromPointer);
    hit.addEventListener('pointerdown', e => { dragging = true; hit.setPointerCapture(e.pointerId); fromPointer(e); });
    hit.addEventListener('pointerup', () => { dragging = false; });
    hit.addEventListener('pointercancel', () => { dragging = false; });
    hit.addEventListener('keydown', e => {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        e.preventDefault(); e.stopPropagation();
        const current = Number(slider.value);
        update(e.key === 'Home' ? 0 : e.key === 'End' ? 120 : current + (e.key === 'ArrowRight' ? 1 : -1));
      }
    });
    slider.addEventListener('input', () => update(Number(slider.value)));
    update(120);
    mountVisualTabs(host);
  }

  function mountVisualTabs(host) {
    const tabs = [...host.querySelectorAll('[data-visual-tab]')];
    function select(tab) {
      tabs.forEach(item => {
        const active = item === tab;
        item.setAttribute('aria-selected', String(active));
        item.tabIndex = active ? 0 : -1;
        host.querySelector('#' + item.getAttribute('aria-controls')).hidden = !active;
      });
      if (tab.dataset.visualTab !== 'maze' && window.pauseMazeDemo) window.pauseMazeDemo();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); e.stopPropagation();
        const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        select(next); next.focus();
      });
    });
    mountMaze(host);
  }

  function mountMaze(host) {
    const rows = ['.........', '.###.###.', '.#...#...', '.#.#.#.#.', '...#...#.', '.###.#.#.', '.........'];
    const cols = 9, totalRows = 7, stateCount = cols * totalRows;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const start = 6 * cols, goal = 0 * cols + 8, maxEpisodes = 80;
    const size = 48, ox = 108, oy = 18;
    const q = new Float64Array(stateCount * 4);
    const agent = host.querySelector('#mazeAgent');
    const trail = host.querySelector('#mazeTrail');
    const startBtn = host.querySelector('#mazeStart');
    const speed = host.querySelector('#mazeSpeed');
    const status = host.querySelector('#mazeStatus');
    let mode = 'idle', paused = false, timer = 0, episode = 0, epsilon = 1;
    let best = Infinity, steps = 0, position = start, path = [start], visited = new Set([start]);

    function delay() {
      const value = Number(speed.value);
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.min(value, 45) : value;
    }
    function clearTimer() { clearTimeout(timer); timer = 0; }
    function nextState(s, a) {
      const r = Math.floor(s / cols), c = s % cols;
      const nr = r + dirs[a][0], nc = c + dirs[a][1];
      if (nr < 0 || nr >= totalRows || nc < 0 || nc >= cols || rows[nr][nc] === '#') return s;
      return nr * cols + nc;
    }
    function choose(s, exploration) {
      if (Math.random() < exploration) return Math.floor(Math.random() * 4);
      let bestActions = [], value = -Infinity;
      for (let a = 0; a < 4; a++) {
        const score = q[s * 4 + a];
        if (score > value + 1e-9) { value = score; bestActions = [a]; }
        else if (Math.abs(score - value) < 1e-9) bestActions.push(a);
      }
      return bestActions[Math.floor(Math.random() * bestActions.length)];
    }
    function rewardFor(s, next) {
      if (next === goal) return 10;
      if (next === s) return -1;
      return -0.1;
    }
    function updateQ(s, a, reward, ns) {
      let maxNext = 0;
      if (ns !== goal) for (let b = 0; b < 4; b++) maxNext = Math.max(maxNext, q[ns * 4 + b]);
      q[s * 4 + a] += 0.25 * (reward + 0.95 * maxNext - q[s * 4 + a]);
    }
    function point(s) {
      return [ox + (s % cols) * size + size / 2, oy + Math.floor(s / cols) * size + size / 2];
    }
    function drawAgent() {
      const [x, y] = point(position);
      agent.setAttribute('transform', `translate(${x},${y})`);
      trail.setAttribute('d', path.map((s, i) => `${i ? 'L' : 'M'}${point(s).join(',')}`).join(' '));
    }
    function metrics() {
      host.querySelector('#mazeEpisode').innerHTML = `${episode} <small>/ ${maxEpisodes}</small>`;
      host.querySelector('#mazeSteps').textContent = steps;
      host.querySelector('#mazeEpsilon').textContent = Math.round(epsilon * 100) + '%';
      host.querySelector('#mazeBest').textContent = Number.isFinite(best) ? best + ' 步' : '—';
      host.querySelector('#epsilonBar').style.width = Math.round(epsilon * 100) + '%';
    }
    function setButton(label) { startBtn.textContent = label; }
    function trainEpisode() {
      if (paused) return;
      let s = start;
      steps = 0;
      for (; steps < 140; steps++) {
        const a = choose(s, epsilon), ns = nextState(s, a), reward = rewardFor(s, ns);
        updateQ(s, a, reward, ns);
        s = ns;
        if (s === goal) { steps++; break; }
      }
      if (s === goal) best = Math.min(best, steps);
      episode++;
      epsilon = Math.max(0.05, epsilon * 0.88);
      metrics();
      status.textContent = `第 ${episode} 轮：${s === goal ? '到达终点，用了 ' + steps + ' 步' : '达到步数上限，继续试错'}。`;
      if (episode < maxEpisodes) {
        setButton('暂停训练');
        timer = setTimeout(trainEpisode, delay());
      } else {
        mode = 'demo'; steps = 0; position = start; path = [start]; visited = new Set([start]); drawAgent();
        status.textContent = '训练完成！下面演示智能体学到的策略。';
        setButton('暂停演示');
        timer = setTimeout(demoStep, delay());
      }
    }
    function demoStep() {
      if (paused) return;
      const action = choose(position, 0);
      position = nextState(position, action);
      steps++; path.push(position); visited.add(position); drawAgent(); metrics();
      if (position === goal) {
        status.textContent = `成功到达终点！只用了 ${steps} 步，探索比例已降到 ${Math.round(epsilon * 100)}%。`;
        setButton('再次训练'); mode = 'idle'; return;
      }
      if (steps >= 140 || visited.size > 1 && path.slice(0, -1).includes(position)) {
        status.textContent = '这次演示陷入了循环，点击「再次训练」重新学习。';
        setButton('再次训练'); mode = 'idle'; return;
      }
      timer = setTimeout(demoStep, Math.max(35, delay() * 0.42));
    }
    function reset() {
      clearTimer(); q.fill(0); mode = 'idle'; paused = false; episode = 0; epsilon = 1; best = Infinity;
      steps = 0; position = start; path = [start]; visited = new Set([start]); drawAgent(); metrics(); setButton('开始训练');
      status.textContent = '已重置。智能体会忘记路线，从零开始探索。';
    }
    function togglePause() {
      if (mode === 'idle') {
        reset(); paused = false; mode = 'training'; setButton('暂停训练');
        status.textContent = '开始训练：先多尝试随机行动，再逐渐依赖学到的经验。';
        timer = setTimeout(trainEpisode, delay()); return;
      }
      paused = !paused;
      if (paused) {
        clearTimer(); setButton('继续'); status.textContent = '已暂停，点击继续接着跑。';
      } else {
        setButton(mode === 'training' ? '暂停训练' : '暂停演示');
        status.textContent = mode === 'training' ? '继续训练……' : '继续演示学到的策略。';
        timer = setTimeout(mode === 'training' ? trainEpisode : demoStep, delay());
      }
    }
    startBtn.addEventListener('click', togglePause);
    host.querySelector('#mazeReset').addEventListener('click', reset);
    window.pauseMazeDemo = () => { if (mode !== 'idle' && !paused) togglePause(); };
    drawAgent(); metrics();
  }

  window.mountProjectVisuals = function (root) {
    if (!root) return;
    const kind = root.dataset.visual;
    // 既支持传入整个项目屏，也支持直接传入 .visual-host 容器。
    const host = root.matches('.visual-host') ? root : root.querySelector('.visual-host');
    if (!host || !builders[kind]) return;
    host.innerHTML = builders[kind]();
    if (kind === 'agent') mountFlow(host);
    else if (kind === 'machine-learning') mountGraph(host);
    else mountChart(host);
  };
})();
