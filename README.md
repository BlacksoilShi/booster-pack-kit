# Booster Pack Kit · 3D 立体闪卡拆包方案

专注「**卡包外观 + 撕包交互 + 拆包爆发特效 + 出卡仪式感**」的独立前端拆包方案仓库（零构建、纯 ES Modules + Three.js + WebGL）。内置 5 张游戏王 2×2 G-Buffer 基础演示卡与「3D 立体 / 纯 2D 平面」实时切换，开箱即用，方便直接复用或替换接入你自己的卡包美术与卡牌资产。

- **在线互动展示（Potebo）**：https://potebo.com/skills/booster-pack-kit/
- **全屏直达试玩**：https://potebo.com/play/booster-pack-kit/

---

## 核心特性一览

### 1. 卡包外观与物理材质（`src/pack/`）
- **鼓包充气 3D 铝箔包装**（`src/pack/pack3d.js`）：`64×52` 曲面网格，带顶部/底部压痕锯齿、背面中缝 Fin Seal 与弹性拖拽反馈。
- **5 通道 PBR 卡包贴图合成**（`src/pack/packSkin.js`）：实时生成 Albedo（`1024×1536`）、各向异性锡箔皱褶法线（`normalMap` + 背面独立皱褶法线）、局光粗糙度/金属度、选择性 HDR 自发光，以及带条码与封口光泽的卡包背面。
- **360° 封包赏玩 + 顶部锯齿撕口**：拖拽下半包身可 360° 旋转检查正反面与中缝反光；按住顶部封口向右撕开，超过 55% 带阻力手感并沿裂缝漏出对应稀有度能量光。
- **内置 5 套卡包外观与拆包方案 × 各 3 款可轮切封面**（`data/packPresets.js`）：
  1. `⚡ 雷击召唤`（`duel`）：24K 烫金黑金/暗红/紫金铝箔包 + 1–3 道 3D 分形闪电 + 王牌怪兽剪影。
  2. `🧊 体素重组`（`voxel`）：暗夜霓虹像素轮廓全息铝箔包 + 352 块（`16×22`）3D 体素矩阵碎裂重组 + 去像素化扫描。
  3. `⚔️ 居合斩裂`（`slash`）：日系漆金朱印拔刀包（含 31° 斜向刀纹）+ 3D 弧形斩击刃光 + 断层切裂火花 + 包体沿刀线错位滑开。
  4. `🔥 封印碎裂`（`seal`）：古董暗金火漆缎带收藏包（法线立体火漆印章）+ 十字封印裂隙 + 72 面锐利 3D 晶体碎裂爆开。
  5. `🌌 维度星门`（`vortex`）：黑曜石液态铬镜面星图包 + 6 条 3D 螺旋空间触手向心坍缩 + 8 射线铂金星尘菱片爆发。

### 2. 拆包爆发特效与后处理（`src/vfx/`）
- **选择性 HDR 泛光与光学后处理**（`src/vfx/post.js`）：HalfFloat MSAA `EffectComposer` + 透明背景 `UnrealBloomPass` + 休眠零开销的 `ImpactPostPass`（径向冲击波、色散、影响帧）。
- **可插拔 3D 拆包演出**（`src/vfx/ripArchetypes.js`）：
  - **雷击召唤（`yugioh`）**：1–3 道 3D 分形闪电劈落 + 王牌怪兽剪影瞬间显现 + 黄金冲击波。
  - **体素重组（`pixel`）**：卡包炸裂为 352 块（`16×22`）采样自卡面色彩的 3D 体素方块，旋转汇聚重塑并触发逐行去像素化扫描。
  - **光柱化币（`triggerCoinPayout`）**：王牌卡瞬间塌缩为 HDR 金色光柱，炸出 28 枚 3D 旋转金属金币沿抛物线飞入右上角余额胶囊。
- **程序化 Web Audio 音效**（`src/audio.js`）：零外部音频文件，实时合成撕箔、雷击、体素重组、假动作碎框、评级激光扫描与金币落袋音。

### 3. 出卡节奏与卡面呈现
- **实时「3D 立体卡面」↔「纯 2D 平面卡面」一键切换**（顶部 `3D 卡面 | 纯 2D` 或快捷键 `2`）：
  - **纯 2D 模式**（`src/cards/flat-card-2d.js`）：完全不启用 WebGL / POM / 法线 / 深度图，仅用普通 2D 平面图 + 高清矢量卡框 + CSS 2D 光泽与 2D 评级保护壳，方便没有 G-Buffer 资产的团队直接接入，也便于同屏对比 2D 与 3D 卡面质感。
