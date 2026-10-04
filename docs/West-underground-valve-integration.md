# 西地下阀门站规则接入

2026-10-03：已实现待验收。只在 boss-core 工作，未合并 main。任务依据 west-underground-valve-brief 第 2、3、6、7 节。

## 范围

正式 FullPortScene 接入 3 支线阀、1 主干阀。删除 A/B 仪表盘互动、累计判定、输入锁定及 B1 黑暗覆盖层；旧区域数据中的 dial 条目在设施生成时过滤，地图模块由 map-art 重做。G 电源、既有电梯与 Cargo 接口保持。

真实 Dash 的即时位移及后续 tween 都使用玩家碰撞体的实际扫掠；不会预先检测目标点。同 Dash、同 Boss cast 对同阀只算一次。所有已接技能与敌方炮台的真实攻击范围统一分发给阀门和修复小队；预警不计，原命中、伤害及地形规则保持。

支线开启后该组立即归玩家，原 Boss 超压流立即停止伤害和尾流；管网超压只从封闭组中选三个已配置喷口，全部开启时不可选。玩家蒸汽不伤玩家，命中 Boss 只增加基础耗能速率、不扣即时能源。每组独立限制 6 秒一次。

三支线分别至少开启一次即可永久开放返梯，不需要同时打开。首次完成条件时若处于狂暴，记录 pending，退出狂暴后才开放；阀门和武器本身狂暴中可用。井道喷流独立，不读取阀门状态；B1 格栅位置仍由 map-art 提供。

主干开通复用既有炮台机枪弹体、射线、地形遮挡与能源接口，自动选择离 Boss 最近、未运行、未被劫持的一座；不扣总控室电量。不注册总控台 1 号功能，后续可调用同一 startAutomatic。增压对所有运行炮台生效：友方能源扣除及敌方炮弹/激光伤害乘 1.5。既有工作剩余时间只授予一次 1.5 倍，关闭后已授时间保留，伤害即时恢复；新启动/反劫持也读取同一倍率。旧敌方火控以弹药而非秒数限制运行，按剩余弹药 1.5 倍延长，不降低射击节奏。

## 推荐值（尚未逐条确认）

全部在 `WEST_VALVE_TUNING`：

| 项目 | 推荐值 |
|---|---|
| 开阀格数 | 3 |
| 未满格保留 | 20 秒 |
| 此后退格周期 | 每 5 秒一格 |
| 开阀持续 | 40 秒 |
| 玩家喷口周期 / 每次持续 | 3 秒 / 1 秒 |
| 同组环境命中最短间隔 | 6 秒 |
| 无规则影响的残雾 | 2 秒 |
| 炮台威力 / 持续增益 | +50% |

实现假设：最后有效冲击后满 20 秒开始衰退计时，首格在第 25 秒退；开阀立即喷第一轮；首次返梯条件在狂暴中完成会延后开放。自动炮台沿用已确认远控方案的基础 8 秒、复用 10 发/秒机枪，单发威力暂取手动一半（`AUTO_TURRET`），增压后 12 秒。该弱火力比例仍待实玩确认。

学习参数在 `LEARNING_TUNING`：60 秒半衰期；真实 Boss 冲击阀门的证据会增加该阀周围 600 内站位代价（3 次达到最高 1400），并最多每 8 秒推迟一次近阀出招 800ms，仍能出招且不新增技能。主干开启使合法火控劫持首次等待至多 1 秒、后续间隔 9 秒；增压自动枪瞄中 Boss 时复用现有横向规避。其余这些是本轮实现调参，未当作用户已确认数值。

## 地图数据接口

优先读取 `layout.westValves`；缺失时 `WestValveData.js` 提供 `temporary:true` 临时配置，不修改地图模块或碰撞。

