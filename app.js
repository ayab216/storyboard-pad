import * as db from './db.js';
import { makeZip, readZip } from './zip.js';
import { readPSD, writePSD } from './psd.js';
import { floodMask, dilate, colorToAlpha } from './imgops.js';

/* ================= 小工具 ================= */
const $ = (s, el = document) => el.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const canvasToBlob = (c, type = 'image/png', q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('图片编码失败')), type, q));
function mkCanvas(w, hgt, cls) { const c = document.createElement('canvas'); c.width = w; c.height = hgt; if (cls) c.className = cls; return c; }
const bk = (pid, uid, part) => `${pid}/${uid}/${part}`;

const SVG = inner => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON = {
  light: '<path d="M15 4l5 5L9 20H4v-5z" stroke-dasharray="3 2.4"/>',
  pencil: '<path d="M15 4l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/>',
  pen: '<path d="M7 3h10l-1 7-4 10-4-10z"/><path d="M12 10v5"/>',
  brush: '<path d="M20 3c-3 1-8 6-10 9l2.5 2.5c3-2 8-7 9-10z"/><path d="M9 13.5c-3 0-4 2-4 4s-1 2.5-2 2.5c4 1 8.5 0 8.5-4z"/>',
  tone: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  note: '<path d="M4 5h16v11H10l-6 4z"/><path d="M8 9h8M8 12h5"/>',
  eraser: '<path d="M7 20h13"/><path d="M4 15l9-9 6 6-7 8H8z"/><path d="M8.5 10.5l6 6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  pause: '<path d="M7 4v16M17 4v16" stroke-width="3.5"/>',
  prev: '<path d="M18 5L8 12l10 7z" fill="currentColor"/><path d="M6 5v14"/>',
  next: '<path d="M6 5l10 7-10 7z" fill="currentColor"/><path d="M18 5v14"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  home: '<path d="M15 5l-7 7 7 7"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  flip: '<path d="M12 3v18" stroke-dasharray="2 2.5"/><path d="M9 7L3 17h6zM15 7l6 10h-6z"/>',
  onion: '<rect x="3" y="6" width="13" height="10" rx="1.5"/><rect x="8" y="9" width="13" height="10" rx="1.5" fill="currentColor" fill-opacity=".25"/>',
  export: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  more: '<circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/>',
  marker: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M6 18l-2 2"/><path d="M11 7l6 6"/>',
  air: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="1.5 2.5"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="1 3.5" stroke-opacity=".6"/>',
  fill: '<path d="M5 11l7-7 7 7-7 7z"/><path d="M5 11h14"/><path d="M20 15s2 2.5 2 3.5a2 2 0 0 1-4 0c0-1 2-3.5 2-3.5z" fill="currentColor"/>',
  lasso: '<path d="M12 4c5 0 8 2.5 8 5.5S16 15 12 15s-8-2.5-8-5.5S7 4 12 4z" fill="currentColor" fill-opacity=".3"/><path d="M7 14c-1 2 0 4 2 4s2 2 1 3"/>',
  select: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><path d="M11 4h2M11 20h2M4 11v2M20 11v2"/>',
  picker: '<path d="M14 6l4 4"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L17 9l-2-2z" fill="currentColor"/><path d="M15 8l-9 9-2 3 3-2 9-9"/>',
  camera: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  guides: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M9 5v14M15 5v14M3 10h18M3 14h18" stroke-opacity=".55"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = name => h('span', { html: SVG(ICON[name]), style: { display: 'contents' } });
function setIcon(el, name) { el.innerHTML = SVG(ICON[name]); }

function fmtTime(ms) {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}
const fmtSec = ms => (Math.round(ms / 100) / 10) + 's';

let toastTimer;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/* ================= 弹窗 ================= */
function dialog({ title, body, buttons = [{ label: '好', value: true, primary: true }], onOpen, dismissValue = null, wide }) {
  return new Promise(res => {
    const m = $('#modal'); m.innerHTML = '';
    const close = v => { m.classList.add('hidden'); m.innerHTML = ''; m.onclick = null; res(v); };
    const box = h('div', { class: 'dialog', style: wide ? { width: 'min(560px,100%)' } : null },
      title && h('h3', null, title),
      body && (typeof body === 'string' ? h('p', null, body) : body),
      buttons.length ? h('div', { class: 'btns' }, buttons.map(b => h('button', {
        class: b.primary ? 'primary' : b.danger ? 'danger' : '',
        onclick: () => close(typeof b.value === 'function' ? b.value() : b.value),
      }, b.label))) : null);
    m.append(box); m.classList.remove('hidden');
    m.onclick = e => { if (e.target === m) close(dismissValue); };
    onOpen && onOpen(box, close);
  });
}
async function askText(title, value = '', placeholder = '') {
  const inp = h('input', { type: 'text', value, placeholder });
  return dialog({
    title, body: inp,
    buttons: [{ label: '取消', value: null }, { label: '确定', value: () => inp.value.trim(), primary: true }],
    onOpen: (box, close) => {
      inp.focus(); inp.select();
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') close(inp.value.trim()); });
    },
  });
}
const confirmBox = (title, text, okLabel = '确定', danger = false) =>
  dialog({ title, body: text, buttons: [{ label: '取消', value: false }, { label: okLabel, value: true, primary: !danger, danger }] });

let busyCancel = null;
function busy(text, onCancel) {
  $('#busyText').textContent = text; $('#busy').classList.remove('hidden');
  busyCancel = onCancel || null; $('#busyCancel').classList.toggle('hidden', !onCancel);
  return { set: t => { $('#busyText').textContent = t; }, close: () => { $('#busy').classList.add('hidden'); busyCancel = null; } };
}
$('#busyCancel').onclick = () => busyCancel && busyCancel();

function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
}
const safeName = s => (s || 'storyboard').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/^\.+/, '').trim().slice(0, 80) || 'storyboard';

/* ================= 常量与设置 ================= */
const LAYERS = [
  { key: 'reference', name: '参考' },
  { key: 'fill', name: '上色' },
  { key: 'tone', name: '明暗' },
  { key: 'pencil', name: '铅笔' },
  { key: 'ink', name: '墨线' },
  { key: 'notes', name: '标注' },
];
const LAYER_KEYS = LAYERS.map(l => l.key); // Storyboarder 的六个固定层，也是导出时的六个"并入"目标
const LAYER_NAME = Object.fromEntries(LAYERS.map(l => [l.key, l.name]));
const BLENDS = [['normal', '正常'], ['multiply', '正片叠底'], ['screen', '滤色'], ['overlay', '叠加'], ['darken', '变暗'], ['lighten', '变亮'],
  ['soft-light', '柔光'], ['hard-light', '强光'], ['color-dodge', '颜色减淡'], ['color-burn', '颜色加深'], ['difference', '差值'],
  ['hue', '色相'], ['saturation', '饱和度'], ['color', '颜色'], ['luminosity', '明度']];
const BLEND_NAME = Object.fromEntries(BLENDS);
const gco = b => (!b || b === 'normal') ? 'source-over' : b;
const SHOT_SIZES = ['大远景', '远景', '全景', '中景', '中近景', '近景', '特写', '大特写'];
const CAM_MOVES = ['固定', '推', '拉', '摇', '移', '跟', '升', '降', '变焦', '手持', '环绕'];

// kind：stroke = 普通画笔；air = 喷枪（柔边喷点）；fill = 填充桶；lasso = 套索填色；select = 选区；picker = 吸管；camera = 镜头标注
// layer：这个工具"常用"的图层，开着「选工具时自动切图层」时会跳过去
const DEFAULT_TOOLS = {
  light:  { name: '淡铅笔', kind: 'stroke', layer: 'reference', color: '#8fb8e3', size: 5,  opacity: 0.8,  min: 0.35, smooth: 0.3 },
  pencil: { name: '铅笔',   kind: 'stroke', layer: 'pencil',    color: '#2f2b28', size: 3.5, opacity: 0.85, min: 0.25, smooth: 0.3 },
  pen:    { name: '钢笔',   kind: 'stroke', layer: 'ink',       color: '#111111', size: 6,  opacity: 1,    min: 0.12, smooth: 0.5 },
  marker: { name: '马克笔', kind: 'stroke', layer: 'tone',      color: '#8a847e', size: 18, opacity: 0.5,  min: 1,    smooth: 0.3 },
  brush:  { name: '笔刷',   kind: 'stroke', layer: 'fill',      color: '#b9a48f', size: 40, opacity: 1,    min: 0.45, smooth: 0.35 },
  air:    { name: '喷枪',   kind: 'air',    layer: 'tone',      color: '#3c3a38', size: 90, opacity: 0.6,  min: 0.5,  smooth: 0.3 },
  tone:   { name: '明暗',   kind: 'stroke', layer: 'tone',      color: '#3c3a38', size: 50, opacity: 0.25, min: 0.6,  smooth: 0.35 },
  note:   { name: '标注',   kind: 'stroke', layer: 'notes',     color: '#e0453a', size: 6,  opacity: 1,    min: 0.4,  smooth: 0.4 },
  eraser: { name: '橡皮',   kind: 'stroke', layer: null,        color: '#000000', size: 40, opacity: 1,    min: 0.6,  smooth: 0.2 },
  fill:   { name: '填充',   kind: 'fill',   layer: 'fill',      color: '#b9a48f', size: 1,  opacity: 1,    min: 1,    smooth: 0 },
  lasso:  { name: '套索填色', kind: 'lasso', layer: 'fill',     color: '#b9a48f', size: 1,  opacity: 1,    min: 1,    smooth: 0 },
  select: { name: '选区',   kind: 'select', layer: null,        color: '#000000', size: 1,  opacity: 1,    min: 1,    smooth: 0 },
  picker: { name: '吸管',   kind: 'picker', layer: null,        color: '#000000', size: 1,  opacity: 1,    min: 1,    smooth: 0 },
  camera: { name: '镜头',   kind: 'camera', layer: 'notes',     color: '#e0453a', size: 5,  opacity: 1,    min: 1,    smooth: 0 },
};
const TOOL_ORDER = ['light', 'pencil', 'pen', 'marker', 'brush', 'air', 'tone', 'note', 'eraser', 'fill', 'lasso', 'select', 'picker', 'camera'];
const TOOL_KEYS = { 1: 'light', 2: 'pencil', 3: 'pen', 4: 'brush', 5: 'tone', 6: 'note', e: 'eraser', b: 'pencil', p: 'pen', m: 'marker', a: 'air', g: 'fill', l: 'lasso', s: 'select', i: 'picker', c: 'camera' };
const hasColor = id => !['eraser', 'select', 'picker'].includes(id);
const hasSize = id => ['stroke', 'air', 'camera'].includes(tools[id].kind);
const hasOpacity = id => id !== 'eraser' && !['select', 'picker'].includes(tools[id].kind);
const PALETTE = ['#111111', '#2f2b28', '#4a4643', '#6f6a65', '#9a948e', '#c4beb7', '#e6e1db', '#ffffff',
  '#8fb8e3', '#3d7cc9', '#1f4e8c', '#6dbf73', '#2f8f6a', '#f4d35e', '#f0a23b', '#e0453a',
  '#b8402f', '#d98aa0', '#9b6bd1', '#b9a48f', '#8a6a4f', '#5c4433', '#f3dfd4', '#c0603a'];
const RATIOS = [
  { label: '16:9', v: 16 / 9 }, { label: '1.85:1', v: 1.85 }, { label: '2.39:1 宽银幕', v: 2.39 },
  { label: '4:3', v: 4 / 3 }, { label: '1:1', v: 1 }, { label: '9:16 竖屏', v: 9 / 16 },
];
const DUR_CHIPS = [0.5, 1, 1.5, 2, 3, 4, 6];

const tools = (() => {
  const saved = JSON.parse(localStorage.getItem('sbpad.tools') || '{}');
  const out = {};
  for (const [id, d] of Object.entries(DEFAULT_TOOLS)) {
    const s = saved[id] || {};
    out[id] = { ...d, size: s.size ?? d.size, color: s.color ?? d.color, opacity: s.opacity ?? d.opacity };
  }
  return out;
})();
const saveTools = () => localStorage.setItem('sbpad.tools', JSON.stringify(
  Object.fromEntries(Object.entries(tools).map(([id, t]) => [id, { size: t.size, color: t.color, opacity: t.opacity }]))));
let toolId = TOOL_ORDER.includes(localStorage.getItem('sbpad.tool')) ? localStorage.getItem('sbpad.tool') : 'pencil';

let lastDrawTool = ['picker', 'select', 'eraser'].includes(toolId) ? 'pencil' : toolId; // 吸管取完色回到这个工具

const settings = Object.assign({
  fingerDraw: false, penSeen: false, eraseAll: false, onion: false, timeScale: false,
  subtitles: true, loop: false, stabilizer: 1, recent: [], swatches: [],
  autoLayer: true, fillTol: 20, fillGrow: 2, fillAll: true, selMode: 'lasso', lassoErase: false, camMode: 'arrow', xfAll: false,
  guides: { thirds: false, safe: false, center: false, scope: false },
}, JSON.parse(localStorage.getItem('sbpad.settings') || '{}'));
const saveSettings = () => localStorage.setItem('sbpad.settings', JSON.stringify(settings));

/* ================= 项目状态 ================= */
let P = null;          // 当前项目
let cur = 0;           // 当前格
let W = 1600, H = 900; // 画布像素
const layerCanvas = {}, layerCtx = {}, shadow = {}; // 按图层 id
let canvasPool = [];
let strokeCanvas, strokeCtx, previewCanvas, previewCtx, onionCanvas, onionCtx, uiCanvas, uiCtx;
let activeLayer = 'pencil';
let loadingBoard = false;
let previewDirty = false;
const dirty = new Set();
const undoStacks = new Map();
const thumbURL = new Map();
const view = { x: 0, y: 0, s: 1, flip: false };
let loadToken = 0;
let metaDirty = false;

// 画布尺寸：短边 = base 像素（Storyboarder 固定 900；16:9 + 1080 = 1920×1080）
const boardSize = (ar, base = 900) => ar >= 1 ? [Math.round(base * ar), base] : [base, Math.round(base / ar)];
const projBase = p => p.base || 900;
const SIZES = [[900, '900', '和 Storyboarder 一样'], [1080, '1080p', '推荐，16:9 时是 1920×1080'], [1440, '2K', ''], [2160, '4K', '很占内存，平板上可能会卡']];
const sizeLabel = (ar, base) => boardSize(ar, base).join('×');
const thumbSize = ar => [Math.floor(60 * ar) * 2, 120];
const dur = b => (b.duration != null && isFinite(b.duration)) ? Number(b.duration) : Number(P.defaultBoardTiming || 2000);
const defaultLayerUI = () => Object.fromEntries(LAYER_KEYS.map(k => [k, { visible: true, opacity: 1 }]));

/* ---------- 图层栈 ----------
   每一格有自己的图层栈 b.stack = [{ id, name, sb, visible, opacity, blend }]，从下到上。
   六个固定层的 id 就是 reference/fill/…（和旧版本、Storyboarder 对得上），自己新建的层 id 是 L + 随机码。
   sb = 导出 Storyboarder 时并入哪个固定层。图层像素存在 IndexedDB 的 `项目/格/图层id`。 */
const defaultStack = ui => LAYERS.map(l => ({ id: l.key, name: l.name, sb: l.key, visible: ui?.[l.key]?.visible ?? true, opacity: ui?.[l.key]?.opacity ?? 1, blend: 'normal' }));
function ensureStack(b, ui = P?.layerUI) {
  if (!Array.isArray(b.stack) || !b.stack.length) b.stack = defaultStack(ui);
  for (const L of b.stack) { L.blend ||= 'normal'; L.sb ||= 'reference'; if (L.opacity == null) L.opacity = 1; if (L.visible == null) L.visible = true; }
  return b.stack;
}
const curStack = () => P.boards[cur].stack;
const layerOf = id => curStack().find(L => L.id === id);
const layerName = id => layerOf(id)?.name || LAYER_NAME[id] || id;
function newLayerId(stack) { let id; do id = 'L' + uid5(); while (stack.some(L => L.id === id)); return id; }
// 新格子沿用当前格的图层结构（名字、顺序、透明度），内容是空的
const templateStack = stack => stack.map(L => ({ ...L }));
function pickActive(stack) {
  const home = tools[toolId]?.layer;
  if (home && stack.some(L => L.id === home)) return home;
  if (stack.some(L => L.id === 'pencil')) return 'pencil';
  return stack[stack.length - 1]?.id;
}

