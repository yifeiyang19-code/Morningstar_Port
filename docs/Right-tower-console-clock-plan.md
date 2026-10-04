# 右塔充能与总控室实施方案

2026-10-01。状态：用户已批准方案；右塔基础切片已实现待用户验收，双时钟和总控室待实现。代码核对基于已同步的 main `c5064a4`。本方案由 boss-core 负责规则与接入；地图位置仍由 map-east / map-art 提供，特效与音频分别交各核心实现。

目标是在正式 FullPortScene 接入右塔平台充能和总控室远控，并让所有世界系统使用同一个可缩放时钟。最先实现右塔独立切片，再按已批准方案实现总控室与子弹时间。当前已确认的技能表现、地图几何、玩家和 Boss 的基础数值保持。

依据已完整阅读的 `C:\Morningstar_Port\tmp\handoff\right-tower-underground-brief.md` v2 和当前东区灰盒方案。本轮用户消息优先于任务书较早的文字：天基炮不伤玩家，临时平台只托住玩家且不挡攻击，5号功能采用固定双向传送门。旧格挡充能、隧道、列车、站台和调度杆全部停用；保留历史素材。

## 本轮核对结果和地图依赖

main 已移除东地下隧道、站台、调度杆与原六个喷口锚点，现为净高1000的总控室；控制台锚点为 `(30480,7808)`。代码没有正式实现过格挡充能或货运列车玩法，不能把西塔货梯变量或弹体穿墙测试按关键词误删。

右塔下方一屏只有P1–P5，尺寸600×50，范围沿用map-east数据。（2026-10-01最新反馈）满能只短暂保持、拾取后消耗，真正清空并在后续周期重新充满可再贡献；保持每次充满一格、脉冲台六格，不新增平台或以重复帧接触刷格。五台已有六格循环的规则来源，完整自然实机仍须走路线拾取，不注入格数。

main 9b7be33 已将右塔梯移至 x32008–32448、补G地面并提供左侧呼叫位31918，总控室顶板和井口同步。五台完整行程按实际门体净空自动启用；核心消费地图数据，不移动公共几何。EMP发射源先配置为塔顶 `(30912,128)`，待map-east提供设备实际握点/发射点后替换。传送门暂设可配置占位：右端 `(30400,6272)`、左端 `(2500,6272)`，启用前检查完整玩家落点；最终两端由地图 agent 写入 region-boundaries.md，占位不代表正式坐标确认。

东地下共享REGIONS已同步为[29376,6376,3072,1816]，房间交互仍使用实际 `underEastControlRoom` 数据；全港加热按地下区域识别排除，不单靠旧高度阈值。总控室唯一B2出口在狂暴期暂禁新叫梯，但已开始行程继续完成；验收要覆盖室内可应战、60秒后可出舱，避免永久卡死。

## 两套时钟

新增场景中央时钟 `FullPortTime`，每帧只推进一次：

```js
scene.clocks = {
  worldNow, worldDelta, worldScale, worldPaused,
  uiNow, uiDelta
};
```

世界时间使用统一的模拟帧差乘有效倍率；界面时间使用真实帧差。`encounter.clock` 保留为 `worldNow` 的兼容入口，所有现有技能继续读取它。技能接收世界 delta，不再在招式内部各乘0.2，也不改飞行速度或重力来假装慢速。

打开面板立刻把世界目标倍率设为0.2。关闭后用界面时间200ms平滑恢复；恢复期间按实际倍率积分世界时间。M全图、导出、世界顿帧分别登记暂停原因；解除一个原因不能解除另一个原因或把面板倍率直接写回1。R、场景退出和失败清理各自的时钟、声音、监听与面板引用。

