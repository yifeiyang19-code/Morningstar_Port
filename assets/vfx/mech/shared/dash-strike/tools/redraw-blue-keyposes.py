"""Blue-only pixel redraw. New raster contours, not transformed old sprites.
Original images provide design reference and locked palette only.
"""
raise SystemExit('Rejected full-redraw workflow disabled. Use build-minimal-keyposes.py with approved original components.')
from pathlib import Path
import json, math, hashlib
from PIL import Image, ImageDraw, ImageFont
P=Path.cwd()/'assets/vfx/mech/shared/dash-strike'
COLORS={'k':(0,0,0,255),'o':(34,42,92,255),'b':(51,104,220,255),'d':(55,68,110,255),'p':(56,0,44,255),'c':(61,171,234,255),'m':(86,106,137,255),'e':(91,236,241,255),'l':(139,171,191,255),'h':(204,226,225,255)}
# Every contour and surface below is newly authored on the native pixel grid.
commands={};frames={};details={}
class Pixels:
 def __init__(self,name):self.name=name;self.im=Image.new('RGBA',(192,192));self.d=ImageDraw.Draw(self.im);self.ops=[]
 def poly(self,color,pts):self.d.polygon(pts,fill=COLORS[color]);self.ops.append({'polygon':pts,'color':color})
 def box(self,color,r):self.d.rectangle(r,fill=COLORS[color]);self.ops.append({'rectangle':r,'color':color})
 def dot(self,color,x,y):self.d.point((x,y),fill=COLORS[color]);self.ops.append({'pixel':[x,y],'color':color})
 def glyph(self,rows,x,y):
  for yy,row in enumerate(rows):
   for xx,v in enumerate(row):
    if v!='.':self.dot(v,x+xx,y+yy)
 def save(self):
  self.im.save(P/('blue-'+self.name+'.png'));frames[self.name]=self.im;commands[self.name]=self.ops
# Cold cyan open ankle rim, newly plotted; no source part is pasted.
RIM=[
'....ceeeecc....',
'..ceeeeeeeec...',
'.ceeecllllmee..',
'ceeeldddddmlce.',
'eeeod....odlce.',
'eeod......omce.',
'eed........mce.',
'eeo........mcc.',
'ceod......odcc.',
'ceelod..oodlc..',
'.ceeemmmmlcc...',
'..ceeeeeccc....',
'....ccccc......']
def ankle(q,x,y):q.glyph(RIM,x,y)
def bolt(q,x,y):
 q.box('o',(x,y,x+3,y+3));q.box('l',(x+1,y+1,x+2,y+2));q.dot('d',x+2,y+2)
def helmet(q,x,y,kind):
 # Same original 23px helmet width. Pose-specific stepped planes, face right.
 contours={
 'a0':[(0,4),(4,0),(13,0),(13,1),(17,1),(17,3),(20,3),(20,5),(23,5),(23,14),(21,17),(1,17),(0,14)],
 'dash':[(0,5),(4,1),(8,0),(15,0),(15,2),(19,2),(19,4),(22,4),(23,6),(23,14),(20,17),(2,17),(0,14)],
 'brake':[(0,4),(3,1),(6,0),(14,0),(14,2),(18,2),(18,4),(22,4),(23,7),(23,14),(20,17),(1,17),(0,14)]}
 add=lambda pts:[(xx+x,yy+y) for xx,yy in pts]
 q.poly('o',add(contours[kind]));q.poly('m',add([(2,5),(5,2),(12,2),(17,4),(17,7),(21,7),(21,10),(2,10)]))
 q.poly('l',add([(5,3),(11,2),(14,4),(14,6),(19,6),(19,8),(6,8),(3,7)]));q.box('h',(x+6,y+3,x+11,y+3))
 q.box('d',(x+1,y+9,x+7,y+15));q.box('o',(x+7,y+9,x+22,y+14));q.box('c',(x+9,y+10,x+20,y+12));q.box('e',(x+10,y+10,x+20,y+10));q.box('l',(x+8,y+14,x+19,y+15));q.box('p',(x+21,y+12,x+22,y+16));q.box('b',(x+2,y+11,x+4,y+14))
 # Material borders separate face from the leading shoulder.
 q.dot('h',x+7,y+14);bolt(q,x+3,y+7)
