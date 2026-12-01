import * as db from './db.js';
import { makeZip, readZip } from './zip.js';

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
const LAYER_KEYS = LAYERS.map(l => l.key);
const LAYER_NAME = Object.fromEntries(LAYERS.map(l => [l.key, l.name]));

const DEFAULT_TOOLS = {
  light:  { name: '淡铅笔', layer: 'reference', color: '#8fb8e3', size: 5,  opacity: 0.8,  min: 0.35, smooth: 0.3 },
  pencil: { name: '铅笔',   layer: 'pencil',    color: '#2f2b28', size: 3.5, opacity: 0.85, min: 0.25, smooth: 0.3 },
  pen:    { name: '钢笔',   layer: 'ink',       color: '#111111', size: 6,  opacity: 1,    min: 0.12, smooth: 0.5 },
  brush:  { name: '笔刷',   layer: 'fill',      color: '#b9a48f', size: 40, opacity: 1,    min: 0.45, smooth: 0.35 },
  tone:   { name: '明暗',   layer: 'tone',      color: '#3c3a38', size: 50, opacity: 0.25, min: 0.6,  smooth: 0.35 },
  note:   { name: '标注',   layer: 'notes',     color: '#e0453a', size: 6,  opacity: 1,    min: 0.4,  smooth: 0.4 },
  eraser: { name: '橡皮',   layer: null,        color: '#000000', size: 40, opacity: 1,    min: 0.6,  smooth: 0.2 },
};
const TOOL_ORDER = ['light', 'pencil', 'pen', 'brush', 'tone', 'note', 'eraser'];
const TOOL_KEYS = { 1: 'light', 2: 'pencil', 3: 'pen', 4: 'brush', 5: 'tone', 6: 'note', e: 'eraser', b: 'pencil', p: 'pen' };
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

const settings = Object.assign({
  fingerDraw: false, penSeen: false, eraseAll: false, onion: false, timeScale: false,
  subtitles: true, loop: false, stabilizer: 1, recent: [],
}, JSON.parse(localStorage.getItem('sbpad.settings') || '{}'));
const saveSettings = () => localStorage.setItem('sbpad.settings', JSON.stringify(settings));

/* ================= 项目状态 ================= */
let P = null;          // 当前项目
let cur = 0;           // 当前格
let W = 1600, H = 900; // 画布像素
const layerCanvas = {}, layerCtx = {}, shadow = {};
let strokeCanvas, strokeCtx, previewCanvas, previewCtx, onionCanvas, onionCtx;
let activeLayer = 'pencil';
const dirty = new Set();
const undoStacks = new Map();
const thumbURL = new Map();
const view = { x: 0, y: 0, s: 1, flip: false };
let loadToken = 0;
let metaDirty = false;

const boardSize = ar => ar >= 1 ? [Math.round(900 * ar), 900] : [900, Math.round(900 / ar)];
const thumbSize = ar => [Math.floor(60 * ar) * 2, 120];
const dur = b => (b.duration != null && isFinite(b.duration)) ? Number(b.duration) : Number(P.defaultBoardTiming || 2000);
const defaultLayerUI = () => Object.fromEntries(LAYER_KEYS.map(k => [k, { visible: true, opacity: 1 }]));

