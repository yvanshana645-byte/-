# To 莉莉丝 · 璀璨圣诞树 🎄

一棵会发光的圣诞树，写给莉莉丝。

纯前端实现（Canvas 2D 手写透视投影），**零依赖、零构建**，直接打开 `index.html` 即可运行，也适合部署到 GitHub Pages。

![封面](assets/preview-cover.png)

![圣诞树](assets/preview-tree.png)

![粉色主题](assets/preview-pink.png)

## ✨ 特性

- **伪 3D 圣诞树**：锥形针叶 + 双螺旋灯串 + 散落彩灯 + 彩球 + 礼盒 + 旋转星芒，全部由 Canvas 实时绘制
- **右上角「圣诞布置」配色开关**：经典金、玫瑰粉、冰晶蓝、梦幻紫、极光青、星河 6 套主题，切换时颜色平滑过渡
- **首页标题 `To 莉莉丝`**：烫金渐变 + 流光动画 + 倒计时
- **氛围**：飘雪、星尘、流星、地面光晕、暗角与胶片颗粒
- **实时合成音乐**：WebAudio 八音盒版《Jingle Bells》，可一键开关（无需音频文件）
- **交互**：拖动旋转（带惯性）、滚轮 / 双指缩放、点击 / 长按让星光绽放、自动旋转
- **移动端适配**：竖屏构图、面板自适应、支持触摸手势

## 🚀 本地运行

```bash
# 任意静态服务器均可
python -m http.server 8080
# 打开 http://localhost:8080/
```

> 由于使用了 ES Module，请通过 HTTP 访问，不要直接双击 `index.html`。

## 🔗 URL 参数

| 参数 | 说明 | 示例 |
| --- | --- | --- |
| `theme` | 指定配色：`classic` / `rose` / `ice` / `violet` / `aurora` / `galaxy` | `?theme=rose` |
| `auto` | 跳过封面自动进入 | `?auto=1` |

例如：`https://yvanshana645-byte.github.io/-/?theme=rose`

## 📁 目录结构

```
.
├── index.html        # 页面结构：封面、右上角布置面板、Canvas
├── css/style.css     # 玻璃拟态 UI、标题流光、响应式
├── js/
│   ├── app.js        # 交互、主题切换、音乐、倒计时、渲染循环
│   ├── scene.js      # 圣诞树几何、透视投影、粒子与辉光绘制
│   ├── themes.js     # 6 套配色与平滑插值
│   └── audio.js      # WebAudio 八音盒编曲
└── assets/           # 预览图
```

## 🎨 自定义

- 改标题：编辑 `index.html` 中的 `.title-name`（`莉莉丝`）与 `.title-to`
- 改配色：编辑 `js/themes.js` 里的 `THEMES`
- 改树的尺寸：编辑 `js/scene.js` 顶部的 `TREE`（`baseY` / `height` / `radius`）

## 📦 部署到 GitHub Pages

仓库已配置为 `main` 分支根目录直接发布，推送后稍等片刻即可访问：

<https://yvanshana645-byte.github.io/-/>

---

愿今夜的星光，落在你身旁。
