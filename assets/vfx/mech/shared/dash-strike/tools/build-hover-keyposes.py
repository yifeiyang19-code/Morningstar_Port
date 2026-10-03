"""Blue hover dash keys: approved original parts, fixed proportions, no whole-actor transforms."""
raise SystemExit('Large articulation rejected by user. Use build-minimal-keyposes.py; direct approved hover frame only.')
from pathlib import Path
import json, math, hashlib, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT=Path.cwd(); P=ROOT/'assets/vfx/mech/shared/dash-strike'; K=ROOT/'assets/vfx/mech/blue/kit'; R=ROOT/'assets/vfx/mech/blue/rail-tether'
for f in ['source','rig/blue','palettes']:(P/f).mkdir(parents=True,exist_ok=True)
kit=json.loads((K/'kit.json').read_text(encoding='utf-8'))
parts={n:Image.open(K/(n+'.png')).convert('RGBA') for n in kit['parts']}
original=Image.open(ROOT/'assets/images/boss/blue_idle.png').convert('RGBA').crop((0,0,96,96))
neutral=Image.new('RGBA',(96,96))
for n in kit['parts']:neutral.alpha_composite(parts[n])
assert neutral.tobytes()==original.tobytes()
palette=set(map(tuple,kit['palette'])); PAD=np.array([48.,32.]); HIP=np.array([33.,62.]); cache={}
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
sourceHashes={}
for n in kit['parts']+['torso-occlusion','joint-underpaint']:
 src=K/(n+'.png');dst=P/'rig/blue'/(n+'.png');shutil.copyfile(src,dst);sourceHashes[n]=sha(src);assert sha(dst)==sha(src)
shutil.copyfile(R/'rig/upper-arm.png',P/'rig/blue/upper-arm.png');sourceHashes['upper-arm']=sha(R/'rig/upper-arm.png')
shutil.copyfile(K/'palette.png',P/'palettes/blue.png')
cap=Image.open(K/'joint-underpaint.png').convert('RGBA'); upper=Image.open(R/'rig/upper-arm.png').convert('RGBA')
body=parts['torso'].copy();body.alpha_composite(Image.open(K/'torso-occlusion.png').convert('RGBA'))
for n in ['head','right_upper_arm']:body.alpha_composite(parts[n])
body.save(P/'rig/blue/body-articulated.png')
original.save(P/'source/blue-original-idle.png');neutral.save(P/'source/blue-neutral-reassembled.png')
idle=Image.new('RGBA',(192,192));idle.alpha_composite(original,(48,32));idle.save(P/'blue-idle-reference.png')
def vec(v,a):
 r=math.radians(a);x,y=v;return np.array([x*math.cos(r)-y*math.sin(r),x*math.sin(r)+y*math.cos(r)])
def deg(v):return math.degrees(math.atan2(v[1],v[0]))
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2);ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def place(c,im,pivot,target,angle=0):
 token=(id(im),round(angle,6))
 if token not in cache:
  b=im.getbbox();radius=math.ceil(max(math.hypot(x-pivot[0],y-pivot[1]) for x in [b[0],b[2]] for y in [b[1],b[3]]))+3
  z=Image.new('RGBA',(radius*2,radius*2));z.alpha_composite(im.crop(b),(round(b[0]-pivot[0]+radius),round(b[1]-pivot[1]+radius)))
  if angle:
   for _ in range(3):z=scale2(z)
   z=z.rotate(-angle,Image.Resampling.NEAREST,center=(radius*8,radius*8)).resize((radius*2,radius*2),Image.Resampling.NEAREST)
  cache[token]=(z,radius)
 z,radius=cache[token];c.alpha_composite(z,tuple(np.rint(np.array(target)+PAD-radius).astype(int)))
