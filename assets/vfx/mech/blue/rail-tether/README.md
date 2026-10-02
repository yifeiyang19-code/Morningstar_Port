# 磁轨牵引：蓝色机体悬停动作

状态：用户已通过（2026-09-30确认：三张悬停关键姿势及当前完整素材动态）。锁定全程悬停、双臂吸附、逐发单臂锁定与推掌后坐、前方180度手臂/手腕方向适配及镜像掌心发射点、800ms稳定收招；原像素比例、10色色板、scale 25/6与pivot(96,128)保持。未经用户新确认不得改动；哈希锁定见approved-keys.json与approved-motion.json。已授权交给核心接入；本轮仅修改assets/vfx/mech/blue/rail-tether/，不改游戏代码、不合main。AGENTS.md中的全局确认规则由核心接入时同步。

## 素材与注册点
全部机体来自原blue_idle第0帧拆件及已使用的蓝色／锚链关节零件，无AI重画、无非等比缩放。胸口装甲和掌心护片以原像素平移开合；10色原色板保持。旋转采用离线RotSprite：Scale2x三次放大8倍，最近邻旋转并缩回、保留原色板；大角度均烘焙成方向帧。原套件待机重组逐像素差异0。

全部运行时帧192×192，固定pivot(96,128)、scale 25/6；0.48镜头下每原像素对应2×2画布像素。所有contacts=[]，双腿始终收起，全部帧的脚部都高于注册点。后坐为动画内4原像素后移、1原像素上移；短过冲最多6原像素后移，真实Boss悬停位置由技能核心控制。躯干、腿与后侧稳姿手在同一阶段不随瞄准方向旋转。

## 动作与时间
- hover-gather：8帧，800ms，悬停稳姿到双臂展开，末段保持已确认吸附姿势。
- lock-entry-01/02：每方向4帧、320ms，从双臂展开进入单臂锁定；完成后保持aim-lock，等真实事件。锁定总时长由核心决定。
- aim-lock / aim-fire：各37档静态方向姿势，每5度一张，-90度向上、0度向前、+90度向下。0度锁定／发射逐像素使用已确认原帧。
- fire-01..04：每方向8帧、视觉循环500ms；锁定停顿20 → 快速推掌20 → 发射峰值30 → 后坐40 → 回稳60/80/100 → 锁定保持150。发射前两帧可提前嵌入锁定末段；真正magnetic-fire直接使用该方向launchFrame和muzzle，不能等视觉标记才发射货箱。350ms间隔可以在最后150ms保持段提前进入下一发，不能改技能节奏。
- recover-01..04：每方向8帧、800ms，双臂收回、胸口／掌心护片关闭，回到稳定悬停。磁场消散交给技能特效包与核心叠加，机体表不烘焙磁场。

所有方向的每段动画位于同一张表，方向组分表；读取manifest.animations即可得到实际帧号和durationsMs。阶段结束、打断与切换以magnetic-gather / magnetic-lock / magnetic-fire / magnetic-end事件为准；素材不承担技能时钟、选箱、伤害或真实货箱运动。音效由技能素材／核心提供，本包audio=[]。

## 掌心与方向接口
manifest.frameData逐帧列出palm-near、palm-far、chest与muzzle；muzzle为近侧掌心别名，供发射闪光起点使用。方向、动作片段与launchFrame对应关系同时在source/directional-aim.json；角度选择为floor((clamp(angle,-90,90)+90)/5+0.5)，夹到0..36。每发可独立选方向；下一发锁定时可顺序选相邻5度aim-lock帧作转向。禁止以整台机体旋转代替手臂方向帧。

坐标均为帧左上角起算的素材原像素。世界发射点 = registration + (facing×(socket.x−96), socket.y−128)×25/6。面左同时横翻图片及socket，横翻像素边界坐标x'=192−x；身后目标通过换facing处理。registration是该动作pivot的世界位置，不能拿Boss碰撞体中心代替。真实货箱仍从其阵列槽位发射；本包掌心socket只用于机体发射表现，不重定位实际货箱。

## 预览与检查
source/full-motion.gif正常4.57秒，full-motion-quarter-speed.gif慢放18.28秒：800ms吸附、进入首个锁定，五发分别采用-60/-25/0/+35/+60度，最后800ms收招。source/direction-up/forward/down.gif各2.57秒，各有-quarter-speed.gif（10.28秒）；source/directions-review.png展示三方向及面左镜像。预览均1920×1080、机体显示2×2画布像素，为素材动作预览，尚未正式场景接入。货箱和磁场效果由技能素材与核心制作，未烘焙在这些GIF中。

825个运行时帧已检查：原色板、binary alpha、关节刚性、空地面接触、固定pivot、无裁边、每帧socket与左右镜像、尾格透明、动画索引与时长。37方向的同阶段躯干／腿／稳姿手一致；每帧离注册地面至少12原像素。四组正常／慢放GIF逐帧RGB一致，时长恰为4倍。已确认关键姿势与源元数据哈希不变。结果见source/motion-checks.json；完整素材动态用户已通过，正式场景接入与实机验收由核心完成。

制作工具在tools/：build-keyposes.py已有确认保护，禁止重写已通过姿势；rig.py只读本包零件；build-motion.py制作当前方向／中间帧；verify-assets.py进行上述检查。从项目根目录运行。完整素材动态已于2026-09-30通过；当前确认以full-motion.gif为依据，不代表用户已逐一实机检查37档方向。build-motion.py仅保留作制作溯源，已通过版本禁止重新导出覆盖。
