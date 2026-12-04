// 像素运算：填充桶、扩边、颜色转透明

// 从 (sx, sy) 开始找颜色相近的连通区域。比较时用预乘透明度的 RGBA，透明的地方都算同一种颜色
// 返回 { mask: Uint8Array(W*H)，1 = 要填, bbox: [x0, y0, x1, y1]（不含 x1/y1） } 或 null
export function floodMask(data, W, H, sx, sy, tol) {
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null;
  const pm = i => { const a = data[i + 3]; return [data[i] * a / 255, data[i + 1] * a / 255, data[i + 2] * a / 255, a]; };
  const seed = pm((sy * W + sx) * 4);
  const t = tol * 2.55;
  const same = p => {
    const i = p * 4, a = data[i + 3];
    if (Math.abs(a - seed[3]) > t) return false;
    return Math.abs(data[i] * a / 255 - seed[0]) <= t && Math.abs(data[i + 1] * a / 255 - seed[1]) <= t && Math.abs(data[i + 2] * a / 255 - seed[2]) <= t;
  };
  const mask = new Uint8Array(W * H);
  let x0 = sx, x1 = sx, y0 = sy, y1 = sy;
  const stack = [sx, sy];
  while (stack.length) {
    const y = stack.pop(), x = stack.pop();
    let l = x, r = x;
    const row = y * W;
    if (mask[row + x] || !same(row + x)) continue;
    while (l > 0 && !mask[row + l - 1] && same(row + l - 1)) l--;
    while (r < W - 1 && !mask[row + r + 1] && same(row + r + 1)) r++;
    for (let i = l; i <= r; i++) mask[row + i] = 1;
    if (l < x0) x0 = l; if (r > x1) x1 = r; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= H) continue;
      const nrow = ny * W;
      let inRun = false;
      for (let i = l; i <= r; i++) {
        const ok = !mask[nrow + i] && same(nrow + i);
        if (ok && !inRun) { stack.push(i, ny); inRun = true; } else if (!ok) inRun = false;
      }
    }
  }
  return { mask, bbox: [x0, y0, x1 + 1, y1 + 1] };
}

// 把选中区域向外扩 r 像素（填色时盖住线条边缘的半透明像素，不留白边）
export function dilate(mask, W, H, r, bbox) {
  if (r <= 0) return bbox;
  let [x0, y0, x1, y1] = bbox;
  for (let k = 0; k < r; k++) {
    const nx0 = Math.max(0, x0 - 1), ny0 = Math.max(0, y0 - 1), nx1 = Math.min(W, x1 + 1), ny1 = Math.min(H, y1 + 1);
    const add = [];
    for (let y = ny0; y < ny1; y++) {
      for (let x = nx0; x < nx1; x++) {
        const p = y * W + x; if (mask[p]) continue;
        if ((x > 0 && mask[p - 1] === 1) || (x < W - 1 && mask[p + 1] === 1) || (y > 0 && mask[p - W] === 1) || (y < H - 1 && mask[p + W] === 1)) add.push(p);
      }
    }
    for (const p of add) mask[p] = 2; // 先标 2，这一圈结束再统一变 1，免得一圈里连锁扩散
    for (const p of add) mask[p] = 1;
    x0 = nx0; y0 = ny0; x1 = nx1; y1 = ny1;
  }
  return [x0, y0, x1, y1];
}

// 颜色转透明。mode = 'smart'：像 GIMP 的「颜色到透明」，把底色从每个像素里"减掉"，线条边缘变成半透明，不留白边；
// mode = 'exact'：只删掉和目标颜色相近（容差 tol 0~100）的像素，边上留一点渐变。
// keep(i) 可选：返回 false 的像素不动（用于只处理选区内）
export function colorToAlpha(img, [tr, tg, tb], mode = 'smart', tol = 20, keep = null) {
  const d = img.data;
  const t = [tr / 255, tg / 255, tb / 255];
  const lim = tol * 2.55, soft = lim * 0.5 + 1;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (keep && !keep(i >> 2)) continue;
    if (mode === 'exact') {
      const dist = Math.max(Math.abs(d[i] - tr), Math.abs(d[i + 1] - tg), Math.abs(d[i + 2] - tb));
      if (dist <= lim) d[i + 3] = 0;
      else if (dist <= lim + soft) d[i + 3] = d[i + 3] * (dist - lim) / soft;
      continue;
    }
    const c = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
    let a = 0;
    for (let k = 0; k < 3; k++) {
      let ak = 0;
      if (c[k] > t[k]) ak = t[k] < 1 ? (c[k] - t[k]) / (1 - t[k]) : 0;
      else if (c[k] < t[k]) ak = t[k] > 0 ? (t[k] - c[k]) / t[k] : 0;
      if (ak > a) a = ak;
    }
    if (a < 1e-4) { d[i + 3] = 0; continue; }
    for (let k = 0; k < 3; k++) d[i + k] = Math.round(clamp01((c[k] - t[k]) / a + t[k]) * 255);
    d[i + 3] = Math.round(d[i + 3] * a);
  }
  return img;
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
