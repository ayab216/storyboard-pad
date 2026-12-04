// PSD 读写（只处理 8 位 RGB）
// 读：raw / RLE / zip 压缩的图层，处理图层组的隐藏和不透明度、图层蒙版、剪贴蒙版，输出整张画布大小的 RGBA
// 写：每层一个 RLE 压缩的图层 + 合成图，Photoshop / Clip Studio / Storyboarder 都能打开

const BLEND_IN = {
  norm: 'normal', 'mul ': 'multiply', scrn: 'screen', over: 'overlay', dark: 'darken', lite: 'lighten',
  'div ': 'color-dodge', idiv: 'color-burn', hLit: 'hard-light', sLit: 'soft-light', diff: 'difference',
  smud: 'exclusion', 'hue ': 'hue', 'sat ': 'saturation', colr: 'color', 'lum ': 'luminosity',
  lbrn: 'multiply', lddg: 'screen', dkCl: 'darken', lgCl: 'lighten', vLit: 'hard-light', lLit: 'hard-light',
  pLit: 'hard-light', hMix: 'hard-light', fsub: 'difference', fdiv: 'color-dodge', diss: 'normal',
};
const BLEND_OUT = {
  normal: 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite',
  'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff',
  exclusion: 'smud', hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ',
};

function decodeLegacyName(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* 不是 UTF-8 */ }
  try { return new TextDecoder('gbk').decode(bytes); } catch { return String.fromCharCode(...bytes); }
}

function unpackBits(src, s, e, dst, d, n) {
  while (n > 0 && s < e) {
    let c = src[s++]; if (c > 127) c -= 256;
    if (c >= 0) {
      const k = Math.min(c + 1, n);
      dst.set(src.subarray(s, s + k), d); s += c + 1; d += k; n -= k;
    } else if (c !== -128) {
      const k = Math.min(1 - c, n);
      dst.fill(src[s++], d, d + k); d += k; n -= k;
    }
  }
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decodeChannel(u8, start, end, w, h, ver) {
  const out = new Uint8Array(w * h);
  if (w <= 0 || h <= 0 || end - start < 2) return out;
  const comp = (u8[start] << 8) | u8[start + 1];
  const s = start + 2;
  if (comp === 0) out.set(u8.subarray(s, Math.min(end, s + w * h)));
  else if (comp === 1) unpackBits(u8, s + h * (ver === 2 ? 4 : 2), end, out, 0, w * h);
  else if (comp === 2 || comp === 3) {
    const raw = await inflate(u8.subarray(s, end));
    out.set(raw.subarray(0, w * h));
    if (comp === 3) for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) out[y * w + x] = (out[y * w + x] + out[y * w + x - 1]) & 255;
  }
  return out;
}

