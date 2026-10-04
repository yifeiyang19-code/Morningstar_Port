# Cargo → 左塔入口 → 1F：边界与跳跃净空核对

2026-09-28 · **右上小平台删除与当前一屏实机美术：用户已通过**。用户最新回复“这次美术 pass”，并允许以当前实机图制作同镜头、同尺度的材质与明暗概念。当前通道、边界、箱堆与地下接缝锁定；授权范围仅为本屏概念，暂不推广或接入游戏。

## 同镜头材质与明暗概念 · 已实现待验收

2026-09-28。下图是以实机为底编辑的**生成概念图，不是新实机截图**。取景保持为1920×1080、世界范围 `[960,4500,4000,2250]`、中心 `(2960,5625)`、镜头0.48。正式地图代码、碰撞和素材引用均未修改。

- 承重平台和坡面边缘更清楚，梁体增加钢板厚度、凹槽与角件的材质区别。
- 箱体保留原位置与比例方向，重点整理波纹板、角件和框架；背景墙使用更安静的大面，避免靠新增道具增加精度。
- 左塔与Cargo使用各256色的候选色板，包含单独保留的暖灯与绿色互动色；见 `assets/palettes/west-tower-concept.png`、`cargo-concept.png`。色板尚待用户确认，不参与运行时加载。
- 玩家与蓝色机体来自已通过实机图的像素提取，回贴在原坐标；没有采用生成模型重画的角色。回贴像素与原图逐像素相等。

**镜头概念：**

![同镜头环境概念](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-material-concept.png)

**已通过的实机底图（未更改）：**

![实机底图](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-first-floor-live.png)

**实机底图的Rec.709灰度：**

![实机灰度](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-first-floor-grayscale.png)

**概念的Rec.709灰度：**

![概念灰度](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-material-concept-grayscale.png)

**原尺度局部对比，左实机、右概念：**

![货箱与承重梁细节](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-material-detail-comparison.png)

### 检查与尚存差距

- 输出与实机均为1920×1080，使用相同完整取景；未裁掉或添加可玩区域。两条同向坡道、大开口、左塔边界、已删除平台的空位和地下接缝已逐图检查。
- 生成工具原始输出1672×941，已离线最近邻重采样到原画布并做无抖动的区域色板量化。这是概念整理，不是按25/12缩放接入的模块终稿。
- 生成图并非几何描摹：梁的局部厚度、箱角和表面边缘存在数像素偏差，细小文字也有生成误差。正式制作必须回到已锁定的原始坐标、字符和轮廓，不能照生成图反推碰撞或以其覆盖原布局。
- 钢梁/坡面部分高光偏亮，红色箱体偏暗，尚不能认定达到2.8的分层中间调规格。局部矩形抽样为塔墙18%、黄箱33.6%、红箱19.2%、梁面34.2%；顶沿抽样包含高光，达到96.6%。这些不是分层掩膜验收，也不能证明“箱层=平台层72%”。
- 本轮只制作概念，没有修改游戏；未重新执行玩法或全图通行测试。前述实机路线记录仍为原验收证据。
- 生成/离线处理信息、底图SHA256、候选色板与原像素回贴计数记录于 `cargo-west-slice/Cargo-west-material-concept.json`。

下一步：用户确认本屏概念方向后，拆出材质模块清单、尺寸与状态，再进入实机拼装。概念尚未用户通过，暂不推广。

<details>
<summary>最终生成提示词与方式（本轮为纯设计阶段）</summary>

方式：内置 image_gen，参考图编辑。图1为已通过实机，图2为首轮材质参考；最终仅选用环境输出，角色以原图像素回贴。

