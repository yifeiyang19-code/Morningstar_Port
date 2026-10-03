# 幻影突袭 / 威吓突进：蓝色悬浮关键姿势

状态：已实现待验收（2026-10-03）。用户撤回“全部重画”，并否决2a54b54的重绘机体；当前只交原部件摆出的蓝色A0、B、D，等待用户判断。只修改本包，不改游戏代码、不合并main。

采用已通过的blue/kit和rail-tether原像素部件、关节注册与悬浮尺度。原头甲、闭合胸甲、背包、炮臂和腿甲保持原形状、大小、配色与材质像素；不重新绘机体，不整体旋转或拉伸。炮臂使用原weapon，未换成双掌造型。零件角度使用Scale2x三次放大8倍的RotSprite流程；只在关节处叠加既有遮挡补片，并按明确坐标清掉原遮挡切口旋转后形成的孤立黑描边。原部件文件逐个SHA256与已通过套件一致，原位重组待机RGBA差异0。

## 三张关键姿势

- A0：上身后收6度，比磁轨稳悬停降低4原像素；脚底离统一地面线9原像素。推进器点火、亮起和短喷焰由独立特效层处理。
- B：上身前倾23度，双腿向后收拢，原炮臂向左后摆，方形炮口露出机体和腿的外侧；另一肩在前。喷流向左后方176.6度，特效层拉长喷焰，机体本身不变形。
- D：上身后仰14度、双腿前伸，原推进器部件转向，喷流向右前下方46.6度，供独立短反喷对位。当前D选空中制动峰值；落地屈膝是后续收势中间帧，未提前制作。

我做的假设：反喷通过原推进器在现有关节处转向表达，不新增另一种喷口或改造壳体；仅在确认图标出方向。本包不制作喷焰、拖影、残影、速度线或擦痕，它们全部属于特效层。

## 对照与喷口

source/keyposes-review.png为一张1920×1080姿势确认图，不是实机截图。每姿势旁边都放原blue_idle第0帧：大图统一原像素×3，下方原待机、新姿势和纯黑剪影统一原像素×2。×2来自scale25/6与镜头0.48，不按包围盒调整大小；三列同地面线、朝右。确认图紫色箭头只标喷口/喷流方向，不烘焙进运行时贴图。单独纯黑剪影见source/blue-a0-silhouette.png、blue-dash-silhouette.png、blue-brake-silhouette.png。

运行时blue-keys.png为576×192：0=A0、1=B、2=D。每帧192×192、pivot(96,128)、scale25/6、binary alpha、normal、mirrorX=true。悬浮contacts=[]，保留原脚底注册点。blue-idle-reference.png是原待机整数平移到同一注册框，不改任何可见像素。

manifest.frameData逐帧给thruster-main、muzzle的位置；manifest.review.thrusterAlignment指向source/thruster-sockets.json，逐帧给喷流角度、单位向量和效果状态。所有坐标为素材原像素，0度朝右、顺时针为正。worldSocket=registration+(facing*(socket.x-96),socket.y-128)*25/6；向左翻转时喷口也翻转，方向变为(180-angle)%360。喷流方向不是机体整体朝向，禁止拿它旋转整台Boss。

source/keypose-rig.json记录实际关节和姿势；rig/blue/rig.json记录原部件哈希、方法和逐像素清理坐标；source/keypose-checks.json记录待机重组、关节长度、色板、alpha、悬浮地面边界和剪影检查。检查通过不代表用户视觉通过，必须以与旁边原待机的造型一致性判断。

## 后续与历史

等蓝色A0/B/D确认后，再用各自原套件做紫/绿和其余关键姿势，最后按用户确认流程补中间帧和任意方向帧；不再制作身体变形拖影帧。D之后落地屈膝，实际落地、位移和招式时钟仍由核心控制。

旧全套、重绘PNG数据与历史部件保留，但不在当前manifest的运行时帧清单中；此前build-keyposes.py和redraw-blue-keyposes.py已禁用，避免覆盖原件稿。当前制作入口tools/build-hover-keyposes.py。源PNG按.gitattributes走LFS，小运行时PNG保持普通Git。
