// ===== 三级页面：歌单播放器（全部曲目页内播放 + 受限曲目跳转） =====

// 光标光晕 + 背景视差
const glow = document.getElementById('cursorGlow');
const blobs = document.querySelectorAll('.blob');
if (glow) {
  let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
  addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; glow.classList.add('show'); }, { passive: true });
  document.addEventListener('mouseleave', () => glow.classList.remove('show'));
  function tick() {
    cx += (mx - cx) * 0.12; cy += (my - cy) * 0.12;
    glow.style.left = cx + 'px'; glow.style.top = cy + 'px';
    const dx = cx - innerWidth / 2, dy = cy - innerHeight / 2;
    blobs.forEach((b, i) => { b.style.transform = `translate(${dx * (i + 1) * 0.012}px, ${dy * (i + 1) * 0.012}px)`; });
    requestAnimationFrame(tick);
  }
  tick();
}

// 滚动进度 + 顶栏状态
const progress = document.getElementById('scrollProgress');
const header = document.getElementById('siteHeader');
function onScroll() {
  const top = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  if (progress) progress.style.width = (max > 0 ? (top / max) * 100 : 0) + '%';
  if (header) header.classList.toggle('scrolled', top > 30);
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// 移动端菜单
const toggle = document.getElementById('navToggle');
const menu = document.getElementById('navLinks');
if (toggle && menu) {
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
  }));
}

// 入场动画
const hero = document.querySelector('.playlist-hero');
if (hero) requestAnimationFrame(() => hero.classList.add('visible'));

// 年份
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// ===== 全部曲目列表 + 点击播放 =====
const tracks = Array.isArray(window.PLAYLIST_TRACKS) ? window.PLAYLIST_TRACKS : [];
const trackList = document.getElementById('trackList');
const trackEmpty = document.getElementById('trackEmpty');
const trackSearch = document.getElementById('trackSearch');
const player = document.getElementById('neteasePlayer');
const nowTitle = document.getElementById('nowTitle');
const nowArtist = document.getElementById('nowArtist');
const openCurrent = document.getElementById('openCurrent');
const playerHint = document.getElementById('playerHint');
const playableNote = document.getElementById('playableNote');

const defaultHint = playerHint ? playerHint.textContent : '';
const playableCount = tracks.filter((track) => track.playable).length;
tracks.forEach((track, index) => { track.order = index + 1; });

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function playerSrc(id, auto) {
  return `https://music.163.com/outchain/player?type=2&id=${encodeURIComponent(id)}&auto=${auto}&height=66`;
}

function songUrl(id) {
  return `https://music.163.com/song?id=${encodeURIComponent(id)}`;
}

function renderTracks(keyword = '') {
  if (!trackList) return;
  const query = keyword.trim().toLowerCase();
  const filtered = query
    ? tracks.filter((track) => [track.name, track.artists, track.album]
        .some((field) => String(field || '').toLowerCase().includes(query)))
    : tracks;

  if (trackEmpty) trackEmpty.hidden = filtered.length > 0;

  trackList.innerHTML = filtered.map((track) => {
    const badge = track.playable ? '可直接播放' : '需网易云';
    const badgeClass = track.playable ? 'ok' : 'locked';
    return `
      <button class="track-item ${track.playable ? '' : 'blocked'}" type="button" data-id="${track.id}"
        aria-pressed="false" aria-label="${track.playable ? '播放' : '在网易云打开'} ${escapeHtml(track.name)} - ${escapeHtml(track.artists)}">
        <span class="track-index">${String(track.order).padStart(3, '0')}</span>
        <span class="track-play" aria-hidden="true">${track.playable ? '▶' : '↗'}</span>
        <span class="track-main">
          <span class="track-name">${escapeHtml(track.name)}</span>
          <span class="track-sub">${escapeHtml(track.artists)}${track.album ? ' · ' + escapeHtml(track.album) : ''}</span>
        </span>
        <span class="track-side">
          <span class="track-badge ${badgeClass}">${badge}</span>
          <span class="track-time">${formatDuration(track.duration)}</span>
        </span>
      </button>
    `;
  }).join('');
}

function setActive(id) {
  document.querySelectorAll('.track-item').forEach((button) => {
    const active = Number(button.dataset.id) === Number(id);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    const icon = button.querySelector('.track-play');
    if (icon && button.classList.contains('blocked') === false) icon.textContent = active ? '❚❚' : '▶';
  });
}

function updateNowPlaying(track, prefix = '') {
  if (nowTitle) nowTitle.textContent = track.name;
  if (nowArtist) nowArtist.textContent = `${prefix}${track.artists}${track.album ? ' · ' + track.album : ''}`;
  if (openCurrent) {
    openCurrent.href = songUrl(track.id);
    openCurrent.hidden = false;
  }
}

function playTrack(id) {
  const track = tracks.find((item) => item.id === Number(id));
  if (!track) return;

  updateNowPlaying(track);

  // 网易云外链播放器会拦截会员/版权歌曲（fee 不为 0/8），这些只能去网易云听
  if (!track.playable) {
    if (player) player.src = 'about:blank';
    setActive(0);
    document.title = '听听我的歌单 · Hector';
    const opened = window.open(songUrl(track.id), '_blank');
    if (opened) opened.opener = null;
    if (playerHint) {
      playerHint.textContent = opened
        ? '这首歌受网易云会员 / 版权限制，页面内无法播放，已为你打开网易云播放页。'
        : '这首歌需要到网易云播放；浏览器拦截了弹窗，请点上方「在网易云打开 ↗」。';
    }
    return;
  }

  if (player) player.src = playerSrc(track.id, 1);
  if (playerHint) playerHint.textContent = defaultHint;
  document.title = `${track.name} · 听听我的歌单`;
  setActive(track.id);
}

const countEls = [document.getElementById('trackCount'), document.getElementById('trackHeadingCount')];
countEls.forEach((el) => { if (el) el.textContent = tracks.length; });
if (playableNote) {
  playableNote.textContent = `💜 ${playableCount} 首可直接播放 · ${tracks.length - playableCount} 首需网易云`;
}

// 默认载入第一首可播放的歌（不自动播放）
const initial = tracks.find((track) => track.playable) || tracks[0];
if (initial) {
  updateNowPlaying(initial, '待播放 · ');
  if (player) player.src = playerSrc(initial.id, 0);
}

renderTracks();

if (trackList) {
  trackList.addEventListener('click', (event) => {
    const button = event.target.closest('.track-item');
    if (button) playTrack(button.dataset.id);
  });
}

if (trackSearch) {
  trackSearch.addEventListener('input', (event) => renderTracks(event.target.value));
}