function uid5() {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * 36)];
  return s;
}
function newUid(boards) { let u; do u = uid5(); while (boards.some(b => b.uid === u)); return u; }
function newBoard(boards, duration, stack) {
  return { uid: newUid(boards), newShot: false, duration, dialogue: '', action: '', notes: '', layers: {}, lastEdited: Date.now(), lineMileage: 0,
    stack: stack ? templateStack(stack) : defaultStack() };
}
function shotLetter(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function computeShots(boards = P.boards) {
  let n = 0, l = 0;
  return boards.map((b, i) => { if (i === 0 || b.newShot) { n++; l = 0; } else l++; return n + shotLetter(l); });
}
function startTime(i) { let t = 0; for (let j = 0; j < i; j++) t += dur(P.boards[j]); return t; }
const totalTime = () => P.boards.reduce((s, b) => s + dur(b), 0);

/* ================= 合成预览（缩略图 + 海报帧） ================= */
// 按图层栈合成（只算显示中的层）。white=false 时背景透明
function compositeInto(c, sources, stack, w, hgt, white = true) {
  if (white) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, hgt); }
  for (const L of stack) {
    const s = sources[L.id]; if (!s || !L.visible) continue;
    c.globalAlpha = L.opacity; c.globalCompositeOperation = gco(L.blend);
    c.drawImage(s, 0, 0, w, hgt);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
async function makePreviews(sources, stack, w, hgt, ar) {
  const pc = mkCanvas(w, hgt); const c = pc.getContext('2d');
  compositeInto(c, sources, stack, w, hgt);
  const [tw, th] = thumbSize(ar);
  const tc = mkCanvas(tw, th); const tcx = tc.getContext('2d');
  tcx.imageSmoothingQuality = 'high'; tcx.drawImage(pc, 0, 0, tw, th);
  const [thumb, poster] = await Promise.all([canvasToBlob(tc, 'image/png'), canvasToBlob(pc, 'image/jpeg', 0.88)]);
  return { thumb, poster, canvas: pc };
}

function setThumb(uid, blob) {
  const old = thumbURL.get(uid); if (old) URL.revokeObjectURL(old);
  const url = URL.createObjectURL(blob); thumbURL.set(uid, url);
  const img = document.querySelector(`#strip .card[data-uid="${uid}"] img`); if (img) img.src = url;
}

/* ================= 保存 ================= */
let flushChain = Promise.resolve();
let flushTimer = null;
function setSaveState(t) { $('#saveState').textContent = t; }
function markDirty(layers) {
  layers.forEach(k => dirty.add(k));
  previewDirty = true;
  setSaveState('未保存');
  clearTimeout(flushTimer); flushTimer = setTimeout(flushBoard, 1200);
}
// 只是图层显示/透明度/混合模式/顺序变了：不用重存像素，只重做缩略图
function markPreview() { previewDirty = true; metaDirty = true; markDirty([]); }
function flushBoard() {
  clearTimeout(flushTimer);
  flushChain = flushChain.then(doFlush).catch(e => { console.error(e); toast('保存失败：' + e.message, 4000); setSaveState('保存失败'); });
  return flushChain;
}
async function doFlush() {
  if (!P) return;
  if (dirty.size || previewDirty) {
    const b = P.boards[cur]; const pid = P.id;
    const layers = [...dirty].filter(k => layerCanvas[k]); dirty.clear();
    const changed = layers.length > 0;
    previewDirty = false;
    setSaveState('保存中…');
    const puts = await Promise.all(layers.map(async k => [bk(pid, b.uid, k), await canvasToBlob(layerCanvas[k])]));
    const { thumb, poster } = await makePreviews(layerCanvas, b.stack, W, H, P.aspectRatio);
    puts.push([bk(pid, b.uid, 'thumb'), thumb], [bk(pid, b.uid, 'poster'), poster]);
    await db.putBlobs(puts);
    // 删掉的图层：把存着的像素也删了
    const gone = Object.keys(b.layers || {}).filter(id => !b.stack.some(L => L.id === id));
    if (gone.length) { gone.forEach(id => delete b.layers[id]); await db.deleteBlobs(gone.map(id => bk(pid, b.uid, id))); }
    if (changed) b.lastEdited = Date.now();
    metaDirty = true;
    setThumb(b.uid, thumb);
  }
  if (metaDirty) { metaDirty = false; P.updated = Date.now(); await db.putProject(P); }
  if (!dirty.size && !previewDirty) setSaveState('已保存');
}
let metaTimer = null;
function saveMetaSoon() { metaDirty = true; clearTimeout(metaTimer); metaTimer = setTimeout(flushBoard, 600); }

/* ================= 画布 ================= */
const stage = $('#stage');
const paper = $('#paper');

function buildPaper() {
  paper.innerHTML = '';
  paper.style.width = W + 'px'; paper.style.height = H + 'px';
  for (const k of Object.keys(layerCanvas)) { delete layerCanvas[k]; delete layerCtx[k]; delete shadow[k]; }
  canvasPool = [];
  onionCanvas = mkCanvas(W, H, 'onion'); onionCtx = onionCanvas.getContext('2d'); paper.append(onionCanvas);
  uiCanvas = mkCanvas(W, H, 'ui'); uiCtx = uiCanvas.getContext('2d'); paper.append(uiCanvas);
  strokeCanvas = mkCanvas(W, H); strokeCtx = strokeCanvas.getContext('2d'); // 不放进页面，只在内存里用
  previewCanvas = mkCanvas(W, H); previewCtx = previewCanvas.getContext('2d');
}
// 让页面里的图层画布和图层栈一致。fresh = 换格子：全部清空重来；否则保留还在的层的内容（新建/删除/排序时用）
function syncLayerCanvases(stack, fresh = false) {
  const ids = new Set(stack.map(L => L.id));
  for (const id of Object.keys(layerCanvas)) {
    if (!fresh && ids.has(id)) continue;
    canvasPool.push(layerCanvas[id]); layerCanvas[id].remove();
    delete layerCanvas[id]; delete layerCtx[id]; delete shadow[id];
  }
  for (const L of stack) {
    let c = layerCanvas[L.id];
    if (!c) {
      c = canvasPool.pop() || mkCanvas(W, H, 'layer');
      const x = c.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
      layerCanvas[L.id] = c; layerCtx[L.id] = x;
    }
    c.dataset.layer = L.id;
    paper.insertBefore(c, onionCanvas);
  }
  applyLayerUI();
}
function getShadow(k) {
  if (!shadow[k]) { const c = mkCanvas(W, H); shadow[k] = { c, ctx: c.getContext('2d') }; }
  return shadow[k];
}
function applyLayerUI() {
  for (const L of curStack()) {
    const c = layerCanvas[L.id]; if (!c) continue;
    c.style.display = L.visible ? '' : 'none';
    c.style.opacity = L.opacity;
    c.style.mixBlendMode = L.blend === 'normal' ? '' : L.blend;
  }
}
function applyView() {
  paper.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})` + (view.flip ? ` translate(${W}px,0) scale(-1,1)` : '');
  drawOverlay();
}
function fitView() {
  const r = stage.getBoundingClientRect(); const pad = 20;
  view.s = Math.max(0.05, Math.min((r.width - pad * 2) / W, (r.height - pad * 2) / H));
  view.x = (r.width - W * view.s) / 2; view.y = (r.height - H * view.s) / 2;
  applyView();
}

async function loadBoard(i) {
  const token = ++loadToken;
  loadingBoard = true;
  try {
    cur = clamp(i, 0, P.boards.length - 1);
    const b = P.boards[cur]; const stack = ensureStack(b);
    sel = null; xf = null; drag = null;
    highlightStrip();
    const blobs = await Promise.all(stack.map(L => db.getBlob(bk(P.id, b.uid, L.id))));
    const bmps = await Promise.all(blobs.map(bl => bl ? createImageBitmap(bl).catch(() => null) : null));
    if (token !== loadToken) { bmps.forEach(x => x && x.close()); return; }
    syncLayerCanvases(stack, true);
    stack.forEach((L, j) => { if (bmps[j]) { layerCtx[L.id].drawImage(bmps[j], 0, 0, W, H); bmps[j].close(); } });
    if (!stack.some(L => L.id === activeLayer)) activeLayer = pickActive(stack);
    renderPanel(); renderTools(); updateUndoButtons(); renderCtxbar();
    await renderOnion();
    drawOverlay();
    if (P.lastBoard !== cur) { P.lastBoard = cur; saveMetaSoon(); }
  } finally { if (token === loadToken) loadingBoard = false; }
}
async function gotoBoard(i) {
  if (!P || i < 0 || i >= P.boards.length) return;
  if (stroke) endStroke();
  if (xf) commitTransform();
  drag = null;
  await flushBoard();
  await loadBoard(i);
  scrollStripTo(cur);
}
async function renderOnion() {
  const show = settings.onion && cur > 0;
  onionCanvas.style.display = show ? '' : 'none';
  onionCtx.clearRect(0, 0, W, H);
  if (!show) return;
  const blob = await db.getBlob(bk(P.id, P.boards[cur - 1].uid, 'poster'));
  if (!blob) return;
  const bmp = await createImageBitmap(blob); onionCtx.drawImage(bmp, 0, 0, W, H); bmp.close();
}

/* ================= 画笔 ================= */
let stroke = null;
let sel = null;   // 选区 { path: Path2D, pts, bbox: [x0,y0,x1,y1] }
let xf = null;    // 正在变形
let drag = null;  // 套索/选框/吸管/镜头/变形 的拖动过程

function pressureWidth(e, tool) {
  let p = 1;
  if (e.pointerType === 'pen') p = Math.pow(clamp(e.pressure || 0, 0.02, 1), 0.85);
  return tool.size * (tool.min + (1 - tool.min) * p);
}
function toPaperPt(e, rect, tool) {
  let x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;
  if (view.flip) x = W - x;
  return { x, y, w: pressureWidth(e, tool) };
}
const strokeTargets = () => stroke.isEraser ? stroke.targets.map(k => layerCtx[k]) : [strokeCtx];
function grow(x, y, w) {
  const b = stroke.bbox, r = w / 2 + 2;
  if (x - r < b[0]) b[0] = x - r; if (y - r < b[1]) b[1] = y - r;
  if (x + r > b[2]) b[2] = x + r; if (y + r > b[3]) b[3] = y + r;
}

// 画在隐藏的层上时先把它打开，免得画了看不见
function ensureVisible(id) {
  const L = layerOf(id);
  if (L && !L.visible) { L.visible = true; applyLayerUI(); renderLayers(); markPreview(); toast(`已打开「${L.name}」层`); }
}
function beginStroke(e) {
  const tool = tools[toolId];
  const isEraser = toolId === 'eraser';
  let targets;
  if (isEraser) {
    targets = settings.eraseAll ? curStack().filter(L => L.visible).map(L => L.id) : [activeLayer];
  } else {
    targets = [activeLayer];
    ensureVisible(activeLayer);
  }
  targets = targets.filter(k => layerCtx[k]);
  if (!targets.length) return;
  for (const k of targets) { const s = getShadow(k); s.ctx.clearRect(0, 0, W, H); s.ctx.drawImage(layerCanvas[k], 0, 0); }
  stroke = {
    id: e.pointerId, ptype: e.pointerType, tool, isEraser, targets, layer: targets[0], events: 1, lastPressure: e.pressure || 0,
    rect: paper.getBoundingClientRect(), bbox: [Infinity, Infinity, -Infinity, -Infinity], mileage: 0, airRest: 0,
  };
  if (isEraser) {
    for (const k of targets) {
      const c = layerCtx[k]; c.save();
      if (sel) c.clip(sel.path);
      c.globalCompositeOperation = 'destination-out'; c.strokeStyle = c.fillStyle = '#000';
      c.lineCap = 'round'; c.lineJoin = 'round';
    }
  } else {
    // 笔迹先画在不显示的 strokeCanvas 上，再和落笔前的快照一起直接合成到图层里显示，
    // 画的时候和抬笔后都是同一张画布，避免两张画布显示错位导致线条"跳一下"
    strokeCtx.clearRect(0, 0, W, H);
    for (const c of [strokeCtx, previewCtx]) {
      c.strokeStyle = c.fillStyle = tool.color; c.lineCap = 'round'; c.lineJoin = 'round';
    }
  }
  const p = toPaperPt(e, stroke.rect, tool);
  stroke.sm = { ...p }; stroke.last = p; stroke.mid = null;
  if (tool.kind === 'air') dab(strokeCtx, p.x, p.y, p.w);
  else for (const ctx of strokeTargets()) { ctx.beginPath(); ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
  grow(p.x, p.y, p.w);
  schedulePreview();
}

// 喷枪：沿路径一个个盖柔边圆点，越描越浓
let airSprite = null;
function airSpriteFor(color) {
  if (airSprite?.color === color) return airSprite.c;
  const c = mkCanvas(128, 128); const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  const [r, gg, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  g.addColorStop(0, `rgba(${r},${gg},${b},0.16)`); g.addColorStop(0.5, `rgba(${r},${gg},${b},0.08)`); g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  airSprite = { color, c };
  return c;
}
function dab(ctx, x, y, w) {
  const s = airSpriteFor(stroke.tool.color);
  ctx.drawImage(s, x - w / 2, y - w / 2, w, w);
}

// 把"落笔前的图层 + 这一笔"合成回图层（只重画笔迹所在的矩形）
// 画的过程中，笔迹最后一小段（中点→笔尖）先画在 previewCanvas 上临时显示，
// 抬笔时正式画进 strokeCanvas，两者形状完全一样，所以抬笔那一下画面不会变
function compositeStroke(s, r, src = strokeCanvas) {
  const k = s.layer, ctx = layerCtx[k];
  ctx.save();
  ctx.clearRect(r.x, r.y, r.w, r.h);
  ctx.drawImage(shadow[k].c, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  if (sel) ctx.clip(sel.path);
  ctx.globalAlpha = s.tool.opacity;
  ctx.drawImage(src, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  ctx.restore();
}
let previewRaf = 0;
function schedulePreview() {
  if (!stroke || stroke.isEraser || previewRaf) return;
  previewRaf = requestAnimationFrame(() => {
    previewRaf = 0;
    const s = stroke;
    if (!s || s.isEraser) return;
    if (!s.mid || s.tool.kind === 'air') { const r = strokeRect(s); if (r) compositeStroke(s, r); return; }
    grow(s.last.x, s.last.y, s.last.w);
    const r = strokeRect(s); if (!r) return;
    previewCtx.clearRect(r.x, r.y, r.w, r.h);
    previewCtx.drawImage(strokeCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    curve(s.mid, s.last, s.last, [previewCtx]);
    compositeStroke(s, r, previewCanvas);
  });
}

function curve(a, c, b, ctxs = strokeTargets()) {
  const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y);
  if (stroke.tool.kind === 'air') {
    // 按间距盖点，间距 = 笔刷直径的 12%
    const n = Math.max(1, Math.ceil(len / 1));
    let px = a.x, py = a.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, mt = 1 - t;
      const x = mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x;
      const y = mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y;
      const w = a.w + (b.w - a.w) * t;
      stroke.airRest += Math.hypot(x - px, y - py); px = x; py = y;
      const gap = Math.max(1, w * 0.12);
      if (stroke.airRest >= gap) { stroke.airRest = 0; dab(strokeCtx, x, y, w); grow(x, y, w); }
    }
    return;
  }
  const n = Math.max(1, Math.ceil(len / 1.5));
  let px = a.x, py = a.y, pw = a.w;
  for (let i = 1; i <= n; i++) {
    const t = i / n, mt = 1 - t;
    const x = mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x;
    const y = mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y;
    const w = a.w + (b.w - a.w) * t;
    for (const ctx of ctxs) {
      ctx.lineWidth = (pw + w) / 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    }
    grow(x, y, w);
    px = x; py = y; pw = w;
  }
}

function addPoint(raw) {
  const s = stroke;
  const k = 1 - Math.min(0.88, s.tool.smooth * settings.stabilizer);
  s.sm.x += (raw.x - s.sm.x) * k; s.sm.y += (raw.y - s.sm.y) * k;
  s.sm.w += (raw.w - s.sm.w) * Math.min(1, k + 0.25);
  const p = { x: s.sm.x, y: s.sm.y, w: s.sm.w };
  const prev = s.last;
  const d = Math.hypot(p.x - prev.x, p.y - prev.y);
  if (d < 0.5) return;
  const mid = { x: (prev.x + p.x) / 2, y: (prev.y + p.y) / 2, w: (prev.w + p.w) / 2 };
  curve(s.mid || prev, prev, mid);
  s.mid = mid; s.last = p; s.mileage += d;
}

function strokeRect(s) {
  const [x0, y0, x1, y1] = s.bbox;
  if (!isFinite(x0)) return null;
  const x = clamp(Math.floor(x0), 0, W), y = clamp(Math.floor(y0), 0, H);
  const w = clamp(Math.ceil(x1), 0, W) - x, hh = clamp(Math.ceil(y1), 0, H) - y;
  return w > 0 && hh > 0 ? { x, y, w, h: hh } : null;
}

function endStroke() {
  const s = stroke; if (!s) return;
  if (s.mid) curve(s.mid, s.last, s.last);
  const r = strokeRect(s);
  if (s.isEraser) {
    for (const k of s.targets) layerCtx[k].restore();
  } else {
    cancelAnimationFrame(previewRaf); previewRaf = 0;
    const dbg = settings.debugStroke && r ? layerCtx[s.layer].getImageData(r.x, r.y, r.w, r.h) : null;
    if (r) compositeStroke(s, r);
    if (dbg) reportStrokeDiff(dbg, layerCtx[s.layer].getImageData(r.x, r.y, r.w, r.h), s);
    strokeCtx.clearRect(0, 0, W, H);
  }
  stroke = null;
  if (!r) return;
  pushUndo(s.targets.map(k => ({
    layer: k, x: r.x, y: r.y,
    before: shadow[k].ctx.getImageData(r.x, r.y, r.w, r.h),
    after: layerCtx[k].getImageData(r.x, r.y, r.w, r.h),
  })));
  const b = P.boards[cur];
  if (!s.isEraser) b.layers[s.layer] = true;
  b.lineMileage = (b.lineMileage || 0) + s.mileage;
  markDirty(s.targets);
}

// 调试：比较抬笔前屏幕上的样子和抬笔后的样子
function reportStrokeDiff(a, b, s) {
  let changed = 0;
  const cen = img => { let sa = 0, sx = 0, sy = 0; const d = img.data, w = img.width;
    for (let i = 3; i < d.length; i += 4) if (d[i]) { const p = (i - 3) / 4; sa += d[i]; sx += d[i] * (p % w); sy += d[i] * Math.floor(p / w); }
    return sa ? [sx / sa, sy / sa] : [0, 0]; };
  for (let i = 0; i < a.data.length; i++) if (Math.abs(a.data[i] - b.data[i]) > 8) changed++;
  const [ax, ay] = cen(a), [bx, by] = cen(b);
  toast(`抬笔变化 ${Math.round(changed / 4)} 像素 · 重心移动 ${(bx - ax).toFixed(2)}, ${(by - ay).toFixed(2)} · ${s.events} 个采样 · 末压感 ${s.lastPressure.toFixed(2)}`, 5000);
}

function cancelStroke() {
  const s = stroke; if (!s) return;
  if (s.isEraser) {
    for (const k of s.targets) {
      const c = layerCtx[k]; c.restore();
      c.clearRect(0, 0, W, H); c.drawImage(shadow[k].c, 0, 0);
    }
  } else {
    cancelAnimationFrame(previewRaf); previewRaf = 0;
    const c = layerCtx[s.layer];
    c.clearRect(0, 0, W, H); c.drawImage(shadow[s.layer].c, 0, 0);
    strokeCtx.clearRect(0, 0, W, H);
  }
  stroke = null;
}

/* ================= 撤销 ================= */
function stackFor(uid) { let s = undoStacks.get(uid); if (!s) { s = { u: [], r: [] }; undoStacks.set(uid, s); } return s; }
// 撤销记录有两种：像素改动 [{ layer, x, y, before, after }]，和图层结构改动 { struct, stackBefore, stackAfter, pxBefore, pxAfter }
const itemBytes = it => it.struct
  ? [...Object.values(it.pxBefore), ...Object.values(it.pxAfter)].reduce((a, d) => a + d.data.length, 0)
  : it.reduce((a, i) => a + i.before.data.length * 2, 0);
function pushUndo(items) {
  const st = stackFor(P.boards[cur].uid);
  st.u.push(items); st.r.length = 0;
  const bytes = () => st.u.reduce((s, it) => s + itemBytes(it), 0);
  while (st.u.length > 60 || (st.u.length > 1 && bytes() > 150e6)) st.u.shift();
  updateUndoButtons();
}
function applyPixels(it, which) {
  const ids = [];
  for (const i of it) if (layerCtx[i.layer]) { layerCtx[i.layer].putImageData(i[which], i.x, i.y); ids.push(i.layer); }
  markDirty(ids);
}
// 把图层栈换成 stack，并把 px 里的像素放回去
function applyStack(stack, px) {
  const b = P.boards[cur];
  b.stack = structuredClone(stack);
  syncLayerCanvases(b.stack);
  const ids = Object.keys(px).filter(id => layerCtx[id]);
  for (const id of ids) { layerCtx[id].putImageData(px[id], 0, 0); b.layers[id] = true; }
  if (!b.stack.some(L => L.id === activeLayer)) activeLayer = pickActive(b.stack);
  markDirty(ids); markPreview(); renderLayers(); renderTools();
}
// 图层结构改动：先记下改之前的栈，改完调用这个
function pushStruct(stackBefore, pxBefore = {}, pxAfter = {}) {
  pushUndo({ struct: true, stackBefore, stackAfter: structuredClone(curStack()), pxBefore, pxAfter });
}
function undo() {
  if (!P || stroke || drag) return;
  if (xf) { cancelTransform(); return; }
  const st = stackFor(P.boards[cur].uid); const it = st.u.pop();
  if (!it) { toast('没有可以撤销的了'); return; }
  if (it.struct) applyStack(it.stackBefore, it.pxBefore); else applyPixels(it, 'before');
  st.r.push(it); updateUndoButtons();
}
function redo() {
  if (!P || stroke || drag || xf) return;
  const st = stackFor(P.boards[cur].uid); const it = st.r.pop();
  if (!it) { toast('没有可以重做的了'); return; }
  if (it.struct) applyStack(it.stackAfter, it.pxAfter); else applyPixels(it, 'after');
  st.u.push(it); updateUndoButtons();
}
function updateUndoButtons() {
  if (!P) return;
  const st = stackFor(P.boards[cur].uid);
  $('#btnUndo').disabled = !st.u.length; $('#btnRedo').disabled = !st.r.length;
}
// 整层操作（清空、导入参考图）也能撤销
function wholeLayerEdit(k, fn) {
  const before = layerCtx[k].getImageData(0, 0, W, H);
  fn(layerCtx[k]);
  const after = layerCtx[k].getImageData(0, 0, W, H);
  pushUndo([{ layer: k, x: 0, y: 0, before, after }]);
  markDirty([k]);
}
// 只改一块矩形的操作（填色、套索、镜头标注……），r = [x0,y0,x1,y1]
function rectEdit(ids, r, fn) {
  const x = clamp(Math.floor(r[0]), 0, W), y = clamp(Math.floor(r[1]), 0, H);
  const w = clamp(Math.ceil(r[2]), 0, W) - x, hh = clamp(Math.ceil(r[3]), 0, H) - y;
  if (w <= 0 || hh <= 0) return false;
  const befores = ids.map(k => layerCtx[k].getImageData(x, y, w, hh));
  for (const k of ids) { const c = layerCtx[k]; c.save(); fn(c, k); c.restore(); }
  pushUndo(ids.map((k, j) => ({ layer: k, x, y, before: befores[j], after: layerCtx[k].getImageData(x, y, w, hh) })));
  const b = P.boards[cur]; ids.forEach(k => { b.layers[k] = true; });
  markDirty(ids);
  return true;
}

/* ================= 触控 / 笔 输入 ================= */
const touches = new Map();
let gesture = null;
let mousePan = null;
let spaceDown = false;

function centroid() {
  const pts = [...touches.values()];
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const d = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  return { cx, cy, d };
}
function baselineGesture() {
  const r = stage.getBoundingClientRect(); const c = centroid();
  Object.assign(gesture, { c0x: c.cx - r.left, c0y: c.cy - r.top, d0: c.d, n: touches.size, v0: { ...view }, lastC: c });
  gesture.maxN = Math.max(gesture.maxN || 0, touches.size);
}
function startGesture() { gesture = { start: performance.now(), moved: 0 }; baselineGesture(); }
function moveGesture() {
  const r = stage.getBoundingClientRect(); const c = centroid(); const g = gesture;
  g.moved += Math.hypot(c.cx - g.lastC.cx, c.cy - g.lastC.cy) + Math.abs(c.d - g.lastC.d);
  g.lastC = c;
  const s = clamp(g.v0.s * (g.n >= 2 && g.d0 > 10 ? c.d / g.d0 : 1), 0.05, 12);
  const px = (g.c0x - g.v0.x) / g.v0.s, py = (g.c0y - g.v0.y) / g.v0.s;
  view.s = s; view.x = (c.cx - r.left) - px * s; view.y = (c.cy - r.top) - py * s;
  applyView();
}

// 防手掌误触：用过笔以后，笔刚落下/刚抬起/正在悬停时碰到的触点、接触面很大的触点，都当成手掌忽略
let lastPenAt = 0;
const palms = new Set();
const penOnly = () => settings.penSeen && !settings.fingerDraw;

stage.addEventListener('pointerdown', e => {
  if (!P || loadingBoard) return;
  if (e.target.closest('#ctxbar')) return;
  const isTouch = e.pointerType === 'touch';
  if (e.pointerType === 'pen') {
    lastPenAt = performance.now();
    if (!settings.penSeen) { settings.penSeen = true; saveSettings(); }
    // 笔落下时屏幕上已有的触点都是手掌
    for (const id of touches.keys()) palms.add(id);
    touches.clear(); gesture = null;
  }
  const act = stroke || drag;
  if (isTouch && penOnly() && ((act && act.ptype !== 'touch') || performance.now() - lastPenAt < 600 || (e.width || 0) > 45)) {
    palms.add(e.pointerId); return;
  }
  if (isTouch) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (act) {
    // 手指在画时又来一根手指：转为手势
    if (isTouch && act.ptype === 'touch') { if (stroke) cancelStroke(); else cancelDrag(); startGesture(); }
    return;
  }
  if (isTouch) {
    if (gesture) { baselineGesture(); return; }
    if (touches.size >= 2) { startGesture(); return; }
    // 只用笔画画时，单根手指不做任何事（避免手掌拖动画布）；要移动/缩放请用两指
    if (penOnly()) return;
  }
  if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2 || spaceDown)) {
    mousePan = { x: e.clientX, y: e.clientY, v0: { ...view } }; stage.setPointerCapture(e.pointerId); return;
  }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'pen' && gesture) { gesture = null; touches.clear(); }
  try { stage.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ }
  const kind = tools[toolId].kind;
  if (kind === 'stroke' || kind === 'air') beginStroke(e);
  else beginDrag(e, kind);
});

stage.addEventListener('pointermove', e => {
  if (e.pointerType === 'pen') lastPenAt = performance.now(); // 包括笔悬停
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture) { moveGesture(); return; }
  }
  if (mousePan) {
    view.x = mousePan.v0.x + e.clientX - mousePan.x; view.y = mousePan.v0.y + e.clientY - mousePan.y; applyView(); return;
  }
  if (stroke && e.pointerId === stroke.id) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) {
      addPoint(toPaperPt(ev, stroke.rect, stroke.tool));
      stroke.events++; stroke.lastPressure = ev.pressure || 0;
    }
    schedulePreview();
  }
  if (drag && e.pointerId === drag.id) moveDrag(e);
});

function pointerEnd(e) {
  if (e.pointerType === 'pen') lastPenAt = performance.now();
  if (palms.delete(e.pointerId)) return;
  if (e.pointerType === 'touch') {
    touches.delete(e.pointerId);
    if (gesture) {
      if (touches.size === 0) {
        const g = gesture; gesture = null;
        if (e.type === 'pointerup' && performance.now() - g.start < 320 && g.moved < 14) {
          if (g.maxN === 2) undo(); else if (g.maxN === 3) redo();
        }
      } else baselineGesture();
    }
  }
  if (mousePan) { mousePan = null; return; }
  if (stroke && e.pointerId === stroke.id) {
    if (e.type === 'pointerup' || stroke.ptype !== 'touch') endStroke(); else cancelStroke();
  }
  if (drag && e.pointerId === drag.id) {
    if (e.type === 'pointerup' || drag.ptype !== 'touch') endDrag(e); else cancelDrag();
  }
}
stage.addEventListener('pointerup', pointerEnd);
stage.addEventListener('pointercancel', pointerEnd);
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('wheel', e => {
  if (!P) return; e.preventDefault();
  const r = stage.getBoundingClientRect();
  if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > 0 && !e.deltaX) {
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    const s = clamp(view.s * f, 0.05, 12);
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    view.x = mx - (mx - view.x) * (s / view.s); view.y = my - (my - view.y) * (s / view.s); view.s = s;
  } else { view.x -= e.deltaX; view.y -= e.deltaY; }
  applyView();
}, { passive: false });

/* ================= 填充 / 套索 / 选区 / 变形 / 吸管 / 镜头 ================= */
function paperPt(e, rect = paper.getBoundingClientRect()) {
  let x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;
  if (view.flip) x = W - x;
  return { x, y };
}
const hexRGB = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
function polyPath(pts, close = true) {
  const p = new Path2D();
  pts.forEach((q, i) => i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y));
  if (close) p.closePath();
  return p;
}
function ptsBox(pts, pad = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(W, x1 + pad), Math.min(H, y1 + pad)];
}
const polyArea = pts => Math.abs(pts.reduce((s, q, i) => { const r = pts[(i + 1) % pts.length]; return s + q.x * r.y - r.x * q.y; }, 0)) / 2;
function compositeCanvas(white = true) {
  const c = mkCanvas(W, H); compositeInto(c.getContext('2d'), layerCanvas, curStack(), W, H, white); return c;
}

function beginDrag(e, kind) {
  const rect = paper.getBoundingClientRect();
  const p = paperPt(e, rect);
  const base = { id: e.pointerId, ptype: e.pointerType, rect, kind, p0: p, p };
  if (kind === 'fill') { doFill(p); return; }
  if (kind === 'picker') {
    drag = { ...base, comp: compositeCanvas().getContext('2d').getImageData(0, 0, W, H).data };
    pickAt(p); drawOverlay(); return;
  }
  if (kind === 'lasso') { drag = { ...base, pts: [p] }; drawOverlay(); return; }
  if (kind === 'camera') { drag = base; drawOverlay(); return; }
  if (kind === 'select') {
    if (xf) {
      const hit = xfHit(p);
      if (!hit) { commitTransform(); return; }
      drag = { ...base, kind: 'xf', hit, s0: { tx: xf.tx, ty: xf.ty, sx: xf.sx, sy: xf.sy, rot: xf.rot } };
      return;
    }
    drag = { ...base, pts: [p], mode: settings.selMode }; drawOverlay();
  }
}
function moveDrag(e) {
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const ev of (evs.length ? evs : [e])) {
    const p = paperPt(ev, drag.rect); drag.p = p;
    if (drag.pts) { const l = drag.pts[drag.pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2) drag.pts.push(p); }
  }
  if (drag.kind === 'picker') pickAt(drag.p);
  if (drag.kind === 'xf') { updateXf(drag.p); return; }
  scheduleOverlay();
}
function endDrag() {
  const d = drag; drag = null;
  if (d.kind === 'picker') finishPick(d);
  else if (d.kind === 'lasso') { d.pts.push(d.p); lassoFill(d.pts); }
  else if (d.kind === 'camera') drawCam(d.p0, d.p);
  else if (d.kind === 'select') finishSelection(d);
  else if (d.kind === 'xf') renderXf();
  drawOverlay(); renderCtxbar();
}
function cancelDrag() {
  const d = drag; drag = null;
  if (d?.kind === 'xf') { Object.assign(xf, d.s0); renderXf(); }
  drawOverlay();
}

// 填充桶
function doFill(p) {
  const id = activeLayer; if (!layerCtx[id]) return;
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  ensureVisible(id);
  const ref = settings.fillAll ? compositeCanvas(false).getContext('2d').getImageData(0, 0, W, H) : layerCtx[id].getImageData(0, 0, W, H);
  const res = floodMask(ref.data, W, H, x, y, settings.fillTol);
  if (!res) return;
  const core = res.mask.slice();
  const box = dilate(res.mask, W, H, settings.fillGrow, res.bbox);
  const [x0, y0, x1, y1] = box; const bw = x1 - x0, bh = y1 - y0;
  const t = tools.fill; const [r, g, b] = hexRGB(t.color);
  // 区域本身盖在上面；扩出去的那一圈垫在已有像素下面，这样填在线稿同一层时也不会盖掉线条
  const inner = new ImageData(bw, bh), ring = new ImageData(bw, bh);
  for (let yy = 0; yy < bh; yy++) {
    const mrow = (y0 + yy) * W + x0, drow = yy * bw * 4;
    for (let xx = 0; xx < bw; xx++) {
      if (!res.mask[mrow + xx]) continue;
      const d = core[mrow + xx] ? inner.data : ring.data, i = drow + xx * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  const tIn = mkCanvas(bw, bh); tIn.getContext('2d').putImageData(inner, 0, 0);
  const tRing = mkCanvas(bw, bh); tRing.getContext('2d').putImageData(ring, 0, 0);
  rectEdit([id], box, c => {
    if (sel) c.clip(sel.path);
    c.globalAlpha = t.opacity; c.drawImage(tIn, x0, y0);
    c.globalCompositeOperation = 'destination-over'; c.drawImage(tRing, x0, y0);
  });
}

// 套索填色 / 套索擦除
function lassoFill(pts) {
  if (pts.length < 3 || polyArea(pts) < 4) return;
  const id = activeLayer; if (!layerCtx[id]) return;
  const t = tools.lasso; const path = polyPath(pts);
  if (!settings.lassoErase) ensureVisible(id);
  rectEdit([id], ptsBox(pts, 2), c => {
    if (sel) c.clip(sel.path);
    if (settings.lassoErase) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; }
    else { c.fillStyle = t.color; c.globalAlpha = t.opacity; }
    c.fill(path);
  });
}

// 吸管
function pickAt(p) {
  const x = clamp(Math.floor(p.x), 0, W - 1), y = clamp(Math.floor(p.y), 0, H - 1), i = (y * W + x) * 4;
  drag.color = toHex(drag.comp[i], drag.comp[i + 1], drag.comp[i + 2]);
}
function finishPick(d) {
  if (!d.color) return;
  const tid = lastDrawTool; tools[tid].color = d.color; saveTools();
  settings.recent = [d.color, ...settings.recent.filter(x => x !== d.color)].slice(0, 8); saveSettings();
  selectTool(tid);
  toast(`已取色 ${d.color}，回到「${tools[tid].name}」`);
}

// 镜头标注：箭头 / 直线 / 画框
function camShape(c, a, b, t, mode) {
  c.strokeStyle = c.fillStyle = t.color; c.lineWidth = t.size; c.lineCap = 'round'; c.lineJoin = 'round';
  if (mode === 'frame') {
    c.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    return;
  }
  const ang = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y);
  const head = mode === 'arrow' ? Math.min(len * 0.6, Math.max(16, t.size * 4.5)) : 0;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x - Math.cos(ang) * head * 0.7, b.y - Math.sin(ang) * head * 0.7); c.stroke();
  if (head) {
    c.beginPath(); c.moveTo(b.x, b.y);
    c.lineTo(b.x - Math.cos(ang - 0.42) * head, b.y - Math.sin(ang - 0.42) * head);
    c.lineTo(b.x - Math.cos(ang + 0.42) * head, b.y - Math.sin(ang + 0.42) * head);
    c.closePath(); c.fill();
  }
}
function drawCam(a, b) {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 4) return;
  const id = activeLayer; if (!layerCtx[id]) return;
  ensureVisible(id);
  const t = tools.camera;
  rectEdit([id], ptsBox([a, b], t.size * 6 + 4), c => { if (sel) c.clip(sel.path); c.globalAlpha = t.opacity; camShape(c, a, b, t, settings.camMode); });
}

// 选区
function finishSelection(d) {
  let pts;
  if (d.mode === 'rect') {
    const a = d.p0, b = d.p;
    pts = [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
  } else { pts = d.pts; pts.push(d.p); }
  if (pts.length < 3 || polyArea(pts) < 9) { clearSelection(); return; }
  setSelection(pts);
}
function setSelection(pts) {
  const bbox = ptsBox(pts);
  if (bbox[2] - bbox[0] < 1 || bbox[3] - bbox[1] < 1) { clearSelection(); return; }
  sel = { path: polyPath(pts), pts, bbox };
  startAnts(); renderCtxbar(); drawOverlay();
}
function clearSelection() { sel = null; renderCtxbar(); drawOverlay(); }
function selectionTargets() { return (settings.xfAll ? curStack().filter(L => L.visible).map(L => L.id) : [activeLayer]).filter(id => layerCtx[id]); }
function fillSelection() {
  if (!sel) return;
  const id = activeLayer; if (!layerCtx[id]) return;
  ensureVisible(id);
  const t = tools[lastDrawTool];
  rectEdit([id], sel.bbox, c => { c.fillStyle = t.color; c.globalAlpha = t.opacity; c.fill(sel.path); });
}
function clearSelectionPixels() {
  if (!sel) return;
  rectEdit(selectionTargets(), sel.bbox, c => { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(sel.path); });
}
function selectionToLayer() {
  if (!sel || !layerCtx[activeLayer]) return;
  const before = structuredClone(curStack());
  const src = layerOf(activeLayer);
  const nid = newLayerId(curStack());
  curStack().splice(curStack().indexOf(src) + 1, 0, { ...src, id: nid, name: src.name + ' 副本', visible: true });
  syncLayerCanvases(curStack());
  const c = layerCtx[nid]; c.save(); c.clip(sel.path); c.drawImage(layerCanvas[activeLayer], 0, 0); c.restore();
  pushStruct(before, {}, { [nid]: c.getImageData(0, 0, W, H) });
  P.boards[cur].layers[nid] = true; activeLayer = nid;
  markDirty([nid]); markPreview(); renderLayers(); renderTools();
  toast('已复制到新图层');
}

// 变形：选区里的像素浮起来，可以移动、缩放、旋转、翻转
function startTransform() {
  if (!sel) return;
  const ids = selectionTargets(); if (!ids.length) return;
  const [x0, y0, x1, y1] = [Math.floor(sel.bbox[0]), Math.floor(sel.bbox[1]), Math.ceil(sel.bbox[2]), Math.ceil(sel.bbox[3])];
  const bw = x1 - x0, bh = y1 - y0; if (bw < 1 || bh < 1) return;
  const m = mkCanvas(bw, bh); const mc = m.getContext('2d'); mc.translate(-x0, -y0); mc.fill(sel.path);
  const items = ids.map(id => {
    const before = layerCtx[id].getImageData(0, 0, W, H);
    const fl = mkCanvas(bw, bh); const fc = fl.getContext('2d');
    fc.drawImage(layerCanvas[id], x0, y0, bw, bh, 0, 0, bw, bh);
    fc.globalCompositeOperation = 'destination-in'; fc.drawImage(m, 0, 0);
    const base = mkCanvas(W, H); const bc = base.getContext('2d');
    bc.drawImage(layerCanvas[id], 0, 0);
    bc.globalCompositeOperation = 'destination-out'; bc.drawImage(m, x0, y0);
    return { id, before, fl, base };
  });
  xf = { items, x0, y0, bw, bh, cx: x0 + bw / 2, cy: y0 + bh / 2, tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
  renderXf(); renderCtxbar(); startAnts();
}
let xfRaf = 0;
function renderXf() {
  cancelAnimationFrame(xfRaf); xfRaf = 0;
  if (!xf) return;
  for (const it of xf.items) {
    const c = layerCtx[it.id]; if (!c) continue;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.drawImage(it.base, 0, 0);
    c.translate(xf.cx + xf.tx, xf.cy + xf.ty); c.rotate(xf.rot); c.scale(xf.sx, xf.sy);
    c.imageSmoothingQuality = 'high'; c.drawImage(it.fl, -xf.bw / 2, -xf.bh / 2);
    c.restore();
  }
  drawOverlay();
}
const scheduleXf = () => { if (!xfRaf) xfRaf = requestAnimationFrame(() => { xfRaf = 0; renderXf(); }); };
function xfToPaper(lx, ly, s = xf) {
  const cx = xf.cx + s.tx, cy = xf.cy + s.ty, cs = Math.cos(s.rot), sn = Math.sin(s.rot);
  const x = lx * s.sx, y = ly * s.sy;
  return { x: cx + x * cs - y * sn, y: cy + x * sn + y * cs };
}
const unrotate = (dx, dy, rot) => ({ x: dx * Math.cos(rot) + dy * Math.sin(rot), y: -dx * Math.sin(rot) + dy * Math.cos(rot) });
function xfHandles() {
  const hw = xf.bw / 2, hh = xf.bh / 2, px = 1 / view.s;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => xfToPaper(x, y));
  const edges = [[0, -hh, 'y'], [hw, 0, 'x'], [0, hh, 'y'], [-hw, 0, 'x']].map(([x, y, axis]) => ({ ...xfToPaper(x, y), axis }));
  const top = xfToPaper(0, -hh);
  const up = { x: Math.sin(xf.rot) * Math.sign(xf.sy || 1), y: -Math.cos(xf.rot) * Math.sign(xf.sy || 1) };
  const rot = { x: top.x + up.x * 38 * px, y: top.y + up.y * 38 * px };
  return { corners, edges, top, rot };
}
function xfHit(p) {
  const r = 24 / view.s, near = q => Math.hypot(p.x - q.x, p.y - q.y) <= r;
  const hd = xfHandles();
  if (near(hd.rot)) return { op: 'rot' };
  if (hd.corners.some(near)) return { op: 'corner' };
  const e = hd.edges.find(near); if (e) return { op: 'edge', axis: e.axis };
  const l = unrotate(p.x - (xf.cx + xf.tx), p.y - (xf.cy + xf.ty), xf.rot);
  if (Math.abs(l.x) <= Math.abs(xf.bw / 2 * xf.sx) + r / 2 && Math.abs(l.y) <= Math.abs(xf.bh / 2 * xf.sy) + r / 2) return { op: 'move' };
  return null;
}
function updateXf(p) {
  const d = drag, s0 = d.s0, C = { x: xf.cx + s0.tx, y: xf.cy + s0.ty };
  const op = d.hit.op;
  if (op === 'move') { xf.tx = s0.tx + p.x - d.p0.x; xf.ty = s0.ty + p.y - d.p0.y; }
  else if (op === 'rot') {
    let r = s0.rot + Math.atan2(p.y - C.y, p.x - C.x) - Math.atan2(d.p0.y - C.y, d.p0.x - C.x);
    const step = Math.PI / 12, snapped = Math.round(r / step) * step;
    if (Math.abs(r - snapped) < 0.035) r = snapped; // 靠近 15° 的整数倍时吸附
    xf.rot = r;
  } else if (op === 'corner') {
    const k = Math.hypot(p.x - C.x, p.y - C.y) / Math.max(1e-3, Math.hypot(d.p0.x - C.x, d.p0.y - C.y));
    xf.sx = s0.sx * k; xf.sy = s0.sy * k;
  } else if (op === 'edge') {
    const l0 = unrotate(d.p0.x - C.x, d.p0.y - C.y, s0.rot), l1 = unrotate(p.x - C.x, p.y - C.y, s0.rot);
    if (d.hit.axis === 'x' && Math.abs(l0.x) > 1) xf.sx = s0.sx * l1.x / l0.x;
    if (d.hit.axis === 'y' && Math.abs(l0.y) > 1) xf.sy = s0.sy * l1.y / l0.y;
  }
  scheduleXf();
}
function commitTransform() {
  if (!xf) return;
  renderXf();
  const t = xf; xf = null;
  const moved = t.tx || t.ty || t.sx !== 1 || t.sy !== 1 || t.rot;
  if (moved) {
    pushUndo(t.items.filter(it => layerCtx[it.id]).map(it => ({ layer: it.id, x: 0, y: 0, before: it.before, after: layerCtx[it.id].getImageData(0, 0, W, H) })));
    const b = P.boards[cur]; t.items.forEach(it => { b.layers[it.id] = true; });
    markDirty(t.items.map(it => it.id));
    // 选区跟着走
    xf = t; const pts = sel ? sel.pts.map(q => xfToPaper(q.x - t.cx, q.y - t.cy)) : null; xf = null;
    if (pts) setSelection(pts);
  }
  renderCtxbar(); drawOverlay();
}
function cancelTransform() {
  if (!xf) return;
  cancelAnimationFrame(xfRaf); xfRaf = 0;
  for (const it of xf.items) if (layerCtx[it.id]) layerCtx[it.id].putImageData(it.before, 0, 0);
  xf = null; renderCtxbar(); drawOverlay();
}

/* ---------- 覆盖层：参考线、选区蚂蚁线、拖动预览、变形框 ---------- */
let overlayRaf = 0, antsTimer = 0, antsOff = 0;
const scheduleOverlay = () => { if (!overlayRaf) overlayRaf = requestAnimationFrame(() => { overlayRaf = 0; drawOverlay(); }); };
function startAnts() {
  if (antsTimer) return;
  antsTimer = setInterval(() => {
    if (!sel && !xf) { clearInterval(antsTimer); antsTimer = 0; drawOverlay(); return; }
    antsOff = (antsOff + 1) % 1000; drawOverlay();
  }, 140);
}
function ants(c, path, px) {
  c.save(); c.lineWidth = 1.4 * px;
  c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.95)'; c.stroke(path);
  c.setLineDash([5 * px, 4 * px]); c.lineDashOffset = -antsOff * px; c.strokeStyle = '#222'; c.stroke(path);
  c.restore();
}
function drawGuides(c, px) {
  const g = settings.guides || {};
  c.save(); c.lineWidth = 1.2 * px;
  if (g.scope) {
    c.fillStyle = 'rgba(20,16,12,.32)';
    const target = W / H < 2.3 ? 2.39 : 16 / 9;
    if (W / H < target) { const hh = W / target, m = (H - hh) / 2; c.fillRect(0, 0, W, m); c.fillRect(0, H - m, W, m); }
    else { const ww = H * target, m = (W - ww) / 2; c.fillRect(0, 0, m, H); c.fillRect(W - m, 0, m, H); }
  }
  if (g.thirds) {
    c.strokeStyle = 'rgba(61,124,201,.6)'; c.beginPath();
    for (const f of [1 / 3, 2 / 3]) { c.moveTo(W * f, 0); c.lineTo(W * f, H); c.moveTo(0, H * f); c.lineTo(W, H * f); }
    c.stroke();
  }
  if (g.safe) {
    c.strokeStyle = 'rgba(224,69,58,.6)'; c.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9);
    c.setLineDash([8 * px, 6 * px]); c.strokeRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8); c.setLineDash([]);
  }
  if (g.center) {
    const s = Math.min(W, H) * 0.04; c.strokeStyle = 'rgba(224,69,58,.75)'; c.beginPath();
    c.moveTo(W / 2 - s, H / 2); c.lineTo(W / 2 + s, H / 2); c.moveTo(W / 2, H / 2 - s); c.lineTo(W / 2, H / 2 + s); c.stroke();
  }
  c.restore();
}
function drawOverlay() {
  if (!uiCtx || !P) return;
  const c = uiCtx, px = 1 / view.s;
  c.clearRect(0, 0, W, H);
  drawGuides(c, px);
  if (sel && !xf) ants(c, sel.path, px);
  const d = drag;
  if (d && d.pts && (d.kind === 'lasso' || d.mode === 'lasso')) {
    const path = polyPath([...d.pts, d.p], d.kind === 'lasso');
    if (d.kind === 'lasso' && !settings.lassoErase) { c.save(); c.globalAlpha = 0.35; c.fillStyle = tools.lasso.color; c.fill(path); c.restore(); }
    ants(c, path, px);
  } else if (d && d.kind === 'select' && d.mode === 'rect') {
    const r = new Path2D(); r.rect(Math.min(d.p0.x, d.p.x), Math.min(d.p0.y, d.p.y), Math.abs(d.p.x - d.p0.x), Math.abs(d.p.y - d.p0.y)); ants(c, r, px);
  } else if (d && d.kind === 'camera') {
    c.save(); c.globalAlpha = 0.85; camShape(c, d.p0, d.p, tools.camera, settings.camMode); c.restore();
  } else if (d && d.kind === 'picker' && d.color) {
    c.save(); c.beginPath(); c.arc(d.p.x, d.p.y - 46 * px, 26 * px, 0, Math.PI * 2);
    c.fillStyle = d.color; c.fill(); c.lineWidth = 4 * px; c.strokeStyle = '#fff'; c.stroke();
    c.lineWidth = 1 * px; c.strokeStyle = 'rgba(0,0,0,.4)'; c.stroke(); c.restore();
  }
  if (xf) {
    const hd = xfHandles();
    c.save(); c.lineWidth = 1.5 * px; c.strokeStyle = '#c0603a';
    c.beginPath(); hd.corners.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(hd.top.x, hd.top.y); c.lineTo(hd.rot.x, hd.rot.y); c.stroke();
    c.fillStyle = '#fff';
    for (const q of [...hd.corners, ...hd.edges]) { c.beginPath(); c.rect(q.x - 6 * px, q.y - 6 * px, 12 * px, 12 * px); c.fill(); c.stroke(); }
    c.beginPath(); c.arc(hd.rot.x, hd.rot.y, 8 * px, 0, Math.PI * 2); c.fillStyle = '#c0603a'; c.fill();
    c.restore();
  }
}

/* ---------- 画布上方的工具条（随工具变化） ---------- */
function renderCtxbar() {
  const bar = $('#ctxbar'); if (!bar || !P) return;
  bar.innerHTML = '';
  const kind = tools[toolId].kind;
  const btn = (label, fn, cls = '') => h('button', { class: 'small ' + cls, onclick: fn }, label);
  const hint = t => h('span', { class: 'hint' }, t);
  const seg = (opts, val, set) => h('div', { class: 'seg' }, opts.map(([v, label]) => h('button', {
    class: 'small' + (v === val ? ' on' : ''), onclick: () => { set(v); saveSettings(); renderCtxbar(); drawOverlay(); },
  }, label)));
  const items = [];
  if (xf) {
    items.push(hint('拖中间移动 · 拖角缩放 · 拖边拉伸 · 拖圆点旋转'),
      btn('水平翻转', () => { xf.sx *= -1; renderXf(); }), btn('垂直翻转', () => { xf.sy *= -1; renderXf(); }),
      btn('取消', cancelTransform), btn('完成', commitTransform, 'primary'));
  } else if (kind === 'select') {
    items.push(seg([['lasso', '套索'], ['rect', '矩形']], settings.selMode, v => { settings.selMode = v; }));
    if (sel) {
      items.push(h('span', { class: 'sep' }),
        btn('变形', startTransform, 'primary'),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: settings.xfAll, onchange: e => { settings.xfAll = e.target.checked; saveSettings(); } }), '所有显示的层'),
        h('button', { class: 'small', onclick: fillSelection }, h('i', { class: 'dot', style: { background: tools[lastDrawTool].color } }), '填色'),
        btn('清除', clearSelectionPixels), btn('复制为新图层', selectionToLayer), btn('取消选区', clearSelection));
    } else items.push(hint('圈出一块，然后移动、缩放、旋转，或者填色'));
  } else if (kind === 'lasso') {
    items.push(seg([[false, '填色'], [true, '擦除']], !!settings.lassoErase, v => { settings.lassoErase = v; }), hint('圈一圈，松手就填满（画在当前选中的层）'));
  } else if (kind === 'fill') {
    const tolLabel = h('b', null, settings.fillTol);
    items.push(h('label', { class: 'rng' }, '容差', h('input', { type: 'range', min: 0, max: 80, value: settings.fillTol, oninput: e => { settings.fillTol = +e.target.value; tolLabel.textContent = e.target.value; saveSettings(); } }), tolLabel),
      seg([[true, '按所有层的线'], [false, '只看当前层']], !!settings.fillAll, v => { settings.fillAll = v; }),
      h('span', { class: 'lbl' }, '扩边'), seg([[0, '0'], [1, '1'], [2, '2'], [3, '3']], settings.fillGrow, v => { settings.fillGrow = v; }));
  } else if (kind === 'camera') {
    items.push(seg([['arrow', '箭头'], ['line', '直线'], ['frame', '画框']], settings.camMode, v => { settings.camMode = v; }), hint('拖动画出镜头运动 / 结束画框'));
  } else if (kind === 'picker') {
    items.push(hint(`点画面取色，松手后回到「${tools[lastDrawTool].name}」`));
  }
  if (!xf && sel && kind !== 'select') items.push(hint('只在选区里画'), btn('取消选区', clearSelection));
  bar.append(...items);
  bar.classList.toggle('hidden', !items.length);
}

/* ================= 工具栏 ================= */
function selectTool(id) {
  if (xf && id !== 'select') commitTransform();
  toolId = id; localStorage.setItem('sbpad.tool', id);
  if (hasColor(id) && id !== 'picker') lastDrawTool = id;
  // 自动切到工具常用的层；但如果正选着自己建的层，就留在那里
  const home = tools[id].layer;
  if (P && settings.autoLayer && home && layerOf(home) && LAYER_KEYS.includes(activeLayer)) activeLayer = home;
  renderTools(); renderLayers(); renderCtxbar(); drawOverlay();
}
const sizeFromSlider = v => Math.round(0.5 * Math.pow(400, v / 100) * 10) / 10;
const sliderFromSize = s => Math.round(Math.log(s / 0.5) / Math.log(400) * 100);

function renderTools() {
  const el = $('#tools'); el.innerHTML = '';
  const grid = h('div', { class: 'tool-grid' });
  for (const id of TOOL_ORDER) {
    const t = tools[id];
    grid.append(h('button', { class: 'tool' + (id === toolId ? ' on' : ''), title: t.name, onclick: () => selectTool(id) },
      icon(id), h('span', null, t.name)));
  }
  el.append(grid);
  const t = tools[toolId];
  if (P) el.append(h('div', { class: 'cur-layer', title: '现在画在这个图层上（在右边图层面板里切换）' }, '画在', h('b', null, layerName(activeLayer))));
  if (toolId === 'eraser') {
    el.append(h('button', {
      class: 'erase-mode' + (settings.eraseAll ? ' on' : ''),
      title: '切换：只擦当前层 / 擦所有可见层',
      onclick: () => { settings.eraseAll = !settings.eraseAll; saveSettings(); renderTools(); },
    }, settings.eraseAll ? '擦：全部层' : '擦：当前层'));
  } else if (hasColor(toolId)) {
    el.append(h('button', { class: 'swatch-btn', title: '颜色', style: { background: t.color }, onclick: openColor }));
  }
  if (!hasSize(toolId) && !hasOpacity(toolId)) return;
  const sizeLabel = h('b', null, String(t.size));
  const opLabel = h('b', null, Math.round(t.opacity * 100) + '%');
  el.append(h('div', { class: 'sliders' },
    hasSize(toolId) ? h('div', { class: 'vslider' }, sizeLabel,
      h('input', { type: 'range', min: 0, max: 100, value: sliderFromSize(t.size), oninput: e => { t.size = sizeFromSlider(+e.target.value); sizeLabel.textContent = t.size; saveTools(); } }),
      '大小') : null,
    hasOpacity(toolId) ? h('div', { class: 'vslider' }, opLabel,
      h('input', { type: 'range', min: 5, max: 100, value: Math.round(t.opacity * 100), oninput: e => { t.opacity = +e.target.value / 100; opLabel.textContent = e.target.value + '%'; saveTools(); } }),
      '浓度') : null));
}

function openColor() {
  const t = tools[toolId];
  const pick = (c, close) => {
    t.color = c.toLowerCase(); saveTools();
    settings.recent = [t.color, ...settings.recent.filter(x => x !== t.color)].slice(0, 8); saveSettings();
    renderTools(); renderCtxbar(); close && close();
  };
  const grid = (list, close, removable) => h('div', { class: 'palette' }, list.map(c => h('button', {
    class: c.toLowerCase() === t.color.toLowerCase() ? 'on' : '', style: { background: c }, title: removable ? '点选；长按删除' : c,
    onclick: () => pick(c, close),
    oncontextmenu: removable ? e => { e.preventDefault(); settings.swatches = settings.swatches.filter(x => x !== c); saveSettings(); close(); openColor(); } : null,
  })));
  dialog({
    title: `${t.name}的颜色`, buttons: [],
    body: h('div'),
    onOpen: (box, close) => {
      const body = box.querySelector('div');
      body.append(grid(PALETTE, close));
      if (settings.swatches.length) body.append(h('div', { class: 'label', style: { margin: '14px 0 6px' } }, '我的色板（长按删除）'), grid(settings.swatches, close, true));
      if (settings.recent.length) body.append(h('div', { class: 'label', style: { margin: '14px 0 6px' } }, '最近用过'), grid(settings.recent, close));
      const inp = h('input', { type: 'color', value: t.color });
      const hex = h('input', { type: 'text', value: t.color, class: 'hex', maxlength: 7, oninput: e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) inp.value = e.target.value; } });
      inp.addEventListener('input', () => { hex.value = inp.value; });
      body.append(h('div', { class: 'color-custom' }, inp, hex, h('div', { class: 'spacer' }),
        h('button', { title: '从画面上取色', onclick: () => { close(); selectTool('picker'); } }, icon('picker')),
        h('button', { title: '存进我的色板', onclick: () => { const c = inp.value.toLowerCase(); settings.swatches = [...settings.swatches.filter(x => x !== c), c].slice(-24); saveSettings(); close(); openColor(); } }, '＋色板'),
        h('button', { class: 'primary', onclick: () => pick(inp.value, close) }, '用这个')));
    },
  });
}

/* ================= 右侧面板 ================= */
function renderPanel() {
  if (!P) return;
  const b = P.boards[cur]; const shots = computeShots();
  $('#bTitle').textContent = `第 ${cur + 1} 格 · 镜头 ${shots[cur]}`;
  $('#bStart').textContent = `从 ${fmtTime(startTime(cur))} 开始 · 共 ${fmtTime(totalTime())}`;
  $('#bNewShot').checked = cur === 0 || !!b.newShot; $('#bNewShot').disabled = cur === 0;
  const sec = dur(b) / 1000;
  if (document.activeElement !== $('#bDur')) $('#bDur').value = +sec.toFixed(2);
  $('#bFrames').textContent = `${Math.round(sec * P.fps)} 帧（${P.fps} fps）`;
  const chips = $('#bDurChips'); chips.innerHTML = '';
  for (const c of DUR_CHIPS) chips.append(h('button', { class: Math.abs(c - sec) < 0.001 ? 'on' : '', onclick: () => setDuration(c * 1000) }, c + 's'));
  for (const [id, f] of [['#bDialogue', 'dialogue'], ['#bAction', 'action'], ['#bNotes', 'notes']]) {
    if (document.activeElement !== $(id)) $(id).value = b[f] || '';
  }
  for (const [id, f, list] of [['#bShotSize', 'shotSize', SHOT_SIZES], ['#bCamMove', 'camMove', CAM_MOVES]]) {
    const s = $(id);
    if (!s.options.length) s.append(h('option', { value: '' }, '—'), ...list.map(v => h('option', { value: v }, v)));
    s.value = b[f] || '';
  }
  renderLayers();
}
for (const [id, f] of [['#bShotSize', 'shotSize'], ['#bCamMove', 'camMove']]) {
  $(id).addEventListener('change', e => { P.boards[cur][f] = e.target.value; saveMetaSoon(); renderStrip(); });
}
function setDuration(ms) {
  const b = P.boards[cur];
  b.duration = Math.round(clamp(ms, 50, 600000));
  saveMetaSoon(); renderPanel(); renderStrip();
}
$('#bDur').addEventListener('change', e => { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) setDuration(v * 1000); else renderPanel(); });
$('#bDurMinus').onclick = () => setDuration(Math.max(100, dur(P.boards[cur]) - 250));
$('#bDurPlus').onclick = () => setDuration(dur(P.boards[cur]) + 250);
$('#bNewShot').addEventListener('change', e => { P.boards[cur].newShot = e.target.checked; saveMetaSoon(); renderPanel(); renderStrip(); });
for (const [id, f] of [['#bDialogue', 'dialogue'], ['#bAction', 'action'], ['#bNotes', 'notes']]) {
  $(id).addEventListener('input', e => { P.boards[cur][f] = e.target.value; saveMetaSoon(); });
}

function setActiveLayer(id) {
  if (xf) commitTransform();
  activeLayer = id; renderLayers(); renderTools();
}
function renderLayers() {
  if (!P) return;
  const el = $('#layers'); el.innerHTML = '';
  for (const L of [...curStack()].reverse()) {
    const op = h('span', { class: 'op' }, Math.round(L.opacity * 100) + '%');
    const eye = h('button', { class: 'icon-btn', title: L.visible ? '隐藏' : '显示', onclick: () => { L.visible = !L.visible; applyLayerUI(); renderLayers(); markPreview(); } });
    setIcon(eye, L.visible ? 'eye' : 'eyeOff');
    const more = h('button', { class: 'icon-btn', title: '图层选项', onclick: () => layerMenu(L.id) }); setIcon(more, 'more');
    const tags = [];
    if (L.blend !== 'normal') tags.push(BLEND_NAME[L.blend] || L.blend);
    if (L.id !== L.sb) tags.push('→' + LAYER_NAME[L.sb]);
    el.append(h('div', { class: 'layer' + (L.id === activeLayer ? ' active' : '') + (L.visible ? '' : ' off') },
      eye,
      h('div', { class: 'lmain', onclick: () => setActiveLayer(L.id), ondblclick: () => renameLayer(L.id) },
        h('span', { class: 'lname' }, L.name),
        tags.length ? h('span', { class: 'ltag', title: '→ 后面是导出到 Storyboarder 时并入的层' }, tags.join(' · ')) : null),
      h('input', { type: 'range', min: 0, max: 100, value: Math.round(L.opacity * 100), oninput: e => {
        L.opacity = +e.target.value / 100; op.textContent = e.target.value + '%'; applyLayerUI();
      }, onchange: () => markPreview() }),
      op, more));
  }
}

async function addLayer() {
  if (xf) commitTransform();
  const stack = curStack(); const before = structuredClone(stack);
  const cur0 = layerOf(activeLayer);
  const at = cur0 ? stack.indexOf(cur0) + 1 : stack.length;
  const n = stack.filter(L => /^图层 \d+$/.test(L.name)).length + 1;
  const L = { id: newLayerId(stack), name: `图层 ${n}`, sb: cur0?.sb || 'pencil', visible: true, opacity: 1, blend: 'normal' };
  stack.splice(at, 0, L);
  syncLayerCanvases(stack);
  pushStruct(before);
  activeLayer = L.id;
  markPreview(); renderLayers(); renderTools();
}
async function renameLayer(id) {
  const L = layerOf(id); if (!L) return;
  const n = await askText('图层名字', L.name); if (!n) return;
  L.name = n; saveMetaSoon(); renderLayers(); renderTools();
}
function moveLayer(id, d) {
  const stack = curStack(); const i = stack.findIndex(L => L.id === id); const j = i + d;
  if (i < 0 || j < 0 || j >= stack.length) return;
  const before = structuredClone(stack);
  [stack[i], stack[j]] = [stack[j], stack[i]];
  syncLayerCanvases(stack); pushStruct(before); markPreview(); renderLayers();
}
function duplicateLayer(id) {
  const stack = curStack(); const src = layerOf(id); if (!src) return;
  const before = structuredClone(stack);
  const nid = newLayerId(stack);
  stack.splice(stack.indexOf(src) + 1, 0, { ...src, id: nid, name: src.name + ' 副本' });
  syncLayerCanvases(stack);
  layerCtx[nid].drawImage(layerCanvas[id], 0, 0);
  pushStruct(before, {}, { [nid]: layerCtx[nid].getImageData(0, 0, W, H) });
  P.boards[cur].layers[nid] = true; activeLayer = nid;
  markDirty([nid]); renderLayers(); renderTools();
}
function mergeDown(id) {
  const stack = curStack(); const i = stack.findIndex(L => L.id === id);
  if (i <= 0) { toast('最下面的层没法再往下合并'); return; }
  const up = stack[i], lo = stack[i - 1];
  const before = structuredClone(stack);
  const pxBefore = { [up.id]: layerCtx[up.id].getImageData(0, 0, W, H), [lo.id]: layerCtx[lo.id].getImageData(0, 0, W, H) };
  // 下面那层自己的透明度先烧进像素，再把上层按它的透明度/混合模式叠上去
  const tmp = mkCanvas(W, H); const t = tmp.getContext('2d');
  t.globalAlpha = lo.opacity; t.drawImage(layerCanvas[lo.id], 0, 0);
  t.globalAlpha = up.visible ? up.opacity : 0; t.globalCompositeOperation = gco(up.blend); t.drawImage(layerCanvas[up.id], 0, 0);
  const lc = layerCtx[lo.id]; lc.clearRect(0, 0, W, H); lc.drawImage(tmp, 0, 0);
  lo.opacity = 1;
  stack.splice(i, 1);
  syncLayerCanvases(stack);
  pushStruct(before, pxBefore, { [lo.id]: lc.getImageData(0, 0, W, H) });
  P.boards[cur].layers[lo.id] = true;
  if (activeLayer === up.id) activeLayer = lo.id;
  markDirty([lo.id]); markPreview(); renderLayers(); renderTools();
}
async function deleteLayer(id) {
  const stack = curStack();
  if (stack.length <= 1) { toast('至少要留一个图层'); return; }
  const L = layerOf(id); if (!L) return;
  const before = structuredClone(stack);
  const px = P.boards[cur].layers[id] ? { [id]: layerCtx[id].getImageData(0, 0, W, H) } : {};
  stack.splice(stack.indexOf(L), 1);
  syncLayerCanvases(stack);
  pushStruct(before, px, {});
  if (activeLayer === id) activeLayer = pickActive(stack);
  markPreview(); renderLayers(); renderTools();
  toast(`已删除「${L.name}」，可以撤销`);
}
async function clearLayer(k) {
  if (!(await confirmBox('清空图层', `清空这一格的「${layerName(k)}」层？可以撤销。`, '清空'))) return;
  wholeLayerEdit(k, ctx => ctx.clearRect(0, 0, W, H));
}
async function colorToAlphaDialog(id) {
  const L = layerOf(id); if (!L) return;
  let color = '#ffffff', mode = 'smart', tol = 20;
  const chips = h('div', { class: 'opt-row' });
  const custom = h('input', { type: 'color', value: '#ffffff' });
  const drawChips = () => {
    chips.innerHTML = '';
    for (const [c, label] of [['#ffffff', '白色'], ['#000000', '黑色']]) chips.append(h('button', { class: color === c ? 'on' : '', onclick: () => { color = c; drawChips(); } }, label));
    chips.append(h('label', { class: 'cpick' + (!['#ffffff', '#000000'].includes(color) ? ' on' : '') }, custom, '其他颜色'));
  };
  custom.addEventListener('input', () => { color = custom.value.toLowerCase(); drawChips(); });
  drawChips();
  const tolRow = h('div', { class: 'field' }, h('div', { class: 'label' }, '容差（越大删得越多）'),
    h('input', { type: 'range', min: 0, max: 80, value: tol, style: { width: '100%' }, oninput: e => { tol = +e.target.value; } }));
  const modeRow = h('div', { class: 'opt-row' });
  const drawMode = () => {
    modeRow.innerHTML = '';
    for (const [m, label] of [['smart', '智能去底'], ['exact', '只删相近颜色']]) modeRow.append(h('button', { class: mode === m ? 'on' : '', onclick: () => { mode = m; drawMode(); tolRow.classList.toggle('hidden', m !== 'exact'); } }, label));
  };
  drawMode(); tolRow.classList.add('hidden');
  const ok = await dialog({
    title: `颜色转透明 ·「${L.name}」`,
    body: h('div', null,
      h('p', null, sel ? '只处理选区里的部分。' : '把这一层里的某种颜色变成透明。扫描的线稿、白底参考图，用「智能去底」去掉白色，线条边缘会保持干净。'),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '要变透明的颜色'), chips),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '方式'), modeRow),
      tolRow),
    buttons: [{ label: '取消', value: false }, { label: '转换', value: true, primary: true }],
  });
  if (!ok) return;
  let keep = null;
  if (sel) {
    const m = mkCanvas(W, H); const mc = m.getContext('2d'); mc.fill(sel.path);
    const md = mc.getImageData(0, 0, W, H).data; keep = p => md[p * 4 + 3] > 127;
  }
  wholeLayerEdit(id, ctx => { const img = ctx.getImageData(0, 0, W, H); colorToAlpha(img, hexRGB(color), mode, tol, keep); ctx.putImageData(img, 0, 0); });
  toast('已转换，可以撤销');
}
async function layerMenu(id) {
  const L = layerOf(id); if (!L) return;
  const stack = curStack(); const i = stack.indexOf(L);
  const blendSel = h('select', { onchange: e => { L.blend = e.target.value; applyLayerUI(); renderLayers(); markPreview(); } },
    BLENDS.map(([v, n]) => h('option', { value: v, selected: L.blend === v }, n)));
  const sbSel = h('select', { onchange: e => { L.sb = e.target.value; saveMetaSoon(); renderLayers(); } },
    LAYERS.map(l => h('option', { value: l.key, selected: L.sb === l.key }, l.name)));
  const v = await dialog({
    title: L.name, buttons: [{ label: '关闭', value: null }],
    body: h('div', null,
      h('div', { class: 'set-row' }, h('div', null, '混合模式'), blendSel),
      h('div', { class: 'set-row' }, h('div', null, '导出到 Storyboarder 时并入', h('small', null, 'Storyboarder 只有六个固定层；自建的层会合并进这里。同时会附带一份分层 PSD，图层不会丢')), sbSel),
      h('div', { class: 'menu', style: { marginTop: '10px' } },
        h('button', { 'data-v': 'rename' }, '重命名'),
        h('div', { class: 'menu-row' },
          h('button', { 'data-v': 'up', disabled: i >= stack.length - 1 }, '上移一层'),
          h('button', { 'data-v': 'down', disabled: i <= 0 }, '下移一层')),
        h('button', { 'data-v': 'dup' }, '复制图层'),
        h('button', { 'data-v': 'merge', disabled: i <= 0 }, '向下合并'),
        h('button', { 'data-v': 'c2a' }, '颜色转透明…', h('small', null, '比如把扫描线稿、参考图的白底去掉')),
        h('button', { 'data-v': 'clear' }, '清空内容'),
        h('button', { 'data-v': 'delete', style: { color: '#b8402f' } }, '删除图层'))),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => close(b.dataset.v)),
  });
  if (v === 'rename') renameLayer(id);
  else if (v === 'up') moveLayer(id, 1);
  else if (v === 'down') moveLayer(id, -1);
  else if (v === 'dup') duplicateLayer(id);
  else if (v === 'merge') mergeDown(id);
  else if (v === 'c2a') colorToAlphaDialog(id);
  else if (v === 'clear') clearLayer(id);
  else if (v === 'delete') deleteLayer(id);
}
$('#btnAddLayer').onclick = addLayer;
$('#btnRefImg').onclick = () => $('#fileImg').click();
$('#fileImg').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const s = Math.min(W / bmp.width, H / bmp.height);
    const w = bmp.width * s, hh = bmp.height * s;
    const id = layerOf('reference') ? 'reference' : activeLayer;
    wholeLayerEdit(id, ctx => ctx.drawImage(bmp, (W - w) / 2, (H - hh) / 2, w, hh));
    bmp.close();
    P.boards[cur].layers[id] = true;
    ensureVisible(id);
    toast(`已放到「${layerName(id)}」层。白底可以用图层 ⋯ 里的「颜色转透明」去掉`, 3500);
  } catch (err) { toast('读不了这张图：' + err.message); }
});

/* ================= 分镜条 ================= */
const strip = $('#strip');
function renderStrip() {
  if (!P) return;
  const shots = computeShots(); const th = 72;
  const keepScroll = strip.scrollLeft;
  strip.innerHTML = '';
  P.boards.forEach((b, i) => {
    const d = dur(b);
    const w = settings.timeScale ? Math.max(30, Math.round(d / 1000 * 60)) : Math.round(th * P.aspectRatio);
    strip.append(h('div', {
      class: 'card' + (i === cur ? ' active' : '') + (i === 0 || b.newShot ? ' shot-start' : ''),
      'data-i': i, 'data-uid': b.uid, style: { width: w + 'px' },
    },
      h('div', { class: 'thumb', style: { height: th + 'px' } }, h('img', { src: thumbURL.get(b.uid) || '', draggable: 'false', alt: '' })),
      h('div', { class: 'meta' }, h('b', null, shots[i], b.shotSize ? h('i', null, ' ' + b.shotSize) : null), h('span', null, (b.camMove ? b.camMove + ' · ' : '') + fmtSec(d)))));
  });
  strip.scrollLeft = keepScroll;
  const nShots = P.boards.filter((b, i) => i === 0 || b.newShot).length;
  $('#stripInfo').textContent = `${P.boards.length} 格 · ${nShots} 个镜头 · 总长 ${fmtTime(totalTime())}`;
  $('#btnTimeScale').classList.toggle('on', settings.timeScale);
  $('#btnMoveL').disabled = cur === 0; $('#btnMoveR').disabled = cur === P.boards.length - 1;
}
function highlightStrip() {
  strip.querySelectorAll('.card').forEach(c => c.classList.toggle('active', +c.dataset.i === cur));
  $('#btnMoveL').disabled = cur === 0; $('#btnMoveR').disabled = cur === P.boards.length - 1;
}
function scrollStripTo(i) {
  const c = strip.querySelector(`.card[data-i="${i}"]`); if (!c) return;
  const l = c.offsetLeft, r = l + c.offsetWidth;
  if (l < strip.scrollLeft + 20) strip.scrollTo({ left: l - 40, behavior: 'smooth' });
  else if (r > strip.scrollLeft + strip.clientWidth - 20) strip.scrollTo({ left: r - strip.clientWidth + 40, behavior: 'smooth' });
}

// 点选 / 长按拖动排序
let sdrag = null;
strip.addEventListener('pointerdown', e => {
  const card = e.target.closest('.card'); if (!card || !P) return;
  const i = +card.dataset.i;
  sdrag = { i, x: e.clientX, y: e.clientY, id: e.pointerId, ptype: e.pointerType, card, active: false, moved: false };
  if (e.pointerType !== 'mouse') sdrag.timer = setTimeout(() => startStripDrag(e), 380);
});
function startStripDrag() {
  if (!sdrag || sdrag.moved) return;
  sdrag.active = true;
  try { strip.setPointerCapture(sdrag.id); } catch { /* 已结束 */ }
  sdrag.card.classList.add('dragging');
  const img = sdrag.card.querySelector('img');
  sdrag.ghost = h('div', { class: 'drag-ghost' }, h('img', { src: img.src, style: { width: sdrag.card.offsetWidth + 'px', height: '72px', objectFit: 'cover' } }));
  document.body.append(sdrag.ghost);
  sdrag.mark = h('div', { class: 'drop-mark' }); strip.append(sdrag.mark);
  moveStripDrag(sdrag.x, sdrag.y);
  navigator.vibrate?.(15);
}
function dropIndex(x) {
  const cards = [...strip.querySelectorAll('.card')];
  for (let k = 0; k < cards.length; k++) {
    const r = cards[k].getBoundingClientRect();
    if (x < r.left + r.width / 2) return k;
  }
  return cards.length;
}
function moveStripDrag(x, y) {
  sdrag.ghost.style.left = x + 'px'; sdrag.ghost.style.top = y + 'px';
  const k = dropIndex(x); sdrag.to = k;
  const cards = strip.querySelectorAll('.card');
  const sr = strip.getBoundingClientRect();
  const ref = cards[Math.min(k, cards.length - 1)].getBoundingClientRect();
  const left = (k < cards.length ? ref.left - 5 : ref.right + 1) - sr.left + strip.scrollLeft;
  sdrag.mark.style.left = left + 'px';
  if (x < sr.left + 50) strip.scrollLeft -= 14; else if (x > sr.right - 50) strip.scrollLeft += 14;
}
strip.addEventListener('pointermove', e => {
  if (!sdrag || e.pointerId !== sdrag.id) return;
  const dist = Math.hypot(e.clientX - sdrag.x, e.clientY - sdrag.y);
  if (!sdrag.active) {
    if (dist > 8) {
      sdrag.moved = true; clearTimeout(sdrag.timer);
      if (sdrag.ptype === 'mouse') { sdrag.moved = false; startStripDrag(); }
      else sdrag = null; // 手指滑动 = 滚动分镜条
    }
    return;
  }
  moveStripDrag(e.clientX, e.clientY);
});
strip.addEventListener('touchmove', e => { if (sdrag?.active) e.preventDefault(); }, { passive: false });
function stripEnd(e) {
  if (!sdrag || e.pointerId !== sdrag.id) return;
  const d = sdrag; sdrag = null; clearTimeout(d.timer);
  if (d.active) {
    d.ghost.remove(); d.mark.remove(); d.card.classList.remove('dragging');
    let to = d.to; if (to > d.i) to--;
    if (to !== d.i && e.type === 'pointerup') moveBoard(d.i, to);
  } else if (!d.moved && e.type === 'pointerup') gotoBoard(d.i);
}
strip.addEventListener('pointerup', stripEnd);
strip.addEventListener('pointercancel', stripEnd);
strip.addEventListener('contextmenu', e => e.preventDefault());

function moveBoard(from, to) {
  if (to < 0 || to >= P.boards.length || from === to) return;
  const [b] = P.boards.splice(from, 1); P.boards.splice(to, 0, b);
  if (cur === from) cur = to;
  else if (from < cur && to >= cur) cur--;
  else if (from > cur && to <= cur) cur++;
  P.lastBoard = cur;
  saveMetaSoon(); renderStrip(); renderPanel(); renderOnion(); scrollStripTo(cur);
}

async function addBoard() {
  if (xf) commitTransform();
  await flushBoard();
  const b = newBoard(P.boards, P.defaultBoardTiming, curStack());
  const { thumb, poster } = await makePreviews({}, b.stack, W, H, P.aspectRatio);
  await db.putBlobs([[bk(P.id, b.uid, 'thumb'), thumb], [bk(P.id, b.uid, 'poster'), poster]]);
  setThumb(b.uid, thumb);
  P.boards.splice(cur + 1, 0, b); saveMetaSoon();
  renderStrip(); await gotoBoard(cur + 1);
}
async function duplicateBoard() {
  if (xf) commitTransform();
  await flushBoard();
  const src = P.boards[cur];
  const b = { ...structuredClone(src), uid: newUid(P.boards), lastEdited: Date.now(), newShot: false };
  const ids = src.stack.map(L => L.id);
  const parts = [...ids, 'thumb', 'poster'];
  const blobs = await Promise.all(parts.map(k => db.getBlob(bk(P.id, src.uid, k))));
  await db.putBlobs(parts.map((k, j) => [bk(P.id, b.uid, k), blobs[j]]).filter(x => x[1]));
  if (blobs[ids.length]) setThumb(b.uid, blobs[ids.length]);
  P.boards.splice(cur + 1, 0, b); saveMetaSoon();
  renderStrip(); await gotoBoard(cur + 1);
  toast('已复制，可以在这一格上接着改');
}
async function deleteBoard() {
  if (P.boards.length <= 1) { toast('至少要留一格'); return; }
  if (!(await confirmBox('删除这一格', `删除第 ${cur + 1} 格（镜头 ${computeShots()[cur]}）？删除后不能恢复。`, '删除', true))) return;
  if (stroke) cancelStroke();
  if (xf) cancelTransform();
  dirty.clear(); previewDirty = false; clearTimeout(flushTimer);
  const b = P.boards[cur];
  P.boards.splice(cur, 1);
  undoStacks.delete(b.uid);
  const u = thumbURL.get(b.uid); if (u) URL.revokeObjectURL(u); thumbURL.delete(b.uid);
  await db.deletePrefix(`${P.id}/${b.uid}/`);
  const next = Math.min(cur, P.boards.length - 1);
  saveMetaSoon(); renderStrip(); await loadBoard(next);
}
$('#btnNewBoard').onclick = addBoard;
$('#btnDupBoard').onclick = duplicateBoard;
$('#btnDelBoard').onclick = deleteBoard;
$('#btnMoveL').onclick = () => moveBoard(cur, cur - 1);
$('#btnMoveR').onclick = () => moveBoard(cur, cur + 1);
$('#btnTimeScale').onclick = () => { settings.timeScale = !settings.timeScale; saveSettings(); renderStrip(); };

/* ================= 播放 ================= */
let pl = null;
async function openPlayer(startIndex = cur) {
  await flushBoard();
  const b0 = busy('准备播放…');
  try {
    const items = await Promise.all(P.boards.map(async b => {
      const blob = await db.getBlob(bk(P.id, b.uid, 'poster'));
      return { b, url: blob ? URL.createObjectURL(blob) : '', d: dur(b) };
    }));
    await Promise.all(items.map(it => { if (!it.url) return null; const im = new Image(); im.src = it.url; return im.decode().catch(() => {}); }));
    const starts = []; let t = 0; for (const it of items) { starts.push(t); t += it.d; }
    pl = { items, starts, total: t, t: starts[startIndex] || 0, playing: true, last: performance.now(), shown: -1, raf: 0 };
  } finally { b0.close(); }
  const shots = computeShots();
  const track = $('#plTrack'); track.querySelectorAll('.seg').forEach(s => s.remove());
  pl.items.forEach((it, i) => track.append(h('div', {
    class: 'seg' + (i === 0 || it.b.newShot ? ' shot-start' : ''), style: { flex: `${it.d} 0 0` }, 'data-i': i,
  }, h('span', null, shots[i]))));
  $('#player').classList.remove('hidden');
  updatePlayerButtons();
  pl.raf = requestAnimationFrame(plTick);
}
function plIndexAt(t) { let i = 0; while (i + 1 < pl.starts.length && pl.starts[i + 1] <= t) i++; return i; }
function plTick(now) {
  if (!pl) return;
  if (pl.playing) {
    pl.t += now - pl.last;
    if (pl.t >= pl.total) {
      if (settings.loop) pl.t %= pl.total;
      else { pl.t = pl.total - 1; pl.playing = false; updatePlayerButtons(); }
    }
  }
  pl.last = now;
  const i = plIndexAt(pl.t);
  if (i !== pl.shown) {
    pl.shown = i; const it = pl.items[i];
    $('#plImg').src = it.url;
    $('#plTrack').querySelectorAll('.seg').forEach(s => s.classList.toggle('cur', +s.dataset.i === i));
  }
  $('#plCap').textContent = settings.subtitles ? (pl.items[i].b.dialogue || '') : '';
  $('#plHead').style.left = (pl.t / pl.total * 100) + '%';
  $('#plTime').textContent = `${fmtTime(pl.t)} / ${fmtTime(pl.total)}`;
  pl.raf = requestAnimationFrame(plTick);
}
function updatePlayerButtons() {
  if (!pl) return;
  setIcon($('#plToggle'), pl.playing ? 'pause' : 'play');
  $('#plLoop').classList.toggle('on', settings.loop); $('#plSubs').classList.toggle('on', settings.subtitles);
}
function plToggle() {
  if (!pl) return;
  if (!pl.playing && pl.t >= pl.total - 2) pl.t = 0;
  pl.playing = !pl.playing; pl.last = performance.now(); updatePlayerButtons();
}
function plStep(d) { if (!pl) return; const i = clamp(plIndexAt(pl.t) + d, 0, pl.items.length - 1); pl.t = pl.starts[i]; }
async function closePlayer() {
  if (!pl) return;
  cancelAnimationFrame(pl.raf);
  const shown = pl.shown;
  pl.items.forEach(it => it.url && URL.revokeObjectURL(it.url));
  pl = null; $('#player').classList.add('hidden'); $('#plImg').removeAttribute('src');
  if (shown >= 0 && shown !== cur) await gotoBoard(shown);
}
$('#plToggle').onclick = plToggle;
$('#plPrev').onclick = () => plStep(-1);
$('#plNext').onclick = () => plStep(1);
$('#plClose').onclick = closePlayer;
$('#plLoop').onclick = () => { settings.loop = !settings.loop; saveSettings(); updatePlayerButtons(); };
$('#plSubs').onclick = () => { settings.subtitles = !settings.subtitles; saveSettings(); updatePlayerButtons(); };
$('.pl-stage').onclick = plToggle;
$('#plTrack').addEventListener('pointerdown', e => {
  const seek = ev => { const r = $('#plTrack').getBoundingClientRect(); pl.t = clamp((ev.clientX - r.left) / r.width, 0, 0.9999) * pl.total; };
  seek(e); const mv = ev => seek(ev);
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
});

/* ================= 导出 ================= */
// 景别/运镜写进 Storyboarder 的备注第一行，导回来时再拆出来
const SHOT_LINE = /^【景别：([^｜】]*)(?:｜运镜：([^】]*))?】\n?/;
function notesWithShot(b) {
  if (!b.shotSize && !b.camMove) return b.notes || '';
  return `【景别：${b.shotSize || '—'}${b.camMove ? '｜运镜：' + b.camMove : ''}】` + (b.notes ? '\n' + b.notes : '');
}
function splitShotLine(notes) {
  const m = (notes || '').match(SHOT_LINE);
  if (!m) return { notes: notes || '' };
  const ss = m[1].trim();
  return { notes: notes.slice(m[0].length), shotSize: ss === '—' ? '' : ss, camMove: (m[2] || '').trim() };
}
function imageDataOf(src, w, hh) {
  const c = mkCanvas(w, hh); const x = c.getContext('2d'); x.drawImage(src, 0, 0, w, hh);
  return x.getImageData(0, 0, w, hh).data;
}

async function exportStoryboarder(project = P) {
  if (project === P) { if (xf) commitTransform(); await flushBoard(); }
  const base = safeName(project.name);
  const [w, hh] = boardSize(project.aspectRatio); // Storyboarder 固定 900 高
  const sameSize = projBase(project) === 900;
  const pr = busy('正在打包…');
  try {
    const files = []; const out = []; let time = 0; let psdN = 0;
    const shots = computeShots(project.boards);
    const durOf = b => (b.duration != null && isFinite(b.duration)) ? Number(b.duration) : Number(project.defaultBoardTiming || 2000);
    for (const [i, b] of project.boards.entries()) {
      pr.set(`正在打包第 ${i + 1} / ${project.boards.length} 格…`);
      const stack = ensureStack(b, project.layerUI);
      const url = `board-${i + 1}-${b.uid}.png`;
      const blobs = {}, bmps = {};
      for (const L of stack) {
        if (!b.layers?.[L.id]) continue;
        const blob = await db.getBlob(bk(project.id, b.uid, L.id)); if (!blob) continue;
        blobs[L.id] = blob; bmps[L.id] = await createImageBitmap(blob);
      }
      // Storyboarder 的六个层：每个层 = 并入它的、显示中的那些层合成
      const layers = {};
      for (const k of LAYER_KEYS) {
        const members = stack.filter(L => L.sb === k && L.visible && bmps[L.id]);
        if (!members.length) continue;
        const lu = url.replace('.png', `-${k}.png`);
        let data = null, opacity = 1;
        // 画布不是 900 高时（比如 1080p 项目）要缩回 Storyboarder 的尺寸，不能直接用原图
        if (members.length === 1 && members[0].blend === 'normal' && sameSize) { data = blobs[members[0].id]; opacity = members[0].opacity; }
        else if (members.length === 1 && members[0].blend === 'normal') { const c = mkCanvas(w, hh); const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(bmps[members[0].id], 0, 0, w, hh); data = await canvasToBlob(c); opacity = members[0].opacity; }
        else { const c = mkCanvas(w, hh); compositeInto(c.getContext('2d'), bmps, members, w, hh, false); data = await canvasToBlob(c); }
        layers[k] = { url: lu, opacity };
        files.push({ name: `${base}/images/${lu}`, data });
      }
      const thumb = await db.getBlob(bk(project.id, b.uid, 'thumb'));
      let poster = await db.getBlob(bk(project.id, b.uid, 'poster'));
      if (!sameSize) { const c = mkCanvas(w, hh); compositeInto(c.getContext('2d'), bmps, stack, w, hh, true); poster = await canvasToBlob(c, 'image/jpeg', 0.88); }
      if (thumb) files.push({ name: `${base}/images/${url.replace('.png', '-thumbnail.png')}`, data: thumb });
      if (poster) files.push({ name: `${base}/images/${url.replace('.png', '-posterframe.jpg')}`, data: poster });
      const d = durOf(b);
      const o = { uid: b.uid, url, newShot: !!b.newShot, lastEdited: b.lastEdited || Date.now(), layers, number: i + 1, shot: shots[i], time, duration: d, lineMileage: b.lineMileage || 0 };
      // 有自建图层、混合模式或隐藏层时，附一份分层 PSD（Storyboarder 里「在 Photoshop 中编辑」打开的就是它，导回分镜本也从它恢复图层）
      const builtin = id => LAYER_KEYS.includes(id);
      if (stack.some(L => !builtin(L.id) || L.blend !== 'normal' || (!L.visible && bmps[L.id]))) {
        pr.set(`正在打包第 ${i + 1} / ${project.boards.length} 格（写分层 PSD）…`);
        const psdLayers = stack.map(L => ({ name: builtin(L.id) ? L.id : L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, data: bmps[L.id] ? imageDataOf(bmps[L.id], w, hh) : null }));
        const cc = mkCanvas(w, hh); const cx = cc.getContext('2d'); compositeInto(cx, bmps, stack, w, hh, true);
        const link = url.replace('.png', '.psd');
        files.push({ name: `${base}/images/${link}`, data: writePSD(w, hh, psdLayers, cx.getImageData(0, 0, w, hh).data) });
        o.link = link; psdN++;
      }
      Object.values(bmps).forEach(x => x.close());
      if (b.dialogue) o.dialogue = b.dialogue;
      if (b.action) o.action = b.action;
      const notes = notesWithShot(b); if (notes) o.notes = notes;
      out.push(o); time += d;
    }
    const json = { version: project.sbVersion || '3.0.0', aspectRatio: project.aspectRatio, fps: project.fps || 24, defaultBoardTiming: project.defaultBoardTiming || 2000, boards: out };
    files.unshift({ name: `${base}/${base}.storyboarder`, data: JSON.stringify(json, null, 2) });
    pr.set('正在生成 zip…');
    const zip = await makeZip(files);
    download(zip, `${base}.zip`);
    toast(`已导出${psdN ? `（${psdN} 格附带分层 PSD）` : ''}。在电脑上解压后，用 Storyboarder 打开里面的 .storyboarder 文件`, 5000);
  } finally { pr.close(); }
}

/* ---------- 导出给 Umoupen：每格一个分层 PSD + 合成 PNG + 镜头表 ---------- */
const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
async function exportUmoupen(project = P) {
  if (project === P) { if (xf) commitTransform(); await flushBoard(); }
  const base = safeName(project.name);
  const [w, hh] = boardSize(project.aspectRatio, Math.max(projBase(project), 1080));
  const pr = busy('正在打包…');
  try {
    const files = []; const rows = [];
    const fps = project.fps || 24;
    const shots = computeShots(project.boards);
    const durOf = b => (b.duration != null && isFinite(b.duration)) ? Number(b.duration) : Number(project.defaultBoardTiming || 2000);
    const pad = String(project.boards.length).length > 3 ? String(project.boards.length).length : 3;
    let t = 0, frame = 0;
    for (const [i, b] of project.boards.entries()) {
      pr.set(`正在打包第 ${i + 1} / ${project.boards.length} 格…`);
      const stack = ensureStack(b, project.layerUI);
      const bmps = {};
      for (const L of stack) {
        if (!b.layers?.[L.id]) continue;
        const blob = await db.getBlob(bk(project.id, b.uid, L.id)); if (blob) bmps[L.id] = await createImageBitmap(blob);
      }
      const fname = `${String(i + 1).padStart(pad, '0')}_${shots[i]}`;
      // 空层不写进 PSD；全空的格子也留一个空白层，免得 PSD 打不开
      const psdLayers = stack.filter(L => bmps[L.id]).map(L => ({ name: L.name || LAYER_NAME[L.id] || L.id, visible: L.visible, opacity: L.opacity, blend: L.blend, data: imageDataOf(bmps[L.id], w, hh) }));
      if (!psdLayers.length) psdLayers.push({ name: '图层 1', visible: true, opacity: 1, blend: 'normal', data: new Uint8ClampedArray(w * hh * 4) });
      const cc = mkCanvas(w, hh); const cx = cc.getContext('2d'); cx.imageSmoothingQuality = 'high';
      compositeInto(cx, bmps, stack, w, hh, true);
      files.push({ name: `${base}-Umoupen/PSD/${fname}.psd`, data: writePSD(w, hh, psdLayers, cx.getImageData(0, 0, w, hh).data) });
      files.push({ name: `${base}-Umoupen/PNG/${fname}.png`, data: await canvasToBlob(cc) });
      Object.values(bmps).forEach(x => x.close());
      const d = durOf(b); const frames = Math.max(1, Math.round(d / 1000 * fps));
      rows.push([i + 1, shots[i], (t / 1000).toFixed(2), (d / 1000).toFixed(2), frames, frame + 1, b.shotSize || '', b.camMove || '', b.dialogue || '', b.action || '', b.notes || '']);
      t += d; frame += frames;
    }
    const head = ['序号', '镜头', '开始秒', '时长秒', '帧数', '开始帧', '景别', '运镜', '台词', '动作', '备注'];
    const csv = '﻿' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
    files.push({ name: `${base}-Umoupen/镜头表.csv`, data: csv });
    const readme = [
      `「${project.name}」从分镜本导出给 Umoupen`,
      `画布 ${w}×${hh} · ${project.boards.length} 格 · 总长 ${fmtTime(t)} · ${fps} fps`,
      '',
      'PSD/  每格一个分层 PSD，图层名和分镜本里一样，隐藏的图层在 PSD 里也是隐藏的。',
      '      文件名 = 序号_镜头号，按名字排序就是播放顺序。',
      'PNG/  每格合成好的图（不分层），想快速导入整套时用。',
      '镜头表.csv  每格的开始时间、时长、帧数、景别、运镜、台词、动作、备注（Excel 可直接打开）。',
      '',
      '如果 Umoupen 导入 PSD 时只有一张图：试试把 PSD 一张张拖进已有的画面，或者先用 PNG，',
      '时长照镜头表填；也可以在分镜本里「导出动态分镜视频」，让 Umoupen 智能导入视频自动切格。',
    ].join('\r\n');
    files.push({ name: `${base}-Umoupen/说明.txt`, data: '﻿' + readme });
    pr.set('正在生成 zip…');
    download(await makeZip(files), `${base}-Umoupen.zip`);
    toast(`已导出 ${project.boards.length} 格（${w}×${hh}，分层 PSD + PNG + 镜头表）`, 5000);
  } finally { pr.close(); }
}

/* ---------- 放大画布（比如 1600×900 → 1920×1080）：每层重新采样 ---------- */
async function resizeProjectDialog(p) {
  const curB = projBase(p); const ar = p.aspectRatio;
  const opts = SIZES.filter(([v]) => v > curB);
  if (!opts.length) { toast('已经是最大尺寸了'); return; }
  const v = await dialog({
    title: '放大画布', buttons: [{ label: '取消', value: null }],
    body: h('div', null,
      h('p', { class: 'hint' }, `现在是 ${sizeLabel(ar, curB)}。放大后所有格子的每一层都会按比例放大（不会裁切，线条会稍微软一点），以后画的新内容就是高清的。导出 Storyboarder 时仍会缩回 900 高。建议先导出一份备份。`),
      h('div', { class: 'menu' }, opts.map(([val, label, sub]) => h('button', { 'data-v': val }, `${label}：${sizeLabel(ar, val)}`, sub ? h('small', null, sub) : null)))),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => close(+b.dataset.v)),
  });
  if (v) await resizeProject(p, v);
}
async function resizeProject(p, newBase) {
  const wasOpen = P && P.id === p.id;
  if (wasOpen) { if (stroke) endStroke(); if (xf) commitTransform(); drag = null; await flushBoard(); p = P; }
  const [w, hh] = boardSize(p.aspectRatio, newBase);
  const pr = busy('正在放大…');
  try {
    for (const [i, b] of p.boards.entries()) {
      pr.set(`正在放大第 ${i + 1} / ${p.boards.length} 格…`);
      const stack = ensureStack(b, p.layerUI);
      const bmps = {}; const puts = [];
      for (const L of stack) {
        if (!b.layers?.[L.id]) continue;
        const blob = await db.getBlob(bk(p.id, b.uid, L.id)); if (!blob) continue;
        const bmp = await createImageBitmap(blob);
        const c = mkCanvas(w, hh); const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(bmp, 0, 0, w, hh);
        bmp.close(); bmps[L.id] = c;
        puts.push([bk(p.id, b.uid, L.id), await canvasToBlob(c)]);
      }
      const { thumb, poster } = await makePreviews(bmps, stack, w, hh, p.aspectRatio);
      puts.push([bk(p.id, b.uid, 'thumb'), thumb], [bk(p.id, b.uid, 'poster'), poster]);
      await db.putBlobs(puts);
    }
    p.base = newBase; p.updated = Date.now();
    await db.putProject(p);
    toast(`画布已放大到 ${w}×${hh}`);
  } catch (e) { console.error(e); toast('放大失败：' + e.message, 5000); }
  finally { pr.close(); }
  if (wasOpen) await openProject(p.id); else await renderHome();
}

async function exportVideo() {
  if (typeof MediaRecorder === 'undefined') { toast('这个浏览器不支持录制视频'); return; }
  await flushBoard();
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t));
  if (!mime) { toast('这个浏览器不支持录制视频'); return; }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  const total = totalTime();
  if (!(await confirmBox('导出动态分镜视频', `会按每格时长实时录制，大约需要 ${Math.ceil(total / 1000)} 秒。录制时请停留在这个页面。${settings.subtitles ? '台词会作为字幕烧进画面（可在设置里关闭）。' : ''}`, '开始录制'))) return;

  let cancelled = false;
  const pr = busy('准备中…', () => { cancelled = true; });
  try {
    const bmps = [];
    for (const b of P.boards) { const blob = await db.getBlob(bk(P.id, b.uid, 'poster')); bmps.push(blob ? await createImageBitmap(blob) : null); }
    // 视频至少 1080p（Umoupen 可以智能导入视频，自动识别每格的停留）
    const [OW, OH] = boardSize(P.aspectRatio, Math.max(projBase(P), 1080));
    const vw = OW - (OW % 2), vh = OH - (OH % 2);
    const c = mkCanvas(vw, vh); const ctx = c.getContext('2d');
    const starts = []; let t = 0; for (const b of P.boards) { starts.push(t); t += dur(b); }
    const draw = ms => {
      let i = 0; while (i + 1 < starts.length && starts[i + 1] <= ms) i++;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, vw, vh);
      if (bmps[i]) ctx.drawImage(bmps[i], 0, 0, vw, vh);
      const text = settings.subtitles ? (P.boards[i].dialogue || '').trim() : '';
      if (text) {
        const fs = Math.round(vh * 0.045); ctx.font = `${fs}px system-ui, "Noto Sans SC", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const lines = text.split('\n').slice(0, 3);
        lines.forEach((ln, k) => {
          const y = vh * 0.9 - (lines.length - 1 - k) * fs * 1.4;
          const tw = ctx.measureText(ln).width;
          ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(vw / 2 - tw / 2 - fs * 0.4, y - fs * 0.7, tw + fs * 0.8, fs * 1.4);
          ctx.fillStyle = '#fff'; ctx.fillText(ln, vw / 2, y);
        });
      }
      return i;
    };
    draw(0);
    const fps = P.fps || 24;
    const stream = c.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(r => { rec.onstop = r; });
    rec.start(500);
    const t0 = performance.now();
    await new Promise(resolve => {
      const iv = setInterval(() => {
        const ms = performance.now() - t0;
        if (cancelled || ms >= total) { clearInterval(iv); resolve(); return; }
        const i = draw(ms);
        pr.set(`正在录制… ${fmtTime(ms)} / ${fmtTime(total)}（第 ${i + 1} 格）`);
      }, 1000 / fps);
    });
    draw(total - 1); await sleep(150);
    rec.stop(); await stopped;
    stream.getTracks().forEach(tr => tr.stop()); bmps.forEach(b => b && b.close());
    if (cancelled) { toast('已取消'); return; }
    download(new Blob(chunks, { type: mime.split(';')[0] }), `${safeName(P.name)}-动态分镜.${ext}`);
    toast(`视频已导出（${ext.toUpperCase()}）`);
  } catch (e) { console.error(e); toast('录制失败：' + e.message, 4000); }
  finally { pr.close(); }
}