| 系统 | 时钟 | 接入方式 |
| --- | --- | --- |
| Boss移动、蓝光接近、预警、出手、收势、击晕、技能冷却 | 世界 | 统一分发world delta，保留encounter.clock |
| 技能弹体、无人机、磁轨和锚链货箱、命中判定 | 世界 | 运动与寿命同域，不双重缩放 |
| 玩家物理、受击、Parry、无敌、动作锁、Dash/Blink冷却 | 世界 | 冷却和位移用世界钟；面板仅锁主动移动，不新增免伤 |
| 双击辨识、输入缓冲、鼠标、点击和拖线 | 界面 | 保持真实响应；先处理退出请求，再交还玩家输入 |
| 电梯、吊机、平台、炮台、发动机、热区、各设备持续和冷却 | 世界 | 现有update入口统一接收世界秒数 |
| 主能源衰减、狂暴、扫描、撤离 | 世界 | 保留原能源流程；不改12分钟基础值 |
| 学习记录与60秒衰减 | 世界 | 接入现有memory.advance，避免不同域相减 |
| 世界特效、原生机体动画、粒子、残影、世界Tween | 世界 | 中央呈现适配；已读encounter.clock的表现不再乘倍率 |
| 战斗音效、危险预警、环境和机体声 | 世界 | 每轨基础播放速度乘worldScale；声音冷却、淡化和停止同域 |
| 音乐传输、小节调度、淡入淡出、速度和音高 | 界面 | 保持真实时间和原基础rate、detune |
| 控制台响应、面板动画、提示音、退出恢复200ms | 界面 | 独立更新，不用世界Timer |
| 天基炮锁定、临时平台、传送门、加热、诱饵及控制台断电 | 世界 | 按世界到期时间，不用真实setTimeout |
| 控制台电量恢复 | 世界 | 建议作为设备时间；操作中和断电时均停止恢复 |
| 地图分块加载、导出超时、录制测量 | 界面 | 不因慢时间降低绘制或工具响应 |

### 物理和自动播放的统一处理

已核对本机缓存 `C:\Users\yifei\AppData\Local\Temp\morningstar-phaser-3.80.1.js` 的Phaser 3.80.1源码：`scene.time.timeScale`只缩Timer的elapsed，`scene.time.now`仍是真实时间；Arcade固定步的timeScale是反向倍率，写0.2会加快物理。Tween另读Date.now，原生Sprite和Particle也各有独立的timeScale。因此不能只改Scene Clock或encounter delta。

建议由中央适配器关闭Arcade自动UPDATE，给物理统一喂世界delta，保留现有60Hz世界固定步、碰撞和worldstep斜坡路径；POST_UPDATE仍由Phaser提交对象位置。20%下固定物理实际只有约12步/真实秒，慢时绘制需要中央插值，插值不改碰撞体。先验证弹体命中、移动平台承载、坡道与电梯；如果显示插值不足，另在同一适配器试测细分步长，不在各技能自行补偿。不得未经专项验收改成全场景可变物理步长。

世界Timer统一由适配器缩放；玩法绝对时间改为worldNow helper。场景Tween统一按世界倍率更新，面板使用DOM或独立界面呈现；世界Sprite/Particle注册时应用倍率，包含后来生成的弹体和机体。不要设置整个Game的动画全局倍率，以免影响菜单和面板。既有VFX逐帧采样继续使用世界年龄。

## 现有计时的迁移清单

以下是正式场景正在使用的路径。旧场景名的父类并不等于无关代码：FullPort实际复用CargoEncounter、ReworkBossPressure/Arsenal、PortMechanisms及BossScene.createBoss。

