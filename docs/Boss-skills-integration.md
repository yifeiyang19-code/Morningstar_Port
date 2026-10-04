# Boss 首组技能接入（2026-09-28）

状态：**已实现待验收**。正式 FullPortScene 中接入；与地图美术并行，保持地图几何和美术素材不变。

## 2026-10-01 Boss追击防卡位（已实现待验收）

- 取消量子闪烁和穿墙形态禁招循环；普通追击保持原机体，可穿墙。每次自然选招/新火控劫持前，蓝光接近完整入镜、全身体积空闲且有完整脚底支撑的落点，实体显现后才播放原技能预警。正在施放、蓄力、收招或被环境打硬直时不另起接近；冲刺无接触伤害，基础主能源仍为12分钟。
- 落点使用实时地形/箱体，合并相邻支持面后减去身体尺寸扩张的障碍区间，避免固定几处采样被挡而漏掉可站空隙；到位前后检查移动/毁箱、玩家距离及镜头变化。首轮优先水平平台/稳定箱顶，坡道使用附近水平落点，不改地图几何。
- （2026-10-04 已实现待验收：移动支撑兼容）单一真实导航面足以托住完整脚宽时，蓝光接近和350ms显形后的等待落点跟随该面的相对位置，每帧仍复核完整身体、支撑、入镜和玩家距离；支撑移除、身份替换、变窄或受遮挡时撤销许可。跨多段窄支撑仍走原固定点检查；不改变选点评分、技能视线规则、速度、预警或地图。新增 `node tools/check_full_port_pursuit_moving_support.mjs`（15项），原追击10组与诱饵24项保留。
- 蓝光复用已加载的蓝机体帧、25/6固定比例及蓝色加法残影；跟随战斗时钟，M冻结，环境命中/能源转换/巡览/胜负/R清理。试配5600世界单位/秒、180–1000ms行程、到位后350ms显现，不压缩各技能原有预警；已激活炮台的供能不因本体准备下一招而撤销，离屏/非战斗期仍停用。
- 命令：`node tools/check_full_port_pursuit.mjs`（10组）、`node tools/check_port_mechanisms.mjs`、`node tools/acceptance_pursuit.cjs`；新实机脚本用明确标注的Cargo巡览入口作为起点，箱顶用A/D+Space、R2箱间用鼠标+Q到达，F/Space/Q/M/R均真实输入，不覆写位置、AI、生命、能源或地形。Q路线不算攀爬通行证明。截图/日志/trace位于`artifacts/acceptance/boss-pursuit/<运行时间>/`，失败保留FAIL截图和步骤。本项不扩大为全图自由战斗平衡通过。
- 实机6项PASS/退出0/错误0：箱顶与R2箱间各静止约35秒，均自然选招5次、量子帧0；19项自然预警时间核对通过，逐次起手完整机体可见、体积空闲且有支撑。磁轨随后吸走原支撑箱并悬停沿用原规则。真实M冻结光体/残影/时钟，R在蓝光飞行中销毁全部旧对象；先前捕获的Phaser先销毁body再清蓝光错误已修，10组专项含该顺序回归。证据`artifacts/acceptance/boss-pursuit/2026-10-01T22-56-58-757Z/`，截图`boss-skills/boss-blue-approach-live.png`、`boss-blue-landing-live.png`。
- 追击10组、炮台、主动轮转、伤害9项与能源8项专项PASS。同步main 3cf1fc3（含断桥清单及素材LFS迁移）后，最后`node tools/acceptance.cjs`退出0：41项/32段真实键盘路线PASS、错误0；证据`artifacts/acceptance/2026-10-01T22-56-29-759Z/`。两份最终实机报告全部源码哈希与交付版本一致，本地音频/截图为真实素材。本轮未做整场12分钟/全图平衡验收，蓝光表现仍待用户体验确认。

## 2026-10-01 幻影预警线补接（用户已通过）