// 返回 { width, height, layers: [{ name, visible, opacity, blend, group, data: Uint8ClampedArray(width*height*4) | null }] }，从下到上
export async function readPSD(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const str4 = o => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  if (str4(0) !== '8BPS') throw new Error('不是 PSD 文件');
  const ver = dv.getUint16(4);
  if (ver !== 1 && ver !== 2) throw new Error('不认识的 PSD 版本');
  const H = dv.getUint32(14), W = dv.getUint32(18), depth = dv.getUint16(22), mode = dv.getUint16(24);
  if (depth !== 8 || mode !== 3) throw new Error('只支持 8 位 RGB 的 PSD');
  const len = o => ver === 2 ? dv.getUint32(o) * 4294967296 + dv.getUint32(o + 4) : dv.getUint32(o);
  const L = ver === 2 ? 8 : 4;
  let o = 26;
  o += 4 + dv.getUint32(o); // 颜色模式数据
  o += 4 + dv.getUint32(o); // 图像资源
  const lmLen = len(o); o += L;
  if (!lmLen) return { width: W, height: H, layers: [] };
  const liLen = len(o); o += L;
  if (!liLen) return { width: W, height: H, layers: [] };
  const count = Math.abs(dv.getInt16(o)); o += 2;

  const recs = [];
  for (let i = 0; i < count; i++) {
    const t = dv.getInt32(o), l = dv.getInt32(o + 4), b = dv.getInt32(o + 8), r = dv.getInt32(o + 12); o += 16;
    const nc = dv.getUint16(o); o += 2;
    const chans = [];
    for (let k = 0; k < nc; k++) { chans.push({ id: dv.getInt16(o), len: len(o + 2) }); o += 2 + L; }
    o += 4; // 8BIM
    const blendKey = str4(o); o += 4;
    const opacity = u8[o], clip = u8[o + 1], flags = u8[o + 2]; o += 4;
    const extraLen = dv.getUint32(o); o += 4;
    const extraEnd = o + extraLen;
    let e = o;
    const mLen = dv.getUint32(e); e += 4;
    let mask = null;
    if (mLen >= 18) mask = { t: dv.getInt32(e), l: dv.getInt32(e + 4), b: dv.getInt32(e + 8), r: dv.getInt32(e + 12), def: u8[e + 16], flags: u8[e + 17] };
    e += mLen;
    e += 4 + dv.getUint32(e); // 混合范围
    const nl = u8[e];
    let name = decodeLegacyName(u8.subarray(e + 1, e + 1 + nl));
    e += ((1 + nl + 3) >> 2) << 2;
    let section = 0;
    while (e + 12 <= extraEnd) {
      const sig = str4(e); if (sig !== '8BIM' && sig !== '8B64') break;
      const key = str4(e + 4); const ln = dv.getUint32(e + 8); const d = e + 12;
      if (key === 'luni') {
        const n = dv.getUint32(d); let s = '';
        for (let k = 0; k < n; k++) { const c = dv.getUint16(d + 4 + k * 2); if (c) s += String.fromCharCode(c); }
        name = s;
      } else if (key === 'lsct' || key === 'lsdk') section = dv.getUint32(d);
      e = d + ln + (ln & 1);
    }
    o = extraEnd;
    recs.push({ t, l, b, r, chans, blend: BLEND_IN[blendKey] || 'normal', opacity: opacity / 255, clip, hidden: !!(flags & 2), mask, name, section });
  }

  // 通道图像数据
  for (const rec of recs) {
    for (const ch of rec.chans) {
      const start = o, end = o + ch.len; o = end;
      let w = rec.r - rec.l, h = rec.b - rec.t;
      if (ch.id === -2) { if (!rec.mask) continue; w = rec.mask.r - rec.mask.l; h = rec.mask.b - rec.mask.t; }
      if (ch.id < -2 || ch.id > 2) continue;
      ch.data = await decodeChannel(u8, start, end, w, h, ver);
    }
  }

  // 从上往下走一遍，算出图层组的隐藏和不透明度
  const groups = []; const flat = [];
  for (let i = recs.length - 1; i >= 0; i--) {
    const rec = recs[i];
    if (rec.section === 1 || rec.section === 2) { groups.push(rec); continue; }
    if (rec.section === 3) { groups.pop(); continue; }
    let visible = !rec.hidden, op = rec.opacity;
    for (const g of groups) { if (g.hidden) visible = false; op *= g.opacity; }
    flat.push({ rec, visible, opacity: op, group: groups.map(g => g.name).join('/') });
  }
  flat.reverse();

  const layers = [];
  let clipBase = null;
  for (const { rec, visible, opacity, group } of flat) {
    const lw = rec.r - rec.l, lh = rec.b - rec.t;
    let data = null;
    if (lw > 0 && lh > 0 && lw * lh > 1) { // Storyboarder 把空图层存成 1×1
      data = new Uint8ClampedArray(W * H * 4);
      const ch = id => rec.chans.find(c => c.id === id)?.data;
      const R = ch(0), G = ch(1), B = ch(2), A = ch(-1), M = ch(-2);
      const mk = rec.mask && M && !(rec.mask.flags & 2) ? rec.mask : null;
      const mw = mk ? mk.r - mk.l : 0;
      const y0 = Math.max(0, rec.t), y1 = Math.min(H, rec.b), x0 = Math.max(0, rec.l), x1 = Math.min(W, rec.r);
      let any = false;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const si = (y - rec.t) * lw + (x - rec.l), di = (y * W + x) * 4;
          let a = A ? A[si] : 255;
          if (mk && a) {
            const inside = x >= mk.l && x < mk.r && y >= mk.t && y < mk.b;
            a = a * (inside ? M[(y - mk.t) * mw + (x - mk.l)] : mk.def) / 255;
          }
          if (!a) continue;
          data[di] = R ? R[si] : 0; data[di + 1] = G ? G[si] : 0; data[di + 2] = B ? B[si] : 0; data[di + 3] = a;
          any = true;
        }
      }
      if (!any) data = null;
    }
    if (rec.clip && clipBase) {
      if (data) {
        const bd = clipBase.data;
        for (let i = 3; i < data.length; i += 4) data[i] = bd ? data[i] * bd[i] / 255 : 0;
      }
    } else clipBase = { data };
    layers.push({ name: rec.name || '图层', visible, opacity, blend: rec.blend, group, clipped: !!rec.clip, data });
  }
  return { width: W, height: H, layers };
}

/* ---------- 写 ---------- */
class Out {
  constructor() { this.a = new Uint8Array(1 << 20); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  u8(v) { this.need(1); this.a[this.n++] = v & 255; }
  u16(v) { this.need(2); this.a[this.n++] = (v >> 8) & 255; this.a[this.n++] = v & 255; }
  i16(v) { this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.need(4); this.a[this.n++] = (v >>> 24) & 255; this.a[this.n++] = (v >>> 16) & 255; this.a[this.n++] = (v >>> 8) & 255; this.a[this.n++] = v & 255; }
  i32(v) { this.u32(v >>> 0); }
  str(s) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); }
  bytes(b) { this.need(b.length); this.a.set(b, this.n); this.n += b.length; }
  set32(at, v) { this.a[at] = (v >>> 24) & 255; this.a[at + 1] = (v >>> 16) & 255; this.a[at + 2] = (v >>> 8) & 255; this.a[at + 3] = v & 255; }
  done() { return this.a.slice(0, this.n); }
}

