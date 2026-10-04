# FullPort 玩家画像只读接口

2026-10-04 接口交付。boss-core提供已发生、可观察的证据；boss-ai负责布局选择，本模块不选招、不增设机制、不改技能数值或既有学习记忆。正式场景通过`scene.bossCore.playerProfile()`读取；底层为`FullPortPlayerProfile(encounter)`，由核心将实际`encounter.log()`行交给`observe(row)`，场景退出调用`destroy()`。

```js
const profile = scene.bossCore.playerProfile();
if (profile.escape.status === 'known') {
  const direction = profile.escape.preferred; // left / right / up / down
  const evidence = profile.escape.effectiveSamples;
}
const rate = profile.parry.successRate; // 缺乏已结算的真实尝试时为null
```

## 数据与时钟

所有统计沿用60世界秒半衰期，当前时刻只读`encounter.clock`，不使用日志、输入或将来事件的时间推进画像。世界暂停/子弹时间自然遵循中央时钟；读取不推进世界、学习记忆、随机种子或选招，不修剪储存，也不写入新证据。返回对象及全部嵌套数组/对象是深拷贝。

`PLAYER_PROFILE_TUNING`提供`halfLife:60000`、`maxBuckets:64`、`maxResolvedIds:64`、`minWeight:0.01`和标签长度上限128。后四项只限制只读画像的存储/数值噪声，不是新增战斗或布局调参。证据桶超64时丢弃最早入桶的一项；已结算尝试ID只保留最近64个。有效样本小于0.01不显示为已知，不在读取时删除原桶。

| 字段 | 语义 |
| --- | --- |
| `worldMs / halfLifeMs / source / destroyed` | 当前世界时刻、60000、`observed-events`、是否退出清理 |
| `escape` | `{status,preferred,effectiveSamples,directions}`；四个方向各含`{count,effectiveSamples,share}`，无证据为`unknown/null` |
| `blink` | `{status,count,effectiveSamples,stages}`；每项`{skill,stage,count,effectiveSamples,meanStageDelayMs,meanSinceCastMs}` |
| `facilities` | `{status,preferred,effectiveSamples,items}`；首选`{type,id}`或null，各项`{type,id,count,effectiveSamples,share}` |
| `parry` | `{status,successRate,resolved,successes,failures,effectiveResolved,effectiveSuccesses,effectiveFailures,pending}`；`pending`为`{attemptId,startedAt,until,active}`或null |

`count/resolved/successes/failures`是当前保留且可显示证据桶的历史次数；打分应使用半衰期后的`effectiveSamples`及比例。`parry.successRate`为衰减后的成功证据除以衰减后的全部已结算证据，并非原始次数简单相除。`pending`不进入分母；其`active:false`只表示观察到的格挡窗口已经结束，读取不会替实际`parry-expired`日志结算失败。

## 证据边界

先按日志种类过滤，只有相关的实际动作、格挡与设施证据才调用已有`learning.visible()`视线检查；逐帧蒸汽、平台、普通技能/VFX日志不扫描全图，也不会清掉正在等待结果的格挡尝试。巡览、退出、全图/导出、世界暂停、不可见和预览数据不采样，缺少视线接口也不假定可见。

| 画像项 | 唯一依据 / 不推测的内容 |
| --- | --- |
| 常用逃跑方向 | 威胁期间真实`learning-evidence`中的`action:move-left/right/up/down`或`action:dash-left/right/up/down`；方向是世界方向，表示威胁下的已发生移动，不推测玩家的意图或将去的位置 |
| Blink时机 | 真实`action:blink`证据；按当时pressure模块的实际`kind/stage`分桶，使用已经开始的`warningAt/rushAt/recoverAt/stageAt/volleyAt/scanAt/alertAt/releasedAt`等时间。已有阶段没有明确起点则`meanStageDelayMs:null`；能读到施放起点才报告`meanSinceCastMs`；无攻击时记`none/idle`，不读排队按键或Blink目标 |
| 常用电梯 | 真实`lift-board {lift,...}`；它在既有乘梯保护设置后记录，因此允许这一次登梯证据，但仍要求视线可见，不能从安全舱内继续采样动作 |
| 常用炮台 | 真实`turret-player-start {id,...}`；不把自动炮台或Boss劫持当成玩家亲自使用 |
| 常用控制台 | 真实核心`console-open {consoleId,source:'core',previewData:false,...}`；不从UI显示或预览猜测进入 |
| 常用阀门 | 真实成功`valve-turn {valveId,source:'dash',steps}`，每次成功玩家冲击计一次。Boss攻击转阀不算玩家设施使用；`valve-open`没有操作者，不能凭它推断玩家开阀 |

已释放的炮弹/炸弹、磁轨危险飞箱、锚链危险飞箱及清道夫电面仍可作为威胁背景；无伤、只做视觉或已命中过玩家的锚链飞箱不作为新的玩家威胁。现在没有真实玩家传送门通行日志，因此门的使用频率保持未知，不从位置变化猜测。

## Parry结算协议

真实F分支发`parry-attempt {attemptId,until}`，实际窗口到期发`parry-expired {attemptId}`；既有`parry-success`没有ID时，只能结算已观察且仍在有效窗口的当前尝试。未来窗口期限是本次已发生按键的实际期限，不是未来玩家输入的预测。

成功、到期、实际正值非DOT的`player-hit`、明确`anchor-guard-break`分别结算成功或失败，一次只结算一次。实际受伤后随后发出的破防/学习失败日志不会再次增加分母。没有已观察尝试的成功不伪造分母；已过期尝试不吸收后续成功/受伤，未知尝试被新尝试替换时也不猜测失败。相关结果若不可见则丢弃该待定尝试，保留未知。

核心面板开关、实际战斗结束与销毁只取消未定尝试，不记失败；无关日志不取消。模块不订阅或修改键位、场景、技能和动画，也不把未知值填成某种偏好或默认格挡成功率。

## 验证

`node tools/check_full_port_player_profile.mjs`：2026-10-04，23项PASS，覆盖实际证据与未知值、阶段延迟、60世界秒衰减、方向/设施边界、真实格挡分母与双事件去重、不可见过滤、相关日志前置过滤、未来日志时间不推进采样、读数不修改随机种子、深拷贝、容量上限和清理。实机`tools/acceptance_rush.cjs` 10步PASS、0浏览器错误，公共接口读取四指标并验证真实F结算1次成功/1次已结算；未在该场景产生的Blink和设施记录仍为unknown，不注入假证据。证据在本地`artifacts/acceptance/rush-v2/2026-10-04T08-58-53-267Z/result.json`。检查通过不代表布局系统或自由战斗已获用户通过。