- **两种出卡模式**（右上角 `⋯` 菜单切换）：
  - **叠牌偷看（默认 `stack`）**：逐张左/右滑切牌；慢拖触发 **Corner Edge Peek** 偷看下一张稀有度金属边色（静止时暗黑卡背不外露）；第 5 张压轴高稀卡触发 **假动作升阶**（伪装 `R` 银框抖动蓄能 → 震碎假框炸开 `SP` 25th 彩钻）。
  - **五卡扇形（`fan`）**：5 张卡背先从袋口飘出，再扇形展开并支持自动连翻或手动点翻。
- **后段交互与单卡特写**：支持 **3D 亚克力评级砖（GEM MT 10）** 激光装砖、**光柱换币**、以及单卡 3D 展示台（360° 翻背 / 卡框开关 / 2D∣3D 分屏 / 白模浮雕 / 13 种闪膜切换）。
- **严格卡内约束排版**（`src/vfx/cardLayout.js` + `src/engine/relight-card.js`）：`1024×1536` 高清矢量卡框叠加层 + 外边全不透明黑曜石封边，确保 3D 视差、火焰与翼尖始终约束在卡框以内不溢出。

---

## 快速启动

```bash
npm install
npm start
```

默认监听 `http://127.0.0.1:8820/`（可通过 `PORT=9000 npm start` 指定端口）。

### 快捷键
- `2`：实时切换 `3D 立体卡面` ↔ `纯 2D 平面卡面`
- `D`：一键自动演示完整拆包流程（再按一次停止）
- `Space` / `Enter`：快速撕开封包 / 切下一张 / 压轴装砖
- `H`：纯净录屏模式（隐藏全部 UI 控件，适合录制展示视频）
- `←` / `→`：在单卡特写中切换 5 张卡
- `Esc`：退出特写或恢复界面

---

## 目录结构

```text
booster-pack-kit/
├── index.html                   # 拆包工作台入口页
├── styles.css                   # 暗黑展柜风样式、叠牌偷看与特写舞台
├── server.mjs                   # 零构建本地静态服务器（映射本地 three 模块）
├── package.json
├── data/
│   └── packPresets.js           # 5 张游戏王基础卡 + 2 套拆包外观/特效预设
├── assets/cards/                # 5 张游戏王 2×2 G-Buffer 基础卡与卡背
│   ├── backs/back_yugioh.png
│   ├── ygo_blue_eyes/
│   ├── ygo_slifer/
│   ├── ygo_dark_magician/
│   ├── ygo_dark_magician_girl/
│   └── ygo_red_eyes/
└── src/
    ├── app.js                   # 拆包流程状态机与交互编排
    ├── session.js               # 5 卡抽包会话与演示序列生成
    ├── audio.js                 # Web Audio 程序化拆包音效
    ├── engine/
    │   └── relight-card.js      # <relight-card> 3D 立体闪卡与 3D 评级砖 WebGL 组件
    ├── pack/
    │   ├── pack3d.js            # Three.js 3D 鼓包模型、撕口形变与 360° 赏包
    │   └── packSkin.js          # 5 通道 PBR 卡包贴图合成器
    └── vfx/
        ├── post.js              # HalfFloat Selective Bloom & 冲击波后处理管线
        ├── ripArchetypes.js     # 3D 雷击 / 352 块体素重组 / 3D 金币光柱特效
        ├── cardLayout.js        # 1024×1536 高清卡框与文字排版层
        └── particles.js         # 2D Canvas 撕口漏光、背光与翻卡粒子
```

---

## 自定义扩展指引

1. **自定义卡包外观**：编辑 `data/packPresets.js` 中 `PACK_PRESETS.*.editions` 的配色、标题和主视觉，或在 `src/pack/packSkin.js` 中替换封面合成逻辑。
2. **新增拆包特效原型**：在 `src/vfx/ripArchetypes.js` 扩展新的 `archetype` 分支，并在 `data/packPresets.js` 中绑定对应 `archetype` ID。
3. **替换基础卡牌**：将新的 `2×2 G-Buffer`（`gbuffer_2x2.png`、`albedo.png`、`mask.png`、`normal.png`）放入 `assets/cards/<id>/` 并在 `data/packPresets.js` 的 `BASE_CARDS` 注册即可。
