# Cargo 素材筛选：已购包核对

更新：第一版拼装样板已被用户拒绝。第二版采用按确认图补做的箱体与钢结构分件；当前资产、构图修改和检查范围见 `Cargo-structure-v2.md`。下方“实素材样板 01”保留为历史记录，不代表当前版本或已通过的美术标准。

核对日期：2026-09-26。购买邮件列出 CraftPix 10-Year Anniversary Game Assets Bundle 的 775 个素材包。公开商品目录见 `CraftPix-owned-catalog.json`；目录不保存邮件正文、购买密钥或私人下载链接。

## 已确认的结构标准

- 承重平台为最前层，前沿连续、清楚；支撑与箱体在交接处被平台前沿遮住。
- 货箱和吊机结构为第二层；货箱顶面和平台顶面均可站立。
- 保留概念图第三版的人物比例。向上主要靠货箱之间跳跃；不在箱堆上铺梯子。
- 货箱必须独立于支撑平台，供推移、破坏、坠落和受击状态使用；不能烘焙成一张背景图。

## 首选组合

| 素材 | 获取/核验 | 用途与处理 |
|---|---|---|
| [Free Seaport Tileset](https://free-game-assets.itch.io/free-seaport-tileset-3232-pixel-art-for-platformer) | 独立免费包；已下载并检查 ZIP。30 张货箱 PNG，吊机分件、钢缆与动画，3 个 PSD。不是在这封已购目录中确认的条目。 | 第二层货箱与吊机。普通箱多为 48px 高，宽度不同；按已确认人物比例拼接箱体，统一冷色与明暗。保留完整、凹损、开门图，但毁坏过程及落地残骸需补齐。 |
| [Bridge Constructor Tileset](https://free-game-assets.itch.io/bridge-constructor-tileset-pixel-art) | 已购 bundle 内；通过私人购买入口成功下载并检查 ZIP。含独立 32px 图块、完整图集、10 张示例、绳索分件、Palette.png、Bridges.psd。 | 第一层承重平台前沿和梁体；支撑架单独置后。优先选直梁、钢板、完整/断裂边缘。 |

## 已购补充候选（尚未下载、逐件核验）

以下用途是筛选方向，不能当作已接入或所有状态均已齐全。

- [Basement 2D Tileset](https://free-game-assets.itch.io/basement-tileset-pixel-art)：仓库内侧和下部结构候选。
- [Dump 2D Tileset](https://free-game-assets.itch.io/dump-2d-tileset-pixel-art)：废料和受损区域候选，少量使用以免再次堆满布景。
- [Doors and Portals](https://free-game-assets.itch.io/doors-and-portals-pixel-art-asset-pack)：工业门动画候选。
- [Energy Sources](https://free-game-assets.itch.io/energy-sources-for-cyberpunk-pixel-platformers)：吊机供电装置候选。
- [Sewerage Platformer Tileset](https://free-game-assets.itch.io/sewerage-platformer-tileset-pixel-art)：地下连接与排水设施候选，后续区域再检查。

## 本地文件

原始下载保留在用户 Downloads；检查副本放在 `tmp/cargo-asset-review`。独立样板使用的原始 PNG 和许可文本已复制到 `assets/images/rework/cargo-sample`；该目录 `manifest.json` 记录来源、尺寸与逐文件 SHA-256。未改动现有全图。完整解包记录见检查目录 `inventory.json`。

授权来源：[CraftPix File Licenses](https://craftpix.net/file-licenses/)，下载包内 license 文本也指向此页。

## 实素材样板 01

预览：`Cargo-material-sample.html`。3840 × 2304 的独立结构段，包含多层箱堆、前景承重梁、门式吊机与贯通落箱井。人物原素材可见高度约 64，普通货箱高 192。素材保留原图；运行时统一饱和度和明暗。

支持整体/近景、鼠标缩放拖动、A/D 移动、空格二段跳、玩家居中镜头、可站立顶边显示、落箱与复位。移动和跳跃数值读取当前 PlayerAbilityConfig。箱顶与平台顶都参与碰撞；吊箱落下会命中玩家或 Boss 示意体，落地后变成实体。

`node tools/verify_cargo_sample.mjs` 已验证入口至吊机的连续 12 段路线（包含两次必须使用二段跳的 384 高差）、各段落脚无嵌入、落箱碰撞与复位。结果见 `Cargo-material-checks.json`。浏览器另检查了页面载入、视角切换、跳跃响应及落箱按钮。

本段用于确认比例、材质与层级。Boss 为原模型的尺度/受击示意体；完整战斗 AI、推箱、箱体破坏尚未接入此独立样板。局部标准确认后再扩展全图。
