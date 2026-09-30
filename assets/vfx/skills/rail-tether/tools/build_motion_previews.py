from pathlib import Path
import json,math,hashlib,shutil
import numpy as np
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
protected={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in [R/'magnetic-field.png',D/'magnetic-field.png',D/'magnetic-field.gif',D/'magnetic-field-quarter-speed.gif']}
old=(R/'tools/build_priority_previews.py').read_text(encoding='utf-8');exec(old[:old.index('field=grid_source')]);exec(old[old.index('atlas=Image.open'):old.index('# 1:')])
trail=[]
for i in range(6):
 f=Image.open(S/f'phase-lightning-{i+1}.png').convert('RGBA').rotate(90,expand=True);f.thumbnail((96,24),Image.Resampling.LANCZOS)
 frame=Image.new('RGBA',(96,24));frame.paste(f,((96-f.width)//2,(24-f.height)//2));trail.append(snap(frame,palette=PURPLE[1:4],threshold=72))
ghost=[]
for i,alpha in enumerate([150,132,110,86,62,38]):
 f=snap(box,palette=PURPLE[1:4],opacity=alpha,threshold=64);frame=Image.new('RGBA',(264,132));frame.paste(f,(1,5));ghost.append(frame)
trailData=sheet('magnetic-trail',trail,3);trailData['pivot']=[96,12];trailData['loop']=True;trailData['durationsMs']=[80]*6
ghostData=sheet('terrain-magnetic-ghost',ghost,3);ghostData.update(pivot=[132,66],loop=False,durationsMs=[80]*6)
dustRaw=Image.open(S/'departure-dust-reference.png').convert('RGBA');sparkRaw=Image.open(S/'departure-sparks-reference.png').convert('RGBA');dust=[dustRaw.crop((i*192,0,(i+1)*192,96)) for i in range(8)];sparks=[sparkRaw.crop((i*24,0,(i+1)*24,24)) for i in range(8)]
shutil.copyfile(S/'departure-dust-reference.png',D/'departure-dust.png');shutil.copyfile(S/'departure-sparks-reference.png',D/'departure-sparks.png')
fieldRaw=Image.open(R/'magnetic-field.png').convert('RGBA');field=[fieldRaw.crop(((i%3)*576,(i//3)*576,(i%3+1)*576,(i//3+1)*576)) for i in range(8)]
def tail(im,pos,velocity,frame):
 vx,vy=velocity;norm=math.hypot(vx,vy)
 if norm<1:return
 unit=(vx/norm,vy/norm);angle=math.degrees(math.atan2(vy,vx));f=rot(trail[frame%6],angle)
 for k in range(3):centered(im,fade(f,[1,.68,.36][k]),(pos[0]-unit[0]*(150+k*88),pos[1]-unit[1]*(150+k*88)))
starts=[(1230,710),(1570,710),(1110,270)];ends=[(720,350),(840,555),(680,550)];bossCenter=(430,425);ims=[]
for n in range(60):
 t=n*50;age=t-450;im=base('2 吸附轨迹 / 紫色拖尾6帧 + 火花8帧 + 尘土8帧',floor=772)
 # Real texture support for the elevated crate, never paint a line as platform art.
 im.alpha_composite(beam.crop((0,0,340,72)),(940,332));im.alpha_composite(boss,(334,329))
 if 0<=age<800:centered(im,field[age//100],bossCenter)
 for start,end in zip(starts,ends):
  progress=max(0,min(1,age/800));ease=progress*progress;pos=(start[0]+(end[0]-start[0])*ease,start[1]+(end[1]-start[1])*ease)
  if 0<=age<480:im.alpha_composite(dust[age//60],(round(start[0]-96),round(start[1]+61.5-80)))
  if 0<=age<800:tail(im,pos,(end[0]-start[0],end[1]-start[1]),age//80)
  centered(im,box,pos)
  if 0<=age<240:
   for dx,dy in [(-28,-5),(0,0),(28,-8)]:im.alpha_composite(sparks[age//30],(round(start[0]+dx-12),round(start[1]+61.5+dy-24)))
 ImageDraw.Draw(im).text((56,920),'每箱最多3段紫色拖尾+1尘土+3火花；只演示吸附轨迹，飞行路径归技能核心。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('gather-trail',ims,[50]*60,17);del ims
# 6: wall stays opaque. A translucent purple crate imprint explains the crossing.
vertical=beam.rotate(90,expand=True);ims=[]
for n in range(60):
 t=n*50;age=t-400;im=base('6 穿墙磁光 / 6帧货箱磁光残影 + 紫色拖尾')
 x=480+max(0,min(age,1500))*.768;y=500;active=0<=age<1500
 if active:tail(im,(x,y),(1,0),age//80)
 centered(im,box,(x,y))
 for wy in [210,571]:im.alpha_composite(vertical.crop((0,0,72,min(361,860-wy))),(975,wy))
 if active and 840<=x<=1280:
  for k in range(2):centered(im,ghost[(age//80+k*2)%6],(x-45-k*65,y))
 ImageDraw.Draw(im).text((56,920),'穿越遮挡时保留紫色箱体残影；每箱最多2张，不绘制额外光线，不把墙变透明。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('terrain-phase',ims,[50]*60,22);del ims
for name,value in protected.items():assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==value,'Approved field changed'
meta={'date':'2026-09-30','status':'implemented-awaiting-review','authorization':False,'authorizedForCoreIntegration':False,'items':[2,6],'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'assets':[trailData,ghostData,{'id':'departure-dust','file':'draft/departure-dust.png','frames':8,'frameSize':[192,96],'pivot':[96,80],'scale':{'numerator':25,'denominator':12},'durationsMs':[60]*8,'classification':'modified'},{'id':'departure-sparks','file':'draft/departure-sparks.png','frames':8,'frameSize':[24,24],'pivot':[12,24],'scale':{'numerator':25,'denominator':12},'durationsMs':[30]*8,'classification':'modified'}],'source':{'magnetic-trail':'Existing phase_lightning_1..6, uniform offline scale/rotation, Boss-purple palette','terrain-magnetic-ghost':'Existing cargo source pixels, Boss-purple colour/alpha, no cargo geometry redraw','departure-effects':'Existing expanded sparks/dust art from anchor-sweep historical draft09c36bd; anchor cancellation remains active, only reference art reused for this separate rail requirement'},'budget':{'maxCrates':10,'purpleTrailSegments':30,'departureDust':10,'departureSparks':30,'terrainGhosts':20,'newTextureSlots':90,'combinedWithPriorityConservative':241,'extraEmitterParticles':0,'fullSkillProvisionalCeiling':260,'burstPoolReuse':'Departure/hit/reflect should share at most4 transient burst slots per crate; core verifies pooling/overlap without restricting real crates','trackingTrailReuse':'Reuse this purple trail and magnetic halo slots, not an extra emitter pool'},'runtimeRequirements':['positions/velocities/terrain crossing data from actual core crate bodies, not this preview path','encounter-clock pause and cancel cleanup','ray-lock danger strip must remain above dust'],'pending':['user visual approval for items2 and6','manifest/bounds packaging only after confirmation','core crossing detection, layering and performance']}
(D/'motion-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
desc=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'));desc['motionPreviews']={'date':'2026-09-30','status':'implemented-awaiting-review','previewSpec':'draft/motion-preview.json','authorizedForCoreIntegration':False,'scope':[2,6]};desc['remainingItems']=[7,8,9,11];(R/'vfx-description.json').write_text(json.dumps(desc,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'README.md';s=p.read_text(encoding='utf-8');s=s.replace('未完成：2吸附轨迹、6穿墙磁光、7命中、8格挡反弹、9反弹命中Boss、11追踪货箱；本批逐项用户方向确认、正式manifest/每帧bounds及核心实机接入。','未完成：7命中、8格挡反弹、9反弹命中Boss、11追踪货箱；未批准项目的用户方向确认、正式打包及核心实机接入。');s+='\n## 2吸附与6穿墙粗预览（2026-09-30 已实现待验收）\n\n2：改造既有phase_lightning的6帧紫色短拖尾，固定96×24、tip(96,12)、每帧80ms；复用既有扩大版火花8帧24×24/pivot(12,24)与尘土8帧192×96/pivot(96,80)，原PNG字节不改。每箱拖尾至多3段，脱离爆点固定在原位置；旧锚链取消不影响本次磁轨任务对历史参考素材的复用。\n\n6：改造既有货箱像素，6帧紫色磁光残影264×132/pivot(132,66)，单箱最多2残影；尾迹复用2，不加第二套发射器。预览墙体用现有钢梁贴图，保持不透明，箱穿越时仅叠加紫色箱体残影，解释磁力穿墙。\n\n正常与0.25倍速GIF：draft/gather-trail与terrain-phase。全部1920×1080/0.48离线合成，同图延时4倍；不当作真实吸附路径、穿墙检测或游戏性能证据。源码tools/build_motion_previews.py，参数draft/motion-preview.json。\n\n本两项10箱预算：30紫拖尾段+10尘土+30火花+20穿墙残影=90新贴图槽，与优先批保守合计241；额外粒子0。整招暂保留260上限，后续脱离/命中/反弹共享每箱4个爆点槽、追踪复用紫尾和磁锁槽，具体重叠/回收由核心验收，不限制真实飞箱。\n\n本轮磁场正式PNG及其已通过GIF哈希保持；两项新稿未入正式manifest，authorization=false，待用户确认后独立授权。下一步：7命中、8格挡反弹、9反弹撞Boss、11追踪货箱粗预览。\n';p.write_text(s,encoding='utf-8')
print('Motion previews complete; approved magnetic-field assets preserved byte-for-byte.')
