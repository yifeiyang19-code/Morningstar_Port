# 总控台面板素材候选

2026-10-04，已实现待验收。002仅授权提前制作，当前250×108为尺寸候选，正式/动态批准false；technical/runtimePreviewAuthorized=false，offlinePreviewOnly=true只指离线素材合成，未授权UI实机接入。没有改UI代码、引擎、真实布局或main。

共用frame/idle/pressed/disabled/busy，六键标记改造既有炮台、磁场清晰环（仅UI标记）、启动/保险按钮、能源halo和玩家原帧；所有UI素材1:1画布像素，scale1/1，不套世界25/12。蓝钢框来自内置image_gen参考编辑现有发动机按钮，随后等比离线缩图、既有边条裁切重复、统一限定色板和硬边alpha；未用代码画美术线/形状。按下通过既有内边条变暗表现凹陷，busy有三帧既有琥珀灯像素移动，非功能发动。六键标记及新用法均待用户确认，不冒充原素材使用范围已通过。

文字、能耗、设备与实际状态全部由UI动态管理。PORT POWER沿当前三路5/路共15；第四稳定路不启用。EMP精细合同仍为往返条；本包仅交功能图标，hold/drag展开槽未定，未提前制作或注册其纹理。早期条/指针样例仅留source归档。

registration.json列原逻辑槽249.6×108、六键浮点位置、原生候选尺寸、pivot、安全区、来源和缺失交接。每键top-left pivot0,0；标记56×56 pivot28,28，对齐局部201,54。022 DATA已收：safe区x20..229/y20..88，2px边框，标记173,26,56,56位于其内；文字位置保持19.2/19.2与19.2/53.76。250与249.6的0.4px差仅裁切或等比处理，真实槽不变。外围panel-frame基于已有bezel条/角重复，中心全透明，不拉伸，也不覆盖真正主屏/ROOM。

离线证据在本地artifacts/1010/console-panel：console-panel-static.png、同帧Rec709灰度、正常与0.25状态GIF、checks.json。以console-ui真实frame-defense-default.png为底，PNG主屏/ROOM逐像素差异0；GIF使用同一固定色板，只演示框材质，原PENDING文字保持。主屏实时内容不能由生成图替代，此素材合成不是新实机。

来源原图全部本包source，工具tools/package_console_panel.py只做现有位图处理与素材合成。16表26帧，5段状态动画；粒子发射器0。未来事件采用console-key-begin/progress/fire/reject等实际UI/核心状态，不能让本预览时间轴发技能、扣电或改变两套时钟。精细操作展开槽、色板及观感确认、E阶段素材注册和正式接入尚缺。现有槽与安全区数据已收，未改UI布局。

EMP图标改造已有磁场波纹第4帧，固定环形UI标记且映射青白；不调用磁力玩法，hold仍为往返条。GATE沿用现有能源halo形状并离散提亮。两者新用途和观感待用户。

已收到console-ui 022尺寸DATA（2026-10-04 10:07UTC），sourceSlotDataReceived=true仅指数据收讫，不代表用户美术通过。主屏/ROOM孔位保持透明，真正相机由UI实时渲染。hold/drag展开槽尚未定，本轮不制作其功能；正式加载留E阶段。