| 现有位置 | 当前计时问题 | 处理 |
| --- | --- | --- |
| [FullPortScene.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Scenes/FullPortScene.js:138) | 原始time/delta分别传给玩家、战斗、设施和美术 | 在自动更新发生前建立本帧双时钟，由统一入口分发 |
| [PlayerController.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Controllers/PlayerController.js:197) | Movement、重力锁和GhostTrail用原始time；动作还使用Tween | 玩法传worldNow/delta；旧damagePlayer兼容路径使用时钟helper |
| [DirectionalDash.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/PlayerAbilities/DirectionalDash.js:59) | time.now同时用于双击、冷却和重力锁 | 双击用UI，冷却/位移/锁用world；不把两域时间相减 |
| [BlinkAbility.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/PlayerAbilities/BlinkAbility.js:20) | 真实time.now冷却及120ms Timer结束状态 | 冷却和状态结束统一世界钟 |
| [InputBuffer.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/InputBuffer.js:12) | 输入过期用time.now | 明确保留UI时间 |
| [PlayerAnimationStateMachine.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/PlayerAnimationStateMachine.js:32)及[CargoEncounter.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/CargoEncounter.js:59) | 动作锁用time.now，后者将世界剩余量加到真实时间 | 动作锁统一world，消除混算 |
| [PlayerMovement.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/PlayerAbilities/PlayerMovement.js:28)、[GhostTrail.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/GhostTrail.js:32)、[PlayerParticleJuice.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/PlayerParticleJuice.js:53) | 传入time、Timer、Tween、Particle分别推进 | cadence及消散world；自动播放由共享呈现注册器处理 |
| [RampTraversal.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/full-port/RampTraversal.js:29) | 900ms下穿忽略期用time.now | 改worldNow，在物理step前可读 |
| [FullPortMagnetic.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/full-port/FullPortMagnetic.js:22) | 判断Blink剩余冷却读真实time.now | 与Blink统一worldNow |
| [FullPortArtRenderer.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/full-port/FullPortArtRenderer.js:111) | 风扇与分块加载共用time | 风扇world，分块节流UI |
| [ScavengerPresentation.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/vfx/ScavengerPresentation.js:13) | sys.pause配真实setTimeout，会冻结面板 | 改为中央世界顿帧；解除期限用UI，音乐与面板保持运行 |
| [UnifiedAudioSystem.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/audio/UnifiedAudioSystem.js:98) | 全部声音冷却/淡化共用真实elapsedMs | 保留真实transport，加每轨clockDomain及世界声音transport |
| [AdaptiveBgmEngine.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/audio/AdaptiveBgmEngine.js:60) | 从mixer.elapsedMs读音乐传输 | 继续UI时间，不能随world变慢 |
| [SkillAudioAdapter.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/audio/SkillAudioAdapter.js:39) | 已优先encounter.clock，仍有time.now回退 | 正式沿用world，回退通过helper明确域 |
| [FullPortCapture.js](C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core/src/Systems/full-port/FullPortCapture.js:20) | 导出真实超时及独立冻结/恢复 | 超时仍UI；冻结恢复加入原因栈 |

审阅录像工具的performance.now和导出setTimeout不属于玩法，保留真实计时。BlessingTree在正式场景创建后被销毁，不接回其旧Timer。HitStopManager未在FullPort实例化，但其恢复至少1的写法不能被新实现复用。其余原生play动画统一适配，包括支援弹、预判弹、井道喷流、蒸汽、浮游雷与玩家炮弹。

## 总控室和机关复用

新 `FullPortConsole` 持有电池、指令状态、效果到期时间及独立consoleOpen；面板复用已有港口地图纹理、实际arena碰撞变化、设施快照和learning.snapshot。普通M地图的overviewOpen会暂停世界并阻止Boss出招，因此不调用toggleOverview，也不切inspection。

在实际控制台附近按E打开，锁主动移动但不新增无敌；受到实际扣血≥150时关闭，死亡、离场或全图EMP断电也关闭。E或闪避请求先退出，再恢复正常控制；双击辨识和鼠标一直用界面钟。设施每帧会重写controlsLocked，控制台需加入同一锁定原因，避免下一帧被错误解锁。

一次指令先检查设备状态、狂暴禁用和电量，再原子扣电并触发。无可用设备、超出数量、无效落点或设备正在运行时不扣电；不新增控制台功能冷却。设备自身的remaining由世界钟显示。狂暴仅禁用3、临时平台及5，其他武器功能继续。

