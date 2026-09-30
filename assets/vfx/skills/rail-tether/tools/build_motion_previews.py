from pathlib import Path
import json,math,hashlib
import numpy as np
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
if (R/'magnetic-cargo-wrap.png').exists():
 print('Approved full-box motion visuals are locked; preserve native PNGs and GIFs.')
 raise SystemExit(0)
locked=[R/'magnetic-field.png',R/'manifest.json',R/'integration.json',D/'magnetic-field.png',D/'magnetic-field.gif',D/'magnetic-field-quarter-speed.gif']
protected={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in locked}
old=(R/'tools/build_priority_previews.py').read_text(encoding='utf-8');exec(old[:old.index('field=grid_source')]);exec(old[old.index('atlas=Image.open'):old.index('# 1:')])
# Generated bitmap art only: uniform offline downscale, alpha cleanup and palette quantization.
raw=Image.open(S/'magnetic-cargo-wrap-source.png').convert('RGBA');wrap=[];cw=raw.width/4
for i in range(8):
 cx=cw*(i%4+.5);cy=[286,680][i//4]
 f=raw.crop((round(cx-cw/2),cy-156,round(cx+cw/2),cy+156))
 f.thumbnail((298,210),Image.Resampling.LANCZOS)
 a=np.array(f);rgb=a[:,:,:3].astype(np.int32)
 colour=((rgb[:,:,None,:]-PURPLE[:4])**2).sum(3).argmin(2)
 a[:,:,:3]=PURPLE[:4][colour]
 levels=np.array([84,122,184,232])[colour]
 a[:,:,3]=np.where(a[:,:,3]>=28,(np.round(a[:,:,3]*levels/255/8)*8).clip(0,232),0)
 clean=Image.fromarray(a.astype(np.uint8));frame=Image.new('RGBA',(336,216));frame.paste(clean,((336-clean.width)//2,(216-clean.height)//2));wrap.append(frame)
wrapData=sheet('magnetic-cargo-wrap',wrap,4);wrapData.update(pivot=[168,108],durationsMs=[80]*8,loop=True,alphaMode='blended',classification='new')
phaseBody=snap(box,palette=PURPLE[:4],opacity=160,threshold=64)
phaseData=sheet('terrain-magnetic-body',[phaseBody],1);phaseData.update(pivot=[131,61.5],alphaMode='blended',classification='modified')
dustRaw=Image.open(S/'departure-dust-reference.png').convert('RGBA');sparkRaw=Image.open(S/'departure-sparks-reference.png').convert('RGBA')
dust=[dustRaw.crop((i*192,0,(i+1)*192,96)) for i in range(8)];sparks=[sparkRaw.crop((i*24,0,(i+1)*24,24)) for i in range(8)]
fieldRaw=Image.open(R/'magnetic-field.png').convert('RGBA');field=[fieldRaw.crop(((i%3)*576,(i//3)*576,(i%3+1)*576,(i//3+1)*576)) for i in range(8)]
def wrapped(im,pos,age,opacity=1):centered(im,fade(wrap[(max(0,int(age))//80)%8],opacity),pos)
def orbit_pos(center,radius,angle):return (center[0]+radius*math.cos(angle),center[1]+radius*math.sin(angle))
def vec_mix(a,b,t):return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
starts=[(1280,760.5),(1640,760.5),(1430,270)];targets=[(1700,350),(1670,550),(1640,745)]
bossCenter=(580,430);radius=288;angles=[-math.pi/3,math.pi/3,math.pi];gatherStart=400;gatherEnd=1200
fires=[2800,3350,3900];angularSpeed=math.radians(70)/1000
ims=[]
for n in range(120):
 t=n*50;age=t-gatherStart;im=base('2 整箱紫色磁光 / 吸附 → 围绕Boss旋转 → 发射至终点',floor=822)
 im.alpha_composite(beam.crop((0,0,340,72)),(1260,332));im.alpha_composite(boss,(484,334))
 if 0<=age<800:centered(im,field[age//100],bossCenter)
 for k,(start,target,angle,fire) in enumerate(zip(starts,targets,angles,fires)):
  endpoint=orbit_pos(bossCenter,radius,angle)
  arrival=None
  if t<gatherStart:pos=start
  elif t<gatherEnd:pos=vec_mix(start,endpoint,((t-gatherStart)/800)**2)
  elif t<fire:pos=orbit_pos(bossCenter,radius,angle+angularSpeed*(t-gatherEnd))
  else:
   launch=orbit_pos(bossCenter,radius,angle+angularSpeed*(fire-gatherEnd));flight=math.dist(launch,target)/.768
   arrival=fire+flight;pos=vec_mix(launch,target,min(1,(t-fire)/flight))
  if 0<=age<480:im.alpha_composite(dust[age//60],(round(start[0]-96),round(start[1]+61.5-80)))
  centered(im,box,pos)
  if t>=gatherStart:
   opacity=min(1,(t-gatherStart)/120)
   if arrival is not None and t>=arrival:opacity=max(0,1-(t-arrival)/160)
   wrapped(im,pos,age,opacity)
  if 0<=age<240:
   for dx,dy in [(-28,-5),(0,0),(28,-8)]:im.alpha_composite(sparks[age//30],(round(start[0]+dx-12),round(start[1]+61.5+dy-24)))
 if t<gatherStart:caption='整箱磁光开始前：原货箱'
 elif t<gatherEnd:caption='紫色磁光覆盖整个箱体，货箱被吸向Boss'
 elif t<fires[0]:caption='吸附完成：以Boss为圆心环绕；货箱自身保持原朝向'
 else:caption='环绕与飞行全过程保持紫光；每个箱子到达自己的终点后才解除'
 ImageDraw.Draw(im).text((56,920),caption,font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('gather-trail',ims,[50]*120,30);del ims
# 6: same whole-box envelope through terrain; no narrow trail or offset ghost silhouettes.
vertical=beam.rotate(90,expand=True);ims=[];bossCenter=(480,470);start=(1620,475);target=(760,475)
for n in range(72):
 t=n*50;age=t-400;flight=math.dist(start,target)/.768;pos=vec_mix(start,target,max(0,min(1,age/flight)))
 if age>flight:pos=orbit_pos(bossCenter,280,angularSpeed*(age-flight))
 im=base('6 穿墙磁光 / 整箱包裹保持 → 穿过钢梁 → 围绕Boss环转')
 im.alpha_composite(boss,(384,374));centered(im,box,pos)
 for wy in [210,571]:im.alpha_composite(vertical.crop((0,0,72,min(361,860-wy))),(1030,wy))
 crossing=pos[0]+131>1030 and pos[0]-131<1102 and 0<=age<flight
 if crossing:centered(im,phaseBody,pos)
 if age>=0:
  wrapped(im,pos,age,min(1,age/120))
 ImageDraw.Draw(im).text((56,920),'穿墙与进入环绕后都保持整箱磁光；后续发射抵达终点才解除。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('terrain-phase',ims,[50]*72,22);del ims
for name,value in protected.items():assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==value,'Approved field or authorization changed'
meta={'date':'2026-09-30','status':'implemented-awaiting-review','authorization':False,'authorizedForCoreIntegration':False,'items':[2,6],'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'representation':'Full-crate purple magnetic envelope throughout gather, orbit and launch; no narrow trail or separated fading cargo ghosts','userRequirements':['2026-09-30: previous items2/6 rejected; purple magnetic light wraps the entire box moving toward Boss','2026-09-30: after gathering, crates orbit with Boss as the center','2026-09-30: envelope stays until each launched crate reaches its terminal point'], 'assets':[wrapData,phaseData,{'id':'departure-dust','file':'draft/departure-dust.png','frames':8,'frameSize':[192,96],'pivot':[96,80],'scale':{'numerator':25,'denominator':12},'durationsMs':[60]*8,'classification':'modified'},{'id':'departure-sparks','file':'draft/departure-sparks.png','frames':8,'frameSize':[24,24],'pivot':[12,24],'scale':{'numerator':25,'denominator':12},'durationsMs':[30]*8,'classification':'modified'}],'inactiveRejectedAssets':['draft/magnetic-trail.png','draft/terrain-magnetic-ghost.png'],'source':{'magnetic-cargo-wrap':'New bitmap edit using cargo-wrap-reference and existing magnetic-lock-source via built-in imagegen; uniform offline downscale and Boss-purple quantization; no drawn lines/shapes','terrain-magnetic-body':'Original crate pixels, recoloured purple with alpha160; aligned to current crate position, not offset afterimage','departure-effects':'Existing historical expanded sparks/dust art; previous anchor cancellation unchanged'},'lifetime':{'begin':'actual crate gather start','retain':['gather','orbit around Boss','lock','launch flight','terrain crossing'],'release':'each actual launched crate terminal event; preview then fades160ms','earlyCleanup':['cast cancel','stun','retry','scene exit'],'clock':'encounter clock; pause freezes animation','notAt':['gather end','launch start','wall exit']},'budget':{'maxCrates':10,'fullBoxEnvelopes':10,'departureDust':10,'departureSparks':30,'terrainPhaseBodies':10,'newTextureSlots':60,'combinedWithPriorityConservative':211,'extraEmitterParticles':0,'fullSkillProvisionalCeiling':260,'burstPoolReuse':'Departure/hit/reflect reuse at most4 transient burst slots per crate; tracking reuses envelope'},'runtimeRequirements':['Orbit/motion/terminal positions come from actual skill core; offline radius288px, angular70deg/s and timing are illustrative only','Keep original crate aspect ratio; choose per-size artwork, never stretch envelope nonuniformly','One envelope per crate reused for gather/orbit/flight; crossing body stays at same crate position','Layer dust below danger lock line and full crate wrap; keep warning clear'],'pending':['user visual approval of revised items2/6','full manifest packaging after approval','core terminal event, pause/cancel/layering and performance']}
(D/'motion-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
desc=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'));desc['motionPreviews']={'date':'2026-09-30','status':'implemented-awaiting-review','previewSpec':'draft/motion-preview.json','authorizedForCoreIntegration':False,'scope':[2,6],'representation':meta['representation'],'userRequirements':meta['userRequirements']};desc['budget']['currentWithMotionConservative']=211;desc['budget']['remainingEffectsReserve']=49;(R/'vfx-description.json').write_text(json.dumps(desc,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'README.md';s=p.read_text(encoding='utf-8');s=s.split('## 2吸附与6穿墙粗预览')[0];s+='## 2吸附与6穿墙修正（2026-09-30 已实现待验收）\n\n用户要求：废弃窄紫色拖尾/分离残影的表现；磁光包裹整个箱体向Boss飞来，吸附完成后以Boss为圆心环绕，发射全过程保留包裹，到箱子自己的终点才解除。这是明确制作要求，修正预览仍待用户确认；不扩大已通过磁场的授权。\n\n整箱磁光新做：以原货箱和既有磁锁图为参考，经内置imagegen编辑为八帧整箱透明磁光。等比离线缩至固定336×216帧，四列两行，注册点(168,108)，80ms循环；量化到Boss紫四色，alpha按8步长清理。箱体内部覆盖透明磁光，四边与角件持续包裹；原箱体金属结构可见。不画线或形状替代美术，不拉伸箱体。\n\n穿墙使用同一八帧包裹；穿越遮挡时叠加原货箱重着色的1张紫色箱体262×123、pivot(131,61.5)，与真实箱体同位置，无偏移残影。蓝箱仅作尺度参照。脱离火花与尘土沿用既有改造：火花8帧24×24，尘土8帧192×96。\n\n正常与0.25倍速GIF：draft/gather-trail与terrain-phase；均1920×1080/0.48，慢放同图逐帧延时4倍。吸附预览包含完整吸附、环绕、依次发射和到达终点解除过程；穿墙预览飞到Boss身边后开始环绕，继续保持紫光。预览环绕半径288画布像素、角速度70度/秒、路径和时间只是离线示例，不设定玩法数值。真实环绕与终点事件由核心提供。\n\n10箱两项预算：10整箱包裹+10尘土+30火花+10穿墙箱体=60贴图槽，与优先批保守合计211；额外粒子发射器0。穿墙不另起一套包裹；追踪也复用同一包裹池。运行性能未实测。\n\n旧magnetic-trail和terrain-magnetic-ghost源素材保留但停用，不进入本次候选或授权。磁场正式PNG、两张已通过GIF、manifest及integration哈希均保持。本次只更新rail-tether目录的素材与离线预览，不改游戏代码、不合main。\n\n未完成：本两项用户确认、按货箱尺寸分档及正式打包；核心根据真实crate terminal/pause/cancel事件处理寿命；7/8/9/11素材仍待制作。\n';p.write_text(s,encoding='utf-8')
print('Revised full-box wrap previews complete; all approved assets and authorization unchanged.')