def joint(c,point):c.alpha_composite(cap,tuple(np.rint(np.array(point)+PAD-[2,2]).astype(int)))
# Absolute chain directions; source parts rotate only by their joint delta.
POSES=[
 {'id':'a0','label':'A0 蓄力','lean':-6,'shift':[-3,-8],'legs':{'left':[-10,32,-12],'right':[15,30,10]},'legMode':'rail-rest-deltas','cannon':[70,45],'farArm':10,'thrusterAngle':-6,'fx':'开始点火 / 低悬浮'},
 {'id':'dash','label':'B 悬浮冲刺','lean':23,'shift':[2,-13],'legs':{'left':[128,151,-20],'right':[153,160,-20]},'legMode':'absolute-chain-directions','cannon':[165,190],'farArm':-22,'thrusterAngle':45,'fx':'长喷焰向后 / 身体不变形'},
 {'id':'brake','label':'D 悬浮急停','lean':-14,'shift':[-4,-12],'legs':{'left':[48,35,0],'right':[60,35,0]},'legMode':'absolute-chain-directions','cannon':[85,50],'farArm':-8,'thrusterAngle':-85,'fx':'短反喷 / 后续落地屈膝'}
]
PIXEL_CLEANUP={'a0':[(52,83),(48,71),(48,72),(48,73),(75,95),(76,95),(76,96),(77,96)],'dash':[(62,63),(62,64),(85,46),(84,46),(59,84),(61,65),(61,66)],'brake':[(52,54),(53,54),(54,54),(55,53),(56,53),(57,53),(58,53),(46,71),(46,72),(46,73),(46,74)]}
LEGS=[('left',(24,62),(22,70),(20,81)),('right',(41,62),(47,70),(43,81))]
frames={};records=[]
def render(s):
 c=Image.new('RGBA',(192,192));origin=HIP+np.array(s['shift']);tx=lambda pt:origin+vec(np.array(pt)-HIP,s['lean']);legs=[]
 for side,hp0,kn0,an0 in LEGS:
  hp=tx(hp0);a10=deg(np.array(kn0)-hp0);a20=deg(np.array(an0)-kn0);a1,a2,fa=s['legs'][side]
  if s['legMode']=='rail-rest-deltas':a1+=a10;a2+=a20
  l1=math.dist(hp0,kn0);l2=math.dist(kn0,an0);kn=hp+vec((l1,0),a1);an=kn+vec((l2,0),a2)
  for j in [hp,kn]:joint(c,j)
  for name,pivot,target,angle in [(side+'_thigh',hp0,hp,a1-a10),(side+'_shin',kn0,kn,a2-a20),(side+'_foot',an0,an,fa)]:place(c,parts[name],pivot,target,angle)
  legs.append({'id':side,'hip':(hp+PAD).tolist(),'knee':(kn+PAD).tolist(),'ankle':(an+PAD).tolist(),'lengths':[l1,l2],'partRotationsDegrees':[a1-a10,a2-a20,fa]})
 # The original side shoulder/arm remains behind its original body armor.
 fsh=tx((20,49));place(c,parts['left_arm'],(20,49),fsh,s['farArm'])
 place(c,body,(33,62),origin,s['lean'])
 # Original backpack can swivel at its existing attachment for reverse thrust.
 attachment=tx((18,39));place(c,parts['thruster'],(18,39),attachment,s['thrusterAngle'])
 sh=tx((43,47));ua,wa=s['cannon'];el=sh+vec((12,0),ua)
 joint(c,sh);joint(c,el);place(c,upper,(28,50),sh,ua);place(c,parts['weapon'],(40,52),el,wa)
 # Underpaint repairs cover hidden joints only; no component silhouette reshaping.
 muzzle=el+vec((26,0),wa)+PAD
 nozzle=attachment+vec(np.array([10,48])-[18,39],s['thrusterAngle'])+PAD
 direction=(deg((-8,9))+s['thrusterAngle'])%360
 # Manually selected detached black seam debris left by the original occlusion cuts.
 for x,y in PIXEL_CLEANUP[s['id']]:
  if c.getpixel((x,y))==(0,0,0,255):c.putpixel((x,y),(0,0,0,0))
 b=c.getbbox();assert b and b[0]>0 and b[1]>0 and b[2]<192 and b[3]<128,(s['id'],b)
 assert set(c.get_flattened_data())-{(0,0,0,0)}<=palette
 assert set(c.getchannel('A').get_flattened_data())<={0,255}
 rec={'id':s['id'],'spec':s,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'contacts':[],'legs':legs,'cannonArm':{'shoulder':(sh+PAD).tolist(),'elbow':(el+PAD).tolist(),'length':12},'sockets':{'thruster-main':{'x':float(nozzle[0]),'y':float(nozzle[1])},'muzzle':{'x':float(muzzle[0]),'y':float(muzzle[1])}},'socketDirectionsDegrees':{'thruster-main':direction,'muzzle':wa},'hoverClearanceSourcePixels':128-b[3]}
 return c,rec
