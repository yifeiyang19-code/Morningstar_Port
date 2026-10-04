# FullPort 总控台规则接口

2026-10-04 接口定稿。boss-core负责规则、双时钟、电池和功能协议；console-ui负责面板、第二镜头及输入，map-east负责房间与设备几何。正式场景通过`FullPortConsoleEffects`注册天基炮、临时平台与六键短按效果；未安装适配器时仍显示`pending`且不扣电、不发送假发动事件。面板鼠标/数字键输入的接入和视觉验收由console-ui完成，不以核心API测试冒充输入验收。本文件字段为当前正式协议，取代旧时钟方案中的待实现事件示例；不改变冻结的玩法规则。

场景持有 `scene.consoleRules = new FullPortConsoleRules(scene)`。模块同时导出 `CONSOLE_TUNING` 和六项 `CONSOLE_KEYS`。几何始终读取 `scene.layout.underEastControlRoom.console`，不重复定义总控台位置。

| 接口 | 返回 / 规则 |
|---|---|
| `open(reason = 'manual')` | 布尔值；在互动范围且在线、无其它操作锁时打开。设置世界 ×0.20，锁住移动与战斗并取消此前正在进行的格挡；不改重力、血量、无敌或房间碰撞。重复打开不重发事件 |
| `close(reason = 'manual')` | 布尔值；关闭后世界在 200ms 真实时间内恢复 ×1，清除未完成操作且不扣电。原因 `manual` / `hit` / `offline`；兼容 `emp` → `offline` |
| `isOpen` | 只读 getter。不是 `open` 方法的同名状态字段 |
| `nearConsole()` | 玩家脚底在设备基线 ±100、横距 ≤190，范围为推荐值 |
| `update()` / `applyControlLock()` | 场景每帧调用；机关更新可能清除总锁时，最后再次调用 `applyControlLock()`（同义 `applyLock()`）。保留电梯、炮台、吊机和结束状态自己的锁；已停用仪表盘不占锁 |
| `power` / `snapshot()` | 当前电量 / 完整状态；`snapshot` 有 `keys` 六项数组、`functionStates`、`isOpen`（同义状态 `open`）、`online`、`offline`、`offlineRemainingMs`、`phase`（大写）、`rage`、`worldScale`、双时钟、`pending` 和 `previewData:false` |
| `setOffline(durationMs)` | 以世界毫秒延长断电，立即关闭面板；与现有 `scene.consolePowerBlockedUntil` 取最大值，不另造 EMP 计时器 |
| `availability(key, params = {})` | `{key,cost,enabled,status,reason,remainingMs}`；状态 `pending` / `ready` / `power` / `rage` / `busy` / `offline`；设备剩余时间使用世界毫秒 |
| `begin(key, {mode = 'tap'})` | 单个待完成操作，模式 `tap` / `hold`；仅有真实注册效果、足够电量且可用时成功 |
| `progress(key, value)` | 通知当前同键的真实界面进度；蓄力值、角度、档位或路线点保持原数据，不按世界时间推算 |
| `cancelPending(reason = 'manual')` | 仅取消未发动的待操作，返回是否真的取消。保持面板打开、操作锁、×0.20、电量和已运行设备；没有待操作时不发事件 |
| `fire(key, params = {})` | 同步效果实际成功后才扣电并发 `console-key-fire`。未注册效果时拒绝为`busy`（显示`pending`）；暂停/巡览/结束、非法参数或设备运行期间拒绝且不扣电 |
| `selectRegion(from, to)` | console-ui完成合法七区域切换后调用；先取消旧目标再发区域通知，核心不控制镜头、切换动画或区域索引 |
| `destroy()` | 关闭、清待操作与效果注册，移除关闭监听；重复调用安全 |

电池容量 100，每世界秒回 1；打开面板和断电期间不恢复。状态切换先结算之前时间段，跨越断电结束的大间隔只计恢复供电后的部分，没有开关面板后补回电的积压。推荐值集中在 `CONSOLE_TUNING`：互动距离190、基线容差100、恢复1/s；键1–6默认耗电20/70/15/50/30/30，天基炮40、临时平台10，供电每路5，加热低/中/高30/50/70。默认供电沿用已确认G/电梯/往返平台三路；任务书标明未确认的第四路“右塔平台稳定”暂不注册、不扣费，已通过信箱单独提交用户决定。恢复速度与功能耗电仍按任务书推荐值保留待用户调整。