| 功能 | 复用的现有逻辑 | 需要补的最小入口 |
| --- | --- | --- |
| 3全港供电 | Facilities现场G、updatePower；LiftMotion.callLift/advanceLift | 提炼activatePower(90)供现场E/远程共用；电梯走原到站流程，不传送。建议无人乘梯时按各梯地面停靠层召回；运行中/有乘客不抢占 |
| 往返平台修复启动 | Facilities.interactNearest/updateShuttle/damageTerrain | 提炼activateShuttle，同步active、body.enable、alpha、platformRects和arena.sync，复用承载与运动 |
| 1自动炮台 | PortMechanisms.lock/fire/trace/targetHit、FireControlStudy | 增加remote模式和8秒租期，与manual区分；只选未劫持、未运行、无人操纵者。远控不能调用playerTurret.enter，否则会锁玩家到炮台 |
| 炮台弱于亲操 | FullPortEnergy.turretHit的现有耗能路径 | 加fraction参数与远控倍率，默认亲操0.03%不变；建议远控仍10发/秒、每发0.015%主能源，待实机平衡 |
| 全港加热 | EngineHeatStudy、Facilities.updateHeat、现有热暴露和伤害入口 | 新全港温度曲线，共享applyThermalEffects；每单位取max(发动机温度,地上温度)，只用一个暴露累计器。地上区域按实际区域/船舱识别，明确剔除地下，不简单按y<G判断 |
| 天基炮和两种EMP | Encounter.environmentHit、现有技能cancel、Boss学习武器命中 | 提炼interruptBoss(source,stunMs)；新增consumePrimary(fraction,reason)复用能源阶段转换，防扣到0后流程不启动 |
| 临时平台 | Arena单向站立与RampTraversal数据 | 登记独立player-only临时段，斜段复用坡面算法，导航/碰撞一致；不列为Boss支撑或弹体障碍，60秒后同步移除 |
| 5传送门 | Scene.place、Dash/Blink中断与ramps.reset | 双向player-only触发，世界时间1秒防回传，不让Boss/弹体进入。消费地图端点配置 |
| 6诱饵 | BossLearningMemory、FullPortLearning.advance/recordWeaponHit | 增加统一的瞄准目标接口；追击与锁定读诱饵，伤害碰撞始终读真实玩家。到点发现无人或被玩家攻击立即识破 |

天基炮光柱只做对Boss的横向半径判断，纵向贯穿天地，不做地形遮挡或玩家伤害。Boss只在未预警、出手、收招的空闲状态读取场上的锁定标记并躲避；不偷读玩家尚未确认的鼠标目标。临时平台的20px判定用屏幕CSS像素；世界长度和角度分别限制800、35度，有效段裁切，超限段红示意但不生成，不占第四条。

全图EMP与控制台2共用Boss打断入口，但效果集合明确分开。全图EMP需额外清浮游雷/无人机、解除已完成的炮台劫持、关闭亲操炮台并切断其供电；普通cancel只清起手，不能替代这些动作。三道波共享cast命中集合，Boss只算一次环境命中。波前沿按实际世界时间扩散；发射当帧重置平台、脉冲台并让控制台断电10秒。墙内Boss用完整碰撞体寻找最近空地再定住，沿用现有实体穿墙追击规则，不恢复已删除的量子形态。控制台2不调用召唤物/炮台/右塔复位。

## 右塔独立切片

新 `FullPortTowerCharge` 消费 `layout.eastFloatingPlatforms`，每台保存未充能/充能中/充满/耗散、各阶段世界年龄及本次充满是否已贡献。每12秒选最多2台，4秒满能；满能3秒后800ms清空。站着等满或落到满能台时立即贡献1格并进入800ms耗散，给予玩家单次跳跃资格；同次满能不重复贡献，真实重新充满后可以再贡献。

速度随脉冲台格数线性从60/s升到220/s，所有平台同一进度倍率；高度、范围和永久站立面保持。绘制、物理、arena导航和乘客同帧消费同一位置，端点折返不积累误差。开局P1/P2/P4向左、P3/P5向右，优先避开距端点不足行程25%的朝向。强化跳跃存玩家最多一次，不叠加，离台或平台清空仍可用；下一次成功首跳/二段消耗，动作锁/无效按键不消费。（2026-10-01 用户确认）现有约2倍跳高保持，基础普通680/二段640及强化sqrt(2)只定义高度；主动跳跃再按统一弹速曲线发射，当前约1.5倍起速、2.25倍上升重力并补偿固定物理步，普通/强化实际首跳约1025.63/1448.16/s，顶点后恢复原下降。HUD显示一次就绪，不遮盖Boss警告；（2026-10-02 用户已通过）锁定本版普通/二段/强化跳高度及爆发弹速，完整EMP与狂暴另验。

