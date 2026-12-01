# 分镜本（Storyboard Pad）

给安卓平板用的轻量分镜网页应用（PWA），2026-11-30 为 Aya 的 Mooink 平板做。不是 Storyboarder 的移植，而是能和它互通：导出的 zip 解压后能直接用电脑版 Storyboarder 打开，电脑上的项目打包成 zip 也能导回来。

- 纯静态文件，没有后端：`index.html`、`style.css`、`app.js`（主逻辑）、`db.js`（IndexedDB）、`zip.js`（zip 读写）、`sw.js`（离线缓存）、`manifest.webmanifest`、图标。
- 作品存在平板浏览器的 IndexedDB 里，不上传任何地方。
- 文件格式参考 Storyboarder 3.0.0：`项目名/项目名.storyboarder` + `images/board-N-UID-{reference,fill,tone,pencil,ink,notes}.png`、`-thumbnail.png`、`-posterframe.jpg`；画布 900 高 × 900·比例 宽。导入时 `shot-generator` 层并进「参考」层。
- 本机预览：`.claude/launch.json` 里的 `storyboard-pad`（python http.server，端口 8765）。
- 改了文件后把 `sw.js` 里的 `CACHE` 版本号和 `index.html` 的 `?v=` 一起加 1。
- 托管：GitHub Pages，https://ayab216.github.io/storyboard-pad/ （仓库 ayab216/storyboard-pad，main 分支根目录）。改完 `git push` 就会自动更新。不放 VPS（Aya 2026-11-30 说的）。