狂暴期拒绝3（PORT POWER）、5（GATE）和临时平台；武器功能保持可用。阶段 A 的 `pending` 不代表已有实际效果。地图面板不能绕过接口自行扣电、用本地预览代替真实作用或发送假 `fire`。

后续功能通过 `registerEffect(key, {fire(params, rules), availability(params, rules)})` 接入已有机关。`key` 是数字1–6、`'orbital'`、`'platform'`。`availability` 可返回 `{enabled:false,remainingMs}` 表示设备运行或冷却；不设置控制台自身冷却。`fire` 必须同步，返回 `true` 或结果参数对象为成功，`false` / `null` 为拒绝；注册器返回取消注册函数。参数校验及实际机关操作由效果适配器完成，不应先产生副作用再返回失败。

### 2026-10-04 后续效果参数定稿

这是B–D共同接口合同；尚未安装效果时仍为pending，不以合同或UI预览假扣电。console-ui只调用同一begin/progress/fire，核心负责世界坐标校验、设备状态和实际结果。短按1–5可直接fire(key,{})；6先begin(6)，点击后fire(6,{target})，未点目标取消不扣电。

| key | fire的params | 成功结果包含 |
|---|---|---|
| `orbital` | `{target:{x,y}}`，世界坐标 | `{commandId,target,radius,warningMs}`，1.5世界秒后判定贯穿柱，不伤玩家 |
| `platform` | `{from:{x,y},to:{x,y}}`，世界端点 | `{platformId,from,to,durationMs,clipped}`；超过800部分裁掉，超过35度拒绝，无假平台 |
| `1` | `{}` | `{turretId,durationMs}`，选真实可用炮台；指定炮台/方向的精细模式未接 |
| `2` | `{}` | `{stunMs}`，短按3秒/狂暴1.5秒；蓄力未接 |
| `3` | `{}`，或`{routes:['g','lifts','shuttle']}`的非空子集 | `{routes,durationMs}`，每路5电；未知/stabilize路拒绝，不重启忙碌设备 |
| `4` | `{}`，或`{tier:'low'|'medium'|'high'}` | `{tier,peak,durationMs}`，缺省medium；滑杆输入归UI，时长按世界钟 |
| `5` | `{}` | `{gateId,endpoints,durationMs}`，短按30秒；对环未接 |
| `6` | `{target:{x,y}}`，y为诱饵脚底位置 | `{decoyId,target,durationMs}`；静止诱饵，路线模式未接 |

点必须是有限值且位于世界边界；UI使用mainView换算，不传屏幕/CSS坐标。`availability(key,params)`给出相同参数下的实际耗电和设备剩余世界毫秒；`snapshot()`无params展示短按默认状态。异步Promise或未实现精细参数拒绝，绝不先改设备后假成功。结果字段由console-key-fire.params传出，主事件只由rules.fire发送一次；效果专用事件后续补在同文档。现在正在接入实际效果，提交与实机证据通过信箱分别交付。

### B–D核心效果切片（2026-10-04，实机与界面联调另验）

`scene.consoleEffects.update()`由正式场景每世界帧调用一次。`orbitalHazards()`提供闲置Boss避让的真实锁定柱；正在预警、出招、收招或世界暂停时不为避让打断原流程。天基炮以Boss身体横向相交判断贯穿柱，不读取楼板或目标高度；实际命中一次环境计数并另扣主能源总量2%，不冒充炮台命中，不缩短狂暴阶段。临时平台只加入玩家的`RampTraversal`，可从下方跳穿，不进入Boss或攻击使用的地形；显示暂时复用钢梁顶沿原像素裁切重复，固定25/12，专属表现待特效核心接入。

炮台、G、电梯和往返平台均调用原机关逻辑。控制台EMP的取消原因为`console-emp`，保留已经放置的未武装/武装地雷和已释放弹体，不清召唤物、不影响玩家/炮台、不重置右塔。全港热量由`temperatureAt(body)`供原`Facilities.updateHeat`与发动机热量取最大值，共用一条伤害/环境命中流；地下免全港加热，玩家仍按原50/s与Boss每满3秒一次规则，来源不叠加伤害。

