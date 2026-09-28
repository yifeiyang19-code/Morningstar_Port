import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / 'docs/map-rework/Production-parts-v1.json'
m = json.loads(path.read_text(encoding='utf-8'))
m['atlases']['turret'] = 'turret-atlas.png'
items = [
 ('turretBase', '固定回转轴承座', [32,232,610,147], '固定于炮楼；俯仰时不动'),
 ('turretCradle', '俯仰支架', [699,108,512,270], '原图双颊支架；演示独立取左颊作为侧视支架'),
 ('turretReceiver', '炮尾与炮身', [37,544,557,212], '绕耳轴俯仰；右侧炮管插座'),
 ('turretBarrel', '炮管与后坐套', [629,567,598,162], '沿自身轴向后坐；炮口随俯仰方向变化'),
 ('turretHydraulic', '液压后坐机构', [30,985,644,122], '筒体与活塞杆在演示中分开取用'),
 ('turretShield', '耳轴护甲', [763,855,326,298], '中间透明孔，覆盖前侧支架接头'),
]
m['kits']['turret'] = {'atlas':'turret','note':'炮塔分件试制：固定底座、俯仰支架、炮身、炮管、后坐机构、耳轴护甲。转动演示使用这些原图部件，尚未接入战斗。','parts':[i[0] for i in items]}
for id, name, rect, note in items:
 m['parts'][id] = {'name':name,'atlas':'turret','rect':rect,'layer':'L10-mechanism','note':note}
path.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
