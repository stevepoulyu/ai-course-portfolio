// ===== 首页项目列表：从 projects-data.js 渲染 =====
const homeProjects = Array.isArray(window.HECTOR_PROJECTS) ? window.HECTOR_PROJECTS : [];
const projectList = document.getElementById('projectList');
if (projectList) {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
  projectList.innerHTML = homeProjects.map((p) => {
    const badge = p.badge ? ` <span class="p-badge">${esc(p.badge)}</span>` : '';
    const hot = p.badge ? ' p-hot' : '';
    return `
      <article class="project-item${hot}">
        <span class="p-num">${esc(p.num)}</span>
        <div class="p-main">
          <h3>${esc(p.homeTitle)}${badge}</h3>
          <p>${esc(p.homeDesc)}</p>
          <div class="p-tags">${esc(p.homeTags)}</div>
          <a href="projects.html#${esc(p.id)}" class="p-detail">查看详情 <span>↗</span></a>
        </div>
      </article>`;
  }).join('');
}

// ===== 首页 AI 游戏板块：迷你迷宫预览 =====
const previewGrid = document.getElementById('previewGrid');
const previewAgent = document.getElementById('previewAgent');
if (previewGrid && previewAgent) {
  const map = [
    '############',
    '#S....#....G',
    '.###..#.###.',
    '............',
    '############'
  ];
  const cols = map[0].length, rows = map.length;
  previewGrid.innerHTML = map.map(row => [...row].map(ch => {
    let cls = 'preview-cell';
    if (ch === '#') cls += ' wall';
    if (ch === 'G') cls += ' goal';
    return `<span class="${cls}"></span>`;
  }).join('')).join('');

  const path = [
    [1,1],[2,1],[3,1],[4,1],[5,1],[5,2],[5,3],
    [6,3],[7,3],[7,2],[7,1],[8,1],[9,1],[10,1],[11,1]
  ];
  let step = 0, dir = 1;
  function placeAgent(col, row) {
    const x = (col + .5) / cols, y = (row + .5) / rows;
    previewAgent.style.left = `calc(22px + (100% - 44px) * ${x})`;
    previewAgent.style.top = `calc(22px + (100% - 52px) * ${y})`;
  }
  placeAgent(path[0][0], path[0][1]);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    setInterval(() => {
      if (document.hidden) return;
      step += dir;
      if (step >= path.length) { dir = -1; step = path.length - 2; }
      else if (step < 0) { dir = 1; step = 1; }
      placeAgent(path[step][0], path[step][1]);
    }, 520);
  }
}

// ===== 欢迎页：逐字浮现 + 部分闪烁 =====
const title = document.getElementById('heroTitle');
const text = "HI,I'M HECTOR";
title.textContent = '';
[...text].forEach((ch, i) => {
  const span = document.createElement('span');
  span.className = 'letter';
  if (ch === ' ') {
    span.classList.add('space');
  } else {
    span.textContent = ch;
    if ([1, 5, 9].includes(i)) span.classList.add('twinkle'); // 部分字符闪烁
  }
  span.style.animationDelay = (0.3 + i * 0.11) + 's';
  title.appendChild(span);
});
const caret = document.createElement('span');
caret.className = 'hero-caret';
title.appendChild(caret);

// ===== 光标反馈：光晕 + 背景视差 + 漂浮元素 =====
const glow = document.getElementById('cursorGlow');
const blobs = document.querySelectorAll('.blob');
const floaties = document.querySelectorAll('.floaty');
let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;

addEventListener('mousemove', (e) => {
  mx = e.clientX; my = e.clientY;
  glow.classList.add('show');
}, { passive: true });
document.addEventListener('mouseleave', () => glow.classList.remove('show'));