```text
Use case: precise-object-edit.
Image 1 is the absolute edit target/layout, Image 2 is a MATERIAL AND LIGHTING reference only. Produce an environmental concept OVERPAINT directly over Image 1, on a 1920x1080 output canvas, without zooming, recropping, moving or resizing any object. Exact same scene, exact same geometry and negative spaces, no perspective. Apply the clearer silver walking rims and refined metal plates seen in Image 2 to the structures in Image 1, but use SHARP, DELIBERATELY PIXELLED game art, not the soft 3D-looking illustration of Image 2. Every tiny edge should be a controlled crisp pixel cluster, confident dark outline, no soft-focus shading on metal. Cool blue-gray walls, ochre cargo, muted red cargo, small amber existing lamps.

This is a corrective pass with two priorities:
(1) Keep all environment outlines and pixels of traversal geometry registered to Image 1. Ground at y851, left 1F y517, 2F y178; ramps from (67,851) to (739,513) and (67,513) to (739,175). Preserve both upper floor openings x346–739. Tower outer pier x1017–1067. Cargo all crates and platforms same exact coordinates as Image1. Do not resize crates. No new shelves, rails, doors, ladders, pipes, supports, hanging platforms or decorative objects. Keep the removed areas empty and basement seam closed.
(2) In THIS environment-only output remove only the tiny human player at x592–611,y821–851 and blue robot at x1386–1459,y659–734, leaving their background clean. Their EXACT original pixels will be composited back separately; absolutely do not invent, redesign or redraw any character. Leave switches and fixtures unchanged. Preserve floor labels and switch text from original.

Material refinement within existing silhouettes: visible clean rivet seating, deliberate layered flanges and gusset plate shading, orderly corrugations and corner castings, subtle directional wear. No granular all-over texture/noise. Background walls lower-contrast quiet planes; crate and secondary frame midtones behind the continuous brighter walking edges. Existing beam FRONT FACES need readable midtone body, not black bars with a white line only. Preserve small specular upper-left highlights. Crates are roughly 28 percent darker than the bearing platform bodies. Main tower rear walls quieter than foreground. Cargo open area even darker, preserves clear tower boundary. Amber lamps have very restrained local glow, no large bloom. Warm lamps and cool metal remain coordinated.

Only one 1920x1080 full-frame landscape concept. No comparison layout, labels, border or watermark. Don't make anything bigger or add more things to make it more detailed.
```

</details>

## 11:55 标注对应的本次修改

- 删除两段叠加静态平台：Cargo shuttle stop（4420,4864,360,40）、Cargo transfer ledge（4520,4864,360,64），对应栏杆与碰撞一起消失。
- 保留其上方 Cargo 承重货架、箱子、往返移动平台本体和两端控制。只移除场景实例，不删除原素材。
- `check_cargo_west_slice` 和 `check_full_port` 通过，现有静态碰撞面 187。附加断言检查这两段平台在图像和碰撞中均不存在，上方承重平台与既有移动机关仍在。
- 浏览器从 Cargo 地面检查起点出发，真实 A/D、二段跳连续完成 11 段至吊机横梁，包括移除位置上方的货架。只在检查开始放置起点，其后没有传送；不是全图通行证明。记录为本目录 `Cargo-natural-climb.json` 与 `Cargo-natural-climb.webm`。
- 当前实机图和灰度图已更新；下方 31 点记录属于此前结构确认时的证据，本轮没有把它冒充重新执行的结果。

![本次删除前](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-before-upper-platform-removal.png)

## 改了什么

- 删除 x=3240、y=5568、宽 390 的连接小平台，同时移除碰撞。
- 西地下原墙面向上延伸 104 世界单位至 G 地板后方，隐藏素材顶端留白并填满接缝；沿用原墙体 PNG、同一缩放，不新增碰撞或改变地下机关。

- 左塔与 Cargo 的分界保持 x=3232。移除重复内柱和跨区装饰门架，保留一条贯穿塔身的后侧外沿立柱；不增加阻挡出入口的碰撞墙。
- 左塔 G/1F 的内墙连续收口到外沿，入口处 Cargo 背板减弱，使封闭塔内与开放货架的轮廓不同。
- 本屏 Cargo 上层支柱在遇到真实下层承重平台时结束；下层货架用自己的支腿落地，不再同一根柱子穿越多层箱堆。其他 Cargo 区段未推广。
- 两条通道仍从左下向右上连接 G↔1F↔2F。坡顶 x=2700 调为 2500；左楼板端头 x=2348 后退到 1680，开口宽 820。楼板厚度与碰撞同步，端头下方留出完整单跳包络。
- 原有 PNG 梁、墙板、灯具和坡道素材保留；装饰门架和重复立柱只移除实例，原素材未删除。没有用代码画线制作新美术。

