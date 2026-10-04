# 音频核心第一阶段

日期：2026-10-01。状态：已实现待验收（不代表用户已通过听感）。

目标：正式 FullPortScene 的统一混音、事件音效与可接真实分轨的音乐引擎。
范围：音频运行时与少量共享接入口；未修改任何技能判定/招式文件、地图几何或既有音频素材。
预览：8010；试听页 `tools/audio-audition.html`。`?scene=rework&audioReview=1&combatLog=1` 显示音频状态、录制及截图控件。

## 系统与接口

- `UnifiedAudioSystem` 统一管理 music / sfx / ambience / ui / warning 五路、主音量、同类并发和输出余量。`playKey` 返回声音对象；完整声音生命周期、淡化、暂停和停止由核心负责。
- `AudioCueManager` 保留 play/startLoop/stopLoop/frame cue 接口，转交统一核心。`BossBgmManager` 保留 start/setPhase/fadeOut/stop/destroy，并提供 setEnding/setLayerEnabled/setVolume。
- `SkillAudioAdapter` 订阅锚链七事件、scavenger-vfx 和磁轨现有事件；castId 归属去重，取消/收招清预警循环。释放的尾音自然结束；重开全部清理。
- 最小共享入口修改：`FullPortEncounter.sound(key)` 先检查 `skillAudio.suppressDirect`，再走混音器。保留所有技能文件原调用；只抑制已由事件接管的同一 cast、同一时机，其他技能复用同一素材不受影响。
- 另收口清道夫表现层 sound 与锚链 A4 金属声，避免 VFX 和音频重复播放；原 A4 实际声音计数仍兼容。Boot 只新增第三首现有歌曲的加载 key，BossScene 的音量按钮改走统一入口。
- 空间衰减与左右声像读取实时 camera worldView/zoom；唯一缩放默认来自 CombatView，未散落 0.48。玩家反馈按玩家位置，技能事件按事件位置；旧通用技能声音缺源位置时按 Boss 位置。
- M 暂停声音与传输时钟，R/shutdown 销毁全部声音、cast 与回调。预警时 music/ambience 约 -6 dB，重叠预警不提前释放；结束后平滑恢复。各路合成增益上限预留余量，不宣称能替代最终主观听感。

## 示例与假设

现有三首完整歌曲互斥切换，三段机体底噪叠加在 ambience。默认示例是 120 BPM / 4/4；按小节线调度不等于已有 MP3 的真实节拍已对齐。真正 stems 通过 bgm.states.*.layers 配置，独立 id/key、volume、loopBars 与共同传输位置，可同时播放并开关。

正式能源没有 I/II/III 三个音乐段的边界，本阶段示例按主能源 2/3、1/3 切换，berserk 进入 rage；scan/retreat 进入 evacuation，victory 进入 victory。这只选择音乐，不改变能源和技能。阶段过场暂用现有 2 秒 overload，狂暴加强现有曲目和底噪；撤离淡去音乐，胜利复用 shutdown 作为占位。

`RegionAmbience` 为 rainFar/rainNear/waves/distantAlarm/electronicPrompt 提供八区音量与 1600ms 淡化。配置 gameConfig.audio.environment[slot] = {key,volume,fadeMs}，已加载素材自动接入。**现有库没有这些环境素材，槽位留空；探索实际仍是静默，不能声称已经听到雨和海浪。** 未用机体底噪冒充雨浪。悲伤尾奏、真正同曲音乐分轨、高强度新声部也仍缺素材。

## 素材交付给音效 agent

继续用包内 manifest/audio 项及 VFX 技能事件。只交音频文件与元数据，不自行修改技能或创建第二套技能时钟。条目至少说明 id/file/loop/gain、对应事件和 cast 结束方式；新增素材登记来源与许可，运行时 key/分轨/并发由 audio-core 接入。危险预警走 warning，广播字幕配电子提示音，不配人声。没有授权证明的新音频不能加入正式素材。

现有 39 个音频和 1 个继承素材的破防声音全部已登记，来源许可仍待用户确认；本阶段没有添加新的未知许可音频。详见 `assets/audio/LICENSES.md`、`assets/audio/audio-analysis.json` 和 `现有BGM与响度报告.md`。

## 实际证据与检查