async function exportBoardPNG() {
  if (xf) commitTransform();
  await flushBoard();
  const { canvas } = await makePreviews(layerCanvas, curStack(), W, H, P.aspectRatio);
  download(await canvasToBlob(canvas), `${safeName(P.name)}-${computeShots()[cur]}.png`);
}

function openExportMenu() {
  dialog({
    title: '导出', buttons: [{ label: '关闭', value: null }],
    body: h('div', { class: 'menu' },
      h('button', { 'data-v': 'umo' }, '导出给 Umoupen（.zip）', h('small', null, '每格一个分层 PSD + 合成 PNG + 镜头表，至少 1920×1080')),
      h('button', { 'data-v': 'sb' }, '导出 Storyboarder 项目（.zip）', h('small', null, '在电脑上解压，用 Storyboarder 打开继续精修；也是备份的好办法（导回分镜本不丢图层）')),
      h('button', { 'data-v': 'video' }, '导出动态分镜视频', h('small', null, '按每格时长生成视频（至少 1080p），可选烧入台词字幕；Umoupen 能智能导入视频自动切格')),
      h('button', { 'data-v': 'png' }, '导出当前格图片（PNG）', h('small', null, '所有图层合成后的这一格'))),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => {
      close(null);
      ({ umo: () => exportUmoupen(), sb: () => exportStoryboarder(), video: exportVideo, png: exportBoardPNG })[b.dataset.v]();
    }),
  });
}