- 用户确认“幻影节奏合适”，锁定每斩1600ms预警、2100/s飞速、六斩及700ms间隔；本轮仅补漏接的路线提示，不改判定/伤害/飞行/打断规则。
- 复用已加载的common.targeting/range-strip四帧橙红像素素材，按24px整段重复、尾段裁切及固定25/12铺满锁定sx/ex/hitY；高于地形与角色，Boss左右镜像一致。每斩发射时清自己的线，打断/离屏/R清理未发线，M按战斗时钟冻结；未生成新素材或用graphics代替美术。
- 专项仍运行`node tools/check_full_port_arsenal.mjs`与`node tools/acceptance_phantom.cjs`；新增整条跨度、固定缩放、深度、M暂停/发射/取消/R清理，以及左右实机截图橙红像素覆盖的断言。用户2026-10-01确认当前幻影斩击实机，包含已补预警线；不扩大为其它技能或全局平衡通过。
- 新实机8项PASS/错误0，左右可见路线橙红像素覆盖99.75%/100%，证据`artifacts/acceptance/boss-phantom/2026-10-01T19-40-18-254Z/`；预警图已更新。合并main 418c925后基础41项/32段路线PASS/错误0、全部源码哈希一致，证据`artifacts/acceptance/2026-10-01T19-43-28-093Z/`。本次未重复旧综合脚本的原地等清道夫入口，不把其历史失败算通过。

## 2026-10-01 幻影突袭屏幕贯穿修复（用户已通过）

- 从玩家背对的屏幕边缘出发，持续冲到每斩预警锁定的另一端；整轮方向固定，每斩分别锁定高度与端点，不追踪。无视地形，命中/格挡不停止；Boss环境硬直或离屏只取消未释放的斩击，已经飞出的幻影继续到终点。完成幻影不提前清Boss硬直或受伤动作。
- 预警由整轮1100ms加局部220ms改为每斩1600ms，提前显示已有紫/绿预警素材；速度由约1800/s提高到2100/s。六斩、700ms、单斩90/总540及逐斩格挡保留，已有机体/刀光/残影素材复用，不新增代码绘制预警线。当前幻影斩击实机已于2026-10-01获用户通过。
- 专项命令：`node tools/check_full_port_arsenal.mjs`、`node tools/acceptance_phantom.cjs`。浏览器脚本在正式地图明确使用位置/单招隔离fixture，A/D/F/Space/M/R均真实按键；环境打断fixture调用真实damageBoss接口。不修改生命、伤害、时间、镜头或地形，不当作自然选招或全图通行证据。
- 8项实机PASS、浏览器错误0；日志/截图/追踪在`artifacts/acceptance/boss-phantom/2026-10-01T19-16-21-748Z/`。覆盖左右端点、六斩/间隔/伤害、格挡续飞、已有Cargo遮挡穿越、跳跃躲第一斩、M冻结、环境硬直/离屏续飞及R清理；保留实机截图`boss-skills/phantom-warning-live.png`、`boss-skills/phantom-flight-live.png`。最远端指每斩锁定的镜头另一端，不是世界地图边界。
- 同步main ae849ae后，合并前`node tools/acceptance.cjs`退出0：41项/32段真实键盘路线PASS、错误0，全部源码哈希一致；证据`artifacts/acceptance/2026-10-01T19-18-59-279Z/`。旧`acceptance_boss.cjs`复跑在等待自然清道夫时超时：原地待机玩家先被其它招式打死，尚未进入幻影步骤；保留FAIL截图/trace于`artifacts/acceptance/boss-skills/2026-10-01T19-22-06-473Z/`，未据此改其它技能/调度或放宽断言，其幻影F等待已改为观察实际飞行接近。

下文为2026-09-28初次接入记录；旧能源、其它技能进度以各技能最新集成文档为准。

## 接入范围

