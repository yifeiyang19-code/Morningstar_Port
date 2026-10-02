# 通用高温蒸汽素材

状态：未通过（2026-10-02 最新确认）。用户撤回旧common.steam成组柱体实机通过，先与技能特效素材agent的新版根部、快白芯/慢外汽、穿层与顶雾动画对接；本包仅历史播放实现保留，未合main。已通过正式压力预警及90ms节奏保持；新版目前仅静态通过，动画接入另验收。

## 本轮制作范围

2026-10-01 用户介绍优先于旧计划书：Boss 在玩家附近生成高度不同的竖直高温蒸汽柱，从下向上快速推进，有可见弹道；到达终点后继续喷发，再消失。它是明确的特殊穿层技能，实心楼板不能挡柱，但楼板仍有实体碰撞，玩家、电梯及其他对象不能因此穿楼板。命中带持续衰减减速、灼烧持续伤害及禁用自然生命恢复；这些判定与数值由 boss-core 实现，素材包不定义。

当前只交视觉层：上升喷头、循环柱、根部、独立白热中心、外围蒸汽、橙红预警。预览样板高度 750 / 1500 世界单位仅为视觉 fixture，不是已批准技能高度或其他数值。

## 表与注册点

所有 PNG 为透明 RGBA，精确缩放 25/12，不改变镜头配置。

| 表 / 同名动画 | 原像素帧 | 帧数 / 排列 | pivot | 节奏 / 混合 |
|---|---|---|---|---|
| steam-front | 96×96 | 8 / 4×2 | (48,12) | 80ms逐帧循环 / normal |
| steam-body | 96×96 | 8 / 4×2 | (48,48) | 80ms逐帧循环 / normal |
| steam-base | 96×96 | 8 / 4×2 | (48,84) | 80ms逐帧循环 / normal |
| steam-core | 96×96 | 8 / 4×2 | (48,48) | 与body同步 / add |
| steam-smoke | 48×48 | 6 / 6×1 | (24,24) | 1000/12ms逐帧循环 / normal |
| steam-warning | 24×96 | 4 / 4×1 | (12,48) | 100ms逐帧循环 / normal |

每类8帧共用联合透明bounds、crop、缩小倍率及目标偏移。front共同裁切框上沿对齐y=12，base共同底对齐y=84；不按各帧可见范围重新居中。body上下6px使用该帧中央纹理裁接，首尾边界采用同一原始中心行；无拉伸和新增绘制像素。core仅提取body中间区域已有的白亮像素，不绘制新核心。

一段96px在世界中长200单位。不同高度沿Y重复原生段并裁切末段；warning同样重复/裁切。喷头跟随技能实际前沿，底座贴技能原点，顶端位置来自技能事件。不要用非等比拉伸补长度，不用场景线条替代素材。steam-smoke保留原已购颜色和透明度，warning保留已通过预警原色；二者palette=null，避免强制量化而改已通过素材。

## 来源与离线构建

- steam-front/body/base/core：唯一参考 assets/images/rework/full-port/steam-smoke.png（与已购 Basement Smoke 一致）做内置 imagegen 编辑：三组各8帧、4列6行等大网格，高温灰白蒸汽与局部橙热，禁止闪电形态，透明背景；原图存source/steam-source.png，仅离线读取。缩至目标网格、量化七色限定蒸汽色板、离散透明度后打包；来源分类为新做（以已购图作参考编辑），不能当实机截图。
- steam-smoke：直接复制 assets/images/rework/full-port/steam-smoke.png，与 CraftPix Basement / 4 Animated objects/Smoke.png 字节相同；来源为直接用，原始来源为已购bundle。
- steam-warning：改造 assets/vfx/common/targeting/beam.png，每个24×240帧只裁 y=72..168 中段；高饱和橙红、原透明度，不拉伸、不重画。

限定蒸汽色板RGB：244/246/233、216/227/220、168/190/186、109/133/137、68/87/95、255/207/121、232/128/73。新图alpha限定0/64/128/192/255；烟和预警沿用原文件alpha。

在包目录运行 `python tools/build.py source/steam-source.png`，需要Pillow。脚本只写本包，生成六张运行时表、palettes/steam.png、manifest.json及source/build-registration.json。不加载生成大图到运行时。生成源和工程源遵守项目Git LFS规则；小运行时PNG保留普通Git。未新增音效，也未混入不相干声音。

构建检查包括4×6等大源格、透明角、非空帧、逐帧实际bounds、PNG不超2048、稳定注册、front/base不裁边、body/core侧边不裁、body首尾行相同和独立核心非空。程序无法替代肉眼检查棋盘底、轮廓与画风；须实际查看PNG及正式地图同镜头截图后由用户确认。

## 正式事件适配已实现，旧柱体通过已撤回（2026-10-02）