/* ================= 导入 ================= */
async function importZip(file) {
  const pr = busy('正在读取压缩包…');
  try {
    const z = await readZip(file);
    const sbName = z.names.find(n => /\.storyboarder$/i.test(n) && !n.includes('__MACOSX'));
    if (!sbName) throw new Error('压缩包里没找到 .storyboarder 文件');
    const dir = sbName.includes('/') ? sbName.slice(0, sbName.lastIndexOf('/') + 1) : '';
    const data = JSON.parse(new TextDecoder().decode(await z.get(sbName)));
    if (!Array.isArray(data.boards)) throw new Error('.storyboarder 文件格式不对');
    const ar = Number(data.aspectRatio) || 16 / 9;
    const [w, hh] = boardSize(ar);
    const proj = {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: sbName.split('/').pop().replace(/\.storyboarder$/i, ''),
      aspectRatio: ar, fps: Number(data.fps) || 24, defaultBoardTiming: Number(data.defaultBoardTiming) || 2000,
      created: Date.now(), updated: Date.now(), layerUI: defaultLayerUI(), boards: [], lastBoard: 0,
      sbVersion: data.version ? String(data.version) : undefined,
    };
    const fileAt = async url => url ? (await z.get(dir + 'images/' + url)) || (await z.get(dir + url)) : null;
    let fromPSD = 0, psdFailed = 0;
    for (const [i, sb] of data.boards.entries()) {
      pr.set(`正在导入第 ${i + 1} / ${data.boards.length} 格…`);
      const sn = splitShotLine(sb.notes);
      const b = {
        uid: sb.uid && !proj.boards.some(x => x.uid === sb.uid) ? String(sb.uid) : newUid(proj.boards),
        newShot: !!sb.newShot,
        duration: sb.duration != null && isFinite(Number(sb.duration)) ? Number(sb.duration) : proj.defaultBoardTiming,
        dialogue: sb.dialogue || '', action: sb.action || '', notes: sn.notes,
        layers: {}, lastEdited: sb.lastEdited || Date.now(), lineMileage: Number(sb.lineMileage) || 0,
      };
      if (sn.shotSize) b.shotSize = sn.shotSize;
      if (sn.camMove) b.camMove = sn.camMove;
      // 在 Photoshop 里改过的格子：Storyboarder 会把自建图层压进「参考」层，真正的分层在 .psd 里，优先用它
      let built = null;
      if (sb.link && /\.psd$/i.test(sb.link)) {
        const bytes = await fileAt(sb.link);
        const mt = z.mtime(dir + 'images/' + sb.link) || z.mtime(dir + sb.link);
        // PSD 比这一格最后一次在 Storyboarder 里画的时间还旧，说明之后又在 Storyboarder 里改过，那就用 PNG
        const fresh = !sb.lastEdited || !mt || mt.getTime() >= Number(sb.lastEdited) - 15 * 60e3;
        if (bytes && fresh) {
          pr.set(`正在导入第 ${i + 1} / ${data.boards.length} 格（读取 PSD 图层）…`);
          try { built = stackFromPSD(await readPSD(bytes), w, hh); fromPSD++; } catch (err) { console.warn('PSD', sb.link, err); psdFailed++; }
        }
      }
      if (!built) built = await stackFromPNG(sb, fileAt, w, hh);
      b.stack = built.stack;
      const puts = [];
      for (const [id, c] of Object.entries(built.canvases)) { b.layers[id] = true; puts.push([bk(proj.id, b.uid, id), await canvasToBlob(c)]); }
      const { thumb, poster } = await makePreviews(built.canvases, b.stack, w, hh, ar);
      puts.push([bk(proj.id, b.uid, 'thumb'), thumb], [bk(proj.id, b.uid, 'poster'), poster]);
      await db.putBlobs(puts);
      proj.boards.push(b);
    }
    if (!proj.boards.length) proj.boards.push(newBoard([], proj.defaultBoardTiming));
    await db.putProject(proj);
    toast(`已导入「${proj.name}」，共 ${proj.boards.length} 格${fromPSD ? `，其中 ${fromPSD} 格从 PSD 恢复了图层` : ''}${psdFailed ? `（${psdFailed} 个 PSD 读不了，用了 Storyboarder 的图）` : ''}`, 5000);
    return proj.id;
  } finally { pr.close(); }
}

