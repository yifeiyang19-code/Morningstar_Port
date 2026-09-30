"""Blue rail tether: original-pixel key poses only. Run from repository root."""
from pathlib import Path
import json,math,shutil
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path.cwd();O=R/'assets/vfx/mech/blue/rail-tether';K=R/'assets/vfx/mech/blue/kit';A=R/'assets/vfx/mech/blue/anchor-sweep/rig'
if (O/'approved-keys.json').exists():raise SystemExit('Key poses are user-approved and locked; use build-motion.py.')
for f in ['source','rig','palettes']: (O/f).mkdir(parents=True,exist_ok=True)
kit=json.loads((K/'kit.json').read_text(encoding='utf-8'));palette=set(map(tuple,kit['palette']))
parts={n:Image.open(K/(n+'.png')).convert('RGBA') for n in kit['parts']}
neutral=Image.new('RGBA',(96,96))
for n in kit['parts']:neutral.alpha_composite(parts[n]);shutil.copyfile(K/(n+'.png'),O/'rig'/(n+'.png'))
original=Image.open(R/'assets/images/boss/blue_idle.png').convert('RGBA').crop((0,0,96,96))
diff=int(np.any(np.array(neutral)!=np.array(original),axis=2).sum());assert diff==0
neutral.save(O/'source/neutral-reassembled.png');original.save(O/'source/original-idle.png');shutil.copyfile(K/'palette.png',O/'palettes/blue.png')
for n in ['torso-occlusion','joint-underpaint']:shutil.copyfile(K/(n+'.png'),O/'rig'/(n+'.png'))
for n in ['upper-arm','forearm','gripping-hand']:shutil.copyfile(A/(n+'.png'),O/'rig'/(n+'.png'))
upper=Image.open(O/'rig/upper-arm.png').convert('RGBA');fore=Image.open(O/'rig/forearm.png').convert('RGBA')
raw=Image.open(O/'rig/gripping-hand.png').convert('RGBA');hand=Image.new('RGBA',(96,96));hand.alpha_composite(raw,(50,46))
# Existing front armor tips translate apart; cyan palm port stays at its wrist.
palm=hand.copy();palm.paste((0,0,0,0),(59,46,66,60));palm.alpha_composite(hand.crop((59,46,66,53)),(59,44));palm.alpha_composite(hand.crop((59,53,66,60)),(59,55));palm.save(O/'rig/open-palm.png')
cap=Image.new('RGBA',(96,96));cap.alpha_composite(Image.open(O/'rig/joint-underpaint.png').convert('RGBA'),(31,60))
bodybase=parts['torso'].copy()
for n in ['torso-occlusion','thruster','head']:bodybase.alpha_composite(Image.open(K/(n+'.png')).convert('RGBA'))
chest=parts['right_upper_arm'];left=chest.copy();left.paste((0,0,0,0),(32,0,96,96));right=chest.copy();right.paste((0,0,0,0),(0,0,32,96));left.save(O/'rig/chest-left.png');right.save(O/'rig/chest-right.png')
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
frames=[];data=[]
for s in poses:
 im,meta=render(s);im.save(O/(s['id']+'.png'));frames.append(im);data.append(meta)
sheet=Image.new('RGBA',(576,192))
for i,im in enumerate(frames):sheet.alpha_composite(im,(i*192,0))
sheet.save(O/'keyposes.png');(O/'source/poses.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',28);small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',21)
tile=Image.open(R/'assets/vfx/mech/blue/anchor-materialization/source/preview-ground-tile.png').convert('RGBA');tile.save(O/'source/preview-ground-tile.png')
def preview():
 c=Image.new('RGBA',(1920,1080),(23,29,42,255))
 for x in range(0,1920,tile.width):c.alpha_composite(tile,(x,760))
 d=ImageDraw.Draw(c);d.text((54,42),'磁轨牵引 · 蓝色机体 · 关键姿势待确认',font=font,fill=(226,236,245));d.text((54,87),'1920 × 1080 / 镜头 0.48 / 机体 scale 25/6 / 原像素 = 2 × 2 画布像素',font=small,fill=(154,176,196));d.text((54,1026),'原像素零件素材预览；尚未接入正式场景。整招保持悬停，无地面接触。',font=small,fill=(154,176,196))
 return c
board=preview()
for i,(im,s,meta) in enumerate(zip(frames,poses,data)):
 cx=[384,960,1536][i];xy=(cx-192,404);board.alpha_composite(im.resize((384,384),Image.Resampling.NEAREST),xy);d=ImageDraw.Draw(board);d.text((cx-60,285),f'{i+1}  {s["label"]}',font=font,fill=(235,241,248));desc=['双臂展开 · 胸口／掌心打开','单臂指向目标 · 另一手稳姿','推掌 · 后仰／后移'][i];d.text((cx-145,860),desc,font=small,fill=(197,217,234))
 p=preview();p.alpha_composite(im.resize((384,384),Image.Resampling.NEAREST),(768,404));ImageDraw.Draw(p).text((825,250),f'{i+1}  {s["label"]}',font=font,fill=(235,241,248));p.convert('RGB').save(O/'source'/(s['id']+'-review.png'))
