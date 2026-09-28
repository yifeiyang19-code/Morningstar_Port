"""Generate the initial P1 layout. Do not rerun over subsequent manual Tiled edits."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
layers = {name: [] for name in ['REFERENCE', 'COLLISION_SOLID', 'COLLISION_ONEWAY', 'DYNAMIC', 'MARKERS', 'ROUTES', 'LADDERS', 'REGIONS']}
serial = 0

def obj(layer, name, x, y, w=0, h=0, kind='', **properties):
    global serial
    serial += 1
    o = dict(id=serial, name=name, type=kind, x=x, y=y, width=w, height=h, rotation=0, visible=True)
    if not w and not h:
        o['point'] = True
    if properties:
        o['properties'] = [dict(name=k, type='bool' if isinstance(v, bool) else 'string', value=v) for k, v in properties.items()]
    layers[layer].append(o)
    return o

def solid(name, x, y, w, h=64):
    return obj('COLLISION_SOLID', name, x, y, w, h, 'structure', permanent=True)

def deck(name, x, y, w):
    return obj('COLLISION_ONEWAY', name, x, y, w, 24, 'platform')

def label(name, x, y):
    obj('MARKERS', name, x, y, kind='label')

def ladder(name, x, top, bottom):
    obj('LADDERS', name, x, top-96, 128, bottom-top+128, 'temporary_ladder', status='P1 temporary player connector; Boss traversal pending P2')
    obj('ROUTES', name, x+64, top, 0, bottom-top, 'climb', status='temporary; player only')

solid('World left', 0, 0, 64, 4096)
solid('World right', 12224, 0, 64, 4096)
solid('Underport bedrock', 0, 3968, 12288, 128)

# Ground slabs leave real service shafts, covered by climb-through platforms.
shafts = [(1088, 384), (3520, 384), (5888, 384), (8512, 384), (11008, 384)]
start = 64
for i, (x, width) in enumerate(shafts):
    solid(f'Port foundation {i}', start, 2688, x-start)
    deck(f'Service hatch {i}', x, 2688, width)
    ladder(f'SERVICE {i+1} / TEMP', x+128, 2688, 3968)
    for y in [3008, 3328, 3648]:
        deck(f'Shaft {i} landing {y}', x-96, y, width+192)
    start=x+width
solid('Port foundation east', start, 2688, 12224-start)

# Two full-height towers with traversable floors and open ground-level arches.
for name, x in [('ENTRY TOWER',256), ('DEFENSE TOWER',10752)]:
    obj('REFERENCE',name,x,256,1280,2432,'tower')
    solid(f'{name} crown',x,256,1280,96)
    for px in [x,x+1216]:
        for top,bottom in [(352,512),(792,896),(1176,1280),(1560,1664),(1944,2048),(2328,2432)]:
            solid(f'{name} pier {top}',px,top,64,bottom-top)
        # Doorways above each landing connect the tower to exterior routes.
    for y in [768,1152,1536,1920,2304]:
        deck(f'{name} floor {y}',x+64,y,1152)
    ladder(f'{name} CORE / TEMP',x+480,768,2688)
    label(name,x+160,420)
    label('W / S  TEMPORARY ACCESS',x+340,2500)
    obj('MARKERS',name+' checkpoint',x+576,2688,kind='checkpoint')

# Upper crossing: gaps and landing elevations, not a decorative backdrop.
bridge = [(1536,768,1216),(2944,832,1280),(4448,768,1376),(6048,896,1248),(7520,800,1312),(9056,768,1696)]
for i,(x,y,w) in enumerate(bridge):
    deck(f'Broken bridge span {i+1}',x,y,w)
    obj('REFERENCE',f'Bridge truss {i+1}',x,y+24,w,144,'truss')
label('BROKEN BRIDGE / UPPER CROSSING',4480,480)
for x,top,bottom in [(3776,832,2688),(7808,800,2688)]:
    ladder('MAINTENANCE SPINE / TEMP',x,top,bottom)
    for y in [1248,1696,2144]:
        deck(f'Maintenance landing {x}/{y}',x-160,y,448)

# Cargo stacks create height and sheltered passages, with room for crane rigs.
for i,(x,y,w,h) in enumerate([(1920,2528,384,160),(2400,2368,512,320),(2992,2528,320,160),(4032,2528,384,160),(4480,2368,448,320)]):
    solid(f'Cargo stack {i+1}',x,y,w,h)
    obj('REFERENCE',f'Container seams {i+1}',x,y,w,h,'container')
deck('Cargo sorting catwalk',1920,2112,1600)
ladder('CARGO CATWALK / TEMP',3360,2112,2688)
for x in [2304,4224]:
    obj('DYNAMIC','Crane footprint / reserved',x,1408,640,704,'crane',status='reserved; not operational')
label('CARGO YARD',2144,1856)

# Dock: piers, overhead service deck, loading recesses and low underpasses.
deck('Dock service deck west',5056,2240,1024)
deck('Dock service deck east',6400,2112,1152)
for x in [5184,6976]:
    solid('Dock loading pedestal',x,2528,384,160)
    obj('DYNAMIC','Dock lift well / reserved',x,2784,448,576,'lift',status='reserved; not operational')
ladder('DOCK GANTRY / TEMP',6592,2112,2688)
label('CENTRAL DOCK',5600,1856)

# Defense: broad gun foundations, walk-under shelter and raised battery approach.
for i,x in enumerate([8000,9280]):
    solid(f'Battery plinth {i}',x,2528,512,160)
    solid(f'Battery mount {i}',x+96,2400,320,128)
    obj('DYNAMIC',f'Gun emplacement {i+1} / reserved',x+64,2048,384,352,'turret',status='reserved; not operational')
deck('Defense maintenance deck',8960,1952,1792)
ladder('BATTERY ACCESS / TEMP',10528,1952,2688)
solid('Shelter roof',9856,2368,640,64)
solid('Shelter short back wall',10432,2432,64,256)
label('DEFENSE BATTERY',8672,1632)

# Underground has machinery footprints, balconies and alternating raised floors.
for name,x,y,w,h in [('Cargo machine block',1920,3648,960,320),('Dock pump block',4608,3776,704,192),('Reactor foundation',6912,3616,896,352),('Defense service block',9536,3744,640,224)]:
    solid(name,x,y,w,h)
    # Stair-sized approach blocks keep each raised floor reachable by normal jumps.
    solid(name+' west step',x-192,3968-160,192,160)
    solid(name+' east step',x+w,3968-160,192,160)
for i,(x,y,w) in enumerate([(1536,3328,1472),(4096,3168,1440),(6400,3264,1728),(9152,3168,1472)]):
    deck(f'Underport mezzanine {i}',x,y,w)
    ladder(f'MACHINE ROOM {i+1} / TEMP',x+32,y,3968)
    obj('DYNAMIC',f'Machinery bay {i+1} / reserved',x+448,y+256,512,288,'generator',status='reserved; not operational')
label('UNDERPORT / WEST WORKSHOPS',1792,2912)
label('UNDERPORT / POWER HALL',6528,2912)

regions=[('ENTRY',256,352,1280,2336),('CARGO',1536,1344,3392,1344),('DOCK',4928,1344,2880,1344),('DEFENSE',7808,1344,2944,1344),('EAST TOWER',10752,352,1280,2336),('BRIDGE',1536,640,9216,384),('UNDERPORT',64,2752,12160,1216)]
for name,x,y,w,h in regions:
    obj('REGIONS',name,x,y,w,h,'region')
obj('MARKERS','PlayerSpawn',768,2688)
obj('MARKERS','BossSpawn',5744,2688)
obj('MARKERS','BossLandingPoint',5744,2688)
for name,x,y in [('Cargo',1744,2688),('Dock',5744,2688),('Defense',9000,2688),('Underport',5600,3968),('Bridge',1664,768)]:
    obj('MARKERS',name+' checkpoint',x,y,kind='checkpoint')
for name,points in [('Ground trunk',[(768,2688),(5744,2688),(11520,2688)]),('Upper crossing',[(768,768),(11520,768)]),('Underport trunk',[(1280,3968),(11328,3968)])]:
    route=obj('ROUTES',name,0,0,kind='planned_traverse',status='P1 topology only; Boss unverified')
    route.pop('point',None)
    route['polyline']=[dict(x=x,y=y) for x,y in points]

result=dict(type='map',version='1.10',tiledversion='1.11.2',orientation='orthogonal',renderorder='right-down',infinite=False,width=384,height=128,tilewidth=32,tileheight=32,nextobjectid=serial+1,nextlayerid=len(layers)+1,backgroundcolor='#101c28',tilesets=[],layers=[dict(id=i+1,name=name,type='objectgroup',draworder='topdown',opacity=1,visible=True,x=0,y=0,objects=objects) for i,(name,objects) in enumerate(layers.items())])
(ROOT/'assets/tilemaps/MorningstarPort_P1.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(f'P1: 12288 x 4096; {serial} objects')
