# Boss 布局层：实现与接入方案（2026-10-04）
状态：已批准待实现范围内的实现方案；推荐调参未获观感/手感确认。
目标：复用实际学习记忆，把既有技能串成有破绽的局；不增加技能或伤害。
范围：只新增 src/Systems/boss-ai/ 与配套检查/预览文件，不修改 boss-core 技能、地图几何或已通过特效。

## 数据结构与调度
- PloyDefinition：id、区域、铺垫/收网技能、适用画像、破绽、正常技能接口。首局 shaft-herding（赶入喷流）。
- PloyState：独立流水 id、方向、起手 Boss 位置、目标、实际 castId、铺垫/等待/收网/结算状态与超时。目标只在技能正常锁定帧提交，不逐帧改已锁定目标。
- PloyMemory：每局破解证据与连续破解次数；证据按同一世界钟 60 秒半衰期衰减。连破两次暂避该局，只有存在可靠相反画像才反向使用。
- Profile：优先 core 提供；兼容读取 FullPortLearning 实际 action:* 分数。无观察数据不出局；不读取按键队列、不填假样本、不制造设施使用次数。
- 打分：方向可靠性×0.65 + 有效样本强度×0.35，减破解证据×0.2；有效方向样本至少2.5、占比至少0.65、最终分至少0.6。无可行目标或技能不满足原互斥/冷却，返回原单招轮转。
- 接入点：FullPortPressure.selectAttack 的实例包装（只在原攻击准备流程放行后选局）；e.log 的实例包装仅旁听真实施放/命中/打断。scene preupdate 做清理和完成检测。卸载时恢复原方法，不覆盖别人后来安装的包装。
- 第一局：Boss 在常逃方向的反侧发起既有 scare → 保持正常收招与下一招间隔 → 仍在同侧才使用 shaftJet。玩家绕到初始Boss身后、跨区、Parry或环境反击都立即结束本局，保留既有已释放危险物。
- 没有 core 的目标参数接口时仅调用原生 start，不写 action/columns。此模式明确标 legacy-current-position，收网只锁当前真实玩家点；预判方向目标等待 core 接口，不宣称已实现。

## 推荐调参表（未逐项确认）
| 参数 | 默认 | 理由 |
|---|---:|---|
| 阶段 II / III 门槛 | 主能源0.70 / 0.35 | 沿用旧Boss阶段参数；core正式阶段接口优先 |
| 局间隔 II / III / 狂暴 | 45000 / 30000 / 20000ms | 任务书推荐值，按世界钟 |
| 首次局等待 | 当前阶段完整间隔 | 阶段I不提前蓄积立即连局 |
| 有效方向样本 / 占比 / 分数 | 2.5 / 0.65 / 0.60 | 避免偶发移动当习惯 |
| 破解分数惩罚 / 半衰期 | 0.20 / 60000ms | 复用学习衰减尺度 |
| 每局总超时 | 18000ms | 等接口/地形失效时退回单招，不占死调度 |
| 铺垫位置 | Boss与玩家270–850，脚底差<140 | 完整复用原scare门槛 |

## 公平与接口
原技能决定伤害、预警、实体位置、飞行与冷却；布局不缩短预警，不重置技能冷却、不提前nextAttack、不移动演员。直接攻击与持续封锁占位和穿透互斥从native候选门槛保守复用。重力后近身锁、离屏不出招、Parry宽限、巡览/胜负禁攻照常。
事件：ploy-start {ployId,sequenceId,region,setupSkill,direction,mode}；ploy-spring {ployId,sequenceId,skill,target,castId,mode}；ploy-result {ployId,sequenceId,result,reason}。结果只能由本局实际cast命中/结算、真实Parry和环境命中给出；普通被迫取消不算破解。

## 给 boss-core 的数据接口请求
1. castBossSkill({skill,target:{x,y},intent,sequenceId})：按原合法性/冷却/互斥启动一次；返回 {accepted,castId,lockedTarget,warningMs,mode} 或 {accepted:false,reason}。scare与shaftJet优先。不得由布局层写技能内部数据。
2. getBossPlayerProfile()：方向（left/right有效样本与占比）、blink使用时机、设施使用/真实出口、Parry成功/尝试、样本时间。未知返回null。
3. getBossCombatPhase()：I / II / III / berserk；getActiveBossThreats() 给实际判定占位、穿透与释放状态。
4. 正式场景创建后调用 installFullPortCunning(scene,{coreAdapter})；返回可销毁控制器。不要求修改技能规则。
5. skill结果/锁定接口的castId要与player-hit一致；喷流阶段事件目前已有castId可直接旁听。