function tick() {
  cx += (mx - cx) * 0.12;
  cy += (my - cy) * 0.12;
  glow.style.left = cx + 'px';
  glow.style.top = cy + 'px';
  const dx = cx - innerWidth / 2, dy = cy - innerHeight / 2;
  blobs.forEach((b, i) => {
    const f = (i + 1) * 0.012;
    b.style.transform = `translate(${dx * f}px, ${dy * f}px)`;
  });
  floaties.forEach(f => {
    const d = parseFloat(f.dataset.depth) || 1;
    f.style.marginLeft = (dx * d * 0.012) + 'px';
    f.style.marginTop = (dy * d * 0.012) + 'px';
  });
  requestAnimationFrame(tick);
}
tick();

// ===== 点击冒气泡互动 =====
const bubbleLayer = document.getElementById('bubbleLayer');
const EMOJIS = ['✨', '💗', '⭐', '🫧', '🌈', '☁️', '🍭', '🌷'];
function popBubbles(x, y, n = 4) {
  for (let i = 0; i < n; i++) {
    const b = document.createElement('span');
    b.className = 'bubble';
    b.textContent = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    b.style.left = (x + (Math.random() - .5) * 60) + 'px';
    b.style.top = (y + Math.random() * 20) + 'px';
    b.style.setProperty('--dx', ((Math.random() - .5) * 90) + 'px');
    b.style.animationDelay = (i * 0.06) + 's';
    bubbleLayer.appendChild(b);
    setTimeout(() => b.remove(), 1800);
  }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('a, button, input, textarea, label')) return;
  popBubbles(e.clientX, e.clientY, 3);
});
document.getElementById('sayHi').addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  popBubbles(r.left + r.width / 2, r.top, 8);
  const status = document.getElementById('formStatus');
  status.textContent = 'Hi 很高兴认识你！';
  setTimeout(() => { status.textContent = ''; }, 2500);
});

// ===== 滚动进度 & 导航高亮 =====
const progress = document.getElementById('scrollProgress');
const header = document.getElementById('siteHeader');
const navLinks = [...document.querySelectorAll('#navLinks a')];
const pages = ['home', 'projects', 'ai-game', 'feedback'].map(id => document.getElementById(id));
function onScroll() {
  const top = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  progress.style.width = (max > 0 ? (top / max) * 100 : 0) + '%';
  header.classList.toggle('scrolled', top > 30);
  let cur = 'home';
  const marker = top + innerHeight * 0.45;
  pages.forEach(p => { if (p.offsetTop <= marker) cur = p.id; });
  navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ===== 移动端菜单 =====
const toggle = document.getElementById('navToggle');
const menu = document.getElementById('navLinks');
toggle.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
navLinks.forEach(a => a.addEventListener('click', () => {
  menu.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
}));

// ===== 入场动画 =====
const reveals = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('visible'); io.unobserve(en.target); }
    });
  }, { threshold: 0.1 });
  reveals.forEach(el => io.observe(el));
} else reveals.forEach(el => el.classList.add('visible'));

// ===== 留言（本地存储） =====
const form = document.getElementById('feedbackForm');
const status = document.getElementById('formStatus');
const list = document.getElementById('messageList');
const items = document.getElementById('mlItems');
const countEl = document.getElementById('msgCount');
const KEY = 'hector_feedback';
function load() {
  let msgs = [];
  try { msgs = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
  items.innerHTML = '';
  countEl.textContent = msgs.length;
  list.hidden = msgs.length === 0;
  msgs.slice().reverse().forEach(m => {
    const div = document.createElement('div');
    div.className = 'ml-item';
    const strong = document.createElement('strong'); strong.textContent = m.name;
    const time = document.createElement('time'); time.textContent = new Date(m.time).toLocaleString('zh-CN');
    const p = document.createElement('p'); p.textContent = m.message;
    div.append(strong, time, p);
    items.appendChild(div);
  });
}
load();
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('fbName').value.trim();
  const email = document.getElementById('fbEmail').value.trim();
  const message = document.getElementById('fbMessage').value.trim();
  if (!name || !message) return;
  let msgs = [];
  try { msgs = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (err) {}
  msgs.push({ name, email, message, time: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(msgs)); } catch (err) {}
  load();
  form.reset();
  status.textContent = '✓ 收到啦，谢谢你！';
  setTimeout(() => { status.textContent = ''; }, 3000);
});
