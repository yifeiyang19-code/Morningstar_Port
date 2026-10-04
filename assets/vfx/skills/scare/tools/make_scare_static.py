from pathlib import Path
import json, shutil, hashlib
import numpy as np
from PIL import Image
PKG=Path(__file__).resolve().parents[1]
PROJECT=PKG.parents[3]
MAP=Path(r'C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/map-east')
GEN=Path(r'C:/Users/yifei/.codex/generated_images/01a0fe5a-9025-7fd1-ab06-9af9b6ba1c75')
for p in ['source','layers','draft','palettes']:(PKG/p).mkdir(exist_ok=True)
BLUE=np.array([(19,34,74),(34,65,136),(51,104,220),(61,171,234),(125,249,255),(217,250,255),(255,255,245)],np.uint8)
ALPHA=np.array([0,32,64,96,128,160,192,224,255],np.int16)
def load_palette(path):
 a=np.array(Image.open(path).convert('RGBA'));return np.unique(a[a[:,:,3]>0,:3],axis=0)
ROOM=load_palette(PKG/'palettes/room-metal.png' if (PKG/'palettes/room-metal.png').exists() else MAP/'assets/palettes/underEast.png')
REF=Path(r'C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-vfx')
WARM=load_palette(PKG/'palettes/friction-sparks.png' if (PKG/'palettes/friction-sparks.png').exists() else REF/'assets/vfx/mech/blue/anchor-overhead-strike/palettes/sparks.png')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def cp(source,name):
 dest=PKG/'source'/name
 if not dest.exists():shutil.copyfile(source,dest)
 return dest
source={
 'scene':cp(MAP/'artifacts/map-east/control-room/monitor-room-runtime/monitor-wall-runtime-boss-live.png','actual-scene.png'),
 'trail':cp(GEN/'exec-1a3015c5-6175-4d92-b631-d0aaccf5f942.png','blue-trail-generated.png'),
 'skid':cp(GEN/'exec-68d57f89-9a52-46da-ad36-aaaffeca8a4a.png','ground-skid-generated.png'),
 'wall':cp(GEN/'exec-170bb1f2-5d65-4d7e-8ba4-05d9589def54.png','wall-impact-generated.png'),
 'boss':cp(PROJECT/'assets/images/boss/blue_idle.png','blue-idle-original.png'),
 'line':cp(PROJECT/'assets/vfx/skills/rail-tether/lock-line-body.png','lock-line-body-reference.png'),
 'field':cp(PROJECT/'assets/vfx/skills/rail-tether/lock-line-field.png','lock-line-field-reference.png'),
 'pulse':cp(PROJECT/'assets/vfx/skills/rail-tether/lock-line-pulse.png','lock-line-pulse-reference.png')}
source['frictionReference']=cp(PROJECT/'assets/vfx/skills/anchor-sweep/source/v2-reference/friction-sparks.png','friction-sparks-reference.png')
source['wallReference']=cp(PROJECT/'assets/vfx/skills/anchor-sweep/source/ground-impact-source.png','ground-impact-reference.png')
source['blueWalkReference']=cp(PROJECT/'assets/images/boss/blue_walk.png','blue-walk-reference.png')
if not (PKG/'palettes/room-metal.png').exists():shutil.copyfile(MAP/'assets/palettes/underEast.png',PKG/'palettes/room-metal.png')
if not (PKG/'palettes/friction-sparks.png').exists():shutil.copyfile(REF/'assets/vfx/mech/blue/anchor-overhead-strike/palettes/sparks.png',PKG/'palettes/friction-sparks.png')
Image.fromarray(BLUE.reshape(1,-1,3),'RGB').save(PKG/'palettes/blue-energy.png')
def quant_rgb(rgb,palette):
 u,inv=np.unique(rgb.reshape(-1,3),axis=0,return_inverse=True)
 d=((u[:,None,:].astype(np.int32)-palette[None,:,:].astype(np.int32))**2).sum(2)
 return palette[d.argmin(1)][inv].reshape(rgb.shape)
def quant(im,kind):
 a=np.array(im.convert('RGBA'));rgb=a[:,:,:3];af=a[:,:,3]
 if kind=='blue':q=quant_rgb(rgb,BLUE)
 else:
  q=quant_rgb(rgb,ROOM)
  if kind=='skid':select=(rgb[:,:,0].astype(int)>rgb[:,:,2].astype(int)+25)&(rgb[:,:,0]>rgb[:,:,1]*.8);q[select]=quant_rgb(rgb,WARM)[select]
  elif kind=='wall':select=(rgb[:,:,2].astype(int)>rgb[:,:,0].astype(int)+15)|(rgb[:,:,1].astype(int)>rgb[:,:,0].astype(int)+24);q[select]=quant_rgb(rgb,BLUE)[select]
 a[:,:,:3]=q;a[:,:,3]=ALPHA[np.abs(af.astype(np.int16)[:,:,None]-ALPHA).argmin(2)];a[a[:,:,3]==0]=0
 return Image.fromarray(a,'RGBA')