## 我做的假设

左塔“范围”先靠外沿轮廓和内外背景区别表达，不加封死 G/1F 出口的新墙。连续外柱因需要对齐塔身，沿整个塔高统一位置；其余楼层路线不变。货箱的位置、尺寸、机关和玩家运动数值不变；只删除用户圈出的连接小平台。

沿通道上下楼只需 A/D；横跨加宽的楼梯口需要二段跳。本屏结构已按用户两项收尾条件完成并锁定。

## 日常验收

按重新拆分后的 AGENTS.md 0.3 执行日常验收。正式 FullPortScene，从正常出生点启动“连续核对：Cargo—左塔首层”，输入只有 A/D、正常跳跃缓冲和单次 S，由实际物理结算，没有传送、Dash 或 Blink。

**31/31 点完成，62.36 秒：**

1. A/D 从 G 沿通道上 1F、原路返回；从 1F 上 2F、原路返回。
2. 两层分别在新楼板端头下方、原红圈位置原地单跳：四次各升高 251.25 世界单位，水平方向保持不动，未发生顶头碰撞。逐帧玩家身体矩形与真实楼板比对也无穿入。
3. 地面进入 Cargo→单箱→双层箱堆→单箱→越过已拆小平台的位置，二段跳直接接入 1F（实际落点 3153.67, 5568）；从 1F 向右走出落回单箱（3736.33, 6016），然后再次二段跳回 1F。
4. 二段跳从右向左跨过楼梯口；回程从左向右跨过；单次 S 离开坡面，回到正常出生点。
5. 初末箱体位置与生命一致，G/A/B 关闭、炮台未供电、无破坏。吊爪正常摆动，因此它们的瞬时坐标不同。

相关检查通过：`check_cargo_west_slice`（包含完整单跳净空、单一塔边界、货架承载关系、连接台图像与碰撞一同删除、地下背景覆盖）、`check_ramp_traversal`（56 坡道、336 次双向模拟）、`check_full_port`、`check_full_port_lifts`、`check_full_port_pursuit`。脚本不替代上述实机路线。

## 同机位实机对照

画布 1920×1080，缩放 0.48，范围 `[960,4500,4000,2250]`，中心 `(2960,5625)`。截图冻结物理与动画，隐藏 UI；状态记录由 FullPortCapture 输出。

本轮修改前，对应用户标注图的未圈画原始实机：

![修改前](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-before-final-cleanup.png)

本轮修改后：

![修改后](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-first-floor-live.png)

同图 Rec.709 灰度检查：

![灰度检查](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-first-floor-grayscale.png)

- [实际连续跑动录像（1920×1080，约 62 秒，已播放）](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-continuous-route.webm)
- [检查点与逐帧输入](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/Cargo-west-continuous-route.json)
- [机位、设施状态与冻结记录](C:/Morningstar_Port/docs/map-rework/cargo-west-slice/MorningstarPort-full-capture.json)

## 未完成与下一步

- 当前实机已获用户通过，后续概念是独立美术目标，不代表已经接入游戏或通过新的亮度规格验收。
- 更高楼层尚未推广新通道。Cargo 窄缝问题仍见 implementation-gaps 第 18 项，本轮走箱顶。
- 全图多状态连续通行仍未完成。本目录 `full/`、`fixed/` 与 B1 孤立坡道截图为上一轮历史记录，不代表本轮新几何；本次日常验收仅重新导出改动区域。

下一步：同镜头材质与明暗概念已交付，等待本屏方向确认；通过后再拆分模块，不扩大修改范围。
