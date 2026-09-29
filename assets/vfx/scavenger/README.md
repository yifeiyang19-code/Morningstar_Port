# 清道夫阶段 1：三张关键姿势（用户已通过，2026-09-29）

确认范围：压低、举臂、发射三张关键姿势。后续新增 8 帧动作和阶段 1 特效已实现待验收，详见下文。

来源：改造 `assets/images/boss/blue_idle.png` 第 0 帧，原始机体像素。没有 AI 重画，没有采购新素材。原始待机保存在 neutral.png；三姿势为 lower.png / raise.png / fire.png，均为 128×128 透明帧。显示缩放 25/6、镜头 0.48，每原像素对应 2×2 画布像素。

- 压低：髋部下降 4 原像素，双腿两段关节求解，脚底固定。
- 举臂：近侧持炮右臂抬起；武器使用离线 90° 角度版本，炮口竖直向上；其余小角度采用 Scale2x 连续三次的 8 倍 RotSprite，再最近邻缩回原网格。
- 发射：机身向后 2、向下 4 原像素；炮口两侧护片分开。此帧只审机体剪影，紫白炮火与尘浪留待姿势通过之后。

零件套件：rig/ 中保存可见原像素零件、锁定色板、关节补底与躯干遮挡补画、轴心和角度范围。原位可见零件重组逐像素差异为 0；补底仅在动作暴露遮挡处使用。当前是本招需要的拆件，不宣称已经覆盖全部武器变形或所有后续动作。

验证：`tools/vfx/build_scavenger_poses.py` 检查待机差异 0、三帧原色板、整行脚底像素不变、两段腿关节长度不变、所有机体像素不越过地面线。原版 VFX 检查通过，浏览器没有加载错误。三张关键姿势的剪影与力量感已由用户确认；新动作节奏仍待确认。

实机审阅：[同镜头对照](../../../artifacts/vfx/scavenger/keyposes-live.png)、[同帧灰度](../../../artifacts/vfx/scavenger/keyposes-gray.png)。在正式 FullPortScene 使用可选参数 `?scene=rework&area=cargo&scavengerPoses=1`；这是静态姿势审阅，不是自然战斗验收。进入战斗时审阅图片隐藏，不改判定。

我做的假设：右臂指画面近侧的持炮臂；先用裸机体判断动作，不借火光遮掩连接。任务书的寻找 0.3 秒不计入锁定预警下限属于后续判定阶段，本轮没有实现或确认该数值。

下一步：对接 Boss 接地施法与新炮口位置，再制作信号弹升空和后续支援特效。


## 阶段 1 动作接入（2026-09-29，已实现待验收）
- 已确认的 lower/raise/fire 三帧逐字节保持不变。8 帧 call-frames.png 加一张独立 arm-smear.png；起手停顿、快速举臂、400ms 发射，900ms 恢复待机。实际 core launch 若迟到，举臂保持，不提前开火。
- 来源：机体 / 拖影为原机体像素改造；signal-muzzle 为现有 muzzle 六帧离线转向并映射紫白色板，峰值在第一帧；尘浪直接用已购 CraftPix Smoke Effects 已接入 dust 帧；伺服与发射声直接用现有音效。
- ScavengerCall 订阅 core 的 scavenger-vfx，转发到 vfx.play('scavenger.call' / 'scavenger.launch' / 'scavenger.cancel')。只替换短暂机体视觉，不改物理、伤害或时序；未安装独占 scene.scavengerVfx，后续阶段保留临时提示。
- 中断、巡览、结束与销毁会清理覆盖机体并恢复原精灵；尘浪只有脚底距离真实平台/斜坡 ≤28 世界单位时出现，不在空中伪造地面。
- 已知接口差距：Boss 仍可悬空起手，尚未实现任务书的停在地面双脚支撑；核心临时信号弹 origin 与新炮口位置不同。需要 boss-core 处理施法前接地/适用状态；后续升空 VFX 应采用导出的 muzzlePosition。当前只是阶段 1 接入，不是完整清道夫验收。
- 检查：8 帧原色板/脚底/腿关节/地面线、三关键姿势不变；check_scavenger_call_vfx 的发射同步/朝向/中断/巡览/清理/接地；原 BossVfx、FullPortSkills、ScavengerCue 回归通过。

- 最终实机：8004、1920×1080、0.48；正常战斗中等待并向左移动，Boss 自然施放，没有强制技能或位置修改。验证左朝向举臂与炮火，脚底对齐实际物理底边；无浏览器错误。证据：[举臂](../../../artifacts/vfx/scavenger/call-raised-live.png)、[发射](../../../artifacts/vfx/scavenger/call-fired-live.png)、[灰度](../../../artifacts/vfx/scavenger/call-fired-gray.png)。接地尘浪的可读性仍需后续实机细调；不宣称完整阶段 1 或整招视觉通过。