- 清道夫：信号弹、落点预警、电流坠落；沿坠落路径先求实际承载面。冲击150，电面每250ms结算12.5，持续6秒，每次施放最多450。电面跟随移动箱体，承载面删除后立即失效；Dash/Blink期间不受电面伤害。已释放的电流不因Boss离屏或被环境击中而凭空消失。
- 穿刺强光：每束分别锁定整条射线，预警后发射，三束各180、每次施放最多540。穿透地形但不破坏地形；锁定后不追踪。长时间停留或被遮挡触发，与已接入的炮塔穿透攻击互斥。
- 幻影突袭：紫绿交替6斩，间隔700ms，当前按2026-10-01屏幕贯穿规则执行；每斩90、上限540。格挡仅挡本次斩击，不取消剩余连招。
- 集束飞弹：有限转向、接近目标后锁定轨迹；保留4帧动画。沿运动线段先判定最近地形阻挡，避免隔墙命中；每枚60、施放上限480。
- 必要战斗基础：玩家2000生命、战斗中每秒恢复1；单次实际伤害达到150后无敌600ms，小额直击在无敌期间也被阻挡；持续伤害独立结算。格挡窗口170ms，失败后冷却300ms，成功立即可再次格挡并保护100ms。

## 资源接入清单

| 资源/原玩法 | 处理 |
| --- | --- |
| Boss原有行走、蓄力、攻击动画 | 保留 |
| 紫/绿机体原图拆件动作、刀光、残影 | 改造时序及距离，保留原素材 |
| 四帧导弹与炮口素材 | 保留，改造运动与碰撞 |
| pathbreaker_energy / pathbreaker_arc_loop | 改造用途，复用作信号、电流和射线效果 |
| 旧开路者的蓝机体注能招式 | 正式场景停用；原文件、素材与参考场景保留 |
| 无人机、火力压制、学习技能、其他区域技能 | 尚未接入 |

## 我做的假设与边界

已确认的伤害、次数、6秒电面和700ms斩击间隔按设计执行。未确认的试配参数集中在 SKILL_TUNING / MISSILE_TUNING：清道夫预警1600ms、坠落450ms；强光预警900ms、束间300ms；飞弹16枚、4组×4连发（组内50ms/组间200ms，2026-10-03）、上侧扇形起飞、200ms无制导+120ms 360°/s点火收束（不锁定）、出膛500→920/s、之后每秒90度转向、500距离内锁定。它们不是新增的用户已确认标准。

本轮完成四个技能的执行与基础调度，不接入未确认的 Utility AI 草案。玩家停留判据暂用8秒累计移动不足400世界单位，遮挡判据6秒；新招冷却和收招空档仍是试配值。

Boss仍沿用120HP胜负，能源/狂暴/撤离流程未改。其他旧技能及炮塔的整次施放伤害上限、环境热区每250ms伤害迁移尚未完成；旧伤害来源只做数值映射，不能据此声称全系统平衡已完成。自由战斗平衡、全图多状态通行、整套Boss技能均未完成验收。

## 运行与证据

在项目根目录执行（Node及Playwright已安装）：

```text
node tools/check_full_port_damage.mjs
node tools/check_full_port_arsenal.mjs
node tools/check_full_port_skills.mjs
node tools/check_full_port_pursuit.mjs
node tools/acceptance_boss.cjs
```

浏览器脚本自行启动本地服务，在真实游戏页面按键并输出 PASS/FAIL。结果、逐步截图及失败步骤日志位于 `artifacts/acceptance/boss-skills/<运行时间>/`；该目录忽略提交。本次保留报告与两张关键截图到本目录的 `boss-skills/`。

2026-09-28 实际运行：规则检查全部PASS；Boss浏览器验收9步骤PASS；原 `node tools/acceptance.cjs` 的31点Cargo连续路线及机关回归PASS。

