# P4 Boss 新招式与动画

- 毁灭齐射：1100ms 锁定方向预警，手部炮筒展开，连续 18 发快速导弹，间隔 85ms，速度 920px/s。实心地形挡弹；命中扣血；Parry 打断整轮。
- 开路者：1250ms 预警后射出三簇电流，间隔 230ms，以 145px/s 沿地形外缘前进，遇台阶转向，寿命 6500ms。命中扣血，可跳跃或换层避开。支撑地形被移走时电流消失。
- 歼灭屠戮：紫绿交替，共十次；从起手时玩家背后一侧统一突进。每次锁定 220ms、斩击 90ms、残影消退 150ms。沿可通行空间斩击，命中造成伤害，成功 Parry 中断剩余连斩。
- 紫绿机体使用从原版 idle 精灵拆分制作的各 8 帧攻击动画，保留原机体部件与配色；制作过程与逐帧对照见 Brothers-animation-identity.md。未使用被用户否定的新机甲图。
- 导弹：四帧、20fps 循环，尾焰有短焰、长焰、分叉和收束变化。
- 电流：四帧、14fps 循环，电弧分叉与能量团轮廓持续变化，朝向随地形表面变化。
- M 暂停同时冻结动画与战斗时钟；环境武器命中中断施法并清除在场弹体；R 重置。

## 文件与素材来源

运行代码：src/Systems/ReworkBossArsenal.js 与 TerrainCurrentPath.js，由 ReworkBossPressure 统一调度。

assets/images/rework/boss_arsenal_v1.png：内置 image_gen 生成的透明效果图集，当前使用炮筒和斩击弧。提示词概要：像素风蓝紫炮筒、朝右导弹、青色电流、青白斩击弧，透明背景，2×2 布局。该早期图集中的静态导弹、电流已由真正动画帧替代。

assets/images/rework/missile_current_frames_v1.png：内置 image_gen 生成，透明 RGBA，1774×887。运行时按四列两行裁切等宽单元，保留原始 PNG；边缘留白裁切避开生成图的细小分隔伪影。

动画图集的完整生成提示词：

> Create one transparent pixel-art ANIMATION SPRITE SHEET. Exactly FOUR columns and TWO rows of equal square cells, wide 2:1 canvas. Invisible grid, no text, no outlines between cells, no labels, no background. TOP ROW = four consecutive animation frames of the SAME single horizontal fast missile pointing RIGHT: small slate blue and purple metal fuselage, white pointed nose, cyan-orange rocket exhaust on the LEFT. Missile body at identical location, size and rotation in all four cells; ONLY exhaust changes visibly frame-to-frame (short bright core, long flame, forked flame, compressed flame). BOTTOM ROW = four consecutive animation frames of ONE low wide crawling electrical cluster: cyan-white lightning arcs with dark blue edges, no mechanical body, no ground. Clearly different branching arcs in each frame: narrow split, broad forks, raised central knot, compressed discharge. All four electrical clusters centered at the same baseline and fit inside their cells. Flat side view, crisp chunky 16-bit pixel art, limited palette, no blurry effects. Every sprite centered in its own cell with at least 15 percent fully transparent margin, do not cross cell edges. Exactly eight individual images total, 4 missile animation frames on top and 4 electrical animation frames below. This is for a game renderer to cut into equal cells and play as actual frame animation, not a presentation.

## 验证范围

check_p4_arsenal.cjs 使用隔离场景夹具设置角色和技能起手，随后运行真实游戏逻辑。验证导弹四帧、18 发墙体阻挡、实际伤害和键盘 Parry；电流四帧、沿台阶转向与实际伤害；原版机体的十次连斩顺序、伤害、消退；暂停与环境武器打断。记录见 P4-arsenal-results.json。夹具测试不等于完整游戏平衡验收。

追加连续验证：check_p4_journey.cjs 已通过，使用真实键鼠完成地下供电、乘梯、炮台四次命中获胜及重置。测试防御脚本加入新导弹／连斩的键盘格挡，没有修改角色位置、生命或技能状态。资源校验通过（146 个引用）。
