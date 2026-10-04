# 正式船舱五区热量接口

2026-10-04。数值依据 map-dock e848a38 的 design-spec 3.5 及已确认功能包络。此接口不修改地图碰撞、CABIN、按钮或船楼；Facilities 已接入正式数据分支，实机验收尚未完成。

- FullPortEngineHeatState 接受完整 `{version:3,zones:[{id,boxes:[[x,y,w,h],...]}]}`，P/S1/S2/S3/S4 缺项即禁用，不推断旧地图。只有正式机舱数据才可启用；旧 EngineHeatStudy 保持秒单位。
- `press('start'|'safety',{controlId})` 严格 I1→I2；I2 才开始2秒预警、20秒升温、4秒维持、至少40秒散热。`update(worldDeltaMs,{tracks:[]})` 唯一推进世界毫秒。全部热区归零且最早66秒才可再启。
- `sample(body,{atMs,airborne,character})` 和 `snapshot()` 只读，返回每区真实热量、阶段、S2前沿及当地效果。P/S1/S2/S3/S4 最大减速90/60/40/20/5%；P热量≥65%玩家50/s，其余次区不热伤。S2实际空中角色输出120/s²，不改跳跃次数或楼板。
- FullPortThermalApplication 独占热暴露账本。P/S2/S3分别1500/3000/5000毫秒，基础耗散永久加0.02/0.01/0.005。跨区保留真实余毫秒，进入较短间隔立刻逐次结算；有效S1/S4暂停，离场/当前计数源低于65%清零。玩家独占一条250ms DoT流，不和全港热重复伤害。暂停冻结；巡览只推进机械，清战斗暂存及位置历史，永久已获得奖金保留。
- `Energy.addHeatDrainBonus(addedRate)` 仅主能源期接收，按基础速率加算；不直接扣总量、不计环境命中、不复利、不打断、不新增学习。Encounter仍唯一推进Energy，新事件只影响随后tick，狂暴60秒保持。
- FullPortEngineAirflow 只拥有 `body.acceleration.y` 的小修正。player保持正净重力，离场/禁用/R恢复自己的原值，外部已接管值不覆盖。无重力Boss必须显式 `{allowFlying:true}`；原地固定施放/蓝光接近期间接线必须清气流，不越过技能自己的位置/扫掠规则。

事件由调用方一次转发，通用 `{kind,cycleId,worldMs}`：`engine-start-attempt {controlId,control,accepted,reason}`、`engine-heat-phase {phase}`、`engine-heat-end {reason}`；耗散事件 `engine-boss-dissipation {objectId,zoneId,intervalMs,addedRate,totalRate,remainderMs}`。`addedRate` 是本次基础速率增量，不能重复加 `totalRate`。Application另返回 `thermal-player-dot {objectId,source,zoneId,amount,dot,worldMs}` 与 `global-heat-environment-hit {objectId,source,intervalMs,remainderMs,worldMs}`，供唯一玩家伤害/原环境命中口消费。

推荐解释尚未体验确认：热传播关键帧之间采用连续分段线性插值，S2采用连续由下向上热前沿；全港热与当地发动机热按归一热量q较高的一整套效果取一次，完全相等时发动机优先，S2弱气流独立保留。因为次区减速上限不同，该q比较可能选择比全港热更弱的效果，明确作为待审假设，不写成新的用户已通过规则。所有曲线与数值集中在 ENGINE_HEAT_TUNING / ENGINE_HEAT_RECOMMENDED_CURVES。

直接按钮事件与 Application 推进事件的 `worldMs` 均使用共享世界时钟原点；热模型晚于世界初始化时，仅按钮即时事件加一次 `offsetMs`，已映射的推进事件不再加算。

验证入口：`node tools/check_full_port_engine_heat_state.mjs`（36）、`check_full_port_thermal_application.mjs`（28）、`check_full_port_heat_energy.mjs`（6）、`check_full_port_heat_airflow.mjs`（8）、`check_full_port_thermal_facilities.mjs`（35，直接载入生产类）；另保留原Energy8及旧热量检查。以上纯检查不替代真实E两按钮、五区移动、热态逃离、气流、FPS或正式VFX/音频验收。

Facilities 只在正式 `dockGreybox.version===3` 且主机舱为 `[17780,6336,2940,1472]` 时启用。优先读取 `layout.dockHeatZones`，支持五区数组或 `{zones}`；显式错误数据抛出明确错误，字段完全缺失才读取已确认包络副本。其他地图保留旧秒单位 EngineHeatStudy。真实 E 在 Encounter 消费，先仅同步热状态/暴露账本，再执行 I1/I2；Facilities 每个世界tick只应用一次最终减速。世界暂停冻结，巡览只推进机械热周期；Blink、传送门和实际 body reset 按离散位移清历史，不积分经过的中间热区。

主能源耗尽演出、扫描和撤离时，沿用原环境玩家减速；从更新后的只读热量取样，每tick乘一次。原 `canAttack` 伤害/暴露保护保持，Boss 的演出速度和气流不被这个分支改动。巡览明确只推进机械热周期、清战斗采样与气流，不能作为热伤或战斗手感验收。

气流采样注册在 FullPortTime 推进之后、Arcade 物理之前；玩家在 Dash/Blink/乘梯时、Boss 在真实落脚/蓝光接近/技能施放/硬直时清除自己的气流修正。退出区域、禁用/替换 body、R/shutdown 也清理。现有飞控可能覆盖纵速，所以该接线仍不能证明 Boss 实机可见上浮。
