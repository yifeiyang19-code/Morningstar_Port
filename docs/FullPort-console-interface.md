# FullPort 总控台规则接口

2026-10-03；2026-10-04 面板移交 console-ui。技能核心负责规则、双时钟、电池和功能协议；console-ui 负责面板、第二镜头及全部输入。当前仅阶段 A：在线非狂暴时六个数字键与鼠标功能显示为 `pending`，断电/狂暴限制仍优先显示，没有效果、扣电或假发动事件。B–E 待完整 A 放行后分阶段接入。

场景持有 `scene.consoleRules = new FullPortConsoleRules(scene)`。模块同时导出 `CONSOLE_TUNING` 和六项 `CONSOLE_KEYS`。几何始终读取 `scene.layout.underEastControlRoom.console`，不重复定义总控台位置。

console-ui 的正式接线：Scene 创建 `FullPortConsole(scene,{provider:scene.consoleRules})`；E 只有 `Encounter.dropCargo → Facilities.interactNearest → Rules.open/close` 一条链，Esc 调面板的核心代理。UI 监听核心 `console-open/close/power`，`setUiOpen` 只改显示，不重新发事件或调用时钟；七区实际切换后调用 `selectRegion`。`scene.consolePanel.snapshot().stage='A_CORE'`、`previewData:false`，电量/倍率/六键状态来自规则快照，互动范围代理 `nearConsole()`（190）。两路实时画面以50真实ms固定相位缓存，输入和地形变化即时刷新；UI容器注册UI时钟域。

| 接口 | 返回 / 规则 |
|---|---|
| `open(reason = 'manual')` | 布尔值；在互动范围且在线、无其它操作锁时打开。设置世界 ×0.20，锁住移动与战斗并取消此前正在进行的格挡；不改重力、血量、无敌或房间碰撞。重复打开不重发事件 |
| `close(reason = 'manual')` | 布尔值；关闭后世界在 200ms 真实时间内恢复 ×1，清除未完成操作且不扣电。原因 `manual` / `hit` / `offline`；兼容 `emp` → `offline` |
| `isOpen` | 只读 getter。不是 `open` 方法的同名状态字段 |
| `nearConsole()` | 玩家脚底在设备基线 ±100、横距 ≤190，范围为推荐值 |
| `update()` / `applyControlLock()` | 场景每帧调用；机关更新可能清除总锁时，最后再次调用 `applyControlLock()`（同义 `applyLock()`）。保留 QTE、电梯、炮台、吊机和结束状态自己的锁 |
| `power` / `snapshot()` | 当前电量 / 完整状态；`snapshot` 有 `keys` 六项数组、`functionStates`、`isOpen`（同义状态 `open`）、`online`、`offline`、`offlineRemainingMs`、`phase`（大写）、`rage`、`worldScale`、双时钟、`pending` 和 `previewData:false` |
| `setOffline(durationMs)` | 以世界毫秒延长断电，立即关闭面板；与现有 `scene.consolePowerBlockedUntil` 取最大值，不另造 EMP 计时器 |
| `availability(key, params = {})` | `{key,cost,enabled,status,reason,remainingMs}`；状态 `pending` / `ready` / `power` / `rage` / `busy` / `offline`；设备剩余时间使用世界毫秒 |
| `begin(key, {mode = 'tap'})` | 单个待完成操作，模式 `tap` / `hold`；仅有真实注册效果、足够电量且可用时成功 |
| `progress(key, value)` | 通知当前同键的真实界面进度；蓄力值、角度、档位或路线点保持原数据，不按世界时间推算 |
| `fire(key, params = {})` | 同步效果实际成功后才扣电并发 `console-key-fire`。阶段 A 在线非狂暴时未注册效果拒绝为 `busy`（显示 `pending`），断电/狂暴限制仍优先返回 `offline` / `rage`；不扣电、不发发动事件 |
| `selectRegion(from, to)` | console-ui 完成合法七区域切换后调用；发通知，核心不控制镜头、切换动画或区域索引 |
| `destroy()` | 关闭、清待操作与效果注册，移除关闭监听；重复调用安全 |