for s in POSES:
 im,rec=render(s);frames[s['id']]=im;records.append(rec);im.save(P/('blue-'+s['id']+'.png'))
 black=Image.new('RGBA',(192,192));black.putalpha(im.getchannel('A'));black.save(P/'source'/('blue-'+s['id']+'-silhouette.png'))
sheet=Image.new('RGBA',(576,192))
for i,n in enumerate(['a0','dash','brake']):sheet.alpha_composite(frames[n],(192*i,0))
sheet.save(P/'blue-keys.png')
def dump(f,x):f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
dump(P/'source/keypose-rig.json',records)
dump(P/'rig/blue/rig.json',{'source':'Approved blue kit / rail-tether rigid parts','neutralDifferencePixels':0,'sourcePartSha256':sourceHashes,'neutralParts':kit['parts'],'body':'Original head, closed chest and torso with approved hidden underpaint; thruster is a separate original swivel part','method':'Original component rigid articulation / Scale2x x3 RotSprite / no whole actor rotation or stretch','poseSpecs':POSES,'pixelCleanup':PIXEL_CLEANUP})
# Same camera scale for every idle/pose pair, ground is a guide outside actor PNGs.
board=Image.new('RGB',(1920,1080),(229,233,236));d=ImageDraw.Draw(board);font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
d.text((30,20),'蓝色本体 · 原部件悬浮冲刺关键姿势',font=font(29),fill=(31,46,61))
d.text((30,64),'原待机逐像素对照  |  scale 25/6 · 镜头 0.48  |  紫色箭头只标喷口与喷流方向，不属于机体贴图',font=font(19),fill=(72,91,108))
def put(im,cx,ground,k):
 z=im.resize((192*k,192*k),Image.Resampling.NEAREST);board.paste(z,(round(cx-96*k),round(ground-128*k)),z)
def arrow(x,y,a,length=33):
 end=np.array([x,y])+vec((length,0),a);d.ellipse((x-3,y-3,x+3,y+3),fill=(154,65,185));d.line([(x,y),tuple(end)],fill=(154,65,185),width=2)
 for da in [-150,150]:tip=end+vec((8,0),a+da);d.line([tuple(end),tuple(tip)],fill=(154,65,185),width=2)
for i,s in enumerate(POSES):
 x=25+i*630;rec=records[i];name=s['id'];d.rounded_rectangle((x,111,x+600,1038),radius=8,fill=(247,249,250),outline=(183,193,201),width=2)
 d.text((x+25,130),s['label'],font=font(27),fill=(36,62,84))
 desc={'a0':'降低悬浮 · 上身后收','dash':'上身前倾23° · 双腿后收 · 炮臂后摆','brake':'上身后仰 · 双腿前伸 · 推进器转向反喷'}[name]
 d.text((x+25,181),desc,font=font(18),fill=(81,103,120))
 d.text((x+89,257),'已通过待机',font=font(20),fill=(86,107,120));d.text((x+355,257),'原部件摆姿',font=font(20),fill=(45,82,110))
 ground=583;d.line((x+20,ground,x+580,ground),fill=(130,149,163),width=2);put(idle,x+155,ground,3);put(frames[name],x+420,ground,3)
 no=rec['sockets']['thruster-main'];sx=x+420+(no['x']-96)*3;sy=ground+(no['y']-128)*3;arrow(sx,sy,rec['socketDirectionsDegrees']['thruster-main'])
 d.text((x+110,604),'大图 ×3；两图保持同一比例与地面线',font=font(17),fill=(89,110,124))
 ground=825;d.line((x+20,ground,x+580,ground),fill=(130,149,163),width=2)
 put(idle,x+135,ground,2);put(frames[name],x+325,ground,2);put(Image.open(P/'source'/('blue-'+name+'-silhouette.png')).convert('RGBA'),x+505,ground,2)
 for xx,label in [(x+59,'原待机 ×2'),(x+257,'新姿势 ×2'),(x+435,'纯黑剪影 ×2')]:d.text((xx,851),label,font=font(16),fill=(67,87,102))
 d.text((x+25,907),f"喷口 ({no['x']:.1f}, {no['y']:.1f}) / 喷流 {rec['socketDirectionsDegrees']['thruster-main']:.1f}°",font=font(17),fill=(122,62,151))
 d.text((x+25,945),s['fx']+'；喷焰由独立特效层制作',font=font(16),fill=(91,111,127))
 d.text((x+25,989),'仅姿势确认图；未接入游戏，未制作中间帧',font=font(16),fill=(111,128,139))