def fit(path,cell,visible,kind):
 raw=Image.open(path).convert('RGBA');ar=np.array(raw);yy,xx=np.nonzero(ar[:,:,3]>=32)
 box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));crop=raw.crop(box);k=min(visible[0]/crop.width,visible[1]/crop.height)
 size=(max(1,round(crop.width*k)),max(1,round(crop.height*k)));native=quant(crop.resize(size,Image.Resampling.LANCZOS),kind)
 canvas=Image.new('RGBA',cell);canvas.alpha_composite(native,((cell[0]-size[0])//2,(cell[1]-size[1])//2))
 return canvas,{'rawSize':list(raw.size),'sourceCrop':list(box),'uniformScale':k,'nativeVisibleSize':list(size)}
def recolor_lock(path,size):
 a=np.array(Image.open(path).convert('RGBA').crop((0,0,*size)));heat=np.maximum(a[:,:,1].astype(float),a[:,:,2].astype(float));idx=np.digitize(heat,[18,48,92,150,218]);a[:,:,:3]=BLUE[np.minimum(idx+1,6)];a[:,:,3]=ALPHA[np.abs(a[:,:,3].astype(np.int16)[:,:,None]-ALPHA).argmin(2)];a[a[:,:,3]==0]=0
 return Image.fromarray(a,'RGBA')
def alpha(im,factor):
 a=np.array(im);a[:,:,3]=ALPHA[np.abs((a[:,:,3]*factor)[:,:,None]-ALPHA).argmin(2)];a[a[:,:,3]==0]=0;return Image.fromarray(a)
entries=[]
def output(name,im,pivot,classification,origin,extra=None):
 file='layers/'+name+'.png';im.save(PKG/file);box=im.getbbox();bounds=None if box is None else dict(x=box[0],y=box[1],width=box[2]-box[0],height=box[3]-box[1])
 data={'id':name,'file':file,'frameCount':1,'frameWidth':im.width,'frameHeight':im.height,'pivot':dict(x=pivot[0],y=pivot[1]),'bounds':bounds,'scale':{'numerator':25,'denominator':12},'classification':classification,'origin':origin,'alphaMode':'blended','blendMode':'normal','stretch':'none','status':'implemented-awaiting-review','authorizedForCoreIntegration':False}
 if extra:data.update(extra)
 entries.append(data);return im
line=output('lock-line-body',recolor_lock(source['line'],(120,36)),(60,18),'modified','rail-tether/lock-line-body.png frame0; blue optical recolor')
field=output('lock-line-field',alpha(recolor_lock(source['field'],(120,36)),.7),(60,18),'modified','rail-tether/lock-line-field.png frame0; blue recolor')
pulse=output('lock-line-target',recolor_lock(source['pulse'],(36,36)),(18,18),'modified','rail-tether/lock-line-pulse.png frame0')
trail,tinfo=fit(source['trail'],(432,144),(420,120),'blue');trail=output('blue-trail-light',trail,(24,72),'new','imagegen reference edit: blue_walk.png and rail lock-line-body',{'cleanup':tinfo})
skid,sinfo=fit(source['skid'],(288,96),(276,64),'skid');a=np.array(skid);lum=a[:,:,:3].dot(np.array([.2126,.7152,.0722]));select=(lum>190)&(a[:,:,3]>160)&(np.indices(lum.shape)[1]>220);yy,xx=np.nonzero(select);oldx=int(np.median(xx)) if len(xx) else 268;oldy=int(np.median(yy)) if len(yy) else 48
shift=Image.new('RGBA',skid.size);shift.alpha_composite(skid,(264-oldx,72-oldy));skid=output('ground-skid-sparks',shift,(264,72),'new','imagegen reference edit: friction-sparks.png and blue_walk.png',{'cleanup':sinfo,'contains':['metal-scuff','friction-sparks']})
wall,winfo=fit(source['wall'],(192,288),(168,252),'wall');a=np.array(wall);lum=a[:,:,:3].dot(np.array([.2126,.7152,.0722]));select=(lum>215)&(a[:,:,3]>192)&(np.indices(lum.shape)[1]<60);yy,xx=np.nonzero(select);oldx=int(np.median(xx)) if len(xx) else 17;oldy=int(np.median(yy)) if len(yy) else 144
shift=Image.new('RGBA',wall.size);shift.alpha_composite(wall,(12-oldx,144-oldy));clipped=Image.new('RGBA',shift.size);clipped.alpha_composite(shift.crop((12,0,192,288)),(12,0));wall=output('wall-impact',clipped,(12,144),'new','imagegen reference edit: archived ground-impact-source.png and blue_walk.png',{'cleanup':winfo,'direction':'wall at left; effect scatters right','clipLeftOfContactPlane':12})
boss=Image.open(source['boss']).convert('RGBA').crop((96,0,192,96)).resize((192,192),Image.Resampling.NEAREST);a=np.array(boss);lum=a[:,:,:3].dot(np.array([.2126,.7152,.0722]));idx=np.digitize(lum,[30,65,105,150,205,235]);a[:,:,:3]=BLUE[np.minimum(idx,6)];a[a[:,:,3]==0]=0
ghost=output('blue-mech-afterimage',Image.fromarray(a,'RGBA'),(96,192),'modified','blue_idle.png frame1; uniform offline nearest 2x and blue recolor',{'originalSpritePixelScale':2,'doesNotModifyMechPose':True})
scene=Image.open(source['scene']).convert('RGBA');original=np.array(scene);orig=Image.open(source['boss']).convert('RGBA');colours=np.unique(np.array(orig).reshape(-1,4),axis=0);colours=colours[colours[:,3]>0,:3];cut=np.array(scene.crop((634,371,826,563)));packed=colours[:,0].astype(np.uint32)*65536+colours[:,1].astype(np.uint32)*256+colours[:,2].astype(np.uint32);pixels=cut[:,:,:3].astype(np.uint32);codes=pixels[:,:,0]*65536+pixels[:,:,1]*256+pixels[:,:,2];mask=np.isin(codes,packed);cut[:,:,3]=np.where(mask,255,0).astype(np.uint8);cut[~mask]=0;foreground=Image.fromarray(cut,'RGBA');foreground.save(PKG/'source/actual-boss-foreground.png')
preview=scene.copy();left_trail=trail.transpose(Image.Transpose.FLIP_LEFT_RIGHT);preview.alpha_composite(alpha(left_trail,.64),(704-24,479-72))
for offset,opacity in [(148,.14),(98,.25),(48,.42)]:preview.alpha_composite(alpha(ghost,opacity),(634+offset,371))
left_skid=skid.transpose(Image.Transpose.FLIP_LEFT_RIGHT);preview.alpha_composite(left_skid,(658-(288-264),560-72));wall_top=480-144;wall_clipped=wall.crop((0,0,wall.width,560-wall_top));preview.alpha_composite(wall_clipped,(476-12,wall_top))
length=704-476;strip=Image.new('RGBA',(length,36))
for x in range(0,length,120):
 w=min(120,length-x);strip.alpha_composite(field.crop((0,0,w,36)),(x,0));strip.alpha_composite(line.crop((0,0,w,36)),(x,0))
preview.alpha_composite(strip,(476,479-18));preview.alpha_composite(pulse,(476-18,479-18));preview.alpha_composite(foreground,(634,371));preview.convert('RGB').save(PKG/'draft/scare-static-composite.png')
Image.fromarray(np.round(np.array(preview.convert('RGB')).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(PKG/'draft/scare-static-gray.png')
metadata={'packageId':'skills.scare','date':'2026-10-03','scope':'static-direction-preview','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'canvas':{'width':1920,'height':1080},'combatZoom':.48,'vfxScale':{'numerator':25,'denominator':12},'mechScale':{'numerator':25,'denominator':6},'reviewImage':'draft/scare-static-composite.png','grayImage':'draft/scare-static-gray.png','animationProduced':False,'allAssetsAreSingleStaticFrames':True,'sheets':entries,
 'scene':{'classification':'direct','source':str(MAP/'artifacts/map-east/control-room/monitor-room-runtime/monitor-wall-runtime-boss-live.png'),'copiedFile':'source/actual-scene.png','sha256':sha(source['scene']),'artIsNotAIRedrawn':True,'originalBossRestoredFromScreenshotPaletteMask':True,'legacyThinRightAimGuideRemainsInSource':True,'collisionEvidence':{'file':str(MAP/'src/Systems/full-port/regions/underEast.js'),'solid':'East control room west wall','worldRect':{'x':29376,'y':6808,'width':96,'height':1000},'visibleOuterEdgeX':430,'interiorContactFaceX':476,'floorCanvasY':560,'monitorsCollision':False}},
 'composition':{'movementDirection':'right-to-left','existingBossApproximateBox':{'x':634,'y':371,'width':192,'height':192},'player':{'x':960,'y':540},'warningStart':{'x':704,'y':479},'warningEnd':{'x':476,'y':479},'skidFoot':{'x':658,'y':560},'wallContact':{'x':476,'y':480},'note':'Several phase assets shown together for static visual review; not asserted to occur simultaneously in game.'},
 'palettePolicy':{'energy':'palettes/blue-energy.png','metalDust':'palettes/room-metal.png','friction':'palettes/friction-sparks.png','alphaLevels':ALPHA.tolist()},'runtimeParticlesInThisStaticPreview':0,'proposedBudget':{'originalMechGhostLayers':3,'trailLightLayers':1,'warningBodyFieldTargetLayers':3,'skidCompositeLayers':1,'wallImpactLayers':1,'totalVfxLayersAtOnceForReview':9,'note':'Chips are baked pixels, no per-chip emitters. Final animation/event budget remains for core.'},'sources':[{'key':k,'file':str(v.relative_to(PKG)),'sha256':sha(v)} for k,v in source.items()],
 'validation':{'runtimePngDimensionsWithin2048':all(max(e['frameWidth'],e['frameHeight'])<=2048 for e in entries),'nativeScaleUniform':True,'gameCodeModified':False,'approvedExistingPackagesModified':False,'approvalIsNotImpliedBySourceReuse':True,'originalBossPaletteMaskPixels':int(mask.sum()),'originalPlayerRegionDifferentPixels':int(np.any(np.array(preview)[532:556,949:973,:3]!=original[532:556,949:973,:3],axis=2).sum()),'originalBossPreservedPixelsDifferent':int(np.any(np.array(preview)[371:563,634:826,:3][mask]!=original[371:563,634:826,:3][mask],axis=1).sum())}}
(PKG/'static-preview.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(PKG/'README.md').write_text('''# 威吓突进静态候选

状态：已实现待验收（2026-10-03）；仅静态方向候选，未经用户确认，尚未授权交给核心接入。技能代码名 scare。没有制作动画、正式manifest、游戏接入或合并main。

正式尺度1920×1080、镜头0.48，特效固定25/12。原蓝机体原像素×2画布像素（机体25/6）。原实机机体与场景不由AI重画。底图为真实总控室实机截图，左墙内侧碰撞面约x476；后墙与监控屏不是碰撞墙。

合成图将不同阶段素材放在同一取景供视觉确认，不表示技能同帧同时触发。示范向左突进，残影与光尾向右，急停摩擦在原机体前脚，墙冲击独立显示在左墙内侧。原截图向右的旧细青瞄准线仍在源图中，不列作本包新素材。

| 素材 | 来源 | 帧数 | 原生尺寸 / 注册点 |
|---|---|---:|---|
| 正式实机底图 | 直接使用：map-east总控室monitor-wall-runtime-boss-live.png，源图逐字节复制 | 1 | 1920×1080，原场景保持 |
| 蓝锁定线身 / 场弧 | 改造：磁轨橙红贴图结构重新映射Boss蓝 | 各1 | 120×36 / (60,18) |
| 目标亮点 | 改造：磁轨pulse原像素 | 1 | 36×36 / (18,18) |
| 蓝机体残影 | 改造：blue_idle第1帧，等比离线×2和重着色，不改姿势 | 1 | 192×192 / (96,192) |
| 蓝拖尾光 | 新做：内置imagegen参考蓝机体与旧线身，等比离线缩图量化 | 1 | 432×144 / (24,72)，镜像朝左 |
| 急停擦痕和火花 | 新做：参考既有摩擦火花，金属擦痕与热屑单层 | 1 | 288×96 / (264,72)，镜像朝左 |
| 撞墙冲击 | 新做：参考归档地面冲击及蓝机体，侧向压缩与碎屑反弹 | 1 | 192×288 / (12,144)，左墙接触、向右散开 |

所有绘制来自原像素或内置imagegen参考编辑；只做贴图裁切、整像素平移/镜像、统一等比离线缩图、限定色板与离散alpha清理，不以代码画线或形状替代美术。既有包的批准范围不扩大到威吓候选。

碎片和火花烘入贴图，无独立粒子发射器。静态合成9层VFX（3残影、1拖尾、3预警、1擦痕火花、1墙冲击）。后续动画、发射、急停、墙接触时序由核心按真实事件决定。

全部source/*.png由本包.gitattributes自动走LFS；小运行时PNG保持普通Git。源图已存本包，处理工具优先读取本包来源与色板，不依赖生成工具临时路径重做。

接口、来源哈希、注册点、碰撞证据及检查见static-preview.json。用户确认静态后才继续动画与正式包装。
''',encoding='utf-8')
print(json.dumps({'image':str(PKG/'draft/scare-static-composite.png'),'assets':len(entries),'wall':winfo,'skid':sinfo,'trail':tinfo,'originalBossDifferentPixels':metadata['validation']['originalBossPreservedPixelsDifferent']},ensure_ascii=False))