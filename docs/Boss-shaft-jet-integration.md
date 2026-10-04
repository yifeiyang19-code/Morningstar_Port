# 左塔井道喷流 v2

状态：**已实现待验收**（2026-10-04）。已通过的压力预警默认播放；蒸汽动态只在显式 `shaftSteamPreview=1` 下预览，静态素材通过不代表动态或整招验收。固定整合源的新楼板坐标已完成候选实机联调，用户观感与合并main仍待确认。地图实体、技能判定、状态数值和素材保持原负责方来源。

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

**2026-10-03最新状态：批准新版蒸汽已接入8004正式场景，用户实机验收未完成。** 正式包来自fx独立提交4cb2472，只取assets/vfx/skills/shaft-jet；19表113帧24动画含原压力10表33帧及新蒸汽9表80帧。ShaftJetSteamPresentation替换旧Runtime入口，旧common.steam保留历史但不在本招正式播放器加载。双层连续UV、真实根部楼板与逐层触发按交付契约接入；真实front、90ms上冲、1200ms持续、400ms衰减和原判定/伤害/碰撞不改。原预警素材和代码保持，正式实机尚待用户确认，本轮不合main或推送。

已通过的压力预警以及原文字倒计时与“恢复被禁用”保持；玩家状态、命中顿帧、电梯底汽、专属音效与整招平衡仍待完成。旧原始素材保留。

## 历史：fx新版播放交接准备（2026-10-03，正式包交付前）

已按用户要求与技能特效素材agent对接。已直接核对素材agent聊天中用户“技能特效素材允许井道喷流通过。”，本次9表80帧素材及正式尺度预览获确认，允许正式打包并交核心。b251037为此前候选提交，其旧metadata授权false仍作历史；等fx完成独立正式包提交，暂不导入尚未完成工作区、不以旧common.steam冒充新版。最终尺寸与注册点以动画manifest为准，目前静态：根336×144/pivot(168,120)、穿层336×144/(168,72)、头180×96/(90,6)、内外柱各120×384/(60,192)，均固定25/12、normal混合。

- 柱身改为两层连续UV：快白热硬核、慢半透外汽，共用整柱宽度档/脉动相位，重复周期为384源px；不沿用旧96px独立段块，不横纵分别缩放。滚动只读战斗时钟，素材包需明确源px/s、循环相位、预绘宽度帧及动态接缝方法。
- 根格栅为真实楼板出口，不能直接对齐core.bottomY（下一楼板下40世界单位）。只读实际arena.allRects，在前沿抵达出口/每个楼板交点时启动根或穿层件；碰撞保持。素材需交接根/身/头连接行、揭示裁切界限及格栅掀起、保持打开、落回标签。
- 继续使用warning/erupt/front/sustain/end与presentationState中的frontY、stage、releasedAt、topAt；90ms前沿来自核心，不采用旧任务书3000/s或前沿自行计算。400ms fade需明确断喷、残雾、回盖映射；M冻结，cancel/R/shutdown立即清理。
- 正式逐帧bounds统一{x,y,width,height}；静态PIL的[left,top,right,bottom]需转换。包需给满载4柱预算、各帧注册点和用户动画确认/“已授权交给核心接入”标记。

收齐动画交接后再建立新版适配层并做8004正式实机、0.25倍慢放及根/穿层/中段放大检查。旧版复测第二次施放拒绝的夹具问题会在新版联调中修验，不通过更改判定或删除断言绕过。

### 历史候选交接（2026-10-03，b251037提交当时未授权）

fx提交b251037，候选位于其分支assets/vfx/skills/shaft-jet/draft/；交接数据为eruption-root-animation.json、eruption-floor-animation.json、eruption-column-animation.json、eruption-animation-preview.json。9张表、80帧及完整播放标签已交，生产manifest仍仅含批准压力预警，authorizedForCoreIntegration=false。本轮仅核对与记录，不checkout素材、接入代码或合main。

- 连续场仍为384源px周期；白芯向上1550源px/s、外汽410源px/s，对应循环约247.742/936.585ms。两层共用绝对Y原点，采样F(absoluteY-originY+speed×worldClockAge)，不按裁切段重置相位；全部素材固定25/12。差速后内外汽边缘少量叠盖按外汽→硬核绘制，静态互斥不作为动态零叠盖要求。
- root-grate掀盖/保持/落回、root-vapor-loop、floor-grate/floor-vapor-loop、head-roll、inner/outer pulse及fade标签由这四份数据给出；实际frontY、90ms cubic rise、1200ms hold、400ms fade仍由核心提供。根pivot取真实floor，不以bottomY或bottomY+40代替实际出口查找。
- fx预览eruption-animation.webm为1920×1080、2.8秒；quarter-speed为11.2秒、同168码流帧，另有eruption-closeup-root/floor/middle.png。均为素材候选预览，不是核心正式实机验收。用户只授权通知进度，不授权接入/合并。

