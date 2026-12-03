// ===== 光标反馈 =====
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

// ===== 滚动进度 & 导航高亮 =====
const progress = document.getElementById('scrollProgress');
const header = document.getElementById('siteHeader');
const navLinks = [...document.querySelectorAll('#navLinks a')];
const pages = ['music', 'game', 'sport'].map(id => document.getElementById(id));
function onScroll() {
  const top = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  progress.style.width = (max > 0 ? (top / max) * 100 : 0) + '%';
  header.classList.toggle('scrolled', top > 30);
  let cur = 'music';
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
  menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
}));

// ===== 入场动画 =====
const reveals = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('visible'); io.unobserve(en.target); } });
  }, { threshold: 0.1 });
  reveals.forEach(el => io.observe(el));
} else reveals.forEach(el => el.classList.add('visible'));

// ===== 游戏墙：点击拿起/放下光盘 =====
document.querySelectorAll('.game-disc').forEach(disc => {
  disc.addEventListener('click', () => disc.classList.toggle('flipped'));
});

// ===== 视频声音开关 =====
// 浏览器要求自动播放必须静音，所以初始静音；点击后开启声音。
// 同一时间只允许一个视频有声音，避免两个区块同时播放嘈杂。
const soundButtons = document.querySelectorAll('.sound-toggle');
const bgVideos = Array.from(document.querySelectorAll('.scene-video-bg'));

soundButtons.forEach(btn => {
  btn.addEventListener('click', async () => {
    const video = document.getElementById(btn.dataset.video);
    if (!video) return;
    const turningOn = video.muted;

    // 先静音其他所有视频
    bgVideos.forEach(v => {
      if (v !== video) {
        v.muted = true;
        const otherBtn = document.querySelector(`.sound-toggle[data-video="${v.id}"]`);
        if (otherBtn) {
          otherBtn.classList.remove('on');
          otherBtn.querySelector('.sound-icon').textContent = '🔇';
          otherBtn.querySelector('.sound-label').textContent = '开启声音';
        }
      }
    });

    video.muted = !turningOn;
    if (turningOn) {
      try { await video.play(); } catch (e) { /* 用户手势内通常可播放 */ }
      btn.classList.add('on');
      btn.querySelector('.sound-icon').textContent = '🔊';
      btn.querySelector('.sound-label').textContent = '关闭声音';
    } else {
      btn.classList.remove('on');
      btn.querySelector('.sound-icon').textContent = '🔇';
      btn.querySelector('.sound-label').textContent = '开启声音';
    }
  });
});

// ===== 选手弹窗 =====
const wrestlerModal = document.getElementById('wrestlerModal');
const openWrestlers = document.getElementById('openWrestlers');
if (wrestlerModal && openWrestlers) {
  const sportVideo = document.getElementById('sportVideo');
  const openModal = () => {
    wrestlerModal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (sportVideo) sportVideo.pause();  // 弹窗打开时暂停视频
  };
  const closeModal = () => {
    wrestlerModal.hidden = true;
    document.body.style.overflow = '';
    if (sportVideo) sportVideo.play().catch(() => {});
  };
  openWrestlers.addEventListener('click', openModal);
  wrestlerModal.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeModal));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !wrestlerModal.hidden) closeModal();
  });
}

document.getElementById('year').textContent = new Date().getFullYear();