// Storyboarder 自己的 PNG 层
async function stackFromPNG(sb, fileAt, w, hh) {
  const stack = defaultStack(); const canvases = {};
  const src = {};
  for (const [k, l] of Object.entries(sb.layers || {})) if (l && l.url) src[k] = l.url;
  if (!src.fill && sb.url && !Object.keys(src).length) src.fill = sb.url; // 老版本只有一张主图
  for (const L of stack) {
    const k = L.id;
    const urls = k === 'reference' ? [src['shot-generator'], src.reference] : [src[k]];
    let c = null;
    for (const u of urls) {
      const bytes = await fileAt(u); if (!bytes) continue;
      try {
        const bmp = await createImageBitmap(new Blob([bytes]));
        c ||= mkCanvas(w, hh); c.getContext('2d').drawImage(bmp, 0, 0, w, hh); bmp.close();
      } catch { /* 坏图跳过 */ }
    }
    if (c) canvases[k] = c;
    if (sb.layers?.[k]?.opacity != null) L.opacity = clamp(Number(sb.layers[k].opacity), 0, 1);
  }
  return { stack, canvases };
}

// PSD 的图层 → 分镜本的图层栈。名字是 reference/fill/… 的层对应固定层，其余是自建层，导出时并入它下面最近的固定层
function stackFromPSD(psd, w, hh) {
  const stack = []; const canvases = {}; const used = new Set();
  let lastSb = 'reference';
  const scratch = mkCanvas(psd.width, psd.height); const sx = scratch.getContext('2d');
  const plainWhite = d => { if (!d) return true; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 255 || d[i] < 248 || d[i + 1] < 248 || d[i + 2] < 248) return false; return true; };
  psd.layers.forEach((pl, idx) => {
    const key = pl.name.trim().toLowerCase();
    if (idx === 0 && /^(背景|background)$/i.test(pl.name.trim()) && plainWhite(pl.data)) return; // 纯白背景不要
    let L;
    if (LAYER_KEYS.includes(key) && !used.has(key)) { L = { id: key, name: LAYER_NAME[key], sb: key }; used.add(key); lastSb = key; }
    else {
      if (!pl.data) return; // 空的自建层不要
      L = { id: newLayerId(stack), name: key === 'shot-generator' ? '3D 参考' : (pl.group ? `${pl.group}/${pl.name}` : pl.name), sb: key === 'shot-generator' ? 'reference' : lastSb };
    }
    Object.assign(L, { visible: pl.visible, opacity: Math.round(pl.opacity * 1000) / 1000, blend: pl.blend || 'normal' });
    stack.push(L);
    if (pl.data) {
      sx.clearRect(0, 0, psd.width, psd.height);
      sx.putImageData(new ImageData(pl.data, psd.width, psd.height), 0, 0);
      const c = mkCanvas(w, hh); c.getContext('2d').drawImage(scratch, 0, 0, w, hh);
      canvases[L.id] = c;
    }
  });
  // 补上 PSD 里没有的固定层，放在合适的位置
  LAYER_KEYS.forEach((k, ki) => {
    if (used.has(k)) return;
    let at = 0;
    stack.forEach((L, i) => { if (LAYER_KEYS.indexOf(L.sb) <= ki) at = i + 1; });
    stack.splice(at, 0, { id: k, name: LAYER_NAME[k], sb: k, visible: true, opacity: 1, blend: 'normal' });
  });
  return { stack, canvases };
}

