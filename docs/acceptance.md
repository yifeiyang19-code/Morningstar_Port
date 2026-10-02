# 浏览器自动验收

井道喷流v2（2026-10-02）：`node tools/check_full_port_shaft_jet.mjs`、`node tools/check_full_port_status_effects.mjs`、`node tools/acceptance_shaft_jet.cjs`。多柱/推进前锋/持续/衰减、100首次伤害+250ms灼烧/300共用上限、禁自然回血、2秒衰减减速、Dash免疫及电梯最高停靠层。实机明确初始定位、持有其他Boss攻击和单次施放，后续真实A/D/Dash/E/M/R；截图、状态/日志、源码SHA256及trace只留本地`artifacts/acceptance/boss-shaft-jet/<UTC时间>/`。新蒸汽/范围预警尚未接入，现截图不作为新美术完成证据；接口与推荐参数见`Boss-shaft-jet-integration.md`。

磁轨牵引v2：`node tools/check_full_port_magnetic.mjs`、`node tools/acceptance_magnetic.cjs --visuals`。后者自启Edge及私有快照端口，保留8003预览；明确定位玩家/Boss、隔离其他招式、指定施放及狂暴阶段，地图箱体、生命与时钟不改写。真实方向/空格/Dash/Q/F覆盖完整五箱、磁化追踪、Blink解除、反弹、跨区停止、两箱整轮躲避、穿现有地形命中、追踪箱撞Boss、六箱狂暴、M/R；新增自然命中后货箱继续可见飞行、同箱只判定一次、紫光跟随及蓝机体各阶段同步；--visuals追加东西两组逐箱吸附/锁定/发射/命中后200距离/射程终点同帧实际PNG紫像素检查，以及远箱渐晃渐亮、等齐射结束才追踪的真实保护流程。50箱27型适配检查不等于50箱各自完整飞行实测。不是连续全图通行或自然AI平衡。截图、PASS/FAIL、失败状态/日志、源码与磁轨素材SHA256和trace在`artifacts/acceptance/boss-magnetic/<UTC时间>/`，只留本地。默认不录视频，显式`--video`才生成录像并需ffmpeg；安装编码器可用`npx playwright install ffmpeg`或提供`FFMPEG_PATH`。测试只隐藏巡览DOM面板，正式1920×1080/0.48镜头、HUD与小地图保持。

清道夫真实推箱组合：`node tools/acceptance_scavenger_push.cjs`。脚本使用 boss-core 的 8003 端口，运行前关闭占用该端口的预览；从 Cargo / 东地下的正式区域入口开始，以 A/D、空格和双击方向键走到箱旁、上箱、推箱和脱离。仅定位并固定 Boss、隔离其他自动技能和指定单招，不改玩家/箱体坐标、生命、时钟或地图。检查地面电面随邻箱改变轮廓、箱顶电面随实际推箱平移、Dash 期间免伤、离开后无残留伤害、六秒到期和 R 清理，输出 PASS/FAIL、截图、状态与追踪到 `artifacts/acceptance/scavenger-push/<UTC时间>/`。未覆盖真实摧毁承载箱、全部斜坡/箱堆组合或自然全技能战斗；Cargo 上层货架先挡住落雷的箱顶不作为箱顶承载用例。

管网超压专项（2026-10-01：只限西地下，东地下禁止选用）：`node tools/check_full_port_steam_flow.mjs`、`node tools/check_full_port_overpressure.mjs` 检查真实空隙传播、伤害与互斥；`node tools/acceptance_overpressure.cjs` 用 A 撤离、D＋空格二段跳越过现有货箱，实测箱后先安全、可见漏流到达后才受伤，并检查暂停、消散及 R 清理。证据在 `artifacts/acceptance/boss-overpressure/<UTC时间>/`。采用 24 世界单位保守网格，格内碰到实体即封闭，过窄缝隙不模拟；不是流体仿真或全技能平衡验收。烟汽六帧和喷口分别复用已购 CraftPix Basement 的 `4 Animated objects/Smoke.png`、`3 Objects/1 Pipe/2.png`，未重画或缩放源文件。

