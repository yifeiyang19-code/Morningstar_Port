# 完整港口图 · 图像生成记录

使用内置 `image_gen`，没有使用 CLI/API 密钥。最终图保存在 `Full-port-style-v1.png`。

参考：
1. `Cargo-approved-reference.png`：已通过的材质、比例、前后图层与箱堆逻辑。
2. `Left-tower-connection-v3.png`：只参考建筑外形；九电箱/地下货梯机制不再采用。
3. `Cargo-material-overview-v4.png`：已使用素材的货箱比例与钢结构。

第一轮生成完整七区的严格侧视剖面：两端巨塔、高空断桥、密集 Cargo、实体货船、三座炮台、双层地下；没有用概念图替代可玩地图。

第二轮只修订地下：A 明确放在左塔下方 B2，B 位于 Cargo 东端 B1；保留 Cargo 返回梯及西侧关闭的应急舱口，移除错误位置的多余判定柜。

最后一轮提示词（原文）：

> Precise local revision to this panorama. PRESERVE EVERY PIXEL OF THE ABOVE-GROUND HARBOR, and preserve the western basement including A, B, B1, B2 labels and Cargo entrance shaft (left 0%-42% of the picture). Change ONLY the CENTRAL AND EASTERN UNDERGROUND architecture (x=43%-97%, y=76%-93%). The problem is that this bottom strip still looks like two long identical straight corridors. Break those two lines into meaningful offset rooms and varied elevations.
>
> Under the CENTRAL SHIP (x43%-63%), remove the middle slab across most of the chamber to create a single tall dry mechanical pump hall spanning both basement levels. The lowest floor descends a few steps into a dry recessed machinery bed and climbs back out. Three large vertical pumps stand on separate thick raised foundations. A shorter suspended catwalk goes around the upper left part of that room, terminating at stairs which descend to the chamber floor, and resumes on the right. There must be visible open vertical space between the upper catwalk pieces and the pump machines, not one unbroken floor behind them.
>
> Under the DEFENSE REGION (x64%-86%), create an alternating sequence of upper maintenance alcove, diagonal stair down to lower service room, raised pipe machinery plinth that requires going over or around, then another short stair up. Floor heights step visibly up and down in section. Keep usable gaps, medium movable crate obstructions and overhead ductwork in purposeful places.
>
> Under the EAST TOWER (x87%-97%), create a tall cylindrical ventilation/coil chamber with an internal mid-height balcony and lower exit looping back west; two big circular fans, no electrical control boxes or new surface exits.
>
> The two conceptual basement levels still exist and connect, but there must NOT be two uninterrupted straight horizontal deck lines across x43%-97%. Keep all rooms dry. Do not add water. All route supports need plausible foundations. Keep the same refined dark industrial steel pixel-game concept art, original color grading, tiny people, lights and scale. Do not alter western A/B functions or any above-ground structures, labels, turrets, containers, ship or bridge. Do not add arrows or annotations.
