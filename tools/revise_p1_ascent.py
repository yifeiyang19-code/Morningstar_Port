"""Apply P1 ascent revision to the existing authored JSON, once; preserve all other objects."""
import json
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'assets/tilemaps/MorningstarPort_P1.json'
m=json.loads(p.read_text(encoding='utf-8'))
if any(p['name']=='ascentRevision' for p in m.get('properties',[])):
    raise SystemExit('Ascent revision already applied; edit the JSON directly.')
def ymap(y):
    return y if y<=768 else y+round(min(y-768,1920)*0.2/8)*8
for l in m['layers']:
    for o in l['objects']:
        y=o['y'];o['y']=ymap(y);o['height']=ymap(y+o['height'])-o['y']
        if 'polyline' in o:
            for pt in o['polyline']:pt['y']=ymap(y+pt['y'])-o['y']
m['height']=140
layers={l['name']:l['objects'] for l in m['layers']}
nextid=m['nextobjectid']
def add(layer,name,x,y,w,h,kind,props=None):
    global nextid
    o=dict(id=nextid,name=name,x=x,y=y,width=w,height=h,type=kind,rotation=0,visible=True)
    nextid+=1
    if props:o['properties']=[dict(name=k,type='string',value=v) for k,v in props.items()]
    layers[layer].append(o)
    return o
# Retain broad landing floors as recovery surfaces, but remove straight-through tower ladders.
for name,x in [('ENTRY TOWER',256),('DEFENSE TOWER',10752)]:
    old=name+' CORE / TEMP'
    for layer in ['LADDERS','ROUTES']:
        layers[layer][:]=[o for o in layers[layer] if o['name']!=old]
    levels=[ymap(y) for y in [2688,2304,1920,1536,1152,768]]
    for i,(bottom,top) in enumerate(zip(levels,levels[1:])):
        lx=x+(480 if i%2==0 else 896)
        # Leave 128px between ladder visual top and landing: dismount and jump to finish.
        add('LADDERS',f'{name} ASCENT {i+1} / TEMP',lx,top+128,128,bottom-top-96,'temporary_ladder',{'status':'P1 player ascent; jump off ladder to next floor; Boss pending P2'})
        add('ROUTES',f'{name} ASCENT {i+1}',lx+64,top,0,bottom-top,'climb_jump',{'status':'climb then lateral jump; alternate sides at each landing'})
        sign=add('MARKERS','SPACE + A/D  /  NEXT LADDER ON OTHER SIDE',lx-80,top+170,0,0,'label');sign['point']=True
# Split the two exterior express ladders at existing rest platforms, stagger their x positions.
spines=[o for o in layers['LADDERS'] if o['name']=='MAINTENANCE SPINE / TEMP']
layers['LADDERS'][:]=[o for o in layers['LADDERS'] if o not in spines]
layers['ROUTES'][:]=[o for o in layers['ROUTES'] if o['name']!='MAINTENANCE SPINE / TEMP']
for n,o in enumerate(spines):
    x=o['x']; top=ymap(832 if n==0 else 800)
    levels=[ymap(2688),ymap(2144),ymap(1696),ymap(1248),top]
    for i,(bottom,roof) in enumerate(zip(levels,levels[1:])):
        lx=x if i%2==0 else x-128
        add('LADDERS',f'MAINTENANCE {n+1}.{i+1} / TEMP',lx,roof+96,128,bottom-roof-64,'temporary_ladder',{'status':'segmented player connector; jump to next landing; Boss pending P2'})
        add('ROUTES',f'MAINTENANCE {n+1}.{i+1}',lx+64,roof,0,bottom-roof,'climb_jump',{'status':'climb then jump onto recovery landing'})
m['nextobjectid']=nextid
m.setdefault('properties',[]).append(dict(name='ascentRevision',type='string',value='P1.1: +384px ground-to-bridge; segmented climb/jump'))
p.write_text(json.dumps(m,indent=2)+'\n',encoding='utf-8')
print('P1.1 ascent: world 12288 x 4480; ground 3072; bridge 768; ascent +20%')
