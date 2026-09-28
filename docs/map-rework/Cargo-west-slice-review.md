# Cargo → 左塔入口 → 1F：结构修改与实机核对

2026-09-28 · **已实现待验收**。旧折返结构用户未通过，按蓝圈标注重改。本文件以当前实现为准；美术终稿仍为 **未完成**。

## 本次修改

- G→1F、1F→2F 各用一条左下至右上的单段通道，替换折返梯与中间小平台。端点为 x=1100→2700，分别连接 y=6272→5568、5568→4864。
- 坡顶在右侧到达平台的左缘结束；平台 x=2700–3232，左侧楼板 x=880–2348。中间保留 352 世界单位的真实楼梯口，容纳玩家的头部和上层楼板厚度。
- 清除左塔切片的装饰门、横管、室内栏杆与扶手；去掉 Cargo 蓝圈中的两处无功能壁挂设备。
- 删除 x=3360、y=5824 的 Cargo 小悬台。货箱顶面 y=6016 可二段跳直达 1F 接入口 y=5568，不另塞垫脚平台。
- B1 返程中间平台与两段坡道统一受 B 判定控制；未解锁时不显示，也没有隐形碰撞，解锁后恢复实际通行用途。

## 范围与假设

实际镜头不变：画布 1920×1080，缩放 0.48，世界范围 `[960,4500,4000,2250]`，中心 `(2960,5625)`。与用户标注图完全同机位、同尺度。

本次先改这屏的两层连接。左塔更高楼层保留原路线，待此结构确认后再推广；它们的室内栏杆已一起清除。西侧普通电梯仍在 x=400–880，位于此屏左侧之外。Cargo 箱体位置和尺寸、G 电源、移动平台、电梯规则不变。

将“在下一层地面之前结束”落实为：斜通道在上层平台边缘齐平收口，不穿过厚楼板。相应取舍是 **同层横穿楼梯开口需要跳跃**；沿斜通道上下楼只需 A/D。真实跑动已覆盖开口两个方向。玩家想从坡底继续沿平层走，可按一次 S 离开坡面。

## 标注对应与资源盘点

| 标注 / 资源 | 处理 | 当前作用 |
|---|---|---|
| 折返斜坡与中间平台 | 改造 | 两条同向通道，直接连接相邻楼层 |
| 原有 ramp-kit-v2 PNG 踏面与接头 | 保留 | 按通道端点拼装；未用代码画线代替素材 |
| 横管、装饰门、两处 Cargo 壁挂设备 | 此切片已停用 | 移除场景实例，原素材保留 |
| 楼内扶手、栏杆、立柱式扶手配件 | 此切片及左塔室内已停用 | 不再与地面和通道争夺视觉注意 |
| Cargo 下层小悬台 | 已停用 | 用已验证的货箱二段跳连接取代 |
| B1 返程平台 | 改造 | 与返程坡道一起在 B 解锁后出现 |
| 箱体、梁柱、墙板、灯具 PNG | 保留 | 仍是结构阶段占位，精细像素规格与调色待后续制作 |
| 分区色板、前景遮挡淡出 | 未接入 | 不因本次结构调整而视为完成 |

## 验收方式与结果

在正式 FullPortScene 的“通行与电梯验证”运行“连续核对：Cargo—左塔首层”，从正常出生点开始。控制器只提交 A/D、S 与正常跳跃输入，由实际物理结算；没有传送定位、Dash、Blink，也未改变重力或跳跃能力。

**21/21 检查点完成，55.46 秒：**

1. 出生点→G 坡底→1F 到达平台→沿原通道回 G，A/D 完成。
2. 单次 S 选择地面路线→Cargo 单箱→双层箱堆→单箱。
3. 从单箱二段跳直达 1F 接入口，再走入左塔。
4. 跳过楼梯口进入 1F 左侧→A/D 上 2F→A/D 原路回 1F。
5. 在坡底按一次 S 选择平层路线，跨回到达平台，再沿通道下到 G。
6. 坡中段按一次 S，下穿到 G，最后走回出生点。

两条新通道的坡顶实际脚底分别到达 y=5568、4864；Cargo 直接接入 1F 的实际脚底 y=5568。初末货箱位置与生命一致；G/A/B 均关闭、炮台未供电、无破坏。跑动中没有位置跳变或运行错误。

脚本检查：`check_full_port`、`check_cargo_west_slice`、`check_ramp_traversal`、`check_full_port_lifts`、`check_full_port_pursuit` 及修改模块语法检查通过。针对新通道额外检查 70 高玩家与 64 厚楼板之间的通行净空、真实落脚平台、B1 平台图像与碰撞的解锁一致性。全图现有 56 条斜坡，336 次 30/60/120fps 双向模拟通过。脚本不代替上述实机跑动。

B1 解锁后的四次局部上下坡检查 **4/4 通过**，另存 `B1-unlocked-ramp-live-results.json`。这是设置解锁状态后的孤立坡道回归检查，不等同于从出生点完成 A/B 任务，也不计作全图连续通行。[平台解锁后的同机位图](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/B1-unlocked-first-floor.png) 与 `B1-unlocked-capture.json` 记录的是 B=true、A=false 的检查夹具；不代表合法游戏进度。

## 同机位前后实机图

旧结构（用户未通过）：

![修改前](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-previous-structure.png)

修改后：

![修改后实机](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-first-floor-live.png)

- [完整连续跑动录像（1920×1080，55.34 秒，已实际播放）](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-continuous-route.webm)
- [逐帧输入、位置和检查点](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-continuous-route.json)
- [切片机位及设施状态](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/MorningstarPort-full-capture.json)
- [修改后完整实机地图 16384×4096](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/full/MorningstarPort-full-live-16384x4096.png)
- [完整地图截帧记录](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/full/MorningstarPort-full-capture.json)
- [八个固定机位与设施状态记录](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/fixed/MorningstarPort-fixed-capture.json)

所有地图截图来自 Phaser 实际渲染，冻结物理、动画及计时并隐藏 UI。八个机位保持 REGIONS.entry.x、entry.y−35 与 0.48 缩放。没有生成图替代实机。

## 未完成与下一步

- 用户尚未确认新的楼梯口与路线布局。结构通过后，才在这张实机底图上绘制同镜头美术概念；本轮没有把现有材质当作美术终稿。
- 上层其他楼层的折返路线尚未推广为新通道。
- Cargo 入口箱间窄缝约 35.42，扣除玩家宽度只剩 1.42，仍不算可靠主通道；本次从箱顶越过。
- 本轮完成的是所改切片的连续往返和 B1 局部坡道回归。机关各状态、货箱推移/破坏、支撑破坏、断桥破坏、炮台断电后的全图双向连续通行仍未完成。

下一步：按 AGENTS.md 2.7 先验收这屏修改后的结构；通过后锁定几何并绘制同镜头概念图。