满6格后500ms自动发射；满能/耗散台恢复未充能，未满台的部分进度保留，速度回60/s。冷却60秒内不选择新台、充能进度暂停，平台仍移动。当前空中跳跃及已拾取资格不被EMP改写，R才清除玩家资格。右塔EMP属于武器能源类，狂暴可用。上方新增台按同一数据接口加入，不需新充能系统。

## 学习联动

总控室进入、面板操作、传送门使用和诱饵成功单独写入现有学习记忆，不塞进普通行动序列破坏移动预测。保留60秒世界时间衰减与有效样本门槛。多次进入后提高右塔电梯附近既有招式的选择权重；面板打开时提高对真实控制台位置的压力，不新增Boss技能。常用传送门后优先提前向另一端移动，仍遵守正常预警与伤害规则。

诱饵时长按衰减后的成功权重计算6→2秒；每次施放最多记录一次成功。识破和超时清掉瞄准替身，真实伤害碰撞从不转向假玩家。亲操炮台的turretHit目前未记录学习武器命中，接入统一玩家攻击命中回调，使它同样能让Boss识破诱饵。

## 调参表

所有数值收口到 `TOWER_TUNING`、`CONSOLE_TUNING`、`TIME_TUNING`；不散落在UI、技能或特效里。下表区分本轮明确规则和建议试配，尚未把试配标为用户体验通过。

| 项目 | 数值 | 性质 |
| --- | --- | --- |
| 选台周期、数量、充满时间 | 12秒、2台、4秒 | 周期/时长推荐，2台按本条 |
| 贡献、容量、自动发射 | 每次充满1格、6格、500ms | 同次不重复；真实重新充满可再次贡献 |
| 平台速度、高跳高度、充能冷却 | 60→220/s、2倍（一次）、60秒 | 2倍高度2026-10-01已确认；速度/冷却仍为推荐 |
| 满能保持、耗散 | 3秒、800ms | 推荐；拾取立即耗散 |
| 全图EMP波数、速度、波间隔 | 3道、2800/s、300ms | 前两项任务书推荐；间隔本方案建议 |
| 全图EMP击晕、狂暴击晕 | 4秒、2秒 | 任务书推荐 |
| 全图EMP控制台断电、信号干扰 | 10秒、地图8秒/画面1.5秒 | 断电按本条，其余任务书推荐 |
| 控制台容量、恢复、打断阈值 | 100、1/世界秒、实际伤害≥150 | 容量/阈值按本条；恢复速率推荐 |
| 子弹时间、退出恢复 | 20%、200ms真实时间 | 推荐 |
| 点击/拖动判别 | 20CSS屏幕像素 | 推荐 |
| 天基炮 | 40电、1.5世界秒、半径300、额外扣总主能源2% | 本条规则/半径约值；不伤玩家 |
| 临时平台 | 10电、长800、坡35度、60世界秒、最多3条 | 本条规则/长度坡度约值 |
| 1炮台 | 20电、8世界秒、10发/秒、每发扣0.015%主能源 | 前两项本条；后两项本方案弱火力建议 |
| 2EMP冲击 | 70电、3世界秒/狂暴1.5秒 | 本条规则 |
| 3全港供电 | 15电、90世界秒 | 本条规则 |
| 4全港加热 | 50电、8秒到70%/保持6秒/10秒降0 | 耗电按本条；曲线推荐 |
| 5传送门 | 30电、30世界秒、防回传1秒 | 耗电/防回传按本条；持续推荐 |
| 6诱饵 | 30电、首次6秒/每成功减1秒/最低2秒、记忆60秒衰减 | 本条规则；不加新技能 |