def handguard(q,x,y,kind):
 # Thick, twin-port forearm inherited in design, independently redrawn pixels.
 pts={'a0':[(0,4),(4,1),(13,1),(17,4),(19,4),(19,14),(15,17),(1,17),(0,14)],'dash':[(0,3),(4,0),(13,0),(16,3),(20,3),(20,13),(17,16),(1,16),(0,13)],'brake':[(0,3),(3,0),(12,0),(16,4),(17,4),(17,14),(12,17),(1,17),(0,14)]}[kind]
 q.poly('o',[(a+x,b+y) for a,b in pts]);q.poly('m',[(x+2,y+4),(x+5,y+2),(x+11,y+2),(x+14,y+5),(x+14,y+13),(x+3,y+14)])
 q.box('l',(x+3,y+4,x+6,y+11));q.box('h',(x+3,y+4,x+4,y+10));q.box('d',(x+10,y+4,x+14,y+14));q.box('p',(x+14,y+6,x+16,y+13))
 for yy in [6,12]:q.box('o',(x+16,y+yy-1,x+19,y+yy+2));q.box('c',(x+18,y+yy,x+19,y+yy+1));q.dot('e',x+19,y+yy)
 bolt(q,x+8,y+5)
def backpack(q,kind):
 # Swept outer housings are drawn separately for each pose, not rotated.
 if kind=='a0':
  q.poly('o',[(61,84),(67,78),(76,78),(81,83),(79,93),(74,101),(64,99),(59,92)])
  q.poly('m',[(64,84),(69,80),(75,80),(78,84),(75,93),(72,97),(64,94)])
  q.poly('l',[(66,84),(70,81),(74,81),(75,84),(70,88),(64,87)])
  q.poly('c',[(60,88),(63,84),(65,84),(62,89),(62,94),(67,96),(67,99),(62,98),(59,94)])
  q.box('e',(61,88,62,92));q.box('d',(68,88,75,94));bolt(q,70,83)
 elif kind=='dash':
  q.poly('o',[(55,73),(68,72),(82,79),(86,87),(79,94),(67,91),(57,83),(51,81)])
  q.poly('m',[(57,75),(67,75),(79,81),(81,85),(76,90),(67,88),(58,81)])
  q.poly('l',[(58,75),(66,75),(75,80),(71,82),(63,79)]);q.box('h',(59,75,65,75))
  q.poly('c',[(52,78),(57,78),(64,82),(62,85),(56,83),(52,82)]);q.poly('e',[(53,79),(57,79),(61,82),(59,82)])
  q.poly('d',[(68,80),(77,83),(77,88),(73,89),(66,86)]);bolt(q,68,78)
 else:
  q.poly('o',[(57,72),(64,67),(73,67),(80,74),(77,84),(72,90),(61,88),(55,80)])
  q.poly('m',[(60,74),(65,70),(72,70),(76,75),(74,83),(69,86),(62,84)])
  q.poly('l',[(63,72),(66,70),(71,70),(73,73),(68,76),(62,75)])
  q.poly('c',[(57,77),(59,73),(62,72),(61,78),(59,81),(63,85),(62,88),(57,84),(55,80)])
  q.box('e',(57,77,58,80));q.box('d',(65,78,72,84));bolt(q,66,73)