传送门读`layout.consolePortals = {gateId,endpoints:{west:{x,y},east:{x,y}}}`（y为脚底），兼容直接`{west,east}`；未配置时用调参表占位并在事件中注明`placeholder:true`。只传玩家，锁住操作/乘梯/炮台/破防阶段不自动传送，世界1秒防回传。关面板不清世界效果；transition/狂暴/scan不提前清既有门、平台或热量，按各自世界期限结束；结束或重试清理。

诱饵不改玩家位置、碰撞体或实际学习画像。当前支持追击、出招落点以及威吓突进/飞弹起手规划；其它技能规划仍待补接，已发弹体追踪保持原规则，`snapshot().decoy.supported`明确此边界。Boss实际到诱饵140范围且未找到玩家时，才计一次成功；玩家攻击命中立即识破而不计欺骗成功，普通自动热伤不充当玩家攻击。成功证据沿原60世界秒记忆衰减，首次6秒、每次缩1秒、最短2秒；静止目标y为脚底。

| 世界效果事件 | 专用字段 |
|---|---|
| `console-orbital-lock` | `commandId,target,radius,warningMs` |
| `console-orbital-strike` / `console-orbital-hit` | 前者`commandId,target,radius,hitBoss`；后者`commandId,x,y,removedEnergy` |
| `console-orbital-end` | `commandId,reason` |
| `console-platform-create` / `console-platform-end` | 前者`platformId,from,to,durationMs,clipped`；后者`platformId,reason` |
| `console-heat-start` / `console-heat-end` | `tier,peak,riseMs,holdMs,coolMs,durationMs`；结束另有`reason` |
| `console-portal-open` / `console-portal-close` | `gateId,endpoints,durationMs,placeholder`；关闭另有`reason` |
| `console-portal-pass` | `gateId,from,to,x,y`（目的端脚底） |
| `decoy-start` | `decoyId,target,durationMs,until` |
| `decoy-revealed` | `decoyId,target,reason,learned,weaponSource?` |
| `decoy-end` | `decoyId,target,reason` |

以上事件均通过`rules.emit`增加原身份及双时钟字段，不重复发送`console-key-fire`。1–3的真实发动结果仍由`console-key-fire.params`及原机关事件传出。推荐值集中在`CONSOLE_TUNING`：天基1.5秒/300半径；平台800/35度/60秒/3条；EMP3秒/狂暴1.5秒；加热8秒上升/中档6秒保持/10秒冷却，低中高50/70/90%，高档保持12秒；门30秒、触发120×180、防回传1秒；诱饵140揭穿距离。精细蓄力/对环/路线模式和第四供电路尚未实现，不伪装短按成功。

```js
// console-ui adapter: only invoke open/close when this adapter owns the input.
if (scene.consoleRules.nearConsole()) scene.consoleRules.open();
const {power, keys, offlineRemainingMs} = scene.consoleRules.snapshot();
scene.consoleRules.selectRegion('cargo', 'dock');
scene.consoleRules.close('manual');
// The encounter closes on any positive actual hit; the player remains exposed.
scene.consoleRules.close('hit');
```

### console-ui阶段A接入约定

2026-10-04发动机新版几何适配：`FullPortEngineRegion.engineHeatGeometry(layout)`直接读取地图v3的`ship.dockGreybox.room`与名为`Engine housing upper`的实体（交接机体18400/6708/1700/620、房间17780/6336/2940/1472），不重定位地图或更改碰撞。按钮使用地图`engineControls`，热区判定与光学遮罩共用room；旧船没有v3room时保留原CABIN和原光学范围。全港加热仍与现有发动机温度取max，共用原伤害和3秒环境命中。map-dock规格中已确认的五区制热尚未在本片实现，不把几何检查视为新版制热通过。新几何专项5PASS，叠加热区5PASS；新船两按钮/上下通道的实机尚待地图联调。

正式场景已由`FullPortEncounter.update()`读取E并调用`FullPortFacilities.interactNearest()`处理互动开/关，`FullPortScene`处理ESC关闭；console-ui先监听`console-open/close`来显示/收起面板，不再绑定第二套E/ESC切换。若以后统一转交这两键，须同时移除旧桥接。实际受伤由`FullPortEncounter.hurt()`调用`close('hit')`，UI不靠预警或预测伤害假关闭。

