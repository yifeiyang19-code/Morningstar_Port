"""Cargo sample: original supplied tiles + authored integer-pixel port structures.
Everything is drawn at half world resolution, displayed at exactly 2x nearest.
No collision data is generated or modified here.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json
import random
ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'assets/tiles/p6-input'; OUT=ROOT/'assets/images/rework/p7';OUT.mkdir(parents=True,exist_ok=True)
used=set()
def tile(n):
 used.add(n);return Image.open(SRC/f'cover_{n:03}.png').convert('RGBA')
def stamp(im,n,x,y,dark=1):
 t=tile(n)
 if dark!=1:
  t=t.point(lambda v:int(v*dark)) if t.mode=='RGB' else Image.merge('RGBA',tuple(c.point(lambda v:int(v*dark)) for c in t.split()[:3])+(t.getchannel('A'),))
 im.alpha_composite(t,(int(x),int(y)))
ink='#101725';steel='#384569';light='#819aac';edge='#c2d7db';rust='#b65c49';gold='#daaa68';teal='#55b7b2'
im=Image.new('RGBA',(1216,640),'#142330');d=ImageDraw.Draw(im)
# Distant dock silhouettes, water horizon and suspended utility lines.
for x,h,w in [(0,90,140),(130,160,130),(250,110,120),(600,135,150),(750,210,100),(960,175,210)]:
 d.rectangle((x,170-h,x+w,400),fill='#1c303f');d.rectangle((x+8,173-h,x+w-8,178-h),fill='#294253')
 for wx in range(x+15,x+w-8,26):
  for wy in range(195-h,330,36):
   if (wx//26+wy//36)%5 in (0,1):d.rectangle((wx,wy,wx+8,wy+3),fill='#305565')
for x in (160,750,1060):
 d.line([(x,350),(x,55),(x+115,100),(x-50,100)],fill='#294150',width=4);d.line([(x,60),(x+100,100),(x+100,230)],fill='#294150',width=2)
d.rectangle((0,380,1216,640),fill='#172633')
for y in range(385,480,13):
 for x in range((y*19)%110,1216,170):d.rectangle((x,y,x+65,y+1),fill='#294454')
# Broad recessed loading bays, with material changes at structural boundaries.
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',16)
rng=random.Random(704)
for x0,w in [(16,288),(768,384)]:
 top=272 if x0==16 else 300
 d.rectangle((x0-8,top,x0+w+8,512),fill='#101a25')
 d.rectangle((x0,top+12,x0+w,510),fill='#2e3c4d')
 # Plated upper service fascia, no checkerboard tiling.
 for x in range(x0+4,x0+w-8,48):
  d.rectangle((x,top+14,x+43,top+53),fill='#354252',outline='#172433')
  d.line((x+2,top+16,x+39,top+16),fill='#58616d')
  for dx in (3,38):d.rectangle((x+dx,top+19,x+dx+1,top+20),fill='#89929a')
  d.rectangle((x+7,top+30,x+31,top+42),fill='#182732')
  for vy in range(top+31,top+43,3):d.line((x+8,vy,x+30,vy),fill='#47525f')
 # A single large shutter reads as an industrial volume.
 doorx=x0+48;doorw=w-100
 d.rectangle((doorx-8,top+67,doorx+doorw+8,510),fill='#0b1420')
 d.rectangle((doorx,top+74,doorx+doorw,510),fill='#2b3541')
 for y in range(top+76,507,7):
  d.line((doorx+2,y,doorx+doorw-2,y),fill='#424b54',width=2)
  d.line((doorx+2,y+3,doorx+doorw-2,y+3),fill='#182330')
 for x in (doorx-7,doorx+doorw+3):
  d.rectangle((x,top+65,x+4,511),fill='#515963')
  for y in range(top+84,505,26):d.rectangle((x+1,y,x+2,y+2),fill='#85909a')
 d.rectangle((x0-10,top-7,x0+w+10,top+7),fill='#111c28')
 d.rectangle((x0-9,top-6,x0+w+8,top-3),fill='#68717c')
 d.rectangle((x0,top+7,x0+w,top+10),fill='#080f19')
 # Service conduits and leaking corrosion follow joints, not random confetti.
 for x in (x0+14,x0+w-18):
  d.rectangle((x,top+62,x+5,511),fill='#151f2c');d.line((x+1,top+62,x+1,509),fill='#6a727a',width=2)
  for y in (top+80,top+139,494):d.rectangle((x-2,y,x+7,y+3),fill='#3d5061')
 for _ in range(40):
  x=rng.randrange(x0+3,x0+w-2);y=top+rng.choice([13,55,65]);length=rng.randrange(2,15)
  d.line((x,y,x,y+length),fill=rng.choice(['#69534a','#41484d','#1c2b38']))
 # Small warm practical lamps, muted light under the bay lintel.
 for x in (x0+42,x0+w-44):
  d.rectangle((x-7,top+56,x+9,top+62),fill=ink);d.rectangle((x-4,top+59,x+6,top+61),fill='#d7bc8a')
  d.polygon([(x-3,top+64),(x+5,top+64),(x+23,top+116),(x-21,top+116)],fill='#35404a')
 d.text((doorx+14,top+102),'B-07' if x0==16 else 'C-12',font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',30),fill='#707773')
 d.text((doorx+14,top+140),'FREIGHT / 480V',font=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',9),fill='#66737b')
# Background services: original pipes, consoles, tanks and railings.
for x in range(32,290,32):stamp(im,370,x,430,.35)
for x,n in [(36,145),(90,144),(205,31),(820,142),(960,29),(1050,26)]:
 t=tile(n);stamp(im,n,x,512-t.height,.75)
for x in range(280,740,32):stamp(im,140,x,486,.6)
# Shipping lettering is intentionally quiet environmental signage.
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',16)
d.text((40,249),'MORNINGSTAR / FREIGHT',font=font,fill='#778799')
d.text((827,277),'TRANSIT STORAGE',font=font,fill='#778799')
# Offset cargo stacks behind the active lifting lane; muted, passable background.
for x,y,w,h,c in [(383,445,91,65,'#584347'),(391,399,79,42,'#354e59'),(578,461,72,49,'#475055')]:
 d.rectangle((x,y,x+w,y+h),fill='#111c28');d.rectangle((x+3,y+3,x+w-3,y+h-3),fill=c)
 for xx in range(x+9,x+w-5,9):d.line((xx,y+6,xx,y+h-6),fill='#1e2a37',width=2);d.line((xx+2,y+6,xx+2,y+h-6),fill='#697074')
 d.rectangle((x+3,y+3,x+w-3,y+5),fill='#798181');d.text((x+12,y+11),'MP',font=font,fill='#8c9290')
# Gantry crane: back-plane structure with bolts, trusses, operator cabin and motor.
for x in (332,670):
 d.polygon([(x-8,162),(x+30,162),(x+24,490),(x+40,509),(x-24,509),(x-9,488)],fill=ink)
 d.rectangle((x-5,171,x+22,490),fill='#394855');d.rectangle((x-4,174,x,485),fill='#8a959b');d.rectangle((x+14,174,x+22,487),fill='#202e3d')
 for y in range(198,470,54):
  d.rectangle((x-9,y,x+26,y+13),fill='#182736');d.rectangle((x-7,y+1,x+24,y+3),fill='#687881')
  for xx in (x-4,x+19):d.rectangle((xx,y+6,xx+2,y+8),fill='#b0aaa0')
  d.line((x+4,y+15,x+4,y+30),fill='#73564b',width=2)
 d.polygon([(x-13,176),(x-7,182),(x-7,279),(x-30,304),(x-30,283),(x-13,262)],fill='#293b48')
 d.rectangle((x-25,492,x+41,511),fill=ink);d.rectangle((x-23,493,x+38,506),fill='#4b5760')
 for xx in range(x-19,x+33,15):d.rectangle((xx,498,xx+8,505),fill='#162431')
 for xx in (x-16,x+27):d.rectangle((xx,490,xx+3,493),fill='#aeb1a4')
# Heavy box girder with an exposed lower truss and maintenance guardrail.
d.rectangle((301,118,718,178),fill=ink);d.rectangle((305,123,714,154),fill='#665a4d');d.rectangle((305,123,714,127),fill='#b09d77');d.rectangle((305,150,714,156),fill='#2a343d')
for x in range(311,709,40):
 d.line((x,128,x,147),fill='#352f30',width=2)
 for y in (130,144):d.rectangle((x+3,y,x+4,y+1),fill='#c0b695')
 d.polygon([(x,159),(x+7,159),(x+27,171),(x+20,171)],fill='#607582')
d.rectangle((303,172,716,177),fill='#7c8e94')
for x in range(306,718,24):d.line((x,100,x,118),fill='#5e7881',width=2)
d.line((303,102,716,102),fill='#7b9096',width=2)
d.text((355,132),'MORNINGSTAR  /  40 T',font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',12),fill='#c2b594')
# Braced knees connect the beam to both columns.
for pts in [[(357,178),(410,178),(357,233)],[(670,178),(617,178),(670,233)]]:
 d.polygon(pts,fill='#253644');d.line(pts+[pts[0]],fill='#60727d',width=2)
d.rectangle((625,182,672,236),fill=ink);d.rectangle((629,186,668,224),fill='#526671');d.polygon([(632,188),(664,188),(664,214),(632,217)],fill='#366071')
d.polygon([(634,189),(649,189),(635,205)],fill='#6d969e');d.line((651,188,651,216),fill=ink,width=2);d.rectangle((632,228,665,231),fill='#b89463')
for y in range(244,485,10):d.line((703,y,712,y),fill='#627682',width=2)
d.line((702,238,702,489),fill='#384e5e',width=2);d.line((713,238,713,489),fill='#384e5e',width=2)
# Winch carriage follows the same world anchors as the live ropes.
d.rectangle((497,178,551,196),fill='#101c28');d.rectangle((500,180,548,184),fill='#a19c88')
for x in (512,532):
 d.ellipse((x-6,185,x+6,198),fill='#738490',outline=ink,width=2);d.ellipse((x-2,189,x+2,193),fill='#192736')
for x in (498,545):d.rectangle((x,174,x+5,179),fill='#182635')
# Shelter back posts are background fixtures; roof will be a separate stateful sprite.
for x in (745,900):
 d.rectangle((x,400,x+6,511),fill='#263747');d.rectangle((x,400,x+1,511),fill='#4d6374')
for x in (754,870):stamp(im,156,x,422,.6)
# Sub-deck maintenance structures stay low-contrast behind traversable space.
for x in (40,278,694,1115):
 d.rectangle((x,530,x+30,639),fill='#1e303e');d.rectangle((x+3,534,x+9,639),fill='#2b4050')
 d.polygon([(x+28,531),(x+83,531),(x+29,604)],fill='#263a49')
 d.line((x+32,535,x+76,535,x+32,594),fill='#344a56',width=2)
for y in (561,579):
 d.rectangle((0,y,1215,y+8),fill='#111f2c');d.rectangle((0,y+1,1215,y+3),fill='#2d4351')
 for x in range(60,1210,152):d.rectangle((x,y-2,x+5,y+10),fill='#354855')
for x in (160,914):
 d.rectangle((x,530,x+105,547),fill='#101d29')
 for xx in range(x+3,x+101,5):d.line((xx,532,xx,544),fill='#2e4050',width=2)
im.save(OUT/'cargo-backdrop.png')
im.crop((64,346,252,512)).save(OUT/'store-shutter.png')
# Structural deck tiles use the supplied steel cap, trimmed to its first opaque row.
for name,n in [('deck',520),('platform',554)]:
 t=tile(n);box=t.getbbox();t=t.crop((0,box[1],32,min(box[1]+16,32)));t.save(OUT/f'{name}.png')
# Physical cargo footprint is exactly 160x160 world pixels.
im=Image.new('RGBA',(80,80),ink);d=ImageDraw.Draw(im)
for y in range(4,76,32):
 for x in range(4,76,32):stamp(im,120,x,y)
d.rectangle((9,9,70,70),fill='#4b5158')
for x in range(12,70,8):
 d.rectangle((x,11,x+2,67),fill='#1b2b3a');d.line((x+3,11,x+3,67),fill='#839095')
for y in (6,69):
 d.rectangle((4,y,75,y+4),fill='#b79b64')
 for x in range(5,75,12):d.line((x,y+4,x+4,y),fill='#2b3037',width=3)
d.rectangle((2,2,77,77),outline=light,width=2);d.rectangle((6,6,73,73),outline=ink,width=2)
for x in (5,73):
 for y in (5,72):d.rectangle((x,y,x+2,y+2),fill=edge)
d.rectangle((21,29,59,53),fill='#182735',outline='#748089');d.text((25,31),'07',font=font,fill='#c8b58e')
d.rectangle((57,55,66,63),fill='#bcb8a0');d.line((58,58,65,58),fill=ink);d.line((58,60,63,60),fill=ink)
d.rectangle((0,0,79,3),fill=light);d.rectangle((0,76,79,79),fill=steel)
im.save(OUT/'cargo-load.png')
# Roof states retain an unbroken collision silhouette until destruction.
for state in ('intact','damaged'):
 im=Image.new('RGBA',(176,16),ink);d=ImageDraw.Draw(im)
 d.rectangle((0,0,175,2),fill=edge);d.rectangle((1,3,174,12),fill=steel);d.rectangle((0,13,175,15),fill=light)
 for x in range(4,174,16):
  d.line((x,4,x+10,11),fill='#60748c',width=2);d.rectangle((x,1,x+1,2),fill='#526175')
 for x in (6,162):d.rectangle((x,9,x+6,11),fill=teal)
 if state=='damaged':
  for x in (37,99,140):d.line([(x,2),(x+3,5),(x-1,8),(x+8,13)],fill=ink,width=3);d.line([(x+2,3),(x+5,5),(x+1,8)],fill=rust,width=1)
  for x in (6,162):d.rectangle((x,9,x+6,11),fill='#ee8b57')
 im.save(OUT/f'shelter-{state}.png')
im=Image.new('RGBA',(176,16));d=ImageDraw.Draw(im)
for x,h in [(5,8),(28,5),(57,11),(82,7),(112,4),(143,9)]:
 d.polygon([(x,15),(x+3,15-h),(x+15,12-h),(x+24,15)],fill=steel,outline=ink);d.line((x+4,15-h,x+14,12-h),fill=light,width=2)
im.save(OUT/'shelter-rubble.png')
(OUT/'manifest.json').write_text(json.dumps({'source':'assets/tiles/p6-input','sourceTiles':sorted(used),'worldScale':2,'sampleBounds':{'x':1472,'y':2048,'width':2432,'height':1280},'notes':'Original supplied tiles composited with authored gantry, load frame and three-state shelter. No geometry changes.'},indent=2))
print('P7 cargo artwork generated:',len(used),'supplied tiles referenced')