本 worktree 的 `artifacts/audio/audio-core-live.webm` 为 137.04 秒实机录像，1920×1080、双声道。真实操作：进入战斗、D/右行、空格跳跃、F 格挡、M 暂停/恢复；使用项目已有 debug=1&debugEnergySeconds=60 加快阶段转换，不传送、不强制起招、不改生命。自然出现 phase1/phase2/phase3 与预警 -6 dB。`audio-core-live.json` 留逐段播放状态，`recording-check.json` 为完整音轨解码复验；录像 sample peak -6.42 dBFS，整段含暂停与战后静默的 RMS -29.45 dBFS。非认证 true-peak/LUFS 实机测量，不能排除所有接缝点击声或替代用户试听。

`audio-core-live.png` 从有效实机录像提取，未生成或重绘。首次单图捕获黑帧已通过 postrender 捕获修复，原黑图不作为证据。

检查命令：

- `node tools/check_audio_core.mjs`：五路独立音量、-6dB 重叠预警、并发、实时镜头衰减/声像、暂停、淡化、输出余量与重开清理通过。
- `node tools/check_audio_bgm.mjs`：真实多层 fixture、8/16 小节 seek、暂停、结束段与重开通过；117.5/120/143 BPM 不规则帧最大小节误差 16.894ms（不超过一帧）。
- `node tools/check_skill_audio.mjs`：七锚事件、清道夫/磁轨、同 tick 的其他技能不被误抑制、预警循环与回调清理通过。
- `node tools/check_audio_assets.mjs`：40 文件 SHA 未改变，许可条目、测量与试听覆盖通过。
- `node tools/check_audio_audition.cjs`：实际试听页播放、音乐/底噪开关、压低、暂停与清理通过；仅验证独立试听器。
- `node tools/check_audio_runtime.cjs`：正式 Phaser 自然预警约 -6dB、M 声音/传输暂停、R 销毁旧声音通过。
- `node tools/check_audio_recording.cjs`：有实际游戏画面、有双声道、1920×1080、整轨峰值低于满幅通过。
- `node tools/check_anchor_guard_break_vfx.mjs`：既有 A4 行为检查通过；`acceptance_anchor_guard.cjs --vfx` 实机 breaks=1/sounds=1，普通受击 breaks=0/sounds=0，M/R 和浏览器零错误通过。
- `node tools/acceptance.cjs`：正式地图 32 段路线、M/G/F、A/B fixtures、吊箱与重开全部通过；同步 main 后按用户流程再次运行。

合并门禁曾在 R2 上架的一次跳跃失败后停住；`tools/acceptance.cjs` 只增加落回下层后真实 A/D+Space 重试，原目标、坐标/高度/落地断言和 20 秒总超时全保留，未改地形或玩家数值。加重试后 32 段路线全部通过。

额外 `check_full_port.mjs` 的热区 fixture 失败：main 同样只有 f.s={}，缺 f.e.energy，并依赖已更改的 damage 回调。相关设施和检查文件本轮无改动；保留断言，没有为了通过而删除检查。它不属于这次音频改动的新问题。

总纲没有绝对 LUFS 验收区间，报告只能提供测量和建议，不能声称符合未定义的区间。所有主观听感、许可、新环境/音乐素材等待用户/素材 agent 后续处理。

## 2026-10-04 双时钟补充

状态：已实现待验收；不代表用户已通过听感或批准 main 合并。沿用 audio-core 工作树与8010预览。

每个声音保存 `clockDomain/baseRate/baseDetune`。music、ui 及音乐过场/结束音使用 UI 时间，不随世界减速；sfx、warning、ambience 默认 world。`elapsedMs` 仍是暂停感知的音乐传输，`worldElapsedMs/clockNow(domain)` 用于声音冷却、淡化与停止。逐帧读取中央 `scene.clocks`；世界声播放率反映 `worldDelta/uiDelta` 的实际模拟进度及即时 worldScale，包含长帧上限和200ms恢复。世界单独暂停只暂停世界声音；M/导出保留全部音轨暂停。手动与自动暂停状态独立，R清空两域传输、声部、尾音、重试和监听。

音乐引擎显式区分音乐层与机体底噪。慢世界中连续阶段转换若底噪尾音占满同类上限2，保留尾音并在空位释放后补建当前层；不用提高上限或提早砍尾音。取消、结束和重开不再补旧层。技能适配器优先 `clocks.worldNow`，兼容旧 `encounter.clock`，cast去重/直接声音抑制使用同域。共享AudioCueManager只增加playerDash/playerBlink/playerHurt三条已加载素材别名，技能文件没有改动。

