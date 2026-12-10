# 璀璨圣诞树 · 点亮冬日心愿 🎄

一棵会发光的圣诞树，写给莉莉丝。

纯前端实现（Canvas 2D 手写透视投影），**零依赖、零构建**，直接打开 `index.html` 即可运行，也适合部署到 GitHub Pages。

![封面](assets/preview-cover.jpg)

![圣诞树 · 回忆漂浮在四周](assets/preview-tree.jpg)

![模式切换 · 树向四周散开成星光](assets/preview-morph.jpg)

![星光漂浮 · 星座与星环](assets/preview-float.jpg)

![圣诞布置](assets/preview-panel.jpg)

![回忆相册 · 拍立得墙](assets/preview-album.jpg)

![移动端](assets/preview-mobile.jpg)

## ✨ 特性

- **两种展示模式**
  - **圣诞树**：锥形针叶 + 螺旋灯串 + 糖果丝带 + 彩球 + 礼盒 + 旋转星芒 + 飘雪，新增极光光幕、地面倒影与沿灯串流动的光波
  - **星光漂浮**：数千颗 3D 粒子组成的星海，新增星座连线与三层缓慢反向旋转的星环
  - **切换动画**：圣诞树会向四周**散开成星光**（灯点带拖尾飞出、树身随后淡去），星光也会向中心**聚拢重新长成圣诞树**（灯点归位、树身渐显），配中心闪光与扩散 / 收拢的冲击环；动画途中再次切换会从当前进度平滑反向，`prefers-reduced-motion` 下则直接切换
  - 模式会写入本机设置，下次打开自动恢复
- **回忆相册（漂浮在圣诞树四周）**
  - 上传的照片会变成**拍立得小画框**，像挂饰一样环绕圣诞树漂浮：缓慢公转、轻轻上下浮动，绕到树后时自动变暗，转到树前时重新亮起
  - 直接点击画面里的照片画框即可放大查看，支持左右切换；相册为空时，树周围会先飘起 4 个虚线空画框，点一下就能上传
  - 相册面板改成拍立得墙：奶油卡纸、顶部胶带、烫金编号与日期，空相册有完整的引导页
  - 支持 JPG / PNG / WEBP，最多 8 张，自动压缩到 720px 长边后保存在本机 IndexedDB（不上传服务器）
  - 浏览器禁用 IndexedDB 时自动降级为「本次会话内存相册」，功能不中断
- **圣诞布置面板**
  - 「星光粒子」数量 400–6000，实时调节树周围星尘与漂浮星海的密度
  - 「礼物盒与彩球」数量 0–120 / 0–220，礼盒 A、礼盒 B、彩球可分别取色
  - 主色 / 点缀色、礼盒 / 彩球颜色会即时影响灯串、彩球、丝带、星尘与界面强调色
  - 6 套配色主题（经典金 / 玫瑰粉 / 冰晶蓝 / 梦幻紫 / 极光青 / 星河），切换时颜色平滑过渡
  - 氛围胶囊：飘雪、自动旋转、星光特效、**回忆漂浮**
- **封面**：烫金细边画框 + 四角装饰 + 缓慢旋转的星环，标题与星芒倒计时错落排布
- **保存此刻**：右上角相机按钮把当前画面导出为 PNG
- **设置持久化**：模式、数量、自定义颜色、氛围开关、相册照片都会记住
- **氛围**：飘雪、星尘、流星、极光、地面光晕与倒影、暗角与胶片颗粒
- **背景音乐**：Ikson《Christmas》，本地 mp3 循环播放，进入后自动淡入，可一键开关
- **交互**：拖动旋转（带惯性）、滚轮 / 双指缩放、点击照片查看回忆、按住让星光绽放
- **移动端适配**：竖屏构图、全宽面板、相册双列、漂浮画框自动收拢半径、支持触摸手势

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
| `mode` | 展示模式：`tree` / `float` | `?mode=float` |
| `auto` | 跳过封面自动进入 | `?auto=1` |
| `panel` | 打开圣诞布置面板 | `?panel=1` |
| `album` | 打开回忆相册 | `?album=1` |
| `nofx` | 静态预览模式（关闭动画，便于截图） | `?nofx=1` |

例如：`https://yvanshana645-byte.github.io/-/?theme=rose&mode=float`

## 📁 目录结构

```
.
├── index.html        # 页面结构：封面 / 主视觉 / 顶栏 / 布置面板 / 回忆相册
├── css/style.css     # 玻璃拟态 + 烫金 UI、双模式控件、响应式
├── js/
│   ├── app.js        # 交互、模式切换、主题与自定义配色、倒计时、渲染循环
│   ├── scene.js      # 圣诞树与星光粒子场景、透视投影、数量与配色
│   ├── themes.js     # 6 套配色与自定义颜色叠加
│   ├── album.js      # 回忆相册（IndexedDB 存储 / 压缩 / 大图查看）
│   └── audio.js      # 背景音乐播放（Ikson《Christmas》）
├── assets/           # 预览图与音频
│   └── audio/christmas-by-ikson.mp3
```

## 🎨 自定义

- 改标题：编辑 `index.html` 中的 `.title-name`（`莉莉丝`）与 `.brand-name`
- 改配色：编辑 `js/themes.js` 里的 `THEMES`（切换主题会重置自定义颜色）
- 改树的尺寸：编辑 `js/scene.js` 顶部的 `TREE`（`baseY` / `height` / `radius`）
- 改照片漂浮的半径 / 大小：编辑 `js/scene.js` 的 `buildPhotoCards()`（`baseRad`、`ringGap`、`w`）
- 改数量上限：编辑 `js/scene.js` 的 `COUNT_RANGE` 与 `index.html` 里对应滑杆的 `min` / `max`
- 改相册张数：编辑 `js/album.js` 顶部的 `MAX_PHOTOS`（默认 8）与 `MAX_SIDE`（压缩长边）

> 相册照片只保存在当前浏览器：清理浏览器站点数据或换设备后不可见。

## 📦 部署到 GitHub Pages

仓库已配置为 `main` 分支根目录直接发布，推送后稍等片刻即可访问：

<https://yvanshana645-byte.github.io/-/>

## 🎵 音乐

背景音乐：**Ikson – Christmas**（[ikson.com](https://ikson.com)），本地文件 `assets/audio/christmas-by-ikson.mp3`，仅用于个人页面，感谢作者的免费分享。

---

愿今夜的星光，落在你身旁。