`update()`已由场景推进，UI只读`snapshot()`，不要额外推进时钟、电池或直接赋值`power`。`snapshot().keys`提供六键名称、默认耗电及可用状态，`functionStates`包含`orbital/platform`；`pending`显示为尚未接入，狂暴/断电状态优先显示对应拒绝原因。阶段A不注册假效果，不调用`begin/progress/fire`模拟成功。

七区ID按`west → underWest → cargo → dock → defense → east → bridge`，A/D两端不循环及Boss所在区默认选择由console-ui负责，成功切换再调用`selectRegion(from,to)`。这里是事件通知接口，不验证区域顺序或替UI移动镜头。界面按真实时间更新；世界画面、机关剩余时间和能源来自世界域，不给第二镜头另造一套战斗状态。原生面板对象/Tween/Timer注册方式及音频UI域见[双时钟接口](FullPort-time-interface.md)。

| 事件 | 专用字段 |
|---|---|
| `console-open` / `console-close` | `{reason: 'manual' \| 'hit' \| 'offline'}` |
| `console-region` | `{from, to}` |
| `console-key-begin` | `{key, mode: 'tap' \| 'hold'}` |
| `console-key-progress` | `{key, progress}` |
| `console-key-cancel` | `{key, mode, reason}`；真实未完成操作取消时一次，关闭/切区时先于close/region |
| `console-key-fire` | `{key, cost, params}`；仅真实成功后发送 |
| `console-key-reject` | `{key, reason: 'power' \| 'rage' \| 'busy' \| 'offline'}`；开面板自身被拒绝时 `key:null` |
| `console-power` | `{power}`；仅电量改变时发送 |

以上事件都通过 `scene.events` 发出，统一增加 `{consoleId, source:'core', previewData:false, worldMs, uiMs}`；数字键的 `key` 保持数字。特效/音频根据 `source` 与 `consoleId` 订阅。双时钟倍率的专用事件保持 `world-time-scale`，由 `scene.clocks` 发出。重复打开/关闭不产生第二套事件。

2026-10-04取消接口补齐：UI在缩放、右拖、调整尺寸、目标被拒绝等改变取景/操作的时机调用`cancelPending('zoom'|'pan'|'resize'|'target-rejected'|'manual')`，不用写`pending`或关开面板模拟取消。`selectRegion`自动用`region`取消；`close`自动用原manual/hit/offline原因取消。成功fire后已没有待操作，取消不能撤销世界效果或返电。`console-key-cancel`是任务书“未完成操作取消不扣电”的生命周期补充，不是新功能或新的拒绝原因；原八类面板事件与字段保持。

2026-10-04源码合成：正式场景消费console-ui固定`dec593925059fccc057e2f46365906904f3f3c6e`的Console/View/Layout/Frames四模块，模块原封保留；Scene只接实例、真实界面钟更新、M/巡览互斥和具名监听清理。命中/断电只由规则发一次close，面板订阅关闭，不另造E/F入口或provider。PlayerController以`consoleRules.isOpen`抑制角色、电梯、吊机及平台输入并清空动作缓冲，未打开时沿用原输入链。现有八效果、修复/阀门、世界钟与远程炮台渲染保留核心实现。六键/鼠标发动输入仍归console-ui后续阶段；源码合成不等于这些输入已接入。

组合验收命令：`node tools/check_console_panel.mjs`检查原UI结构；`node tools/acceptance_console_panel.cjs --stage-a-compat --canvas-video`复核原15项阶段A（显式在测试中销毁八效果注册，保留不发动/不扣电断言，R后同样恢复此夹具）。随后另跑`node tools/acceptance_console_effects.cjs`，使用真实八效果注册和公共规则接口；两套不能互相替代。截图、原画布录像和trace留本地`artifacts/acceptance/console-panel/`，不提交。组合实机结果另报，不转用UI分支或核心旧提交的PASS。

2026-10-03 地形接口：监听`terrain-changed {source:'core',worldMs,version,region,bounds:[x,y,w,h],reason:'repair'|'cut',segmentId?,rootId?}`使与世界脏矩形相交的主屏复制块重新取样；恢复物理、导航、美术成功后才发送repair，实际切割后发送cut。`snapshot().terrainRevision`与事件version同源，可检测未打开面板时漏掉的变化。修复小队独立于控制台，规则与五类事件见[接入协议](Boss-skills-integration.md)。

