# FullPort 双时钟接口

2026-10-04 接口定稿：boss-core负责时钟与规则，console-ui接手总控台面板界面、第二镜头和输入，map-east负责房间与设备几何。双时钟与电池协议已实现；B–D核心鼠标功能及六键短按已注册，规则与接入边界见[控制台接口](FullPort-console-interface.md)。沿用已批准的[实施方案](Right-tower-console-clock-plan.md)，当前在boss-core验收，合并main须另行确认。

## 面板调用

正式FullPortScene创建时已安装`FullPortTime`；其他agent不要重复安装、重复推进或另外缩放技能delta。

```js
// 面板开关只通过规则入口，同时处理互动范围、断电、电池和控制锁。
const opened = scene.consoleRules.open('manual'); // 成功才进入×0.20
scene.consoleRules.close('manual');              // 200ms真实时间平滑恢复×1

// 信息显示、动画和输入始终读UI域。
const {uiNow,uiDelta,worldNow,worldDelta,worldScale,worldPaused} = scene.clocks;
const state = scene.clocks.snapshot();
```

`setBulletTime`由规则核心调用，面板不要直接调用或再设置物理、Tween、Timer的全局倍率。现有E/ESC桥接及避免重复绑定的方法见控制台接口；面板依据`console-open/close`实际事件显示或关闭。

`worldNow`以本局0起算，并与`encounter.clock`同步。`uiNow`从Phaser场景真实时间起算，逐真实帧差推进；两域绝对时间不能相减。`TIME_TUNING`集中提供20%、200ms及原有战斗单帧50ms上限；挂起标签页不补跑大量战斗。

DOM/CSS面板动画自然使用真实时间。若面板使用Phaser原生对象，必须显式注册UI域：

```js
scene.clocks.register(panelRoot, {domain:'ui'}); // 容器的原生子对象继承
scene.clocks.register(scene.tweens.add({...uiTween}), {domain:'ui'});
scene.clocks.register(scene.time.addEvent({...uiTimer}), {domain:'ui'});
scene.audioSystem.playKey(key, {bus:'ui'});
```

原生UI Tween/Timer需分别注册，不能因目标在UI容器就默认识别；既有每对象播放速度保留。默认对象、Timer、Tween都属于世界域。UI读取的鼠标/键盘由Phaser原输入系统保持真实响应；双击辨识和输入缓冲也是UI域。

## 暂停和事件

```js
scene.clocks.pause('owner:reason');
scene.clocks.pause('owner:hitstop', {durationMs:100}); // 按UI时间自动解除
scene.clocks.resume('owner:reason'); // 只解除自己的原因
```

`overviewOpen`和`exporting`兼容现有全图/导出冻结。清道夫顿帧改为世界暂停，面板、输入、音乐继续更新。世界暂停不会撤销面板20%目标；恢复倍率时也不会解除其他暂停所有者。R/场景退出清除时钟监听与原生适配。

`world-time-scale`事件字段为`{scale,target,reason,worldMs,uiMs}`，在设置目标倍率时发出；逐帧恢复值从`snapshot()`读取。`target`是目标倍率，`scale`是当前有效倍率，世界暂停时可为0；不要使用旧方案的`targetScale`事件字段。面板完整信息可读取`scene.clocks.snapshot().targetScale`。控制台`console-open/close/...`由`scene.consoleRules`发出，字段见控制台接口，面板不重复发同名事件。

## 系统时钟边界

| 世界域 | 真实/UI域 |
| --- | --- |
| Boss/玩家物理、技能弹体、预警/动作/冷却、受击无敌 | 鼠标、键盘识别、输入缓冲、面板动画与响应 |
| 能源流失、学习记忆、设备冷却和持续时间 | 音乐播放速度/音高、小节调度、音乐淡入淡出 |
| 电梯/吊机/移动平台/炮台/发动机、风扇 | 地图分块加载节流、验收/导出工具超时 |
| 世界Sprite/Particle/Tween/Timer、逐帧特效 | 显式注册的UI原生对象/Tween/Timer |
| 战斗/警告/环境声音及其冷却、淡出、尾音 | `music`/`ui`音频总线 |

Arcade自动UPDATE已由中央适配替代，仍使用原60Hz固定世界步与原碰撞/POST_UPDATE；没有修改角色速度、重力或技能数值。原生UpdateList统一接收世界delta（含粒子发射与动画停止计时）；Tween/Timer统一处理域，逐帧采样特效继续读取`encounter.clock`，不再额外乘倍率。

