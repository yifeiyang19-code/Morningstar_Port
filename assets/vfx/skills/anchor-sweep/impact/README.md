# 锚链横扫命中素材（2026-09-30，已实现待验收）

本子包只含货箱击飞火花/尘爆及锚端点接地冲击波/裂纹。复用已有稿；尚未获得本轮用户视觉确认，authorizedForCoreIntegration=false，核心可准备接入模块但不能启用。用户已确认的机体/锚链整段和旋转预警不属于此包，不改动它们。

| 素材 | 来源 / 原提交 | 帧数、画框、固定pivot | 寿命 |
|---|---|---|---|
| crate-impact-sparks | 改造：机体火花参考经imagegen扩大，09c36bd | 8帧，24×24，(12,24) | 8×30ms=240ms |
| crate-impact-dust | 改造：机体尘爆参考经imagegen扩大，09c36bd | 8帧，192×96，(96,80) | 8×60ms=480ms |
| ground-impact | 新做：以机体尘土为参考的横向冲击+碎石，68ce06f | 8帧，192×96，(96,80) | 8×60ms=480ms |
| ground-crack | 新做：以机体/金属为参考的裂纹，68ce06f | 1张，192×48，(96,12) | 8000ms保持+1000ms淡出 |

正式PNG与原draft文件逐字节一致。火花沿用RGB255,189,91；尘爆/冲击沿用RGB133,128,130及分级alpha；裂纹取metal暗五色。锁定25/12，在正式0.48镜头下1素材像素=1画布像素。不运行时放大或拉伸，所有表≤2048。原始参考编辑输出存source；原机体图快照保留在父包source/v2-reference，可供制作核对，运行时只加载本manifest局部PNG和色板。

anchor-cargo-launch {castId,x,y,vx,vy}：x/y为击飞瞬间货箱中心。每箱1尘爆+3火花，火花局部偏移(-28,-5)、(0,0)、(28,-8)画布px；按vx符号镜像偏移及贴图，保持爆点固定，不追着飞行箱走。12箱组合峰值48个瞬态动画实例，无额外粒子发射器；另留2个名额给锚落地冲击/裂纹，总示例峰值50。预算只限制美术对象，不能阻止真实货箱击飞。

anchor-endpoint {castId,x,y,grounded}：仅grounded=true且有真实水平承载顶面接触时，播放1冲击波并留下1裂纹。当前grounded判定可能来自地形rect内部，核心须提供groundContact或等效接地点校正，不能把裂纹贴到侧壁/空气；贴花按真实支撑剪影裁切。此次不需要货箱实际落地事件，不把锚接地冲击当成每个货箱落地效果。

图层从下到上：裂纹→预警/描边→锚链→火花/尘爆→白闪，尘雾不得遮住已通过的预警。使用战斗时钟，战斗暂停冻结。complete清理动作与瞬态，但裂纹单独活满8+1秒；cancel、R、退出战斗、支撑被破坏立即清理对应贴花。裂纹动画100ms是静态贴图占位，不决定贴花寿命；由核心按integration.json管理。

四项正式尺度离线预览在父包draft：cargo-launch-sparks.gif、cargo-launch-dust.gif、anchor-ground-shockwave.gif、anchor-ground-crack.gif，每项另有-quarter-speed.gif。普通前三项2.22秒；裂纹9.82秒含完整8秒保持。均1920×1080/.48换算，正常/慢放逐帧同图且时长严格4倍；不是实机验收。预览箱移动仅为事件时刻示意。接地预览用项目既有steel-atlas的beam做等比离线尺度参照，便于完整显示裂纹；不修改正式地图几何。

已核验：原PNG字节不变、8/8/8/1完整非空帧、限定色板、RGBA、尺寸、注册点、frameData和GIF时长。用户确认后再记录批准日期与接入授权，由核心实际接入、核对接地点/尘雾遮挡/性能及生命周期。不合main。

接入授权门按核心接口：manifest.status必须为user-approved，且manifest.authorization必须明确为“已授权交给核心接入”；本稿authorization=false，不通过该门。core将补groundContact:{x,y,surfaceRef}，surfaceRef为arena.allRects稳定引用，用于实际接地点注册、贴花裁切及承载面消失时清理。