新增检查 `tools/check_audio_clocks.mjs`、`tools/check_audio_clock_edges.mjs`：20%慢时真实5秒/世界1秒、新旧声音rate/原detune、世界冻结与全局暂停叠加、各域冷却/淡出/停止、真实小节调度、低帧率封顶和当前底噪缺层补建。edge可用 `AUDIO_CLOCK_SOURCE` 指向boss-core正式FullPortTime进行接口检查；不复制中央时钟。相关core/bgm/skill/assets检查通过。main当前尚未接FullPortTime，正式控制台的真实开关与慢时间音频联调仍未完成，夹具不能替代该实机证据。

今日材料：[`音效优先级与来源清单.md`](音效优先级与来源清单.md)列二十项关键声音、八项环境后续、已发事件/仅日志/待交接接口、官方免费来源与专属缺口；[`BGM阶段分层评估-1004.md`](BGM阶段分层评估-1004.md)明确成曲与真实stems的区别、现引擎限制、用户取回/生成分轨的具体交付与英文提示词。该双时钟切片的现有40个媒体SHA未变、来源许可仍待用户确认；切片本身未下载或制作音频。随后接入的六个CC0原文件见下节。整曲交叉淡入保底版仍未启用。

信箱报告在工作树 `artifacts/mail/out/` 和主目录 `tmp/handoff/mail/audio-core/out/`；图与录像只留本地 `artifacts/audio/`。收件箱是主目录 `tmp/handoff/mail/audio-core/in/`，按今晚协议处理；没有明确“用户已确认合并”的来信，不并入main、不推送。
2026-10-04 实机复验：`check_audio_runtime.cjs --capture` 通过真实双 D、Space、Q、F、M、R 输入，捕获自然预警 -6.000 dB、M 音轨和音乐传输冻结、R 旧系统销毁且新场景零声部；Dash/Blink 的共享别名确实创建 world 声部，浏览器零错误。`AUDIO_PHASER_CACHE` 可选项只在测试浏览器中提供官方同版本3.80.1文件，排除CDN加载超时，不改生产入口。`AudioReviewPanel` 的日期改为录制当天，并保留实际URL参数，去除旧固定日期和调试计时文案。新录像只覆盖上述短流程，阶段1/2/3转换仍见10月1日137秒录像。

中央时钟在一帧中途改变时，已有世界声音最晚下一次 mixer.update 响应；M 通过setPaused立即响应。中央FullPortTime接口夹具通过不等于控制台联调完成；正式联调须保留boss-core清道夫hitstop迁移到clocks.pause的改动，旧main的sys.pause不提供该世界暂停信号。

## 2026-10-04 CC0 核心音效接入

按收件箱001继续已授权清单，新增Kenney原包六个声音：短锁定/循环预警、玩家受击、成功格挡、界面确认/失败。每个文件保留原字节，保存包内三份原许可、官方下载链接和文件/ZIP/许可SHA；六个OGG走LFS。40个旧媒体的SHA不变，A4破防声音保留。来源与测量见 `assets/audio/LICENSES.md`、`assets/audio/cc0-analysis.json`、`src/Systems/audio/LicensedAudioCatalog.js`。

混音器保留逻辑key的分轨、并发、冷却和事件抑制，实际播放解析后的CC0 assetKey。技能文件没有改动；正式 `FullPortEncounter.sound()` 仅在同一世界时刻最新日志确为parry-success时，为借用tree_barrier_raise的成功格挡加cueContext，其他借用场景与A4保持原映射。巡览战斗按钮的确认音由音频director委托监听，销毁时释放原面板监听；能力失败音只走现有实际失败入口，不因技能冷却造新失败事件。控制台/字幕提示仍等正式消息接口，不宣称已接入。

试听页现在列46个文件，可逐个播放并显示原件响度，音乐/机体底噪独立开关。新CC0短预警/受击/格挡/确认音已在自然战斗真实输入中播放；长预警循环和UI失败音有解码、试听与接口夹具验证，尚未录到自然触发。`check_audio_cc0.mjs` 验证原40的固定SHA、六个原件与原许可SHA、预加载和窄映射、分轨/并发/冷却、UI时钟与面板监听、暂停与重开清理。

