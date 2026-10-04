# boss-core → boss-ai 调用协议（2026-10-04）

仅交接已有技能和画像数据。布局打分、局的时间和文字属于 boss-ai；本接口不自动发动局、不改伤害/预警/地形，不移动玩家或 Boss，不重置冷却。

正式场景持有 `scene.bossCore`，同一实例也在 `scene.encounter.bossAPI`。核心在遇敌创建时安装，退出或 R 重试销毁并重建，调用者不要另建实例。

```js
const response = scene.bossCore.requestSkill({
  skill: 'shaftJet',
  target: {x: 1200, y: 5248}, // 世界X中心、Y脚底；实际点从场景/地图数据读取
  requestId: 'ploy-17-spring', // 可选，长度≤128
});
if (response.accepted) {
  // {accepted:true, requestId, skill, castId, worldMs, target}
  // 后续按真实技能事件的 castId 跟踪，不用界面时间推算命中。
}
const profile = scene.bossCore.playerProfile();
```

`requestSkill`同步申请本次施放，只在当前可发动时成功，不排队、不预留攻击槽。拒绝后没有消费冷却或强行绕过收招；调用者可以在下一次正常选招时重新评估，不每帧强制发动。`requestId`用于日志关联，不是幂等锁；成功后实际技能占槽会阻止重复请求。

| 技能ID | 指定目标 |
|---|---|
| `scare`（别名`rush`） | 可选`{x,y}`作为首段瞄准基点，仍按当前实际观察到的玩家速度预判；首段锁定后不变，第二段起照常重新预判真实玩家。点不是Boss移动/传送指令 |
| `shaftJet`（别名`shaft-jet`） | 可选`{x,y}`锁定本次柱组中心与起始楼层，裁到左塔合法横向范围、读取共享FLOORS顶线。玩家仍须在左塔，穿透互斥等限制保持 |
| `slaughter`（别名`phantom`）、`missiles`、`magnetic`（别名`rail-tether`）、`anchorSweep`、`airspace`、`fracture`、`overpressure`、`prediction`、`barrier`、`gravity` | 通过原选招条件调用，不带target；这些技能保留既有镜头/表面/逐发追踪规则。显式target返回`target-unsupported`，不会默默忽略点或冒充支持 |
| `scavenger`、`piercing`、`drones`、`suppression` | 只在原组选择器当前返回该招时可申请，不跳过原触发条件；暂不支持target |

所有点先校验有限坐标和世界边界；喷流进一步校验左塔区域。非法点不消费冷却、不产生预警。今日第一局“赶入喷流”所需两个目标入口已提供；其他技能要指定切段或设施出口时，先按原技能已有数据能力对接，不由布局层写技能对象或改碰撞。

共用原`FullPortPressure.attackCandidates()`与`commitSelection()`，与普通选招使用同一套候选判定、冷却缩放和轮转。共用当前攻击占槽、已释放危险弹体、Boss硬直、正常间隔、镜头/实体位置条件、穿透互斥、地形安全证明、重力后近身保护、区域和学习触发条件。休息期不提前出招，地图炮台劫持未完成时不并发。

拒绝返回`{accepted:false,reason,requestId?,remainingMs?}`：`inactive`、`paused`、`busy`、`rest`、`view-or-position`、`valve-avoidance`、`unknown-skill`、`invalid-target`、`invalid-request-id`、`target-unsupported`、`skill-unavailable`、`cast-rejected`。`rest.remainingMs`是世界时间；UI不能自行把它当真实秒。

核心日志`boss-core-skill-request`含申请结果、技能ID、requestId与实际castId；技能特效/音频继续订阅既有技能事件。`rush-warning/dash/stop/hit/end`按`castId/segment/worldMs`；`shaft-jet-warning/erupt/front/sustain/hit/burn/lift/end`按`castId/columnId`。预警长度权威来源是 `src/Systems/full-port/FullPortRush.js` 导出的 `RUSH_TUNING.range=1800`，不能把未提供的range当成事件字段。

画像协议见[FullPort-player-profile-interface.md](FullPort-player-profile-interface.md)。所有记忆按世界时间60秒半衰期；无证据返回unknown，不能读取未来输入、鼠标目标或隐藏玩家意图。读画像不消耗随机种子，不触发布局或技能。

本接口属于已实现待验收。2026-10-04开发自测：BossAPI19项、画像23项专项PASS；`tools/acceptance_rush.cjs` 10步实机PASS、0浏览器错误，其中公共`scene.bossCore.requestSkill`验证申请结果、castId、目标仅影响首段及后续恢复真实玩家预判，真实F验证画像成功结算。证据在本地`artifacts/acceptance/rush-v2/2026-10-04T08-58-53-267Z/result.json`，未修改原技能冷却。今日合并main条件与证据通过信箱单独交付；不代表布局层、文字、其他目标能力或自由战斗平衡已完成。
