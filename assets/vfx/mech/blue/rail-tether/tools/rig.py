"""Blue rail tether: original-pixel key poses only. Run from repository root."""
from pathlib import Path
import json,math,shutil
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path.cwd();O=R/'assets/vfx/mech/blue/rail-tether';K=R/'assets/vfx/mech/blue/kit';A=R/'assets/vfx/mech/blue/anchor-sweep/rig'
K=O/'rig';A=O/'rig'
kit={'parts':['weapon','right_upper_arm','left_foot','right_foot','left_shin','right_shin','left_thigh','right_thigh','head','thruster','left_arm','torso']};palette=set(Image.open(O/'palettes/blue.png').convert('RGBA').get_flattened_data())-{(0,0,0,0)}
parts={n:Image.open(K/(n+'.png')).convert('RGBA') for n in kit['parts']}
neutral=Image.new('RGBA',(96,96))
for n in kit['parts']:neutral.alpha_composite(parts[n])
original=Image.open(O/'source/original-idle.png').convert('RGBA')
diff=int(np.any(np.array(neutral)!=np.array(original),axis=2).sum());assert diff==0
upper=Image.open(O/'rig/upper-arm.png').convert('RGBA');fore=Image.open(O/'rig/forearm.png').convert('RGBA')
raw=Image.open(O/'rig/gripping-hand.png').convert('RGBA');hand=Image.new('RGBA',(96,96));hand.alpha_composite(raw,(50,46))
# Existing front armor tips translate apart; cyan palm port stays at its wrist.
palm=hand.copy();palm.paste((0,0,0,0),(59,46,66,60));palm.alpha_composite(hand.crop((59,46,66,53)),(59,44));palm.alpha_composite(hand.crop((59,53,66,60)),(59,55))
cap=Image.new('RGBA',(96,96));cap.alpha_composite(Image.open(O/'rig/joint-underpaint.png').convert('RGBA'),(31,60))
bodybase=parts['torso'].copy()
for n in ['torso-occlusion','thruster','head']:bodybase.alpha_composite(Image.open(K/(n+'.png')).convert('RGBA'))
chest=parts['right_upper_arm'];left=chest.copy();left.paste((0,0,0,0),(32,0,96,96));right=chest.copy();right.paste((0,0,0,0),(0,0,32,96))
bodycache={}
def body(opening):
 if opening not in bodycache:
  b=bodybase.copy()
  if opening:
   b.alpha_composite(chest.crop((30,49,35,54)),(31,49));b.alpha_composite(chest.crop((30,55,35,60)),(31,55))
  b.alpha_composite(left,(-opening,0));b.alpha_composite(right,(opening,0));bodycache[opening]=b
 return bodycache[opening]
off=np.array([48.,32.]);cache={}
def vec(v,a):
 a=math.radians(a);x,y=v;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
def deg(v):return math.degrees(math.atan2(v[1],v[0]))
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2)
 ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def place(c,im,pivot,target,angle=0):
 token=(id(im),round(angle,6));angle=round(angle,6)
 if token not in cache:
  z=Image.new('RGBA',(192,192));z.alpha_composite(im,(48,32))
  if angle:
   for _ in range(3):z=scale2(z)
   z=z.rotate(-angle,Image.Resampling.NEAREST,center=tuple((np.array(pivot)+off)*8)).resize((192,192),Image.Resampling.NEAREST)
  cache[token]=z
 c.alpha_composite(cache[token],tuple(np.rint(np.array(target)-pivot).astype(int)))
