# 左塔井道喷流 v2

状态：**已实现待验收**（2026-10-02）。本版取代旧单柱、黄框和旧能量特效；不再要求立管/接头坐标，不使用 `d.risers`。只改技能、通用状态和生命提示，地图几何、楼板、电梯碰撞与素材不改。

## 规则与调参

所有技能试配值在 `FullPortShaftJet.js / SHAFT_JET_TUNING`。用户确认多柱、不同高度、前锋向上推进、持续后消退、灼烧/衰减减速/禁自然恢复、穿层不改实体碰撞及电梯推到最高层。下表除已确认的约90ms上冲节奏外，数值仍是**推荐值，待体验确认**；立方指数3为对齐该演示节奏的实现值：

| 项目 | 当前值 |
|---|---|
| 柱数 | 无学习证据默认3；有证据按强度在2–4间 |
| 宽 / 中心间距 | 180 / 375，净空195；边界处向区内布置，锁定后不跟随 |
| 高度 / 底部 | 每柱不同，1.5–4层；底部与玩家所在层的下一条共享FLOORS楼板顶线一致，不再下移40（2026-10-04 指令） |
| 预警 | 默认1800ms、学习后最短1000ms |
| 前锋 / 持续 / 衰减 | 90ms立方快冲（risePower=3），约33ms达到75%；到顶后1200ms有判定；400ms无判定衰减 |
| 首次伤害 / 上限 | 100；多柱及后续灼烧共用300/施放 |
| 灼烧 | 50/s、4000ms，每250ms结算12.5，期间禁止自然回血 |
| 减速 | 普通移动瞬间减50%，2000ms内线性恢复 |
| 原有收势 / 冷却 | 700ms / 30000ms；原有选招流程保持 |
| 原有首次可选 / 收后间隔 | 14000ms / 1200ms |
| 学习强度归一化 | 动作模式有效样本8，单方向实际移动/Dash观察6 |

任务书预警表推荐1400ms，但同一行明确“与现值不同以现值为准”，故保留原1800ms。楼层从共享 `FLOORS` 读取；取G–5F相邻层高中位数，当前已同步左塔每层1024的数据，不把5F=1152等坐标硬写进技能。很高位置的柱顶可超出地图上缘，不因上缘裁切把不同高度变为一样。

（2026-10-04：起始楼板对齐）移除原40世界单位的底部偏移；`shaft-jet-warning.columns[].bottomY`、释放帧真实前沿与只读状态均取同一下一条共享楼板顶线，特效喷口直接消费这一坐标。锁定x、柱间距、柱高与已通过90ms上冲节奏保持。新左塔中庭存在错落平台及空隙，某些x在该楼层线没有实体板：本次不移动柱x、不向下寻找另一块板、不改地图碰撞，以免改变冻结的攻击高度；这部分喷口着地表现待地图/特效协调。

（2026-10-02：技能核心同步已确认上冲节奏）所有柱子用同一90ms上冲时长、按各自高度推进；以 `1-(1-t)^3` 保持约33ms到四分之三的已确认节奏。释放当帧前锋仍在底部，不瞬间生成整柱判定。`shaftJetFront` 是判定和只读状态的唯一前沿来源，表现不得另外播放一条更快或更慢的弹道。数值3000/s的旧推荐值由本节奏替换，其余推荐值保持。

每次施放只采样一次已有学习记忆中的实际移动/Dash及动作模式样本；不读取输入、未来位置或新增技能。冷却、区域检查、穿刺强光/劫持炮台互斥、原Boss攻击动画及原地暴露保留。

布局层可调用 `shaftJet.start({target:{x,y}})`：x为世界中心、y为参考脚底，只影响本次锁柱中心及起始楼层，默认无参数继续读取真实玩家。点须为左塔区域内的有限坐标；非法/区域外返回false，不消费冷却、不发事件、不移动玩家。边缘仍沿原180柱宽夹到区内；真实玩家所属区域、Boss视野、穿透互斥、进行中的施放与冷却检查照常。调用后修改target不会移动已锁定的柱。公共发招包装由技能核心统一接口提供。

## 判定和通用状态

前锋到达的区域才有伤害，实心楼板不截断喷柱；不移除任何实体碰撞。留在柱内/再进入只刷新灼烧和减速，不再扣首次100。Dash中、Blink中及原有乘梯保护免接触；Dash结束仍在柱内才命中。F不直接格挡喷流。

`FullPortStatusEffects` 用统一战斗时钟：灼烧、线性减速和禁回血可供其他技能复用。普通A/D及自动踏阶读取减速；跳跃、Dash和Blink不改。灼烧刷新不推迟下一次250ms结算，最大减速优先；自然回血只在没有灼烧时恢复。喷柱完成/取消后，残余灼烧继续但保留同一伤害预算，灼烧结束才清预算，避免收招后额外伤害。M暂停冻结；巡览免伤但状态仍按其世界钟过期，不在返回战斗补扣。死亡、R和场景关闭清理状态。

