# 左塔楼层与电箱图稿 03

方式：内置 imagegen，基于 v2 图稿局部编辑。非 CLI。

输入：`Left-tower-connection-v2.png`。

项目成图：`C:/Morningstar_Port/docs/map-rework/Left-tower-connection-v3.png`。

变更：醒目标出 1F—5F 与 E1—E5，保留 G/E0；U1、U3、U2 分处三个地下高度，U3 位于短楼梯连接的抬高机房。维持三种交通与 Cargo 连接。外观图不按施工比例绘制，具体拟施工坐标以 `Left-tower-design-v3.json` 为准。

## 最终提示词

Use case: precise-object-edit.
Edit target: the supplied Left-tower-connection-v2.png. Revise this existing industrial 2D side-view cutaway concept board, retaining its architecture, blue night palette, fine material detail, large tower, tiny human scale and Cargo connection.
Main correction: positive numbered floors and their physical electrical repair cabinets must be unmissable. Relabel all L5,L4,L3,L2,L1 as 5F,4F,3F,2F,1F respectively, including freight cabin and detail panels. Give each positive story a clear occupied room, stair landing and solid walkable platform. Add a crisp warm amber physical cabinet on each story, with cyan screen and a clean nearby label: 5F E5; 4F E4; 3F E3; 2F E2; 1F E1. Keep E0 on G. These six physical cabinets must each have a different vertical height, clearly seated on their own platforms, prominent enough to identify at full image view. They are human-sized cabinets, not enormous glowing objects. Put bold floor badges at the left margin at exactly corresponding heights. Make positive floors easily distinguishable from dark shafts.
Underground correction: U1 sits on the B1 walking platform. U2 sits on the B2 lowest platform near the freight landing. Move U3 to a supported raised machinery mezzanine on the right within B2, reached from B2 by visible short diagonal stairs. U3 is vertically BETWEEN U1 and U2, at least one cabinet height above U2, and below U1. No two world cabinets share a Y height. Exactly nine world cabinets E0-E5 and U1-U3, no extra unlabeled electrical cabinets. Detail inset A may show a closeup of E3.
Preserve transport topology: ordinary zigzag stairs continuously connect B2, B1, G, 1F,2F,3F,4F,5F. NO stairs, ledges, or climbing path above 5F to T. The tall blank interval from 5F to T is crossed only by the narrow dedicated crown elevator at the right of the tower. Freight lift left shaft initially parked at 5F and stops only 5F,G,B2. Cargo shuttle still connects 2F across to right Cargo, with S-T/S-C stations. Do not change Cargo. T remains Broken Bridge level. Title LEFT TOWER / POWER & TRANSIT 03. Preserve bottom three explanation insets and their fine drawing. Portrait 1024x1536 or larger portrait. Not a schematic substitute: polished coherent side-view game environment concept, crisp readable labels.