/* ================= 首页 ================= */
let homeURLs = [];
async function renderHome() {
  homeURLs.forEach(u => URL.revokeObjectURL(u)); homeURLs = [];
  const list = (await db.listProjects()).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const grid = $('#projectList'); grid.innerHTML = '';
  if (!list.length) {
    grid.append(h('div', { class: 'empty' }, '还没有分镜。', h('br'), '点右上角「＋ 新建分镜」开始，或者导入电脑上 Storyboarder 的项目。'));
    return;
  }
  for (const p of list) {
    const first = p.boards[0];
    const blob = first && await db.getBlob(bk(p.id, first.uid, 'thumb'));
    const url = blob ? URL.createObjectURL(blob) : ''; if (url) homeURLs.push(url);
    const tot = p.boards.reduce((s, b) => s + ((b.duration != null && isFinite(b.duration)) ? Number(b.duration) : (p.defaultBoardTiming || 2000)), 0);
    const more = h('button', { class: 'icon-btn', title: '更多', onclick: e => { e.stopPropagation(); projectMenu(p); } }); setIcon(more, 'more');
    grid.append(h('div', { class: 'pcard', onclick: () => openProject(p.id) },
      h('div', { class: 'pthumb', style: { aspectRatio: String(Math.max(p.aspectRatio, 1.2)) } }, url ? h('img', { src: url, alt: '' }) : null),
      h('div', { class: 'pinfo' },
        h('div', null, h('div', { class: 'pname' }, p.name),
          h('div', { class: 'pmeta' }, `${p.boards.length} 格 · ${fmtTime(tot)} · ${new Date(p.updated || p.created).toLocaleDateString('zh-CN')}`)),
        more)));
  }
}
async function projectMenu(p) {
  const v = await dialog({
    title: p.name, buttons: [{ label: '关闭', value: null }],
    body: h('div', { class: 'menu' },
      h('button', { 'data-v': 'rename' }, '重命名'),
      h('button', { 'data-v': 'export' }, '导出 Storyboarder 项目（.zip）'),
      h('button', { 'data-v': 'umo' }, '导出给 Umoupen（.zip）'),
      h('button', { 'data-v': 'resize' }, `放大画布（现在 ${sizeLabel(p.aspectRatio, projBase(p))}）`),
      h('button', { 'data-v': 'delete', style: { color: '#b8402f' } }, '删除这个分镜')),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => close(b.dataset.v)),
  });
  if (v === 'rename') {
    const n = await askText('重命名', p.name); if (!n) return;
    p.name = n; p.updated = Date.now(); await db.putProject(p); renderHome();
  } else if (v === 'export') {
    await exportStoryboarder(p);
  } else if (v === 'umo') {
    await exportUmoupen(p);
  } else if (v === 'resize') {
    await resizeProjectDialog(p);
  } else if (v === 'delete') {
    if (!(await confirmBox('删除分镜', `确定删除「${p.name}」？这个设备上的所有格子都会被删掉，不能恢复。建议先导出备份。`, '删除', true))) return;
    await db.deleteProject(p.id); toast('已删除'); renderHome();
  }
}

