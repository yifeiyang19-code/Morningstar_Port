# 渲染分辨率改造验收记录

状态：**用户已通过** · 2026-09-28

确认范围：渲染分辨率、镜头、界面适配与实机导出。地图美术、全图多状态通行及下列已知问题不在此次通过范围内。

## 改动范围

- 画布 1920×1080、正式地图镜头 0.48，保留 4000×2250 世界视野与 24 画布像素的 Boss 入镜边距。
- HUD 字号保留；UI 相机、胜负提示、小地图、全图总览按画布尺寸布局。巡览面板按 CSS 像素排版，限定高度并支持滚动。页面去掉与 Phaser 重复的居中，避免窄窗口下画布偏移。
- 一键导出八个固定机位；整批冻结物理、动画、补间和场景计时器。记录机位、画布、G 电源、A/B、炮台供电/归属、货箱/结构破坏及电梯状态。导出结束恢复原来的暂停状态；导出期间禁止快捷键重启或切场景。
- 旧菜单居中，旧战斗/演出镜头保持原来的世界取景；训练选择面板的长说明换行，按钮增加高度。
- 可选的 combatLog=1 增加只读镜头诊断、攻击发生时的入镜状态与运行错误记录。

## 资源盘点

| 项目 | 处理 |
|---|---|
| 当前角色、机体、环境贴图、斜坡、灯具、风机、地图几何 | 保留；本轮没有重画或更换 |
| 摄像机配置、屏幕 UI、实机导出 | 改造 |
| 小地图的 Boss、机关、供电与实时破坏信息 | 未接入；本轮只修改位置、比例和镜头框裁切 |
| 已停用的技能和资源 | 本轮不变，不重新接入 |

## 对应验收

1. `check_render_resolution.mjs` 与 `verify_boss_view.mjs`：新旧世界取景相等，四边 24 画布像素边距、正式场景实际判定入口、视野外不出招/重新预警均通过。
2. 正式地图实际操作左行、右行与跳跃：玩家投影保持在 (960,540)，像素取整偏差小于 1 画布像素。实际从 Boss 未完整入镜的位置进入战斗，出现的导弹与连斩预警均记录为完整入镜。
3. 实际切换全图；在全图暂停状态下导出八张机位图，导出后保持全图暂停；退出全图后继续右行。完整全图导出为 16384×4096，共 36 块真实渲染截帧。
4. 菜单正常显示，并用 T 进入训练；实际选择 Destruction Blast。训练说明、按钮和 HUD 正常。BossScene 自然战斗与失败提示、MapRework P4 的小地图与 M 全图切换均实际查看。旧场景一次动画异常见下方限制。
5. 八组新旧截图机位和世界边界完全一致；货箱位置/生命、G/A/B 与破坏状态一致。风机与吊爪的冻结时间不同，不能作为逐像素完全一致的比较。

## 脚本检查

通过：`check_render_resolution`、`verify_boss_view`、`check_full_port`、`check_full_port_pursuit`、`check_ramp_traversal`、`check_full_port_lifts`、`verify_west_tower`。其中最后一项是旧独立样段，不能替代正式地图的验收。斜坡覆盖 58 条、348 次不同帧率双向模拟；电梯覆盖 10 条路线。脚本通过不等于用户通过。

## 实机图

[完整全图 PNG（16384×4096）](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-full-live-16384x4096.png) · [全图设施与机位记录](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-full-capture.json)

| 机位 | 中心坐标 | 改造前 1280×720 | 改造后 1920×1080 |
|---|---|---|---|
| 左塔 | [2210, 6237] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-west-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-west-1920x1080.png) |
| Cargo | [3330, 6237] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-cargo-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-cargo-1920x1080.png) |
| Central Dock | [14500, 6397] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-dock-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-dock-1920x1080.png) |
| Defense | [22680, 6237] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-defense-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-defense-1920x1080.png) |
| 右塔 | [30400, 6237] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-east-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-east-1920x1080.png) |
| 断桥 | [22800, 93] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-bridge-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-bridge-1920x1080.png) |
| 西地下 | [1950, 7773] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-underWest-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-underWest-1920x1080.png) |
| 东地下 | [29900, 7773] | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/before/MorningstarPort-underEast-1280x720.png) | [原图](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-underEast-1920x1080.png) |

[固定机位状态记录](C:/Morningstar_Port/docs/map-rework/resolution-check/after/MorningstarPort-fixed-capture.json) · [实际走动与窗口测试](C:/Morningstar_Port/docs/map-rework/resolution-check/live-camera-checks.json) · [入镜攻击日志](C:/Morningstar_Port/docs/map-rework/resolution-check/combat-view-events.json)

## 未完成与限制

- 环境贴图仍是原有图集及原有缩放方式；分辨率改造不能代替精细美术重建，也没有达到像素规格整图转换或概念图验收。
- 本轮没有完成所有机关状态、箱子推移/支撑破坏/断桥破坏后的全图连续往返；AGENTS 中这些通行验收仍待完成。区域定位与固定机位截图没有被计作连续通行。
- 旧场景检查时曾出现一次 `totalTargets` 动画异常；随后 BossScene 和 P4 复测未复现，缺少原始调用栈，仍待追踪。[原始观察](C:/Morningstar_Port/docs/map-rework/resolution-check/legacy-runtime-observation.json)。
- 新数值、六段连斩、连续格挡、小地图完整信息与其他已记录的玩法差异不在本轮范围。

## 下一步

先做「Cargo → 左塔入口 → 左塔首层」约一屏的灰盒与连续通行核对，确认尺寸、路线和机关边界，再基于这一固定镜头制作美术概念。
