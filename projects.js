// ===== 项目详情页：数据渲染 + AI 伙伴气泡 + 键盘导航 + 深链 =====

// 光标反馈
const glow = document.getElementById('cursorGlow');
const blobs = document.querySelectorAll('.blob');
let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; glow.classList.add('show'); }, { passive: true });
document.addEventListener('mouseleave', () => glow.classList.remove('show'));
function tick() {
  cx += (mx - cx) * 0.12; cy += (my - cy) * 0.12;
  glow.style.left = cx + 'px'; glow.style.top = cy + 'px';
  const dx = cx - innerWidth / 2, dy = cy - innerHeight / 2;
  blobs.forEach((b, i) => { const f = (i + 1) * 0.012; b.style.transform = `translate(${dx * f}px, ${dy * f}px)`; });
  requestAnimationFrame(tick);
}
tick();

// ===== 从数据渲染三个项目屏 =====
const projects = Array.isArray(window.HECTOR_PROJECTS) ? window.HECTOR_PROJECTS : [];
const screensHost = document.getElementById('projectScreens');
const launcherHost = document.getElementById('projectLauncher');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

// 封面屏的三个矩形图片按钮
if (launcherHost) {
  launcherHost.innerHTML = projects.map((p) => `
    <a class="project-card ${escapeHtml(p.theme)}" href="${escapeHtml(p.file || '#' + p.id)}" aria-label="打开${escapeHtml(p.title)}详情页">
      ${p.cover ? `<img class="project-card-img" src="${escapeHtml(p.cover)}" alt="" aria-hidden="true" loading="lazy" />` : ''}
      <span class="project-card-shade" aria-hidden="true"></span>
      <span class="project-card-content">
        <span class="project-card-num">${escapeHtml(p.num)}</span>
        <span class="project-card-title">${escapeHtml(p.title)}</span>
        <span class="project-card-sub">${escapeHtml(p.sub)}</span>
        <span class="project-card-arrow" aria-hidden="true">↗</span>
      </span>
    </a>`).join('');
}

if (screensHost) {
  screensHost.innerHTML = projects.map((p) => {
    const badge = p.badge ? `<span class="p-badge">${escapeHtml(p.badge)}</span> ` : '';
    const slots = (p.slots || []).map((s) => `
      <div class="slot-row">
        <span class="slot-label">${escapeHtml(s.label)}</span>
        <span class="slot-value">${escapeHtml(s.value)}</span>
      </div>`).join('');
    return `
    <section class="screen proj-screen ${escapeHtml(p.theme)}" id="${escapeHtml(p.id)}">
      <div class="proj-inner reveal">
        <div class="proj-head">
          <div class="page-tag">${escapeHtml(p.tag)}</div>
          <div class="proj-emoji">${escapeHtml(p.emoji)}</div>
          <h2><a class="proj-title-link" href="${escapeHtml(p.file || '#' + p.id)}">${escapeHtml(p.title)} <span>↗</span></a></h2>
          <p class="proj-sub">${badge}${escapeHtml(p.sub)}</p>
          <a class="proj-detail-entry" href="${escapeHtml(p.file || '#' + p.id)}">进入完整详情页 <span>→</span></a>
        </div>
        <div class="proj-body project-body">
          <p class="project-lead">${escapeHtml(p.lead)}</p>
          <div class="visual-host" data-visual="${escapeHtml(p.visual || '')}"></div>
          <details class="project-notes">
            <summary>展开项目笔记 <span>＋</span></summary>
            <div class="project-slots">${slots}</div>
            <div class="project-media">
              <span class="media-icon">${escapeHtml((p.media || {}).icon || '')}</span>
              <span>${escapeHtml((p.media || {}).text || '')}</span>
            </div>
          </details>
        </div>
      </div>
    </section>`;
  }).join('');
  if (typeof window.mountProjectVisuals === 'function') {
    screensHost.querySelectorAll('[data-visual]').forEach(window.mountProjectVisuals);
  }
}

// 滚动进度 & 导航高亮
const progress = document.getElementById('scrollProgress');
const header = document.getElementById('siteHeader');
const navLinks = [...document.querySelectorAll('#navLinks a')];
const pages = projects.map((p) => document.getElementById(p.id)).filter(Boolean);
function onScroll() {
  const top = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  progress.style.width = (max > 0 ? (top / max) * 100 : 0) + '%';
  header.classList.toggle('scrolled', top > 30);
  let cur = projects[0] ? projects[0].id : '';
  const marker = top + innerHeight * 0.45;
  pages.forEach(p => { if (p.offsetTop <= marker) cur = p.id; });
  navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// 移动端菜单
const toggle = document.getElementById('navToggle');
const menu = document.getElementById('navLinks');
toggle.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
navLinks.forEach(a => a.addEventListener('click', () => {
  menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
}));

// 入场动画（项目屏渲染完成后再观察）
const reveals = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('visible'); io.unobserve(en.target); } });
  }, { threshold: 0.1 });
  reveals.forEach(el => io.observe(el));
} else reveals.forEach(el => el.classList.add('visible'));