浏览器验收分清证据性质：清道夫和穿刺强光由出生点开启战斗后自然调度，使用空格+D及A+空格闪避；幻影突袭和飞弹采用明确标注fixture的定位/指定起招，再通过真实F格挡和空格跳跃验证。这些fixture不算自然全图通行。额外验证离屏取消未释放预警、R重试恢复生命并清空危险区域。静态/模拟测试覆盖电面移动、承载面消失、24跳持续伤害、Dash/Blink、伤害预算和飞弹地形先行判定。

- `boss-skills/result.json`：9步骤结果、状态、源码摘要、战斗事件。
- `boss-skills/scavenger-live.png`：清道夫坠落与电面实机。
- `boss-skills/piercing-live.png`：穿刺强光固定射线预警实机。
- `boss-skills/route-regression.json`：既有路线和机关回归结果。

以上为开发自测证据，状态仍为已实现待验收，未标记用户已通过。

正式目录合入后复验：在 C:\Morningstar_Port 当前地图上重新运行 Boss 浏览器验收，9步骤全部PASS（2026-09-28T19-14-56-161Z）。报告为 boss-skills/integrated-result.json；两张实机PNG已更新为此次组合运行的截图。地图美术及共享设计文档的其他未提交工作保留。

## 2026-10-03 幻影事件接口

只补观察事件，保持已通过的6斩、700ms间隔、1600ms预警、2100/s、逐斩90/总540、逐斩Parry及释放后贯穿至锁定屏幕端规则。所有事件同时写入战斗日志并由 `scene.events` 发出，公共字段 `{castId,index,unit:'purple'|'green',worldMs}`；`index` 从0开始。

| 事件 | 专用字段与时机 |
|---|---|
| `phantom-release` | `{x,y,spawnX,spawnY,endX,facing,speed}`，该斩真正释放时一次；x/y是Boss本体中心，spawnX/spawnY是实际屏幕端出生的脚底锚点，事件不把幻影改成从Boss身边生成 |
| `phantom-pass-terrain` | `{x,y,terrain:[x,y,w,h]}`，按真实锁定路线扫过实体矩形的进入位置发送，每斩每个实体只一次；不截断轨迹、不改实体碰撞 |
| `phantom-hit` | `{x,y,amount}`，玩家实际受到正值伤害后发送；闪烁、无敌或预算耗尽不假报命中 |
| `phantom-parried` | `{x,y}`，该斩实际被Parry时发送；仍继续飞到终点，且不取消其余斩 |

规则与事件检查 `node tools/check_full_port_arsenal.mjs` 全部PASS；`node tools/acceptance_phantom.cjs` 8步实机PASS、0错误（本地 `artifacts/acceptance/boss-phantom/2026-10-03T19-43-23-990Z/`），含实际F逐斩格挡、空格跳跃、M暂停、左右镜像、Cargo实际地形穿越事件、施法者环境击晕与离屏后已释放幻影继续、R清理。指定起招和初始位置是隔离夹具，不算全图通行或整招平衡新验收。

2026-10-04 同步main并迁入集束飞弹表现后开发复验：上述幻影规则和四事件保持，专项断言与8步实机再次PASS、0浏览器错误；本地证据 `artifacts/acceptance/boss-phantom/2026-10-04T08-59-59-489Z/`，`right-warning.png` 为实机橙红路线预警。验收初始脚底/跳避阈值读取共享 `FLOORS`，game handle仅在私有验收服务器的main.js响应中暴露，生产入口未改；本轮未改变幻影机制或宣布新的观感通过。

## 2026-10-03 连续威吓突进接口