塔的速度跟脉冲台进度走，覆盖旧地图方案中“跟本台q加速”的文字。全港热区和发动机取较高值，连续减速、65%危险阈值、玩家每250ms热伤害、Boss每满3秒环境命中复用正式Facilities逻辑，避免两种热区重复计伤。

## 特效与音频接口

核心提供clocks和事件，特效继续沿用VfxAssetPackage.sample及现有技能事件；音频继续沿用UnifiedAudioSystem.playKey/fadeSound/stopSound与SkillAudioAdapter。各核心不创建自己的子弹时间Timer。

特效核心负责世界Sprite/Tween/Particle注册、控制台UI域区分、清道夫世界顿帧接入；手工采样的预警不再缩放第二遍。音频核心负责每轨 `clockDomain: 'world' | 'ui'`、保留baseRate，并将新声和正在播放的世界声同时变速。音乐/UI不追加detune、不变速，不暂停整个AudioContext。恢复200ms期间逐帧读取worldScale；世界暂停时世界声暂停，界面与音乐按其既有独立暂停规则处理。

以下事件为待实现协议，统一由 `scene.events` 发出。每个payload均附 `worldMs`、`uiMs`；x/y和平台端点是世界坐标，时长为世界ms，只有transitionUiMs/recoveryUiMs是界面ms。状态变化事件只在变化时发，表现每帧读取clocks，避免倍率事件淹没日志。

| 事件名 | 附加字段 |
| --- | --- |
| `tower-platform-state` | `{cycleId, platformId, from, to, charge, contributed, boostAvailable}` |
| `tower-platform-boost` | `{cycleId, platformId, x, y, jumpVelocity}`；实际强化跳使用时 |
| `tower-jump-ready` | `{cycleId, platformId, x, y}`；拾取后玩家已存一次资格 |
| `tower-emp-progress` | `{cycleId, previous, progress, capacity, speed}` |
| `tower-emp-windup` | `{castId, x, y, warningMs, waveCount}` |
| `tower-emp-fired` | `{castId, x, y, waveCount, waveSpeed, waveIntervalMs}` |
| `tower-emp-hit` | `{castId, targetId, targetType, x, y, stunMs}` |
| `tower-emp-end` | `{castId, reason}` |
| `console-power` | `{consoleId, powered, blockedUntil, reason}` |
| `console-open` | `{consoleId, x, y, battery, targetScale}` |
| `console-close` | `{consoleId, reason, recoveryUiMs}` |
| `world-time-scale` | `{scale, targetScale, transitionUiMs, reason}` |
| `console-command` | `{commandId, key, kind, cost, battery, deviceId, target, durationMs}`；无关设备/目标字段为null |
| `console-command-rejected` | `{kind, reason, battery, remainingMs}` |
| `console-orbital-lock` | `{castId, x, y, radius, lockMs}` |
| `console-orbital-hit` | `{castId, bossId, x, y, energyRemoved, environmentHit}` |
| `console-orbital-end` | `{castId, reason}`，未命中也发结束 |
| `console-platform-created` | `{platformId, x1, y1, x2, y2, expiresAt}` |
| `console-platform-removed` | `{platformId, reason}` |
| `console-emp-hit` | `{castId, bossId, x, y, stunMs, environmentHit}` |
| `console-heat-state` | `{commandId, from, to, temperature, remainingMs}` |
| `console-portal-open` | `{portalId, a:{x,y}, b:{x,y}, durationMs}` |
| `console-portal-traverse` | `{portalId, actorId, from:{x,y}, to:{x,y}, returnBlockUntil}` |
| `console-portal-close` | `{portalId, reason}` |
| `console-decoy-start` | `{castId, x, y, durationMs, effectiveSuccesses}` |
| `console-decoy-broken` | `{castId, reason, nextDurationMs}` |
| `console-decoy-end` | `{castId, reason}` |

console-close的reason包括E退出、闪避、受击、EMP断电、死亡和场景退出；消失/取消也发end或removed。天基炮、控制台EMP、全图EMP分别用不同事件与素材，不借用一个视觉协议。其他数字键的开始由console-command覆盖，结束和剩余时间复用实际设备状态。

## 管网超压区域限制

