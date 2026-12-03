// ===== 项目三级详情页：共享渲染与导航 =====
(function () {
  'use strict';
  const id = document.body.dataset.project;
  const details = (window.HECTOR_PROJECT_DETAILS || {})[id];
  const projects = Array.isArray(window.HECTOR_PROJECTS) ? window.HECTOR_PROJECTS : [];
  const root = document.getElementById('detailRoot');
  if (!details || !root) return;

  const project = projects.find(p => p.id === id) || {};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const index = projects.findIndex(p => p.id === id);
  const prev = projects[(index - 1 + projects.length) % projects.length];
  const next = projects[(index + 1) % projects.length];

  const facts = (details.facts || []).map(([label, value]) => `
    <div class="detail-fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
  const sections = (details.sections || []).map((section, i) => `
    <article class="story-section">
      <div class="story-index">${String(i + 1).padStart(2, '0')} / ${esc(section.kicker)}</div>
      <div>
        <h2>${esc(section.title)}</h2>
        ${(section.paragraphs || []).map(text => `<p>${esc(text)}</p>`).join('')}
        ${section.list ? `<ul class="story-list">${section.list.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
        ${section.quote ? `<blockquote class="story-quote">${esc(section.quote)}</blockquote>` : ''}
        ${section.note ? `<div class="story-note">${esc(section.note)}</div>` : ''}
      </div>
    </article>`).join('');

  root.innerHTML = `
    <section class="detail-hero theme-${esc(details.accent)}">
      <div class="detail-hero-inner">
        <a class="detail-back" href="projects.html">← 返回项目总览</a>
        <div class="detail-number" aria-hidden="true">${esc(details.num)}</div>
        <div class="detail-tag">${esc(details.tag)}</div>
        <h1 class="detail-title">${esc(details.title)}</h1>
        <p class="detail-subtitle">${esc(details.subtitle)}</p>
        <p class="detail-intro">${esc(details.intro)}</p>
        <div class="detail-facts">${facts}</div>
        ${id === 'agent' ? '<div style="display:flex;gap:22px;flex-wrap:wrap;margin-top:28px"><a class="detail-back" href="#homework" style="margin:0">AI 作业演示台 ↓</a><a class="detail-back" href="#museum" style="margin:0">Agent 故障博物馆 ↓</a></div>' : ''}
        ${id === 'machine-learning' ? '<a class="detail-back" href="#ml-lab" style="margin:28px 0 0">进入机器学习互动实验室 ↓</a>' : ''}
      </div>
    </section>
    <section class="detail-visual-section theme-${esc(details.accent)}" aria-labelledby="visualHeading">
      <div class="detail-visual-inner">
        <div class="detail-visual-heading">
          <div><div class="section-kicker">INTERACTIVE VIEW</div><h2 id="visualHeading">${esc(details.visualTitle)}</h2></div>
          <p>${esc(details.visualDesc)}</p>
        </div>
        <div class="detail-visual-box">
          <div class="visual-host" data-visual="${esc(project.visual || id)}"></div>
        </div>
      </div>
    </section>
    <section class="detail-story" id="story">${sections}</section>
    <nav class="detail-pagination" aria-label="项目翻页">
      <a class="detail-page-link" href="${esc(prev.file)}"><span>← 上一个项目</span><strong>${esc(prev.title)}</strong></a>
      <a class="detail-page-link next" href="${esc(next.file)}"><span>下一个项目 →</span><strong>${esc(next.title)}</strong></a>
    </nav>`;

  if (typeof window.mountProjectVisuals === 'function') {
    window.mountProjectVisuals(root.querySelector('.visual-host'));
  }

  // 顶部导航、滚动进度和移动端菜单
  const progress = document.getElementById('scrollProgress');
  const header = document.getElementById('siteHeader');
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.width = (max > 0 ? scrollY / max * 100 : 0) + '%';
    header.classList.toggle('scrolled', scrollY > 30);
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const toggle = document.getElementById('navToggle');
  const menu = document.getElementById('navLinks');
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
  }));

  // 光标光晕
  const glow = document.getElementById('cursorGlow');
  const blobs = [...document.querySelectorAll('.blob')];
  let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; glow.classList.add('show'); }, { passive: true });
  document.addEventListener('mouseleave', () => glow.classList.remove('show'));
  (function tick() {
    cx += (mx - cx) * .12; cy += (my - cy) * .12;
    glow.style.left = cx + 'px'; glow.style.top = cy + 'px';
    const dx = cx - innerWidth / 2, dy = cy - innerHeight / 2;
    blobs.forEach((b, i) => { b.style.transform = `translate(${dx * (i + 1) * .01}px,${dy * (i + 1) * .01}px)`; });
    requestAnimationFrame(tick);
  })();
  document.getElementById('year').textContent = new Date().getFullYear();
})();