另已收a4d5c7c的slaughter幻影与scare威吓静态候选进度；两包待审、无正式manifest、授权false，不属于本次喷流接入，不修改现有已通过机体、刀光或预警。

### 历史：素材确认后、正式包交付前（2026-10-03）

本轮更新只确认上述井道喷流9表80帧素材：根格栅/侧汽、双层连续上流与同相脉动、穿层格栅/侧汽、顶雾及衰减。fx将把正式PNG放包根并更新manifest，保留已批准压力预警，标“已授权交给核心接入”后交独立提交。核心仍未导入本轮候选；正式包提交号待补。幻影/威吓两个静态候选仍未确认、不得接入。整招实机与未制作的其他素材范围仍待验收。

## 核心正式接入（2026-10-03，已实现待用户实机验收）

- 只取fx正式提交4cb2472的shaft-jet包，19表113帧24动画；原批准压力10表33帧的PNG、动画、帧数据和来源逐项不变。新版蒸汽9表80帧为8项改造/1项新做，不加载draft/source或旧common.steam。
- 正式FullPortScene改用ShaftJetSteamPresentation，订阅warning/erupt/front/sustain/end并只读同一presentationState与战斗时钟。连续384源px场按快芯1550/慢外汽410源px每秒采样，70ms整柱同相，固定25/12；CanvasTexture只复制批准RGBA与离散连接alpha，避免NPOT TileSprite重采样，不另画美术。
- 根部与穿层只注册当前实际建筑楼板；箱顶、电梯、竖墙和移除楼板不注册。前沿跨过才开穿层件一次。修正视觉柱身/头下界止于真实根口，原bottomY位于楼板下40的判定与front值保持；原生根部/穿层上下侧汽不截成平面，根金属不裁。
- 31项新版素材/播放检查、27项原预警检查、41项技能模型检查通过。正式1920×1080/COMBAT_ZOOM浏览器9项通过、错误0；真实A/D进入安全间隙，M冻结，R清理并仅绑定一套，complete/cancel动态纹理与对象均为0，真实90/1200/400阶段保持。三柱/四柱蒸汽峰值37/50（上限68），实际Canvas UV逐像素校对12/16次通过。
- 实机为明确起点与单技能隔离、3/4数量夹具；未改HP、时钟、技能就绪/冷却、前沿、判定或碰撞。第二次施放等待真实30秒冷却与原收招间隔，不绕过拒绝条件；不代表自然AI或全图平衡验收。
- 证据：artifacts/vfx/shaft-jet-steam/checks.json、three-column-sustain.png及灰度、三处原生3倍crop、four-column-sustain.png；PNG/日志与before-root-clip旧根部证据只留本地。最终真实录像shaft-jet-steam-real.webm为6.15秒，shaft-jet-steam-quarter.webm为24.59秒，4倍PTS慢放、同像素码流，两份约4.05MB，走LFS。录像五项源码SHA256与最终文件相同。
- 只完成本轮已批准喷发素材接入；冲击环、电梯底喷、玩家灼烧/减速/禁疗专属表现、独立强漏气、残雾滴水余热和音效仍另验收。AGENTS当前任务行待文档负责方同步为已实现待验收；本轮遵守不改规则文件边界。用户实机通过前不合main/推送，不接其他候选技能。
## 单起点喷口修正（2026-10-03，用户明确要求）

每根柱子的喷口由特效在shaft-jet-warning的column.x和bottomY所在的起始楼板顶面生成，起手锁定后不跟随玩家/地形交点变化，不对齐地图环境格栅。只保留一个起点井盖；预警和喷发阶段均删除中段楼板井盖，跨层仍保留原侧汽。始点顶面来自当前建筑碰撞数据与事件bottomY，x保持事件值；不存在对应实际地面时不挪到后续平台、不生成悬浮井盖。未改地图格栅、floor实体碰撞、90ms前沿或技能数值。

