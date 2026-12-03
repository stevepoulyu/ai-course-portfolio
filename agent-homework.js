// ===== AI 作业演示台：选题 → 扫描动画 → 分步解答 =====
(function () {
  'use strict';
  const root = document.getElementById('detailRoot');
  const problems = Array.isArray(window.AGENT_HOMEWORK_PROBLEMS) ? window.AGENT_HOMEWORK_PROBLEMS : [];
  if (!root || document.body.dataset.project !== 'agent' || !problems.length) return;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  let subject = 'python';
  let activeId = problems[0].id;
  let runToken = 0;
  const timers = [];

  function activeProblem() { return problems.find(problem => problem.id === activeId) || problems[0]; }

  function sectionMarkup() {
    return `<section class="homework-section theme-agent" id="homework" aria-labelledby="homeworkHeading">
      <div class="homework-inner">
        <div class="homework-heading">
          <div><div class="section-kicker">AI HOMEWORK LAB</div><h2 id="homeworkHeading">让 Agent 讲清一道题</h2></div>
          <p>先读题，再点击“使用 Agent”。观察它如何识别题目、拆解步骤，最后给出可以检查的答案。</p>
        </div>
        <div class="homework-subjects" role="tablist" aria-label="选择学科">
          <button class="homework-subject" type="button" role="tab" data-subject="python" aria-selected="${subject === 'python'}">Python</button>
          <button class="homework-subject" type="button" role="tab" data-subject="math" aria-selected="${subject === 'math'}">高等数学</button>
        </div>
        <div class="homework-problems" id="homeworkProblems" role="tabpanel"></div>
        <div class="homework-workbench">
          <div class="homework-paper">
            <div class="homework-question" id="homeworkQuestion"></div>
            <div class="homework-action-row">
              <button class="homework-run" id="homeworkRun" type="button">✦ 使用 Agent</button>
              <span class="homework-hint">脚本化演示 · 约 3 秒 · 不会调用你的摄像头</span>
            </div>
            <div class="scan-overlay" id="scanOverlay" aria-hidden="true">
              <div class="scan-box">
                <div class="scan-corners" aria-hidden="true">
                  <i class="scan-line"></i><i class="scan-doc-line"></i><i class="scan-doc-line"></i><i class="scan-doc-line"></i>
                </div>
                <div class="scan-status" id="scanStatus">正在识别题目…</div>
                <div class="scan-substatus" id="scanSubstatus">读取文字与数学符号</div>
              </div>
            </div>
          </div>
          <div class="homework-result" id="homeworkResult" hidden></div>
        </div>
        <p class="homework-disclaimer">题目与答案为教学示例，用于展示 Agent 的解题流程，不代表真实作业提交记录。实际使用时仍应自行检查答案与步骤。</p>
      </div>
    </section>`;
  }

  function renderProblemList() {
    const host = document.getElementById('homeworkProblems');
    if (!host) return;
    const visible = problems.filter(problem => problem.subject === subject);
    if (!visible.some(problem => problem.id === activeId)) activeId = visible[0].id;
    host.innerHTML = visible.map(problem => `<button class="homework-problem" type="button" data-problem="${esc(problem.id)}" aria-selected="${problem.id === activeId}">
      <small>${esc(problem.subjectLabel)} / EXERCISE ${esc(problem.number)}</small><strong>${esc(problem.title)}</strong>
    </button>`).join('');
    host.querySelectorAll('[data-problem]').forEach(button => button.addEventListener('click', () => {
      if (button.disabled) return;
      activeId = button.dataset.problem;
      cancelRun();
      renderProblemList();
      renderQuestion();
      clearResult();
    }));
    document.querySelectorAll('[data-subject]').forEach(button => {
      button.setAttribute('aria-selected', String(button.dataset.subject === subject));
      button.disabled = false;
    });
  }

  function renderQuestion() {
    const problem = activeProblem();
    const host = document.getElementById('homeworkQuestion');
    if (!host) return;
    host.innerHTML = `<small>${esc(problem.subjectLabel)} / EXERCISE ${esc(problem.number)}</small><h3>${esc(problem.title)}</h3><p>${esc(problem.question)}</p>`;
    document.getElementById('homeworkRun').disabled = false;
    document.getElementById('homeworkRun').textContent = '✦ 使用 Agent';
  }

  function clearResult() {
    const result = document.getElementById('homeworkResult');
    result.hidden = true;
    result.innerHTML = '';
  }

  function setScanStage(stage) {
    const status = document.getElementById('scanStatus');
    const substatus = document.getElementById('scanSubstatus');
    const stages = [
      ['正在识别题目…', '读取文字与数学符号'],
      ['正在分析已知条件…', '提取目标、输入与约束'],
      ['正在拆解解题步骤…', '选择方法并检查边界情况'],
      ['正在生成并验证答案…', '整理结果，准备展示']
    ];
    status.textContent = stages[stage][0];
    substatus.textContent = stages[stage][1];
  }

  function cancelRun() {
    runToken += 1;
    timers.splice(0).forEach(clearTimeout);
    document.getElementById('scanOverlay')?.classList.remove('active');
    document.getElementById('scanOverlay')?.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('.homework-problem, .homework-subject').forEach(button => { button.disabled = false; });
    const run = document.getElementById('homeworkRun');
    if (run) run.disabled = false;
  }

  function resultMarkup(problem) {
    return `<div class="answer-summary"><span aria-hidden="true">✓</span><div>最终答案<strong>${esc(problem.expected)}</strong></div></div>
      <div class="homework-answer-grid">
        <div><h4>代码 / 表达式</h4><pre class="homework-code">${esc(problem.code)}</pre></div>
        <div><h4>Agent 的解题步骤</h4><ol class="homework-steps">${problem.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol></div>
      </div>
      <p class="homework-check">${esc(problem.check)}</p>
      <div class="homework-result-actions">
        <button class="homework-run" id="homeworkAgain" type="button">↻ 再演示一次</button>
        <button class="homework-subject" id="homeworkCopy" type="button">复制答案</button>
      </div>`;
  }

  async function copyAnswer(problem) {
    const text = `${problem.title}\n\n${problem.code}\n\n${problem.steps.map((step, i) => `${i + 1}. ${step}`).join('\n')}\n\n答案：${problem.expected}`;
    const button = document.getElementById('homeworkCopy');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = '已复制 ✓';
    } catch {
      button.textContent = '复制失败，请手动选择';
    }
    setTimeout(() => { if (button.isConnected) button.textContent = '复制答案'; }, 1800);
  }

  function runAgent() {
    cancelRun();
    const token = runToken;
    const problem = activeProblem();
    clearResult();
    document.querySelectorAll('.homework-problem, .homework-subject').forEach(button => { button.disabled = true; });
    const run = document.getElementById('homeworkRun');
    run.disabled = true;
    run.textContent = 'Agent 处理中…';
    const overlay = document.getElementById('scanOverlay');
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
    setScanStage(0);
    [1, 2, 3].forEach((stage, index) => {
      timers.push(setTimeout(() => { if (token === runToken) setScanStage(stage); }, 700 * (index + 1)));
    });
    timers.push(setTimeout(() => {
      if (token !== runToken) return;
      overlay.classList.remove('active');
      overlay.setAttribute('aria-hidden', 'true');
      const result = document.getElementById('homeworkResult');
      result.innerHTML = resultMarkup(problem);
      result.hidden = false;
      document.querySelectorAll('.homework-problem, .homework-subject').forEach(button => { button.disabled = false; });
      run.disabled = false;
      run.textContent = '✦ 重新演示';
      document.getElementById('homeworkAgain').addEventListener('click', runAgent);
      document.getElementById('homeworkCopy').addEventListener('click', () => copyAnswer(problem));
      result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    }, 2900));
  }

  const museum = document.getElementById('museum');
  const sectionHost = document.createElement('div');
  sectionHost.innerHTML = sectionMarkup();
  const section = sectionHost.firstElementChild;
  if (museum) root.insertBefore(section, museum);
  else root.appendChild(section);

  document.querySelectorAll('[data-subject]').forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    subject = button.dataset.subject;
    cancelRun();
    renderProblemList();
    renderQuestion();
    clearResult();
  }));
  document.getElementById('homeworkRun').addEventListener('click', runAgent);
  renderProblemList();
  renderQuestion();
})();
