# Cargo 吊爪 05

预览：`Cargo-material-sample.html?v=hoist-5`。

- 新增精细的钢制吊爪，包含闭合和张开两种姿态，替换放大后的粗像素抓钩。原角色及已有箱体材质保持原资源。
- 吊爪顶面为独立移动实体。双缆平行悬吊，在侧向摆动中保持吊爪水平，并带有摆弧产生的轻微升降。顶面和画面使用同一位置计算。
- 玩家落地会扰动吊具，走动及偏侧站立也会影响摆动。站立者随平台位移，起跳继承横向惯性，走出边缘正常落下。
- 货箱随吊具摆动。释放时夹爪张开，货箱继承侧向速度并下落；吊爪不会随货箱删除，玩家可继续站在空吊爪上。
- 新增“吊爪近景”和“吊爪试站”。后者是明确的样板测试入口，将玩家直接放到吊爪上；正常操作仍可从相邻箱堆跳上去。A/D 移动、空格跳离、E 放箱、R 回地图入口。

验证：`node tools/verify_cargo_sample.mjs`。包含相邻实际箱顶起跳登上吊爪、连续 10 秒站立不滑移不穿透（该测试横向行程约 46.8）、走动改变摆动、起跳惯性、走出边缘、释放货箱后仍被吊爪承载、空吊爪继续摆动，以及已有比例/通行/落箱回归检查。模拟检查报告为 `Cargo-material-checks.json`。Boss 仍为本样板中的尺度与命中示意体。

## 素材生成记录

方法：内置 imagegen，参考 `assets/images/rework/cargo-sample/structure-atlas-v2.png` 的材质风格。

项目资产：`assets/images/rework/cargo-sample/crane-claw-v5.png`，1536 × 1024 RGBA，保留生成文件。上方闭合、下方张开；运行时等比取用，检查了背景和镂空处的真实透明度。

完整提示词：

```text
Create a production game sprite atlas: one industrial container crane spreader/claw in TWO animation poses, closed grip above and open grip below. Reference image is STYLE ONLY: match its fine weathered navy steel, restrained ochre paint, bright narrow metal top edges, precise bolts and crisp detailed 2D side-view. Transparent background with real alpha, no ground, no backdrop, no labels, no cargo, no rope, no people. Canvas 1536 x 1024 with two equal horizontal cells 1536 x 512. Identical core mechanism centered in each cell at x768, top edge y128 for upper cell and y640 for lower cell. Main spreader is a broad horizontal flat steel beam approximately 1080px wide, 96px tall; flat continuous unobstructed WALKABLE top edge, no protruding motors or wheels above this edge. Two small cable anchor holes on front face near its left and right ends, positioned BELOW the flat top. Dark navy top tread plate, subtle chipped ochre lower casing, small steel end caps, real rivets, hinge pins, hydraulic pistons. Two gripping arms extend downward from end hinges, with an open transparent gap below the central beam. Total silhouette approximately 1280px wide and 270px tall. UPPER pose: arms bent inward below beam to hold outer corners of a container (container absent). LOWER pose: same beam EXACTLY same width, height, position within cell, same hinges and details; only gripping arms pivot outward to release. Keep all pixels of core beam matching between poses. True orthographic side elevation, zero isometric or perspective skew. These should look like finely detailed game environment art matching the reference, not chunky low resolution pixel blocks, not a shiny 3D render. Preserve clean horizontal standing edge and actual transparency in all empty space.
```

