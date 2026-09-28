"""Full-port P7 art at 2 world pixels per source pixel; map geometry is read-only.
Large static images are split into six <=2048x1120 textures. Dynamic devices stay runtime-owned.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,random,hashlib
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets/images/rework/p7/port';OUT.mkdir(parents=True,exist_ok=True)
SOURCE=ROOT/'assets/tilemaps/MorningstarPort_P4.json';data=json.loads(SOURCE.read_text());layers={l['name']:l.get('objects',[]) for l in data['layers']}
im=Image.new('RGB',(6144,2240),'#101d2b');d=ImageDraw.Draw(im);rng=random.Random(707);used=set()
def R(x,y,w,h,c):
 if w>0 and h>0:d.rectangle((int(x/2),int(y/2),int((x+w)/2)-1,int((y+h)/2)-1),fill=c)
def L(points,c,width=2):d.line([(int(x/2),int(y/2)) for x,y in points],fill=c,width=max(1,width//2))
def P(points,c):d.polygon([(int(x/2),int(y/2)) for x,y in points],fill=c)
def E(x,y,w,h,c):d.ellipse((int(x/2),int(y/2),int((x+w)/2),int((y+h)/2)),fill=c)
def T(x,y,text,size=24,c='#7f929d'):d.text((x//2,y//2),text,font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',size//2),fill=c)
def prop(n,x,y,dark=.7):
 used.add(n);p=Image.open(ROOT/f'assets/tiles/p6-input/cover_{n:03}.png').convert('RGBA')
 p=Image.merge('RGBA',tuple(q.point(lambda v:int(v*dark)) for q in p.split()[:3])+(p.getchannel('A'),));im.paste(p,(int(x/2),int(y/2)),p)
def beam(x,y,w,h,c='#384c59'):
 R(x,y,w,h,'#0b1824');R(x+4,y+4,w-8,h-8,c);R(x+4,y+4,w-8,4,'#71828b')
 for xx in range(x+10,x+w-5,48):R(xx,y+10,4,4,'#a0a396')
def pipe(x,y,w,color='#496771'):
 R(x,y,w,28,'#0b1824');R(x,y+4,w,18,color);R(x,y+5,w,3,'#75858b')
 for xx in range(x+20,x+w,144):R(xx,y-4,12,36,'#263d48');R(xx+2,y-2,3,32,'#62747a')
def cabinet(x,y,w,h,c='#344b59'):
 beam(x,y,w,h,c)
 for yy in range(y+20,y+h-20,42):
  R(x+12,yy,w-24,28,'#172b38');R(x+18,yy+5,8,4,'#85afa0')
  for vx in range(x+36,x+w-16,10):R(vx,yy+6,3,14,'#496875')
def container(x,y,w,h,c='#4c5057'):
 R(x,y,w,h,'#101e2b');R(x+6,y+6,w-12,h-12,c)
 for xx in range(x+20,x+w-12,24):R(xx,y+12,4,h-24,'#182b39');R(xx+5,y+12,3,h-24,'#76817f')
 R(x+4,y+2,w-8,4,'#9ea8a4');R(x+4,y+h-10,w-8,6,'#273846')
 T(x+20,y+25,'MP / FREIGHT',20,'#acb1a3')
def tank(x,y,w,h,c='#3d5f66'):
 E(x,y,w,60,'#172c37');R(x,y+30,w,h-60,c);E(x,y+h-60,w,60,'#1c3541');E(x,y,w,60,'#5d7880')
 R(x+12,y+40,10,h-78,'#7a9292');R(x+w-20,y+40,12,h-78,'#29434f')
 for yy in (y+70,y+h-80):R(x-8,yy,w+16,14,'#152b39');R(x-4,yy+2,w+8,3,'#778988')
 R(x+w//2-20,y+120,40,18,'#bdab76')
 for xx in (x+16,x+w-24):
  for yy in (y+73,y+h-77):R(xx,yy,6,6,'#aab8ad')
 for yy in range(y+150,y+h-80,54):
  R(x+w-32,yy,14,20,'#142c39');R(x+w-30,yy+3,3,14,'#889d97')
def workbay(x,y,w,h,title):
 R(x-8,y-8,w+16,h+8,'#10242e');R(x,y,w,h,'#2c424a');beam(x-12,y-12,w+24,12,'#5d7175')
 for xx in range(x+12,x+w-10,100):
  cabinet(xx,y+26,80,max(70,h-32),'#42535e')
  E(xx+24,y+38,30,30,'#98a697');E(xx+28,y+42,22,22,'#152d37');L([(xx+39,y+53),(xx+45,y+47)],'#b9c5a6',2)
 for xx in (x+5,x+w-11):R(xx,y+10,6,h-14,'#62787a')
 T(x+20,y-48,title,26,'#9eafa2')
# Atmospheric background: distinct distant docks, silhouettes and sparse windows.
for band in range(9):R(0,band*352,12288,352,['#101b2a','#12202e','#152634','#192d3b','#1d3340','#203847','#213c49','#1b3341','#182d3a'][band])
for x in range(1600,10800,320):
 h=rng.randrange(340,820);R(x,2670-h,280,h,'#263f4b')
 for wx in range(x+24,x+260,50):
  for wy in range(2700-h,2570,68):
   if rng.random()<.23:R(wx,wy,16,6,'#41616b')
for x in [1800,4320,6280,9360]:
 L([(x,2690),(x,1670),(x+560,1830),(x-120,1830)],'#314e5b',12);L([(x,1680),(x+540,1830),(x+540,2310)],'#314e5b',4)
for y in range(2760,3070,24):
 for x in range(rng.randrange(0,180),12288,280):R(x,y,rng.randrange(60,180),2,'#355462')
# Entry / east towers: steel cutaway cores, floor-specific cabinets and service windows.
for tower,title,tint in [(layers['REFERENCE'][0],'ENTRY / 01','#354d61'),(layers['REFERENCE'][1],'DEFENSE / 02','#504852')]:
 x,y,w,h=[int(tower[k]) for k in ('x','y','width','height')]
 R(x,y,w,h,'#111e2c');R(x+36,y+32,w-72,h-32,'#223342')
 for xx in (x+16,x+w-48):beam(xx,y,32,h,tint)
 for yy in range(420,3000,460):
  R(x+90,yy,w-180,240,'#162837')
  for xx in range(x+108,x+w-160,170):
   R(xx,yy+16,140,158,'#0d1d2b');R(xx+5,yy+20,130,148,'#2b4554')
   L([(xx+7,yy+68),(xx+130,yy+68)],'#4b626d',4);L([(xx+65,yy+22),(xx+65,yy+166)],'#4b626d',4)
   P([(xx+8,yy+22),(xx+65,yy+22),(xx+8,yy+95)],'#365563')
  pipe(x+70,yy+192,w-140,'#45586b');T(x+95,yy+215,title+' / '+str((yy-420)//460+1),22)
 for o in layers['COLLISION_ONEWAY']:
  if 'TOWER floor' in o['name'] and x<o['x']<x+w:
   for xx in (x+118,x+420):cabinet(xx,int(o['y'])-100,98,100,tint)
   prop(146,x+w-238,int(o['y'])-96);prop(145,x+w-140,int(o['y'])-64)
 T(x+80,294,title,48,'#b0b6ae');pipe(x+66,364,w-132)
# Broken main bridge: truss silhouettes terminate at each real gap.
for o in layers['REFERENCE']:
 if o['type']!='truss':continue
 x,y,w,h=[int(o[k]) for k in ('x','y','width','height')]
 R(x,y,w,h,'#162b39');R(x,y+h-12,w,10,'#354b59')
 for xx in range(x,x+w-96,128):
  L([(xx,y+10),(xx+112,y+h-16),(xx+112,y+10)],'#42586a',8)
  R(xx,y+6,8,12,'#627682')
 for xx in (x+14,x+w-26):L([(xx,y+28),(xx+8,y+h+32),(xx-12,y+h+62)],'#5b625b',4)
# Dock ship and loading infrastructure, clearly in the back plane.
P([(5000,2800),(7450,2800),(7220,3020),(5160,3020)],'#243a48');L([(5000,2800),(7450,2800)],'#657f88',6)
for x,y,w,h,c in [(5100,2660,420,140,'#46555e'),(5540,2660,360,140,'#515553'),(5910,2660,540,140,'#3a525c'),(6480,2540,400,260,'#545052'),(6920,2660,300,140,'#3c5360')]:container(x,y,w,h,c)
R(6640,2310,320,230,'#253c4a');R(6670,2340,260,72,'#0e2837')
for x in range(6680,6910,54):R(x,2348,38,50,'#64878d')
pipe(6320,2460,920);T(5220,2840,'MORNINGSTAR / DOCK 03',42,'#809b9f')
for x in range(5290,7220,180):
 E(x,2928,42,42,'#829195');E(x+5,2933,32,32,'#162d3c');E(x+10,2938,20,20,'#294755')
for x in (6420,7360):
 L([(x,2830),(x-30,3020)],'#6d797a',8)
 for yy in range(2850,3010,22):E(x-(yy-2830)//7-7,yy,14,18,'#364b55')
for x in [5000,7380]:
 beam(x,2060,44,1012);beam(x-24,3024,92,48);L([(x+42,2060),(x+200,2230),(x+42,2230)],'#526b78',10)
beam(4976,2032,2490,44);T(5100,2076,'FREIGHT TRANSFER / 03',28)
# Lift well and pump station continue down to Underport.
for x in (5900,6224):beam(x,2990,16,1362,'#354f5c')
for y in range(3120,4320,192):R(5900,y,340,16,'#1d3441')
# Defense bunkers, radiator banks, radar silhouette and armory doors.
for x in [8000,9280]:
 R(x-100,2520,730,552,'#182a37');beam(x-116,2500,760,28,'#4a5056')
 for xx in range(x-76,x+596,96):cabinet(xx,2550,76,168,'#454850')
 for xx in [x-70,x+480]:pipe(xx,2780,150,'#59575b')
 T(x-58,2740,'COASTAL BATTERY',26,'#9a9c93')
R(10200,1650,30,520,'#344753');L([(10216,1690),(10064,1580),(10374,1580),(10216,1690)],'#536979',10)
L([(10070,1580),(10130,1510),(10310,1510),(10370,1580)],'#67818c',6);R(10164,1690,100,16,'#77928e')
T(9200,2110,'DEFENSE / LIVE FIRE',38,'#a6a08b')
workbay(9940,2864,440,208,'ARMORY / SERVICE')
for x in [8040,9320]:
 R(x,2760,180,78,'#152a36');T(x+10,2770,'WARNING',22,'#bda777')
 for xx in range(x+8,x+166,24):P([(xx,2810),(xx+12,2810),(xx+26,2822),(xx+14,2822)],'#927a52')
# Underground: big service bays, pipe runs, paired pumps and reactor chamber.
R(0,3136,12288,1344,'#111f28')
for x in range(64,12200,384):
 R(x,3190,352,1150,'#1b3038');R(x+8,3200,336,1130,'#20373f')
 R(x+16,3220,6,1090,'#354a50');R(x+325,3220,6,1090,'#10252e')
 for yy in (3312,3856,4256):R(x+22,yy,300,8,'#172d35')
for y in (3232,3280,3904):pipe(64,y,12160,'#3c575c')
for x in range(180,12000,768):
 R(x,3360,180,36,'#0e202c')
 for xx in range(x+10,x+174,14):R(xx,3368,4,20,'#43616a')
 R(x+52,3410,66,8,'#899f92')
workbay(4670,3370,580,182,'PUMP / SERVICE CONTROL')
workbay(9640,3350,400,202,'DEFENSE RELAY')
for x in [1770,6840]:workbay(x,3464,360,184,'MAINTENANCE / ACCESS')
for x,y,label in [(1952,3780,'WEST WORKSHOPS'),(4672,3820,'PUMP ROOM'),(6976,3740,'POWER CORE'),(9632,3770,'ARMORY SERVICE')]:
 T(x,y-80,label,34,'#7c9b95')
 for xx in [x,x+200]:tank(xx,y,156,240,'#355c5f');pipe(xx+100,y+70,220)
 for xx in [x+430,x+550]:cabinet(xx,y+50,96,170,'#344d58')
 prop(146,x+448,y+6);prop(31,x+686,y+176)
# A large sealed core vessel: background, never an invisible new blocker.
tank(7140,3210,420,620,'#355854');R(7260,3320,170,340,'#142f33')
for yy in range(3330,3640,46):R(7278,yy,132,12,'#5e9e90');R(7290,yy+3,108,3,'#aec8a8')
for x in (7040,7640):pipe(x,3490,140,'#5e7568')
for yy in (3300,3700):
 beam(7112,yy,476,18,'#3c5d58')
 for xx in range(7130,7570,40):R(xx,yy+5,5,6,'#a1b19a')
for xx in (7190,7480):
 E(xx,3370,50,50,'#647f78');E(xx+7,3377,36,36,'#1f3c3e');L([(xx+25,3395),(xx+38,3385)],'#bdd0ae',3)
T(7156,3170,'CORE / ROUTING',30,'#9cac91')
# Preserve accepted Cargo background as one authored piece.
cargo=Image.open(ROOT/'assets/images/rework/p7/cargo-backdrop.png').convert('RGB');im.paste(cargo,(736,1024))
# Every actual hard solid gets material inside its exact footprint.
for o in layers['COLLISION_SOLID']:
 x,y,w,h=[int(o[k]) for k in ('x','y','width','height')];name=o['name']
 if 'Cargo stack' in name:container(x,y,w,h,'#514b52' if '4' in name else '#3f5661');continue
 R(x,y,w,h,'#253844');R(x+4,y+6,max(0,w-8),max(0,h-12),'#354650')
 if h>=140 and w>=160:
  # Broad service panels and structural ribs, not a wall of identical small squares.
  for xx in range(x+10,x+w-10,176):
   pw=min(164,x+w-xx-8)
   R(xx,y+14,pw,h-28,'#293c48');R(xx,y+14,pw,3,'#6d7d83')
   R(xx+pw-7,y+20,5,h-44,'#162b38')
   for yy in (y+23,y+h-31):
    R(xx+7,yy,5,5,'#919c94');R(xx+pw-16,yy,5,5,'#919c94')
   R(xx+12,y+h-52,min(46,pw-24),14,'#596765');R(xx+16,y+h-48,min(30,pw-32),3,'#243b47')
 elif h>=80:
  for xx in range(x+10,x+w-10,192):R(xx,y+15,4,max(0,h-30),'#677a80')
 R(x,y,w,min(4,h),'#acb9b6');R(x,y+4,w,min(4,max(0,h-4)),'#647d88')
 if h>30:R(x,y+h-8,w,8,'#122432')
 if ('block' in name or 'foundation' in name) and h>=140:
  for xx in range(x+32,x+w-40,128):
   R(xx,y+38,80,40,'#142933')
   for vx in range(xx+6,xx+75,8):R(vx,y+42,3,30,'#58717a')
# One-way decks: gold corner accents and thin steel underside, exactly at collision top.
for o in layers['COLLISION_ONEWAY']:
 x,y,w,h=[int(o[k]) for k in ('x','y','width','height')]
 R(x,y,w,h,'#2b4152');R(x,y,w,4,'#bec8be');R(x,y+4,w,4,'#6e8c93');R(x,y+h-4,w,4,'#142a39')
 for xx in range(x+20,x+w-10,48):R(xx,y+12,16,4,'#738c8e')
 for xx in (x,x+w-16):R(xx,y,16,4,'#dcc48e')
# Climbable ladders line up with live zones, rather than decorative fake ladders.
for o in layers['LADDERS']:
 x=int(o['x']+o['width']/2);y=int(o['y']);h=int(o['height'])
 for xx in (x-22,x+18):R(xx,y,4,h,'#7b9da4');R(xx-2,y,2,h,'#19323f')
 for yy in range(y,y+h,28):R(x-22,yy,44,4,'#71949d');R(x-18,yy+4,36,2,'#263f4a')
 R(x-28,y,56,4,'#bbbc91')
# Split into small GPU textures; dimensions and source map hash are recorded.
chunks=[]
for row in range(2):
 for col in range(3):
  name=f'port-{col}-{row}.png';im.crop((col*2048,row*1120,(col+1)*2048,(row+1)*1120)).save(OUT/name)
  chunks.append({'name':name,'x':col*4096,'y':row*2240,'width':4096,'height':2240})
(OUT/'manifest.json').write_text(json.dumps({'chunks':chunks,'sourceMapSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'sourceTiles':sorted(used),'collisionChanges':False,'pixelScale':2},indent=2))
im.resize((1536,560),Image.Resampling.NEAREST).save(ROOT/'docs/map-rework/P7-full-port-overview.png')
print('P7 full port:',len(chunks),'chunks;',len(layers['COLLISION_SOLID']),'solids;',len(layers['COLLISION_ONEWAY']),'platforms')