实际操作证据：`cc0-1004-runtime.json`记录聚焦画布、点击进入战斗、自然受击后的真实F防御、自然锁定预警、M暂停/恢复、R重开，再按自然突进前沿实际F格挡。没有传送、强制起招或改玩法状态。`cc0-1004-natural-audio-core-live.webm`为33.78秒1920×1080双声道实机录像，预警音乐/环境压低−6dB，整轨sample peak −8.16dBFS、RMS −26.34dBFS；`cc0-1004-parry-audio-core-live.webm`为6.42秒，记录一次实际成功格挡，sample peak −10.03dBFS、RMS −27.11dBFS。截图 `cc0-1004-natural-warning.png`、`cc0-1004-parry.png`均为同批实机画面，浏览器零错误。材料均在本工作树 `artifacts/audio/`，不提交录像。

新原件 `error_007`估计真峰值+0.388dBTP，`error_001`解码采样/估计峰值+0.760dB，不能宣称原文件满音量无爆音。运行时保留合成增益上限0.8及各路音量；两段实机录音未达到满幅。完整测量及其限制写在响度报告，不把峰值检查当主观听感通过。新录像没有覆盖阶段2/3，阶段转换证据沿用上文10月1日录像；正式中央时钟/控制台联调仍未完成。环境五槽与同曲stems仍缺素材，保底版未启用。

## 2026-10-04 第二批事件与环境候选

来源002指示；状态已实现待验收，当前未合入main、未推送。CC0目录共18原件，试听页58行、3完整音乐＋3机体底噪＋3环境开关。原件/许可/媒体/原下载SHA见 LicensedAudioNextCatalog.js、LICENSES.md及cc0-analysis.json。文件逐路径段编码，bart原名#1/#2没有改名或切片。

SkillAudioAdapter新增shaft-jet、rush、phantom真实emit。喷流front只更新实际位置，逐柱erupt/sustain单次原片段，不造循环压力；hit/burn/phantom parry复用公共伤害反馈。威吓仅真实wall stop放金属，不给edge/range造撞墙。显式null或缓存未加载均抑制该真实cast/stage的旧借用炮声，同key其它技能保留。飞弹缺正式emit，adapter只读audit/entities；共享Mixer仅新增原options传入物理解析器，精准missile-category四类旧声音选择新CC0原料，不重复起声，不改任何技能文件/冷却/并发/坐标。通用数字/能量/爆炸是provisional，不冒充真实火箭whoosh或专属重机体。

磁轨发射one-shot独立按castId/crateId持有，声音位置随core真实flight；取消施法只清预警/未发声，shot仍飞时保留声音尾音。实际反弹/range-end/drop/实体消失或native complete才清本箱；玩家命中继续飞行，R/inspection/result/rewind/shutdown全清。A4原件与取消的锚链附加效果保持。

ConsoleAudioAdapter只接source=core、previewData=false、当前consoleId与有效双时钟字段。开关/区域/六键begin-fire-reject-cancel走UI，orbital lock/strike/hit走world；界面确认不代替真实设备发动，也不因面板关闭清已经运行的世界效果。天基主体仅通用能量/金属候选，EMP、专属尾音、门/平台/诱饵等仍缺。BattleTextAudioAdapter只在实际canvas pane与queue active匹配且可见时发boss/assist轻UI音，M/语言/隐藏恢复不重播；当前音频树没有实际AI展示API时静默，不把入队或日志当已展示。

RegionAmbience默认雨远近独立loop，海浪按实际缓存解码时长双声部世界钟交叉淡化，各区1600ms渐变。同区域首次缓存/并发/后端失败可补建；短原件淡入长度限制在交接窗内。金属片不循环，只在真实core terrain-changed cut/repair的有效bounds中心发声，preview/坏坐标/重复不播；没有独立环境吱响机制。distantAlarm/electronicPrompt槽仍null，不能声称环境五种素材齐全。

整曲交叉淡入保底实现完备，配置、snapshot与review checkbox默认false；同首key保持播放对象与playhead。只有用户决定才启用。真实同曲stems、统一调性/BPM仍待素材，不把三首完整MP3叫作音乐分轨。

