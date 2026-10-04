# VFX 素材交付格式 v1

（2026-09-29：特效核心发布；适用于后续机体动作和技能特效素材交付。）

本文件是三个特效任务的共同接口。AGENTS.md 的像素、原机体一致性和用户关键姿势确认规则仍有效；本文件只定义素材如何交付，不改变技能判定、伤害、时间轴和既有确认。

## 1. 分工与目录

| 负责人 | 可修改目录 / 内容 |
|---|---|
| 机体动画 boss-vfx-mech | `assets/vfx/mech/`，机体套件、动作、元数据和目录内制作脚本 |
| 技能素材 boss-vfx-fx | `assets/vfx/skills/<skill>/`，技能专属逐帧贴图、音效、元数据和目录内制作脚本 |
| 特效核心 boss-vfx | `assets/vfx/common/` 通用库、播放模块、技能事件调用、集成、合并、本契约 |

推荐目录：`mech/blue/scavenger-call/`、`skills/scavenger/`、`common/smoke/`。机体名使用 blue / purple / green；技能统一用现有代码名：scavenger / missiles / anchor-sweep 等。其他任务不改播放代码、FullPortScene、FullPortSkills，也不直接合 main。

每个可独立取用的包包含：`manifest.json`、运行时 PNG/WAV、`README.md`（来源/状态/制作与检查说明）。原始大图、工程文件、制作脚本、套件、色板放包内 `source/`、`tools/`、`rig/`、`palettes/`；运行时不加载这些目录。不提交 node_modules、缓存、私人下载链接、账号或令牌。

现有根目录素材、scavenger/ 和 anchor-guard-break/ 属于迁移前资源。不得为统一目录擅自删除或移动；由核心逐包改引用，保留未完成工作的历史证据。新包严格使用上述目录。

## 2. 精灵表规格

- PNG RGBA、透明背景、sRGB。像素轮廓硬边，无白/黑底、无棋盘格烘焙、无文字编号和分格线。发光/烟雾允许中间 alpha，需在 manifest 声明；机体采用原色板和原透明规则。
- 规则网格；同一表每帧宽高一致。按左到右、上到下编号，从 0 开始。不裁掉每帧透明边，不按单帧可见范围重新居中。
- `margin=0`、`spacing=0`，表宽=`frameWidth*columns`，表高=`frameHeight*rows`。尾部空格透明，不计入 frameCount。
- 单张图宽高均 ≤2048。超过则拆为多张表，各自唯一 id；同一动画暂不跨表。新特效帧尺寸优先12倍数，例48/72/96/120；沿用原128px机体帧不强改。
- 一类资源固定比例，禁止运行时非等比拉伸机体、火焰、烟雾、刀光。长条素材使用重复段或裁切。仅任务书明确允许的柔边阴影/光束可声明 stretch 轴，核心审查后使用。
- 旋转件优先交预绘方向帧；机体按原像素套件及 RotSprite 流程。方向帧必须说明角度（度，屏幕坐标顺时针为正，0朝右）、方向顺序、时间帧对应关系；不能拿运行时普通旋转替代未批准的新动作。
- 白色核心、主色、暗边、烟尘需要独立控制时分表交付。相同尺寸和注册点，不把预警烘焙在伤害特效里。加法混合只能声明在光效层，机体使用normal。

## 3. 像素、锚点和缩放

所有帧尺寸、pivot、socket、bounds 均以**素材原像素**为单位，原点是帧左上角，X向右/Y向下，允许小数。不是世界坐标，也不是浏览器CSS像素。

- 环境/普通特效推荐 `scale:{numerator:25,denominator:12}`；正式镜头0.48下，一素材像素=一画布像素。
- 原机体动作推荐 `scale:{numerator:25,denominator:6}`；一原机体像素=2×2画布像素。机体附属大型冲击只有按vfx-plan明确选择2px规格时才用25/6，不为了放大临时修改。
- 运行时缩放由核心统一换算，交付记录精确分数，不写2.083或4.17。素材包不修改COMBAT_ZOOM。
- `pivot` 是效果摆放位置对应的固定注册点。例脚底中心 `{x:64,y:112}`，核心设origin为pivot/frameSize；落地尘的pivot应在地面，雷柱的pivot应在命中点，不能模糊写“底部”。
- 所有机体帧使用同一脚底pivot；脚接触点、机体关节和发射口位置独立提供。`sockets` 至少列出本动作所需炮口或握持点；动作中变化时逐帧给出。
- 支持左右翻转的资产只交朝右基准帧，声明`mirrorX:true`；不对称动作须交另一方向。坐标以像素边界为连续坐标，横翻坐标 x'=frameWidth-x；核心在同一注册点下计算世界位置，不能只翻图片而不翻炮口。
- `bounds` 是每帧可见包围盒 `{x,y,width,height}`，用于检查裁边/地面，不是碰撞体。素材数据不得定义伤害或碰撞。

## 4. manifest.json v1

UTF-8、严格JSON（无注释、无尾逗号）。相对路径以manifest所在目录为基准，只能引用本包文件；不写绝对磁盘路径或`..`。需要通用库时在README请求核心复用，不复制别人的目录改引用。

以下是完整格式示例，数值只演示格式，不规定新技能设计：