断层裁决专项：`node tools/check_full_port_bridge_cut.mjs`、`node tools/check_full_port_fracture.mjs` 检查桥段拆分和技能规则；`node tools/acceptance_fracture.cjs` 在显式桥段定位后用 A 撤离、D 走入真实断口并自然落地，核对 300 伤害上限、环境中断与 R 恢复。证据在 `artifacts/acceptance/boss-fracture/<UTC时间>/`。不增加保底平台；未覆盖全图所有破坏组合或自由战斗平衡。

右塔空域封锁专项：`node tools/check_full_port_airspace.mjs` 检查规则；`node tools/acceptance_airspace.cjs` 自动启动实机，显式定位到右塔 G 层后用 A/D 进入和撤离警戒圈，检查分批武装、延迟伤害、M 暂停、封锁互斥和 R 清理。截图、失败步骤、日志在 `artifacts/acceptance/boss-airspace/<UTC时间>/`。此项不代表全图通行或自由战斗平衡验收；狭窄、坡道或无法证明普通行走退路的位置不部署。

Boss 能源与炮台专项：`node tools/check_full_port_energy.mjs`、`node tools/check_full_port_player_turret.mjs` 检查数值；`node tools/acceptance_energy.cjs` 检查环境加算、热区满 3 秒、狂暴通路限制、E 操纵/退出和鼠标 10Hz 连射，并刷新场景后以真实 A/D、空格、F 操作走完主能源 → 狂暴 → 扫描 → 撤离 → 胜利。截图、日志和失败步骤位于 `artifacts/acceptance/boss-energy/<UTC时间>/`。数值/机关分项使用明确标注的 fixture；完整流程不修改角色生命、位置、Boss AI 或能源时钟。浏览器使用 `?scene=rework&debug=1&debugEnergySeconds=60` 可把主能源缩短到 60 秒，狂暴仍为 60 秒；巡览与 M 全图暂停能源。此项不代表全技能自由战斗平衡或全图通行已验收。

在项目根目录运行：

```powershell
node tools/acceptance.cjs
```

也可使用 `npm run test:acceptance`。脚本自动启动只监听 127.0.0.1 的临时端口服务器、启动 Edge、验收并关闭进程，无需另开服务器。当前 Codex 环境自带 Playwright，脚本自动查找；其他电脑先 `npm install`。默认使用已安装的 Edge；可设 `BROWSER_CHANNEL=chrome`。`--headed` 显示浏览器。

输出：`artifacts/acceptance/<UTC时间>/`，包含每步 PNG、`result.json`（PASS/FAIL、失败步骤、状态、浏览器错误、控制台、源码 SHA256 和 Git 状态）、`trace.zip`。成功退出码 0，失败 1。每次运行独立目录，不覆盖历史失败。可用 `npx playwright show-trace <trace.zip>` 查看追踪。`--verify-failure` 在启动后故意失败，用于验证退出码和 FAIL.png；不能用于正常验收。

## 覆盖范围

Boss 主动出招专项：`node tools/acceptance_aggression.cjs`。默认12分钟与旧调试链接防误入、400世界单位体型、真实A/D/Space/F操作下自然恐吓突进和完整六斩、同场景普通/狂暴40秒频率与速度对比，以及窄缝旁完整现身。输出位于`artifacts/acceptance/boss-aggression/<UTC时间>/`，保留截图、源码哈希和日志。自然战斗段不改生命或AI；频率对照段明确使用免伤fixture避免死亡截断，并直接设定阶段，不能代替12分钟生存或全流程验收。