function uid5() {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * 36)];
  return s;
}
function newUid(boards) { let u; do u = uid5(); while (boards.some(b => b.uid === u)); return u; }
function newBoard(boards, duration) {
  return { uid: newUid(boards), newShot: false, duration, dialogue: '', action: '', notes: '', layers: {}, lastEdited: Date.now(), lineMileage: 0 };
}
function shotLetter(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function computeShots(boards = P.boards) {
  let n = 0, l = 0;
  return boards.map((b, i) => { if (i === 0 || b.newShot) { n++; l = 0; } else l++; return n + shotLetter(l); });
}
function startTime(i) { let t = 0; for (let j = 0; j < i; j++) t += dur(P.boards[j]); return t; }
const totalTime = () => P.boards.reduce((s, b) => s + dur(b), 0);

/* ================= 合成预览（缩略图 + 海报帧） ================= */
async function makePreviews(sources, layerUI, w, hgt, ar) {
  const pc = mkCanvas(w, hgt); const c = pc.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, hgt);
  for (const k of LAYER_KEYS) {
    const s = sources[k]; if (!s) continue;
    c.globalAlpha = layerUI?.[k]?.opacity ?? 1;
    c.drawImage(s, 0, 0, w, hgt);
  }
  c.globalAlpha = 1;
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
  setSaveState('未保存');
  clearTimeout(flushTimer); flushTimer = setTimeout(flushBoard, 1200);
}
function flushBoard() {
  clearTimeout(flushTimer);
  flushChain = flushChain.then(doFlush).catch(e => { console.error(e); toast('保存失败：' + e.message, 4000); setSaveState('保存失败'); });
  return flushChain;
}
async function doFlush() {
  if (!P) return;
  if (dirty.size) {
    const b = P.boards[cur]; const pid = P.id;
    const layers = [...dirty]; dirty.clear();
    setSaveState('保存中…');
    const puts = await Promise.all(layers.map(async k => [bk(pid, b.uid, k), await canvasToBlob(layerCanvas[k])]));
    const { thumb, poster } = await makePreviews(layerCanvas, P.layerUI, W, H, P.aspectRatio);
    puts.push([bk(pid, b.uid, 'thumb'), thumb], [bk(pid, b.uid, 'poster'), poster]);
    await db.putBlobs(puts);
    b.lastEdited = Date.now(); metaDirty = true;
    setThumb(b.uid, thumb);
  }
  if (metaDirty) { metaDirty = false; P.updated = Date.now(); await db.putProject(P); }
  if (!dirty.size) setSaveState('已保存');
}
let metaTimer = null;
function saveMetaSoon() { metaDirty = true; clearTimeout(metaTimer); metaTimer = setTimeout(flushBoard, 600); }

/* ================= 画布 ================= */
const stage = $('#stage');
const paper = $('#paper');

