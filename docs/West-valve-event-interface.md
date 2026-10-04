# 西地下阀门与喷口规则接口

2026-10-04数据适配：`WestValveData.westValveData(layout)`优先保留已提供的`layout.westValves`；否则读取map-art的`layout.underWestValveStation`，没有正式数据才使用原临时坐标。正式阀门`{id,kind,x,feet,w,h,groupId?}`的x为中心、feet为脚底；转换规则矩形`{id,type,x:x-w/2,y:feet-h,width:w,height:h,groupId}`。喷口`{id,x,y,w,h,feet,direction?}`为外观左上矩形，`mouthX=x+w/2,mouthY=y`；当前112×32口的真实起点是floor-32，不用临时伤害矩形顶点作为喷口。方向缺省保留原+1，显式±1可覆盖，不自行新增竖直流。

冻结交接源map-art `9171d9009cd1bb815dc063591c15b7bc2ba1c654`：V1(7350,7808)、V2(6800,7808)、V3(8050,7040)、V4(10320,7040)，四阀140×140；N1三口中心8200/8500/8800，N2为4600/4900/5200（B2），N3为8500/8800/9100（B1）。数据读取不移动地图或改变碰撞。

| 事件 | 专用字段及实际时机 |
|---|---|
| `valve-closing` | `{valveId,remainingMs,worldMs,temporary}`；打开周期首次更新到0<remainingMs≤5000，一次。直接跨过关闭期限不补发旧预告 |
| `vent-warning` | 公共字段＋`warningMs,fireAt,stopAt`；成功施放时每口一次，含原600ms逐口错开 |
| `vent-erupt` | 公共字段＋`durationMs`；该口真实warning→active时一次；不是整招动画开始 |
| `vent-end` | 公共字段＋`reason`；该口真正清除时一次。警告取消立即清；普通中断已发口保留原尾流，到真实清除才报原中断原因；阀门接管立即清敌方组 |

逐口公共字段：`{castId,groupId,ventId,index,x,y,direction,worldMs,temporary,owner:'boss'}`。index从0开始；x/y是真正喷口，fireAt/stopAt都是现有世界钟期限。reason可为complete、valve-open或既有取消原因。保持旧`vent-burst {groupId,vents,owner}`兼容，不重发伤害或改技能时长。Boss表现读取`cast.nozzles[].cells`的实际到达、楼板裁切及延迟路径，不自行造穿墙锥体或在Boss收招时清全部尾流。

玩家归属蒸汽仍用原180×500静态范围（宽/高/缺省方向在`WEST_VALVE_DATA_TUNING`），每口标`ruleBoundsTemporary:true`。这不是基于flow cells的正式前沿；正式坐标的`temporary:false`仅指位置，不能宣称伤害范围或新美术通过。玩家组仍读原vent-burst、burstUntil/fogUntil；本片不为玩家组编造逐口弹道。

推荐值：`WEST_VALVE_TUNING`三次冲击、保留20秒、5秒退格、打开40秒、最后5秒关闭通知、每3秒喷1秒、组环境命中保护6秒、雾2秒、炮台威力/持续×1.5。新增通知不改变原数值、学习或控制权。

检查：`node tools/check_west_valve_events.mjs`（14项正式坐标转换与生命周期）；原west_valves28、valve_attack_dispatch15、valve_turrets17、full_port_overpressure21均保留。固定正式地图所有9口净空及11000ms原/补丁逐帧等价只在本地审阅证据中记录，不把纯脚本等同真实地图通行。尚待实机Dash/Boss冲击、正式口命中、主阀炮台和内外照明的组合验收。合并时规则文档3.4/4.4/4.5最小补丁照既定规则处理，格栅旧指令已被新版喷流取消。
