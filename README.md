# 分镜本（Storyboard Pad）

给安卓平板用的轻量分镜网页应用（PWA），2026-11-30 为 Aya 的平板（Wacom MovinkPad Pro 14）做。不是 Storyboarder 的移植，而是能和它互通：导出的 zip 解压后能直接用电脑版 Storyboarder 打开，电脑上的项目打包成 zip 也能导回来。

- 纯静态文件，没有后端：`index.html`、`style.css`、`app.js`（主逻辑）、`db.js`（IndexedDB）、`zip.js`（zip 读写）、`psd.js`（PSD 读写）、`imgops.js`（填充桶、颜色转透明）、`sw.js`（离线缓存）、`manifest.webmanifest`、图标。
- 作品存在平板浏览器的 IndexedDB 里，不上传任何地方。
- 文件格式参考 Storyboarder（Aya 用的是 2.1.0）：`项目名/项目名.storyboarder` + `images/board-N-UID-{reference,fill,tone,pencil,ink,notes}.png`、`-thumbnail.png`、`-posterframe.jpg`；画布 900 高 × 900·比例 宽。
- 本机预览：上级目录 `.claude/launch.json` 里的 `storyboard-pad`（python http.server，端口 8765）。
- 改了文件后把 `sw.js` 里的 `CACHE` 版本号和 `index.html` 的 `?v=` 一起加 1；新加的 js 文件要写进 `sw.js` 的 `ASSETS`。
- 托管：GitHub Pages，https://ayab216.github.io/storyboard-pad/ （仓库 ayab216/storyboard-pad，main 分支根目录）。改完 `git push` 就会自动更新。不放 VPS（Aya 2026-11-30 说的）。

## 图层（2026-12-03 起）

- 每一格有自己的图层栈 `board.stack = [{ id, name, sb, visible, opacity, blend }]`（从下到上）。六个固定层的 id 就是 `reference/fill/tone/pencil/ink/notes`，自建层 id 是 `L` + 5 位随机码。像素存在 IndexedDB 的 `项目id/格uid/图层id`。旧项目没有 `stack`，打开时按原来全局的 `layerUI` 补成六个固定层。
- `sb` = 导出到 Storyboarder 时并入哪个固定层（Storyboarder 只有六个固定层）。导出时每个固定层 = 并入它的显示中图层合成；有自建层、混合模式或隐藏层的格子另外附一份分层 PSD，并写进这一格的 `link`。
- **导入时优先读 PSD**：在 Photoshop 里改过的格子，Storyboarder 会把自建图层全压进「参考」层，真正的分层只在 `link` 指向的 .psd 里。导入时如果 PSD 在 zip 里的修改时间不早于这一格的 `lastEdited`（留 15 分钟余量），就用 PSD 恢复图层（名字是固定层名的对应固定层，其他成为自建层，并入它下面最近的固定层；纯白「背景」层丢掉；图层组的隐藏/不透明度、图层蒙版、剪贴蒙版会算进像素）。否则用 Storyboarder 的 PNG。
- `psd.js` 只支持 8 位 RGB；读 raw/RLE/zip 压缩，写 RLE。PSD 里的调整图层、图层样式、智能对象读不出来（会当普通像素层或空层）。
- 景别/运镜存在 `board.shotSize` / `board.camMove`，导出时写成备注第一行 `【景别：特写｜运镜：推】`，导入时再拆出来。

## 工具

淡铅笔、铅笔、钢笔、马克笔、笔刷、喷枪、明暗、标注、橡皮、填充桶、套索填色（可切换成套索擦除）、选区（套索/矩形；变形 = 移动/缩放/拉伸/旋转/翻转，复制为新图层，填色，清除）、吸管、镜头（箭头/直线/画框）。有选区时所有画笔只画在选区里。图层 ⋯ 菜单里有混合模式、并入目标、上下移、复制、向下合并、颜色转透明（智能去底 / 只删相近颜色）、清空、删除；新建/删除/合并/排序都能撤销。顶栏「参考线」：三分线、安全框、中心十字、遮幅（只显示，不画进画里）。