# A0: broad planted stance, hip visibly down and behind the forward sole.
q=Pixels('a0')
q.poly('o',[(80,101),(88,100),(103,106),(105,113),(98,117),(88,110),(80,109)])
q.poly('d',[(84,103),(89,103),(101,108),(101,112),(97,113),(87,108)])
q.poly('l',[(88,103),(93,104),(101,108),(99,110),(91,107)])
q.poly('o',[(96,109),(106,110),(111,117),(108,122),(99,121),(95,115)])
q.poly('d',[(99,112),(104,112),(107,117),(106,120),(101,119)])
q.poly('b',[(102,113),(105,114),(108,118),(106,119),(103,117)])
# Far foot, then the heavier near foot.
q.poly('o',[(100,119),(108,116),(117,119),(122,123),(125,124),(125,127),(103,127),(98,124)])
q.poly('m',[(103,121),(109,119),(115,121),(119,124),(121,124),(121,125),(104,125)])
q.box('l',(106,124,115,124));q.box('d',(107,126,123,126));q.box('c',(100,121,102,123))
q.poly('o',[(70,104),(78,105),(78,112),(69,118),(61,117),(60,111)])
q.poly('m',[(70,107),(74,108),(72,112),(66,115),(63,113),(65,110)])
q.poly('o',[(62,114),(70,116),(70,122),(64,126),(58,123),(58,117)])
q.poly('d',[(61,116),(66,118),(66,121),(62,123),(60,121)]);q.box('b',(63,117,65,120))
ankle(q,56,110)
q.poly('o',[(55,122),(61,120),(67,121),(75,123),(78,125),(78,127),(57,127),(53,125)])
q.poly('m',[(58,123),(63,122),(68,123),(73,124),(74,125),(58,125)]);q.box('l',(59,123,64,123));q.box('c',(55,123,56,124));q.box('d',(58,126,76,126))
backpack(q,'a0')
q.poly('o',[(71,96),(81,95),(89,99),(87,109),(82,115),(70,114),(65,106)])
q.poly('d',[(70,103),(78,98),(85,101),(84,109),(79,112),(71,111)])
q.poly('m',[(77,104),(87,106),(87,113),(81,117),(73,115),(72,111)])
q.box('l',(74,110,77,114));q.box('h',(74,110,75,113));q.poly('p',[(85,108),(90,111),(86,116),(82,114)])
# New crouched torso facets.
q.poly('o',[(74,91),(78,86),(91,86),(98,90),(100,94),(100,103),(94,108),(79,108),(74,104)])
q.poly('d',[(77,92),(81,88),(91,88),(96,92),(98,95),(98,101),(92,106),(81,106),(76,102)])
q.poly('m',[(78,92),(81,90),(88,90),(89,103),(86,106),(79,104)])
q.poly('l',[(80,92),(82,90),(86,90),(86,102),(83,104),(80,103)])
q.poly('h',[(81,92),(82,91),(83,91),(82,102),(81,102)])
q.poly('o',[(91,92),(97,93),(98,100),(93,106),(89,105),(89,100)])
q.box('c',(93,95,95,96));q.box('e',(93,95,95,95));q.box('c',(92,100,94,101));q.box('e',(92,100,93,100))
# Front shoulder and tucked forearm remain distinct.
q.poly('o',[(98,90),(107,90),(113,95),(110,102),(101,104),(96,98)])
q.poly('m',[(100,92),(106,92),(109,95),(107,98),(102,99),(99,96)])
q.poly('l',[(101,92),(106,92),(107,94),(103,95),(100,94)])
q.poly('p',[(106,100),(112,98),(116,102),(114,107),(108,107)])
handguard(q,106,97,'a0');helmet(q,88,76,'a0')
q.save()
details['a0']={'hip':[77,114],'shoulder':[93,94],'head':[100,85],'feet':[{'x':66,'y':128},{'x':116,'y':128}],'grip':[120,105],'bodyLeanDegrees':38.66,'purpose':'Low crouch; rear-loaded hip; firm forward sole; torso probes right.'}
# B: 45 degree trunk, leading pauldron/forearm, straight trailing push leg.
q=Pixels('dash')
# Rear leg is a continuous diagonal, not folded below the torso.
q.poly('o',[(85,99),(93,103),(89,108),(79,112),(74,108),(78,102)])
q.poly('m',[(84,102),(89,104),(86,106),(79,109),(77,107)])
q.poly('l',[(83,102),(86,103),(84,104),(79,107),(77,107)])
q.poly('o',[(77,105),(84,111),(73,120),(64,122),(61,117),(66,111)])
q.poly('d',[(76,109),(79,112),(71,117),(66,119),(64,116),(68,113)])
q.poly('b',[(72,112),(77,111),(77,113),(70,116),(67,116)])
q.poly('c',[(75,113),(76,113),(71,116),(68,117),(67,117)])
ankle(q,59,114)
q.poly('o',[(54,123),(62,120),(71,121),(76,124),(77,127),(54,127),(51,126)])
q.poly('m',[(56,124),(62,123),(69,123),(73,125),(57,125)]);q.box('l',(58,124,63,124));q.box('d',(56,126,75,126))
# Front knee carried forward, foot clears the common floor.
q.poly('o',[(94,100),(101,99),(112,101),(114,107),(105,110),(96,108)])
q.poly('m',[(98,102),(103,101),(109,103),(108,106),(103,107),(99,106)]);q.box('l',(101,102,106,102))
q.poly('o',[(104,105),(111,103),(119,111),(117,116),(108,117),(104,112)])
q.poly('d',[(107,107),(110,106),(116,112),(114,114),(110,113)]);q.poly('b',[(112,108),(115,110),(116,112),(114,113)])
ankle(q,107,109)
q.poly('o',[(111,118),(120,115),(128,117),(131,120),(128,123),(112,123),(108,121)])
q.poly('m',[(113,119),(120,117),(126,119),(127,121),(113,121)]);q.box('l',(114,119,119,119));q.box('d',(113,122,127,122))
backpack(q,'dash')
q.poly('o',[(87,96),(100,97),(108,103),(101,110),(86,108),(79,102)])
q.poly('m',[(87,99),(96,99),(102,103),(99,106),(88,105),(83,102)])
q.poly('l',[(86,99),(91,99),(90,104),(85,103)]);q.poly('p',[(99,100),(106,103),(101,108),(97,105)])
# Torso newly drawn on a diagonal; head is independently readable.
q.poly('o',[(88,80),(102,80),(110,84),(118,88),(118,95),(109,103),(96,103),(85,99),(85,87)])
q.poly('d',[(90,83),(101,82),(108,86),(115,90),(115,94),(107,100),(96,101),(88,97),(87,88)])
q.poly('m',[(92,84),(101,84),(104,87),(100,93),(97,100),(91,100),(89,95)])
q.poly('l',[(93,86),(99,85),(100,87),(97,92),(95,98),(92,99),(91,94)])
q.poly('h',[(94,84),(96,83),(97,84),(94,93),(92,95)])
q.poly('o',[(102,87),(109,89),(110,94),(105,102),(100,101),(99,95)])
q.box('c',(104,90,107,91));q.box('e',(104,90,106,90));q.box('c',(103,96,105,97));q.dot('e',103,96)
# Leading shoulder shields the head without swallowing its outline.
q.poly('o',[(116,79),(125,80),(132,85),(134,91),(129,96),(118,94),(112,88)])
q.poly('m',[(118,82),(124,82),(129,85),(130,89),(126,92),(119,91),(116,87)])
q.poly('l',[(119,82),(123,82),(127,85),(124,86),(118,85)]);q.box('h',(119,82,121,82));bolt(q,126,86)
q.poly('p',[(125,93),(132,91),(136,95),(133,101),(126,100)])
handguard(q,124,91,'dash');q.poly('o',[(113,79),(119,78),(122,83),(118,88),(112,85)]);q.box('m',(115,81,117,85));helmet(q,113,65,'dash')
q.save()
details['dash']={'hip':[91,105],'shoulder':[112,84],'head':[125,74],'feet':[{'x':64,'y':128}],'raisedFootBottom':124,'grip':[138,99],'bodyLeanDegrees':45.0,'leadingArmorX':145,'rearLegAxis':[[87,102],[80,106],[70,113]],'purpose':'45 degree forward drive; front shoulder/arm leads; trailing leg extends; back housing sweeps left.'}
# D: front heel well ahead of the hip; mass sits rearward while torso pitches forward.
q=Pixels('brake')
q.poly('o',[(74,100),(82,101),(80,108),(73,115),(65,114),(65,108)])
q.poly('m',[(74,103),(77,104),(75,108),(70,111),(67,110),(68,107)]);q.poly('l',[(73,103),(75,104),(71,108),(68,108)])
q.poly('o',[(65,110),(72,114),(71,121),(65,126),(58,123),(58,115)])
q.poly('d',[(63,114),(68,116),(67,121),(63,123),(61,119)]);q.box('b',(64,116,66,119))
ankle(q,56,111)
q.poly('o',[(58,123),(64,120),(74,122),(82,125),(82,127),(58,127),(54,125)])
q.poly('m',[(60,123),(65,122),(72,124),(77,125),(60,125)]);q.box('l',(60,123,64,123));q.box('d',(60,126,80,126))
# A nearly straight bracing front leg, angled down and forward.
q.poly('o',[(85,100),(95,101),(105,109),(102,116),(93,112),(84,108)])
q.poly('m',[(88,103),(93,104),(101,110),(99,112),(94,108),(88,107)]);q.poly('l',[(89,103),(92,104),(99,109),(98,110),(92,107)])
q.poly('o',[(98,109),(105,110),(115,119),(111,124),(102,121),(96,115)])
q.poly('d',[(100,113),(103,113),(111,119),(109,122),(104,119)]);q.poly('b',[(105,116),(107,117),(111,120),(108,121)])
ankle(q,105,111)
q.poly('o',[(110,122),(117,119),(127,122),(133,125),(134,127),(110,127),(106,125)])
q.poly('m',[(113,123),(118,122),(125,124),(128,125),(112,125)]);q.box('l',(114,123,119,123));q.box('d',(112,126,132,126))
backpack(q,'brake')
q.poly('o',[(69,94),(79,92),(89,96),(93,104),(84,110),(71,108),(65,103)])
q.poly('m',[(71,97),(78,95),(85,98),(88,103),(83,107),(73,105),(68,102)])
q.box('l',(72,99,76,104));q.box('h',(72,99,73,103));q.poly('p',[(84,98),(92,104),(87,109),(82,104)])
q.poly('o',[(74,84),(80,78),(94,78),(102,82),(106,87),(106,95),(100,101),(83,101),(73,96),(73,88)])
q.poly('d',[(77,85),(82,81),(93,80),(99,84),(103,88),(103,93),(97,99),(84,99),(76,94),(76,88)])
q.poly('m',[(81,84),(89,83),(93,85),(91,97),(88,99),(81,96),(80,89)])
q.poly('l',[(83,85),(87,84),(89,85),(88,95),(86,97),(82,96),(82,90)])
q.poly('h',[(85,83),(87,83),(85,92),(83,93)])
q.poly('o',[(93,87),(99,87),(101,93),(97,99),(91,98),(90,93)])
q.box('c',(94,89,97,90));q.box('e',(94,89,96,89));q.box('c',(94,95,96,96));q.dot('e',94,95)
q.poly('o',[(102,82),(110,82),(117,87),(115,94),(106,96),(99,91)])
q.poly('m',[(104,84),(109,84),(114,88),(112,91),(107,93),(103,89)])
q.poly('l',[(105,84),(109,85),(110,87),(106,88),(103,87)])
# Arm gathered inward into a braking brace, not a forward gun aim.
q.poly('p',[(101,91),(107,92),(105,99),(97,101),(93,97)])
handguard(q,89,91,'brake');helmet(q,91,61,'brake')
q.save()
details['brake']={'hip':[82,105],'shoulder':[98,83],'head':[103,70],'feet':[{'x':68,'y':128},{'x':125,'y':128}],'grip':[102,99],'bodyLeanDegrees':36.03,'frontFootAheadOfHip':43,'skidSpace':{'x':105,'y':128,'width':45,'height':24},'purpose':'Front leg reaches to brake; hip sits behind it; torso is carried forward before later recoil. Foot FX remain separate.'}
# All body bitmaps are complete redraws at native size. No image-generation tool,
# source sprite paste, source rotation, shear, affine mapping or body stretch.
for name,im in frames.items():
 assert set(im.get_flattened_data())-{(0,0,0,0)}<=set(COLORS.values())
 b=im.getbbox();assert b and b[0]>0 and b[2]<192 and b[1]>0 and b[3]==128,(name,b)
 sh=Image.new('RGBA',(192,192),(0,0,0,0));sh.putalpha(im.getchannel('A'));sh.save(P/'source'/('blue-'+name+'-silhouette.png'))
 details[name]['bounds']={'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]}
 details[name]['sourceGroundY']=128
sheet=Image.new('RGBA',(576,192))
for i,name in enumerate(['a0','dash','brake']):sheet.alpha_composite(frames[name],(i*192,0))
sheet.save(P/'blue-keys.png')
(P/'source/blue-keypose-pixels.json').write_text(json.dumps({'palette':COLORS,'frames':commands},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(P/'source/blue-keypose-landmarks.json').write_text(json.dumps(details,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# One sheet contains enlarged, exact game-sized and black silhouette views.
board=Image.new('RGB',(1920,1080),(229,233,236));d=ImageDraw.Draw(board);font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
d.text((35,19),'蓝色本体 · A0 蓄力 / B 冲刺 / D 急停',font=font(30),fill=(33,47,62))
d.text((35,63),'重新绘制的关键姿势待确认  |  全部朝右  |  地面统一  |  固定 25/6 · 0.48 镜头',font=font(19),fill=(79,94,108))
labels={'a0':('A0 蓄力','下蹲后压，前脚踏实，上身前探'),'dash':('B 冲刺','45°前倾，前肩领冲，后腿蹬直'),'brake':('D 急停','髋部后坐，前脚伸出制动，保留惯性前倾')}
def put(im,cx,ground,k):
 z=im.resize((192*k,192*k),Image.Resampling.NEAREST);board.paste(z,(round(cx-96*k),round(ground-128*k)),z)
for col,name in enumerate(['a0','dash','brake']):
 x=25+col*630;d.rounded_rectangle((x,109,x+600,1038),radius=8,fill=(247,249,250),outline=(183,193,201),width=2)
 d.text((x+25,129),labels[name][0],font=font(28),fill=(39,64,86));d.text((x+25,177),labels[name][1],font=font(19),fill=(95,113,127))
 # Ground does not enter the actor image.
 d.line((x+25,586,x+575,586),fill=(130,149,163),width=2);put(frames[name],x+295,586,4)
 d.text((x+205,607),'大图：原像素 ×4',font=font(18),fill=(89,110,124))
 d.line((x+22,824,x+578,824),fill=(130,149,163),width=2);put(frames[name],x+165,824,2)
 black=Image.open(P/'source'/('blue-'+name+'-silhouette.png')).convert('RGBA');put(black,x+440,824,2)
 d.text((x+46,847),'实机大小：原像素 ×2',font=font(18),fill=(62,81,95));d.text((x+360,847),'纯黑剪影 ×2',font=font(18),fill=(62,81,95))
 if name=='brake':d.text((x+110,899),'脚底下方 24px 留给独立擦痕层',font=font(18),fill=(109,125,137))
 else:d.text((x+83,899),'同一地面线 · 不按包围盒重新缩放',font=font(18),fill=(109,125,137))
 d.text((x+45,966),'尚未制作拖影、中间帧或紫 / 绿版本',font=font(18),fill=(120,133,143))
board.save(P/'source/keyposes-review.png')
print('Redrawn three blue poses. Bounds:',{n:im.getbbox() for n,im in frames.items()})