function buildPaper() {
  paper.innerHTML = '';
  paper.style.width = W + 'px'; paper.style.height = H + 'px';
  for (const k of LAYER_KEYS) {
    const c = mkCanvas(W, H, 'layer'); c.dataset.layer = k;
    layerCanvas[k] = c; layerCtx[k] = c.getContext('2d'); shadow[k] = null;
    paper.append(c);
  }
  onionCanvas = mkCanvas(W, H, 'onion'); onionCtx = onionCanvas.getContext('2d'); paper.append(onionCanvas);
  strokeCanvas = mkCanvas(W, H); strokeCtx = strokeCanvas.getContext('2d'); // 不放进页面，只在内存里用
  previewCanvas = mkCanvas(W, H); previewCtx = previewCanvas.getContext('2d');
  applyLayerUI();
}
function getShadow(k) {
  if (!shadow[k]) { const c = mkCanvas(W, H); shadow[k] = { c, ctx: c.getContext('2d') }; }
  return shadow[k];
}
function applyLayerUI() {
  for (const k of LAYER_KEYS) {
    const ui = P.layerUI[k];
    layerCanvas[k].style.display = ui.visible ? '' : 'none';
    layerCanvas[k].style.opacity = ui.opacity;
  }
}
function applyView() {
  paper.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})` + (view.flip ? ` translate(${W}px,0) scale(-1,1)` : '');
}
function fitView() {
  const r = stage.getBoundingClientRect(); const pad = 20;
  view.s = Math.max(0.05, Math.min((r.width - pad * 2) / W, (r.height - pad * 2) / H));
  view.x = (r.width - W * view.s) / 2; view.y = (r.height - H * view.s) / 2;
  applyView();
}

async function loadBoard(i) {
  const token = ++loadToken;
  cur = clamp(i, 0, P.boards.length - 1);
  const b = P.boards[cur];
  highlightStrip(); renderPanel(); updateUndoButtons();
  const blobs = await Promise.all(LAYER_KEYS.map(k => db.getBlob(bk(P.id, b.uid, k))));
  const bmps = await Promise.all(blobs.map(bl => bl ? createImageBitmap(bl) : null));
  if (token !== loadToken) { bmps.forEach(x => x && x.close()); return; }
  LAYER_KEYS.forEach((k, j) => {
    layerCtx[k].clearRect(0, 0, W, H);
    if (bmps[j]) { layerCtx[k].drawImage(bmps[j], 0, 0, W, H); bmps[j].close(); }
  });
  await renderOnion();
  if (P.lastBoard !== cur) { P.lastBoard = cur; saveMetaSoon(); }
}
async function gotoBoard(i) {
  if (!P || i < 0 || i >= P.boards.length) return;
  if (stroke) endStroke();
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

function beginStroke(e) {
  const tool = tools[toolId];
  const isEraser = toolId === 'eraser';
  let targets;
  if (isEraser) {
    targets = settings.eraseAll ? LAYER_KEYS.filter(k => P.layerUI[k].visible) : [activeLayer];
    if (!targets.length) return;
  } else {
    targets = [tool.layer];
    if (activeLayer !== tool.layer) { activeLayer = tool.layer; renderLayers(); }
    if (!P.layerUI[tool.layer].visible) {
      P.layerUI[tool.layer].visible = true; applyLayerUI(); renderLayers(); saveMetaSoon();
      toast(`已打开「${LAYER_NAME[tool.layer]}」层`);
    }
  }
  for (const k of targets) { const s = getShadow(k); s.ctx.clearRect(0, 0, W, H); s.ctx.drawImage(layerCanvas[k], 0, 0); }
  stroke = {
    id: e.pointerId, ptype: e.pointerType, tool, isEraser, targets, events: 1, lastPressure: e.pressure || 0,
    rect: paper.getBoundingClientRect(), bbox: [Infinity, Infinity, -Infinity, -Infinity], mileage: 0,
  };
  if (isEraser) {
    for (const k of targets) {
      const c = layerCtx[k]; c.save();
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
  for (const ctx of strokeTargets()) { ctx.beginPath(); ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
  grow(p.x, p.y, p.w);
  schedulePreview();
}

// 把"落笔前的图层 + 这一笔"合成回图层（只重画笔迹所在的矩形）
// 画的过程中，笔迹最后一小段（中点→笔尖）先画在 previewCanvas 上临时显示，
// 抬笔时正式画进 strokeCanvas，两者形状完全一样，所以抬笔那一下画面不会变
function compositeStroke(s, r, src = strokeCanvas) {
  const k = s.tool.layer, ctx = layerCtx[k];
  ctx.save();
  ctx.clearRect(r.x, r.y, r.w, r.h);
  ctx.drawImage(shadow[k].c, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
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
    if (!s.mid) { const r = strokeRect(s); if (r) compositeStroke(s, r); return; }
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
    const dbg = settings.debugStroke && r ? layerCtx[s.tool.layer].getImageData(r.x, r.y, r.w, r.h) : null;
    if (r) compositeStroke(s, r);
    if (dbg) reportStrokeDiff(dbg, layerCtx[s.tool.layer].getImageData(r.x, r.y, r.w, r.h), s);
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
  if (!s.isEraser) b.layers[s.tool.layer] = true;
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
    const c = layerCtx[s.tool.layer];
    c.clearRect(0, 0, W, H); c.drawImage(shadow[s.tool.layer].c, 0, 0);
    strokeCtx.clearRect(0, 0, W, H);
  }
  stroke = null;
}

/* ================= 撤销 ================= */
function stackFor(uid) { let s = undoStacks.get(uid); if (!s) { s = { u: [], r: [] }; undoStacks.set(uid, s); } return s; }
function pushUndo(items) {
  const st = stackFor(P.boards[cur].uid);
  st.u.push(items); st.r.length = 0;
  const bytes = () => st.u.reduce((s, it) => s + it.reduce((a, i) => a + i.before.data.length * 2, 0), 0);
  while (st.u.length > 60 || (st.u.length > 1 && bytes() > 150e6)) st.u.shift();
  updateUndoButtons();
}
function undo() {
  if (!P || stroke) return;
  const st = stackFor(P.boards[cur].uid); const it = st.u.pop();
  if (!it) { toast('没有可以撤销的了'); return; }
  for (const i of it) layerCtx[i.layer].putImageData(i.before, i.x, i.y);
  st.r.push(it); markDirty(it.map(i => i.layer)); updateUndoButtons();
}
function redo() {
  if (!P || stroke) return;
  const st = stackFor(P.boards[cur].uid); const it = st.r.pop();
  if (!it) { toast('没有可以重做的了'); return; }
  for (const i of it) layerCtx[i.layer].putImageData(i.after, i.x, i.y);
  st.u.push(it); markDirty(it.map(i => i.layer)); updateUndoButtons();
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
  if (!P) return;
  const isTouch = e.pointerType === 'touch';
  if (e.pointerType === 'pen') {
    lastPenAt = performance.now();
    if (!settings.penSeen) { settings.penSeen = true; saveSettings(); }
    // 笔落下时屏幕上已有的触点都是手掌
    for (const id of touches.keys()) palms.add(id);
    touches.clear(); gesture = null;
  }
  if (isTouch && penOnly() && ((stroke && stroke.ptype !== 'touch') || performance.now() - lastPenAt < 600 || (e.width || 0) > 45)) {
    palms.add(e.pointerId); return;
  }
  if (isTouch) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (stroke) {
    // 手指在画时又来一根手指：转为手势
    if (isTouch && stroke.ptype === 'touch') { cancelStroke(); startGesture(); }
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
  beginStroke(e);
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

/* ================= 工具栏 ================= */
function selectTool(id) {
  toolId = id; localStorage.setItem('sbpad.tool', id);
  if (id !== 'eraser') activeLayer = tools[id].layer;
  renderTools(); renderLayers();
}
const sizeFromSlider = v => Math.round(0.5 * Math.pow(400, v / 100) * 10) / 10;
const sliderFromSize = s => Math.round(Math.log(s / 0.5) / Math.log(400) * 100);

function renderTools() {
  const el = $('#tools'); el.innerHTML = '';
  for (const id of TOOL_ORDER) {
    const t = tools[id];
    const btn = h('button', { class: 'tool' + (id === toolId ? ' on' : ''), title: t.name, onclick: () => selectTool(id) },
      icon(id), h('span', null, t.name));
    el.append(btn);
  }
  const t = tools[toolId];
  if (toolId === 'eraser') {
    el.append(h('button', {
      class: 'erase-mode' + (settings.eraseAll ? ' on' : ''),
      title: '切换：只擦当前层 / 擦所有可见层',
      onclick: () => { settings.eraseAll = !settings.eraseAll; saveSettings(); renderTools(); },
    }, settings.eraseAll ? '擦：全部层' : `擦：${LAYER_NAME[activeLayer]}层`));
  } else {
    el.append(h('button', { class: 'swatch-btn', title: '颜色', style: { background: t.color }, onclick: openColor }));
  }
  const sizeLabel = h('b', null, String(t.size));
  const opLabel = h('b', null, Math.round(t.opacity * 100) + '%');
  el.append(h('div', { class: 'sliders' },
    h('div', { class: 'vslider' }, sizeLabel,
      h('input', { type: 'range', min: 0, max: 100, value: sliderFromSize(t.size), oninput: e => { t.size = sizeFromSlider(+e.target.value); sizeLabel.textContent = t.size; saveTools(); } }),
      '大小'),
    toolId === 'eraser' ? null : h('div', { class: 'vslider' }, opLabel,
      h('input', { type: 'range', min: 5, max: 100, value: Math.round(t.opacity * 100), oninput: e => { t.opacity = +e.target.value / 100; opLabel.textContent = e.target.value + '%'; saveTools(); } }),
      '浓度')));
}

function openColor() {
  const t = tools[toolId];
  const pick = (c, close) => {
    t.color = c; saveTools();
    settings.recent = [c, ...settings.recent.filter(x => x !== c)].slice(0, 8); saveSettings();
    renderTools(); close && close();
  };
  const grid = (list, close) => h('div', { class: 'palette' }, list.map(c => h('button', {
    class: c.toLowerCase() === t.color.toLowerCase() ? 'on' : '', style: { background: c }, onclick: () => pick(c, close),
  })));
  dialog({
    title: `${t.name}的颜色`, buttons: [],
    body: h('div'),
    onOpen: (box, close) => {
      const body = box.querySelector('div');
      body.append(grid(PALETTE, close));
      if (settings.recent.length) body.append(h('div', { class: 'label', style: { margin: '14px 0 6px' } }, '最近用过'), grid(settings.recent, close));
      const inp = h('input', { type: 'color', value: t.color });
      body.append(h('div', { class: 'color-custom' }, inp, h('span', null, '自定义颜色'), h('div', { class: 'spacer' }),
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
  renderLayers();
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

function renderLayers() {
  if (!P) return;
  const el = $('#layers'); el.innerHTML = '';
  for (const L of [...LAYERS].reverse()) {
    const ui = P.layerUI[L.key];
    const op = h('span', { class: 'op' }, Math.round(ui.opacity * 100) + '%');
    const eye = h('button', { class: 'icon-btn', title: ui.visible ? '隐藏' : '显示', onclick: () => { ui.visible = !ui.visible; applyLayerUI(); renderLayers(); saveMetaSoon(); } });
    setIcon(eye, ui.visible ? 'eye' : 'eyeOff');
    const clr = h('button', { class: 'icon-btn', title: '清空这一层', onclick: () => clearLayer(L.key) }); setIcon(clr, 'trash');
    el.append(h('div', { class: 'layer' + (L.key === activeLayer ? ' active' : '') + (ui.visible ? '' : ' off') },
      eye,
      h('span', { class: 'lname', onclick: () => { activeLayer = L.key; renderLayers(); if (toolId === 'eraser') renderTools(); } }, L.name),
      h('input', { type: 'range', min: 0, max: 100, value: Math.round(ui.opacity * 100), oninput: e => {
        ui.opacity = +e.target.value / 100; op.textContent = e.target.value + '%'; applyLayerUI(); saveMetaSoon();
      }, onchange: () => { dirty.add(L.key); markDirty([]); } }),
      op, clr));
  }
}
async function clearLayer(k) {
  if (!(await confirmBox('清空图层', `清空这一格的「${LAYER_NAME[k]}」层？可以撤销。`, '清空'))) return;
  wholeLayerEdit(k, ctx => ctx.clearRect(0, 0, W, H));
  P.boards[cur].layers[k] = false;
}
$('#btnRefImg').onclick = () => $('#fileImg').click();
$('#fileImg').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const s = Math.min(W / bmp.width, H / bmp.height);
    const w = bmp.width * s, hh = bmp.height * s;
    wholeLayerEdit('reference', ctx => ctx.drawImage(bmp, (W - w) / 2, (H - hh) / 2, w, hh));
    bmp.close();
    P.boards[cur].layers.reference = true;
    P.layerUI.reference.visible = true; applyLayerUI(); renderLayers();
    toast('已放到「参考」层，可以调低这一层的透明度');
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
      h('div', { class: 'meta' }, h('b', null, shots[i]), h('span', null, fmtSec(d)))));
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
  await flushBoard();
  const b = newBoard(P.boards, P.defaultBoardTiming);
  const { thumb, poster } = await makePreviews({}, P.layerUI, W, H, P.aspectRatio);
  await db.putBlobs([[bk(P.id, b.uid, 'thumb'), thumb], [bk(P.id, b.uid, 'poster'), poster]]);
  setThumb(b.uid, thumb);
  P.boards.splice(cur + 1, 0, b); saveMetaSoon();
  renderStrip(); await gotoBoard(cur + 1);
}
async function duplicateBoard() {
  await flushBoard();
  const src = P.boards[cur];
  const b = { ...structuredClone(src), uid: newUid(P.boards), lastEdited: Date.now(), newShot: false };
  const parts = [...LAYER_KEYS, 'thumb', 'poster'];
  const blobs = await Promise.all(parts.map(k => db.getBlob(bk(P.id, src.uid, k))));
  await db.putBlobs(parts.map((k, j) => [bk(P.id, b.uid, k), blobs[j]]).filter(x => x[1]));
  if (blobs[LAYER_KEYS.length]) setThumb(b.uid, blobs[LAYER_KEYS.length]);
  P.boards.splice(cur + 1, 0, b); saveMetaSoon();
  renderStrip(); await gotoBoard(cur + 1);
  toast('已复制，可以在这一格上接着改');
}
async function deleteBoard() {
  if (P.boards.length <= 1) { toast('至少要留一格'); return; }
  if (!(await confirmBox('删除这一格', `删除第 ${cur + 1} 格（镜头 ${computeShots()[cur]}）？删除后不能恢复。`, '删除', true))) return;
  if (stroke) cancelStroke();
  dirty.clear(); clearTimeout(flushTimer);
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
async function exportStoryboarder(project = P) {
  if (project === P) await flushBoard();
  const base = safeName(project.name);
  const pr = busy('正在打包…');
  try {
    const files = []; const out = []; let time = 0;
    const shots = computeShots(project.boards);
    const durOf = b => (b.duration != null && isFinite(b.duration)) ? Number(b.duration) : Number(project.defaultBoardTiming || 2000);
    for (const [i, b] of project.boards.entries()) {
      pr.set(`正在打包第 ${i + 1} / ${project.boards.length} 格…`);
      const url = `board-${i + 1}-${b.uid}.png`;
      const layers = {};
      for (const k of LAYER_KEYS) {
        if (!b.layers?.[k]) continue;
        const blob = await db.getBlob(bk(project.id, b.uid, k)); if (!blob) continue;
        const lu = url.replace('.png', `-${k}.png`);
        layers[k] = { url: lu, opacity: project.layerUI?.[k]?.opacity ?? 1 };
        files.push({ name: `${base}/images/${lu}`, data: blob });
      }
      const thumb = await db.getBlob(bk(project.id, b.uid, 'thumb'));
      const poster = await db.getBlob(bk(project.id, b.uid, 'poster'));
      if (thumb) files.push({ name: `${base}/images/${url.replace('.png', '-thumbnail.png')}`, data: thumb });
      if (poster) files.push({ name: `${base}/images/${url.replace('.png', '-posterframe.jpg')}`, data: poster });
      const d = durOf(b);
      const o = { uid: b.uid, url, newShot: !!b.newShot, lastEdited: b.lastEdited || Date.now(), layers, number: i + 1, shot: shots[i], time, duration: d, lineMileage: b.lineMileage || 0 };
      if (b.dialogue) o.dialogue = b.dialogue;
      if (b.action) o.action = b.action;
      if (b.notes) o.notes = b.notes;
      out.push(o); time += d;
    }
    const json = { version: '3.0.0', aspectRatio: project.aspectRatio, fps: project.fps || 24, defaultBoardTiming: project.defaultBoardTiming || 2000, boards: out };
    files.unshift({ name: `${base}/${base}.storyboarder`, data: JSON.stringify(json, null, 2) });
    pr.set('正在生成 zip…');
    const zip = await makeZip(files);
    download(zip, `${base}.zip`);
    toast('已导出。在电脑上解压后，用 Storyboarder 打开里面的 .storyboarder 文件', 4500);
  } finally { pr.close(); }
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
    const vw = W - (W % 2), vh = H - (H % 2);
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
  await flushBoard();
  const { canvas } = await makePreviews(layerCanvas, P.layerUI, W, H, P.aspectRatio);
  download(await canvasToBlob(canvas), `${safeName(P.name)}-${computeShots()[cur]}.png`);
}

function openExportMenu() {
  dialog({
    title: '导出', buttons: [{ label: '关闭', value: null }],
    body: h('div', { class: 'menu' },
      h('button', { 'data-v': 'sb' }, '导出 Storyboarder 项目（.zip）', h('small', null, '在电脑上解压，用 Storyboarder 打开继续精修；也是备份的好办法')),
      h('button', { 'data-v': 'video' }, '导出动态分镜视频', h('small', null, '按每格时长生成视频，可选烧入台词字幕')),
      h('button', { 'data-v': 'png' }, '导出当前格图片（PNG）', h('small', null, '所有图层合成后的这一格'))),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => {
      close(null);
      ({ sb: () => exportStoryboarder(), video: exportVideo, png: exportBoardPNG })[b.dataset.v]();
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
    };
    const tmp = Object.fromEntries(LAYER_KEYS.map(k => [k, mkCanvas(w, hh)]));
    const fileAt = async url => url ? (await z.get(dir + 'images/' + url)) || (await z.get(dir + url)) : null;
    let opacitySet = false;
    for (const [i, sb] of data.boards.entries()) {
      pr.set(`正在导入第 ${i + 1} / ${data.boards.length} 格…`);
      const b = {
        uid: sb.uid && !proj.boards.some(x => x.uid === sb.uid) ? String(sb.uid) : newUid(proj.boards),
        newShot: !!sb.newShot,
        duration: sb.duration != null && isFinite(Number(sb.duration)) ? Number(sb.duration) : proj.defaultBoardTiming,
        dialogue: sb.dialogue || '', action: sb.action || '', notes: sb.notes || '',
        layers: {}, lastEdited: sb.lastEdited || Date.now(), lineMileage: Number(sb.lineMileage) || 0,
      };
      const src = {};
      for (const [k, l] of Object.entries(sb.layers || {})) if (l && l.url) src[k] = l.url;
      if (!src.fill && sb.url && !Object.keys(src).length) src.fill = sb.url; // 老版本只有一张主图
      const puts = []; const sources = {};
      for (const k of LAYER_KEYS) {
        const c = tmp[k]; const cx = c.getContext('2d'); cx.clearRect(0, 0, w, hh);
        let has = false;
        const urls = k === 'reference' ? [src['shot-generator'], src.reference] : [src[k]];
        for (const u of urls) {
          const bytes = await fileAt(u); if (!bytes) continue;
          try {
            const bmp = await createImageBitmap(new Blob([bytes]));
            cx.drawImage(bmp, 0, 0, w, hh); bmp.close(); has = true;
          } catch { /* 坏图跳过 */ }
        }
        if (!has) continue;
        b.layers[k] = true; sources[k] = c;
        puts.push([bk(proj.id, b.uid, k), await canvasToBlob(c)]);
        if (!opacitySet && sb.layers?.[k]?.opacity != null) proj.layerUI[k].opacity = clamp(Number(sb.layers[k].opacity) || 1, 0, 1);
      }
      opacitySet = opacitySet || Object.keys(sources).length > 0;
      const { thumb, poster } = await makePreviews(sources, proj.layerUI, w, hh, ar);
      puts.push([bk(proj.id, b.uid, 'thumb'), thumb], [bk(proj.id, b.uid, 'poster'), poster]);
      await db.putBlobs(puts);
      proj.boards.push(b);
    }
    if (!proj.boards.length) proj.boards.push(newBoard([], proj.defaultBoardTiming));
    await db.putProject(proj);
    toast(`已导入「${proj.name}」，共 ${proj.boards.length} 格`);
    return proj.id;
  } finally { pr.close(); }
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
      h('button', { 'data-v': 'delete', style: { color: '#b8402f' } }, '删除这个分镜')),
    onOpen: (box, close) => box.querySelectorAll('.menu button').forEach(b => b.onclick = () => close(b.dataset.v)),
  });
  if (v === 'rename') {
    const n = await askText('重命名', p.name); if (!n) return;
    p.name = n; p.updated = Date.now(); await db.putProject(p); renderHome();
  } else if (v === 'export') {
    await exportStoryboarder(p);
  } else if (v === 'delete') {
    if (!(await confirmBox('删除分镜', `确定删除「${p.name}」？这个设备上的所有格子都会被删掉，不能恢复。建议先导出备份。`, '删除', true))) return;
    await db.deleteProject(p.id); toast('已删除'); renderHome();
  }
}

async function newProjectDialog() {
  let ratio = 16 / 9, timing = 2000;
  const name = h('input', { type: 'text', value: '', placeholder: '比如：毕设 第三场' });
  const ratioRow = h('div', { class: 'opt-row' }, RATIOS.map(r => h('button', { class: r.v === ratio ? 'on' : '', onclick: e => {
    ratio = r.v; ratioRow.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.target.classList.add('on');
  } }, r.label)));
  const timingRow = h('div', { class: 'opt-row' }, [1000, 1500, 2000, 3000].map(t => h('button', { class: t === timing ? 'on' : '', onclick: e => {
    timing = t; timingRow.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.target.classList.add('on');
  } }, t / 1000 + ' 秒')));
  const ok = await dialog({
    title: '新建分镜',
    body: h('div', null,
      h('div', { class: 'field' }, h('div', { class: 'label' }, '名字'), name),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '画幅比例（建好后不能改）'), ratioRow),
      h('div', { class: 'field' }, h('div', { class: 'label' }, '每格默认时长'), timingRow)),
    buttons: [{ label: '取消', value: false }, { label: '开始画', value: true, primary: true }],
    onOpen: () => name.focus(),
  });
  if (!ok) return;
  const proj = {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.value.trim() || `分镜 ${new Date().toLocaleDateString('zh-CN')}`,
    aspectRatio: ratio, fps: 24, defaultBoardTiming: timing, created: Date.now(), updated: Date.now(),
    layerUI: defaultLayerUI(), boards: [], lastBoard: 0,
  };
  proj.boards.push(newBoard([], timing));
  const [w, hh] = boardSize(ratio);
  const { thumb, poster } = await makePreviews({}, proj.layerUI, w, hh, ratio);
  await db.putBlobs([[bk(proj.id, proj.boards[0].uid, 'thumb'), thumb], [bk(proj.id, proj.boards[0].uid, 'poster'), poster]]);
  await db.putProject(proj);
  navigator.storage?.persist?.();
  await openProject(proj.id);
}

async function openProject(id) {
  const p = await db.getProject(id); if (!p) { toast('找不到这个项目'); return; }
  P = p; P.layerUI = Object.assign(defaultLayerUI(), P.layerUI || {});
  [W, H] = boardSize(P.aspectRatio);
  undoStacks.clear(); dirty.clear();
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
  activeLayer = toolId === 'eraser' ? 'pencil' : tools[toolId].layer;
  renderTools();
  cur = clamp(P.lastBoard || 0, 0, P.boards.length - 1);
  renderStrip();
  await loadBoard(cur);
  requestAnimationFrame(() => { fitView(); scrollStripTo(cur); });
  history.replaceState(null, '', '#' + P.id);
}
async function showHome() {
  if (P) { if (stroke) endStroke(); await flushBoard(); }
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
      row('播放和视频显示台词字幕', null, chk('subtitles')),
      row('笔迹调试', '每次抬笔显示这一下画面变化了多少（排查线条跳动用）', chk('debugStroke')),
      row('新格子默认时长', null, defSel),
      row('帧率', '只影响帧数显示和导出', fpsSel),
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
  else if (mod) return;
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
document.addEventListener('visibilitychange', () => { if (document.hidden && P) { if (stroke) endStroke(); flushBoard(); } });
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
