# 地图重做：P0 工程与尺度基线

状态：P0 测试入口与基础测量记录。P1 首版现已接入，见 P1-layout.md；P2 全图追逐尚未开展。

## 打开与编辑

在项目根目录启动静态服务器，访问 `http://127.0.0.1:8000/?scene=rework&map=p0`（默认 rework 入口现已切换到 P2）。
新地图是 `assets/tilemaps/MorningstarPort_P0.json`，可直接用 Tiled 打开并保存为 JSON；无外部 tileset 依赖。它是 2560×1024 的测量场，不是最终港口面积。

对象层 COLLISION_SOLID / COLLISION_ONEWAY 只接受未旋转矩形。MARKERS 中 PlayerSpawn、BossSpawn、BossLandingPoint 是脚底高度的点对象。REFERENCE、DYNAMIC、ROUTES 预留，当前不执行机关或导航。图层名区分大小写。R 重新读取地图并复位，ESC 返回菜单。

运行时使用 ReworkArenaBuilder，从 JSON 创建可见灰盒和 Arcade 静态碰撞。缺失必需图层或出生点会显示导入错误，不启用旧地图碰撞、梯子或背景。旧剧情入口保持可运行。

## 尺度基线

| 项目 | 数值 / 行为 | 证据类型 |
| --- | --- | --- |
| 玩家碰撞框 | 34×70 px | 浏览器读取 Arcade Body |
| Boss 待机碰撞框 | 117×175.5 px；精灵缩放 2.25 | 复用现有 createBoss 与 sprite metadata，浏览器读取 |
| 视野 | 1280×720 世界像素，zoom 1 | 浏览器读取，P0 镜头 |
| 重力 | 900 px/s² | 运行时 |
| 跑速 | 380 px/s | 现有 PlayerAbilityConfig |
| 单跳高度 | 约 251.25 px；连续公式约 256.89 px | 60Hz 浏览器实测 / 公式，存在离散积分差异 |
| 二段跳 | 初速度 -640 px/s，最多两跳 | 配置；组合最大高度尚未实测 |
| 水平 Dash | 配置 320，空地实际目标 312 px | 键盘触发运行时测量；探测步长 12 px |
| 上 / 下 Dash | 配置 280 / 300，探测目标 276 / 300 px | 运行时能力测试；非跨层通行证据 |
| Dash 冷却 | 水平 850ms，上 1100ms，下 750ms | 配置 |
| Blink | 指针世界坐标；6500ms 冷却；无独立距离上限 | 现有实现 |
| Blink 碰撞 | 检查目标及附近偏移点，不扫沿途；可以穿墙 | 源码与实际穿墙测试 |
| Boss 跨层 | 尚未实现；现有移动依赖锚点/tween | 源码检查，P0 使用静止测量体 |

HUD 显示位置、速度、动作、双方碰撞框、镜头范围、从起跳面计算的最大上升量及最近技能位移。最大上升量包含二段跳、Dash、Blink，不应将混合操作记录当成单跳成绩；R 清零再单独测量。

## 验证

`tools/check_rework_runtime.cjs` 使用 Playwright 和 Edge，在本地服务器运行时执行；通过 NODE_PATH 提供 Playwright，或在本机安装该测试依赖。可设置 TEST_URL、BROWSER_CHANNEL。若 CDN 不可达，PHASER_TEST_FILE 可指定本地 Phaser 3.80.1 文件，仅测试请求使用，不修改生产加载路径。

自动检查包括真实键盘跳跃和水平 Dash、另外三个方向的能力目标、单向平台向上穿越与落地、Blink 穿墙、R 复位、模拟重新导出的 JSON 对象位移后检查物理实体坐标、缺失碰撞层时拒绝兜底。测试定位使用调试重置，不代表连续路线验证。结果见 P0-runtime-results.json，截图见 P0-runtime.png。

原有 validate_web_build.py、validate_project_config.py、verify_player_hitbox.js 已通过。浏览器测试未发现未捕获异常。

## 进入 P1 前仍需确认

- Tiled 桌面打开/保存往返尚未实际操作；已验证相同 JSON 格式的运行时重新加载。
- 二段跳组合高度、完整四向 Dash 最终落点、Blink 落点边缘、不同帧率与碰撞探测边界需进一步实跑。
- 当前角色图像脚底与固定碰撞框有可见偏差；保留现有角色实现，施工以显示的物理框为准，后续需检查美术注册点。
- Boss 数值仅为待机帧；移动/转向/攻击动画尺寸包络、合法跨层方式未验证。不能据此宣布地下与两塔可通行。
- P1 尺寸和净空需结合上述结果确定；本轮没有把旧地图直接拉伸，也没有加入候选机关数值。