正式场景使用 `FullPortRush`，仍占用 `pressure.action.kind === 'scare'`，保留主动轮转、通用出招间隔、8秒普通/3秒狂暴技能冷却及旧战斗日志。用户推荐数值集中在 `RUSH_TUNING`：普通默认3段/学习2–4/狂暴5，首段800ms/后段350ms预警、2600/s/1800最远、段间250ms、末段后900ms收招、每段125/总250。薄墙先于玩家碰撞截断，撞墙只停当前段，Parry停止整套并沿用2300ms硬直；原危险箱/承重环境模块保持，不新增爆炸箱或破坏规则。货箱/结构与突进之间原本未有专属主动撞击破坏绑定，此次也不添加，不能据此宣称环境组合验收通过。

推荐假设：每段用起手时玩家当前速度线性预判，提前量为「本段预警时间＋按当前距离估算的冲刺到达时间」（距离上限1800），参数可调。方向用Boss和玩家脚底坐标推算，避免同层玩家较矮导致Boss直接撞入地板；锁定后不修正。（2026-10-03 确认：威吓突进锁定线）细锁定线改为统一危险预警的橙红色，旧推荐表中的蓝色锁定线作废；`RUSH_TUNING.warningColor = 0xff4c20`沿用已通过锚链/磁轨预警色板的共同主色。蓝残影复用现有机体帧，不带物理/伤害。实体移动同步Phaser3.80.1的帧位置，避免POST_UPDATE再加一遍位移；所有时长和残影消散走世界钟。

事件同时写入战斗日志并由 `scene.events` 发出，公共字段 `{castId,segment,count,worldMs}`，`segment` 从1开始、`count` 为本次锁定段数。

| 事件 | 专用字段与时机 |
|---|---|
| `rush-warning` | `{x,y,targetX,targetY,dx,dy,warningMs}`，每段锁定时一次；x/y是Boss脚底出发点，targetX/targetY是预判玩家脚底；dx/dy为锁定单位方向 |
| `rush-dash` | `{x,y,dx,dy,speed}`，每段真正出手时一次；x/y为实际脚底起点，speed单位世界单位/秒 |
| `rush-stop` | `{reason,x,y}`，当前冲刺停止时；常规原因 `wall` / `range` / `edge`，被打断时保留实际中断原因，例如 `parry`、`stagger`、`environment hit` |
| `rush-hit` | `{x,y,amount}`，玩家实际受到正值伤害时；每段最多一次，预算耗尽、无敌或闪烁不假报伤害 |
| `rush-end` | `{reason:'complete'|'cancel'|'parry'}`，整套仅一次；未出手阶段被取消也发，末段收招结束才发complete，Parry先stop后end |

验收入口：`node tools/check_full_port_rush.mjs` 与 `node tools/acceptance_rush.cjs`。阶段状态为已实现待用户体验；推荐数值不视为平衡已通过。

27条专项断言PASS；实机9步PASS、0浏览器错误，证据在本地 `artifacts/acceptance/rush-v2/2026-10-03T19-50-43-889Z/`。真实D建立速度预判，F中断整套，M冻结预警/冲刺/残影，R清理；观测实体与精灵均为2600/s、首段1800距离、125×2共用250、350/250/900ms时间轴和现有西边界撞墙后继续下一段。实测发现的半宽舍入误取消已修：停止点留1世界单位间隙，并增加小数体宽回归。此前FAIL日志/截图保留在19-47-26-637Z目录；初始定位和指定起招是隔离夹具，不算通行或自由战斗验收。

2026-10-04 同步main后开发复验：29条专项和10步实机PASS、0浏览器错误，原数值、学习2–4段和橙红预警保持，未启用固定3段保底。新增的布局目标接口只覆盖首段预判基点，仍使用真实玩家速度，锁定后不变，第二段起重瞄准真实玩家，不改玩家位置；实机通过公共 `scene.bossCore.requestSkill({skill:'rush',target,requestId})` 验证accepted/castId及该行为。该项等待原技能冷却到期，仅把隔离AI使用的 `nextAttack=Infinity` 恢复为当前世界钟，未重置技能冷却。公共四指标画像如实保留unknown，真实F成功另验证记录1次成功/1次已结算。证据 `artifacts/acceptance/rush-v2/2026-10-04T08-58-53-267Z/`；两次机器过载/就绪等待FAIL证据保留在08-22-28-354Z和08-24-02-555Z目录，串行取得全机浏览器锁后复测通过，未放宽玩法断言。

