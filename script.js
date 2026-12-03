// ===== 滚动进度条 & 导航状态 =====
const progress = document.getElementById('scrollProgress');
const header = document.getElementById('siteHeader');
const sections = ['ch1', 'ch2', 'ch3', 'about'].map(id => document.getElementById(id));
const navLinks = Array.from(document.querySelectorAll('[data-nav]'));

function onScroll() {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  progress.style.width = (docHeight > 0 ? (scrollTop / docHeight) * 100 : 0) + '%';

  header.classList.toggle('scrolled', scrollTop > 20);

  // 当前章节高亮
  let current = '';
  const marker = scrollTop + window.innerHeight * 0.35;
  sections.forEach(sec => {
    if (sec && sec.offsetTop <= marker) current = sec.id;
  });
  navLinks.forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === '#' + current);
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ===== 移动端菜单 =====
const navToggle = document.getElementById('navToggle');
const navMenu = document.getElementById('navLinks');
navToggle.addEventListener('click', () => {
  const open = navMenu.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', String(open));
});
navLinks.forEach(a => a.addEventListener('click', () => {
  navMenu.classList.remove('open');
  navToggle.setAttribute('aria-expanded', 'false');
}));

// ===== 滚动入场动画 =====
const revealEls = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        const el = entry.target;
        // 同组内做轻微错峰
        const siblings = Array.from(el.parentElement.children).filter(c => c.classList.contains('reveal'));
        const delay = siblings.length > 1 ? Math.min(siblings.indexOf(el), 4) * 70 : 0;
        setTimeout(() => el.classList.add('visible'), delay);
        observer.unobserve(el);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  revealEls.forEach(el => observer.observe(el));
} else {
  revealEls.forEach(el => el.classList.add('visible'));
}
