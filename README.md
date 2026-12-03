# Desktop Cat

一只住在 macOS 桌面上的猫。透明无边框窗口、永远置顶、点击穿透；可以摸、可以喂，会自己散步，犯困了会睡觉。

![预览](assets/sprites/cat-idle.png)

## 功能

- 透明置顶窗口，只显示猫本身，不挡桌面其他区域
- 像素级点击穿透：鼠标在猫身上才接管点击，周围区域正常操作
- 拖动移动窗口，位置自动保存，重启恢复
- 左键摸摸，右键菜单：投喂 / 摸摸 / 睡觉 / 静音 / 退出
- 饥饿值、心情值随时间衰减，本地持久化
- 闲置 3 分钟自动睡觉，点一下叫醒
- 随机沿屏幕底边散步，走到边缘自动停，方向自动翻转
- Web Audio 实时合成音效：喵叫、呼噜、吃东西、开心、睡觉
- 状态交叉淡入 + CSS 呼吸/弹跳/摇摆动画，睡觉时漂浮 Zzz
- 托盘图标，不占 Dock，不抢当前应用的焦点

## 交互

| 操作 | 效果 |
| --- | --- |
| 左键单击 | 摸摸：开心动画、气泡、喵叫或呼噜 |
| 按住拖动 | 切换成被拎起的状态，窗口跟随移动 |
| 右键 | 打开功能菜单 |
| 托盘图标 | 显示 / 隐藏、回到右下角、退出 |

## 技术栈

- Electron 28，没有构建工具，直接原生 HTML / CSS / JS
- 主进程负责窗口、拖动、漫游、托盘；渲染进程负责状态机、动画、命中检测
- Canvas 读取精灵图 alpha 通道，实现像素级点击穿透
- Web Audio API 合成全部音效，不依赖音频文件
- Python + Pillow 处理素材：绿幕抠图、画布对齐、生成应用图标

## 目录结构

```
main.js                主进程：窗口、托盘、拖动、漫游
preload.js             contextBridge 暴露的 IPC API
src/
  index.html           六个状态图层 + 气泡 + Zzz
  style.css            状态过渡与动画
  renderer.js          状态机、互动、音效、命中检测
scripts/
  process_assets.py    绿幕抠图、统一画布、托盘图标
  make_icon.py         生成 .icns 应用图标
  after-pack.js        打包后 ad-hoc 签名
assets/sprites/        处理好的状态图
assets/trayTemplate*   托盘图标
build/                 应用图标资源
```

## 开发

环境要求：macOS，Node 16 及以上。

```bash
npm install
npm start
```

> 如果终端里设置了 `ELECTRON_RUN_AS_NODE=1`，`npm start` 会自动处理；手动运行 `electron .` 时需要 `env -u ELECTRON_RUN_AS_NODE`。

## 打包

```bash
npm run dist       # Apple Silicon (arm64)
npm run dist:x64   # Intel (x64)
npm run dist:all   # 两个架构都打
```

产物在 `dist/` 下：

- `Desktop Cat-<version>-arm64.dmg`
- `Desktop Cat-<version>-x64.dmg`

使用 ad-hoc 签名，未做 Apple 公证。别人第一次打开需要右键 →「打开」，或执行：

```bash
xattr -dr com.apple.quarantine "/Applications/Desktop Cat.app"
```

## 素材

状态图已经提交在 `assets/sprites/`，可以直接运行。想重新生成：

1. 准备绿幕原图，命名为 `cat-idle.png`、`cat-walk.png`、`cat-drag.png` 等
2. 安装依赖并处理：

```bash
python3 -m venv .venv
.venv/bin/pip install pillow numpy
npm run assets -- path/to/images
```

脚本会用四周边框像素的中位数确定绿幕颜色，抠图、去绿边、清理浅绿残留，统一成 512×512、底部居中锚点。

重新生成应用图标：

```bash
npm run icon
```

## 已知限制

- 动画是单帧图 + CSS 变换，不是逐帧序列
- 状态图由 AI 分别生成，角色一致性不是严格同一只
- 仅支持 macOS，Intel 与 Apple Silicon 需要分别打包
