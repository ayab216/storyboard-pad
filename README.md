# 分镜本（Storyboard Pad）

给安卓平板用的轻量分镜网页应用（PWA），2026-11-30 为 Aya 的平板（Wacom MovinkPad Pro 14）做。不是 Storyboarder 的移植，而是能和它互通：导出的 zip 解压后能直接用电脑版 Storyboarder 打开，电脑上的项目打包成 zip 也能导回来。

- 纯静态文件，没有后端：`index.html`、`style.css`、`app.js`（主逻辑）、`db.js`（IndexedDB）、`zip.js`（zip 读写）、`psd.js`（PSD 读写）、`imgops.js`（填充桶、颜色转透明）、`sw.js`（离线缓存）、`manifest.webmanifest`、图标。
- 作品存在平板浏览器的 IndexedDB 里，不上传任何地方。
- 文件格式参考 Storyboarder（Aya 用的是 2.1.0）：`项目名/项目名.storyboarder` + `images/board-N-UID-{reference,fill,tone,pencil,ink,notes}.png`、`-thumbnail.png`、`-posterframe.jpg`。Storyboarder 的画布固定 900 高 × 900·比例 宽。
- 本机预览：上级目录 `.claude/launch.json` 里的 `storyboard-pad`（python http.server，端口 8765）。
- 改了文件后把 `sw.js` 里的 `CACHE` 版本号和 `index.html` 的 `?v=` 一起加 1；新加的 js 文件要写进 `sw.js` 的 `ASSETS`。
- 托管：GitHub Pages，https://ayab216.github.io/storyboard-pad/ （仓库 ayab216/storyboard-pad，main 分支根目录）。改完 `git push` 就会自动更新。不放 VPS（Aya 2026-11-30 说的）。

## 图层（2026-12-03 起）

- 每一格有自己的图层栈 `board.stack = [{ id, name, sb, visible, opacity, blend }]`（从下到上）。六个固定层的 id 就是 `reference/fill/tone/pencil/ink/notes`，自建层 id 是 `L` + 5 位随机码。像素存在 IndexedDB 的 `项目id/格uid/图层id`。旧项目没有 `stack`，打开时按原来全局的 `layerUI` 补成六个固定层。
- `sb` = 导出到 Storyboarder 时并入哪个固定层（Storyboarder 只有六个固定层）。导出时每个固定层 = 并入它的显示中图层合成；有自建层、混合模式或隐藏层的格子另外附一份分层 PSD，并写进这一格的 `link`。
- **导入时优先读 PSD**：在 Photoshop 里改过的格子，Storyboarder 会把自建图层全压进「参考」层，真正的分层只在 `link` 指向的 .psd 里。导入时如果 PSD 在 zip 里的修改时间不早于这一格的 `lastEdited`（留 15 分钟余量），就用 PSD 恢复图层（名字是固定层名的对应固定层，其他成为自建层，并入它下面最近的固定层；纯白「背景」层丢掉；图层组的隐藏/不透明度、图层蒙版、剪贴蒙版会算进像素）。否则用 Storyboarder 的 PNG。
- `psd.js` 只支持 8 位 RGB；读 raw/RLE/zip 压缩，写 RLE。PSD 里的调整图层、图层样式、智能对象读不出来（会当普通像素层或空层）。
- 景别/运镜存在 `board.shotSize` / `board.camMove`，导出时写成备注第一行 `【景别：特写｜运镜：推】`，导入时再拆出来。

## 画布尺寸与导出给 Umoupen（2026-12-03 起）

- 项目有 `base`（短边像素，没有就是 900）：新建时可选 900 / 1080（默认，16:9 = 1920×1080）/ 1440 / 2160。导入的 Storyboarder 项目是 900。
- 「放大画布」（项目列表 ⋯ 菜单、编辑器设置）：每格每层按比例重新采样后存回，重做缩略图和海报帧，再改 `base`。只能放大。读图层时本来就会拉伸到画布尺寸，所以中途失败也不会坏。
- 导出 Storyboarder 时总是缩回 900 高（`base≠900` 时不直接用原图，PNG、海报帧、PSD 都重新缩放）。
- **导出给 Umoupen**（Aya 电脑上改用 Umoupen）：`项目名-Umoupen.zip` = `PSD/001_1A.psd`（分层，图层名就是分镜本里的名字，隐藏层保留隐藏，空层不写）+ `PNG/001_1A.png`（合成）+ `镜头表.csv`（UTF-8 BOM：序号、镜头、开始秒、时长秒、帧数、开始帧、景别、运镜、台词、动作、备注）+ `说明.txt`。尺寸至少 1080 短边。Umoupen 不认 Storyboarder 格式；它导入 Aya 的 PSD 时曾只得到一张合成图（原因未明），所以同时给 PNG 和镜头表兜底。
- 动态分镜视频至少 1080p（Umoupen 能智能导入视频、按停留自动切格）。
- 实测（V3，81 格）：放大到 1080 约 18 秒；导出 Umoupen 约 18 秒、163 MB。

## 工具

淡铅笔、铅笔、钢笔、马克笔、笔刷、喷枪、明暗、标注、橡皮、填充桶、套索填色（可切换成套索擦除）、选区（套索/矩形；变形 = 移动/缩放/拉伸/旋转/翻转，复制为新图层，填色，清除）、吸管、镜头（箭头/直线/画框）。有选区时所有画笔只画在选区里。图层 ⋯ 菜单里有混合模式、并入目标、上下移、复制、向下合并、颜色转透明（智能去底 / 只删相近颜色）、清空、删除；新建/删除/合并/排序都能撤销。顶栏「参考线」：三分线、安全框、中心十字、遮幅（只显示，不画进画里）。
