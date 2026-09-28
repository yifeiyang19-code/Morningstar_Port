# 原版 Boss 招式盘点

范围：当前工作区原版 `BossScene`、8 个 `BossSkills` 模块、`BossAttackLoop`、`BossMovementController`、`BossPhaseAttacker` 和最终雷暴系统。结论来自源码及调用链审查，未逐招重放验证；本次没有修改战斗逻辑，也没有将这些招式接入 rework。

## 八个已注册技能

`src/Scenes/BossScene.js` 的技能表实际实例化以下八项；并非只有素材或空壳。

| 技能／源码 | 实际表现与用途 | 现有强化／地形关系 | 新地图适配要点（建议） |
|---|---|---|---|
| Destruction Blast — `src/BossSkills/DestructionBlastSkill.js` | 紫色支援机体从镜头左右布置炮击；蓄力后沿预警线路攻击，封锁横向移动 | 普通蓄力 2400ms；阶段 III 起连续三次斜向炮击，间隔 760ms、单次蓄力 1450ms；白树能截断炮路，但会被摧毁 | 镜头边缘不等于可生成空间；需要实体出场锚点和墙体／货箱拦截规则 |
| Annihilation Slash — `src/BossSkills/AnnihilationSlashSkill.js` | 绿色支援机体升空接近，弧形前兆后大范围斩击 | 阶段 III 起本体斩加两道延迟的暗色追击，间隔 650ms；范围内白树可被直接摧毁 | 支援机体目前从镜头下方进入；塔内、地下必须避免穿墙出场；白树破坏不等于已支持 shelter 破坏 |
| Mass Energy Turrets — `src/BossSkills/MassEnergyTurretsSkill.js` | Boss 升到指定高处并暂时无敌，部署自动射击炮台形成交叉火力 | I/II/III 阶段数量分别为 3/2/3；存在 IV 参数，但当前 IV 调度明确禁用并清除炮台 | Boss 目标位置写为地图中心 x、y210，不能直接用于 12288px 全港；它召唤的是敌方炮台，与 P4 玩家操作的 Defense 炮台不同 |
| Gravity Field — `src/BossSkills/GravityFieldSkill.js` | 在镜头中心附近生成重力场，启动后拉入、旋转牵引，限制机动 | 原版场半径 380px；前兆约 2.2–3.3 秒，持续约 8.2–10.8 秒；PlayerController 在重力锁定时禁止 Dash／Blink，跳跃也受影响 | 启动包含对玩家位置的 tween 强拉，可能穿越新地图墙体；必须保留可逃脱路线，不可直接照搬 |
| Holy Clearance — `src/BossSkills/HolyClearance.js` | 蓝色 Boss 小型弹丸齐射，带少量运动预判与扇形散布 | 当前 I→IV 为 1/2/3/4 轮，每轮 1/2/3/4 发；没有大弹变体或五连齐射；白树拦截逻辑含较宽的保护区域 | 将白树专用遮挡逻辑调整为新地图实心结构、货箱和掩体规则；不应直接继承宽范围白树保护判定 |
| Menacing Advance — `src/BossSkills/MenacingAdvance.js` | 蓝色 Boss 快速接近 → 660ms 警告 → 约 600px 冲锋 → 收势，带残影与碰撞伤害 | 可概率附加随 Boss 移动的 Ray of Oblivion；概率随阶段升高，另有冷却 | 接近与冲锋采用位置 tween；必须改为受真实地形约束的移动，并明确 Parry／撞击机关／撞墙规则 |
| Ray of Oblivion — `src/BossSkills/RayOfOblivion.js` | 蓝色 Boss 定向激光，预警后沿锁定线路开火 | 普通版预警 1150ms、开火 420ms；附着版 1450ms／280ms；普通光束会被白树截断并伤树；IV 含慢速扫屏与旋转变体，扫屏会摧毁白树 | 从镜头／旧竞技场尺度改为有射程、受地形约束的世界空间攻击；不同激光变体需明确掩体规则 |
| Purge Protocol — `src/BossSkills/PurgeProtocolSkill.js` | 无人机空袭：预判落点、警示标记、投弹与爆炸，逼迫玩家转移 | I→IV 单次配置分别为 4/6/10/18 次打击；IV 另有持续轰炸入口 | 地下与室内不能默认从天花板穿下；需检查落点层级、屋顶遮挡和机关准备时的安全窗口 |