## 验收
纯规则：I无局、世界间隔、真实画像门槛、破解下降与60秒衰减、连破换局、原生冷却/重力锁/穿透互斥、逐cast结算、超时不死锁、卸载/重试。
实机：正式西塔场景，真实A/D建立画像后开始局；跟随逃跑中招与绕后破解各录一段，截图和输入记录在artifacts，明确初始位置/阶段诊断夹具。截图不能替代通行或完整平衡。

## 2026-10-04 接口与联调进度
- 已消费 boss-core 的 df9ba86 接口协议；NativeCunningAdapter 优先 scene.bossCore.requestSkill/playerProfile。scare/shaftJet 使用真实玩家脚底坐标；magnetic/slaughter 不携带不支持的目标。拒绝不绕回旧入口；core画像未知保持未知。该核心提交未并入本分支。
- 赶入喷流实机：已用正式移动控件积累方向样本，原生突进→原生喷流产生同cast命中。旧突进越过玩家不再冒充玩家破解；绕到起局时Boss身后仍为实际破解。初始定位/阶段II/无关单招隔离均为明确诊断夹具；实体键盘手感与定向v2联调待补。
- 双流使用同一界面时间队列，字幕渲染到独立透明UI相机；设置保留在DOM。录像/截图使用实际画布和renderer.snapshot，不用生成图或合成图替代。
- 骗闪烁纯控制器已提供，必须同cast磁化→成功Blink清磁，读取Blink真实时钟，不与世界钟混减；磁轨已发危险物清除后、真实6.5秒窗口内才能申请原生幻影，保持逐斩锁定与正常预警。
- 断后路纯契约已提供；缺targeted-fracture与真实来路/剩余可去路线证明即阻断。当前core fracture显式target-unsupported，不直接切桥或改技能数据。守株待兔等后三局仍待真实设施出口/目标等接口核查，不自动启用保底版。

## 2026-10-04 组合接入与剩余接口边界
- PloyScheduler 统一管理前三局的世界时间频率、唯一活动局和接受施放预算。切区不会重获频率；收网只能在原生 selectAttack 放行时申请。原生请求拒绝不走后门；暂停不衰减或推进局。
- CunningBootstrap 默认装配 PloyScheduler 与 NativeBlinkBaitAdapter。磁化后等 Blink 时，在原生 prepareAttack 与追击 update 的实例入口挂起新接近；没有改位置、速度、冷却、技能动作或已释放货箱。卸载恢复自己的包装和监听。
- core requestSkill 返回的 target 仅是瞄准基点；实际目标读取原生锁定 action/columns，分别记录 aimBase、lockedTarget、lockedColumns。无法证明的锁定位置保持 null。
- 赶入喷流连续破解两次后，仅可靠的实际相反画像可反向使用；没有反向证据时回普通单招。骗闪烁 A-S-2 仅在同 cast 真实 Blink 清磁且真实剩余冷却窗口成立后发出，不在起局时误报冷却。
- 留一条路目前只完成西塔纯控制器契约：必须拿到实际喷流柱、完整玩家体积、同版几何下的支撑/净空和两条实际安全路线。下一招须证明原生实际锁定轨迹穿过缺口。没有可靠适配器，不装入正式调度；不能据此宣称任意区域完成。
- 守株待兔仍未完成：设施次数不等于出口习惯；需要真实整身离舱/穿门/阀门位置的事件、出口目标与另一条可用路线证明。没有这些数据不能埋伏推测出口。
- 假破绽仍未完成：原生收招由固定技能时钟驱动，缺少允许申请假收招表现及真实泄压画面/声音的协议。普通空闲等待不冒充假收招，不延长或改写技能内部时钟。
- 断后路等待 targeted-fracture、真实来路与切段 root、同 cast 的实际移除区间/结束和剩余可达路线证明。当前 fracture 不支持目标，所以该局只保留规则与检查，正式桥上继续原单招。
- 这些接口边界均为数据交接，未启用三局保底，未增加技能或授权 core 新机制。剧情五句、推荐参数、观感/手感及 main 合并仍由用户决定。

## 2026-10-04 首局与字幕实机补验
首局现有技能版已取得正式移动控件下的中招与绕后破解记录，两条中英字幕均在原生1920×1080画布截图和录像内。初始定位、阶段II及隔离无关单招为明确诊断夹具，core正式联调和实体键盘手感仍待补；证据与局限见信箱007。
诊断URL增加 cunningMode=core-live 可保留普通单招采集真实威胁画像；不能用隔离模式为core填假样本。首局core结束/取消须匹配setupCastId；legacy仅在当前原生动作身份匹配时接受无编号结束。