## 2026-10-03 常驻修复小队

`scene.repairSquad`统一世界钟施工和事件；船舱终端一次E激活，与总控台无关，完成后仍待命。船舱优先；正在修的桥段不被新船舱任务抢占；桥缺口按到玩家的最近边界排序，一次只修一段。默认船舱15/桥20世界秒在`REPAIR_TUNING`，清单`seconds`可覆盖。Boss攻击真正到达施工区域时重新计时；狂暴禁通路期间及新增结构尚被角色占据时暂停且不补账。桥梁恢复只取真实原结构与已毁区间，连续切出的同一缺口扩大当前工单，仍按一整段计时；再次被切自动重排，原生缺口不补。

数据模块为`src/Systems/full-port/regions/dock.repair.js`、`bridge.repair.js`，正式模块`export default [...]`。Dock按最新交接使用`{id,rect:[x,y,w,h],order,seconds}`四字段；桥梁另带`native`。2026-10-03接入map-bridge正式清单（来源提交`d3c9eaba251e2aaff8d42db081b2cb931517b1bb`，只取清单）：20个可修段各20世界秒，5个`native:true`永久原生缺口只作排除数据。修复仅恢复真实原桥面与其附属结构，不新增屋顶/步道/C3/已删除平台；一个清单段中的所有分离切口、跨旧几何根的切口合成一个任务，一次完工全部恢复。同段新增切口保持当前任务身份，再次被切自动进入新施工周期；`order`透传，选段仍由核心按离玩家最近的真实缺口排序。清单rect是最终可恢复桥面，施工受击包络由每处真实缺口另向上延伸120世界单位（推荐假设），占位检查与恢复碰撞只取原桥矩形，完好桥面之间的空白包络不算施工位置。2026-10-04接收map-dock正式6段清单，数据模块与其提交0a01251同blob，无核心运行时依赖；8/4/4/4/6/4秒为对方试配数据，尚未在新船逐段施工。旧26目标转换独立保留在`dock.repair.compat.js`，只对显式`repair.targets`使用15秒与原恢复包络，返回`temporary:true`；显式`repairSegments`优先（含空数组），缺少来源不猜范围，四字段缺native可用、native:true排除，不把新段坐标套进旧船。当前旧provider仍依赖旧targetById；新船6段provider、T接管和真实完工补板排明日联调，不把正式数据交付当施工已完成。

核心接口：`activate(source)`幂等常驻、`snapshot()`返回当前段/进度/待修队列/地形版本、`registerProvider(region,{jobs,apply,occupied})`让地图侧提供实际恢复、`bossHit({source:'boss',castId,attackId,geometry})`接真实攻击几何。几何支持rect/circle/line/polygon、锚链circle.halfPlane以及爆炸occlusion；仅通知施工，绝不借用破坏方法给其它技能增加地形伤害。全招通知回归覆盖未击中玩家仍能命中工地、预警/无伤尾段/反弹不打断、地形遮挡和零世界增量。

| 事件 | 字段与时机 |
|---|---|
| `repair-activate` | `{activationSource}`，首次船舱终端激活一次 |
| `repair-segment-start` | `{region,segmentId,durationMs,bounds}`，真实开始一段 |
| `repair-segment-done` | 同start，恢复碰撞/导航/美术成功后一次 |
| `repair-interrupted` | 同start＋`{reason:'boss-hit',attackSource,castId,attackId}`，实际攻击范围碰到当前施工区、该段进度清零 |
| `repair-idle` | `{reason:'empty'|'unavailable'}`，仅进入待命/不可执行状态时；永久激活保持 |
| `terrain-changed` | `{version,region,bounds,reason:'repair'|'cut'}`，完工另含segmentId，切桥另含rootId；只在实际地形变化后通知面板刷新，`consoleRules.snapshot().terrainRevision`提供补漏版本 |