poses=[dict(id='gather',label='吸附',lean=-10,shift=[0,-12],chestOpen=2,near=[-12,-8,-30],far=[-165,-173,-150]),dict(id='lock',label='锁定',lean=-3,shift=[0,-12],chestOpen=1,near=[-48,45,0],far=[95,-150,65]),dict(id='fire',label='发射',lean=-15,shift=[-4,-13],chestOpen=2,near=[-15,-2,0],far=[95,-150,65])]
def render(s):
 c=Image.new('RGBA',(192,192));origin=np.array([33.,62.])+s['shift'];tx=lambda p:origin+vec(np.array(p)-[33.,62.],s['lean']);legs=[];arms=[]
 for side,hip,knee,ankle,ta,sa,fa in [('left',(24,62),(22,70),(20,81),-10,32,-12),('right',(41,62),(47,70),(43,81),15,30,10)]:
  hp=tx(hip);a1=deg(np.array(knee)-hip)+ta;a2=deg(np.array(ankle)-knee)+sa;l1=math.dist(hip,knee);l2=math.dist(knee,ankle);kn=hp+vec((l1,0),a1);ap=kn+vec((l2,0),a2)
  for pt in [hp,kn]:place(c,cap,(33,62),pt)
  place(c,parts[side+'_thigh'],hip,hp,ta);place(c,parts[side+'_shin'],knee,kn,sa);place(c,parts[side+'_foot'],ankle,ap,fa)
  legs.append({'id':side,'hip':(hp+off).tolist(),'knee':(kn+off).tolist(),'ankle':(ap+off).tolist(),'lengths':[l1,l2]})
 palms=[];sockets={}
 for side,sh0 in [('far',(27,50)),('near',(43,47))]:
  sh=tx(sh0);ua,fa,pa=s[side];el=sh+vec((12,0),ua);wr=el+vec((16,0),fa)
  layer=Image.new('RGBA',(192,192));place(layer,upper,(28,50),sh,ua);place(layer,fore,(40,52),el,fa)
  if side=='far':c.alpha_composite(layer);place(c,body(s['chestOpen']),(33,62),origin,s['lean'])
  else:c.alpha_composite(layer)
  h=Image.new('RGBA',(192,192));place(h,palm,(54,53),wr,pa);palms.append(h)
  emit=wr+vec((2.5,-.5),pa)+off;sockets['palm-'+side]={'x':float(emit[0]),'y':float(emit[1])}
  arms.append({'id':side,'shoulder':(sh+off).tolist(),'elbow':(el+off).tolist(),'wrist':(wr+off).tolist(),'palm':emit.tolist(),'anglesDegrees':[ua,fa,pa],'lengths':[12,16]})
 for h in palms:c.alpha_composite(h)
 chestPt=tx((33,54))+off;sockets['chest']={'x':float(chestPt[0]),'y':float(chestPt[1])};sockets['muzzle']=sockets['palm-near']
 b=c.getbbox();assert b and b[0]>0 and b[1]>0 and b[2]<192 and b[3]<192
 assert set(c.get_flattened_data())-{(0,0,0,0)}<=palette
 assert set(c.getchannel('A').get_flattened_data())<={0,255}
 assert b[3]<128,(s['id'],b)
 for j in legs:
  assert abs(math.dist(j['hip'],j['knee'])-j['lengths'][0])<1e-8;assert abs(math.dist(j['knee'],j['ankle'])-j['lengths'][1])<1e-8
 for j in arms:
  assert abs(math.dist(j['shoulder'],j['elbow'])-12)<1e-8;assert abs(math.dist(j['elbow'],j['wrist'])-16)<1e-8
 return c,{'id':s['id'],'spec':s,'arms':arms,'legs':legs,'sockets':sockets,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'contacts':[],'clearanceBelowPivotSourcePixels':128-b[3]}

# Tight, integer-translated working grids preserve the RotSprite sample phase.
# This caches small rotated components instead of full 192px padded parts.
cache={}
def place(c,im,pivot,target,angle=0):
 token=(id(im),round(angle,6));angle=round(angle,6)
 if token not in cache:
  b=im.getbbox()
  radius=math.ceil(max(math.hypot(x-pivot[0],y-pivot[1]) for x in [b[0],b[2]] for y in [b[1],b[3]]))+3
  size=radius*2;z=Image.new('RGBA',(size,size));z.alpha_composite(im.crop(b),(round(b[0]-pivot[0]+radius),round(b[1]-pivot[1]+radius)))
  if angle:
   for _ in range(3):z=scale2(z)
   z=z.rotate(-angle,Image.Resampling.NEAREST,center=(radius*8,radius*8)).resize((size,size),Image.Resampling.NEAREST)
  cache[token]=(z,radius)
 z,radius=cache[token];pos=np.array(pivot)+off+np.rint(np.array(target)-pivot)-radius;c.alpha_composite(z,tuple(pos.astype(int)))
