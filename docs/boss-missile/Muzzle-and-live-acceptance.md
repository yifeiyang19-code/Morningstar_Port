# 集束飞弹：原机体炮口与实机验收

2026-10-04 技能核心修正；原机体造型与已确认预警保持。本项不是用户视觉通过。

飞弹和出膛闪光使用 `FullPortArsenal.MISSILE_MUZZLE` / `missileMuzzle(boss, index)`，从实际精灵注册原点、镜像、缩放和后坐位置映射原素材像素。旧的碰撞体中心加瞄准方向偏移不再用作发射点。

| 素材 | 发射帧 | 端口（原图像素中心） |
|---|---:|---|
| `assets/images/boss/blue_attack.png` / `boss_attack`，每帧 96×96 | 5 | `(66.5,48.5)`、`(65.5,50.5)` |

这两个像素在原帧中均为不透明青色 `(61,171,234,255)`，位于手臂炮口上下唇。实际动画为 6 帧、10 fps，正常 1100ms 起射时已停在第 5 帧；实机检查逐发验证纹理和帧，后续更换动画必须一起重核数据，不能重新使用任意瞄准角偏移。

保持 16 发、4×4 齐射、组内 50ms / 组间 200ms、200ms 无制导和 120ms 收束、每发 60 / 共用 480 上限。`muzzleReach` 仍只参与已有扇形展开距离计算，不决定出膛位置。

运行：

```text
node tools/check_full_port_missile_muzzle.mjs
node tools/check_full_port_arsenal.mjs
node tools/acceptance_missile_salvo.cjs
```

实机脚本使用正式 FullPortScene 和 Phaser 3.80.1 本机缓存，记录 1920×1080 WebM、截图、trace 和逐帧日志到 `artifacts/acceptance/missile-salvo/<UTC>/`。它先按共享 `tmp/handoff/mail/browser.lock` 协议获取浏览器；只释放自身 nonce 的锁。

默认结束即释放。组内串行验收可明确传 `--hold-browser-lock`，关闭浏览器后把完整锁文本和 nonce 写入 result，由 root 在全部浏览器关闭后核对并释放。失败重跑可明确传 `--reuse-browser-lock=<nonce>`，只接受匹配的 boss-core 窗口；这两个参数不绕过其他 owner 的有效锁。

测试初始玩家/Boss 放在现有东地下平地，隔离后续 AI 选招，调用原飞弹施放；随后真实 D 移动、F 格挡、M 暂停/恢复、R 重试。无生命值、伤害、冷却、世界钟或弹道改写；这是指定招式 fixture，不是从出生点通行或自由战斗验收。左右各一轮逐发核对原机体炮口、闪光、时间轴和共用伤害上限；实际素材与主场景几何使用启动时快照及 SHA256 留证。

## 本轮实机结果

`tools/acceptance_missile_salvo.cjs`：7/7 PASS，浏览器错误 0。证据为 `artifacts/acceptance/missile-salvo/2026-10-04T08-56-06-007Z/result.json`（原 WebM、trace、截图和源码 SHA256 同目录）。

| 检查 | 实际结果 |
|---|---|
| D 移动 / 监视窗口 | 玩家实际移动，方框跟随，`invader targeted` 保持 |
| M 暂停 / 恢复 | 世界钟、准星、扫描线和技能年龄冻结；界面钟继续 |
| 左右两轮炮口 | 32 发均为原 `boss_attack` 第 5 帧，端口交替；弹体和闪光与实际原点、镜像、后坐一致 |
| 原齐射节奏 | 每轮 16 发、4×4，组内 50ms / 组间 200ms；正常 1100ms 起射 |
| F 格挡 | 实际格挡成功 1 次，未取消整套飞弹 |
| 原伤害上限 | 两轮均记录 8 次真实 60 伤害，合计各 480；其余接触不超额 |
| 收招 / R 重试 | 自然收招后烟光清空，真实 R 后无遗留发射效果 |

首轮 `2026-10-04T08-52-03-531Z` 的 R 阶段 FAIL 保留：测试读取已销毁的场景时钟，已在测试入口加生命周期空值等待；生产代码没有为通过测试做改写，原 R 清理断言保留。

正式短片 `[salvo-v2-live.mp4](salvo-v2-live.mp4)`：本轮真实左右齐射片段，11.48 秒、1920×1080、25fps、H.264 High 4.1/yuv420p/faststart，2,959,265 字节。已完整解码检查。剪去加载等待，保留预警与原播放速度；第一轮包含真实 M 暂停/恢复。Playwright 录像无音轨，不能作为音效听感验收。`salvo-launch-live.png` / `salvo-fire-live.png` 为同轮实机帧；三项媒体的 Git LFS 属性已核对，由 root 提交。

边界：只证明原招式在上述平地 fixture 的输入、镜像几何、伤害和清理；不代表自然战斗选招、全图通行、整招视觉或自由战斗平衡获得用户通过。
