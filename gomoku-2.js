/* 下棋 2.0 · 会学习的五子棋 AI
 * 后端：WorkBuddy Cloud Service（免密钥大模型 + 每用户隔离数据库）
 * 流程：登录 → 读取本人训练席位 → 对弈（大模型落子） → 每局结束让大模型总结棋风 → 落库 → 下一局针对性应对
 */
(() => {
  // publicConfig 来自云服务环境（publishableKey 只用于标识应用，不含权限）
  const publicConfig = {
    endpoint: 'https://gomoku-ai-learning.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_Y9ET2xqR4VFAxd8BKQozH5_ljiU84hmsC7NbTqv451l7WLsie7JTgL1'
  };
  const $ = (id) => document.getElementById(id);
  const SIZE = 15;
  const EMPTY = 0, BLACK = 1, WHITE = 2; // 用户黑，AI 白
  const pack = (o) => JSON.stringify(o || {});

  // SDK 由 CDN 加载；万一加载失败就自动进入本地试玩，不再被登录闸门卡死
  let cloud = null;
  try {
    cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
      endpoint: publicConfig.endpoint,
      oauthRelayBaseUrl: publicConfig.oauthRelayBaseUrl,
      publishableKey: publicConfig.publishableKey
    });
  } catch (e) { cloud = null; }

  const state = {
    session: null,
    profile: null,       // gomoku_profiles 行
    modelId: 'hy4flash-free',
    models: [],
    board: [],
    moves: [],           // {who: BLACK / WHITE, r, c}
    turn: BLACK,
    over: false,
    busy: false,
    lastReason: '',
    style: { tags: [], style: '', counter: '' },
    localMode: false
  };

  // ---------- 本地试玩：不依赖云端也能完整对弈 ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('gomoku_local_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('gomoku_local_' + k, JSON.stringify(v)); } catch (e) { /* 隐私模式忽略 */ } }
  };

  function defaultLocalProfile() {
    return { id: 1, games_played: 0, wins: 0, losses: 0, draws: 0, skill_level: 1, style_tags: '[]', style_note: '', counter_note: '' };
  }

  function cloudErrorMessage(err, fallback) {
    const msg = String((err && (err.message || err.error_description || err.error)) || '');
    const status = err && err.status;
    if (/origin|access_denied|not allowed/i.test(msg) || status === 403) {
      return '当前访问域名未获云服务授权（origin not allowed），登录接口被拒绝。请点「免登录试玩」，或从 WorkBuddy 发布的完整应用链接打开以使用云端训练席位。';
    }
    if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) {
      return '连不上云服务（多为当前域名未授权、请求被浏览器拦截）。请点「免登录试玩」，或从 WorkBuddy 发布的完整应用链接打开。';
    }
    if (/LimitExceeded|daily limit|rate limit|per minute|per day|up to \d+ text|too many|限额|频繁/i.test(msg)) {
      return '验证码发送太频繁（短信有每日限额），请稍后再试；也可以直接点「免登录试玩」继续对弈。';
    }
    if (msg) return msg + '（若一直失败，可点「免登录试玩」）';
    return fallback || '操作失败，可点「免登录试玩」继续对弈。';
  }

  function showCloudNotice() {
    const n = $('gateNotice');
    if (!n) return;
    const host = location.hostname;
    if (host === 'gomoku-ai-learning.app.workbuddy.host') { n.hidden = true; return; }
    const isLocal = !host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    n.hidden = false;
    n.innerHTML = isLocal
      ? '<b>登录说明：</b>本地预览一般可直连云服务；若验证码收不到（短信有每日限额）或微信登录失败，<b>直接点「免登录试玩」即可完整对弈</b>。云端「每用户训练席位」请以 WorkBuddy 发布的完整应用链接为准。'
      : '<b>关于登录：</b>云端登录只授权了 WorkBuddy 应用域名，在这里验证码与微信登录会被服务端拒绝（origin not allowed）。<b>直接点「免登录试玩」即可完整对弈</b>；需要「每用户训练席位」请从 WorkBuddy 里发布的完整应用链接打开。';
  }

  function enterLocalMode() {
    state.localMode = true;
    state.session = { user: { name: '本地试玩' } };
    enterApp();
  }

  // ---------- 通用 UI ----------
  function setStatus(text, busy) {
    $('statusPill').textContent = text;
    $('statusPill').classList.toggle('busy', !!busy);
  }
  function showLoginError(msg) { $('loginError').textContent = msg || ''; }

  // ---------- 回调分发（必须在路由守卫之前） ----------
  async function restoreAuth() {
    if (!cloud) { enterLocalMode(); return; }
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('code') || url.searchParams.has('error')) {
        const provider = url.searchParams.get('provider');
        const handler = provider === 'workbuddy' ? cloud.auth.handleWorkBuddyCallback
          : provider === 'wechat' ? cloud.auth.handleWechatWebCallback : null;
        if (typeof handler === 'function') {
          const { data: session, error } = await handler.call(cloud.auth);
          if (!error && session) {
            for (const k of ['code', 'state', 'provider']) url.searchParams.delete(k);
            history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
          }
        }
      }
      const { data: session } = await cloud.auth.getSession();
      state.session = session || null;
    } catch (e) {
      state.session = null;
    }
    renderGate();
    showCloudNotice();
  }

  function renderGate() {
    const u = state.session && state.session.user;
    $('gate').hidden = false;
    $('app').hidden = true;
    if (u) {
      $('loginBox').hidden = true;
      $('signedLine').hidden = false;
      $('gateName').textContent = u.name || '玩家';
      $('gateAvatar').textContent = (u.name || 'me').slice(0, 2);
    } else {
      $('loginBox').hidden = false;
      $('signedLine').hidden = true;
    }
  }

  // ---------- 登录：手机号 OTP ----------
  let pendingOtp = null;
  function validatePhone(phone) { return /^1\d{10}$/.test(phone); }
  function onPhoneInput() { $('phoneError').textContent = ''; }

  async function sendCode() {
    const phone = $('phoneInput').value.trim();
    if (!validatePhone(phone)) { $('phoneError').textContent = '请输入正确的 11 位手机号'; return; }
    $('phoneError').textContent = ''; showLoginError('');
    $('sendCodeBtn').disabled = true;
    try {
      const sent = await cloud.auth.sendOtp({ phone });
      if (sent.error) { showLoginError(cloudErrorMessage(sent.error, '验证码发送失败')); return; }
      pendingOtp = { phone, ...sent.data };
      $('codeRow').hidden = false;
      $('loginBtn').hidden = false;
      setStatus('验证码已发送', false);
    } catch (e) {
      showLoginError(cloudErrorMessage(e, '验证码发送失败，请稍后重试'));
    } finally {
      $('sendCodeBtn').disabled = false;
    }
  }

  async function submitLogin() {
    const code = $('codeInput').value.trim();
    if (!pendingOtp) { showLoginError('请先获取验证码'); return; }
    if (!/^\d{6}$/.test(code)) { showLoginError('请输入 6 位验证码'); return; }
    showLoginError(''); $('loginBtn').disabled = true;
    try {
      const done = await cloud.auth.verifyOtp({
        phone: pendingOtp.phone,
        verificationId: pendingOtp.verificationId,
        isExistingUser: pendingOtp.isExistingUser,
        token: code
      });
      if (done.error) { showLoginError(cloudErrorMessage(done.error, '登录失败')); return; }
      state.session = done.data;
      pendingOtp = null;
      enterApp();
    } catch (e) {
      showLoginError(cloudErrorMessage(e, '登录失败，请重试'));
    } finally {
      $('loginBtn').disabled = false;
    }
  }

  async function wechatLogin() {
    try {
      const back = new URL(location.href);
      // 保留当前页面路径：GitHub Pages 部署在子目录下，改成 '/' 会让回调跳到站点根、丢失登录结果
      back.hash = '';
      for (const k of ['code', 'state', 'provider']) back.searchParams.delete(k);
      const { data, error } = await cloud.auth.signInWithOAuth({ provider: 'wechat', redirectTo: back.toString() });
      if (error) { showLoginError(cloudErrorMessage(error, '微信登录暂不可用')); return; }
      location.assign(data.url);
    } catch (e) {
      showLoginError(cloudErrorMessage(e, '微信登录暂不可用，请稍后重试'));
    }
  }

  async function logout() {
    if (state.localMode) {
      state.localMode = false; state.session = null; state.profile = null;
      renderGate(); showCloudNotice();
      return;
    }
    await cloud.auth.signOut();
    state.session = null; state.profile = null;
    renderGate();
  }

  // ---------- 进入对弈：读取专属训练席位 ----------
  async function enterApp() {
    if (!state.session) {
      const { data: session } = await cloud.auth.getSession();
      state.session = session || null;
    }
    if (!state.session) { renderGate(); return; }
    $('gate').hidden = true;
    $('app').hidden = false;
    const u = state.session.user || {};
    $('myName').textContent = u.name || '玩家';
    $('myAvatar').textContent = (u.name || 'me').slice(0, 2);
    await loadModels();
    await loadProfile();
    newGame(false);
  }

  async function loadModels() {
    if (state.localMode) {
      state.models = [{ id: 'local-engine' }];
      state.modelId = 'local-engine';
      $('modelSelect').innerHTML = '<option value="local-engine">本地战术引擎（离线）</option>';
      return;
    }
    try {
      const models = await cloud.llm.models.list();
      state.models = (models || []).filter((m) => m.enabled !== false && m.disabled !== true);
      const sel = $('modelSelect');
      sel.innerHTML = '';
      const preferred = state.models.find((m) => m.id === 'fast-model')
        || state.models.find((m) => m.id === 'hy4flash-free')
        || state.models.find((m) => m.id === 'hy4flash')
        || state.models[0];
      state.models.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = (m.name || m.id) + (m.credits ? ` · ${m.credits}` : '');
        sel.appendChild(opt);
      });
      if (preferred) { state.modelId = preferred.id; sel.value = preferred.id; }
    } catch (e) {
      $('modelSelect').innerHTML = '<option value="hy4flash-free">默认模型</option>';
    }
  }

  async function loadProfile() {
    if (state.localMode) {
      state.profile = LS.get('profile', null) || defaultLocalProfile();
      try { state.style = { tags: JSON.parse(state.profile.style_tags || '[]'), style: state.profile.style_note || '', counter: state.profile.counter_note || '' }; }
      catch (e) { state.style = { tags: [], style: '', counter: '' }; }
      LS.set('profile', state.profile);
      renderProfile();
      return;
    }
    try {
      const { data, error } = await cloud.database.from('gomoku_profiles').select('*').limit(1);
      if (error) { state.profile = null; return; }
      let row = data && data[0];
      if (!row) {
        const created = await cloud.database.from('gomoku_profiles')
          .insert({ owner_name: state.session.user && state.session.user.name || null })
          .select();
        row = created.data && created.data[0];
      }
      state.profile = row || null;
      if (row) {
        try { state.style = { tags: JSON.parse(row.style_tags || '[]'), style: row.style_note || '', counter: row.counter_note || '' }; }
        catch (e) { state.style = { tags: [], style: '', counter: '' }; }
      }
      renderProfile();
    } catch (e) {
      state.profile = null;
    }
  }

  function renderProfile() {
    const p = state.profile || {};
    const g = p.games_played || 0;
    const level = p.skill_level || 1;
    $('statGames').textContent = g;
    $('statWins').textContent = p.wins || 0;
    $('statLosses').textContent = p.losses || 0;
    $('statDraws').textContent = p.draws || 0;
    $('levelBadge').textContent = `Lv.${level}`;
    const titles = ['初识阶段', '正在熟悉', '摸清套路', '知己知彼', '完全看穿你'];
    const descs = [
      'AI 还不了解你，先下几局看看。',
      '已经注意到你的一些落子习惯。',
      '开始针对你的常用套路做防守。',
      '能预判你的进攻方向并提前封堵。',
      '你的棋风它几乎烂熟于心。'
    ];
    const idx = Math.min(level - 1, titles.length - 1);
    $('levelTitle').textContent = titles[idx];
    $('levelDesc').textContent = descs[idx];
    $('xpBar').style.width = `${Math.min(100, (g / 15) * 100)}%`;
    $('seatId').textContent = `SEAT ·${String(p.id || 0).padStart(4, '0')}`;

    const tags = state.style.tags || [];
    $('styleTags').innerHTML = tags.length
      ? tags.map((t) => `<span class="tag">${escapeHtml(String(t))}</span>`).join('')
      : '<span class="tag-empty">还没有画像，下完一局后生成</span>';
    $('styleNote').textContent = state.style.style || '你的风格摘要会显示在这里。';
    $('counterNote').textContent = state.style.counter || '随着对局增加，AI 会写下如何针对你的套路。';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // 大模型偶尔用英文回答，统一兜底成中文短句
  function toChineseReason(text, fallback) {
    const t = String(text || '').trim();
    if (!t) return fallback;
    const han = (t.match(/[\u4e00-\u9fa5]/g) || []).length;
    if (han < 4) return fallback;
    return t.slice(0, 40);
  }

  // ---------- 棋盘 ----------
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const CELL = canvas.width / SIZE;

  function initBoard() {
    state.board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
    state.moves = [];
    state.over = false;
    state.busy = false;
    $('winOverlay').hidden = true;
  }

  function drawBoard() {
    // 木质底
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, '#e8b877');
    g.addColorStop(1, '#c98f4e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 网格
    ctx.strokeStyle = '#5b3a1c';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < SIZE; i++) {
      const p = CELL * i + CELL / 2;
      ctx.beginPath(); ctx.moveTo(CELL / 2, p); ctx.lineTo(canvas.width - CELL / 2, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, CELL / 2); ctx.lineTo(p, canvas.height - CELL / 2); ctx.stroke();
    }
    // 星位
    ctx.fillStyle = '#5b3a1c';
    [[3,3],[11,3],[3,11],[11,11],[7,7]].forEach(([r,c]) => {
      ctx.beginPath(); ctx.arc(c*CELL+CELL/2, r*CELL+CELL/2, 3.4, 0, Math.PI*2); ctx.fill();
    });
    // 棋子
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (state.board[r][c] !== EMPTY) drawStone(r, c, state.board[r][c]);
      }
    }
    // 最后一手标记
    const last = state.moves[state.moves.length - 1];
    if (last) {
      ctx.strokeStyle = '#ff2f5e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(last.c*CELL+CELL/2, last.r*CELL+CELL/2, CELL*0.32, 0, Math.PI*2); ctx.stroke();
    }
  }

  function drawStone(r, c, color) {
    const x = c*CELL+CELL/2, y = r*CELL+CELL/2, radius = CELL*0.42;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI*2);
    ctx.fillStyle = color === BLACK ? '#15161c' : '#f7f8ff';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const grd = ctx.createRadialGradient(x-radius*0.35, y-radius*0.35, 1, x, y, radius);
    grd.addColorStop(0, color === BLACK ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.9)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI*2); ctx.fillStyle = grd; ctx.fill();
  }

  function cellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width, sy = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * sx, y = (e.clientY - rect.top) * sy;
    return { r: Math.round(y / CELL - 0.5), c: Math.round(x / CELL - 0.5) };
  }

  function place(r, c, who) {
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE || state.board[r][c] !== EMPTY) return false;
    state.board[r][c] = who;
    state.moves.push({ who, r, c });
    return true;
  }

  function winAt(board, r, c, who) {
    const dirs = [[0,1],[1,0],[1,1],[1,-1]];
    for (const [dr, dc] of dirs) {
      let n = 1;
      for (const s of [1,-1]) {
        let rr = r+dr*s, cc = c+dc*s;
        while (rr>=0 && cc>=0 && rr<SIZE && cc<SIZE && board[rr][cc]===who) { n++; rr+=dr*s; cc+=dc*s; }
      }
      if (n >= 5) return true;
    }
    return false;
  }

  function newGame(showNote) {
    initBoard();
    drawBoard();
    $('turnInfo').textContent = '轮到你落子（执黑）';
    setStatus('你的回合', false);
    $('aiReason').textContent = '等待你的第一步…';
    if (showNote !== false) setStatus('新的一局', false);
  }

  // ---------- 用户落子 ----------
  async function onPlayerMove(e) {
    if (state.over || state.busy || state.turn !== BLACK) return;
    const { r, c } = cellFromEvent(e);
    if (!place(r, c, BLACK)) return;
    drawBoard();
    if (winAt(state.board, r, c, BLACK)) { endGame('win'); return; }
    if (state.moves.length === SIZE * SIZE) { endGame('draw'); return; }
    state.turn = WHITE;
    $('turnInfo').textContent = 'AI 正在思考…';
    setStatus('AI 思考中…', true);
    await aiMove();
  }

  // ---------- 大模型落子（后端） ----------
  function boardText() {
    const rows = [];
    for (let r = 0; r < SIZE; r++) {
      let s = '';
      for (let c = 0; c < SIZE; c++) s += state.board[r][c]===BLACK ? 'B' : state.board[r][c]===WHITE ? 'W' : '.';
      rows.push(`${String(r).padStart(2,'0')} ${s}`);
    }
    return '   ' + Array.from({length:SIZE},(_,i)=>String(i%10)).join('') + '\n' + rows.join('\n');
  }

  function localCandidate() {
    // 本地规则兜底：优先成五/堵五，其次靠近已有棋子
    const candidates = [];
    for (let r=0;r<SIZE;r++) for (let c=0;c<SIZE;c++) if (state.board[r][c]===EMPTY) {
      let score = 0;
      for (const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
        for (const who of [WHITE, BLACK]) {
          let n=0;
          for (const s of [1,-1]) {
            let rr=r+dr*s, cc=c+dc*s;
            while (rr>=0&&cc>=0&&rr<SIZE&&cc<SIZE&&state.board[rr][cc]===who) { n++; rr+=dr*s; cc+=dc*s; }
          }
          score += (who===WHITE?1.2:1) * n*n;
        }
      }
      candidates.push({ r, c, score });
    }
    candidates.sort((a,b)=>b.score-a.score);
    return candidates.slice(0, 8);
  }

  async function aiMove() {
    const legal = [];
    for (let r=0;r<SIZE;r++) for (let c=0;c<SIZE;c++) if (state.board[r][c]===EMPTY) legal.push({r,c});
    if (!legal.length) { endGame('draw'); return; }

    // 本地模式：跳过云端大模型，直接用内置战术引擎，不再发起注定被 403 拒绝的请求
    if (state.localMode) {
      const mv = localCandidate()[0] || legal[0];
      place(mv.r, mv.c, WHITE);
      drawBoard();
      state.lastReason = '本地战术：先堵你的连线，再铺自己的路';
      $('aiReason').textContent = state.lastReason;
      $('turnInfo').textContent = '轮到你落子（执黑）';
      if (winAt(state.board, mv.r, mv.c, WHITE)) { endGame('loss'); return; }
      if (state.moves.length === SIZE*SIZE) { endGame('draw'); return; }
      state.turn = BLACK;
      setStatus('你的回合', false);
      return;
    }

    let parsed = null, reason = '';
    try {
      const systemPrompt = 'You are a Gomoku (five-in-a-row) AI. You play WHITE (W). The human plays BLACK (B). Always return ONLY a JSON object: {"row":<0-14>,"col":<0-14>,"reason":"<short Chinese tactical note>"}. Choose an empty intersection. Block the human immediate threats and build your own line. Reasons must be in Chinese, under 30 characters.';
      const level = state.profile && state.profile.skill_level || 1;
      const history = state.moves.map(m=>`${m.who===BLACK?'玩家':'AI'}(${m.r},${m.c})`).join(' ');
      const styleBlock = state.style.tags.length || state.style.counter
        ? `\n你对这位对手的了解（等级${level}）：标签=${JSON.stringify(state.style.tags)}；风格=${state.style.style||'无'}；应对笔记=${state.style.counter||'无'}。请据此采取针对性策略。`
        : '\n这是你第一次遇到这位对手，还没有风格画像。';
      const userPrompt = `棋盘（B=对手黑棋，W=你白棋，. =空）：\n${boardText()}\n落子顺序：${history}\n${styleBlock}\n轮到你落白子。返回 JSON。`;

      let text = '';
      for await (const chunk of cloud.llm.chat.completions.create({
        model: state.modelId,
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        stream: true,
        response_format: { type: 'json_object' },
        temperature: 0.6
      })) {
        const delta = chunk.choices[0] && chunk.choices[0].delta;
        if (delta && delta.content) text += delta.content;
      }
      const match = text.match(/\{[\s\S]*?\}/);
      if (match) {
        const obj = JSON.parse(match[0]);
        const r = Number(obj.row), c = Number(obj.col);
        if (Number.isInteger(r) && Number.isInteger(c) && r>=0 && c>=0 && r<SIZE && c<SIZE && state.board[r][c]===EMPTY) {
          parsed = { r, c };
          reason = toChineseReason(obj.reason, '大模型判断：这是当前的关键点');
        }
      }
    } catch (e) {
      reason = '云端暂时不可用，改用本地战术';
    }

    // 兜底：模型没给合法坐标时，用本地候选
    if (!parsed) {
      const cand = localCandidate();
      parsed = cand[0] || legal[0];
    }
    place(parsed.r, parsed.c, WHITE);
    drawBoard();
    state.lastReason = reason;
    $('aiReason').textContent = reason;
    $('turnInfo').textContent = '轮到你落子（执黑）';
    if (winAt(state.board, parsed.r, parsed.c, WHITE)) { endGame('loss'); return; }
    if (state.moves.length === SIZE*SIZE) { endGame('draw'); return; }
    state.turn = BLACK;
    setStatus('你的回合', false);
  }

  // ---------- 悔棋（回到上次玩家落子前） ----------
  function undo() {
    if (state.busy || !state.moves.length) return;
    let n = state.moves.length;
    while (n > 0 && state.moves[n-1].who === WHITE) n--;
    if (n > 0) n--; // 再退掉玩家最后一手
    state.board = Array.from({length:SIZE},()=>Array(SIZE).fill(EMPTY));
    state.moves = state.moves.slice(0, n);
    state.moves.forEach(m => { state.board[m.r][m.c] = m.who; });
    state.over = false;
    state.turn = BLACK;
    $('winOverlay').hidden = true;
    drawBoard();
    $('turnInfo').textContent = '轮到你落子（执黑）';
    setStatus('你的回合', false);
  }

  // ---------- 终局：让大模型总结棋风并落库 ----------
  async function endGame(result) {
    state.over = true;
    state.turn = EMPTY;
    const titles = { win: '你赢了！', loss: 'AI 赢了这一局', draw: '平局' };
    const subs = { win: '这一局让 AI 又学到一点。', loss: '它正在把你的打法记进笔记。', draw: '势均力敌，再来一局试试。' };
    $('winTitle').textContent = titles[result];
    $('winSub').textContent = subs[result];
    $('winOverlay').hidden = false;
    setStatus('对局结束', false);

    // 保存对局
    saveGame(result);
    // 更新战绩
    await updateStats(result);
    // 让大模型分析这位用户的棋风
    await learnStyle(result);
  }

  async function saveGame(result) {
    if (!state.profile) return;
    if (state.localMode) {
      const games = LS.get('games', []);
      games.unshift({ result, when: new Date().toLocaleString('zh-CN'), ai_level: state.profile.skill_level || 1, note: '本地试玩', moves: state.moves.length });
      LS.set('games', games.slice(0, 30));
      return;
    }
    try {
      await cloud.database.from('gomoku_games').insert({
        owner_name: state.session.user && state.session.user.name || null,
        result,
        user_first: true,
        moves: pack(state.moves),
        ai_level: state.profile.skill_level || 1,
        style_snapshot: pack(state.style)
      });
    } catch (e) { /* 记录失败不阻断对弈 */ }
  }

  async function updateStats(result) {
    if (!state.profile) return;
    if (state.localMode) {
      const p = state.profile;
      const played = (p.games_played || 0) + 1;
      p.games_played = played;
      p.wins = (p.wins || 0) + (result === 'win' ? 1 : 0);
      p.losses = (p.losses || 0) + (result === 'loss' ? 1 : 0);
      p.draws = (p.draws || 0) + (result === 'draw' ? 1 : 0);
      p.skill_level = Math.min(5, 1 + Math.floor(played / 3));
      LS.set('profile', p);
      renderProfile();
      return;
    }
    const p = state.profile;
    const played = (p.games_played || 0) + 1;
    const level = Math.min(5, 1 + Math.floor(played / 3));
    const patch = {
      games_played: played,
      wins: (p.wins || 0) + (result === 'win' ? 1 : 0),
      losses: (p.losses || 0) + (result === 'loss' ? 1 : 0),
      draws: (p.draws || 0) + (result === 'draw' ? 1 : 0),
      skill_level: level,
      updated_at: new Date().toISOString()
    };
    try {
      const { data } = await cloud.database.from('gomoku_profiles').update(patch).eq('id', p.id).select();
      if (data && data[0]) state.profile = data[0];
    } catch (e) { /* ignore */ }
    renderProfile();
  }

  async function learnStyle(result) {
    // 原判断用 'p'，但 place() 存的是 BLACK / WHITE 数值，导致复盘从未真正执行过
    const userMoves = state.moves.filter(m => m.who === BLACK).map(m => `${m.r},${m.c}`).join(' ');
    if (!userMoves) return;
    if (state.localMode) {
      const pts = state.moves.filter(m => m.who === BLACK);
      const early = pts.slice(0, 3).every(m => Math.abs(m.r - 7) <= 2 && Math.abs(m.c - 7) <= 2);
      const spread = new Set(pts.map(m => `${Math.floor(m.r / 5)},${Math.floor(m.c / 5)}`)).size;
      const tags = [early ? '中心开局' : '偏好外圈', spread >= 4 ? '落子分散' : '集中推进', result === 'win' ? '擅长收官' : '仍在磨合'];
      const style = early ? '喜欢先占中心，再向两侧展开' : '习惯从边路试探，逐步向中路靠拢';
      const counter = result === 'win' ? '优先封锁中路连线，逼迫对手转向边路' : '继续加强活三与冲四的提前封堵';
      state.style = { tags, style, counter };
      if (state.profile) {
        state.profile.style_tags = JSON.stringify(tags);
        state.profile.style_note = style;
        state.profile.counter_note = counter;
        LS.set('profile', state.profile);
      }
      renderProfile();
      setStatus('本地复盘完成 · 画像已更新', false);
      return;
    }
    setStatus('AI 正在复盘你的棋风…', true);
    let learned = null;
    try {
      const systemPrompt = 'You are a Gomoku coach analyzing an opponent. Return ONLY JSON: {"tags":["短标签",...],"style":"<30字内的棋风总结>","counter":"<40字内的针对性应对>"}. All text in Chinese. Be specific to the given moves.';
      const userPrompt = `这位玩家（执黑）的落子顺序：${userMoves}\n本局结果：${result==='win'?'玩家胜':result==='loss'?'玩家负':'平局'}。\n此前对他的画像：${JSON.stringify(state.style)}。\n请更新画像，给出 2-4 个标签、风格总结和针对他的应对建议。`;
      let text = '';
      for await (const chunk of cloud.llm.chat.completions.create({
        model: state.modelId,
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        stream: true,
        response_format: { type: 'json_object' },
        temperature: 0.7
      })) {
        const delta = chunk.choices[0] && chunk.choices[0].delta;
        if (delta && delta.content) text += delta.content;
      }
      const match = text.match(/\{[\s\S]*?\}/);
      if (match) {
        const obj = JSON.parse(match[0]);
        learned = {
          tags: Array.isArray(obj.tags) ? obj.tags.slice(0,5).map(String) : state.style.tags,
          style: typeof obj.style === 'string' ? obj.style.slice(0,80) : state.style.style,
          counter: typeof obj.counter === 'string' ? obj.counter.slice(0,120) : state.style.counter
        };
      }
    } catch (e) { /* 复盘失败保留旧画像 */ }

    if (learned) {
      state.style = learned;
      if (state.profile) {
        try {
          const { data } = await cloud.database.from('gomoku_profiles').update({
            style_tags: pack(learned.tags),
            style_note: learned.style,
            counter_note: learned.counter,
            last_profile: pack(learned),
            updated_at: new Date().toISOString()
          }).eq('id', state.profile.id).select();
          if (data && data[0]) state.profile = data[0];
        } catch (e) { /* ignore */ }
      }
      renderProfile();
    }
    setStatus('复盘完成 · 画像已更新', false);
  }

  async function openHistory() {
    $('drawer').hidden = false; $('drawerMask').hidden = false;
    const box = $('gameList');
    box.innerHTML = '<p class="note">加载中…</p>';
    if (state.localMode) {
      const games = LS.get('games', []);
      const cls = r => r === 'win' ? 'g-win' : r === 'loss' ? 'g-loss' : 'g-draw';
      const label = r => r === 'win' ? '你胜' : r === 'loss' ? 'AI 胜' : '平局';
      box.innerHTML = games.length
        ? games.map(g => `<div class="game-item"><div class="g-top"><span class="${cls(g.result)}">${label(g.result)}</span><span>${escapeHtml(g.when || '')}</span></div><div class="g-note">AI Lv.${g.ai_level} · ${escapeHtml(g.note || '本地试玩')}</div></div>`).join('')
        : '<p class="note">暂无记录，先下一局吧。</p>';
      return;
    }
    try {
      const { data, error } = await cloud.database.from('gomoku_games').select('*').order('created_at', { ascending: false }).limit(30);
      if (error || !data || !data.length) { box.innerHTML = '<p class="note">暂无记录。</p>'; return; }
      box.innerHTML = data.map((g) => {
        const cls = g.result === 'win' ? 'g-win' : g.result === 'loss' ? 'g-loss' : 'g-draw';
        const label = g.result === 'win' ? '你胜' : g.result === 'loss' ? 'AI 胜' : '平局';
        const when = new Date(g.created_at).toLocaleString('zh-CN');
        return `<div class="game-item"><div class="g-top"><span class="${cls}">${label}</span><span>${when}</span></div><div class="g-note">AI Lv.${g.ai_level} · ${escapeHtml((g.note||'已记录棋风').slice(0,40))}</div></div>`;
      }).join('');
    } catch (e) { box.innerHTML = '<p class="note">记录读取失败。</p>'; }
  }

  // ---------- 事件绑定 ----------
  $('phoneInput').addEventListener('input', onPhoneInput);
  $('sendCodeBtn').addEventListener('click', sendCode);
  $('resendBtn').addEventListener('click', sendCode);
  $('loginBtn').addEventListener('click', submitLogin);
  $('wechatBtn').addEventListener('click', wechatLogin);
  $('localPlayBtn').addEventListener('click', enterLocalMode);
  $('enterBtn').addEventListener('click', enterApp);
  $('logoutBtn').addEventListener('click', logout);
  canvas.addEventListener('click', onPlayerMove);
  $('newGameBtn').addEventListener('click', () => newGame());
  $('playAgainBtn').addEventListener('click', () => newGame());
  $('undoBtn').addEventListener('click', undo);
  $('historyBtn').addEventListener('click', openHistory);
  $('closeDrawer').addEventListener('click', () => { $('drawer').hidden = true; $('drawerMask').hidden = true; });
  $('drawerMask').addEventListener('click', () => { $('drawer').hidden = true; $('drawerMask').hidden = true; });
  $('modelSelect').addEventListener('change', (e) => { state.modelId = e.target.value; });

  // 启动：先处理回调再判断会话
  restoreAuth();
})();
