# Cargo 结构样板 02

2026-09-26。第一版被用户明确拒绝，不作为后续地图的美术标准。旧全景保存在 `Cargo-material-overview-v1.png`。

第二版预览：`Cargo-material-sample.html?v=structure-2`。页面下方可展开 `Cargo-approved-reference.png`，直接对照用户确认的 Structure Studies 03。

## 本次修正

- 依据参考图 A 的轮廓重排左侧箱堆：短平台、局部重叠、错层箱塔与竖向空隙，取消上一版等间距货架式构图。
- 世界尺寸改为 4480 × 2816。保留原人物作为尺度参照；箱体尺寸随箱塔功能变化，不再铺等高的两箱组合。
- 按参考图补做细密波纹货箱、厚钢梁和 X 支撑。深色钢梁最后绘制，浅色顶沿突出可站立面。支撑退到货箱之后。
- 吊机主梁与立柱改成深色钢结构，黄色集中在悬吊货箱、钢缆和少量安全标记。保留原素材包的绞车/抓钩动画。
- 通行所需的净空和平台端部在保持构图的前提下调整；平台仍为实体碰撞，没有通过穿梁修补路线。

## 检查范围

`node tools/verify_cargo_sample.mjs` 使用页面实际的固定步长物理逻辑，验证连续 11 段入口到吊机路线、各段落地不嵌入、落箱对两种角色的命中、落地实体与复位。结果为 `Cargo-material-checks.json`。这不等于全图导航验收。

本页仍是局部视觉/结构样板。Boss 为原模型的尺度和落箱命中示意体，未接入完整战斗、推箱与结构破坏。第二版尚待用户视觉确认，不能标记通过。

## 新分件与生成记录

- 方法：内置 imagegen，非 CLI。
- 参考：用户已确认的 `Cargo-approved-reference.png`。
- 项目资产：`assets/images/rework/cargo-sample/structure-atlas-v2.png`，1536 × 1024 RGBA，保留生成输出。
- 渲染：代码通过源矩形取用蓝/红/黄箱体、梁面、X 支撑和吊机梁；不把整张概念图当作背景替代关卡。
- alpha 检查：四周与支撑间空隙有实际透明度；实体内部保留原输出 alpha。

完整生成提示词：

```text
Use case: background-extraction / game sprite production. Reference image is the approved Morningstar Port Cargo structure sheet. Derive a production-quality transparent sprite atlas from its industrial style, NOT a new scene or concept poster. Match the exact fine weathered painted-metal texture, crisp 2D side-view, dark navy I-beams, bright clean top edges, thin corrugations, restrained small stencil labels in this reference. The atlas is 1536 x 1024, exactly 3 columns and 2 rows of equal 512 x 512 cells, no visible grid. Each cell has one separate isolated object with generous transparent margin, no shadows outside silhouette, no background, no people, no headings. Top-left cell: BLUE corrugated shipping container, broad rectangular side facing viewer, 400 wide x 240 high centered at (256,256), small 'B-19' stencil near upper left, NO oversized logo, NO visible top or side face. Top-middle cell: RUST RED shipping container same dimensions centered at (768,256), small 'C-03' stencil. Top-right cell: OCHRE YELLOW hanging cargo same dimensions centered at (1280,256), small corner lifting lugs. Bottom-left cell: dark navy LOAD-BEARING PLATFORM FRONT BEAM, 432 wide x 96 high centered at (256,768), almost white 8px continuous top cap, dark thick steel fascia with subtle plate seams and 4 small bolts, squared vertical end plates. This is the solid foreground beam in reference A. Bottom-middle cell: vertical steel support tower 180 wide x 400 high centered at (768,768), two dark steel columns with TWO large X braces inside, rivet joints, rectangular footprint, exact straight-on side elevation, like supports under platforms in reference A. Bottom-right cell: dark navy CRANE CROSSBEAM 448 wide x 128 high centered at (1280,768), robust box girder with riveted seams, clean top cap and one small safety-yellow end marker, small 'SWL 40T' stencil. Unified restrained detailed pixel-art style at the reference quality, straight horizontal and vertical silhouettes. All objects opaque inside their solid silhouette, holes between support X braces transparent. Every object isolated fully within its cell. No fake checkerboard.
```