验收入口：`node tools/check_full_port_console_rules.mjs`。断言覆盖开关及真实时间恢复、世界时间回电、开面板/断电停回电、断电跨越结算、受击关闭接口、控制锁保留、阶段 A 不发动、不扣电、狂暴限制、将来效果注册/忙碌与耗电、取消未完成操作、事件协议和重试/关闭清理。受击是否实际走到核心、正式 E/F 输入由场景联调验收；第二镜头与整套面板阶段A由console-ui验收，纯规则断言不代替实机验收。

2026-10-03 自测：规则33 PASS；`node tools/acceptance_console_rules.cjs` 实机9 PASS、0错误，结果在本地 `artifacts/acceptance/console-rules/2026-10-03T19-41-27-958Z/`。使用实际控制台附近的定位夹具与真实 E/Esc/F/D/空格/R；没有用定位代替地图通行。世界/界面时间比实测0.20，正式火力压制弹体造成25实际伤害后当帧关闭，电池与断电按世界钟且无积压，重启监听数61→61。该记录不代表面板图形、七区/第二镜头及整套阶段A已通过，当前交由console-ui继续验收。

2026-10-04 同步main（boss-core合并提交`8923105`）后复验：现有规则34项全部PASS（包括已停用仪表盘不占控制锁），阶段A无效果注册、无扣电、无发动事件的断言保持。本次只定稿文档和职责，不修改规则JS或新增功能效果；历史实机证据日期保持，不视为本轮新录。

## console-ui 客观验收与当前接入状态（2026-10-04）

正式Scene创建 `FullPortConsole(scene,{provider:scene.consoleRules})`，唯一E链保留 Encounter→Facilities→Rules；Esc经核心代理关闭，导出期间先返回，M在面板打开时不进入全图。面板只监听真实core事件，七区、双画面、原UI域与R监听清理保持。当前完整22a来源已在私有分支合成，固定测试HEAD `b1be2e5f6e1a62e25bbf5ceabef709bd42684de1` 同源A15/B10独立实机通过；不转授后续来源、全图热态通行或独立音频暂停路径，详细证据见changelog。

初次完整A 15/15及原画布录像已由Claude003客观放行，证据 `C:/Morningstar_Port/tmp/worktrees/console-ui/artifacts/acceptance/console-panel/2026-10-04T10-14-52-414Z/result.json`。缓存整改后完整A再次15/15，0错误，真实A/D/E/D/S乘梯、七区、视框操作、倍率、电池、受伤、地形同帧与R均保留；证据 `C:/Morningstar_Port/tmp/worktrees/console-ui/artifacts/acceptance/console-panel/2026-10-04T10-54-27-044Z/result.json`。闭台59.974/开台60.014 FPS，两feed20.038Hz；40复制块实际canvas共27.432MiB（同世界足迹1:1基线640MiB；不代表GPU/进程总内存）。原canvas录像与trace已关闭完成，hash见changelog。缓存客观门槛已满足，按Claude003直接推进B与六键短按；观感仍用户判定，main未合并。

2026-10-04 console-ui输入已接并完成本源自测：B_TAP_CORE通过主屏实际DynamicTexture.camera.getWorldPoint换算；点选/拖线以20 CSSpx阈值识别，1–5短按真实begin/fire默认参数，6先begin后选脚底点，选点优先且本阶段不发动诱饵路线。数字键按Phaser3.80.1真实ONE/TWO/THREE/FOUR/FIVE/SIX事件成对注册/解绑，25个自有监听在R清理；未发动操作随切区/缩放/右拖/resize/关闭取消，异pointer不会完成或取消另一pointer的手势。UI读真实可用状态/成本/世界剩余时间，拒绝灰显与抖动用UI钟；现役Audio91 ConsoleAudioAdapter已映射licensed CC0 UI错误音，录像audio=false不能证明听感。完整22a源的真实八效果键鼠、19/21 CSS分界、取消/断电拒绝、M/R均通过；观感、正式素材、听感仍待用户，C/D及保底版未放行，main未合未推。
