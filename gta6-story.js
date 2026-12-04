// GTA6 街头态度实验：漫画风 NPC 互动，行为选项随上一步变化
(() => {
  const NAMES = { vendor: '街头小贩', rider: '摩托骑手', cop: '巡逻警察' };
  const IDS = Object.keys(NAMES);
  const INITIAL = { vendor: 8, rider: -4, cop: 0 };
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function moodOf(att) {
    if (att <= -40) return 'hostile';
    if (att < 0) return 'wary';
    if (att < 40) return 'neutral';
    return 'friendly';
  }
  function moodLabel(mood) {
    return { hostile: '敌对', wary: '警惕', neutral: '中立', friendly: '友好', shock: '震惊' }[mood];
  }
  // 表情不仅看累计态度，也看这次行为的方向，让每次互动都有反馈
  function moodAfterAction(delta, att, id) {
    if (id === 'steal') return 'shock';
    if (['honk', 'taunt', 'confront'].includes(id)) return 'hostile';
    if (delta > 0) return att >= 0 ? 'friendly' : (att <= -40 ? 'hostile' : 'wary');
    if (delta < 0) return att < 0 ? (moodOf(att) === 'wary' ? 'wary' : 'hostile') : 'wary';
    return moodOf(att);
  }

  // ===== 手绘漫画人物 SVG =====
  const CHAR_CFG = {
    vendor: { skin: '#f4c09a', coat: '#ff6f91', trim: '#ffd85a', hair: '#4a2d3c' },
    rider: { skin: '#d99a72', coat: '#3ec6ff', trim: '#ff4f8b', hair: '#222434' },
    cop: { skin: '#e8b18c', coat: '#3f6fe0', trim: '#ffe08a', hair: '#2d2c3a' }
  };

  function headwear(type, cfg) {
    if (type === 'vendor') {
      return `<path d="M62 48 Q100 30 138 48 L134 58 L66 58 Z" fill="${cfg.trim}" stroke="#141020" stroke-width="4"/>
        <path d="M60 56 Q100 62 142 52 L150 62 Q100 74 56 66 Z" fill="${cfg.trim}" stroke="#141020" stroke-width="3"/>`;
    }
    if (type === 'rider') {
      return `<path d="M56 70 Q56 26 100 26 Q144 26 144 70 L134 74 Q130 44 100 44 Q70 44 66 74 Z" fill="#20243a" stroke="#141020" stroke-width="4"/>
        <path d="M62 62 H138" stroke="${cfg.trim}" stroke-width="7" stroke-linecap="round"/>`;
    }
    return `<path d="M58 52 Q100 34 142 52 L140 62 L60 62 Z" fill="#1f2a55" stroke="#141020" stroke-width="4"/>
      <path d="M56 60 Q100 68 144 60 L152 68 Q100 80 48 68 Z" fill="#1f2a55" stroke="#141020" stroke-width="3"/>
      <circle cx="100" cy="47" r="6" fill="${cfg.trim}" stroke="#141020" stroke-width="2"/>`;
  }

  function face(mood) {
    if (mood === 'friendly') {
      return `<path d="M78 70 Q84 62 90 70 M110 70 Q116 62 122 70" stroke="#141020" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M88 88 Q100 102 112 88" stroke="#141020" stroke-width="4" fill="none" stroke-linecap="round"/>
        <circle cx="72" cy="84" r="6" fill="#ff8aa8" opacity=".65"/><circle cx="128" cy="84" r="6" fill="#ff8aa8" opacity=".65"/>`;
    }
    if (mood === 'wary') {
      return `<path d="M78 68 H90 M110 68 H122" stroke="#141020" stroke-width="5" stroke-linecap="round"/>
        <path d="M94 92 Q100 86 106 92" stroke="#141020" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M132 52 q8 10 0 15 q-8 -5 0 -15" fill="#7de7ff" stroke="#141020" stroke-width="2"/>`;
    }
    if (mood === 'hostile') {
      return `<path d="M76 62 L92 70 M124 62 L108 70" stroke="#141020" stroke-width="5" stroke-linecap="round"/>
        <rect x="80" y="72" width="10" height="7" rx="2" fill="#141020"/><rect x="110" y="72" width="10" height="7" rx="2" fill="#141020"/>
        <path d="M88 92 Q100 84 112 92 L108 98 H92 Z" fill="#141020"/>`;
    }
    if (mood === 'shock') {
      return `<circle cx="84" cy="70" r="10" fill="#fff" stroke="#141020" stroke-width="3"/><circle cx="116" cy="70" r="10" fill="#fff" stroke="#141020" stroke-width="3"/>
        <circle cx="84" cy="70" r="3" fill="#141020"/><circle cx="116" cy="70" r="3" fill="#141020"/>
        <ellipse cx="100" cy="94" rx="9" ry="12" fill="#141020"/>`;
    }
    return `<rect x="78" y="66" width="11" height="9" rx="3" fill="#141020"/><rect x="111" y="66" width="11" height="9" rx="3" fill="#141020"/>
      <circle cx="84" cy="69" r="2.5" fill="#fff"/><circle cx="117" cy="69" r="2.5" fill="#fff"/>
      <path d="M92 90 H108" stroke="#141020" stroke-width="4" stroke-linecap="round"/>`;
  }

  function arms(pose, coat, skin) {
    if (pose === 'wave') {
      return `<path d="M64 124 L46 166" stroke="${coat}" stroke-width="14" stroke-linecap="round"/>
        <path d="M136 124 L166 76" stroke="${coat}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="168" cy="72" r="9" fill="${skin}" stroke="#141020" stroke-width="3"/>`;
    }
    if (pose === 'guard') {
      return `<path d="M62 128 L138 158 M138 128 L62 158" stroke="${coat}" stroke-width="14" stroke-linecap="round"/>`;
    }
    if (pose === 'up') {
      return `<path d="M64 124 L36 68 M136 124 L164 68" stroke="${coat}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="34" cy="64" r="9" fill="${skin}" stroke="#141020" stroke-width="3"/>
        <circle cx="166" cy="64" r="9" fill="${skin}" stroke="#141020" stroke-width="3"/>`;
    }
    return `<path d="M64 124 L48 172 M136 124 L152 172" stroke="${coat}" stroke-width="14" stroke-linecap="round"/>`;
  }

  function characterSVG(type) {
    const c = CHAR_CFG[type];
    const accessory = type === 'vendor'
      ? `<rect x="78" y="140" width="44" height="30" rx="4" fill="#fff3cf" stroke="#141020" stroke-width="3"/>`
      : type === 'rider'
        ? `<path d="M70 118 L130 118 L126 132 L74 132 Z" fill="${c.trim}"/>`
        : `<rect x="112" y="122" width="14" height="16" fill="${c.trim}" stroke="#141020" stroke-width="2"/>`;
    return `<svg class="npc-svg mood-neutral" viewBox="0 0 200 250" role="img" aria-label="${NAMES[type]}">
      <defs><pattern id="ht-${type}" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="#140e26" opacity=".18"/></pattern></defs>
      <ellipse cx="100" cy="238" rx="54" ry="9" fill="#080814" opacity=".45"/>
      <path d="M76 178 h18 v52 h-18 z M106 178 h18 v52 h-18 z" fill="#22253f" stroke="#141020" stroke-width="4"/>
      <path d="M60 110 Q100 96 140 110 L144 184 L56 184 Z" fill="${c.coat}" stroke="#141020" stroke-width="5"/>
      <path d="M60 110 Q100 96 140 110 L144 184 L56 184 Z" fill="url(#ht-${type})"/>
      ${accessory}
      <g class="arms arms-idle">${arms('idle', c.coat, c.skin)}</g>
      <g class="arms arms-wave">${arms('wave', c.coat, c.skin)}</g>
      <g class="arms arms-guard">${arms('guard', c.coat, c.skin)}</g>
      <g class="arms arms-up">${arms('up', c.coat, c.skin)}</g>
      <ellipse cx="100" cy="72" rx="40" ry="44" fill="${c.skin}" stroke="#141020" stroke-width="5"/>
      ${headwear(type, c)}
      <g class="face face-neutral">${face('neutral')}</g>
      <g class="face face-friendly">${face('friendly')}</g>
      <g class="face face-wary">${face('wary')}</g>
      <g class="face face-hostile">${face('hostile')}</g>
      <g class="face face-shock">${face('shock')}</g>
    </svg>`;
  }

  // ===== 行为、分支与台词 =====
  const ACTIONS = {
    greet: { label: '上前打招呼', hint: '先释放善意', impact: { vendor: 7, rider: 5, cop: 3 }, alert: 0 },
    tip: { label: '递上小费', hint: '用钱换好感', impact: { vendor: 12, rider: 6, cop: -2 }, alert: 0 },
    ask: { label: '问个路', hint: '普通交流', impact: { vendor: 4, rider: 2, cop: 3 }, alert: 0 },
    honk: { label: '按喇叭挑衅', hint: '制造冲突', impact: { vendor: -12, rider: -18, cop: -16 }, alert: 10 },
    taunt: { label: '出言挑衅', hint: '升级冲突', impact: { vendor: -15, rider: -20, cop: -22 }, alert: 14 },
    leave: { label: '默默走开', hint: '结束互动', impact: { vendor: -2, rider: -2, cop: 0 }, alert: 0 },
    chat: { label: '继续寒暄', hint: '巩固关系', impact: { vendor: 8, rider: 5, cop: 4 }, alert: 0 },
    borrow: { label: '借车一用', hint: '试探边界', impact: { vendor: -8, rider: -16, cop: -12 }, alert: 8 },
    bribe: { label: '掏钱打听', hint: '灰色交易', impact: { vendor: 6, rider: 1, cop: -14 }, alert: 8 },
    apologize: { label: '道歉', hint: '给冲突降温', impact: { vendor: 8, rider: 10, cop: 7 }, alert: -8 },
    compensate: { label: '掏钱赔罪', hint: '付出代价', impact: { vendor: 9, rider: 8, cop: 4 }, alert: -6 },
    steal: { label: '加速抢车', hint: '严重违法', impact: { vendor: -24, rider: -30, cop: -34 }, alert: 30 },
    flee: { label: '加速逃离', hint: '甩开现场', impact: { vendor: -4, rider: -6, cop: -12 }, alert: 8 },
    confront: { label: '停车对峙', hint: '正面硬碰', impact: { vendor: -12, rider: -16, cop: -24 }, alert: 18 },
    abandon: { label: '弃车逃跑', hint: '留下麻烦', impact: { vendor: -8, rider: -12, cop: -18 }, alert: 12 },
    thanks: { label: '道谢离开', hint: '体面收尾', impact: { vendor: 6, rider: 4, cop: 5 }, alert: -2 },
    observe: { label: '远远观察', hint: '保持距离', impact: { vendor: -1, rider: -1, cop: 1 }, alert: -4 }
  };

  const BRANCHES = {
    start: ['greet', 'tip', 'honk', 'leave'],
    greet: ['tip', 'ask', 'taunt', 'leave'],
    tip: ['chat', 'borrow', 'taunt', 'leave'],
    ask: ['thanks', 'ask', 'bribe', 'taunt'],
    honk: ['apologize', 'taunt', 'compensate', 'steal'],
    taunt: ['apologize', 'taunt', 'compensate', 'steal'],
    steal: ['flee', 'confront', 'abandon'],
    leave: ['greet', 'tip', 'honk', 'leave'],
    chat: ['thanks', 'borrow', 'taunt', 'leave'],
    borrow: ['thanks', 'taunt', 'steal', 'leave'],
    bribe: ['thanks', 'ask', 'taunt', 'leave'],
    apologize: ['chat', 'tip', 'greet', 'leave'],
    compensate: ['chat', 'thanks', 'greet', 'leave'],
    flee: ['greet', 'observe', 'leave'],
    confront: ['apologize', 'taunt', 'steal', 'flee'],
    abandon: ['greet', 'observe', 'leave'],
    thanks: ['greet', 'tip', 'honk', 'leave'],
    observe: ['greet', 'tip', 'leave']
  };

  const MOOD_LINES = {
    vendor: {
      friendly: ['老朋友！给你留了最好的。', '今天算你便宜点！'],
      neutral: ['看看今天的新货？', '要点什么？'],
      wary: ['你到底想干嘛？', '别乱碰东西。'],
      hostile: ['别靠近我！', '我记着你呢。'],
      shock: ['抢劫啦！有人抢东西！', '我的货！']
    },
    rider: {
      friendly: ['你还算讲道理，兜一圈？', '下次带你飙一段。'],
      neutral: ['哟，哥们。', '有话快说。'],
      wary: ['别挡路，我要走了。', '你找我有事？'],
      hostile: ['再敢靠近试试！', '我这人记仇。'],
      shock: ['我的车！你给我站住！', '你疯了？！']
    },
    cop: {
      friendly: ['不错，继续保持。', '需要帮忙就喊我。'],
      neutral: ['巡逻中，没事别逗留。', '晚上好好开车。'],
      wary: ['这里最近不太平，注意点。', '有什么事？'],
      hostile: ['站住！别再往前走。', '我已经记下你了。'],
      shock: ['停下！把东西放下，手放视线内！', '别动！']
    }
  };

  const SPECIAL_LINES = {
    apologize: { vendor: '算了，下次注意点。', rider: '行吧，这次不跟你计较。', cop: '知道错了就好，走吧。' },
    bribe: { vendor: '悄悄说，我懂。', rider: '你挺上道。', cop: '收起你的钱，别让我看见。' },
    steal: { vendor: '抢劫啦！', rider: '我的车！站住！', cop: '停下！手放视线内！' },
    honk: { vendor: '吵什么吵！', rider: '你按给谁看？', cop: '喇叭别乱按。' },
    taunt: { vendor: '你嘴放干净点！', rider: '想打架是不是？', cop: '别找麻烦，先生。' }
  };

  const state = {
    npcs: {}, mood: {}, selected: 'vendor', lastAction: null,
    interactions: 0, alert: 0, total: 0, used: new Set(), memory: [], trail: [], dialogue: ''
  };

  function pickLine(id, mood) {
    const pool = MOOD_LINES[id][mood] || MOOD_LINES[id].neutral;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function initState() {
    state.npcs = {}; state.mood = {};
    IDS.forEach((id) => {
      state.npcs[id] = { att: INITIAL[id], hist: [INITIAL[id]], total: 0 };
      state.mood[id] = moodOf(INITIAL[id]);
    });
    state.selected = 'vendor'; state.lastAction = null;
    state.interactions = 0; state.alert = 0; state.total = 0;
    state.used = new Set(); state.memory = []; state.trail = [];
    state.dialogue = pickLine('vendor', 'neutral');
  }

  function choices() {
    let pool = (BRANCHES[state.lastAction] || BRANCHES.start).slice();
    const mood = moodOf(state.npcs[state.selected].att);
    if (mood === 'hostile' && !pool.includes('apologize')) pool = ['apologize', ...pool.slice(0, 3)];
    if (mood === 'friendly' && !pool.includes('chat')) pool = ['chat', ...pool.slice(0, 3)];
    return pool.slice(0, 4);
  }

  function renderFigures(hitId) {
    const host = document.getElementById('figures');
    host.innerHTML = IDS.map((id) => {
      const svg = characterSVG(id).replace('mood-neutral', `mood-${state.mood[id]}`);
      return `<button type="button" class="figure ${id === state.selected ? 'selected' : ''} ${id === hitId ? 'hit' : ''}" data-npc="${id}" aria-label="选择${NAMES[id]}">
        ${svg}<span class="nameplate">${NAMES[id]} · ${moodLabel(state.mood[id])}</span>
      </button>`;
    }).join('');
    host.querySelectorAll('.figure').forEach((btn) => btn.addEventListener('click', () => selectNpc(btn.dataset.npc)));
  }

  function renderBubble() {
    const index = IDS.indexOf(state.selected);
    const bubble = document.getElementById('bubble');
    bubble.style.left = window.innerWidth < 680 ? '50%' : ['17%', '50%', '83%'][index];
    document.getElementById('bubbleName').textContent = NAMES[state.selected];
    document.getElementById('bubbleText').textContent = `“${state.dialogue}”`;
  }

  function renderActions() {
    const host = document.getElementById('actions');
    host.innerHTML = choices().map((id) => {
      const action = ACTIONS[id];
      const delta = action.impact[state.selected];
      return `<button type="button" class="action" data-action="${id}">
        <span class="action-main"><b>${action.label}</b><small>${action.hint}</small></span>
        <span class="action-impact ${delta > 0 ? 'good' : ''}">${NAMES[state.selected]} ${delta > 0 ? '+' : ''}${delta}</span>
      </button>`;
    }).join('');
    host.querySelectorAll('[data-action]').forEach((btn) => btn.addEventListener('click', () => doAction(btn.dataset.action)));
  }

  function renderMeters() {
    const host = document.getElementById('meters');
    host.innerHTML = IDS.map((id) => {
      const npc = state.npcs[id];
      const half = Math.abs(npc.att) / 2;
      const left = npc.att >= 0 ? 50 : 50 - half;
      const color = npc.att <= -40 ? '#ff4f8b' : npc.att < 0 ? '#ff9b6b' : npc.att < 40 ? '#5ce8ff' : '#31c48d';
      return `<button type="button" class="meter ${id === state.selected ? 'active' : ''}" data-meter="${id}">
        <span class="meter-top"><span>${NAMES[id]} · ${moodLabel(state.mood[id])}</span><b>${npc.att > 0 ? '+' : ''}${npc.att}</b></span>
        <span class="meter-track"><span class="meter-center"></span><span class="meter-fill" style="left:${left}%;width:${Math.max(2, half)}%;background:${color}"></span></span>
      </button>`;
    }).join('');
    host.querySelectorAll('[data-meter]').forEach((btn) => btn.addEventListener('click', () => selectNpc(btn.dataset.meter)));
  }

  function renderMemory() {
    const host = document.getElementById('memory');
    host.innerHTML = state.memory.length
      ? state.memory.map((m) => `<li class="${m.delta > 0 ? 'good' : 'bad'}"><b>${m.who}</b> · ${m.action} ${m.delta > 0 ? '+' : ''}${m.delta}<br />“${m.text}”${m.drifts ? '<br />旁听：' + m.drifts : ''}</li>`).join('')
      : '<li class="empty">还没有人记得你。</li>';
  }

  function renderSteps() {
    const npc = state.npcs[state.selected];
    const labels = choices().map((id) => ACTIONS[id].label).join(' / ');
    const prev = state.lastAction ? ACTIONS[state.lastAction].label : '开始';
    document.getElementById('stepChess').textContent = `上一步「${prev}」→ 当前 ${labels}`;
    document.getElementById('stepRl').textContent = `态度 ${npc.att > 0 ? '+' : ''}${npc.att} · 累计奖励 ${state.total > 0 ? '+' : ''}${state.total}`;
    const hist = npc.hist.slice(-24);
    const points = hist.map((v, i) => `${hist.length === 1 ? 0 : i * (220 / (hist.length - 1))},${23 - (v / 100) * 19}`).join(' ');
    document.getElementById('sparkLine').setAttribute('points', points);
    document.getElementById('stepMulti').textContent = `三人独立记分，旁观行为也会传开；警戒 ${state.alert}%`;
    const values = IDS.map((id) => state.npcs[id].att);
    const depth = Math.min(state.memory.length, 10) / 10 * 30;
    const spread = (Math.max(...values) - Math.min(...values)) / 200 * 25;
    const variety = state.used.size / Object.keys(ACTIONS).length * 25;
    const tiers = new Set(IDS.map((id) => moodOf(state.npcs[id].att))).size / 4 * 20;
    const score = Math.round(depth + spread + variety + tiers);
    document.getElementById('stepEval').textContent = `可信度 ${score} / 100 · 随机台词基线 20`;
    document.getElementById('scoreBar').style.width = `${score}%`;
  }

  function renderAll(hitId) {
    renderFigures(hitId);
    renderBubble();
    renderActions();
    renderMeters();
    renderMemory();
    renderSteps();
    document.getElementById('hudCount').textContent = String(state.interactions);
    document.getElementById('hudAlert').textContent = `${state.alert}%`;
    document.getElementById('trail').textContent = `上一步：${state.lastAction ? ACTIONS[state.lastAction].label : '刚走到街边'}`;
  }

  function selectNpc(id) {
    state.selected = id;
    state.dialogue = pickLine(id, state.mood[id]);
    renderAll();
  }

  function doAction(id) {
    const action = ACTIONS[id];
    const targetId = state.selected;
    const target = state.npcs[targetId];
    let delta = action.impact[targetId];
    if (delta > 0 && target.att <= -40) delta = Math.round(delta * 0.5);
    if (delta < 0 && target.att >= 40) delta = Math.round(delta * 0.5);
    target.att = clamp(target.att + delta, -100, 100);
    target.total += delta;
    target.hist.push(target.att);

    const drifts = [];
    const driftMap = {};
    IDS.forEach((otherId) => {
      if (otherId === targetId) return;
      const other = state.npcs[otherId];
      const drift = delta < 0 ? (otherId === 'cop' ? -4 : -2) : (delta > 0 ? 1 : 0);
      driftMap[otherId] = drift;
      other.att = clamp(other.att + drift, -100, 100);
      other.total += drift;
      other.hist.push(other.att);
      if (drift) drifts.push(`${NAMES[otherId]} ${drift > 0 ? '+' : ''}${drift}`);
    });

    state.alert = clamp(state.alert + action.alert, 0, 100);
    IDS.forEach((npcId) => {
      state.mood[npcId] = npcId === targetId
        ? moodAfterAction(delta, target.att, id)
        : moodAfterAction(driftMap[npcId], state.npcs[npcId].att, id);
    });
    state.dialogue = (SPECIAL_LINES[id] && SPECIAL_LINES[id][targetId]) || pickLine(targetId, state.mood[targetId]);
    state.interactions += 1;
    state.total += delta;
    state.used.add(id);
    state.lastAction = id;
    state.trail.unshift(action.label);
    state.trail = state.trail.slice(0, 4);
    state.memory.unshift({ who: NAMES[targetId], action: action.label, delta, text: state.dialogue, drifts: drifts.join('、') });
    state.memory = state.memory.slice(0, 8);
    renderAll(targetId);
  }

  window.addEventListener('resize', () => renderBubble());
  document.getElementById('restart').addEventListener('click', () => { initState(); renderAll(); });
  initState();
  renderAll();
})();