board.save(P/'source/keyposes-review.png')
print(json.dumps({r['id']:{'bounds':r['bounds'],'hoverClearance':r['hoverClearanceSourcePixels'],'jetDirection':r['socketDirectionsDegrees']['thruster-main']} for r in records},ensure_ascii=False))

# Evidence reflects the actual three rigid cels, never the rejected redraws.
from PIL import ImageChops
max_residual=0.;frame_checks={}
for i,rec in enumerate(records):
 n=rec['id'];im=frames[n];black=Image.open(P/'source'/('blue-'+n+'-silhouette.png')).convert('RGBA')
 assert im.size==black.size==(192,192)
 assert ImageChops.difference(im.getchannel('A'),black.getchannel('A')).getbbox() is None
 assert {px[:3] for px in black.get_flattened_data()}=={(0,0,0)}
 assert ImageChops.difference(im,sheet.crop((i*192,0,(i+1)*192,192))).getbbox() is None
 for j in rec['legs']:
  for a,b,l in [('hip','knee',j['lengths'][0]),('knee','ankle',j['lengths'][1])]:max_residual=max(max_residual,abs(math.dist(j[a],j[b])-l))
 max_residual=max(max_residual,abs(math.dist(rec['cannonArm']['shoulder'],rec['cannonArm']['elbow'])-12))
 remaining={(x,y) for y in range(192) for x in range(192) if im.getpixel((x,y))[3]};components=0
 while remaining:
  components+=1;stack=[remaining.pop()]
  while stack:
   x,y=stack.pop()
   for pt in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
    if pt in remaining:remaining.remove(pt);stack.append(pt)
 assert components==1,(n,components)
 for point in rec['sockets'].values():assert 0<point['x']<192 and 0<point['y']<192
 frame_checks[n]={'bounds':rec['bounds'],'hoverClearanceSourcePixels':rec['hoverClearanceSourcePixels'],'sourcePaletteOnly':True,'binaryAlpha':True,'silhouetteMatches':True,'pureBlackSilhouette':True,'connectedComponents4Neighbor':components,'sheetMatchesIndividual':True,'sha256':sha(P/('blue-'+n+'.png'))}