## 额外攻击与组合

- **Scare Dash**：`BossMovementController.scareDash()` 的威吓突进，带预警、残影、冲到玩家附近再退回；当前实现没有这一动作专属的伤害判定，应与 Menacing Advance 区分。
- **另一套直接激光**：`BossMovementController.rayOfOblivion()` 自行实现约 2200px 长的激光，并非转调技能模块。它仍由移动控制器实际选择，不能当作死代码删掉。
- **阶段 II 压力组合**：毁灭炮击启动后 900ms 启动歼灭斩。
- **阶段 III 压力组合**：毁灭炮击 → 700ms 后歼灭斩 → 1500ms 后 Ray of Oblivion。IV 也能选择此组合。
- **IV 开场旋转激光、脚本激光墙、慢速横／纵扫屏**：来自 Ray 模块的多个入口，由阶段系统和技能选择分别触发。
- **IV 紫／绿支援机体压力**：独立循环约每 4.3 秒启动炮击，并在 520ms 后接斩击。
- **IV 持续无人机轰炸**：阶段系统额外启动，不仅依靠普通技能选择。
- **IV 雷暴**：`Phase4ThunderstormSystem` 是独立环境系统；雷击有预警，会伤害玩家与白树，并非纯背景。

## 实际调度与旧代码边界

1. 原版有两套出招入口：`BossAttackLoop` 行为选择，以及 `BossMovementController.update()` 的移动期间随机动作。后者配置包含冲锋、直接激光、Holy Clearance 和威吓突进。因此不能简单把行为树中的“阶段 II／III 优先”理解成技能只能在该阶段出现；例如冲锋、弹丸也能由移动层触发。
2. 移动控制器内的 Holy Clearance、Menacing Advance 老实现保留了 fallback，但正常原版已实例化对应技能时会优先转调技能模块；这些备用实现不应再算两套新招。激光恰好不同：移动控制器的直接激光仍是独立路径。
3. `RayOfOblivion.js` 仍有旧的白树扫屏保护／遮挡绘制方法定义，但当前扫屏调用使用穿过并摧毁白树的路径；不能看到旧方法就认定 IV 扫屏仍可被树挡住。
4. 原版阶段推进由 43／83／133 秒时间点控制，IV 倒计时为 38 秒，结束后进入 Boss 自毁结局。生命／完整度衰减主要服务这一结构。这与 P4 的“真实环境伤害击败 Boss”是两套胜利逻辑，迁移时必须分开处理。
5. 原版多招能伤害白树，不代表已经实现通用地形破坏；rework 的 shelter 破坏来自新 CargoEncounter。
6. 当前 rework 用 `BossTraversalController`、`CargoEncounter`／`PortNetworkEncounter`，没有实例化这八个原版技能或上述最终阶段系统。现在只有新脉冲、shelter breach、环境机关伤害与 Parry；本次盘点不改变这一事实。

## 建议恢复顺序，尚未执行

先恢复蓝色 Boss 的弹丸、定向激光与真实冲锋；再适配紫／绿支援机体和无人机；最后处理自动炮台、重力与最终扫屏。保留已有角色、动作、特效与声音，优先重做生成点、碰撞遮挡、攻击调度和打断／硬直契约。

没有必要从零重做八种招式，但也不能只复制旧调度器：它包含镜头坐标生成、跨地形位置 tween、旧白树依赖和独立叠招入口。哪些攻击可 Parry、哪些需要躲避、哪些能破坏机关，属于下一步需要明确的适配规则。