```json
{
  "schemaVersion": 1,
  "packageId": "mech.blue.scavenger-call",
  "kind": "mech",
  "status": "implemented-awaiting-review",
  "sheets": [
    {
      "id": "blue-scavenger-call",
      "file": "blue-scavenger-call.png",
      "frameWidth": 128,
      "frameHeight": 128,
      "columns": 8,
      "rows": 1,
      "frameCount": 8,
      "margin": 0,
      "spacing": 0,
      "scale": {"numerator": 25, "denominator": 6},
      "pivot": {"x": 64, "y": 112},
      "mirrorX": true,
      "alphaMode": "binary",
      "blendMode": "normal",
      "layerRole": "actor",
      "stretch": "none",
      "palette": "palettes/blue.png"
    }
  ],
  "animations": [
    {
      "id": "call",
      "sheet": "blue-scavenger-call",
      "frames": [0, 1, 2, 3, 4, 5, 6, 7],
      "durationsMs": [140, 70, 70, 120, 83, 137, 180, 100],
      "loop": false,
      "holdLast": false,
      "markers": [{"name": "release-pose", "frame": 4}]
    }
  ],
  "frameData": {
    "blue-scavenger-call": [
      {"frame": 0, "bounds": {"x": 20, "y": 44, "width": 68, "height": 68}, "sockets": {"muzzle": {"x": 83, "y": 70}}, "contacts": [{"x": 36, "y": 112}, {"x": 59, "y": 112}]}
    ]
  },
  "audio": [],
  "sources": [
    {"files": ["blue-scavenger-call.png"], "classification": "modified", "origin": "assets/images/boss/blue_idle.png frame 0", "license": "existing-project-asset", "changes": "Original-pixel articulation; locked palette"}
  ],
  "approvals": [
    {"date": "2026-09-29", "scope": "lower / raise / fire key poses", "status": "user-approved"}
  ]
}
```

- `kind`: mech / skill / common。`status`: approved-to-implement / implemented-awaiting-review / user-approved / incomplete，对应项目四状态。不得把脚本PASS写成user-approved。
- 全部sheets字段均必填，`palette`无适用文件时填null并在README说明。`alphaMode`: binary / blended；`blendMode`: normal / add / multiply；`layerRole`: actor / shadow / warning / core / body / edge / smoke / debris / decal；`stretch`: none / x / y / xy，例外用途须README引用任务书。
- `animations`采用逐帧durationsMs，长度须与frames一致，每项>0。固定fps也换成1000/fps毫秒；不要同时提供冲突的fps。loop=true表示末帧后回首帧；holdLast只对非循环有效。循环长度由技能事件结束，不把6秒电面强制烘焙到一张表。
- `frameData`示例仅列第0帧；实际交付须覆盖每张表0..frameCount-1全部帧，含bounds与sockets。无socket时填{}，无地面接触时contacts=[]。注册点全表固定；真正不同注册需求拆表。
- `markers`只标记视觉姿势供核心对齐：**不能触发伤害、创建真实弹体、缩短预警或替代技能事件**。机体到发射姿势可保持，直到核心收到真实launch。
- `audio`条目：`{id,file,loop,gain}`；WAV PCM16优先，44.1k或48kHz，无削波，首尾无爆音，gain范围0..1。缺少音效可交空数组并明确待办，不静默填无关声音。
- `sources.classification`: direct / modified / purchased / new（直接用/改造/已购/新做）。每个运行时文件列来源、授权依据和处理过程；已购链接仅公共商品页。生成图标注reference和工具，必须完成离线像素化/色板清理，不得冒充实机证据。

## 5. 命名与接口职责

文件名、小写id均用英文短横线，不含空格、日期、v1/v2或随机hash；版本由Git追踪。目录描述技能，文件描述内容：`scavenger-lock-beam.png`、`scavenger-lightning-core.png`、`blue-scavenger-call.png`。状态/方向可附`-start/-loop/-end`、`-right/-left`；大型表拆分用`-01/-02`。

技能调用统一由核心实现 `vfx.play(name, params)`。call/launch/search/lock/impact/end/cancel等时机和castId、位置、方向、表面范围来自技能agent。素材agent只交素材和manifest，**不建立另一份计时/追踪/伤害逻辑**。预警层永远在遮暗与自己的伤害特效上方；最终depth、对象预算、淡化、镜头冲击、音量由核心管理。

通用库复用由核心决定。不同资源不得抢占同一Phaser key；加载key由核心加packageId前缀，素材包只声明局部id。

## 6. 交付与验收

1. 核对PNG尺寸/格数/非空帧、alpha、色板、固定pivot及每帧socket；检查所有机体帧关节长度、地面线、脚接触点、描边。零件套件能逐像素重组待机，差异0。
2. 核对manifest路径真实存在、索引不越界、duration长度一致、bounds不越帧、音频有来源。列出已通过关键姿势的日期与范围，附原图对照，不能擅改已通过帧。
3. 素材提交只包含本任务拥有的目录。给核心独立commit hash、package路径、动画列表、缺项、已获用户确认的范围。不要夹带地图/判定/运行时修改。
4. 核心读取manifest、接入FullPortScene并以正式1920×1080/0.48验证；素材预览不等于实机验收。按AGENTS与任务书输出需要的截图/录像，用户确认前保持“已实现待验收”。
5. 核心负责同步main、解决冲突、相关检查和最终合并；两个素材agent不直接改main。任何格式扩展先交给核心更新本文件，禁止悄悄添加具有玩法意义的字段。
