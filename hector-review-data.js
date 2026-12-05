/* ============================================================
 * Hector评 · 站点数据
 * ------------------------------------------------------------
 * CATEGORIES 定义五个子板块（hue 用于给同一张 AI 封面做色调区分）。
 * HECTOR_REVIEW_DATA 是「随站点一起发布」的文章数组，默认为空。
 * 在写作模式里点「⬇ 导出」，把下载的 js 覆盖本文件并提交，
 * 线上访客就能看到文章；本地写的内容默认只存在当前浏览器。
 * ============================================================ */
window.HECTOR_REVIEW_CATEGORIES = [
  { id: 'hban',    name: 'H瓣',            en: 'H · BAN',   icon: '🎬', desc: '书、影、音的观后感与碎碎念', hue: 275 },
  { id: 'fork',    name: 'Hector Fork',    en: 'FORK',      icon: '🍴', desc: '专辑、单曲与现场的乐评',       hue: 200 },
  { id: 'hgn',     name: 'HGN',            en: 'H · G · N', icon: '🎮', desc: '游戏评测与通关手记',       hue: 145 },
  { id: 'wrestle', name: 'Hector wrestle', en: 'WRESTLE',   icon: '🤼', desc: '摔角比赛、选手与名场面',   hue: 15  },
  { id: 'heclab',  name: 'HECLAB',          en: 'HEC · LAB', icon: '🧪', desc: '数码产品、设备与新玩具的上手体验', hue: 90 }
];

window.HECTOR_REVIEW_DATA = [];