board.convert('RGB').save(O/'source/keyposes-review.png')
detail=Image.new('RGB',(1728,576),(23,29,42))
for i,im in enumerate(frames):detail.paste(im.resize((576,576),Image.Resampling.NEAREST),(i*576,0),im.resize((576,576),Image.Resampling.NEAREST))
detail.save(O/'source/keyposes-detail.png')
(O/'source/keyposes-checks.json').write_text(json.dumps({'neutralDifferentPixels':diff,'originalPalette':True,'alphaBinary':True,'rigidArmLegLengths':True,'pivot':[96,128],'frameSize':[192,192],'scale':{'numerator':25,'denominator':6},'combatZoom':.48,'canvasPixelsPerSourcePixel':2,'hoverContactsEmpty':True,'feetBelowVirtualPivot':False,'clearanceBelowPivotSourcePixels':{x['id']:x['clearanceBelowPivotSourcePixels'] for x in data},'recoilSourcePixels':[-4,-1],'reviewOnlyKeyPoses':True,'inbetweensProduced':False},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
manifest={'schemaVersion':1,'packageId':'mech.blue.rail-tether','kind':'mech','status':'implemented-awaiting-review','sheets':[{'id':'blue-rail-tether-keys','file':'keyposes.png','frameWidth':192,'frameHeight':192,'columns':3,'rows':1,'frameCount':3,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':{'x':96,'y':128},'mirrorX':True,'alphaMode':'binary','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/blue.png'}],'animations':[],'frameData':{'blue-rail-tether-keys':[{'frame':i,'bounds':d['bounds'],'sockets':d['sockets'],'contacts':[]} for i,d in enumerate(data)]},'audio':[],'sources':[{'files':['keyposes.png','gather.png','lock.png','fire.png'],'classification':'modified','origin':'assets/images/boss/blue_idle.png frame 0; existing blue kit and anchor-sweep rig','license':'existing-project-asset','changes':'Original-pixel rigid articulation; Scale2x x3 RotSprite; chest shutters and palm armor translated; locked palette; no AI redraw'}],'approvals':[],'review':{'status':'key-poses-awaiting-user-confirmation','keyPoseIds':['gather','lock','fire'],'cameraResolution':[1920,1080],'combatZoom':.48,'image':'source/keyposes-review.png','inbetweensProduced':False,'fullMotionProduced':False},'handoff':{'authorization':'已授权交给核心接入','authorizedBy':'用户2026-09-30任务指令','productionGate':'先确认三张关键姿势，通过后才制作中间帧、完整GIF和方向示例；当前仅关键姿势待确认','readyForFinalIntegration':False},'directionInterface':{'status':'planned-after-key-pose-approval','localRangeDegrees':[-90,90],'poseStepDegrees':5,'zero':'forward/right','positive':'down/clockwise','mirrorX':True,'socket':'muzzle','socketAlias':'palm-near','coordinates':'source pixels from frame top-left; world = registration + mirrored (socket - pivot) * 25/6','bodyAimRotation':False,'recoveryMs':800,'hoverThroughout':True}}
(O/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(O/'README.md').write_text('''# 磁轨牵引：蓝色机体关键姿势

状态：已实现待验收，仅吸附、锁定、发射三张关键姿势。用户确认后再做中间帧、完整GIF、0.25倍速慢放和上／平／下方向示例。已授权交给核心接入；当前包不是完整动作，不合main、不改游戏代码。

来源为原blue_idle第0帧拆件，以及已使用的蓝色套件／锚链握持零件。原比例与10色色板保持，胸口装甲和掌心护片通过原像素切件平移打开；无AI重画。RotSprite使用Scale2x三次放大8倍、最近邻旋转再缩回，采用预烘焙零件角度。source/neutral-reassembled.png与原图逐像素差异0。

交付keyposes.png：3列1行，192×192每帧，顺序gather / lock / fire，固定pivot(96,128)，scale 25/6，原像素在0.48镜头中显示2×2画布像素。悬停时contacts=[]；pivot仍沿用脚底注册点，腿部收起，不再把脚锁在地面。source/*-review.png与keyposes-review.png为1920×1080素材尺度预览，非实机接入截图；keyposes-detail.png仅用于像素细节检查。

假设：吸附双臂向侧方展开；锁定与发射先交面右平射姿势。发射后坐是图像内后移4原像素、上移1原像素（相对锁定），不要求移动Boss的技能逻辑位置。悬停位置与真实齐射事件由核心控制。后续每发方向独立采用-90..+90度手臂／手腕方向帧；面向身后时镜像图片及socket，机体不随瞄准方向整体旋转。三关键姿势已有palm-near / palm-far / chest / muzzle发射点；方向帧确认后同样逐帧列出。

磁场、货箱与轨迹属于技能特效包；本包只交机体与socket。没有把特效或货箱位置烘焙到机体，不改变技能计时／伤害。收招按任务要求800ms悬停稳姿，待关键姿势确认后制作。音效由技能素材／核心提供，本包audio=[]。

检查：原套件重组差异0、原色板、binary alpha、关节刚性、统一注册点、无地面接触与无裁边；结果见source/keyposes-checks.json。正式播放及实机验收由核心负责。
''',encoding='utf-8')
print('Built three key poses. Neutral difference 0, palette/rigidity/hover checks passed. Awaiting user confirmation.')
