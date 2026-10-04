# 井道喷流：10/04整柱纹理播放交付

2026-10-04，状态：**已实现待验收**。8表43帧8动画：2表16帧为原柱身双遮罩合并改造，6表27帧为已批准的头、根汽、穿层汽及三态临时喷口直接使用。原skill.shaft-jet的22表116帧27动画、全部PNG及stretch:none记录保持不变。

## 本次专属伸展依据与授权

用户要求读并执行tmp/handoff/agent-orders-1004.md：boss-vfx第2项明确“柱身改成一张循环贴图拉伸到柱高并滚动纹理”，boss-vfx-fx第1项要求“直接出动画和实机录像”。这是本次柱身Y方向的专属例外，遵循assets/vfx/README.md第2节关于任务书明确允许stretch轴的规定；头、根、穿层、临时口的stretch仍为none，不推广至其他素材。

本新播放交付**仅允许核心自有分支临时联调和录制**。column-contract.json的authorizedForCoreIntegration=true明确受authorizationScope=temporary-core-branch-preview-only限制，用于核心已准备的ShaftJetColumnGeometry数据适配器；不表示用户已通过新动态、正式打包或main合并。manifest正式授权false，dynamicVisualApproved=false，runtimePreviewAuthorized=true；观感仍由用户确认。没有启用“只保留单层蒸汽”的保底版：本表包含原白芯和外汽两层美术，仅按本轮指令烘焙为一个RGBA载体。

## 表与注册点

| ID | 来源 | 帧数 | 单帧 / pivot | stretch |
|---|---|---:|---|---|
| eruption-column-loop | 改造：原outer/core-pulse互斥遮罩合并 | 8 | 120×384 / 60,192 | y（仅本轮例外） |
| eruption-column-fade | 改造：原outer/core-fade互斥遮罩合并 | 8 | 120×384 / 60,192 | y（仅本轮例外） |
| eruption-head-loop | 直接使用原批准PNG/元数据 | 8 | 180×96 / 90,6 | none |
| eruption-root-vapor-loop | 直接使用原批准PNG/元数据 | 8 | 336×144 / 168,120 | none |
| eruption-floor-vapor-loop | 直接使用原批准PNG/元数据 | 8 | 336×144 / 168,72 | none |
| generated-nozzle-warning-static | 直接使用原批准PNG/元数据 | 1 | 96×48 / 48,32 | none |
| generated-nozzle-static | 直接使用原批准PNG/元数据 | 1 | 96×48 / 48,32 | none |
| generated-nozzle-cool-static | 直接使用原批准PNG/元数据 | 1 | 96×48 / 48,32 | none |

互斥遮罩的合并不混合/插值RGB或alpha、不移动像素、不新画形状；两表与原分层合成RGBA逐像素差异0。16帧首末行完全一致，保持原色板和离散alpha。pulse每帧70ms，全柱同步；fade每帧50ms，末帧透明作为visual clear，不计作缺帧。native部件字节、pivot/frameData和duration完全一致。source保留原4张柱纹理与原manifest快照，source/**走LFS。

## 明确连接数据

所有坐标都是素材源像素、原点单帧左上角。S=25/12，X向右/Y向下。

- 头：pivot/front=(90,6)，join/bodyStart=(90,60)。头top=frontY−6S；真实可见柱身起点frontY+54S。最终整柱载体的top=topY+54S。
- 根汽：pivot/outlet=(168,120)，新join明确取同一点。根汽top=bottomY−120S；柱身bottom=bottomY，与根汽整体叠合。root前24源行是原生低alpha过渡，不能误将根汽顶边当硬拼接点。
- 头源行60–96与柱身重叠；头80–96逐档退，柱身前20行按0/64/128/192/240每4行出现。此20行过渡以**头的原生像素空间**计，不随柱身Y伸展放大。
- 穿层p168,72注册到每层真实floorY，只叠蒸汽；上层不创建金属格栅或喷口。
- 三口态p48,32和根汽出口同点；每柱只在起始楼板生成1个。旧固定格栅绑定停用，原历史PNG不删除。

事件bottomY必须为起始楼板顶面。核心旧事件floorY+40会让新口下沉40world≈19.2画布px；需使用boss-core的新对齐事件。素材不另建找地面或修改判定的逻辑。

## 单整柱UV

一张120×384循环纹理映射至最终body高度H=(bottomY−(topY+54S))，横向保持S，纵向H/384。仅frontY及镜头裁可见区，不按当前已喷出长度重拉，不在前沿、屏幕或楼板处重置UV。该方案明确一个纹理周期覆盖最终整柱，区别于原固定384源px周期的重复场。

正相位上行：v=mod((worldY−finalBodyTop)/H + 1550/384×worldAgeSeconds,1)，采样sourceY=v×384，最近邻。建议1550**源纹理px/s**，即4.036458333周期/s；伸展后的world速度为H×1550/384，不是原双层方案的固定3229.166667world/s。原两层分别410/1550的独立UV速度不再适用于本单载体；最终上流观感需动态确认。动画phase、UV、显隐和清理只读权威worldMs；M暂停冻结，不累积墙钟补时。

根/头/穿层循环仍是原80/70/80ms，普通normal混合。新body使用一张贴图对象，fade换表而非新建对象。粒子发射器0；每柱一个body、一个head、一个root、一个nozzle及每个已穿楼板一个floor-vapor。4柱×各6穿层时最多40视觉对象（不含独立已批准压力预警）。对象池、遮挡、帧率、cancel/R/shutdown归核心接入验收。

## 证据与未完成

本地artifacts/1010/shaft-column/包含三根不同高度的1920×1080/.48正常GIF和0.25倍速、同机位灰度与root/floor/middle三处3倍最近邻截图。背景使用未修补的旧实际录像帧，明显标注素材合成，不当新实机验收。53个解码帧逐字节一致、时长逐帧×4；原22表PNG/manifest保持。

工具tools/package_column.py仅合并已有位图；tools/preview_column.py只做离线素材合成，不加载游戏。尚缺：对齐bottomY/frontY新事件下的正式实机录像、暂停/取消清理与性能检查、用户新版单载体播放的动态视觉确认。未改游戏代码、未合并main。
