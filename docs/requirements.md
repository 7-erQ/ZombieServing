# 灰烬公路 · 单关原型

## Requirements Description

在丧尸末日的荒漠公路上，玩家步行护送补给车前往 07 号避难所。幸存者在车旁 5 米内时车辆前进，离开后停车。武器自动瞄准最近的丧尸。击杀积累经验，升级时战斗暂停，玩家从三个随机选项中选择一项强化。车辆抵达即胜利，幸存者或车辆生命耗尽则失败。

参考《吸血鬼幸存者》的自动战斗、《疯狂的麦克斯》的废土氛围和 Defilade 的微缩感。采用写实比例的人车模型、磨损材质和俯视移轴镜头，保证焦点区域的玩家、车辆和近战威胁易于辨认。

优先支持桌面浏览器单机试玩。范围限于一关，不包含账号、跨局养成、多关卡或联网服务。

## Implementation Plan

- 使用 Vite、原生 JavaScript 和 Three.js。模拟层管理护送、碰撞、战斗和成长。渲染层与界面读取同一局状态，废车显示与碰撞共用坐标。
- 用 Three.js 自带加载器读取本地 GLB。人物姿态和步态关键帧保存在模型中，按移动距离插值。丧尸按三个外形批量绘制，红衣标识奔跑者。车轮单独转动。结合实拍地表贴图、环境反射、方向光阴影、扬尘和近远景虚化。
- 使用支持 WebGL 2 的浏览器和满足 Vite 要求的 Node.js（`^20.19.0 || >=22.12.0`）。在项目根目录执行 `npm ci` 安装锁定依赖，`npm test` 测试，`npm run build` 生成 `dist/`。
- Windows 下双击 [启动游戏.cmd](../启动游戏.cmd) 运行 `npm run dev` 并打开浏览器。默认入口为 [http://127.0.0.1:5173/](http://127.0.0.1:5173/)，仅监听本机。端口上已有本项目时复用服务，其他程序占用时以 Vite 自动打开的地址为准。保留启动窗口以接收热更新，关闭后可再次双击启动。无需配置 Nginx。

## Stage Checklist

- [x] 完成 270 米单关护送、自动战斗、三次集中尸潮、七种强化及胜负结算。
- [x] 完成键盘与拖动操控、冲刺、暂停、重开、音效开关和本机双击启动。
- [x] 用 8 个本地 GLB 替换幸存者、丧尸、护送车与废车的基础体拼装，保留原有玩法和移轴效果。
- [x] 完成模拟测试、模型校验、构建和浏览器验收。

## Acceptance Checklist

- [x] `npm test` 通过 8 项。验证护送边界、暂停、自动选敌、强化去重与生效、两种失败、完整通关、废车碰撞、冲刺冷却、补给恢复及安全区边界。
- [x] `npm run build` 成功。主脚本 673.09 kB，gzip 后 176.34 kB。Vite 提示超过默认 500 kB 阈值。8 个 GLB 共 10,476,524 字节，内嵌颜色、法线和金属粗糙度贴图，glTF Validator 检查 0 错误、0 警告。
- [x] 从项目外调用启动脚本，实测监听 `127.0.0.1:5173`，自动打开页面，修改 CSS 热更新生效。重复启动复用进程，停止后可重启。
- [x] 本机 Chrome 实测菜单、指南、键盘移动、拖动、冲刺、暂停恢复、强化选择、全屏和音效开关。失车和通关后重开均恢复 1 级、160 点车体生命和空强化栏。
- [x] 在 1440 × 900 同机位对比写实化前后，检查模拟 390 × 844 竖屏。近景可见衣褶、车窗、轮毂和漆面磨损，远近景虚化。实测持枪、步态、受击、倒地及四轮同步，行进 1.008 米时四轮各转 2 弧度，停车后角度不变。
- [x] 最终生产预览中全部模型和贴图加载成功，控制台无报错。Chrome 加速实测 270 米通关，三次尸潮正常，距终点 7 米时人物、车辆和招牌可见。结算为 14 级、528 击杀、车况 90/160。
- [x] RTX 4080 在 1440 × 900 同屏渲染 110 只活动丧尸，预热后采集 240 帧，平均约 120 帧/秒，帧间隔第 95 百分位为 8.4 毫秒。此项仅测渲染，未运行战斗模拟。未测试实体手机或低端显卡。

## 素材来源

地面素材使用 Poly Haven 的 CC0 贴图 [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01)、[Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) 和 [Gravelly Sand](https://polyhaven.com/a/gravelly_sand)，文件保存在 `public/textures`。

三维资产来自 Mint 的 CC0 模型，经减面、纹理压缩及外观调整，保存在 `public/models`。

- 幸存者使用 [Special Forces Soldier](https://mint.gg/free-3d-models/special-forces-soldier)，另配步枪、背包和识别条。
- 丧尸使用 [Realistic Zombie Man](https://mint.gg/free-3d-models/realistic-zombie-man)、[Zombie Office Worker](https://mint.gg/free-3d-models/zombie-office-worker) 和 [Shambling Zombie Character](https://mint.gg/free-3d-models/shambling-zombie-character)。
- 护送车使用 [Overland 4×4 with Rooftop Tent](https://mint.gg/free-3d-models/overland-4x4-with-rooftop-tent)，另配车灯、防撞杠、脱困板和车号。废车使用 [Rusty Old Pickup Truck](https://mint.gg/free-3d-models/rusty-old-pickup-truck)、[Rusty Old Van](https://mint.gg/free-3d-models/rusty-old-van) 和 [Rusty Abandoned SUV](https://mint.gg/free-3d-models/rusty-abandoned-suv)。
- 环境贴图 `public/textures/daylight.jpg` 来自 Poly Haven 的 [Derelict Highway Midday](https://polyhaven.com/a/derelict_highway_midday)，使用 CC0 授权的 1K 全景转换为 JPEG。