电池容量 100，每世界秒回 1；打开面板和断电期间不恢复。状态切换先结算之前时间段，跨越断电结束的大间隔只计恢复供电后的部分，没有开关面板后补回电的积压。推荐值集中在 `CONSOLE_TUNING`：互动距离190、基线容差100、恢复1/s；键1–6默认耗电20/70/20/50/30/30，天基炮40、临时平台10，四路供电每路5，加热低/中/高30/50/70。恢复速度与功能耗电仍按任务书推荐值保留待用户调整。

狂暴期拒绝3（PORT POWER）、5（GATE）和临时平台；武器功能保持可用。阶段 A 的 `pending` 不代表已有实际效果。地图面板不能绕过接口自行扣电、用本地预览代替真实作用或发送假 `fire`。

后续功能通过 `registerEffect(key, {fire(params, rules), availability(params, rules)})` 接入已有机关。`key` 是数字1–6、`'orbital'`、`'platform'`。`availability` 可返回 `{enabled:false,remainingMs}` 表示设备运行或冷却；不设置控制台自身冷却。`fire` 必须同步，返回 `true` 或结果参数对象为成功，`false` / `null` 为拒绝；注册器返回取消注册函数。参数校验及实际机关操作由效果适配器完成，不应先产生副作用再返回失败。

```js
// console-ui input adapter: input handlers remain in the panel module.
if (scene.consoleRules.nearConsole()) scene.consoleRules.open();
const {power, keys, offlineRemainingMs} = scene.consoleRules.snapshot();
scene.consoleRules.selectRegion('cargo', 'dock');
scene.consoleRules.close('manual');
// The encounter closes on any positive actual hit; the player remains exposed.
scene.consoleRules.close('hit');
```

| 事件 | 专用字段 |
|---|---|
| `console-open` / `console-close` | `{reason: 'manual' \| 'hit' \| 'offline'}` |
| `console-region` | `{from, to}` |
| `console-key-begin` | `{key, mode: 'tap' \| 'hold'}` |
| `console-key-progress` | `{key, progress}` |
| `console-key-fire` | `{key, cost, params}`；仅真实成功后发送 |
| `console-key-reject` | `{key, reason: 'power' \| 'rage' \| 'busy' \| 'offline'}`；开面板自身被拒绝时 `key:null` |
| `console-power` | `{power}`；仅电量改变时发送 |

以上事件都通过 `scene.events` 发出，统一增加 `{consoleId, source:'core', previewData:false, worldMs, uiMs}`；数字键的 `key` 保持数字。特效/音频根据 `source` 与 `consoleId` 订阅。双时钟倍率的专用事件保持 `world-time-scale`，由 `scene.clocks` 发出。重复打开/关闭不产生第二套事件。

验收入口：`node tools/check_full_port_console_rules.mjs`。断言覆盖开关及真实时间恢复、世界时间回电、开面板/断电停回电、断电跨越结算、受击关闭接口、控制锁保留、阶段 A 不发动、不扣电、狂暴限制、将来效果注册/忙碌与耗电、取消未完成操作、事件协议和重试/关闭清理。受击是否实际走到核心、正式 E/F 输入及第二镜头由场景联调与 console-ui 验收，纯规则断言不代替实机验收。

2026-10-03 核心历史自测：规则33 PASS、实机9 PASS、0错误，本地 `artifacts/acceptance/console-rules/2026-10-03T19-41-27-958Z/`。2026-10-04 console-ui 接线后复测仍9 PASS、0错误，证据为 `C:/Morningstar_Port/tmp/worktrees/console-ui/artifacts/acceptance/console-rules/2026-10-04T08-17-26-601Z/result.json` 及九张实机截图；此专项没有录像。使用控制台附近的标明定位夹具与真实 E/Esc/F/D/空格/R，没有用定位代替地图通行。真实双钟比0.20，正式火力压制弹体造成25实际伤害后当帧关闭，电池/断电按世界钟且无积压，R恢复控制锁和监听。完整乘梯、七区、实时画面、帧率和录像仍待串行复测；本记录不宣称完整阶段 A 已通过。
