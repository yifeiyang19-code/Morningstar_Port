"""Original-pixel blue mech kit and three review-only signal poses. No AI redraw."""
from pathlib import Path
import json, math
import numpy as np
from PIL import Image, ImageDraw
R=Path(__file__).resolve().parents[2]; O=R/'assets/vfx/scavenger'; O.mkdir(exist_ok=True)
src=Image.open(R/'assets/images/boss/blue_idle.png').convert('RGBA').crop((0,0,96,96))
# Disjoint visible ownership; back-to-front order is explicit. Coordinates in original pixels.
def poly(points):
 m=Image.new('L',(96,96));ImageDraw.Draw(m).polygon(points,fill=255);return m
regions=[
 ('weapon',[(43,43),(64,43),(64,46),(71,46),(71,55),(66,55),(66,61),(40,61),(40,46)]),
 ('right_upper_arm',[(25,46),(40,46),(40,61),(25,61)]),
 ('left_foot',[(0,79),(29,79),(29,95),(0,95)]),
 ('right_foot',[(30,79),(95,79),(95,95),(30,95)]),
 ('left_shin',[(0,68),(29,68),(29,78),(0,78)]),
 ('right_shin',[(30,68),(95,68),(95,78),(30,78)]),
 ('left_thigh',[(16,61),(29,61),(29,67),(16,67)]),
 ('right_thigh',[(38,61),(51,61),(51,67),(38,67)]),
 ('head',[(29,30),(52,30),(52,45),(29,45)]),
 ('thruster',[(6,30),(23,30),(23,45),(19,49),(6,49)]),
 ('left_arm',[(8,46),(24,46),(24,60),(8,60)]),
]
remaining=src.copy();parts={}
for name,points in regions:
 mask=poly(points); part=Image.new('RGBA',(96,96));part.paste(remaining,(0,0),mask);remaining.paste((0,0,0,0),(0,0),mask);parts[name]=part
parts['torso']=remaining
neutral=Image.new('RGBA',(96,96))
for name,part in parts.items():part.save(O/'rig'/f'{name}.png');neutral.alpha_composite(part)
assert neutral.tobytes()==src.tobytes()
neutral.save(O/'rig/neutral-reassembled.png')
base=Image.new('RGBA',(128,128));base.alpha_composite(neutral,(16,16));base.save(O/'neutral.png')
palette=sorted(set(src.get_flattened_data())-{(0,0,0,0)})
# Scale2x three times is RotSprite's edge-aware 8x enlargement, followed by rotation and nearest reduction.
def scale2(im):
 a=np.array(im); p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge'); E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2)
 ok=~eq(B,H)&~eq(D,F); out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def rot(part,angle,pivot):
 if not angle:return part.copy()
 im=part
 for _ in range(3):im=scale2(im)
 return im.rotate(angle,Image.Resampling.NEAREST,center=(pivot[0]*8,pivot[1]*8)).resize((96,96),Image.Resampling.NEAREST)
def paste(canvas,part,dx=0,dy=0):canvas.alpha_composite(part,(16+round(dx),16+round(dy)))
def ik(hip,ankle,L1,L2,side):
 dx,dy=ankle[0]-hip[0],ankle[1]-hip[1];d=math.hypot(dx,dy);q=(L1*L1-L2*L2+d*d)/(2*d);h=math.sqrt(max(0,L1*L1-q*q))
 return (hip[0]+dx*q/d+side*dy*h/d,hip[1]+dy*q/d-side*dx*h/d)