- 正式 FullPortScene 启动，1920×1080、0.48 镜头，默认出生点。
- M 打开/关闭全图，物理暂停、游戏时间暂停与恢复。
- `CARGO_WEST_ROUTE` 固定路线：出生点、G↔1F↔2F 往返、Cargo 箱堆二段跳、S 下穿、回出生点。每个检查点要求坐标与接地状态，跳跃项必须实际发出 Space；配置 minRise 时必须达到高度。
- E 开 G 电源，F 进入格挡状态。
- A/B 仪表：**独立位置 fixture**，真实 E 与提示 A/D 按键完成三次累计成功，并验证错键不扣、E退出走开返回后保留进度；不算连续全图通行。`node tools/acceptance_dials.cjs`单独验证以上行为及Space / Q退出躲避。
- 巡览/战斗 UI 切换；吊爪 C1 上方位置 fixture 后真实落地并按住 E，等待真实释放和落地，断言新增箱体。
- R 重启，验证 A/B/G 与出生点恢复。

同步使用游戏帧、坐标、接地、场景时钟、QTE 和机关状态；没有用固定睡眠假定动画完成。启动时把 src 和 index.html 读成内存快照，避免并行编辑令一次运行混合多个源码版本。资产仍从本地磁盘读取；运行时请勿替换素材。

## 测试接口与边界

通过 Playwright 拦截 `src/main.js`（含查询参数），仅在测试浏览器安装 `window.__acceptance`。普通游戏无接口、无源码改动。标记不匹配会失败，不会悄悄跳过。read() 为序列化只读观测；scene() 仅供明确标注的位置 fixture 与机关观察使用。真实路线不改 actor 坐标，不调用移动/跳跃内部方法。重启期间允许短暂缺少物理/相机对象。

这是一套基础设施回归，不等于全图多状态里程碑验收或用户视觉通过。未覆盖：全图连续通行、所有楼层电梯组合、Dash/Blink、箱子推移、支撑破坏、断桥切断、炮台断电、Boss 全技能及伤害平衡、完整战斗中的成功 Parry、完整图与八机位导出、视觉像素差异。已知 gameplay 差异见 `docs/implementation-gaps.md`；本测试不将尚未实现的目标数值冒充通过。

当前网页从 CDN 加载 Phaser 3.80.1，故启动需要网络；CDN/资源失败被记录为 FAIL。机器较慢可在脚本中调整状态超时，不能删除断言。新截图默认不进 Git；有价值的人工验收证据可选择性复制至 `docs/map-rework/` 后提交。

本轮自动验收发现 R 重启时斜坡清理回调访问已销毁物理世界，已将回调绑定到原订阅对象；不改变斜坡几何或运动规则。

吊爪边界：实测角色会在摆动平台上滑落，因此机关 fixture 在进度停滞时重新放置到吊爪上方，继续用真实 E 累计释放；result.json 的 craneFixture 记录重新上爪次数与释放进度。不改计时、不直接触发释放、不改角色或箱体规则。此项不证明连续站稳；连续站立实测失败，留给 Cargo 后续任务处理。

清道夫可读性专项：node tools/acceptance_scavenger.cjs。分别在B2与未供电B1验证呼叫、升空、锁定、下落、冲击截图，预警零伤、真实D与Space逃离、6秒电面消退；单次施放采用明确技能fixture，关闭其他自动出招，不代表自然调度或全场难度。输出artifacts/acceptance/scavenger-cues/<UTC时间>/，包含PASS/FAIL、各阶段PNG与trace.zip。数值和中断检查：node tools/check_scavenger_cue.mjs。

### 清道夫交接接口（2026-09-29）
`node tools/acceptance_scavenger.cjs` 现额外验证寻找300ms真实D跟随、锁定后落点固定、完整1300ms锁定与450ms坠落、B2实际伤害、真实双击D免伤及6秒电面结束。初始定位和单技能施放是显式fixture，不修改HP或时钟，不代表自然技能调度验收。

特效可订阅 `scene.events.on('scavenger-vfx', data => ...)`，或在施放前安装 `scene.scavengerVfx.play(type, data)`；后者接管显示并关闭旧提示，避免双重特效。事件：call / launch / search-start / search-update / lock / fall / impact / field-start / field-update / field-end / player-hurt / player-dash / cancel。数据包含独立快照 castId、at、phase、boss(x/y/facing)、origin、x/y、span(left/right/leftY/rightY)、surface、remainingMs、width、learningStrength；lock 附 lockMs，field-start 附 spreadMs=300，field-update 附 spread，结束附 reason。移动表面实时更新span；摧毁表面与场景清理发结束事件。只有真实扣血才发player-hurt。