assert max_residual<1e-8
checks={'date':'2026-10-03','status':'rigid-pixel-checks-passed-user-review-pending','scope':'Blue A0/B/D hover keys only','neutralDifferencePixels':0,'sourcePartSha256':sourceHashes,'sourcePartsUnmodified':True,'lockedPaletteOnly':True,'maxRigidJointLengthResidual':max_residual,'bodyShapeRedrawn':False,'wholeBodyRotated':False,'wholeBodyStretched':False,'flamesOrAfterimagesBakedInBody':False,'frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'reviewResolution':[1920,1080],'combatZoom':.48,'gameSourcePixelScale':2,'enlargedSourcePixelScale':3,'groundSourceY':128,'contactsEmpty':True,'frames':frame_checks,'manualSeamCleanup':PIXEL_CLEANUP,'visualProportions':'Pending user comparison against exact original idle','fullAnimationProduced':False,'gameCodeChanged':False,'mainMergedFromThisBranch':False}
dump(P/'source/keypose-checks.json',checks)
alignment={'units':'source pixels; degrees clockwise; zero right','mirrorRule':'x=192-x; direction=(180-direction)%360; vectors x sign reverses','frames':[{'frame':i,'pose':r['id'],'socket':'thruster-main','position':r['sockets']['thruster-main'],'exhaustDirectionDegrees':r['socketDirectionsDegrees']['thruster-main'],'unitVector':vec((1,0),r['socketDirectionsDegrees']['thruster-main']).tolist(),'fxIntent':r['spec']['fx']} for i,r in enumerate(records)]}
dump(P/'source/thruster-sockets.json',alignment)
m={'schemaVersion':1,'packageId':'mech.shared.dash-strike','kind':'mech','status':'implemented-awaiting-review','sheets':[{'id':'blue-keys','file':'blue-keys.png','frameWidth':192,'frameHeight':192,'columns':3,'rows':1,'frameCount':3,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':{'x':96,'y':128},'mirrorX':True,'alphaMode':'binary','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/blue.png'}],'animations':[],'frameData':{'blue-keys':[{'frame':i,'bounds':r['bounds'],'sockets':r['sockets'],'contacts':[]} for i,r in enumerate(records)]},'audio':[],'sources':[{'files':['blue-keys.png','blue-a0.png','blue-dash.png','blue-brake.png'],'classification':'modified','origin':'Approved assets/vfx/mech/blue/kit and rail-tether rigid component source; original blue_idle frame 0','license':'existing-project-asset','changes':'Original-size original-color components articulated at joints; Scale2x x3 RotSprite; manually removed detached black occlusion debris only. No redraw, whole actor rotation, body stretch or baked motion FX.'},{'files':['blue-idle-reference.png'],'classification':'direct','origin':'assets/images/boss/blue_idle.png frame 0, integer registration offset (48,32)','license':'existing-project-asset','changes':'No changes to visible pixels'}],'approvals':[],'review':{'image':'source/keyposes-review.png','cameraResolution':[1920,1080],'combatZoom':.48,'poseIds':['a0','dash','brake'],'unit':'blue','enlargedSourcePixelScale':3,'gameSourcePixelScale':2,'reference':'blue-idle-reference.png','allFacing':'right','groundSourceY':128,'silhouettes':['source/blue-'+n+'-silhouette.png' for n in ['a0','dash','brake']],'checks':'source/keypose-checks.json','rig':'source/keypose-rig.json','thrusterAlignment':'source/thruster-sockets.json','inbetweensProduced':False,'scope':'Blue A0/B/D only, exact original idle beside each. All poses await user confirmation.'},'handoff':{'readyForFinalIntegration':False,'productionGate':'蓝色悬浮 A0、B、D 三姿势待用户确认，未授权接入','notes':'All flames, speed lines, smears and afterimages are independent FX. Thruster position/direction provided in review.thrusterAlignment. D is the airborne counter-thrust peak; landing knee flexion belongs to later recovery cels.'},'directionMethod':{'status':'planned-after-blue-key-approval','localRangeDegrees':[-90,90],'zero':'right','positive':'down/clockwise','rear':'Mirror body and sockets together','bodyAimRotation':False,'wholeBodyStretch':False,'rule':'Use phase-specific articulated direction cels; never rotate the whole actor. Body deformation is withdrawn; speed cues are FX-owned.'},'rejectedReview':{'date':'2026-10-03','status':'rejected-by-user','supersededCommits':['7225b0f','2a54b54'],'scope':'Previous whole body stretch and fully redrawn anatomy; full redraw instruction withdrawn by user','archive':'Old purple/green and raster redraw data remain historical and excluded from active manifest; both old generators disabled'}}
dump(P/'manifest.json',m)
print('Verified: neutral difference 0; original component hashes; rigid joints; 3 palettes/alpha/silhouettes; hover; no whole-actor transforms.')