def angle(a,b):return math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))
# Joint underpainting: locked-palette patches underneath moving armor. No connector stretching.
ink=(34,42,92,255);steel=(55,68,110,255)
feet={'left':((24,62),(22,70),(20,81),-1),'right':((41,62),(47,70),(43,81),1)}
frames=[];checks=[]
for label,sink,armangle,recoil in [('lower',4,0,0),('raise',2,90,0),('fire',4,90,-2)]:
 c=Image.new('RGBA',(128,128)); joints=[]
 for side,(hip,knee,ankle,sign) in feet.items():
  hp=(hip[0]+recoil,hip[1]+sink);l1=math.dist(hip,knee);l2=math.dist(knee,ankle);kn=ik(hp,ankle,l1,l2,sign)
  joints.append({'side':side,'hip':hp,'knee':kn,'ankle':ankle,'lengths':[l1,l2]})
  d=ImageDraw.Draw(c)
  for pt in [hp,kn,ankle]:d.ellipse((pt[0]+14,pt[1]+14,pt[0]+18,pt[1]+18),fill=ink)
  paste(c,rot(parts[side+'_thigh'],angle(hip,knee)-angle(hp,kn),hip),hp[0]-hip[0],hp[1]-hip[1])
  paste(c,rot(parts[side+'_shin'],angle(knee,ankle)-angle(kn,ankle),ankle))
  paste(c,parts[side+'_foot'])
 # torso / head stay rigid relative to one another; lowered pelvis is carried by articulated legs.
 for name in ['torso','thruster','left_arm','head']:paste(c,parts[name],recoil,sink)
 # Fill original arm's occluded torso using neighboring armor pixels, then cover by new arm/shoulder.
 d=ImageDraw.Draw(c);d.rectangle((41+recoil,62+sink,55+recoil,75+sink),fill=ink)
 d.rectangle((43+recoil,63+sink,47+recoil,72+sink),fill=steel)
 if armangle:
  # Pre-baked cardinal weapon version: exact 90 degree orientation, no interpolated giant swing.
  paste(c,rot(parts['right_upper_arm'],35,(28,50)),recoil+2,sink-1)
  paste(c,rot(parts['weapon'],90,(40,52)),recoil-1,sink-7)
  # Two collar halves translated outward expose the existing emitter aperture; no scaling.
  if label=='fire':
   # aperture lips reuse the weapon's source metal strips
   lip=src.crop((57,46,60,54)).transpose(Image.Transpose.ROTATE_90)
   c.alpha_composite(lip,(49+recoil,31+sink));c.alpha_composite(lip,(62+recoil,31+sink))
 else:
  paste(c,parts['right_upper_arm'],recoil,sink);paste(c,parts['weapon'],recoil,sink)
 assert c.getbbox()[3]<=112
 assert set(c.get_flattened_data())-{(0,0,0,0)}<=set(palette)
 for j in joints:
  assert abs(math.dist(j['hip'],j['knee'])-j['lengths'][0])<1e-6
  assert abs(math.dist(j['knee'],j['ankle'])-j['lengths'][1])<1e-6
 # Foot contact pixels are fixed (same original foot cels, no transform).
 for side in feet:
  mask=parts[side+'_foot'].getchannel('A'); original=src.crop((0,85,96,96)); pose=c.crop((16,101,112,112))
  assert pose.tobytes()==original.tobytes()
 c.save(O/f'{label}.png');frames.append(c);checks.append({'pose':label,'joints':joints,'opaqueBounds':c.getbbox()})
sheet=Image.new('RGBA',(384,128))
for i,f in enumerate(frames):sheet.alpha_composite(f,(128*i,0))
sheet.save(O/'keyposes.png')
kit={'source':'assets/images/boss/blue_idle.png frame 0','neutralDifferentPixels':0,'palette':palette,'parts':list(parts),'pivotAndLimits':{'head':[[39,43],[-8,8]],'torso':[[33,62],[-8,8]],'right_upper_arm':[[28,50],[-20,95]],'weapon':[[40,52],[0,90]],'left_arm':[[20,49],[-20,35]],'thruster':[[18,39],[0,0]],'left_thigh':[[24,62],[-45,45]],'left_shin':[[22,70],[-45,45]],'left_foot':[[20,81],[0,0]],'right_thigh':[[41,62],[-45,45]],'right_shin':[[47,70],[-45,45]],'right_foot':[[43,81],[0,0]]},'checks':checks,'method':'Original pixels / disjoint neutral reconstruction / Scale2x x3 RotSprite / locked palette / fixed feet / two-link IK'}
(O/'rig/kit.json').write_text(json.dumps(kit,indent=2),encoding='utf-8')
print('PASS neutral difference 0; three poses; palette; sole pixels; mathematical joint lengths; ground clearance')