ShaftJetWarningEffects与ShaftJetSteamPresentation共用shaftJetWarningOrigin；起点在bottomOffset（当前40）+1世界单位以内校准，只按建筑slab/平台顶面，不拿货箱、电梯或装饰作喷口。原穿层金属表/标签保留但本招不创建其对象；运行预算变为11/柱、4柱44。预警到期新增自动清理，漏erupt/end也不留井盖；end/cancel/R/inspection/shutdown沿既有生命周期清理。
本次相关脚本：预警32项、新蒸汽34项、技能模型41项均通过。正式1920×1080/COMBAT_ZOOM实机8项通过、浏览器错误0；A/D进入安全间隙，M冻结，结束、取消和R重开无残留。三柱/四柱逐柱预警井盖最多1，喷发根口恰好1，中段金属井盖0；蒸汽对象峰值26/34，低于44预算。五项运行源码SHA256在实机期间保持不变，未修改时钟、冷却、HP、碰撞或技能判定。实机使用明确初始位置、单技能隔离与3/4数量夹具，不代表全图战斗验收。

本轮截图与灰度：artifacts/vfx/shaft-jet-single-grate/three-column-warning.png、three-column-sustain.png、对应-gray.png和four-column-sustain.png；检查记录checks.json与根口/楼板/柱中段裁切仅留本地，不提交新媒体。旧录像保持历史。整招仍待用户实机确认，本次只在boss-vfx提交，不合main或推送。规则文件分工保持，建议文档负责方同步：每柱仅在事件起始楼板生成一个特效喷口，沿途只留蒸汽，不对齐地图格栅。

## 已批准临时喷口正式接入（2026-10-03）

用户在素材聊天确认generated-nozzle-composite.png并明确要求特效核心接入；此确认仅涵盖临时喷口三态及已有喷流，整招实机仍待验收。取fx独立包bc258751c73952a5099fbd6a55c1ba0359af8a19的shaft-jet资源，22表116帧27动画；原19表定义/帧数据/动画/PNG保持，新warning/hot/cool三张96×48单帧、pivot(48,32)与批准draft逐字节相同，来源为1新做+2改造，源图LFS。静态根组合仅作参考，不加载。

ShaftJetWarningEffects用新橙红口按真实heat档逐渐亮起，停播pressure-base-grate。ShaftJetSteamPresentation把白热口作为独立层563放在原根汽循环564下方，旧eruption-root-grate/floor-grate停播；同一锁定事件x与起始楼板顶面，每柱仅1口，上方仅侧汽。双连续UV、整柱脉动、顶雾、90/1200/400真实前沿与判定均保持，不改地图实体。

真实喷发fade结束后切暗口冷却1500ms，按同一战斗时钟与M冻结。冷却期限只建立一次，不被核心700ms recover或重复complete延长；complete当帧清柱体/侧汽/动态纹理，仅允许已有冷口到期。cancel、R、巡览、战斗结束、shutdown立即清空。无起始地面/仅warning取消不生成冷口；冷口无伤害无碰撞。接入已实现待实机验收；速度候选不在本轮资源与代码范围。

专项最终：预警33项、蒸汽/三态喷口43项、技能模型41项、交付包22表116帧27动画均通过。正式1920×1080/COMBAT_ZOOM浏览器12项通过、错误0：A/D走入间隙，M冻结活跃与冷却，R/取消覆盖活跃与冷却，真实巡览按钮立即清，正常1500ms冷却到期全清；三/四柱每柱预警口与白热口1，旧pressure/root/floor金属口0。蒸汽峰值25/34≤44，冷却3/4≤4；原7蒸汽表+新3态真实播放，连续UV逐像素12/16次通过。8项源码/PNG hash在开头、结束和最终提交前一致；只读561条实际记录核对新口563在根汽564下，预警605、冷口566。实际fade结束定期限，不被700msrecover/normalend延长。

本轮本地证据artifacts/vfx/shaft-jet-generated-nozzle/：three-column-warning/sustain/cooling/restored-floor及对应灰度、root/floor/middle裁切、four-column-sustain、checks.json。无新录像，旧证据未覆盖；截图/日志不提交。素材确认不扩大为整招实机通过，用户实机确认前不合main/推送；规则文件仍按原分工只读，新临时喷口确认范围已写包README与本接入说明。速度参数及腿/脚制动socket差异另记待后续联调，不混入本招。

（2026-10-03 最新用户确认：井道喷流当前版静态素材）锁定本版展示的形状、材质、配色亮度、正式镜头尺寸及临时喷口与根汽的静态拼接；每柱仅起始楼板一口，上层仅侧汽，不对齐地图格栅，旧金属井盖图只归档。此次只确认静态，不新增动态时序、冷却过程、整招实机或平衡通过。
本次不改贴图、帧数据或播放代码，沿用08ee7be；素材锁定，当前动态实机保持已实现待验收，未合main或推送。

## 2026-10-04 核心独立源的判定切片与接入边界

以下保留Core在VFX整源合入前的原记录；其中“主线当前”指该核心独立源，不代表本次集成预览没有特效消费者。原实机结果只归原固定头；集成后新规则与特效仍须另行联调。