（2026-10-01 用户确认）东地下删除管网超压，只有西地下可选用。总控室不新增喷口、冷却管或替代区域技能；西地下保持现有蒸汽绕流、80/秒和480上限。生产inRegion和区域断言同步限制underWest。

## 实施顺序和验收

1. 右塔独立切片：调参表、平台同帧移动/承载、充能/一次贡献/高跳、事件。五台完整范围已随最新电梯接口启用；满能拾取/耗散/真实重充按新规则验收，完整六格EMP及狂暴还需自然拾取走完一次，不把规则夹具冒称完整循环通过。
2. 双时钟与适配器：先在正式场景验证5真实秒约推进1世界秒；Boss、弹体、动画、特效、热区、能源和冷却一致。M/导出/顿帧/面板原因组合及R清理必须通过；音乐位置推进约5秒且rate和音高不变，鼠标/UI仍实时。确认后各核心按同一协议接入。
3. 控制台：E打开地图和被打断、电池及即时扣电；逐项接天基炮、临时平台、1–6、学习。每个功能在正式地图实操一次，不用测试注入替代自然电量/冷却/路线验收。

右塔实测用A/D+空格/二段，不以Dash/Blink作为唯一路线；观察随台、左右折返、掉G后重接、S下穿、站台等满与反复踩同台。EMP检查平台承载不丢、空中轨迹不被重置、三波只算一次命中、召唤物和炮台复位、控制台断电10秒及狂暴可用。

总控室实测从G用E叫梯、S下B2、A/D走到控制台；打开后静止暴露，真实Boss≥150伤害能打断。逐功能核对立即生效、耗电、不足电拒绝、设备在运行拒绝且不扣电、打开不回电/断电不回电。天基炮穿墙不伤玩家；空闲Boss可躲，正在出招不可躲；拖线超长/超坡/第四条、从下跳上和到期消失；炮台8秒、EMP独立、地下不受全港热、传送双向防回传与诱饵学习衰减分别验证。

新增有意义的规则/时钟断言；阶段性实际浏览器用可观察状态等待并截图。截图和短录像仅留本地artifacts，不提交。实现完成后按原规则merge main、运行 `node tools/acceptance.cjs`、main ff-only并推送。合并时最小改写design-spec 3.7及东地下章节，注明2026-10-01，并删implementation-gaps里剩余隧道/列车规格引用，不覆盖地图agent的其他待办。

当前分阶段实施：本轮完成右塔已有五台的平台运动/充能/贡献/高跳及EMP规则接口，已同步最右梯接口，五台均按安全范围运动。五台已可经真实重充累积六格，但本轮实机仅拾取两次并测跳；规则夹具验证六格复位与冷却，不替代完整EMP/狂暴实机。下一切片为已批准的双时钟、呈现/音频适配和控制台基础交互。

2026-10-04按已确认“强化跳可以跳过一台”意图调整：新版平台相邻400，两段800；原高度倍率2的真实离散预期505.776＋普通二段222.25＝728.026，达不到两段。`TOWER_TUNING.jumpHeightMultiplier=2.40`，对应速度倍率sqrt(2.40)，60Hz实际入口模型强化首跳607.777＋普通二段222.25＝830.027，约30余量。数学最小约2.28223、2.3仅4.5余量，采用2.40作为实现推荐值，观感仍由用户验收。普通251.25/二段222.25、1.5弹速、下落900和820速度帽保持；保证是强化第一跳再普通第二跳，普通第一跳再强化第二跳约789，不扩大保证。

专项skip9/charge13/adapter6/jump_burst12/global_EMP10共50PASS。`node tools/acceptance_tower.cjs`保留本树五台机制检查；`node tools/acceptance_tower.cjs --east-ref=b885ad036a9d1001cdea9aa8b7a820e02c84956c`只在私服RAM读取固定map-east区域数据，真实A/D与两次Space走P1→P3，生产east.js不改。这是独立固定地图组合切片，尚待实际运行，不表示十五台全塔、自然六格EMP或狂暴实机已完成；旧实机的两倍高度日期记录不冒称新版本。