async function newProjectDialog() {
  let ratio = 16 / 9, timing = 2000, base = 1080;
  const name = h('input', { type: 'text', value: '', placeholder: '比如：毕设 第三场' });
  const sizeRow = h('div', { class: 'opt-row' });
  const drawSizes = () => {
    sizeRow.innerHTML = '';
    for (const [v, label, sub] of SIZES) sizeRow.append(h('button', { class: v === base ? 'on' : '', title: sub, onclick: () => { base = v; drawSizes(); } }, `${label}（${sizeLabel(ratio, v)}）`));
  };
  drawSizes();
  const ratioRow = h('div', { class: 'opt-row' }, RATIOS.map(r => h('button', { class: r.v === ratio ? 'on' : '', onclick: e => {
    ratio = r.v; ratioRow.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.target.classList.add('on'); drawSizes();
  } }, r.label)));
  const timingRow = h('div', { class: 'opt-row' }, [1000, 1500, 2000, 3000].map(t => h('button', { class: t === timing ? 'on' : '', onclick: e => {
    timing = t; timingRow.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.target.classList.add('on');
  } }, t / 1000 + ' 秒')));
  const ok = await dialog({
    title: '新建分镜',
    body: h('div', null,
      h('div', { class: 'field' }, h('div', { class: 'label' }, '名字'), name),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '画幅比例（建好后不能改）'), ratioRow),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '画布尺寸（以后可以放大）'), sizeRow),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '每格默认时长'), timingRow)),
    buttons: [{ label: '取消', value: false }, { label: '开始画', value: true, primary: true }],
    onOpen: () => name.focus(),
  });
  if (!ok) return;
  const proj = {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.value.trim() || `分镜 ${new Date().toLocaleDateString('zh-CN')}`,
    aspectRatio: ratio, fps: 24, defaultBoardTiming: timing, created: Date.now(), updated: Date.now(),
    layerUI: defaultLayerUI(), boards: [], lastBoard: 0, base,
  };
  proj.boards.push(newBoard([], timing));
  const [w, hh] = boardSize(ratio, base);
  const { thumb, poster } = await makePreviews({}, proj.boards[0].stack, w, hh, ratio);
  await db.putBlobs([[bk(proj.id, proj.boards[0].uid, 'thumb'), thumb], [bk(proj.id, proj.boards[0].uid, 'poster'), poster]]);
  await db.putProject(proj);
  navigator.storage?.persist?.();
  await openProject(proj.id);
}