电梯只在前锋实际碰到轿厢时受推升；使用原 `pushLiftByJet / pushLiftToTop / advanceLift`，货梯到数据中的5F、登顶梯到T，关门后连续升高，不瞬移。未供电和喷柱结束不取消已给予的外力行程；乘客先建立原有保护。

“5F（现6F）”按用户所指的大型货梯顶层停靠点处理，技能选择实际 `ys` 的最高位置、事件返回对应 `stops` 标签；不修改地图楼层命名。地图交付新1152停靠高度或6F标签后，技能直接消费，不内置2560/1152或把乘客穿过实体楼板。

## 事件接口

订阅 `scene.events.on(name, data => ...)`；每柱id在整次施放不变。字段如下：

| 事件 | 数据 |
|---|---|
| shaft-jet-warning | { castId, columns:[{id,x,width,bottomY,topY}], warningMs } |
| shaft-jet-erupt | { castId, columnId, riseSpeed }；riseSpeed为该柱高度/90ms的平均世界速度，仅兼容字段 |
| shaft-jet-front | { castId, columnId, frontY }，推进期间每次世界更新 |
| shaft-jet-sustain | { castId, columnId, durationMs } |
| shaft-jet-hit | { castId, columnId, x, y, amount }，实际首次扣血才发 |
| shaft-jet-burn | { castId, state:'start'|'end', durationMs } |
| shaft-jet-lift | { castId, liftId, targetStop } |
| shaft-jet-end | { castId, reason:'complete'|'cancel' } |

时间和尺寸均为世界单位/ms。可只读 `presentationState()` 获取当前逐柱frontY/stage/topAt以及at/releasedAt/warningMs；返回独立副本，不写入规则。burn的start只发一次，刷新延长时间不重复建特效；end可能晚于喷柱end，订阅方应分别管理玩家状态和喷柱。普通结束、环境打断、离区/离屏、死亡和关闭都发一次end；致死首次命中保证hit在end之前。

快速上冲不是匀速弹道：特效必须订阅 `shaft-jet-front` 或读取当前snapshot的 `frontY`，不能用平均 `riseSpeed` 积分另算。逐柱snapshot另提供 `riseMs/risePower` 供调试，8个事件原字段保持不变；停止和暂停沿统一世界钟。

通用事件：`player-status-burn {castId,source,state,durationMs,reason?}`、`player-status-slow {key,state,durationMs,amount,reason?}`。减速强度/剩余时间从 `encounter.statuses` 读取；核心负责伤害、状态和预算，特效不要重复结算。

## 验收与边界

```text
node tools/check_full_port_shaft_jet.mjs
node tools/check_full_port_status_effects.mjs
node tools/check_full_port_lifts.mjs
node tools/acceptance_shaft_jet.cjs
node tools/acceptance_shaft_jet.cjs --only=floor-origins
```

实机脚本自启私有源码快照服务器，不占用8003；明确初始定位/单技能/持有其他Boss攻击，后续真实A/D、双击方向、E、M、R操作。输出PASS/FAIL、失败步骤、PNG、状态/伤害/电梯日志、源码SHA256及trace到本地 `artifacts/acceptance/boss-shaft-jet/<UTC时间>/`，不提交。是单技能验收，不是全图连续通行或自然AI平衡。

`--only=floor-origins` 是2026-10-04的底线对齐日常切片：在新塔1F左台与5F右台完成真实A/D进入柱间，核对每柱事件与实际下一层板顶、90ms前沿及碰撞保持。两处选定列中心有实体板，不代表全中庭所有x都有板。完整脚本里原x2700登顶梯场景仍需按新塔x580的电梯位置迁移；本切片不删除或放宽旧电梯断言，不声称已跑完其余场景。

2026-10-04实际切片通过：1F左台真实A移动1200→1003.67、脚底保持5248，三柱bottomY=G6272；5F右台真实D移动2350→2546.33、脚底保持1152，三柱bottomY=4F2176。两场景全身进入柱间、生命2000、楼板碰撞保持；约33.34ms前沿达到75.05%，90ms到顶的第一实际帧完成，0浏览器错误。证据仅本地 `artifacts/acceptance/boss-shaft-jet/2026-10-04T08-57-38-838Z/`（result.json、各层warning/active-gap PNG、trace.zip），未提交；正式喷口/蒸汽表现不在本切片中。

**主线新表现尚未完整接入**：旧代码黄框/箭头与借用 `pathbreaker_energy` 已删除，主线当前保留文字倒计时和生命条“恢复被禁用”。压力预警素材已于2026-10-02获通过并交特效核心，90ms成组上冲节奏已确认；正式预警/蒸汽与真实前沿联调、灼烧火星/减速拖尾、80ms命中顿帧、电梯底汽及专属音效仍由素材/特效/音频agent继续。仅技能实机检查不代表新蒸汽美术通过。旧原始素材保留。
