// ===== Agent 故障博物馆：场景复现、修复选择、可选本地 AI 教练 =====
(function () {
  'use strict';
  const root = document.getElementById('detailRoot');
  const cases = Array.isArray(window.AGENT_MUSEUM_CASES) ? window.AGENT_MUSEUM_CASES : [];
  if (!root || document.body.dataset.project !== 'agent' || !cases.length) return;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const state = Object.fromEntries(cases.map(c => [c.id, { solved: false, selected: null }]));
  let activeId = cases[0].id;
  let engine = null;
  let loadingEngine = false;
  let generating = false;
  const MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
  const chats = {};

  function sceneMarkup(item) {
    if (item.id === 'silent-video') {
      return `<div class="museum-scene">
        <video id="museumVideo" muted loop playsinline preload="metadata" poster="assets/video/gta6-cover.jpg">
          <source src="assets/video/gta6-sound-web.mp4" type="video/mp4" />
        </video>
        <div class="museum-video-controls">
          <button class="museum-mini-btn" id="museumPlay" type="button">▶ 播放现场</button>
          <button class="museum-mini-btn" id="museumSound" type="button">🔇 开启声音</button>
        </div>
      </div>`;
    }
    if (item.id === 'blocked-embed') {
      return `<div class="museum-scene embed-scene">
        <div><div class="embed-icon">📺</div><strong>第三方视频嵌入失败</strong><p>画面请求被平台拒绝，iframe 只剩黑色背景</p></div>
      </div>`;
    }
    return `<div class="museum-scene playlist-scene">
      <div class="fake-code"><span class="bad">// 错误：把歌单 ID 当成歌曲 ID</span>
player = outchain(type=<span class="bad">2</span>, id=<span class="bad">2696536286</span>)
tracks.map(track =&gt; player)</div>
      <div class="fake-result"><span>页面显示：<strong>1 / 318 首</strong></span><span>切换歌曲：<strong>内容不变</strong></span></div>
    </div>`;
  }

  function choicesMarkup(item) {
    return item.choices.map((choice, index) => {
      const current = state[item.id].selected;
      const className = current === null ? '' : choice.correct ? ' is-correct' : current === index ? ' is-wrong' : '';
      return `<button class="museum-choice${className}" type="button" data-choice="${index}" ${current !== null ? 'disabled' : ''}>${esc(choice.text)}</button>`;
    }).join('');
  }

  function sectionMarkup() {
    return `<section class="museum-section theme-agent" id="museum" aria-labelledby="museumHeading">
      <div class="museum-inner">
        <div class="museum-heading">
          <div><div class="section-kicker">AGENT FAILURE MUSEUM</div><h2 id="museumHeading">Agent 故障博物馆</h2></div>
          <p>不是只看成功结果。选择一次真实故障，查看现场、尝试修复，再比较更好的提问方式。</p>
        </div>
        <div class="museum-shell">
          <div class="museum-tabs" role="tablist" aria-label="选择故障案例" aria-orientation="vertical">
            ${cases.map(item => `<button class="museum-case-tab" id="museum-tab-${esc(item.id)}" type="button" role="tab" aria-selected="${item.id === activeId}" aria-controls="museum-panel" tabindex="${item.id === activeId ? '0' : '-1'}" data-case="${esc(item.id)}">
              <span class="museum-tab-icon" aria-hidden="true">${esc(item.icon)}</span>
              <span class="museum-tab-copy"><strong>${esc(item.title)}</strong><small>${esc(item.category)}</small></span>
            </button>`).join('')}
          </div>
          <div class="museum-stage" id="museum-panel" role="tabpanel" aria-labelledby="museum-tab-${esc(activeId)}" tabindex="0"></div>
        </div>
        <p class="museum-footnote">说明：案例改编自本项目开发中真实遇到的问题。本地 AI 是可选的 WebLLM 故障教练，不加载模型也能完成全部互动。</p>
      </div>
    </section>`;
  }

  function renderStage() {
    const item = cases.find(c => c.id === activeId);
    const panel = document.getElementById('museum-panel');
    if (!item || !panel) return;
    const current = state[item.id];
    const feedback = current.selected === null ? '' : current.selected === item.choices.findIndex(c => c.correct)
      ? `<p class="museum-feedback good">✓ ${esc(item.choices[current.selected].feedback)}</p>`
      : `<p class="museum-feedback bad">再想一想：${esc(item.choices[current.selected].feedback)}</p>`;
    panel.setAttribute('aria-labelledby', `museum-tab-${item.id}`);
    panel.innerHTML = `<article class="museum-card">
      <div class="museum-meta"><b>CASE ${esc(item.number)}</b><span>／</span><span>${esc(item.category)}</span></div>
      <h3>${esc(item.title)}</h3>
      <p class="museum-symptom">${esc(item.symptom)}</p>
      ${sceneMarkup(item)}
      <p class="museum-question">如果你是当时的 Agent，下一步会怎么做？</p>
      <div class="museum-choices">${choicesMarkup(item)}</div>
      ${feedback}
      <div class="museum-reveal" id="museumReveal" ${current.solved ? '' : 'hidden'}>
        <div class="prompt-compare">
          <div><small>原始提示</small><p>${esc(item.prompt)}</p></div>
          <div class="better"><small>更好的提示</small><p>${esc(item.betterPrompt)}</p></div>
        </div>
        <p class="museum-lesson"><strong>复盘：</strong>${esc(item.lesson)}</p>
      </div>
      <div class="museum-coach">
        <div class="coach-top"><div class="coach-title"><span aria-hidden="true">🐋</span>本地 AI 故障教练</div><span class="coach-status" id="coachStatus">脚本模式 · 无需下载</span></div>
        <div class="coach-progress" id="coachProgress" hidden><i></i></div>
        <div class="coach-actions">
          <button class="coach-btn primary" id="coachAsk" type="button">给我一点提示</button>
          <button class="coach-btn" id="coachLoad" type="button">加载本地 AI</button>
          <button class="coach-btn" id="coachUnload" type="button" hidden>卸载模型</button>
        </div>
        <div class="coach-chat" id="coachChat" aria-live="polite"></div>
        <form class="coach-input-row" id="coachForm">
          <input id="coachInput" type="text" maxlength="300" placeholder="问问这个故障，例如：为什么不能继续改 CSS？" aria-label="向本地 AI 教练提问" />
          <button class="coach-btn" id="coachSend" type="submit">发送</button>
        </form>
        <p class="coach-note" id="coachNote">本地 AI 通过 WebGPU 在浏览器内运行，首次加载需下载模型。所有对话不会上传到服务器。</p>
      </div>
    </article>`;
    renderChat();
    bindStage(item);
  }

  function selectCase(id, focusTab) {
    const video = document.getElementById('museumVideo');
    if (video) video.pause();
    activeId = id;
    document.querySelectorAll('[data-case]').forEach(tab => {
      const selected = tab.dataset.case === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    });
    renderStage();
  }

  function bindStage(item) {
    document.querySelectorAll('[data-choice]').forEach(button => {
      button.addEventListener('click', () => {
        const choiceIndex = Number(button.dataset.choice);
        const current = state[item.id];
        if (current.selected !== null) return;
        current.selected = choiceIndex;
        current.solved = item.choices[choiceIndex].correct;
        renderStage();
        if (current.solved) addMessage('ai', `判断正确。${item.lesson}`);
      });
    });

    const video = document.getElementById('museumVideo');
    const play = document.getElementById('museumPlay');
    const sound = document.getElementById('museumSound');
    if (video && play && sound) {
      play.addEventListener('click', async () => {
        if (video.paused) {
          try { await video.play(); play.textContent = '⏸ 暂停现场'; }
          catch { play.textContent = '▶ 播放失败，请重试'; }
        } else { video.pause(); play.textContent = '▶ 播放现场'; }
      });
      sound.addEventListener('click', async () => {
        video.muted = !video.muted;
        sound.textContent = video.muted ? '🔇 开启声音' : '🔊 关闭声音';
        if (!video.muted && video.paused) {
          try { await video.play(); play.textContent = '⏸ 暂停现场'; }
          catch { sound.textContent = '🔇 开启声音'; }
        }
      });
      video.addEventListener('ended', () => { play.textContent = '▶ 播放现场'; });
    }

    document.getElementById('coachAsk').addEventListener('click', () => askCoach(`请给我一个排查“${item.title}”的提示，但不要直接替我做决定。`));
    document.getElementById('coachForm').addEventListener('submit', event => {
      event.preventDefault();
      const input = document.getElementById('coachInput');
      const value = input.value.trim();
      if (!value || generating) return;
      input.value = '';
      askCoach(value);
    });
    document.getElementById('coachLoad').addEventListener('click', loadLocalAI);
    document.getElementById('coachUnload').addEventListener('click', unloadLocalAI);
  }

  function addMessage(role, content) {
    if (!chats[activeId]) chats[activeId] = [];
    chats[activeId].push({ role, content });
    renderChat();
  }

  function renderChat() {
    const box = document.getElementById('coachChat');
    if (!box) return;
    box.innerHTML = (chats[activeId] || []).map(message => `<div class="coach-message ${message.role}">${esc(message.content)}</div>`).join('');
    box.scrollTop = box.scrollHeight;
  }

  function setCoachStatus(text) { const el = document.getElementById('coachStatus'); if (el) el.textContent = text; }
  function setBusy(busy) {
    generating = busy;
    ['coachAsk', 'coachSend', 'coachLoad'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = busy; });
  }

  function scriptedReply(question) {
    const item = cases.find(c => c.id === activeId);
    if (item.id === 'silent-video') return '先区分“视频在播放”和“声音被允许播放”。浏览器通常拦截有声自动播放，所以保留静音背景，再让访客点击声音开关，是更稳妥的方案。';
    if (item.id === 'blocked-embed') return '先检查错误来自哪里：网络请求是否失败、平台是否禁止嵌入、是否有防盗链校验。若确认平台限制，继续调整 iframe 样式不会有效果，应改用跳转或获得授权的本地视频。';
    return '这是资源类型不匹配：歌单 ID 和歌曲 ID 都合法，但不能混用。先获取歌单的全部曲目，再让每一行绑定自己的歌曲 ID，并用实际返回的歌名验证。';
  }

  async function askCoach(question) {
    if (generating) return;
    addMessage('user', question);
    if (!engine) {
      addMessage('ai', `${scriptedReply(question)}\n\n（当前为脚本教练。点击“加载本地 AI”后，可让浏览器内模型继续回答追问。）`);
      return;
    }
    const item = cases.find(c => c.id === activeId);
    setBusy(true);
    setCoachStatus('本地 AI 正在思考…');
    try {
      const result = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: '你是中文的 Agent 故障教练。回答不超过160字，先给排查思路，再给建议，不要声称执行了任何工具。' },
          { role: 'user', content: `案例：${item.title}。现象：${item.symptom} 原因：${item.cause} 正确思路：${item.lesson} 我的问题：${question}` }
        ],
        temperature: 0.4,
        max_tokens: 220
      });
      addMessage('ai', result.choices?.[0]?.message?.content || '模型没有返回内容，请再试一次。');
      setCoachStatus('本地 AI 已就绪');
    } catch (error) {
      addMessage('ai', `本地模型暂时无法回答，已切换到脚本教练。\n\n${scriptedReply(question)}`);
      setCoachStatus('本地 AI 暂时不可用');
      console.warn('WebLLM inference failed:', error);
    } finally { setBusy(false); }
  }

  async function loadLocalAI() {
    if (loadingEngine) return;
    if (!navigator.gpu) {
      setCoachStatus('此设备不支持 WebGPU');
      document.getElementById('coachNote').textContent = '当前浏览器不支持 WebGPU，已保留完整脚本模式。可尝试最新版 Chrome 或 Edge。';
      return;
    }
    loadingEngine = true;
    const loadButton = document.getElementById('coachLoad');
    loadButton.disabled = true;
    loadButton.textContent = '准备加载…';
    const progress = document.getElementById('coachProgress');
    progress.hidden = false;
    progress.querySelector('i').style.width = '3%';
    setCoachStatus('正在下载模型组件…');
    try {
      const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm');
      engine = await CreateMLCEngine(MODEL_ID, {
        initProgressCallback: report => {
          const percent = Math.max(3, Math.round((report.progress || 0) * 100));
          progress.querySelector('i').style.width = percent + '%';
          setCoachStatus(`模型加载 ${percent}% · ${report.text || ''}`);
        }
      });
      progress.hidden = true;
      loadButton.hidden = true;
      document.getElementById('coachUnload').hidden = false;
      setCoachStatus('本地 AI 已就绪');
      document.getElementById('coachNote').textContent = '模型已在本机运行。对话不会上传到服务器；离开页面后引擎会自动释放。';
      addMessage('ai', '本地模型已加载。你可以继续追问，我会结合当前故障案例给出排查建议。');
    } catch (error) {
      engine = null;
      progress.hidden = true;
      loadButton.textContent = '重试加载本地 AI';
      setCoachStatus('加载失败 · 脚本模式可用');
      document.getElementById('coachNote').textContent = '模型下载或初始化失败，可能是网络、存储空间或 WebGPU 兼容性问题。故障案例不受影响。';
      console.warn('WebLLM load failed:', error);
    } finally { loadingEngine = false; loadButton.disabled = false; }
  }

  async function unloadLocalAI() {
    if (!engine) return;
    const oldEngine = engine;
    engine = null;
    setCoachStatus('脚本模式 · 无需下载');
    const loadButton = document.getElementById('coachLoad');
    loadButton.hidden = false;
    loadButton.textContent = '重新加载本地 AI';
    document.getElementById('coachUnload').hidden = true;
    document.getElementById('coachNote').textContent = '模型已卸载。你仍然可以使用脚本教练完成全部案例。';
    try { await oldEngine.unload(); } catch (error) { console.warn('WebLLM unload failed:', error); }
  }

  const visualSection = root.querySelector('.detail-visual-section');
  if (visualSection) visualSection.insertAdjacentHTML('afterend', sectionMarkup());
  renderStage();

  document.querySelectorAll('[data-case]').forEach(tab => {
    tab.addEventListener('click', () => selectCase(tab.dataset.case, false));
    tab.addEventListener('keydown', event => {
      const currentIndex = cases.findIndex(c => c.id === activeId);
      let nextIndex = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % cases.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + cases.length) % cases.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = cases.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      selectCase(cases[nextIndex].id, true);
    });
  });

  addEventListener('pagehide', () => {
    const video = document.getElementById('museumVideo');
    if (video) video.pause();
    if (engine) Promise.resolve(engine.unload()).catch(() => {});
  });
})();