```js
layout.westValves = {
 temporary: false,
 valves: [
  {id:'west-branch-1',type:'branch',x,y,width,height,groupId:'west-vents-1'},
  // 共三个 branch，各自独立 group
  {id:'west-main',type:'main',x,y,width,height}
 ],
 groups: [{id:'west-vents-1',vents:[
  {x,y,width,height,mouthX,mouthY,direction:1}, // 每组恰好三个
 ]}]
};
```

阀门 x/y/width/height 是可冲击矩形，不添加实体碰撞；vents 同名四字段是玩家蒸汽真实作用矩形。mouthX/mouthY 是 Boss 超压真实喷口原点，direction 为 ±1；不能把作用区左上角误当喷嘴原点。正式坐标由 map-art 灰盒确认，替换数据后规则不改。临时预览使用现有灰盒纹理、喷嘴和蒸汽素材，只用于看出规则；正式手轮、管线、归属特效由地图与特效 agent 接入。

公开接口：`scene.westValves.state(id)`、`snapshot()`、`bossGroups()`、`turretMultiplier()`；`facilities.startValveTurret()` 和 `playerTurret.startAutomatic(t)` 复用同一炮台逻辑。捕获状态已包含阀门快照。学习证据排队后送同一 P6 BossLearningMemory；只记真实已转格的攻击。

## 事件

| 事件 | 字段 |
|---|---|
| valve-turn | valveId, steps, source: dash / boss-skill |
| valve-open / valve-close | valveId, type: branch / main |
| valve-decay | valveId, steps |
| vent-burst | groupId, vents: [真实作用区与喷口字段], owner: player / boss |
| vent-hit-boss | groupId, x, y（真实命中位置） |
| turret-boost-start / turret-boost-end | turretId（无可选炮台则 null，其他炮台仍增压） |
| west-stair-open | 无额外业务字段 |

核心事件附 `worldMs`、`temporary`。管网超压的 boss-owned vent-burst 在首口真实释放时发一次，不在预警时发。效果可读 burstUntil/fogUntil；雾不参与视野、伤害、AI 相机入镜规则。所有计时走世界钟，M 暂停与面板 ×0.20 通用。

## 验收入口

- `node tools/check_west_valves.mjs`
- `node tools/check_valve_turrets.mjs`
- `node tools/check_valve_attack_dispatch.mjs`
- `node tools/check_valve_learning.mjs`
- `node tools/acceptance_west_valves.cjs`

实机脚本使用独立源码快照与原 Phaser 3.80.1，真实键盘双击 Dash、实际 Boss Rush、鼠标 Q 闪烁。初始位置使用明确标注的场景夹具，不声称全图通行；不调用 turn/open 代替动作。输出 PNG、短 WebM、PASS/FAIL 与失败日志在本地 `artifacts/acceptance/west-valves/`，不提交。

## 本轮实际结果

规则、炮台、攻击分发、学习检查分别 28 / 17 / 15 / 8 项，合计 68 项 PASS；相关原规则回归通过。专项实机原数值 8/8 PASS、0 浏览器错误；最终版本源码 SHA256 与记录完全一致。原40秒自动关闭、同组6秒门限、真实Dash/Rush、永久返梯、自动炮台12秒及0.0225%每发、实际鼠标Q闪入B1均已验证。四段短录像与节点PNG在 `artifacts/acceptance/west-valves/2026-10-03T20-33-46-335Z/`，保持本地。

既有总验收入口的旧仪表盘项已迁移并通过语法检查；本轮未重跑其完整旧路线。正式灰盒、正式素材、全地下通行、狂暴首次返梯及全部炮台来源的实机组合仍待后续验收（规则检查已覆盖）。8003预览来自boss-core。

## 第 6 节待合并文档补丁

按任务书要求留到合并时：design-spec 3.4 用本次阀门、喷口、主干、照明和学习规则替换旧 A/B 判定；狂暴段的 B2/B1 判定改为阀门，保留首次返梯限制；4.5 超压补封闭喷口组限制；删除“B1 黑暗中同样适用”，同时移除旧 A/B 与半径140的调参条目。标 2026-10-03 确认。此次不动受保护文档、不合并 main。