main的井道v2已提供warning（整组columns）、erupt/front/sustain（逐柱）、hit/burn/lift及end事件，以及只读presentationState()。其中columns[].id/topY/bottomY可映射为旧视觉夹具columnId/top/bottom；真实frontY已经提供，不再作为接口缺项。已批准的skill.shaft-jet压力预警由独立ShaftJetWarningEffects在正式场景播放，逐柱erupt当帧清预警。common.steam喷发柱本轮已由ShaftJetRuntimePresentation接入8004正式场景，但用户已撤回柱体通过；正式版本改为等待fx新版动画，玩家状态材质仍待制作确认。喷发层drawWarning=false，旧steam-warning不会再叠加到已通过的压力预警上。

正式接入应使用统一战斗时钟，M冻结，R/退出/取消清空；绘制穿层柱不删除楼板、不改碰撞体，不修改电梯或地图。循环时长与终止完全来自技能事件，manifest循环只表达视觉，不设技能持续时间。

## 历史上下接缝修正（柱体通过已撤回）

此前固定(48,68)与从底部反推平铺只检查了矩形区间，不能保证真实像素对齐，已替换。每帧的flow-0..flow-95连接点根据pivot±12范围内最近的高亮连续主干测量，排除侧面云枝；没有高亮段的行使用原图已有半透明蒸汽的中心，不补画像素。left/right同名行连接点记录alpha≥128的实际左右轮廓。所有坐标为源像素，不是判定数据。喷头bodyJoin按该帧柱身首行选择最接近的原生截面，运行时从头接缝向下铺柱身，首行始终为源行0，不再随柱高变化。

喷口在源行56..76选择与柱身实际末段截面最接近的位置；头、柱、底的白热主干X按实际连接点对齐。三部分始终分区裁切，不叠盖、不拉伸、不重绘PNG，不改变真实前沿、高度、时间或楼板碰撞。短起喷阶段只裁切上下盖到同一接缝，暂不铺柱身。此前整柱确认已撤回，当前接缝算法不作为fx新版素材的既定拼接方案。

用户要求的演示视频录自FullPortScene原生1920×1080画布，读取正式镜头配置；包括短750及长1500的预警、90ms突然上升（ease-out cubic）、1200ms到顶保持和750ms消散。90ms起喷节奏已获确认，其余预警/持续/消散数值仅为视觉演示夹具，也没有替代boss-core判定；视频画面明确标注未联调判定。`node tools/check_shaft_jet_vfx_real.cjs --video`可复录；不新增HTML或独立场景。

## 起喷节奏调整（2026-10-02 用户已通过：仅起喷节奏）

用户要求像地面迸发的火舌一样突然冲上去。本轮演示将原450ms线性推进改为90ms前段猛烈、末段短促到顶的三次缓出：约33ms冲到75%高度、50ms冲到91%，90ms完整到顶；短长两档采用同一已确认起喷节奏。900ms预警、1200ms到顶持续与750ms消散保持，现有灰白蒸汽、像素规格及头身注册点保持。

用户已确认此起喷节奏；当前证据来自正式地图视觉夹具，不扩大为整体素材或技能判定通过，也不定义伤害或状态数值。生产ShaftJetPresentation仍只显示boss-core传入的frontY，不在内部另建弹道时钟；正式接入需要技能侧权威前沿按最终确认的节奏同步。实测收集真实战斗时钟下的前沿样本，检查单调上升、90ms后精确到顶，并在真实上升帧导出截图；保留D/M/R及完整长短柱原生画布录影。新演示在artifacts/vfx/shaft-jet-eruption/，上一轮视频保留。

## 历史成组视觉夹具（当前正式接入另见上节）

用户明确蒸汽成组出现，保留已确认的突然上冲节奏。演示用三根750/1125/1500世界高柱同步预警、一起喷发；数量三根、横向间距420世界单位、900ms预警/1200ms持续/750ms消散均只是本屏样板假设，不是正式技能数值确认。每根独立裁切重复原生段、不拉伸。

事件逐柱传同一castId及不同columnId（非空字符串或有限数字），加上该柱x/width/top/bottom与真实frontY；warning/fired/ended仍订阅既有同名场景事件；实时state通过`vfx.play('shaft-jet.state', 数据)`更新，尚未约定或订阅state事件。ended带columnId只结束该柱，不带columnId结束同一次施放整组。前沿和组释放时刻由技能侧提供，特效模块不另建生产弹道时钟。旧不带columnId的单柱事件兼容保留。取消、战斗时钟回退、R重开/场景退出清整组；M及导出暂停全部冻结。

正式地图组演示：`node tools/check_shaft_jet_vfx_real.cjs --group --video`，输出artifacts/vfx/shaft-jet-group/；沿用正式镜头配置，录像画面标明视觉演示、技能判定未联调。此处仅为历史夹具，旧正式柱体通过已撤回；新版联调另验收。

正式v2已由boss-core在main 7019bd0将权威前沿统一为riseMs=90、risePower=3；不同高度均按同一90ms到顶，特效逐柱直接读取frontY，不另建弹道时钟。Runtime适配器订阅warning/erupt/front/sustain/end，用只读presentationState获取真实fade/done；按核心1200ms持续与400ms无伤衰减播放，不在end之后追加旧750ms尾巴。正常结束、取消、R、退出均清整组。已通过的压力预警读取原warningMs，erupt当帧清该柱，PNG及播放参数保持。
