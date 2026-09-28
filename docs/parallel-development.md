# 并行开发准备（2026-09-28）

三个分支从 baseline + 自动验收基础设施提交创建，不包含本轮未提交的其他任务修改。每个 worktree 运行 `node tools/acceptance.cjs`，服务器使用独立随机端口。开始实现前先读 AGENTS.md、docs/design-spec.md 与 docs/implementation-gaps.md。

| 分支 | 范围 | 已知差异条目 |
| --- | --- | --- |
| cargo-fixes | 双向管道、15 秒释放、空吊爪可站、伤害先判地形阻挡、固定箱 | 2、3、4、5、8 |
| player-combat-balance | 玩家生命/伤害和 Parry 数值 | 14、17 |
| boss-missing-skills | 清道夫、穿刺强光及其他缺失技能；按设计逐项实现 | 12、13 |

这些是任务范围，不表示已经完成。不要在同一工作目录同时修改。Cargo 与 Boss 可能都修改 FullPortFacilities/Encounter，合并时需审查冲突并重新运行验收；不要直接覆盖整文件。当前主目录的未提交工作保留在原处，三个分支不会自动带入它们。

本次目标仅准备分支/worktree，未启动三个修复任务。worktree 的精确目录和基点见本轮交付报告。若需要重建，先 `git worktree list` 检查目录，再执行 `git worktree add <空目录> <分支>`，不要对现有 worktree 使用覆盖或强制删除。