新专项：check_skill_audio_next.mjs固定da67实际核心方法17组，相关c7三技能源码相同；check_audio_environment.mjs生产Mixer＋内存缓存/声音30组；check_console_audio.mjs严格身份/设备/时钟/取消；check_battle_text_audio.mjs实际AI Queue可选兼容14组；check_audio_crossfade.mjs默认false/真实混音器重叠上限/同key保留。它们不是实机听感或跨分支组合通过。check_audio_cc0_next.mjs的原下载逐字节审计需本地artifacts/audio/cc0-next-source-review和cc0-source-review原ZIP/作者网页；原件/许可/分析/预载/58source增益界检查不放宽。原下载仅取证保存，不属于运行时发布物。

本轮18源测量/试听通过；新的自然输入next2-1004录音与运行时检查已PASS：真实双D/Space/Q/F/M/R、自然预警−6dB、重开旧voice归零，6.36秒1920×1080双声道完整解码sample peak−10.41dBFS、RMS−30.28dBFS。原next-1004输入FAIL保留，当前原acceptance待窗口，不把第一批2e94的38步骤/29路线转授。控制台/新三技能/真实字幕的自然联合实机等待正式core/AI组合来源，未冒充已经播放。阶段转换另准备新实机短片，若用已有debugEnergySeconds=60入口，将明确标能源速度fixture，不能替12分钟正常战斗、路线/平衡或控制台证明。

阶段新首轮phase-fixture-1004是既有debugEnergySeconds=60能源速度fixture，整体FAIL：两个实际阶段转换已记录误差12.063/9.563ms，随后HP0/defeat，第三底噪淡入与末尾存活未验完。录像/JSON保留FAIL，不删除或冒充自然12分钟平衡。第二轮仅真实A/D/Space移动防御、F/M输入，全部存活/小节/世界声层断言保留，换prefix不覆盖首轮。

## 第二批最终客观证据（2026-10-04）

冻结484dd9的第二次phase-fixture2-1004检查PASS：已有debugEnergySeconds=60，真实A/D/Space/F/M，HP944.13且未结束；配置120BPM/4/4的小节格2秒，实际两转换误差12.583/10.193ms，观察最大有效音乐步16.760ms（门禁该步＋1ms）。原纯检查16.894ms断言保持，不证明未知节拍原MP3的真实强拍对齐。三阶段机械床、远近雨及海浪世界域输出，音乐/过场UI域、warning压低−6dB、M运输/能源/声音暂停恢复、完整片fallback=false。46.14秒1920×1080双声道完整解码sample peak−6.559819dBFS，RMS−25.638189dBFS；录音抽样peak−8.798604仅诊断估计，整轨以完整解码值为准。新文件在artifacts/audio/phase-fixture2-1004-*；首轮HP0的FAIL全部保留。

随后同一自有窗口串行原tools/acceptance.cjs，实际38步骤/29路线PASS、errors=[]、exit0，证据artifacts/acceptance/2026-10-04T11-30-42-393Z/result.json。该结果只属于本audio分支484dd9；dial A/B及crane release仍为明示夹具，不代表全图八设施状态、连续吊箱站稳、正式core/AI/Console组合或听感已过。trace.zip 329366570字节（约314MiB）本地验收取证，媒体/追踪保持本地。独立两文件源码数据见artifacts/audio/fixed-handoff-484dd9，后续组合须保留原core双时钟语义与默认false fallback。main516未合未推，合并决定继续USER信箱。


### 2026-10-04 完整预演来源冲突修复

在 audio-core 固定工作树合入完整预演来源 82f2399f8b178afb182864dc8f168c1ffc3915a3，不改 main、不推送。实际两份音频代码共八段冲突沿用已核对的完整双方时钟实现：音乐/UI 读 UI 钟，阶段底噪/环境/技能读世界钟；真实 worldDelta/uiDelta 帧帽、暂停归属、退役层、许可别名、并发和重开清理均保留。AGENTS 采用完整预演规则，仅保留本分支最新音频任务状态。

当前完整源上的13组音频相关宿主检查通过；其中新技能17组仍明确使用固定 da67b6f 发射器，并非当前全部技能实机。实际三方字节、冲突现场与日志在本工作树 artifacts/audio/merge-82f-owner/。当前完整源的原 acceptance 与自然输入录音待共享浏览器窗口；不借用旧阶段夹具、旧预演或解码结果作为新控制台/字幕及全声音覆盖。正式 AI Bootstrap 尚未启用；严格 URL 门控飞弹特效的原生声音缺口仍属数据交接，未由此修补。观感、听感、保底、原素材许可与合入 main 仍待用户决定。