async function openProject(id) {
  const p = await db.getProject(id); if (!p) { toast('找不到这个项目'); return; }
  P = p; P.layerUI = Object.assign(defaultLayerUI(), P.layerUI || {});
  P.boards.forEach(b => ensureStack(b, P.layerUI)); // 旧项目：六个固定层，沿用原来全局的显示/透明度
  [W, H] = boardSize(P.aspectRatio, projBase(P));
  undoStacks.clear(); dirty.clear(); previewDirty = false;
  sel = null; xf = null; drag = null;
  thumbURL.forEach(u => URL.revokeObjectURL(u)); thumbURL.clear();
  await Promise.all(P.boards.map(async b => {
    const blob = await db.getBlob(bk(P.id, b.uid, 'thumb'));
    if (blob) thumbURL.set(b.uid, URL.createObjectURL(blob));
  }));
  $('#home').classList.add('hidden'); $('#editor').classList.remove('hidden');
  $('#projName').textContent = P.name;
  setSaveState('');
  view.flip = false; $('#btnFlip').classList.remove('on');
  $('#btnOnion').classList.toggle('on', settings.onion);
  if (window.innerWidth <= 900) $('#editor').classList.add('panel-hidden');
  buildPaper();
  cur = clamp(P.lastBoard || 0, 0, P.boards.length - 1);
  activeLayer = pickActive(P.boards[cur].stack);
  renderStrip();
  await loadBoard(cur);
  requestAnimationFrame(() => { fitView(); scrollStripTo(cur); });
  history.replaceState(null, '', '#' + P.id);
}
async function showHome() {
  if (P) { if (stroke) endStroke(); if (xf) commitTransform(); drag = null; await flushBoard(); }
  P = null; history.replaceState(null, '', location.pathname);
  $('#editor').classList.add('hidden'); $('#home').classList.remove('hidden');
  await renderHome();
}

/* ================= 设置 ================= */
async function openSettings() {
  const row = (title, sub, ctrl) => h('div', { class: 'set-row' }, h('div', null, title, sub ? h('small', null, sub) : null), ctrl);
  const chk = (key, after) => h('input', { type: 'checkbox', checked: settings[key], onchange: e => { settings[key] = e.target.checked; saveSettings(); after && after(); } });
  let est = '';
  try { const e = await navigator.storage.estimate(); est = `已用 ${(e.usage / 1048576).toFixed(1)} MB`; } catch { /* 不支持 */ }
  const fpsSel = h('select', { onchange: e => { P.fps = +e.target.value; saveMetaSoon(); renderPanel(); } },
    [24, 25, 30].map(f => h('option', { value: f, selected: P.fps === f }, f + ' fps')));
  const defSel = h('select', { onchange: e => { P.defaultBoardTiming = +e.target.value; saveMetaSoon(); } },
    [500, 1000, 1500, 2000, 3000, 4000].map(t => h('option', { value: t, selected: P.defaultBoardTiming === t }, t / 1000 + ' 秒')));
  dialog({
    title: '设置', wide: true,
    body: h('div', null,
      row('手指也能画画', settings.penSeen ? '已检测到手写笔。关掉时手指只用来移动、缩放画布（防手掌误触）' : '还没检测到手写笔，目前手指可以画', chk('fingerDraw')),
      row('防抖', '让线条更顺，越高越稳但会有一点拖尾', h('input', { type: 'range', min: 0, max: 150, value: Math.round(settings.stabilizer * 100), oninput: e => { settings.stabilizer = +e.target.value / 100; saveSettings(); } })),
      row('选工具时自动切图层', '在固定层上时，选钢笔就跳到「墨线」层、选明暗就跳到「明暗」层；选中自己建的层时不会跳走。关掉后，所有工具都画在图层面板里选中的那一层', chk('autoLayer')),
      row('播放和视频显示台词字幕', null, chk('subtitles')),
      row('笔迹调试', '每次抬笔显示这一下画面变化了多少（排查线条跳动用）', chk('debugStroke')),
      row('新格子默认时长', null, defSel),
      row('帧率', '只影响帧数显示和导出', fpsSel),
      row('画布尺寸', `现在 ${W}×${H}。导出 Storyboarder 时会缩回 900 高`, projBase(P) < 2160 ? h('button', { onclick: () => resizeProjectDialog(P) }, '放大…') : h('span')),
      row('手势', '两指捏合/拖动 = 缩放和移动画布，两指轻点 = 撤销，三指轻点 = 重做。只用笔画画时，单根手指和手掌不会动画布', h('span')),
      row('存储', est || '数据存在本机浏览器', h('span'))),
    buttons: [{ label: '完成', value: null, primary: true }],
  });
}

/* ================= 顶栏与快捷键 ================= */
setIcon($('#btnHome'), 'home');
setIcon($('#btnUndo'), 'undo');
setIcon($('#btnRedo'), 'redo');
setIcon($('#btnFit'), 'fit');
setIcon($('#btnFlip'), 'flip');
setIcon($('#btnOnion'), 'onion');
setIcon($('#btnExport'), 'export');
setIcon($('#btnSettings'), 'gear');
setIcon($('#btnPanel'), 'panel');
setIcon($('#plPrev'), 'prev');
setIcon($('#plNext'), 'next');
$('#btnPlay').innerHTML = SVG(ICON.play) + '<span>播放</span>';

$('#btnHome').onclick = showHome;
$('#btnUndo').onclick = undo;
$('#btnRedo').onclick = redo;
$('#btnFit').onclick = fitView;
$('#btnFlip').onclick = () => { view.flip = !view.flip; $('#btnFlip').classList.toggle('on', view.flip); applyView(); };
$('#btnOnion').onclick = () => { settings.onion = !settings.onion; saveSettings(); $('#btnOnion').classList.toggle('on', settings.onion); renderOnion(); };
setIcon($('#btnGuides'), 'guides');
setIcon($('#btnAddLayer'), 'plus');
const guidesOn = () => Object.values(settings.guides || {}).some(Boolean);
$('#btnGuides').classList.toggle('on', guidesOn());
$('#btnGuides').onclick = () => {
  const g = settings.guides ||= {};
  const row = (key, title, sub) => h('div', { class: 'set-row' }, h('div', null, title, sub ? h('small', null, sub) : null),
    h('input', { type: 'checkbox', checked: !!g[key], onchange: e => { g[key] = e.target.checked; saveSettings(); drawOverlay(); $('#btnGuides').classList.toggle('on', guidesOn()); } }));
  dialog({
    title: '参考线（只是看，不会画进画里）', wide: true,
    body: h('div', null,
      row('thirds', '三分线', '构图用的井字线'),
      row('safe', '安全框', '实线 = 动作安全区 90%，虚线 = 字幕安全区 80%'),
      row('center', '中心十字'),
      row('scope', W / H < 2.3 ? '宽银幕遮幅 2.39:1' : '16:9 遮幅', '把画面上下（或左右）遮暗，看裁成别的画幅时的构图')),
    buttons: [{ label: '完成', value: null, primary: true }],
  });
};
$('#btnPlay').onclick = () => openPlayer(cur);
$('#btnExport').onclick = openExportMenu;
$('#btnSettings').onclick = openSettings;
$('#btnPanel').onclick = () => $('#editor').classList.toggle('panel-hidden');
$('#projName').onclick = async () => {
  const n = await askText('分镜名字', P.name); if (!n) return;
  P.name = n; $('#projName').textContent = n; saveMetaSoon();
};
$('#btnNew').onclick = newProjectDialog;
$('#btnImport').onclick = () => $('#fileZip').click();
$('#fileZip').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await importZip(f); await renderHome(); } catch (err) { console.error(err); dialog({ title: '导入失败', body: err.message }); }
});

window.addEventListener('keydown', e => {
  if (e.target.matches('input, textarea, select')) return;
  if (!$('#modal').classList.contains('hidden')) return;
  if (pl) {
    if (e.key === ' ') { e.preventDefault(); plToggle(); }
    else if (e.key === 'ArrowLeft') plStep(-1);
    else if (e.key === 'ArrowRight') plStep(1);
    else if (e.key === 'Escape') closePlayer();
    return;
  }
  if (!P) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (xf) commitTransform(); clearSelection(); }
  else if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); if (sel && !xf) { selectTool('select'); startTransform(); } }
  else if (mod) return;
  else if (xf && e.key === 'Enter') commitTransform();
  else if (xf && e.key === 'Escape') cancelTransform();
  else if (sel && e.key === 'Escape') clearSelection();
  else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) clearSelectionPixels();
  else if (e.key === ' ') { e.preventDefault(); spaceDown = true; }
  else if (e.key === 'ArrowLeft') gotoBoard(cur - 1);
  else if (e.key === 'ArrowRight') gotoBoard(cur + 1);
  else if (e.key === 'Enter') openPlayer(cur);
  else if (e.key.toLowerCase() === 'n') addBoard();
  else if (e.key === '[' || e.key === ']') {
    const t = tools[toolId]; t.size = sizeFromSlider(clamp(sliderFromSize(t.size) + (e.key === ']' ? 4 : -4), 0, 100)); saveTools(); renderTools();
  } else if (TOOL_KEYS[e.key.toLowerCase()]) selectTool(TOOL_KEYS[e.key.toLowerCase()]);
});
window.addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });

let resizeTimer, wasNarrow = window.innerWidth <= 900;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const narrow = window.innerWidth <= 900;
    if (narrow && !wasNarrow) $('#editor').classList.add('panel-hidden'); // 转到竖屏时先收起面板
    wasNarrow = narrow;
    if (P) fitView();
  }, 150);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && P) { if (stroke) endStroke(); if (xf) commitTransform(); flushBoard(); } });
window.addEventListener('pagehide', () => { if (P) flushBoard(); });

/* ================= 启动 ================= */
(async () => {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }
  const id = location.hash.slice(1);
  if (id && await db.getProject(id)) await openProject(id);
  else await renderHome();
})();