`--only=floor-origins` 是2026-10-04的底线对齐日常切片：在新塔1F左台与5F右台完成真实A/D进入柱间，核对每柱事件与实际下一层板顶、90ms前沿及碰撞保持。两处选定列中心有实体板，不代表全中庭所有x都有板。完整脚本里原x2700登顶梯场景仍需按新塔x580的电梯位置迁移；本切片不删除或放宽旧电梯断言，不声称已跑完其余场景。

2026-10-04实际切片通过：1F左台真实A移动1200→1003.67、脚底保持5248，三柱bottomY=G6272；5F右台真实D移动2350→2546.33、脚底保持1152，三柱bottomY=4F2176。两场景全身进入柱间、生命2000、楼板碰撞保持；约33.34ms前沿达到75.05%，90ms到顶的第一实际帧完成，0浏览器错误。证据仅本地 `artifacts/acceptance/boss-shaft-jet/2026-10-04T08-57-38-838Z/`（result.json、各层warning/active-gap PNG、trace.zip），未提交；正式喷口/蒸汽表现不在本切片中。

**主线新表现尚未完整接入**：旧代码黄框/箭头与借用 `pathbreaker_energy` 已删除，主线当前保留文字倒计时和生命条“恢复被禁用”。压力预警素材已于2026-10-02获通过并交特效核心，90ms成组上冲节奏已确认；正式预警/蒸汽与真实前沿联调、灼烧火星/减速拖尾、80ms命中顿帧、电梯底汽及专属音效仍由素材/特效/音频agent继续。仅技能实机检查不代表新蒸汽美术通过。旧原始素材保留。

2026-10-04接口兼容：当前Core f5的每柱bottomY已是实际起始楼板顶面，bottomOffset字段已删除；完整VFX940消费者缺省按0处理，旧40快照仍保留兼容。真实X与碰撞不动；新旧producer的23项mock专项不代表正式实机通过。蒸汽、速度及旧BossVfx仍各按已有严格URL门控预览，默认已批准压力保持。

## 2026-10-04：新楼板坐标候选联调与来源边界

- 生产者固定整合源 `82f2399f8b178afb182864dc8f168c1ffc3915a3` 已删除旧 `bottomOffset=40`，事件 `bottomY` 即真实起始楼板顶面。上文40偏移只记录旧源码；消费者和检查保留旧40兼容，不覆盖技能核心的新生产者。
- 核心提交 `94031e7` 兼容新的1世界单位起点容差；`6e807ab` 只解除原生根汽下缘的错误裁切，不改柱身/头部真实前沿及出口。根表144高、pivot120、25/12缩放的矩形下沿为50世界单位，其中透明区不算可见汽；8帧alpha下沿129对应可见汽尾18.75世界单位（9画布像素）。原预警、PNG、连续UV、跨层仅侧汽和每柱单喷口保持。
- `98f9815` 原实机工具保留全部检查，改为读取实际生产者offset并分次存证。自身旧Core40的13项和固定整合新Core0的13项分别记录，不相互借用通过。新Core0场实际执行于2026-10-04T15:21:48.885Z—15:25:22.688Z，13/13 PASS、浏览器错误0；正式1920×1080/配置缩放，真实A/D间隙、M活跃/冷却冻结、R活跃/冷却销毁重绑、cancel/巡览与三/四柱完整生命周期。
- 新Core0的8组初始定位/隔离AI/3或4柱profile都是明确夹具，未经改写判定、HP、几何、冷却或时钟。2016条持有柱记录（含warning、active、recover）及其中988条严格active记录，均起始楼板==bottomY；40次Canvas UV行与批准PNG逐像素一致；三柱峰26、四柱峰35，均不超44对象预算。此结果不代表自然选招、全塔战斗、帧率或观感放行。
- 完整原工具及9份受检源/PNG SHA在运行前后不变；整合方仅把第一次goto映射到自己固定源私服，8004未被占用或关闭。首场网络启动失败0检查/5加载错误保留，第二独立场正常网络完成；未保存第二场网络引擎字节，不以缓存SHA替代其来源证明。
- 新Core0实际截图、灰度、根/穿层/中段裁切、正式录像和0.25慢放：`C:/Morningstar_Port/tmp/integration-preview-1004/tmp/shaft-jet-root82f-transport/2026-10-04T15-21-48-504Z/original-helper-evidence/`；原传输与来源报告在 `C:/Morningstar_Port/tmp/integrator-worktree/artifacts/integrator-1004/steam82f-real-integration.md` / `.json`。媒体只留本地；功能截图仍有地图调试字/HUD，不作地图美术批准。压力预警批准、蒸汽默认关闭/动态未批准、用户main门禁继续保持。
