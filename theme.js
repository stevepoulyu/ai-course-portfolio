/* ===========================================================
   Hector 全站 · 主题切换逻辑
   依赖：页面 <head> 里有一段内联引导脚本，在 CSS 渲染前就设好
        <html data-theme="...">，避免刷新时闪一下浅色。
   状态：localStorage 'hector_theme_v1' = 'dark' | 'light'
        未手动选择过时，跟随系统 prefers-color-scheme。
   =========================================================== */
(function () {
  'use strict';

  var KEY = 'hector_theme_v1';
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var btn = null;

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* 隐私模式下忽略 */ }
  }
  function systemTheme() {
    return (mq && mq.matches) ? 'dark' : 'light';
  }
  function current() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncButton() {
    if (!btn) return;
    var isDark = current() === 'dark';
    var nextLabel = isDark ? '切换到浅色模式' : '切换到深色模式';
    btn.textContent = isDark ? '\u2600\uFE0F' : '\uD83C\uDF19';   // ☀️ / 🌙
    btn.setAttribute('aria-label', nextLabel);
    btn.setAttribute('title', nextLabel + '（当前：' + (isDark ? '深色' : '浅色') + '）');
    btn.setAttribute('aria-pressed', String(isDark));
  }

  function apply(theme, persist) {
    var isDark = theme === 'dark';
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    /* class 才是 CSS 的生效钩子：部分浏览器对「动态增删属性」的样式失效
       处理不完整（:is() 与固定定位元素会残留旧样式），class 变化最可靠。 */
    root.classList.toggle('theme-dark', isDark);
    if (persist) write(isDark ? 'dark' : 'light');
    syncButton();
  }

  function makeButton() {
    if (document.querySelector('.theme-toggle')) return;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-toggle';
    btn.addEventListener('click', function () {
      apply(current() === 'dark' ? 'light' : 'dark', true);
    });
    (document.body || document.documentElement).appendChild(btn);
    syncButton();
  }

  /* 未手动选择过时跟随系统变化 */
  if (mq) {
    var onSystemChange = function (e) {
      if (!read()) apply(e.matches ? 'dark' : 'light', false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  }

  /* 多标签页 / 其它页面之间同步 */
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    apply(e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : systemTheme(), false);
  });

  /* 从 bfcache 恢复时重新对齐 */
  window.addEventListener('pageshow', function () {
    var saved = read();
    apply(saved === 'dark' || saved === 'light' ? saved : systemTheme(), false);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', makeButton);
  } else {
    makeButton();
  }
})();
