# 清道夫专属素材

状态：已实现待验收（2026-09-29，仅方向粗预览）。

本轮：`draft/main-lightning.gif`，3 秒、640×660；效果按画布像素 1:1 展示。不是实机画面。

来源：现有 `assets/images/effects/phase_lightning_3.png` 与 `assets/images/rework/pathbreaker_energy_frames_v2.png` 作为参考，经内置 imagegen 编辑、离线等比缩小、青白七色色板量化。原生成图保留在 source。没有用代码画线。

试用参数见 `vfx-description.json`。4×2 帧表，单帧 384×576，正式缩放只能用 25/12；白芯、青色主体、深蓝边缘拆为独立透明层，三层合成可还原总图。当前帧是粗动作序列，不能视为已达到最终 8–10 帧标准。

已知问题：前两帧已经接地，尚未形成任务书要求的 0.45 秒自上向下坠落；各帧落点需要再对齐，主雷柱顶部较弯曲。通过形状和色彩方向后再修节奏与落点。

未交：信号弹与螺旋烟迹、天空光带、余雷、电流铺开、平面/墙面/斜坡电面循环、雷击焦痕。逐项先出 GIF，方向通过后才做完整标准。

接入归特效核心。本提交不含游戏调用、伤害判定、Boss 动作或通用预警素材。已读取核心契约提交 1d4b921，并按格式提供 manifest.json；包状态 incomplete，当前仅供方向审阅。

统一契约：`1d4b921:assets/vfx/README.md`。原图位于 source/，色板位于 palettes/。manifest 已覆盖所有帧的可见 bounds；音效和未完成的连接点保持空，不虚构接入数据。未经用户方向确认，不应当作为正式素材发布。
稳定局部 ID：lightning-core / lightning-body / lightning-edge。共同建议注册点为原像素 (192,552)，逐帧命中点仍有小幅漂移待修，因此包保持 incomplete；禁止拉伸。search-beam / lock-beam / ground-marker / countdown / shadow / space-dim 本轮没有交付。

2026-09-29 调整：按用户要求纵向加长，单帧高度 384→576（+50%），宽度仍为 384。参考旧稿补绘纵向雷路，离线等比整理，未做非等比拉伸；3 秒播放时长、青白七色色板与三层局部 ID 保持。仅修改雷电，未改铁锚；仍为方向粗预览，未获通过。