可选 `encounter.learning.scavengerProfile()` 返回有限 strength / lockMs；每次施放只采样一次，限制s=0–1、锁定1000–1300ms；轮廓长度固定总900/每侧450，不再受strength影响。当前无该正式学习接口，默认s=.3、锁定1300ms；不声称已实现动态学习。云层已取消，正式场景电面和冲击不再生成旧备用精灵。

锚链A4专项：`node tools/acceptance_anchor_guard.cjs`。明确初始位置与单技能fixture，真实F打开格挡窗口后命中，断言200伤害、650/-420速度、400ms内A/D/Space/Q/F无效、600ms后F恢复，以及学习失败恰一次。输出 `artifacts/acceptance/boss-anchor-guard/<UTC时间>/`（截图/result.json/trace.zip）。不代表A1–A3低位横扫/批量飞箱或破盾美术已完成。
破防特效订阅 `scene.events.on('anchor-guard-break', data => ...)`，数据含castId、x/y、direction、amount、vx/vy、lockMs、parryLockMs。核心负责伤害和操作锁，特效不应重复结算。已安装独立AnchorGuardBreakVfx；运行 `node tools/acceptance_anchor_guard.cjs --vfx` 额外验证六帧盾碎存在、音效调用、实际落地一次、普通受击零触发、M暂停寿命与R清理，并输出盾碎/落地截图。音效加载和调用断言不替代人工听感验收。

清道夫局部特效接入（2026-09-29）：使用独立ScavengerPresentation适配层，仅订阅现有事件一次；不设置全接管scene.scavengerVfx；轮廓接口供预警、电流与伤害共用，正式场景不再走坡面旧电弧回退。模块检查：check_vfx_asset_package.mjs、check_scavenger_call_vfx.mjs、check_scavenger_lightning_vfx.mjs、check_scavenger_targeting_vfx.mjs。素材来自boss-vfx 4b9ed08，未取飞弹/锚链；signal-flare-trail粗稿仅随manifest预载，不播放；特效核心已另行确认新信号方向获通过，正式信号、余雷及水平电面已从c9e53ac定点接入，另跑check_scavenger_signal_vfx.mjs和check_scavenger_aftermath_vfx.mjs；最新规则取消云层；实机验证信号出屏与固定红圈锁定同帧、没有额外寻找延迟。当前不代表完整清道夫美术、主观音效或全场平衡通过。

轮廓专项：`node tools/check_scavenger_contour.mjs`、`node tools/check_scavenger_contour_vfx.mjs`，以及 `node tools/acceptance_scavenger.cjs` 的Cargo真箱/入口斜坡真实D+Space步骤。初始定位和单招隔离明确为fixture；移动箱及移除目前是逻辑验证，凸角/端帽精修和坡面裁片接缝待视觉审阅。

右塔五台切片（2026-10-01体验修正）：`node tools/acceptance_tower.cjs` 以真实A/D、Space、S、M、R输入，等待自然12秒选台/4秒充满，检查踩台立即耗散并存一次2倍跳高、离台后使用/只强化一次、未踩台满能3秒后800ms清空、真正重新充满可再贡献、开局不同方向、载人/暂停/重试。弹速专项同时检查普通/强化/二段起速约1.5倍、到顶时间约2/3、已确认高度保持及下降恢复原重力/落速。输出PASS/FAIL、失败步骤；截图、apex跳高证据、源码哈希和trace保存在本地 `artifacts/acceptance/tower/<UTC时间>/`，不提交。规则入口：`node tools/check_tower_charge.mjs`、`node tools/check_tower_adapter.mjs`、`node tools/check_global_emp.mjs`、`node tools/check_jump_burst.mjs`、`node tools/check_full_port_barrier.mjs`；规则夹具不能替代自然六格EMP/狂暴实机。五台完整行程已随最右梯启用，整塔攀登/专属表现/总控室和子弹时间另验收。