// 把一行（从 src[off] 起，每隔 step 取一个）用 PackBits 压缩写进 out，返回写了多少字节
function packRow(src, off, step, n, out) {
  const begin = out.n;
  let i = 0;
  while (i < n) {
    let run = 1;
    const v = src[off + i * step];
    while (i + run < n && run < 128 && src[off + (i + run) * step] === v) run++;
    if (run >= 3) { out.u8(257 - run); out.u8(v); i += run; continue; }
    let lit = 0;
    const s = i;
    while (i < n && lit < 128) {
      const a = src[off + i * step];
      if (i + 2 < n && src[off + (i + 1) * step] === a && src[off + (i + 2) * step] === a) break;
      i++; lit++;
    }
    out.u8(lit - 1);
    for (let k = s; k < s + lit; k++) out.u8(src[off + k * step]);
  }
  return out.n - begin;
}

// 把 RGBA 数据的一个通道（c=0..3）在矩形里 RLE 压缩，返回字节
function rleChannel(data, W, c, x0, y0, w, h) {
  const out = new Out();
  out.u16(1);
  const countsAt = out.n;
  for (let y = 0; y < h; y++) out.u16(0);
  for (let y = 0; y < h; y++) {
    const n = packRow(data, ((y0 + y) * W + x0) * 4 + c, 4, w, out);
    out.a[countsAt + y * 2] = (n >> 8) & 255; out.a[countsAt + y * 2 + 1] = n & 255;
  }
  return out.done();
}

function alphaBox(data, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++) {
      if (data[row + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    }
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

// layers: [{ name, visible, opacity, blend, data: Uint8ClampedArray(W*H*4) | null }]，从下到上
// composite: 合成图 RGBA（W*H*4）
export function writePSD(W, H, layers, composite) {
  const out = new Out();
  out.str('8BPS'); out.u16(1); out.u32(0); out.u16(0); out.u16(3); out.u32(H); out.u32(W); out.u16(8); out.u16(3);
  out.u32(0); // 颜色模式数据
  out.u32(0); // 图像资源

  const lmAt = out.n; out.u32(0);
  const liAt = out.n; out.u32(0);
  out.i16(layers.length);
  const chanData = [];
  for (const L of layers) {
    const box = L.data ? alphaBox(L.data, W, H) : null;
    const [x0, y0, x1, y1] = box || [0, 0, 0, 0];
    const w = x1 - x0, h = y1 - y0;
    const chans = [[-1, 3], [0, 0], [1, 1], [2, 2]].map(([id, c]) => [id, box ? rleChannel(L.data, W, c, x0, y0, w, h) : new Uint8Array([0, 0])]);
    chanData.push(chans);
    out.i32(y0); out.i32(x0); out.i32(y1); out.i32(x1);
    out.u16(4);
    for (const [id, bytes] of chans) { out.i16(id); out.u32(bytes.length); }
    out.str('8BIM'); out.str(BLEND_OUT[L.blend] || 'norm');
    out.u8(Math.round((L.opacity ?? 1) * 255)); out.u8(0); out.u8(L.visible === false ? 2 : 0); out.u8(0);
    const exAt = out.n; out.u32(0);
    out.u32(0); // 蒙版
    out.u32(0); // 混合范围
    const name = String(L.name || '图层');
    const ascii = name.replace(/[^\x20-\x7e]/g, '_').slice(0, 31);
    out.u8(ascii.length); out.str(ascii);
    for (let p = (1 + ascii.length) % 4; p && p < 4; p++) out.u8(0);
    const units = [...name].join('');
    out.str('8BIM'); out.str('luni');
    const ulen = 4 + units.length * 2;
    out.u32(ulen + (ulen % 4 ? 4 - (ulen % 4) : 0));
    out.u32(units.length);
    for (let k = 0; k < units.length; k++) out.u16(units.charCodeAt(k));
    for (let p = ulen % 4; p && p < 4; p++) out.u8(0);
    out.set32(exAt, out.n - exAt - 4);
  }
  for (const chans of chanData) for (const [, bytes] of chans) out.bytes(bytes);
  if ((out.n - liAt - 4) % 2) out.u8(0);
  out.set32(liAt, out.n - liAt - 4);
  out.u32(0); // 全局图层蒙版
  out.set32(lmAt, out.n - lmAt - 4);

  // 合成图：RLE，三个通道
  out.u16(1);
  const countsAt = out.n;
  for (let i = 0; i < 3 * H; i++) out.u16(0);
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < H; y++) {
      const n = packRow(composite, y * W * 4 + c, 4, W, out);
      const at = countsAt + (c * H + y) * 2;
      out.a[at] = (n >> 8) & 255; out.a[at + 1] = n & 255;
    }
  }
  return out.done();
}
