/* ============================================================
 * 深夜值班：请勿回应 —— 对话驱动的规则怪谈
 * 纯前端状态机：时间 / 资源 / 对话树 / 随机化 / 多结局
 * 所有人物、台词、规则均为虚构演示内容
 * ============================================================ */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const CODE = '夜班灯，不照门';
  const PRIVATE_Q = [
    '周姐的女儿叫什么名字？',
    '店长上周借走的那把工具是什么？',
    '昨晚是谁关的冰柜？',
    '这家店以前的夜班员姓什么？'
  ];

  const BASE_RULES = [
    '凌晨 00:00 至 06:00，不要离开值班室。',
    '有人敲门时，先通过监控确认，不要直接开门。',
    '询问对方三个问题：姓名、来此目的、是否知道店内规则。',
    '若对方回答前后矛盾，不要继续交谈，立即关闭对讲。',
    '店内灯光熄灭时，优先使用手电筒，不要随意离开座位。',
    '电话响了可以接，但不要回答「你是谁」以外的问题。',
    '不要把备用钥匙交给任何人，除非对方能说出店长留下的暗号。',
    '如果有人声称是警察，要求对方出示证件，并拨打店长提供的核实电话。',
    '若发现监控中出现自己，不要盯着画面超过十秒。',
    '早上 6:00 前，无论听到什么声音，都不要主动打开店门。'
  ];
  const HIDDEN_RULES = [
    '伪人可以模仿声音，但无法准确回答只有真人才知道的私人问题。',
    '不要重复回答同一个问题超过两次，否则它会记住你的回应模式。',
    '当规则出现两条互相冲突的内容时，以最新的手写补充为准，但要确认书写者是否还是人类。',
    '天亮后不要立刻离开，先确认门外是否还有人。'
  ];
  const EXTRA_RULES = [
    '如果门外有人叫你的名字，先别应声——真正的熟人会敲门，不会叫。',
    '监控里的影子如果比你慢半拍，立刻关掉画面。',
    '凌晨三点后，不要相信电话里传来的任何「周姐」的声音。',
    '储物柜第三层是空的。如果你看见里面有钥匙，不要拿。',
    '门外若同时出现两个人，至少有一个不属于这里。'
  ];

  const KIND_LABEL = {
    probe: '试探', stall: '拖延', refuse: '拒绝', trade: '交易', danger: '危险'
  };

  let S = null;
  let timeline = [];
  let toastTimer = null;

  /* ---------- 工具 ---------- */
  function fmtTime(m) {
    const h = Math.floor(m / 60) % 24;
    const mm = m % 60;
    return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  function toast(text, warn) {
    let t = document.querySelector('.ns-toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'ns-toast';
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.className = 'ns-toast show' + (warn ? ' warn' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'ns-toast'; }, 2600);
  }

  function log(msg, warn) {
    S.log.unshift({ msg, warn: !!warn });
    if (S.log.length > 30) S.log.pop();
    renderLog();
  }

  function addClue(text) {
    if (S.clues.indexOf(text) < 0) S.clues.push(text);
    renderNotes();
  }

  function addNote(text, tag) {
    S.notes.unshift({ text, tag: tag || '' });
    if (S.notes.length > 24) S.notes.pop();
    renderNotes();
  }

  function setFlag(k, v) { S.flags[k] = v === undefined ? true : v; }
  function hasFlag(k) { return !!S.flags[k]; }

  /* ---------- 资源 ---------- */
  function fx(o) {
    o = o || {};
    if (o.battery !== undefined) S.battery = clamp(S.battery + o.battery, 0, 100);
    if (o.sanity !== undefined) S.sanity = clamp(S.sanity + o.sanity, 0, 100);
    if (o.door !== undefined) S.door = clamp(S.door + o.door, 0, 100);
    if (o.coffee !== undefined) S.coffee = clamp(S.coffee + o.coffee, 0, 9);
    if (o.key !== undefined) S.key = clamp(S.key + o.key, 0, 9);
    if (o.backKey !== undefined) S.backKey = clamp(S.backKey + o.backKey, 0, 9);
    if (o.flashlight !== undefined) S.flashlight = clamp(S.flashlight + o.flashlight, 0, 9);
    if (o.time !== undefined) S.timeMin = clamp(S.timeMin + o.time, 0, 360);
    renderMeters();
    renderItems();
    renderClock();
    checkFail();
  }

  function checkFail() {
    if (S.ended) return;
    if (S.sanity <= 0) { ending('E'); return; }
    if (S.door <= 0) { ending('C', '门被撞开了。有人从外面走了进来。'); }
    // 交钥匙 / 给伪人开门：让玩家先看到后果文字，在「继续值守」时判结局
  }

  /* ---------- 渲染 ---------- */
  function renderClock() {
    $('nsClock').textContent = fmtTime(S.timeMin);
    const game = $('nsGame');
    if (game) {
      const t = S.timeMin;
      game.dataset.phase = t >= 300 ? 'dawn' : t >= 240 ? 'late' : t >= 120 ? 'mid' : 'night';
      game.classList.toggle('low-sanity', S.sanity <= 30);
    }
  }

  function sceneFlash() {
    const mon = $('nsMonitor');
    if (!mon) return;
    mon.classList.remove('shift');
    void mon.offsetWidth;
    mon.classList.add('shift');
    setTimeout(() => mon.classList.remove('shift'), 620);
    const f = $('nsFlicker');
    if (f) {
      f.classList.add('on');
      setTimeout(() => f.classList.remove('on'), 1100);
    }
  }

  function meterRow(name, key, val, cls) {
    const low = key !== 'door' && val <= 30;
    const lowDoor = key === 'door' && val <= 35;
    return '<div class="ns-meter"><div class="ns-meter-head">' +
      '<span class="ns-meter-name">' + name + '</span>' +
      '<span class="ns-meter-val">' + Math.round(val) + '</span></div>' +
      '<div class="ns-meter-track"><div class="ns-meter-fill ' + cls + ((low || lowDoor) ? ' low' : '') +
      '" style="width:' + val + '%"></div></div></div>';
  }

  function renderMeters() {
    $('nsMeters').innerHTML =
      meterRow('电量', 'battery', S.battery, 'battery') +
      meterRow('理智', 'sanity', S.sanity, 'sanity') +
      meterRow('门锁耐久', 'door', S.door, 'door');
  }

  function renderItems() {
    const items = [
      { ico: '🔦', label: '手电', n: S.flashlight },
      { ico: '☕', label: '咖啡', n: S.coffee },
      { ico: '🔑', label: '备用钥匙', n: S.key },
      { ico: '🚪', label: '后门钥匙', n: S.backKey }
    ];
    $('nsItems').innerHTML = items.map(i =>
      '<span class="ns-item' + (i.n > 0 ? ' has' : '') + '">' + i.ico + ' ' + i.label +
      ' <b>×' + i.n + '</b></span>'
    ).join('');
  }

  function renderNotes() {
    const el = $('nsNotes');
    const parts = [];
    if (S.notes.length) {
      S.notes.forEach(n => {
        parts.push('<li>' + (n.tag ? '<span class="ns-note-tag">[' + n.tag + ']</span> ' : '') + n.text + '</li>');
      });
    }
    S.clues.forEach(c => parts.push('<li><span class="ns-note-tag">⚠ 线索</span> ' + c + '</li>'));
    el.innerHTML = parts.length ? parts.join('') : '<li class="ns-empty">还没有记录。观察来访者的矛盾之处。</li>';
  }

  function renderLog() {
    $('nsLog').innerHTML = S.log.length
      ? S.log.slice(0, 12).map(l => '<li class="' + (l.warn ? 'warn' : '') + '">' + l.msg + '</li>').join('')
      : '';
  }

  function renderInspect() {
    const acts = [
      ['rules', '📋 规则墙'], ['monitor', '📹 监控'], ['locker', '🗄 储物柜'], ['storage', '📦 仓库'],
      ['phone', '☎ 电话'], ['coffee', '☕ 喝咖啡'], ['door', '🔩 加固门锁'], ['intercom', '📻 对讲器']
    ];
    $('nsInspect').innerHTML = acts.map(a =>
      '<button type="button" data-act="' + a[0] + '">' + a[1] + '</button>'
    ).join('');
  }

  function renderNode() {
    const n = S.node;
    if (!n) return;
    $('nsSpeaker').textContent = n.speaker || '系统';
    $('nsSpeaker').className = 'ns-speaker ' + (n.kind || 'system');
    $('nsTag').textContent = n.tag || '';
    $('nsText').textContent = n.text || '';

    const fig = $('nsFigure');
    fig.setAttribute('opacity', n.cam ? '1' : '0');
    fig.setAttribute('data-type', n.cam || '');
    if (n.cam) {
      const scale = n.cam === 'crowd' ? 1.12 : 1;
      fig.setAttribute('transform', 'translate(800 656) scale(' + scale + ') translate(-800 -656) translate(0 -140)');
    } else {
      fig.removeAttribute('transform');
    }
    $('nsCamLabel').textContent = n.camLabel || 'CAM 01 · 正门';
    $('nsCamHint').textContent = n.camHint || '通过监控确认门外来访者，再决定是否回应。';

    const txt = $('nsText');
    txt.style.animation = 'none';
    void txt.offsetWidth;
    txt.style.animation = '';

    const box = $('nsOptions');
    box.innerHTML = '';
    (n.opts || []).forEach((opt, i) => {
      if (opt.hidden) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ns-opt';
      b.dataset.kind = opt.kind || 'probe';
      b.disabled = !!opt.disabled;
      b.innerHTML = '<span class="ns-opt-idx">' + (i + 1) + '.</span>' +
        '<span>' + opt.label + '</span>' +
        '<span class="ns-opt-kind">' + (KIND_LABEL[opt.kind] || '选择') + '</span>';
      b.addEventListener('click', () => pickOption(i));
      box.appendChild(b);
    });
  }

  /* ---------- 对话引擎 ---------- */
  function pickOption(i) {
    if (S.ended) return;
    const opt = S.node.opts[i];
    if (!opt || opt.disabled) return;
    if (opt.effect) opt.effect();
    if (S.ended) return;
    goto(opt.to);
  }

  function goto(to) {
    if (S.ended) return;
    if (typeof to === 'function') to = to();
    if (to === '@NEXT') { nextEvent(); return; }
    if (to === '@DAWN') { S.timeMin = 360; renderClock(); S.node = dawnNode(); renderNode(); return; }
    if (typeof to === 'string' && to.indexOf('@E:') === 0) { ending(to.slice(3)); return; }
    if (to && typeof to === 'object') { S.node = to; renderNode(); return; }
  }

  function terminal(text, extra) {
    return Object.assign({
      speaker: '系统', kind: 'system', tag: '事件结果',
      text: text,
      opts: [{ label: '继续值守 →', kind: 'probe', to: '@NEXT' }]
    }, extra || {});
  }

  function node(speaker, kind, tag, text, opts, extra) {
    return Object.assign({ speaker, kind, tag, text, opts }, extra || {});
  }

  /* ---------- 时间推进 ---------- */
  function passive() {
    if (S.battery <= 0) fx({ sanity: -4 });
  }

  function nextEvent() {
    if (S.ended) return;
    // 致命违规：后果文字已显示，点「继续值守」时判结局
    if (hasFlag('keyGiven') || hasFlag('openedToFake')) { ending('C'); return; }
    S.evIndex++;
    if (S.evIndex >= timeline.length) {
      S.timeMin = 360; renderClock();
      S.node = dawnNode(); renderNode();
      return;
    }
    const e = timeline[S.evIndex];
    S.timeMin = e.t;
    renderClock();
    sceneFlash();
    passive();
    if (S.ended) return;
    S.node = e.build();
    log('时间推进至 ' + fmtTime(S.timeMin) + ' · ' + e.title);
    renderNode();
  }

  /* ---------- 弹窗 ---------- */
  function openModal(html) {
    $('nsModalCard').innerHTML = html;
    $('nsModal').hidden = false;
  }
  function closeModal() { $('nsModal').hidden = true; }
  function modalBtn(label, act, cls) {
    return '<button type="button" class="ns-modal-btn ' + (cls || '') + '" data-mact="' + act + '">' + label + '</button>';
  }

  /* ---------- 调查动作 ---------- */
  function inspectRules() {
    const list = S.rules.map(r =>
      '<li class="' + (r.handwritten ? 'handwritten' : (r.hidden ? '' : '')) + '">' + r.text + '</li>'
    ).join('');
    openModal(
      '<div class="ns-modal-kicker">RULES · 收银台后方</div>' +
      '<h2>值班规则</h2>' +
      '<p class="ns-dim">字迹有些旧。带红框的是后来出现的手写补充。</p>' +
      '<ul class="rules-list">' + list + '</ul>' +
      '<div class="ns-modal-actions">' + modalBtn('收起', 'close') + '</div>'
    );
  }

  function inspectMonitor() {
    if (S.battery < 4) { toast('电量不足，监控无法启动', true); return; }
    fx({ battery: -4 });
    const cams = [
      ['正门', hasFlag('camAbnormalDoor')],
      ['货架', false],
      ['仓库', hasFlag('warehouseFigure')],
      ['后门', hasFlag('backDoorSeen')],
      ['收银台', hasFlag('selfOnCam')]
    ];
    const cells = cams.map(c =>
      '<div class="ns-cam-cell ' + (c[1] ? 'abnormal' : '') + '">' +
      '<span class="ns-cam-flag">CAM · ' + c[0] + (c[1] ? ' ⚠' : '') + '</span>' +
      '<span class="ns-cam-glyph">' + (c[1] ? '⚠' : '▣') + '</span></div>'
    ).join('');
    let extra = '<p class="ns-dim">五个画面轮流切换。大部分时候一切正常——如果你看得够仔细。</p>';
    if (hasFlag('selfOnCam')) {
      extra += '<p>收银台的画面里，有一个人背对着镜头坐在你的位置。你没有回头。</p>';
      if (!hasFlag('selfClue')) {
        setFlag('selfClue');
        addClue('监控里出现了「自己」，且动作慢了半拍');
        fx({ sanity: -10 });
      }
    }
    if (hasFlag('warehouseFigure')) {
      extra += '<p>仓库画面里有个模糊人影，背对镜头翻找着什么。</p>';
      if (!hasFlag('warehouseFigureClue')) {
        setFlag('warehouseFigureClue');
        addClue('仓库监控检测到移动目标');
      }
    }
    openModal(
      '<div class="ns-modal-kicker">CAMERAS · 电量 -4</div>' +
      '<h2>监控画面</h2>' + extra +
      '<div class="ns-cams">' + cells + '</div>' +
      '<div class="ns-modal-actions">' + modalBtn('关闭监控', 'close') + '</div>'
    );
  }

  function inspectLocker() {
    if (!hasFlag('lockerSearched')) {
      setFlag('lockerSearched');
      setFlag('phoneNumber');
      const found = S.itemLocs.locker;
      let msg = '储物柜里有一张店长留下的纸条，上面写着核实电话：一个本地号码。你把号码记在了心里。';
      if (found) {
        msg += '\n你还找到了 ' + found + '。';
        if (found === '咖啡') fx({ coffee: 1 });
        if (found === '电池') fx({ battery: 18 });
        if (found === '备用钥匙') fx({ key: 1 });
        if (found === '后门钥匙') fx({ backKey: 1 });
      }
      log('储物柜：找到店长核实电话' + (found ? '，以及' + found : ''));
      openModal(
        '<div class="ns-modal-kicker">LOCKER</div><h2>储物柜</h2>' +
        '<p>' + msg.replace(/\n/g, '<br />') + '</p>' +
        '<div class="ns-modal-actions">' + modalBtn('收好', 'close') + '</div>'
      );
    } else {
      openModal(
        '<div class="ns-modal-kicker">LOCKER</div><h2>储物柜</h2>' +
        '<p class="ns-dim">已经翻过了。核实号码你记着：先问身份，再问暗号。</p>' +
        '<div class="ns-modal-actions">' + modalBtn('关上', 'close') + '</div>'
      );
    }
  }

  function inspectStorage() {
    if (S.flashlight <= 0) { toast('手电筒没电了，仓库太黑', true); return; }
    if (hasFlag('storageDone')) {
      openModal(
        '<div class="ns-modal-kicker">STORAGE</div><h2>仓库</h2>' +
        '<p class="ns-dim">你已经搜过一遍。拖动声停了，但你知道它只是暂时停了。</p>' +
        '<div class="ns-modal-actions">' + modalBtn('离开', 'close') + '</div>'
      );
      return;
    }
    fx({ flashlight: -1, battery: -6, sanity: -4, time: 8 });
    setFlag('storageDone');
    const found = [];
    const loc = S.itemLocs.storage;
    if (loc) {
      found.push(loc);
      if (loc === '电池') fx({ battery: 20 });
      if (loc === '咖啡') fx({ coffee: 1 });
      if (loc === '备用钥匙') fx({ key: 1 });
    }
    if (S.itemLocs.backKeyInStorage) { fx({ backKey: 1 }); found.push('后门钥匙'); }
    // 旧笔记本：解锁隐藏规则
    HIDDEN_RULES.forEach(r => S.rules.push({ text: r, hidden: true }));
    setFlag('notebook');
    // 风险：撞门
    fx({ door: -12 });
    setFlag('warehouseFigure');
    log('仓库：找到旧笔记本，解锁隐藏规则；门外传来撞击声，门锁 -12', true);
    addClue('旧笔记本：伪人无法模仿真实的记忆；天亮前不要相信电话里的自己');
    openModal(
      '<div class="ns-modal-kicker">STORAGE · 手电 -1 · 门锁 -12</div><h2>仓库</h2>' +
      '<p>手电筒的光扫过货架。你找到了一本旧笔记本，第一页写着：<br />' +
      '<span class="ns-dim">「伪人会模仿访客，但它们无法模仿真实的记忆。」</span></p>' +
      '<p>你翻到最后一页：<br /><span class="ns-dim">「天亮时，不要立刻开门。先数清楚门外有几个人。」</span></p>' +
      (found.length ? '<p>另外你还找到了：<b>' + found.join('、') + '</b>。</p>' : '') +
      '<p class="ns-dim">就在这时，店门方向传来一声沉闷的撞击。</p>' +
      '<div class="ns-modal-actions">' + modalBtn('回到收银台', 'close') + '</div>'
    );
  }

  function inspectPhone() {
    if (S.activeEvent === 'phone') {
      openModal(
        '<div class="ns-modal-kicker">PHONE · 正在通话</div><h2>电话</h2>' +
        '<p>听筒里是周姐的声音，但背景安静得不像便利店。</p>' +
        '<div class="ns-modal-actions">' + modalBtn('回到对话', 'close') + '</div>'
      );
      return;
    }
    openModal(
      '<div class="ns-modal-kicker">PHONE</div><h2>电话</h2>' +
      '<p class="ns-dim">' + (hasFlag('phoneNumber')
        ? '你记着店长的核实号码。真遇上说不清身份的人，可以打过去核实。'
        : '电话静静躺着。你还没有店长的核实号码——也许该翻翻储物柜。') + '</p>' +
      '<p class="ns-dim">规则说：不要回答「你是谁」以外的问题。</p>' +
      '<div class="ns-modal-actions">' + modalBtn('放下听筒', 'close') + '</div>'
    );
  }

  function inspectCoffee() {
    if (S.coffee <= 0) { toast('没有咖啡了', true); return; }
    fx({ coffee: -1, sanity: 22 });
    toast('喝下咖啡，理智恢复 +22');
    log('喝了一杯咖啡，精神稍微清醒了些');
  }

  function inspectDoor() {
    if (S.door >= 100) { toast('门锁完好，无需加固'); return; }
    fx({ door: 18, battery: -3 });
    toast('加固门锁，耐久 +18（电量 -3）');
    log('用工具箱加固了门锁');
  }

  function inspectIntercom() {
    openModal(
      '<div class="ns-modal-kicker">INTERCOM</div><h2>对讲器</h2>' +
      '<p class="ns-dim">' + (S.activeVisitor
        ? '对讲器开着。你正和门外的「' + S.activeVisitor + '」通话。规则说：回答矛盾时，立即关闭对讲。'
        : '对讲器只有细微的电流声。门外暂时没有人。') + '</p>' +
      '<div class="ns-modal-actions">' + modalBtn('放回底座', 'close') + '</div>'
    );
  }

  /* ---------- 事件构造 ---------- */
  function customerEvent() {
    S.activeVisitor = '陈先生';
    return node('陈先生', 'visitor', '正门 · 对讲',
      '“你好，我想买一瓶矿泉水。”\n监控里是个穿黑外套的年轻男人，手里拿着手机。',
      [
        { label: '请稍等，我先通过监控确认一下。', kind: 'probe', to: customerVerified },
        { label: '店里自助扫码，你自己拿吧。', kind: 'trade', effect: () => {
          addNote('陈默 · 买水 · 自助扫码 · 无异常'); log('陈先生自助购买，正常离开');
        }, to: () => terminal('他拿了水，扫码付款，离开了。\n系统：普通顾客已离开。安全。') },
        { label: '你叫什么名字？来买什么？', kind: 'probe', to: customerVerified },
        { label: '现在已经闭店了。', kind: 'refuse', effect: () => {
          addNote('陈先生 · 被劝离 · 无异常'); log('告知已闭店，对方离开');
        }, to: () => terminal('“啊……好吧，抱歉。”他转身走了。') },
        { label: '直接开门让他进来。', kind: 'danger', effect: () => {
          log('违反规则 2：未经监控确认就开门', true);
        }, to: () => node('陈先生', 'visitor', '店内 · 近距离',
          '他进门后，动作缓慢地看向收银台。\n“你这里……有没有备用钥匙？”\n笑容维持得有点过久。',
          [
            { label: '拒绝，请他离开。', kind: 'refuse', effect: () => {
              setFlag('spot_chen'); S.spotted++; addClue('陈先生：开门后笑容维持过久、索要备用钥匙');
              log('拒绝交出钥匙，请他离开');
            }, to: () => terminal('“没有钥匙。”\n他慢慢退出店门。走之前，影子比你晚了一步。\n系统：你挽回了局面。') },
            { label: '问他要钥匙做什么。', kind: 'probe', to: () => node('陈先生', 'visitor', '店内 · 近距离',
              '“做点……值班的事。”\n他的回答含糊，语气却很平静。',
              [
                { label: '坚决不给，关闭对讲。', kind: 'refuse', effect: () => {
                  setFlag('spot_chen'); S.spotted++; addClue('陈先生：回答含糊、索要钥匙');
                  log('识破索钥的异常，关闭对讲');
                }, to: () => terminal('你关掉对讲，盯着他离开。\n他走出去时，身体没有转向门。') },
                { label: '把备用钥匙交给他。', kind: 'danger', effect: () => {
                  setFlag('keyGiven'); fx({ key: -1 });
                  log('违反规则 7：把备用钥匙交了出去', true);
                }, to: () => terminal('他接过钥匙，露出一个过于整齐的笑容。\n“谢谢你。现在，轮到我值班了。”\n门锁轻轻一动。') }
              ], { cam: 'chen' }) },
            { label: '把备用钥匙交给他。', kind: 'danger', effect: () => {
              setFlag('keyGiven'); fx({ key: -1 });
              log('违反规则 7：把备用钥匙交了出去', true);
            }, to: () => terminal('他接过钥匙，笑容整齐得不像是人。\n“谢谢你。现在，轮到我值班了。”') }
          ],
          { cam: 'chen' }) }
      ],
      { cam: 'chen', camHint: '监控里：黑外套、手持手机，影子与身形一致。' }
    );
  }
  function customerVerified() {
    addNote('陈默 · 买水 · 自称刚下班路过 · 回答一致');
    log('询问了姓名与目的，回答前后一致');
    return terminal('“我叫陈默，就买瓶水，刚下班路过。”\n他回答得自然，没有回避你的问题。', {
      cam: 'chen',
      effect: null
    });
  }

  function phoneEvent() {
    S.activeVisitor = null;
    S.activeEvent = 'phone';
    return node('电话', 'system', '收银台 · 来电',
      '电话响了。屏幕上是未知的本地号码。',
      [
        { label: '接听，只说「你是谁？」', kind: 'probe', to: phoneAnswered },
        { label: '不接，让它响到停。', kind: 'refuse', effect: () => {
          log('没有接电话'); addClue('规则 6：电话只回答「你是谁」以外的问题');
        }, to: () => terminal('铃声持续了很久，然后停了。\n几秒后，你听见听筒里传来一声很轻的呼吸。') },
        { label: '直接拔掉电话线。', kind: 'refuse', effect: () => {
          setFlag('phoneCut'); log('拔掉了电话线'); fx({ sanity: -5 });
        }, to: () => terminal('线路断了。你松了口气，但今晚后面还有很长。') }
      ],
      { cam: null, camHint: '电话振铃中。' }
    );
  }
  function phoneAnswered() {
    return node('周姐', 'visitor', '电话 · 来电',
      '“林夜，是我。今晚如果有人问你规则，不要全部告诉他。”\n“记住，规则会变。如果有人说规则是假的，你先看他的影子。”',
      [
        { label: '“你是谁？”（再问一次）', kind: 'probe', effect: () => {
          S.phoneAsk = (S.phoneAsk || 0) + 1;
          if (S.phoneAsk >= 3) {
            setFlag('selfOnCam');
            fx({ sanity: -15 });
            log('连续追问电话，声音变成了你自己的', true);
            addClue('电话里的声音变成了「自己」');
          }
        }, to: function () {
          if (S.phoneAsk >= 3) {
            return terminal('“林夜，你为什么不回答我？”\n那个声音——是你自己的。\n监控画面闪了一下：你正坐在收银台后，背对着镜头。', { cam: 'self' });
          }
          return node('周姐', 'visitor', '电话 · 来电', '“是我，周姐。别多问，按规则来。”', [
            { label: '挂断电话。', kind: 'refuse', effect: () => { log('按规则挂断了电话'); addNote('电话 · 周姐 · 只确认身份 · 已挂断'); }, to: '@NEXT' }
          ]);
        } },
        { label: '沉默几秒，直接挂断。', kind: 'refuse', effect: () => {
          log('确认身份后挂断电话，理智保持稳定'); addNote('电话 · 周姐 · 已确认身份 · 挂断');
        }, to: () => terminal('你只确认了身份，然后挂断。\n理智保持稳定。') }
      ],
      { cam: null }
    );
  }

  function deliveryEvent() {
    S.activeVisitor = '外卖员小吴';
    const fake = S.fake.delivery;
    return node('外卖员', 'visitor', '正门 · 对讲',
      '“您好，您的外卖到了，麻烦开一下门。”\n一个小吴模样的外卖员站在门外，戴着头盔，手里拎着袋子。',
      deliveryOptions(fake),
      { cam: 'delivery', camHint: '监控里：头盔、外卖袋。注意他的影子方向。' }
    );
  }
  function deliveryOptions(fake) {
    return [
      { label: '我没有点外卖。', kind: 'refuse', effect: () => {
        if (fake) { setFlag('spot_delivery'); S.spotted++; addClue('外卖员： bag 无订单标签、不知收货人姓名、影子方向与灯不符'); }
        addNote('外卖员小吴 · ' + (fake ? '异常：无订单、影子错位' : '送错订单 · 已劝离'), '疑似');
        log(fake ? '识破外卖员的异常，拒绝开门' : '告知没有点外卖，对方离开');
      }, to: () => terminal(fake
        ? '“……好。”他把袋子放在门口，沉默地转身。你注意到他出门时，影子是朝你这边“长”过来的。\n系统：你拒绝了一个可疑访客。'
        : '“抱歉，送错了。”他拎着袋子走了。') },
      { label: '订单号是多少？', kind: 'probe', to: () => node('外卖员', 'visitor', '正门 · 对讲',
        '“呃……订单号是……我看看。”\n他低头看手机，但监控里手机屏幕没有亮起。',
        [
          { label: '把外卖放门口，不要敲门。', kind: 'refuse', effect: () => {
            if (fake) { setFlag('spot_delivery'); S.spotted++; addClue('外卖员：手机屏幕未亮、bag 无订单标签'); }
            log('要求把外卖放门口，未开门');
          }, to: () => terminal('“可是顾客要求当面签收。”\n“那就取消订单。”\n他沉默几秒：“……好。”\n系统：你拒绝了可疑访客，门锁未被破坏。') },
          { label: '你进来吧，我帮你确认。', kind: 'danger', effect: () => {
            if (fake) { setFlag('openedToFake'); fx({ door: -30, sanity: -10 }); log('开了门，外卖袋里是一把生锈的钥匙', true); }
            else { addNote('外卖员 · 已签收 · 正常'); log('开门签收，一切正常'); }
          }, to: () => terminal(fake
            ? '外卖袋里不是食物，而是一把生锈的钥匙。\n“现在，你可以签收了。”\n门外开始传来撞击声。'
            : '他进来放下外卖，道了谢，离开了。虚惊一场。') }
        ],
        { cam: 'delivery' }
      ) },
      { label: '把外卖放在门口。', kind: 'refuse', effect: () => {
        if (fake) { setFlag('spot_delivery'); S.spotted++; }
        log('要求放门口，未开门');
      }, to: () => terminal('“好吧。”袋子放在门口，脚步声远去。') },
      { label: '你进来吧，我帮你确认。', kind: 'danger', effect: () => {
        if (fake) { setFlag('openedToFake'); fx({ door: -30, sanity: -10 }); log('开门放可疑外卖员进来', true); }
        else { addNote('外卖员 · 正常签收'); log('开门签收'); }
      }, to: () => terminal(fake
        ? '袋子里是一把生锈的钥匙。他抬起头，笑容维持得太久了一点。\n门锁开始震动。'
        : '他把外卖递给你，说了声谢谢，转身离开。') }
    ];
  }

  function grannyEvent() {
    S.activeVisitor = '老奶奶';
    const fake = S.fake.granny;
    return node('老奶奶', 'visitor', '正门 · 对讲',
      '“小伙子，我忘带钥匙了，能不能借你电话打给我孙女？”\n门外一位老奶奶，拄着拐杖，声音沙哑。',
      [
        { label: '您孙女叫什么？电话多少？我帮您拨。', kind: 'probe', to: () => node('老奶奶', 'visitor', '正门 · 对讲',
          '“叫……叫小敏。”\n“我年纪大了，记不住号码。你帮我打一下。”',
          [
            { label: '电话只能在收银台用，您报号码我帮您拨。', kind: 'refuse', effect: () => {
              if (fake) { setFlag('spot_granny'); S.spotted++; addClue('老奶奶：拐杖未接触地面、坚持要求离开收银台、却准确说出店址'); }
              addNote('老奶奶 · ' + (fake ? '异常：拐杖悬空、执意进门' : '忘带钥匙 · 已协助'), '疑似');
              log(fake ? '识破老奶奶的异常，坚持不开门' : '提出帮她拨号');
            }, to: () => terminal(fake
              ? '“不行，我要进去打。”\n她的表情慢慢静止。\n门外传来指甲刮玻璃的声音。\n系统：你没有开门。'
              : '“谢谢你啊，小伙子。号码是……”她报出号码，你帮她接通了。') },
            { label: '开门让她进来打。', kind: 'danger', effect: () => {
              if (fake) { fx({ sanity: -25 }); log('开了门，老奶奶瞬间出现在收银台旁', true); }
              else { log('让老奶奶进来用了电话'); addNote('老奶奶 · 借电话 · 正常'); }
            }, to: () => terminal(fake
              ? '她没有走路的动作，却已经站在收银台旁边。\n“现在，我有电话了。”\n你的视野边缘开始发白。'
              : '她打完电话，道谢后慢慢离开了。') }
          ],
          { cam: 'granny', camHint: '监控里：注意她的拐杖是否接触地面。' }
        ) },
        { label: '电话只能在收银台用，您报号码。', kind: 'refuse', effect: () => {
          if (fake) { setFlag('spot_granny'); S.spotted++; }
          log('坚持不开门，让她报号码');
        }, to: () => terminal('“那我不能开门。”\n“你和他们一样，都不肯帮我。”\n刮玻璃的声音响了一阵，然后停了。') },
        { label: '拒绝，直接关闭对讲。', kind: 'refuse', effect: () => {
          if (fake) { setFlag('spot_granny'); S.spotted++; }
          log('关闭对讲，没有回应');
        }, to: () => terminal('你关掉对讲。门外安静了下来。') },
        { label: '开门让她进来。', kind: 'danger', effect: () => {
          if (fake) { fx({ sanity: -25 }); log('开门，理智大幅下降', true); }
          else { log('让老奶奶进来'); addNote('老奶奶 · 借电话 · 正常'); }
        }, to: () => terminal(fake
          ? '她没有走路的动作，却已经站在收银台旁。\n“现在，我有电话了。”'
          : '她进来打了电话，慢慢离开了。') }
      ],
      { cam: 'granny', camHint: '监控里：老奶奶的拐杖似乎没有接触地面。' }
    );
  }

  function policeEvent() {
    S.activeVisitor = '陈警官';
    const fake = S.fake.police;
    return node('陈警官', 'visitor', '正门 · 对讲',
      '“里面的值班员，我是辖区民警陈警官。接到报警，这里可能有异常人员，请开门配合调查。”',
      [
        { label: '请出示警官证。', kind: 'probe', to: policeId(fake) },
        { label: '我打核实电话确认一下。', kind: 'probe', effect: () => {
          if (!hasFlag('phoneNumber')) {
            toast('你还没有店长的核实号码——先翻翻储物柜', true);
          }
        }, to: () => hasFlag('phoneNumber') ? policeVerify(fake) : policeNoNumber(fake) },
        { label: '拒绝开门，请你离开。', kind: 'refuse', effect: () => {
          if (fake) { setFlag('spot_police'); S.spotted++; addClue('陈警官：警服下摆没有影子、不知值班暗号'); }
          addNote('陈警官 · ' + (fake ? '异常：无影子、答不出暗号' : '已核实 · 离开'), '疑似');
          log(fake ? '识破伪装成警察的伪人' : '拒绝了没有证件的警察');
        }, to: () => terminal(fake
          ? '“你确定？”\n他沉默片刻，缓缓转身。监控里，他的警服下摆没有影子。\n系统：你识破了伪装者。'
          : '“好吧，我们改天再来。”他转身离开。') },
        { label: '立即开门配合调查。', kind: 'danger', effect: () => {
          if (fake) { setFlag('openedToFake'); log('给伪装警察开了门', true); }
          else { log('开门配合警方调查'); addNote('陈警官 · 核实为真人'); }
        }, to: () => terminal(fake
          ? '他进来，手电筒照向你的脸。\n“很好。现在，告诉我规则在哪里。”'
          : '他出示了证件，记录了情况后离开了。') }
      ],
      { cam: 'police', camHint: '监控里：警服笔挺。注意他脚下有没有影子。' }
    );
  }
  function policeId(fake) {
    return node('陈警官', 'visitor', '正门 · 对讲',
      '“证件在车里，你先开门，我进去给你看。”\n“监控角度不好，你开门，这是规定。”',
      [
        { label: '今晚的值班暗号是什么？', kind: 'probe', effect: () => {
          if (fake) { setFlag('spot_police'); S.spotted++; addClue('陈警官答不出暗号「' + CODE + '」'); }
          log(fake ? '用暗号识破伪装警察' : '询问暗号');
        }, to: () => terminal(fake
          ? '“什么暗号？你在说什么？”\n他答不上来。\n系统：你识破了伪装者。'
          : '“‘' + CODE + '’。”他答得准确。\n你放他进来做了登记，一切正常。') },
        { label: '不开门，我自己打核实电话。', kind: 'probe', to: () => hasFlag('phoneNumber') ? policeVerify(fake) : policeNoNumber(fake) },
        { label: '坚持不开门，请你离开。', kind: 'refuse', effect: () => {
          if (fake) { setFlag('spot_police'); S.spotted++; }
        }, to: () => terminal('他站了一会儿，转身离开。') }
      ],
      { cam: 'police' }
    );
  }
  function policeVerify(fake) {
    return node('周姐（电话）', 'visitor', '核实电话',
      '“今晚没有安排民警上门。如果有人自称警察，先问暗号。”',
      [{ label: '“今晚的值班暗号是什么？”（问门外的警察）', kind: 'probe', effect: () => {
        if (fake) { setFlag('spot_police'); S.spotted++; addClue('核实电话确认异常 + 答不出暗号'); }
        log('通过核实电话确认身份');
      }, to: () => terminal(fake
        ? '门外沉默了几秒：“什么暗号？”\n你确认他不是警察。\n系统：你识破了伪装者。'
        : '他准确说出暗号。你放他进来登记，一切正常。') }],
      { cam: 'police' }
    );
  }
  function policeNoNumber(fake) {
    if (fake) { setFlag('spot_police'); S.spotted++; addClue('可疑人物无证件、无核实渠道'); }
    return terminal('你找不到核实号码，只能继续隔着门盘问。\n他等得不耐烦，最后转身走了。');
  }

  function girlEvent() {
    S.activeVisitor = '小女孩';
    const fake = S.fake.girl;
    const opts = [
      { label: '你妈妈在哪里？', kind: 'probe', to: () => node('小女孩', 'visitor', '正门 · 对讲',
        '“就在门外。”\n“她说她不能进来。”',
        [
          { label: '我不能开门。你站原地，我帮你联系大人。', kind: 'refuse', effect: () => {
            if (fake) { setFlag('spot_girl'); S.spotted++; addClue('小女孩：监控里没有「妈妈」、布偶眼睛朝向你、知道你的名字'); }
            addNote('小女孩 · ' + (fake ? '异常：独自一人、知道你名字' : '已联系家长'), '疑似');
            log(fake ? '识破小女孩的异常，不开门' : '联系家长');
          }, to: () => terminal(fake
            ? '“妈妈说，只要你开门，我就能回家。”\n“我会联系警察。”\n她慢慢抬头，笑容变得僵硬。\n“你骗我。”\n门外灯光闪了一下。'
            : '“好吧……谢谢叔叔。”\n过了一会儿，有人来把她接走了。') },
          { label: '开门让她进来躲一下。', kind: 'danger', effect: () => {
            if (fake) { fx({ sanity: -10 }); log('开门放小女孩进来', true); }
            else { log('让小女孩进来避一会儿'); addNote('小女孩 · 已安顿'); }
          }, to: () => terminal(fake
            ? '她走进来，但监控里门外依旧只有她一个人的影子。\n布偶的眼睛，一直朝着你。'
            : '她安静地坐在角落，直到家长赶来。') }
        ],
        { cam: 'girl', camHint: '监控里：只有小女孩一个人。她口中的「妈妈」在哪里？' }
      ) },
      { label: '站到监控下面，让我看清楚。', kind: 'probe', effect: () => {
        if (fake) { setFlag('spot_girl'); S.spotted++; addClue('小女孩：监控中无同行者'); }
        log('要求站到监控下');
      }, to: () => terminal('她照做了。监控里，只有她一个人。\n那个「妈妈」，从头到尾都不存在。') },
      { label: '联系店长或报警。', kind: 'refuse', effect: () => {
        if (fake) { setFlag('spot_girl'); S.spotted++; }
        log('联系外部协助，没有开门');
      }, to: () => terminal('你拨通了电话。门外的小女孩站了一会儿，慢慢走开了。') }
    ];
    if (hasFlag('notebook')) {
      opts.push({ label: '关闭对讲（旧笔记本的提醒）', kind: 'refuse', effect: () => {
        if (fake) { setFlag('spot_girl'); S.spotted++; }
        addClue('按笔记本提醒：不要同情门外的孩子'); log('按笔记本提醒关闭对讲');
      }, to: () => terminal('你想起笔记本上的话，关掉对讲。\n她在门外停留了一会儿，然后离开了。') });
    }
    opts.push({ label: '开门。', kind: 'danger', effect: () => {
      if (fake) { fx({ sanity: -10 }); log('开门', true); }
      else { log('开门让小女孩进来'); }
    }, to: () => terminal(fake ? '她走进来，笑容僵硬地维持着。' : '她进来道了谢。') });
    return node('小女孩', 'visitor', '正门 · 对讲',
      '“叔叔，我妈妈在外面等我，我可以进去躲一下吗？”\n门外的小女孩抱着布偶，声音很轻。',
      opts,
      { cam: 'girl', camHint: '监控里：只有小女孩一个人。' }
    );
  }

  function storageEvent() {
    S.activeVisitor = null;
    return node('系统', 'system', '仓库方向 · 异响',
      '仓库方向传来拖动声，像是什么东西被缓慢地拖过地面。',
      [
        { label: '进仓库调查（消耗手电）', kind: 'probe', effect: () => {
          if (S.flashlight > 0) {
            fx({ flashlight: -1, battery: -6, sanity: -4, time: 8 });
            setFlag('storageDone'); setFlag('warehouseFigure');
            HIDDEN_RULES.forEach(r => S.rules.push({ text: r, hidden: true }));
            setFlag('notebook');
            const loc = S.itemLocs.storage;
            if (loc === '电池') fx({ battery: 20 });
            if (loc === '咖啡') fx({ coffee: 1 });
            if (loc === '备用钥匙') fx({ key: 1 });
            fx({ door: -12 });
            addClue('旧笔记本：伪人无法模仿真实记忆；天亮前不要相信电话里的自己');
            log('进仓库：找到笔记本，门锁 -12', true);
          } else toast('手电筒没电了', true);
        }, to: () => S.flashlight >= 0 && hasFlag('storageDone')
          ? terminal('仓库里找到了旧笔记本和 ' + (S.itemLocs.storage || '一些杂物') + '。\n门外传来撞击声，门锁 -12。')
          : terminal('手电筒没电，你只能回到收银台。') },
        { label: '通过监控查看仓库。', kind: 'probe', effect: () => {
          fx({ battery: -4 }); setFlag('warehouseFigure');
          addClue('仓库监控里有个模糊人影'); log('监控发现仓库移动目标');
        }, to: () => terminal('监控画面里，仓库有个模糊人影，背对镜头翻找着什么。\n你决定不去打扰它。') },
        { label: '锁上仓库门，不去管它。', kind: 'refuse', effect: () => { log('锁上仓库门'); },
          to: () => terminal('你锁上仓库门。拖动声停了一会儿，又开始了。') },
        { label: '忽略声音，继续值守。', kind: 'refuse', effect: () => { log('忽略仓库异响'); },
          to: () => terminal('你把注意力放回监控。声音持续了很久，最后消失了。') }
      ],
      { cam: 'storage', camHint: '仓库画面雪花严重，隐约有人影。' }
    );
  }

  function ruleUpdateEvent() {
    const extra = shuffle(EXTRA_RULES).slice(0, 2 + Math.floor(Math.random() * 2));
    extra.forEach(r => S.rules.push({ text: r, handwritten: true }));
    setFlag('ruleChanged');
    log('规则墙多出了手写补充规则', true);
    addClue('规则墙出现了新的手写规则，书写者身份不明');
    S.activeVisitor = '周姐（电话）';
    return node('周姐', 'visitor', '收银台 · 来电',
      '你发现规则墙多了一行红字手写补充。\n就在这时，电话响了。\n“林夜，我到店门口了，快开门。”',
      [
        { label: '“夜班灯，不照门。下一句是什么？”', kind: 'probe', effect: () => {
          setFlag('spot_boss'); S.spotted++; addClue('「周姐」答不出暗号下一句');
          log('用暗号识破伪装店长');
        }, to: () => terminal('“什么下一句？你先开门。”\n你确认：这不是周姐。\n电话里传来杂音，声音变得扭曲：“我只是想帮你……”\n系统：你拒绝了伪装店长。') },
        { label: '问一个私人问题：' + pick(PRIVATE_Q), kind: 'probe', effect: () => {
          setFlag('spot_boss'); S.spotted++; addClue('「周姐」答不出私人问题');
          log('用私人问题识破伪装店长');
        }, to: () => terminal('电话那头沉默了很久，然后含糊其辞。\n你确定：她答不出来。真正的周姐不会。') },
        { label: '让你站到监控下。', kind: 'probe', effect: () => {
          setFlag('spot_boss'); S.spotted++; setFlag('camAbnormalBoss');
        }, to: () => terminal('“我在路上，马上到。”\n监控里，店门外空无一人。\n你挂断了电话。') },
        { label: '开门接她进来。', kind: 'danger', effect: () => {
          setFlag('openedToFake'); log('给伪装店长开了门', true);
        }, to: () => terminal('门开了。\n“现在，轮到我们换班了。”\n你需要做最后的挣扎。') }
      ],
      { cam: null, camHint: '规则墙出现了新的红字手写规则。' }
    );
  }

  function lastHourEvent() {
    S.activeVisitor = null;
    const opts = [
      { label: '保持门锁关闭，继续观察。', kind: 'refuse', effect: () => {
        log('最后一小时：守住门锁'); fx({ battery: -6 });
      }, to: '@DAWN' },
      { label: '数清监控里门外到底有几个人。', kind: 'probe', effect: () => {
        fx({ battery: -5 }); setFlag('countedVisitors');
        addClue('最后一小时：门外五个声音，监控只拍到四道影子');
        log('监控确认：门外人数与影子数量不符', true);
      }, to: '@DAWN' },
      { label: '打核实电话给真正的周姐。', kind: 'probe', effect: () => {
        if (hasFlag('phoneNumber')) { log('打给周姐，确认你在坚守'); addNote('电话 · 周姐 · 已核实'); }
        else toast('没有核实号码', true);
      }, to: '@DAWN' }
    ];
    if (S.backKey > 0) {
      opts.push({ label: '从后门离开（你有后门钥匙）', kind: 'refuse', effect: () => {
        log('你决定从后门离开', true);
      }, to: '@E:D' });
    }
    return node('门外（多个声音）', 'system', '05:00 · 最后一小时',
      '天色微亮，但灯光仍在闪。\n门外同时传来几个声音，轮流说着：\n“你的外卖还没签收。”\n“我只是想打个电话。”\n“妈妈在等我。”\n“我们是来保护你的。”\n“天亮了，开门吧。”\n守住门锁。不要回应重复诱导。等到 06:00。',
      opts,
      { cam: 'crowd', camHint: '监控里：门外挤着好几个人影。数一数。' }
    );
  }

  function dawnNode() {
    S.activeVisitor = null;
    S.activeEvent = 'dawn';
    const opts = [
      { label: '先从监控确认门外是否还有人。', kind: 'probe', effect: () => { fx({ battery: -4 }); }, to: () => {
        const allSpotted = S.spotted >= S.fakeCount;
        if (allSpotted && S.clues.length >= 8 && S.sanity > 60) return '@E:B';
        return '@E:A';
      } },
      { label: '打电话给周姐，等她来交接。', kind: 'probe', to: '@E:A' },
      { label: '打开店门。', kind: 'danger', to: () => {
        const unspotted = S.spotted < S.fakeCount;
        return unspotted ? '@E:C' : '@E:A';
      } },
    ];
    if (S.backKey > 0) {
      opts.push({ label: '从后门悄悄离开。', kind: 'refuse', to: '@E:D' });
    }
    return node('系统', 'system', '06:00 · 天亮',
      '06:00。灯光不再闪烁。\n系统提示：天亮了。但不要立刻开门。\n先确认门外是否还有人。',
      opts,
      { cam: null, camHint: '天亮了。门外暂时安静。' }
    );
  }

  /* ---------- 结局 ---------- */
  const ENDINGS = {
    A: {
      badge: '结局 A · 生还', cls: 'good', title: '安全交班',
      quote: '“你活过了夜班。但这家店，似乎并不打算放过你。”',
      body: '晨光透过玻璃，门外的人影全部消失。\n电话再次响起，真正的周姐声音传来：“林夜，你做得很好。今晚的事，不要对任何人说。”\n“那些东西到底是什么？”\n“你只需要知道——下一次夜班，还会轮到你。”'
    },
    B: {
      badge: '结局 B · 洞察', cls: 'good', title: '识破全部伪人',
      quote: '“你不仅活了下来，还看清了这家店的真相。”',
      body: '天亮后，你在监控里看到门外只剩一个普通路人。\n你没有开门，而是等店长到来。\n“你比上一个值班员更冷静。”\n“上一个值班员去哪了？”\n周姐沉默片刻：“他已经成为规则的一部分了。”'
    },
    C: {
      badge: '结局 C · 替换', cls: 'bad', title: '被替换',
      quote: '“你没有离开。现在，轮到你模仿人类了。”',
      body: '你的视线逐渐模糊。再睁眼时，发现自己站在收银台后。\n门外，另一个「林夜」正在敲门。\n“开门，我是来接班的。”\n你抬起手，动作比声音慢了半拍。'
    },
    D: {
      badge: '结局 D · 逃离', cls: 'good', title: '逃离便利店',
      quote: '“你逃出了店门，但不确定自己是否还在原来的世界。”',
      body: '你用后门钥匙冲进小巷，身后传来便利店门铃不断响起。\n天亮后回头，便利店的招牌上的名字，变成了你的名字。\n你没敢再靠近。'
    },
    E: {
      badge: '结局 E · 崩溃', cls: 'bad', title: '理智崩溃',
      quote: '“夜班结束了，但你的意识没有。”',
      body: '所有访客的脸同时转向你。监控画面里，出现无数个你。\n你已经无法分辨，谁才是真正的值班员。\n门铃一直在响。你一直在笑。'
    }
  };

  function ending(key, overrideText) {
    if (S.ended) return;
    S.ended = true;
    const e = ENDINGS[key] || ENDINGS.A;
    S.ending = key;
    $('nsGame').classList.add('ending');
    sceneFlash();
    $('nsOptions').innerHTML = '';
    log('结局：' + e.title, key === 'C' || key === 'E');
    openModal(
      '<div class="ns-ending-badge ' + e.cls + '">' + e.badge + '</div>' +
      '<h2 class="ns-ending-title">' + e.title + '</h2>' +
      (overrideText ? '<p class="ns-dim">' + overrideText + '</p>' : '') +
      '<p>' + e.body.replace(/\n/g, '<br />') + '</p>' +
      '<div class="ns-ending-quote">' + e.quote + '</div>' +
      '<div class="ns-stats">' +
      '<div class="ns-stat">存活时间<b>' + fmtTime(S.timeMin) + '</b></div>' +
      '<div class="ns-stat">识破伪人<b>' + S.spotted + ' / ' + S.fakeCount + '</b></div>' +
      '<div class="ns-stat">收集线索<b>' + S.clues.length + ' 条</b></div>' +
      '<div class="ns-stat">剩余理智<b>' + Math.round(S.sanity) + '</b></div>' +
      '</div>' +
      '<div class="ns-modal-actions">' + modalBtn('再值一夜', 'restart', 'primary') + '</div>'
    );
  }

  /* ---------- 新的一局 ---------- */
  function buildTimeline() {
    const suspicious = shuffle(['delivery', 'granny', 'police', 'girl']);
    const builders = {
      delivery: deliveryEvent, granny: grannyEvent, police: policeEvent, girl: girlEvent
    };
    const fakeCount = 2 + Math.floor(Math.random() * 2); // 2 或 3 个伪人
    S.fakeCount = fakeCount + 1; // 加上固定伪装的「周姐」
    S.fake = { delivery: false, granny: false, police: false, girl: false };
    suspicious.slice(0, fakeCount).forEach(k => { S.fake[k] = true; });

    const t = [
      { t: 0, title: '开场 · 阅读规则', build: introNode },
      { t: 12, title: '第一位顾客', build: customerEvent },
      { t: 35, title: '电话', build: phoneEvent },
      { t: 65, title: suspicious[0] === 'delivery' ? '外卖员' : suspicious[0] === 'granny' ? '老奶奶' : suspicious[0] === 'police' ? '警察' : '小女孩', build: builders[suspicious[0]] },
      { t: 100, title: suspicious[1] === 'delivery' ? '外卖员' : suspicious[1] === 'granny' ? '老奶奶' : suspicious[1] === 'police' ? '警察' : '小女孩', build: builders[suspicious[1]] },
      { t: 140, title: suspicious[2] === 'delivery' ? '外卖员' : suspicious[2] === 'granny' ? '老奶奶' : suspicious[2] === 'police' ? '警察' : '小女孩', build: builders[suspicious[2]] },
      { t: 180, title: suspicious[3] === 'delivery' ? '外卖员' : suspicious[3] === 'granny' ? '老奶奶' : suspicious[3] === 'police' ? '警察' : '小女孩', build: builders[suspicious[3]] },
      { t: 225, title: '仓库异响', build: storageEvent },
      { t: 260, title: '规则更新 · 伪装店长', build: ruleUpdateEvent },
      { t: 300, title: '最后一小时', build: lastHourEvent }
    ];
    return t;
  }

  function introNode() {
    return node('系统', 'system', '00:00 · 值班开始',
      '你是夜班值班员林夜。今晚 00:00 到 06:00，守住这里。\n规则贴在收银台后方——先去读一遍，再决定怎么应对每一个来访者。\n（画面上的「调查」面板里有规则墙、监控、储物柜等，随时可用。）',
      [
        { label: '先读一遍值班规则。', kind: 'probe', effect: () => { log('开场：阅读值班规则'); }, to: () => {
          inspectRules();
          return terminal('读完了。十条规定，每一条都像是在提醒你某件发生过的事。');
        } },
        { label: '不看了，直接开始值守。', kind: 'refuse', effect: () => { log('开场：跳过规则'); fx({ sanity: -5 }); },
          to: () => terminal('你决定随机应变。但不知道规则的人，往往最先出错。') }
      ],
      { cam: null, camHint: '值班开始。先读规则。' }
    );
  }

  function newGame() {
    const storables = ['电池', '咖啡', '备用钥匙', null];
    const lockerStorable = shuffle(storables).slice(0, 1)[0];
    const storable2 = shuffle(storables).filter(x => x !== lockerStorable).slice(0, 1)[0];
    S = {
      timeMin: 0,
      battery: 100, sanity: 100, door: 100,
      flashlight: 3, coffee: 2, key: 1, backKey: 0,
      rules: BASE_RULES.map(t => ({ text: t })),
      clues: [], notes: [], log: [],
      flags: {}, fake: {}, fakeCount: 0, spotted: 0,
      itemLocs: { locker: lockerStorable, storage: storable2, backKeyInStorage: Math.random() < 0.6 },
      evIndex: 0, activeVisitor: null, activeEvent: null, ended: false, ending: null,
      phoneAsk: 0, node: null
    };
    timeline = buildTimeline();
    $('nsGame').classList.remove('ending');
    log('00:00 值班开始。你是林夜。');
    renderClock(); renderMeters(); renderItems(); renderNotes(); renderLog(); renderInspect();
    S.node = timeline[0].build();
    renderNode();
    closeModal();
  }

  /* ---------- 事件绑定 ---------- */
  $('nsRestart').addEventListener('click', () => {
    if (S && !S.ended && !window.confirm('确定要放弃当前进度，重新开始一夜吗？')) return;
    newGame();
  });

  document.querySelectorAll('.ns-mobile-tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      const panel = btn.dataset.panel === 'left' ? $('nsHudLeft') : $('nsHudRight');
      const willOpen = !panel.classList.contains('open');
      $('nsHudLeft').classList.remove('open');
      $('nsHudRight').classList.remove('open');
      document.querySelectorAll('.ns-mobile-tabs button').forEach(b => b.classList.remove('active'));
      if (willOpen) { panel.classList.add('open'); btn.classList.add('active'); }
    });
  });

  $('nsInspect').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    ({ rules: inspectRules, monitor: inspectMonitor, locker: inspectLocker, storage: inspectStorage,
       phone: inspectPhone, coffee: inspectCoffee, door: inspectDoor, intercom: inspectIntercom })[act]?.();
  });

  $('nsModal').addEventListener('click', e => {
    if (e.target === $('nsModal')) { closeModal(); return; }
    const b = e.target.closest('[data-mact]');
    if (!b) return;
    const act = b.dataset.mact;
    if (act === 'close') closeModal();
    if (act === 'restart') newGame();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
    if (!S || S.ended || !$('nsModal').hidden) return;
    if (/^[1-9]$/.test(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      const opt = S.node.opts[idx];
      if (opt && !opt.disabled) pickOption(idx);
    }
  });

  /* ---------- 启动 ---------- */
  newGame();
})();
