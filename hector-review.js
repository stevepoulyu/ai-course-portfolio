/* ============================================================
 * Hector评 · 纯前端文章板块
 * ------------------------------------------------------------
 * · 四个子板块 tab，文章卡片 + 全屏阅读器
 * · 密码「写作模式」：首次自己设密码，之后输入解锁
 *   （SHA-256 哈希存本机；这是便利锁，不是服务端鉴权）
 * · 文章块：段落 / 小标题 / 引用 / 图片 / 音频 / 视频
 *   媒体支持外链，也支持本机文件（IndexedDB，降级为 dataURL）
 * · 封面：优先文内第一张图；没有则用 AI 生成的通用封面
 *   （按子板块 hue 做色调区分，可「换一张」）
 * · 数据存 localStorage；「导出」生成可提交到仓库的 js 文件
 * ============================================================ */
(() => {
  'use strict';

  const CATS = window.HECTOR_REVIEW_CATEGORIES || [];
  const STATIC = Array.isArray(window.HECTOR_REVIEW_DATA) ? window.HECTOR_REVIEW_DATA : [];
  const AI_COVER = 'assets/hector-review/cover-default.jpg';
  const KEY_A = 'hector_review_articles_v1';
  const KEY_P = 'hector_review_pass_v1';
  // 预置的写作密码哈希（明文不写进源码）；解锁后可用「🔑 改密码」覆盖
  const DEFAULT_PASS_HASH = 's256:3bb17a4d7880e064131e2c63c7fb7ce9dc54cf1674b9ddc9f0928b632ba59265';
  const DB_NAME = 'hector_review_media_v1';
  const DB_STORE = 'files';
  const BLOCK_TYPES = ['p', 'h3', 'quote', 'img', 'audio', 'video'];
  const TYPE_LABEL = { p: '段落', h3: '小标题', quote: '引用', img: '图片', audio: '音频', video: '视频' };

  const $ = (id) => document.getElementById(id);
  const state = {
    cat: CATS.length ? CATS[0].id : '',
    articles: [], unlocked: false, overlay: null
  };

  /* ---------------- 基础工具 ---------------- */
  const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const str = (s) => (s == null ? '' : String(s));
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const parseJSON = (s, fb) => { try { return JSON.parse(s); } catch (e) { return fb; } };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function safeSrc(src) {
    const s = str(src);
    if (!s) return '';
    if (/^idb:/.test(s) || /^blob:/.test(s)) return s;
    if (/^https?:\/\//i.test(s)) return s;
    if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(s)) return s;
    if (/^data:(audio|video)\//i.test(s)) return s;
    // 站内相对路径（assets/… 、./img/… 等），排除 javascript: 等伪协议
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^\/\//.test(s)) return s;
    return '';
  }
  function catOf(id) {
    return CATS.find(c => c.id === id) || CATS[0] ||
      { id: '', name: 'Hector评', en: '', icon: '✍️', desc: '', hue: 0 };
  }
  function hueOf(a) { return Number(catOf(a && a.category).hue) || 0; }
  function fmtDate(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------------- 本机媒体仓库（IndexedDB） ---------------- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(DB_STORE)) d.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb open failed'));
    });
    return dbp;
  }
  function putMedia(key, blob) {
    return db().then(d => new Promise((resolve, reject) => {
      const tx = d.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(blob, key);
      tx.oncomplete = () => resolve(key);
      tx.onerror = () => reject(tx.error);
    }));
  }
  function getMedia(key) {
    return db().then(d => new Promise((resolve, reject) => {
      const tx = d.transaction(DB_STORE, 'readonly');
      const r = tx.objectStore(DB_STORE).get(key);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    }));
  }

  const urlCache = new Map();
  function resolveSrc(src) {
    const s = safeSrc(src);
    if (!s) return Promise.resolve('');
    if (!/^idb:/.test(s)) return Promise.resolve(s);
    const key = s.slice(4);
    if (urlCache.has(key)) return Promise.resolve(urlCache.get(key));
    return getMedia(key).then(blob => {
      if (!blob) return '';
      const u = URL.createObjectURL(blob);
      urlCache.set(key, u);
      return u;
    }).catch(() => '');
  }
  function applySrc(node, src) {
    resolveSrc(src).then(u => {
      if (!u) return;
      node.src = u;
      if (typeof node.load === 'function') { try { node.load(); } catch (e) {} }
    });
  }

  /* ---------------- 文章数据 ---------------- */
  function normalize(a) {
    const o = Object.assign({}, a || {});
    o.id = str(o.id) || uid();
    o.category = CATS.some(c => c.id === o.category) ? o.category : (CATS.length ? CATS[0].id : '');
    o.title = str(o.title);
    o.summary = str(o.summary);
    o.blocks = (Array.isArray(o.blocks) ? o.blocks : [])
      .filter(b => b && typeof b === 'object')
      .map(b => ({
        type: BLOCK_TYPES.indexOf(b.type) >= 0 ? b.type : 'p',
        text: str(b.text), src: str(b.src), name: str(b.name)
      }));
    o.cover = (o.cover && typeof o.cover === 'object') ? o.cover : null;
    o.createdAt = Number(o.createdAt) || Date.now();
    o.updatedAt = Number(o.updatedAt) || o.createdAt;
    delete o._deleted;
    return o;
  }
  function localList() {
    const v = parseJSON(lsGet(KEY_A), []);
    return Array.isArray(v) ? v : [];
  }
  function loadAll() {
    const map = new Map();
    STATIC.forEach(a => { if (a && a.id) map.set(a.id, normalize(a)); });
    localList().forEach(a => {
      if (!a || !a.id) return;
      if (a._deleted) map.delete(a.id);
      else map.set(a.id, normalize(a));
    });
    return Array.from(map.values())
      .sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0));
  }
  function saveLocalArticle(a) {
    const list = localList().filter(x => x.id !== a.id);
    list.push(a);
    return lsSet(KEY_A, JSON.stringify(list));
  }
  function removeArticle(id) {
    const list = localList().filter(x => x.id !== id);
    list.push({ id: id, _deleted: true });
    return lsSet(KEY_A, JSON.stringify(list));
  }

  /* ---------------- 封面 ---------------- */
  function coverOf(a) {
    if (a.cover && a.cover.type === 'ai') {
      return { type: 'ai', src: AI_COVER, hue: a.cover.hue != null ? Number(a.cover.hue) : hueOf(a) };
    }
    if (a.cover && a.cover.type === 'image' && a.cover.src) {
      return { type: 'image', src: a.cover.src, hue: 0 };
    }
    const img = (a.blocks || []).find(b => b.type === 'img' && b.src);
    if (img) return { type: 'image', src: img.src, hue: 0 };
    return { type: 'ai', src: AI_COVER, hue: hueOf(a) };
  }
  function coverNode(a, extraCls) {
    const c = coverOf(a);
    const wrap = el('div', 'hr-cover' + (extraCls ? ' ' + extraCls : ''));
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    if (c.type === 'ai') {
      img.className = 'hr-cover-ai';
      img.style.setProperty('--hue', c.hue + 'deg');
    }
    applySrc(img, c.src);
    img.addEventListener('error', () => { img.style.display = 'none'; wrap.classList.add('hr-cover-fallback'); });
    wrap.appendChild(img);
    const cat = catOf(a.category);
    wrap.appendChild(el('span', 'hr-cover-tag', (cat.icon || '') + ' ' + cat.name));
    return wrap;
  }

  /* ---------------- 密码（便利锁） ---------------- */
  function hashPass(pw) {
    const raw = 'hector-review::' + pw;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        return crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
          .then(buf => 's256:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''))
          .catch(() => legacyHash(raw));
      }
    } catch (e) {}
    return Promise.resolve(legacyHash(raw));
  }
  function legacyHash(raw) {
    let h = 5381;
    for (let i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) >>> 0;
    return 'djb2:' + h.toString(16);
  }
  const hasPass = () => !!lsGet(KEY_P);

  /* ---------------- 遮罩层 ---------------- */
  function overlay(extraCls, dismissable) {
    closeOverlay();
    const ov = el('div', 'hr-overlay');
    const sheet = el('div', 'hr-sheet' + (extraCls ? ' ' + extraCls : ''));
    const close = el('button', 'hr-sheet-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭');
    close.addEventListener('click', closeOverlay);
    sheet.appendChild(close);
    ov.appendChild(sheet);
    if (dismissable !== false) {
      ov.addEventListener('click', e => { if (e.target === ov) closeOverlay(); });
    }
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    state.overlay = ov;
    return sheet;
  }
  function closeOverlay() {
    if (state.overlay) { state.overlay.remove(); state.overlay = null; }
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.overlay) closeOverlay();
  });

  /* ---------------- 板块渲染 ---------------- */
  function renderTabs() {
    const box = $('hrTabs');
    if (!box) return;
    box.innerHTML = '';
    CATS.forEach(c => {
      const tab = el('button', 'hr-tab' + (state.cat === c.id ? ' active' : ''));
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(state.cat === c.id));
      tab.style.setProperty('--tab-bg', 'hsl(' + (c.hue || 0) + ' 62% 89%)');
      tab.appendChild(el('span', 'hr-tab-ico', c.icon));
      const txt = el('span', 'hr-tab-txt');
      txt.appendChild(el('span', 'hr-tab-name', c.name));
      txt.appendChild(el('span', 'hr-tab-en', c.en));
      tab.appendChild(txt);
      tab.appendChild(el('span', 'hr-tab-num', state.articles.filter(a => a.category === c.id).length + ' 篇'));
      tab.addEventListener('click', () => { state.cat = c.id; renderAll(); });
      box.appendChild(tab);
    });
  }
  function renderPanel() {
    const c = catOf(state.cat);
    if ($('hrPanelTitle')) $('hrPanelTitle').textContent = (c.icon || '') + ' ' + c.name;
    if ($('hrPanelDesc')) $('hrPanelDesc').textContent = c.desc || '';
    const list = state.articles.filter(a => a.category === state.cat);
    if ($('hrCount')) $('hrCount').textContent = list.length + ' 篇文章';
    const grid = $('hrGrid');
    if (!grid) return;
    grid.innerHTML = '';
    if (!list.length) {
      const e = el('div', 'hr-empty');
      e.appendChild(el('span', 'hr-empty-ico', '📝'));
      e.appendChild(document.createTextNode('「' + c.name + '」还没有文章。'));
      e.appendChild(el('br'));
      e.appendChild(el('b', null, state.unlocked
        ? '点右上角「✎ 写文章」开始第一篇。'
        : '点右上角「✎ 写作模式」解锁后，就能在这里写文章。'));
      grid.appendChild(e);
      return;
    }
    list.forEach(a => grid.appendChild(cardNode(a)));
  }
  function cardNode(a) {
    const card = el('article', 'hr-card');
    card.appendChild(coverNode(a));
    const body = el('div', 'hr-card-body');
    body.appendChild(el('h3', 'hr-card-title', a.title || '未命名'));
    body.appendChild(el('p', 'hr-card-sum', a.summary || '（这篇文章还没有摘要）'));
    const meta = el('div', 'hr-card-meta');
    meta.appendChild(el('span', null, fmtDate(a.createdAt)));
    const acts = el('div', 'hr-card-actions');
    acts.appendChild(el('span', null, '阅读 →'));
    if (state.unlocked) {
      const edit = el('button', 'hr-mini', '编辑');
      edit.type = 'button';
      edit.addEventListener('click', ev => { ev.stopPropagation(); openEditor(a); });
      const del = el('button', 'hr-mini', '删除');
      del.type = 'button';
      del.addEventListener('click', ev => { ev.stopPropagation(); confirmDelete(a); });
      acts.appendChild(edit);
      acts.appendChild(del);
    }
    meta.appendChild(acts);
    body.appendChild(meta);
    card.appendChild(body);
    card.addEventListener('click', () => openReader(a));
    return card;
  }
  function renderTools() {
    const box = $('hrTools');
    if (!box) return;
    box.innerHTML = '';
    const add = (act, label, primary) => {
      const b = el('button', 'hr-btn' + (primary ? ' hr-btn-primary' : ''), label);
      b.type = 'button';
      b.dataset.act = act;
      box.appendChild(b);
    };
    if (!state.unlocked) add('auth', '✎ 写作模式', true);
    else {
      add('new', '✎ 写文章', true);
      add('export', '⬇ 导出');
      add('import', '⬆ 导入');
      add('passwd', '🔑 改密码');
      add('lock', '🔒 锁定');
    }
  }
  function renderAll() {
    state.articles = loadAll();
    renderTabs();
    renderPanel();
    renderTools();
    if ($('hrNote')) $('hrNote').textContent = state.unlocked
      ? '写作模式已解锁 · 文章保存在当前浏览器；点「⬇ 导出」生成数据文件，提交后线上访客也能看到。'
      : '文章保存在你当前浏览器里；点右上角「✎ 写作模式」输入密码即可写、改、导出。';
  }

  /* ---------------- 阅读器 ---------------- */
  function blockNode(b) {
    const wrap = el('div', 'hr-block');
    if (b.type === 'h3') wrap.appendChild(el('h3', null, b.text));
    else if (b.type === 'quote') wrap.appendChild(el('blockquote', null, b.text));
    else if (b.type === 'img') {
      const m = el('div', 'hr-media');
      const im = el('img');
      im.alt = b.name || '';
      im.loading = 'lazy';
      applySrc(im, b.src);
      m.appendChild(im);
      if (b.name) m.appendChild(el('div', 'hr-media-cap', b.name));
      wrap.appendChild(m);
    } else if (b.type === 'audio' || b.type === 'video') {
      const m = el('div', 'hr-media');
      const node = el(b.type);
      node.controls = true;
      node.preload = 'metadata';
      applySrc(node, b.src);
      m.appendChild(node);
      if (b.name) m.appendChild(el('div', 'hr-media-cap', b.name));
      wrap.appendChild(m);
    } else wrap.appendChild(el('p', null, b.text));
    return wrap;
  }
  function openReader(a, onBack) {
    const sheet = overlay();
    sheet.appendChild(coverNode(a, 'hr-sheet-cover'));
    const inner = el('div', 'hr-sheet-inner');
    const c = catOf(a.category);
    inner.appendChild(el('div', 'hr-sheet-cat', (c.en ? c.en + ' / ' : '') + c.name));
    inner.appendChild(el('h2', null, a.title || '未命名'));
    inner.appendChild(el('div', 'hr-sheet-date', fmtDate(a.createdAt) +
      (a.updatedAt && a.updatedAt !== a.createdAt ? ' · 更新于 ' + fmtDate(a.updatedAt) : '')));
    (a.blocks || []).forEach(b => inner.appendChild(blockNode(b)));
    const acts = el('div', 'hr-sheet-actions');
    if (state.unlocked) {
      const edit = el('button', 'hr-btn', '✎ 编辑这篇文章');
      edit.type = 'button';
      edit.addEventListener('click', () => openEditor(a));
      acts.appendChild(edit);
    }
    const back = el('button', 'hr-btn', '← 返回');
    back.type = 'button';
    back.addEventListener('click', () => { if (onBack) onBack(); else closeOverlay(); });
    acts.appendChild(back);
    inner.appendChild(acts);
    sheet.appendChild(inner);
  }

  /* ---------------- 表单辅助 ---------------- */
  function field(form, label, make) {
    const l = el('label', 'hr-field');
    l.appendChild(el('span', null, label));
    const node = make();
    l.appendChild(node);
    form.appendChild(l);
    return node;
  }
  function showInfo(title, text) {
    const sheet = overlay();
    const form = el('div', 'hr-form');
    form.appendChild(el('h3', null, title));
    form.appendChild(el('p', 'hr-form-sub', text));
    const acts = el('div', 'hr-form-actions');
    const ok = el('button', 'hr-btn hr-btn-primary', '知道了');
    ok.type = 'button';
    ok.addEventListener('click', closeOverlay);
    acts.appendChild(ok);
    form.appendChild(acts);
    sheet.appendChild(form);
  }

  /* ---------------- 写作模式：认证 ---------------- */
  function openAuth(changeMode) {
    const sheet = overlay('', false);
    const form = el('div', 'hr-form');
    const first = !hasPass();
    form.appendChild(el('h3', null, changeMode ? '修改写作密码' : (first ? '设置写作密码' : '解锁写作模式')));
    form.appendChild(el('p', 'hr-form-sub', first
      ? '第一次使用，先设一个只有你知道的密码。它只用于在这台设备上解锁写作模式，不会上传到任何服务器。'
      : '输入密码解锁写作模式，就可以写、改、删除文章，以及导出数据。'));

    const mk = (label, ph) => field(form, label, () => {
      const i = el('input', 'hr-input');
      i.type = 'password';
      i.placeholder = ph;
      i.autocomplete = 'new-password';
      return i;
    });
    const p1 = mk(first || changeMode ? '新密码' : '密码', '至少 4 位');
    const p2 = (first || changeMode) ? mk('再输一次', '确认新密码') : null;
    const msg = el('div', 'hr-msg');
    form.appendChild(msg);
    const acts = el('div', 'hr-form-actions');
    const ok = el('button', 'hr-btn hr-btn-primary', first ? '设置并解锁 →' : (changeMode ? '保存新密码' : '解锁 →'));
    ok.type = 'button';
    const cancel = el('button', 'hr-btn', '取消');
    cancel.type = 'button';
    cancel.addEventListener('click', closeOverlay);
    acts.appendChild(ok);
    acts.appendChild(cancel);
    form.appendChild(acts);
    form.appendChild(el('p', 'hr-hint',
      '提示：这是纯前端的「便利锁」，只防止别人顺手点开编辑器，不是安全加密。文章数据保存在当前浏览器，换设备或清缓存不会自动同步。'));

    ok.addEventListener('click', async () => {
      const v = p1.value.trim();
      if (v.length < 4) { msg.textContent = '密码至少 4 位'; return; }
      if (p2 && p2.value !== v) { msg.textContent = '两次输入不一致'; return; }
      if (first || changeMode) {
        lsSet(KEY_P, await hashPass(v));
        state.unlocked = true;
        closeOverlay();
        renderAll();
      } else if ((await hashPass(v)) === lsGet(KEY_P)) {
        state.unlocked = true;
        closeOverlay();
        renderAll();
      } else {
        msg.textContent = '密码不对，再试一次';
      }
    });
    p1.addEventListener('keydown', e => { if (e.key === 'Enter') ok.click(); });
    sheet.appendChild(form);
    p1.focus();
  }

  /* ---------------- 写作模式：编辑器 ---------------- */
  function openEditor(article) {
    if (!state.unlocked) return;
    const isNew = !article;
    const draft = article ? JSON.parse(JSON.stringify(article)) : {
      id: uid(), category: state.cat, title: '', summary: '', cover: null,
      blocks: [{ type: 'p', text: '' }], createdAt: Date.now(), updatedAt: Date.now()
    };
    const sheet = overlay('', false);
    const form = el('div', 'hr-form');
    form.appendChild(el('h3', null, isNew ? '写一篇新文章' : '编辑文章'));
    form.appendChild(el('p', 'hr-form-sub',
      '支持段落、小标题、引用，以及图片 / 音频 / 视频（可填外链，也可从本机选文件）。\n封面默认取文内第一张图片，文章里没有图片就自动用 AI 生成的封面。'));

    const title = field(form, '标题', () => {
      const i = el('input', 'hr-input');
      i.value = draft.title || '';
      i.placeholder = '给文章起个名字';
      return i;
    });
    const catSel = field(form, '子板块', () => {
      const s = el('select', 'hr-select');
      CATS.forEach(c => {
        const o = el('option', null, c.name);
        o.value = c.id;
        if (c.id === draft.category) o.selected = true;
        s.appendChild(o);
      });
      return s;
    });
    const sum = field(form, '摘要（列表卡片上显示）', () => {
      const t = el('textarea', 'hr-textarea');
      t.rows = 2;
      t.value = draft.summary || '';
      t.placeholder = '一两句话概括这篇文章';
      return t;
    });
    const coverSel = field(form, '封面', () => {
      const s = el('select', 'hr-select');
      const o1 = el('option', null, '自动（优先用文内图片，没有则 AI 生成）');
      o1.value = 'auto';
      const o2 = el('option', null, '始终用 AI 生成封面');
      o2.value = 'ai';
      s.appendChild(o1);
      s.appendChild(o2);
      s.value = (draft.cover && draft.cover.type === 'ai') ? 'ai' : 'auto';
      return s;
    });

    const aiHue = { v: (draft.cover && draft.cover.hue != null) ? Number(draft.cover.hue) : hueOf(draft) };
    const coverRow = el('div', 'hr-cover-choice');
    const cp = el('div', 'hr-cover-preview');
    const cimg = el('img');
    cimg.alt = '';
    cimg.className = 'hr-cover-ai';
    cimg.style.setProperty('--hue', aiHue.v + 'deg');
    applySrc(cimg, AI_COVER);
    cp.appendChild(cimg);
    coverRow.appendChild(cp);
    const shuffle = el('button', 'hr-btn', '🎨 换一张色调');
    shuffle.type = 'button';
    shuffle.addEventListener('click', () => {
      aiHue.v = (aiHue.v + 47) % 360;
      cimg.style.setProperty('--hue', aiHue.v + 'deg');
    });
    coverRow.appendChild(shuffle);
    form.appendChild(coverRow);

    const blocksBox = el('div', 'hr-editor-blocks');
    const toolbar = el('div', 'hr-toolbar');
    const blocksLabel = el('div', 'hr-field');
    blocksLabel.appendChild(el('span', null, '正文（按顺序排列，可上移 / 下移 / 删除）'));
    form.appendChild(blocksLabel);
    form.appendChild(toolbar);
    form.appendChild(blocksBox);

    function renderBlocks() {
      blocksBox.innerHTML = '';
      draft.blocks.forEach((b, idx) => {
        const box = el('div', 'hr-eb');
        const head = el('div', 'hr-eb-head');
        head.appendChild(el('span', 'hr-eb-type', TYPE_LABEL[b.type] || '段落'));
        const ops = el('div', 'hr-eb-ops');
        const up = el('button', null, '↑');
        up.type = 'button'; up.title = '上移';
        up.addEventListener('click', () => {
          if (idx > 0) { const t = draft.blocks[idx - 1]; draft.blocks[idx - 1] = b; draft.blocks[idx] = t; renderBlocks(); }
        });
        const dn = el('button', null, '↓');
        dn.type = 'button'; dn.title = '下移';
        dn.addEventListener('click', () => {
          if (idx < draft.blocks.length - 1) { const t = draft.blocks[idx + 1]; draft.blocks[idx + 1] = b; draft.blocks[idx] = t; renderBlocks(); }
        });
        const rm = el('button', null, '✕');
        rm.type = 'button'; rm.title = '删除这一块';
        rm.addEventListener('click', () => { draft.blocks.splice(idx, 1); renderBlocks(); });
        ops.appendChild(up); ops.appendChild(dn); ops.appendChild(rm);
        head.appendChild(ops);
        box.appendChild(head);

        if (b.type === 'p' || b.type === 'h3' || b.type === 'quote') {
          const t = el('textarea', 'hr-textarea');
          t.rows = b.type === 'p' ? 3 : 2;
          t.value = b.text || '';
          t.placeholder = b.type === 'p' ? '写点什么…' : (b.type === 'h3' ? '小标题' : '引用内容');
          t.addEventListener('input', () => { b.text = t.value; });
          box.appendChild(t);
        } else {
          const note = el('span', 'hr-eb-file', b.name ? '已选择：' + b.name : '可以粘贴外链，或从本机选文件');
          const row = el('div', 'hr-eb-media');
          const url = el('input', 'hr-input');
          url.type = 'text';
          url.value = /^(idb:|data:|blob:)/.test(b.src || '') ? '' : (b.src || '');
          url.placeholder = '粘贴 ' + TYPE_LABEL[b.type] + '链接（https://…）';
          url.addEventListener('input', () => { if (url.value.trim()) { b.src = url.value.trim(); b.name = ''; } });
          const file = el('label', 'hr-btn');
          file.textContent = '📁 选本地文件';
          const inp = el('input');
          inp.type = 'file';
          inp.style.display = 'none';
          inp.accept = b.type === 'img' ? 'image/*' : (b.type === 'audio' ? 'audio/*' : 'video/*');
          inp.addEventListener('change', () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const key = 'idb:m_' + uid();
            putMedia(key.slice(4), f).then(() => {
              b.src = key; b.name = f.name; url.value = '';
              note.textContent = '已选择：' + f.name + '（存在本机浏览器，导出到线上请改用外链）';
            }).catch(() => {
              if (f.size > 400 * 1024) {
                note.textContent = '本机存储不可用，大文件请改用外链链接';
              } else {
                const r = new FileReader();
                r.onload = () => { b.src = String(r.result); b.name = f.name; note.textContent = '已选择：' + f.name; };
                r.readAsDataURL(f);
              }
            });
          });
          file.appendChild(inp);
          row.appendChild(url);
          row.appendChild(file);
          box.appendChild(row);
          box.appendChild(note);
        }
        blocksBox.appendChild(box);
      });
    }
    BLOCK_TYPES.forEach(t => {
      const btn = el('button', null, '+ ' + TYPE_LABEL[t]);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        draft.blocks.push({ type: t, text: '', src: '', name: '' });
        renderBlocks();
      });
      toolbar.appendChild(btn);
    });
    renderBlocks();

    const msg = el('div', 'hr-msg');
    form.appendChild(msg);
    const acts = el('div', 'hr-form-actions');
    const save = el('button', 'hr-btn hr-btn-primary', '💾 保存文章');
    save.type = 'button';
    const preview = el('button', 'hr-btn', '👀 预览');
    preview.type = 'button';
    const cancel = el('button', 'hr-btn', '取消');
    cancel.type = 'button';
    acts.appendChild(save);
    acts.appendChild(preview);
    acts.appendChild(cancel);
    form.appendChild(acts);
    form.appendChild(el('p', 'hr-hint',
      '本机上传的图片 / 音频 / 视频存在浏览器里，不会自动上传到网站；点「⬇ 导出」后可生成数据文件，把媒体改成外链或放进 assets 再提交，线上才能看到。'));
    sheet.appendChild(form);

    function syncDraft() {
      draft.title = title.value.trim();
      draft.summary = sum.value.trim();
      draft.category = catSel.value;
      draft.cover = coverSel.value === 'ai' ? { type: 'ai', hue: aiHue.v } : null;
      draft.blocks = draft.blocks.filter(b => {
        if (b.type === 'p' || b.type === 'h3' || b.type === 'quote') return (b.text || '').trim() !== '';
        return !!(b.src || '').trim();
      });
    }
    save.addEventListener('click', () => {
      syncDraft();
      if (!draft.title) { msg.textContent = '标题不能为空'; return; }
      draft.updatedAt = Date.now();
      if (!saveLocalArticle(normalize(draft))) {
        msg.textContent = '保存失败：浏览器存储不可用或空间已满，媒体请改用外链';
        return;
      }
      state.cat = draft.category;
      closeOverlay();
      renderAll();
    });
    preview.addEventListener('click', () => {
      syncDraft();
      if (!draft.title) { msg.textContent = '先写个标题再预览'; return; }
      openReader(normalize(draft), () => openEditor(draft));
    });
    cancel.addEventListener('click', closeOverlay);
    title.focus();
  }

  /* ---------------- 删除 ---------------- */
  function confirmDelete(a) {
    const sheet = overlay('', false);
    const form = el('div', 'hr-form');
    form.appendChild(el('h3', null, '删除这篇文章？'));
    form.appendChild(el('p', 'hr-form-sub', '「' + (a.title || '未命名') + '」将被移除。这个操作只影响本机数据以及你之后导出的数据文件。'));
    const acts = el('div', 'hr-form-actions');
    const yes = el('button', 'hr-btn hr-btn-danger', '确认删除');
    yes.type = 'button';
    yes.addEventListener('click', () => {
      removeArticle(a.id);
      closeOverlay();
      renderAll();
    });
    const no = el('button', 'hr-btn', '再想想');
    no.type = 'button';
    no.addEventListener('click', closeOverlay);
    acts.appendChild(yes);
    acts.appendChild(no);
    form.appendChild(acts);
    sheet.appendChild(form);
  }

  /* ---------------- 导出 / 导入 ---------------- */
  function buildExport() {
    return '/* Hector评 · 由写作模式导出，覆盖本文件并提交即可发布到线上 */\n' +
      'window.HECTOR_REVIEW_DATA = ' + JSON.stringify(state.articles, null, 2) + ';\n';
  }
  function download(name, content) {
    const blob = new Blob([content], { type: 'text/javascript;charset=utf-8' });
    const u = URL.createObjectURL(blob);
    const a = el('a');
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
  function exportData() {
    const n = state.articles.reduce((sum, a) =>
      sum + (a.blocks || []).filter(b => /^(idb:|data:|blob:)/.test(b.src || '')).length, 0);
    download('hector-review-data.js', buildExport());
    showInfo('导出成功',
      '已下载 hector-review-data.js。把它覆盖仓库里的同名文件并提交，线上访客就能看到这些文章。' +
      (n ? '\n\n注意：有 ' + n + ' 个媒体是本机文件，不会随数据文件发布；线上要显示请改用外链，或把文件放进 assets 目录后再导出。' : ''));
  }
  function importFromText(txt) {
    let arr = null;
    const m = String(txt).match(/HECTOR_REVIEW_DATA\s*=\s*([\s\S]*)/);
    const body = m ? m[1].trim().replace(/;\s*$/, '') : String(txt).trim();
    try { arr = JSON.parse(body); } catch (e) { arr = null; }
    if (!Array.isArray(arr)) return -1;
    let n = 0;
    arr.forEach(a => { if (a && a.id) { saveLocalArticle(normalize(a)); n++; } });
    renderAll();
    return n;
  }
  function importData() {
    const inp = el('input');
    inp.type = 'file';
    inp.accept = '.js,.json,.txt,text/javascript,application/json,text/plain';
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const n = importFromText(String(r.result || ''));
        showInfo(n < 0 ? '导入失败' : '导入完成', n < 0
          ? '文件格式不对，请选择写作模式导出的 hector-review-data.js 或 JSON 备份。'
          : '已导入 ' + n + ' 篇文章（相同 id 会覆盖）。');
      };
      r.readAsText(f);
    });
    inp.click();
  }

  /* ---------------- 事件绑定 & 初始化 ---------------- */
  const tools = $('hrTools');
  if (tools) {
    tools.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      switch (btn.dataset.act) {
        case 'auth': openAuth(false); break;
        case 'new': openEditor(null); break;
        case 'export': exportData(); break;
        case 'import': importData(); break;
        case 'passwd': openAuth(true); break;
        case 'lock': state.unlocked = false; renderAll(); break;
      }
    });
  }
  if (!tools || !$('hrGrid')) return;   // 板块不存在时安全退出

  // 首次打开即预置默认写作密码，之后可在「🔑 改密码」里修改
  if (!hasPass()) lsSet(KEY_P, DEFAULT_PASS_HASH);

  renderAll();

  /* 控制台/测试用的小接口（不提供绕过密码的能力） */
  window.HectorReview = {
    categories: () => CATS.slice(),
    articles: () => state.articles.slice(),
    unlocked: () => state.unlocked,
    addArticle: (raw) => {
      const a = normalize(raw);
      a.id = raw && raw.id ? raw.id : uid();
      a.createdAt = (raw && raw.createdAt) || Date.now();
      a.updatedAt = (raw && raw.updatedAt) || a.createdAt;
      saveLocalArticle(a);
      renderAll();
      return a;
    },
    exportText: buildExport,
    importText: importFromText
  };
})();