音频保留每轨基础rate/detune：世界轨`rate=baseRate×worldScale`，停止世界时暂停该轨；音乐/UI保留原rate/detune。Mixer`elapsedMs`为真实音乐传输，`worldElapsedMs`为世界传输；环境轨退休使用其世界期限。当前音频接口由技能核心最小适配，正式听感另验。

### audio-core接入

| 调用 / 读数 | 域与约束 |
| --- | --- |
| `audioSystem.playKey(key,{bus,...})`，bus为`sfx`、`warning`或`ambience` | 默认世界域；新声音与已经播放的声音都由Mixer逐帧采样`scene.clocks`缩放，订阅者不再次设置rate或暂停整个AudioContext |
| `audioSystem.playKey(key,{bus,...})`，bus为`music`或`ui` | 强制真实/UI域；面板开启/关闭、拒绝、选区反馈走`ui`，不随20%或世界顿帧变慢 |
| `audioSystem.clockNow(domain)`，domain为`world`或`ui` | 该音频域的相对传输；声音冷却、fade和stop期限与轨道同域，不能和事件的`worldMs/uiMs`绝对值相减 |
| `audioSystem.state` | 可观察`worldScale`、`worldPaused`及每轨`clockDomain/baseRate/baseDetune/rate/paused`；原有整体音频暂停约定保持 |

`rate`与`detune`参数保存为基础值；战斗音效的世界变速会自然降音高，音乐不追加变调。控制台事件来自规则核心，音频层只订阅，不发送开关/发动事件或替核心扣电。

## 验证入口

`node tools/check_full_port_time.mjs`、`node tools/check_player_clocks.mjs`、`node tools/check_audio_clocks.mjs`；实机时钟验证为`node tools/acceptance_time.cjs`。后者明确使用测试hook切换倍率，真实按键移动，不把它当成尚未接入的面板验收。截图、短录像、实测帧率及失败记录保存在`artifacts/acceptance/world-clock/`，不提交。

2026-10-02实测：世界时钟35项、玩家计时9项、音频时钟及原音频/BGM/技能音频检查通过；能源8项、井道41项保持通过。基础实机`acceptance.cjs`41步（含32路线点）通过。时钟实机11步通过、无浏览器错误，包含真实D移动、原生Timer/Tween/Sprite/Particle、能源、音乐与音效、顿帧、M叠加暂停、退出恢复和R清理。3秒测段为3016.15ms UI /603.23ms世界/36固定物理步；正常59.78 FPS、20%慢速59.78 FPS。此帧率只含主镜头，尚未测面板第二镜头。

本地证据：`artifacts/acceptance/world-clock/2026-10-02T21-51-00-983Z/result.json`、同目录11张实机图和`video/`短录像。验收脚本用已缓存并记录hash的同版Phaser3.80.1隔离CDN网络波动；前两次失败（重启测试观察器重复计数、CDN网络中断）保留本地记录，原断言没有删除或放宽。

2026-10-04 同步main（boss-core合并提交`8923105`）后复验：时钟35项、玩家计时9项、音频时钟检查全部PASS。本次定稿只改接口说明，未改时钟/音频实现与冻结数值；上述实机与帧率为2026-10-02历史证据，console-ui的第二镜头帧率仍需阶段A实测。

2026-10-04 console-ui补充：完整A与缓存整改历史复验均已完成15/15及原1920×1080画布录像；整改后10秒闭台59.974、开台60.014 FPS，双feed20.038Hz、世界/UI比0.20，Claude003客观放行记录保持。当前完整22a源在固定b1be2e5同头新A15/B10独立实机通过：A开台59.978FPS/双feed20.026Hz，B开台59.905FPS/双feed19.968Hz，世界/UI=.20；真实M时UI633.26ms、world/audio0，原生R清理通过。世界音观察按真实clockDomain与min(worldScale,worldDelta/uiDelta)，生产时钟/音频未为测试修改；独立manual/auto/export音频暂停未另验，不向Phaser要求暂停时rate0。范围、原始媒体及浏览器lease交接限制见changelog和[控制台接口](FullPort-console-interface.md)；观感、听感与main合并仍由用户确认。