### 2026-10-04 巡览切换的轨道预警清理

ConsoleAudioAdapter 在返回巡览时仅结束自身轨道预警循环，并拒绝巡览中的世界声音事件；实际控制台 UI 反馈仍可播放。关闭面板保留已发动轨道预警，重进战斗不复活已退役的 commandId。仅六行运行时代码；不改变 Core 命令、世界钟、地图或其他声音所有者。

新增 Console 回归先在完整5184fe副本复现失败，修复后与原断言一起通过；正式隔离工作树的 Console、Mixer、双钟和时钟边界四份检查通过。完整父源5184fe已有独立原39及自然输入录音，不能将其39转授本次新源码。

本次实际加载d1b29bf的正式FullPortScene（共享媒体只读复用，18个CC0实体逐SHA/长度同本提交LFS pointer）；仅玩家初始定位到真实总控台为明示夹具，保留AI/HP/时钟与设备注册。真实E打开、主屏左键发动orbital、E关闭仍有循环、返回巡览在strike之前清循环、巡览E/1产生busy UI声、R旧声音归零，首轮PASS、pageerrors0。两张PNG与实际WebAudio录制留本地 C:/Morningstar_Port/artifacts/audio/console-inspection-live/。

第二轮新增全部ambience对象必须保留的断言FAIL（3!=4），原件完整保留，不进行第三次实机。该新增断言过宽：第四对象为现有Director在巡览应停止的bgm:machine；记录中原三条weather声音对象仍存活、轨道循环已清。只读核对在 C:/Morningstar_Port/artifacts/audio/console-inspection-evidence-audit.json；不将第二轮整体状态回填为PASS，也不把此切片叫完整轨道发射/命中、正式字幕、全招战斗或听感验收。录音旁车峰值仅分析器抽样，不能代替完整解码峰值或LUFS。默认整曲保底false，main未合未推。




### 2026-10-04 本完整来源实际验收与Console独立实机两轮记录

完整音频合成5184fe的原封acceptance39/39、29路线点、errors0（2026-10-04T15:33:17.393Z—15:35:03.339Z），241个运行源码快照逐字节保全。本源另拍自然威吓预警−6dB及真实双D/Space/Q/F/M/R片段：6.6秒1920×1080立体声、采样峰值−12.90dBFS、RMS−35.44dBFS；F仅证明输入。新clip不含阶段转换或全声音；既有能源速度阶段夹具不得冒新Console/字幕覆盖。详见本地125报告及artifacts/audio/merge-82f-owner/。

原生Console新增实机工具只执行真实输入与只读事件/音轨观察。首轮f88897c在E打开面板超时（A/D已过）；第二轮b779cc2在初始D位移断言失败，尚未进入Console，无新Console录音PASS。两轮原FAIL及工具来源保留，不改游戏或删声音断言；工具维护仅使用既有官方两真实game帧按键采样、焦点和只读失败诊断。达到本项两轮上限，后续策略写USER-audio-core-console-two-rounds-128.md，未自行启用任何保底。当前状态仍已实现待验收。

Root后续cbc/64b原39为其独立头与范围；专项world到期帧暂停失败不由本源原39清除。正式AI Bootstrap未启用，字幕与所有招式完整自然声音覆盖/听感/原40许可及main仍待。



### 2026-10-04 当前完整22a维护来源

按既有完整来源交接合入22a85c8c60fbfa2c6d9a652f689b9034be0d30ae，保全另一音频owner完整91c66a的巡览轨道loop清理；只结束该适配器自有循环并拒绝巡览world声音，UI反馈与已发动世界效果不改。双方文档与各自FAIL原件完整保留；本方Console两轮计数不重置、不再第三轮。完整VFX918公共候选声音入口由VFX owner完成并仍严格URL门控默认关闭；world到期夹具按真实下一正world帧维护，不修改Mixer/Core生产迎合断言。相关宿主门禁及此最新提交原验收以本工作树129以后报告为准，不转授旧5184fe原39/自然clip或对方旧Console实机为新联合PASS。main及整曲保底仍待用户。