// ===== 键盘导航：← → 切换项目，同步 URL hash =====
function currentIndex() {
  const marker = scrollY + innerHeight * 0.45;
  let idx = 0;
  pages.forEach((p, i) => { if (p.offsetTop <= marker) idx = i; });
  return idx;
}
function goTo(i) {
  if (!pages.length) return;
  const clamped = Math.max(0, Math.min(pages.length - 1, i));
  const target = pages[clamped];
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try { history.replaceState(null, '', '#' + target.id); } catch (e) {}
}
addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, [contenteditable]')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goTo(currentIndex() + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goTo(currentIndex() - 1); }
  else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
  else if (e.key === 'End') { e.preventDefault(); goTo(pages.length - 1); }
});

// 直接访问带 hash 的链接时定位到对应项目屏
if (location.hash) {
  const target = document.getElementById(location.hash.slice(1));
  if (target && pages.includes(target)) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
}

// ===== AI 伙伴气泡 =====
const lines = {
  deepseek: { name: 'DeepSeek · 鲸鱼娘', text: '探头！今天也有一个值得慢慢想的问题吗？看看课上的探索，也看看课外的小点子。' },
  doubao:   { name: '豆包', text: '我就探个头，你继续。三个项目，点在导航里就能跳过去。' },
  chatgpt:  { name: 'ChatGPT · 白龙娘', text: '从一句想法，到可以打开的作品。这里也记下了中间那些「再改一下」。' },
  claude:   { name: 'Claude', text: '把过程留下来吧。以后回头看，卡住的地方也会成为故事的一部分。' },
  grok:     { name: 'Grok', text: '想看 AI 怎样学会应对你的操作？去第三个项目里和智能体过过招。' },
  gemini:   { name: 'Gemini · 星星猫娘', text: '探头成功！从第一次的使用体验，到第二次的学习原理，你想先看哪一份？' },
  qwen:     { name: '千问 · 国风少女', text: '学问就从一个小问题开始。看完作业，也记得带走自己的问题呀。' }
};
const note = document.getElementById('companionNote');
const noteName = document.getElementById('companionNoteName');
const noteText = document.getElementById('companionNoteText');
const companionsToggle = document.getElementById('companionsToggle');
const toggleText = companionsToggle ? companionsToggle.querySelector('.toggle-text') : null;
const companionBtns = [...document.querySelectorAll('[data-companion]')];
let noteTimer = 0, activeBtn = null;

function hideNote() {
  clearTimeout(noteTimer);
  if (note) note.hidden = true;
  companionBtns.forEach(b => b.classList.remove('speaking'));
  activeBtn = null;
}
function positionNote(btn) {
  if (!note || !btn) return;
  const r = btn.getBoundingClientRect();
  const w = note.offsetWidth, h = note.offsetHeight;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.min(Math.max(12, left), innerWidth - w - 12);
  let top = r.bottom + 12;
  if (top + h > innerHeight - 12) top = Math.max(12, r.top - h - 12);
  note.style.left = left + 'px';
  note.style.top = top + 'px';
}
function showNote(btn) {
  const item = lines[btn.dataset.companion];
  if (!item || !note) return;
  if (activeBtn === btn && !note.hidden) { hideNote(); return; }
  activeBtn = btn;
  clearTimeout(noteTimer);
  companionBtns.forEach(b => b.classList.toggle('speaking', b === btn));
  noteName.textContent = item.name;
  noteText.textContent = item.text;
  note.hidden = false;
  positionNote(btn);
  noteTimer = setTimeout(hideNote, 6500);
}
companionBtns.forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); showNote(btn); }));
document.addEventListener('click', (e) => { if (!e.target.closest('#companionNote')) hideNote(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideNote(); });
addEventListener('resize', () => { if (activeBtn) positionNote(activeBtn); });
addEventListener('scroll', () => { if (activeBtn) positionNote(activeBtn); }, { passive: true });

function setCompanions(shown) {
  document.body.classList.toggle('companions-hidden', !shown);
  if (companionsToggle) companionsToggle.setAttribute('aria-pressed', String(shown));
  if (toggleText) toggleText.textContent = shown ? '伙伴在场' : '安静阅读';
  if (!shown) hideNote();
}
try { setCompanions(localStorage.getItem('hector-companions-v1') !== 'hidden'); }
catch (e) { setCompanions(true); }
if (companionsToggle) {
  companionsToggle.addEventListener('click', () => {
    const shown = companionsToggle.getAttribute('aria-pressed') !== 'true';
    setCompanions(shown);
    try { localStorage.setItem('hector-companions-v1', shown ? 'shown' : 'hidden'); } catch (e) {}
  });
}

document.getElementById('year').textContent = new Date().getFullYear();
