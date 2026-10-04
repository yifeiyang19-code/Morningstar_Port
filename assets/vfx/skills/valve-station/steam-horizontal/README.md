# 阀门站水平蒸汽候选

2026-10-04：已实现待验收。仅离线素材生产及合成许可；formal/runtime/technical/dynamic均false，offlinePreviewOnly=true。002不转授001旧技能临时接入范围，028仅交已有核心DATA，不代表美术通过或接入许可。旧steam包与已交014不改。

来源：全部7表/50帧由已交纵向Boss候选原生0.5档精确90度顺时针转置改造；每像素RGB/alpha不变，不画形状、不插值、不拉伸、不重画地图。内外/根/头各8时序帧；开/关泄压与残雾各6帧。白芯原有240/224两档脉动，8时序格不是8张全新剪影。source保留原7PNG/manifest和核心028接口来源。

统一25/12。body192×72/p96,36，重复周期192px，实际汽宽50px、白芯15px，只是材料，不冒称spread240world。cosmetic UV外205/内775源px/s，对应原同源缩半节奏，绝非400world/s判定速度。头48×96/p45,48；bodyStart18,48、18px重叠；根72×168/p12,84且join=outlet。所有源像素只转置；横镜像注册点x'=frameWidth-x，根左向p60,84、头左向p3,48，镜像bodyStart30,48。泄压24×72/p6,36；余雾72×168/p36,84。

真实DATA来源core6b8a27a22f43e84451abd3c13570b96a5e6eb9ad。Boss默认+1水平右，显式±1；mouthX=art.x+w/2、mouthY=art.y=feet-32。speed400world/s、range1104、spread240、cell24；warning1800+逐口600、喷3600ms。真正前沿只读cast.nozzles[].cells/arrival，保留楼板裁切、延迟路径；已发口中断尾流保留到vent-end，Boss收招不清尾流，阀门接管立即清敌方组。玩家仍180×500临时静态范围，无新逐口front，此包没有伪造玩家水平流。完整时钟/生命周期见data-contract.json。

正式尺度预览底图保持V3真实1920×1080/0.48原像素，camera世界视野6050,5880,4000,2250。N3 mouthY7008在画布541.44（不是原floor556.8），三个mouthX8500/8800/9100在画布1176/1320/1464。各口默认向右；素材对齐核心已交中心/顶沿，没有新增喷口硬件或推断socket。用核心数值示意直线到达和尾流分离，仅phase illustration，未读取真实cells，不是实际战斗/地图验收。已知起始地板下裁切也不等同完整流场。

九口候选预算活跃36张+最多9张余雾=45张，0粒子发射器/0单独粒子；不声称FPS通过。残雾2秒仍为brief建议；正式生命周期由真实worldMs、cells、vent-end驱动。颜色、动态、正式接入和地图口美术均待确认。
