# 锚链强制破防独立特效包（用户已通过，2026-09-29）

独立入口：`src/Systems/vfx/AnchorGuardBreakVfx.js`。只依赖 Phaser / FullPortScene 现有对象与本目录的三个运行时素材，不依赖 BossVfx 或清道夫。由 boss-core 在 preload 调用 `AnchorGuardBreakVfx.preload(this)`，在 encounter/player/panel 建立后调用 `this.anchorGuardBreakVfx = new AnchorGuardBreakVfx(this)`。

监听 `anchor-guard-break`：castId、x/y、direction。不得在普通受击事件调用。每个 castId 去重；碰撞点六帧盾碎（300ms），断裂声一次；空中最多20个尘迹；观察到腾空后真实接地才扬尘一次（两侧叠加）。跟踪超时5秒，不伪造落地。只写自己的图像与音效，不重复伤害、击飞、格挡失败或操作锁。

可读接口：metrics {breaks,landings,sounds}、effects 数组（kind/sprite/at/life）；数组只包含仍存活的效果。每个破防 burst 为6帧72×72，烟尘8帧64×64，统一缩放25/12，对应正式镜头一素材像素=一画布像素。总上限40。按 encounter.clock 更新，M暂停不推进帧或寿命；巡览/结束清场，时间回退清空去重，shutdown卸载监听及声音。整条 flight 只在看到腾空且随后实际落地时结算 landings；落地尘不额外播放破裂声。

来源：
- shield-break.png：新做。内置 imagegen 以现有 assets/images/effects/blast.png 为参考编辑；离线固定裁格缩为72px、阈值透明、量化至6色。不是代码画线，也不是实机截图。
- dust.png：已购改造。CraftPix Smoke Effects / PNG/Circle_smoke 的既有8帧，等比缩为64px；本目录独立拷贝，不依赖飞弹目录。source/dust-original.png 保留加工源。
- metal-break.wav：已有素材改造。assets/audio/tree_barrier_break_clean.wav，保留原破裂声、尾部60ms淡出；0.8秒，无新增付费或下载。本次原音实机已获用户确认。

独立包只覆盖任务书 B3 的破防行与 B4 护盾破碎，不包含锚链建模/普通直击冲击/100ms顿帧。普通直击的共用冲击应在完整锚链特效中实现，防止重复停顿。

验证：node tools/check_anchor_guard_break_vfx.mjs，覆盖事件去重、暂停、初始地面旧标记、实际落地只一次、飞行超时、对象上限、重试和关闭清理；PNG帧数/非空/固定像素格与色板已检查。实机F联调、暂停/R和视觉截图由 boss-core 接入后验证，脚本通过不等于视觉通过。

生成提示词摘要：以 blast 动画为参考，单行6格透明像素护盾；裂缝→五片向外飞散→蓝色碎屑；白/青白/钢蓝/深蓝限定色，无角色/文字/模糊。使用内置工具，非 CLI。原始生成图保存在 source/shield-generated.png。

（2026-09-29 用户确认）用户观看boss-core正常速度原音与0.25倍局部慢放后回复“允许通过”。确认范围为本包破盾、破裂声、抛飞尘迹及落地扬尘，不包含完整锚链重置。