所有事件由`scene.events`发出，修复五类事件共同含`{source:'core',worldMs}`并进入战斗日志。`bounds`为世界坐标[x,y,w,h]。已通过的船舱局部重绘复用并抽出共用函数；桥恢复刷新前后层及总览，不销毁纹理/精灵，并立即同步既有断桥粉碎缓存以保留再次被切的表现。map-east只需监听terrain-changed并使相交的主屏复制块失效，面板与输入仍归map-east。

检查入口：`node tools/check_full_port_repair_squad.mjs`、`node tools/check_full_port_bridge_repair.mjs`、`node tools/check_full_port_repair_terrain.mjs`、`node tools/check_boss_repair_attacks.mjs`；实机入口`node tools/acceptance_repair_squad.cjs`。历史实机是旧船临时范围与正式断桥的规则联调，不代表新船通行或用户体验通过。

2026-10-04正式船舱规则适配：场景创建`scene.dockRepair`（`FullPortDockRepair`），仅在地图显式提供`ship.dockGreybox.repairSegments`时注册六段provider，不抢旧26目标provider。`FullPortFacilities.interactNearest()`把正式`dockRepair`节点交给`dockRepair.interact(node)`，按地图T激活区、脚底、站立和现有控制锁校验，一次E永久激活；晚于地图postupdate回调同步节点标签、按钮帧及灯，地图不用再改等待分支。清单rect仅用于完工one-way踏面，施工包络单独向上120；每段保持已确认15世界秒，清单8/4/4/4/6/4试配值仅作为authoredSeconds保留，不自动采用。完工同步layout/arena碰撞、局部画布和terrain-changed；占位不强推角色，原生缺口不补。新adapter31、调度41、断桥25、重绘5，共102专项PASS；新船T和真实六段完工尚待固定地图联调，旧录像不转授。

本轮规则41、桥恢复12、分层重绘5、攻击通知19条全部PASS；原断层16、桥切6、控制台33及其余技能回归也PASS。实机8/8 PASS、0浏览器错误，证据留本地`artifacts/acceptance/repair-squad/2026-10-03T20-04-05-548Z/`：真实E一次激活与重复E、M暂停、总控台真实E下世界/真实时间比0.200000、真实Rush打断后重新施工15014.87ms、真实Fracture两次切桥后分别施工20004.34ms/20016.08ms、3工单完成后常驻、原生缺口不补、纹理/碰撞同步及R清理。实机仅筛选一个现有船舱目标和一个桥根，保留原恢复逻辑/15与20秒；定位及自然AI隔离单独标明，不当作正式范围或全图通行。首轮测试AI隔离不足的FAIL证据保留于20-02-21-305Z；只修测试隔离后完整重跑。控制台B–D效果未实现或验收。

2026-10-03正式断桥清单联调：桥恢复20、调度41、分层重绘5、攻击通知19、桥切6、断层16条共107条PASS；正式BR-07隔离实机8/8 PASS、0浏览器错误，证据在本地`artifacts/acceptance/repair-squad/2026-10-03T21-12-40-217Z/`。两次真实Fracture均锁定14105–14805（700世界宽），最后真实切割打断后分别用时20000.7/20007.95世界ms恢复；同段一次完工、全部5个原生缺口保持、真实物理板与恢复数据一致，再切自动重排。真实E/M/总控台0.20/Rush重启15秒/R清理保持通过。仅隔离正式BR-07和旧船一个临时目标，未缩短工时或技能冷却，不代表新船或全桥通行；源文件快照与最终源码hash一致。共享design-spec里的清单交付状态在后续合并时做最小事实补丁，现有已确认修复规则保持。
