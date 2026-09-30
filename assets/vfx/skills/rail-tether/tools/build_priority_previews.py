from pathlib import Path
import math,json,shutil,hashlib
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
PURPLE=np.array(list(Image.open(P/'magnetic-purple.png').get_flattened_data()),dtype=np.int32)
DANGER=np.array(list(Image.open(P/'danger.png').get_flattened_data()),dtype=np.int32)
FONT=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',28);SMALL=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',21)

def snap(im,palette=PURPLE,opacity=255,threshold=105):
 a=np.array(im.convert('RGBA'));rgb=a[:,:,:3].astype(np.int32)
 a[:,:,:3]=palette[((rgb[:,:,None,:]-palette)**2).sum(3).argmin(2)]
 a[:,:,3]=np.where(a[:,:,3]>=threshold,opacity,0)
 return Image.fromarray(a)
def fade(im,alpha):
 im=im.copy();im.putalpha(im.getchannel('A').point(lambda a:round(a*max(0,min(1,alpha)))));return im
def rot(im,angle):
 up=im.resize((im.width*8,im.height*8),Image.Resampling.NEAREST).rotate(-angle,resample=Image.Resampling.NEAREST,expand=True)
 return up.resize((round(up.width/8),round(up.height/8)),Image.Resampling.NEAREST)
def grid_source(name,w,h,centers,shape=None):
 raw=Image.open(S/name).convert('RGBA');cw=raw.width/4;out=[]
 for i in range(8):
  cy=raw.height*centers[i//4];cx=cw*(i%4+.5);height=shape or cw
  f=raw.crop((round(cx-cw/2),round(cy-height/2),round(cx+cw/2),round(cy+height/2)))
  # Trim unreliable generated cell-edge pixels, never change the shared registration point.
  a=np.array(f);a[:3,:,3]=0;a[-3:,:,3]=0;a[:,:3,3]=0;a[:,-3:,3]=0;f=Image.fromarray(a)
  if shape:
   f.thumbnail((w-12,h-16),Image.Resampling.LANCZOS);canvas=Image.new('RGBA',(w,h));canvas.paste(f,((w-f.width)//2,(h-f.height)//2));f=canvas
  else:f=f.resize((w,h),Image.Resampling.LANCZOS)
  out.append(snap(f))
 return out
def sheet(name,ff,cols):
 w,h=ff[0].size;out=Image.new('RGBA',(w*cols,h*math.ceil(len(ff)/cols)))
 for i,f in enumerate(ff):out.paste(f,((i%cols)*w,(i//cols)*h))
 assert max(out.size)<=2048
 if name=='magnetic-field' and (R/'manifest.json').exists():
  approved=json.loads((R/'manifest.json').read_text(encoding='utf-8'))
  if any(v.get('id')=='magnetic-field' for v in approved.get('sheets',[])):
   assert out.tobytes()==Image.open(R/'magnetic-field.png').convert('RGBA').tobytes(),'Approved magnetic field is locked; do not overwrite it'
 out.save(D/(name+'.png'))
 assert len({f.tobytes() for f in ff})==len(ff)
 for f in ff:
  assert f.getbbox();a=np.array(f);colors={tuple(v) for v in np.unique(a[a[:,:,3]>0,:3],axis=0)}
  assert colors.issubset({tuple(c) for c in (DANGER if name.startswith('lock-line') else PURPLE)})
 return {'id':name,'file':'draft/'+name+'.png','frames':len(ff),'frameSize':[w,h],'columns':cols,'pivot':[w/2,h/2],'scale':{'numerator':25,'denominator':12}}
field=grid_source('magnetic-field-source.png',576,576,[.25,.7365])
halo=grid_source('magnetic-lock-source.png',336,204,[.3328,.7948],216)
shot=grid_source('accelerator-ring-source.png',360,360,[.298,.753])
beam=Image.open(S/'lock-beam.png').convert('RGBA');line=[];white=[]
for i in range(4):
 f=beam.crop((i*24,0,(i+1)*24,240)).rotate(90,expand=True).resize((120,12),Image.Resampling.LANCZOS).crop((28,0,92,12));f=snap(f,DANGER);line.append(f)
 a=np.array(f);a[:,:,:3]=(255,244,224);white.append(Image.fromarray(a))
# Four white frame masks deliberately preserve the original moving line textures.
lineData=sheet('lock-line-body',line,4);whiteData=sheet('lock-line-flash',[white[0]],1)
energy=Image.open(S/'electric-arcs.png').convert('RGBA');arcs=[];foot=[];scatter=[]
for i in range(8):
 f=snap(energy.crop((i*96,96,(i+1)*96,192)).resize((30,30),Image.Resampling.LANCZOS),palette=PURPLE[1:4]);canvas=Image.new('RGBA',(48,60))
 canvas.alpha_composite(f,(0,14));canvas.alpha_composite(f.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(18,4));arcs.append(canvas)
 f=halo[i].resize((56,34),Image.Resampling.LANCZOS);foot.append(snap(f))
for i in range(6):scatter.append(fade(rot(field[7].resize((72,72),Image.Resampling.NEAREST),i*8).resize((84,84),Image.Resampling.NEAREST),(6-i)/6))
windSrc=Path('C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port/assets/vfx/skills/anchor-sweep/draft/wind-pressure.png');shutil.copyfile(windSrc,S/'wind-reference.png');raw=Image.open(S/'wind-reference.png').convert('RGBA');wind=[]
for i in range(6):
 f=raw.crop(((i%3)*384,(i//3)*384,(i%3+1)*384,(i//3+1)*384)).resize((180,180),Image.Resampling.LANCZOS);wind.append(snap(f,palette=PURPLE[2:4],opacity=150,threshold=12))
assets=[sheet('magnetic-field',field,3),sheet('magnetic-lock',halo,4),lineData,whiteData,sheet('accelerator-ring',shot,4),sheet('flight-pressure',wind,3),sheet('player-magnetic-arcs',arcs,4),sheet('player-magnetic-halo',foot,4),sheet('player-demagnetize',scatter,3)]
for a in assets:
 a['durationsMs']=[100]*a['frames'] if a['id'].startswith('lock-line') else [160]*8 if a['id'] in ['magnetic-lock','player-magnetic-arcs','player-magnetic-halo'] else [50]*8 if a['id']=='accelerator-ring' else [80]*a['frames']
 if a['id']=='player-magnetic-arcs':a['pivot']=[24,50]
 if a['id']=='player-magnetic-halo':a['pivot']=[28,17]
 if a['id']=='magnetic-field':a['durationsMs']=[100]*8
 a['loop']=a['id'] in ['magnetic-lock','lock-line-body','player-magnetic-arcs','player-magnetic-halo','flight-pressure']
atlas=Image.open(S/'cargo-atlas.png').convert('RGBA');box=atlas.crop((23,243,608,518)).resize((262,123),Image.Resampling.LANCZOS)
boss=Image.open(S/'purple-idle.png').convert('RGBA').crop((0,0,96,96)).resize((192,192),Image.Resampling.NEAREST)
player=Image.open(S/'player-idle.png').convert('RGBA').crop((0,0,128,128)).resize((61,61),Image.Resampling.NEAREST)
beam=Image.open(S/'steel-atlas.png').convert('RGBA').crop((15,60,752,207)).resize((361,72),Image.Resampling.NEAREST)
def base(title,floor=860):
 im=Image.new('RGBA',(1920,1080),(15,22,32,255));d=ImageDraw.Draw(im);d.text((56,32),title,font=FONT,fill='#dde1e6');d.text((56,78),'1920×1080 / 镜头0.48换算；特效1像素=画布1像素。离线素材预览，非实机。',font=SMALL,fill='#99a5b5')
 for x in range(0,1920,361):im.alpha_composite(beam.crop((0,0,min(361,1920-x),72)),(x,floor))
 d.text((56,1010),'本轮不含新机体动作或真实判定；方向确认后再打包，接入由特效核心负责。',font=SMALL,fill='#7e8d9e');return im
def centered(im,f,pos):im.alpha_composite(f,(round(pos[0]-f.width/2),round(pos[1]-f.height/2)))
def savepair(name,ims,ds,index):
 if name=='magnetic-field' and (R/'manifest.json').exists():
  print('Approved magnetic-field GIFs retained without regeneration');return
 rgb=[f.convert('RGB') for f in ims];sample=Image.new('RGB',(1920,1080*3))
 for j,k in enumerate([0,index,len(rgb)-1]):sample.paste(rgb[k],(0,j*1080))
 pal=sample.quantize(colors=255);ff=[f.quantize(palette=pal,dither=Image.Dither.NONE) for f in rgb]
 for suffix,m in [('',1),('-quarter-speed',4)]:ff[0].save(D/(name+suffix+'.gif'),save_all=True,append_images=ff[1:],duration=[n*m for n in ds],loop=0,disposal=2,optimize=False)
 rgb[index].save(D/(name+'-preview.png'));rgb[index].convert('L').save(D/(name+'-gray.png'))
 with Image.open(D/(name+'.gif')) as normal,Image.open(D/(name+'-quarter-speed.gif')) as slow:
  assert normal.size==(1920,1080) and normal.n_frames==slow.n_frames
  total=0
  for i in range(normal.n_frames):
   normal.seek(i);slow.seek(i);assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes();assert slow.info['duration']==4*normal.info['duration'];total+=normal.info['duration']
  assert total==sum(ds)
 print(name,sum(ds),'ms; normal/quarter identical')
# 1: material ripple only, does not depict or define the 1200-world-unit selection radius.
ims=[]
for n in range(56):
 t=n*50;im=base('1 磁场波纹 / 8帧：由Boss向外扩散');im.alpha_composite(boss,(864,484))
 age=t-450
 if 0<=age<800:centered(im,field[age//100],(960,580))
 ImageDraw.Draw(im).text((56,920),'波纹表达吸附力量，不是选箱范围边界。机体只用原待机帧作尺度参照。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('magnetic-field',ims,[50]*56,20);del ims
# 3: all ten halo instances deliberately in the same phase, no staggering to conceal crowding.
slots=[(470+350*j,300+220*k) for k in range(3) for j in range(3)]+[(1550,630)]
ims=[]
for n in range(52):
 im=base('3 磁锁光环 / 8帧循环：同屏10箱');f=halo[(n*50//160)%8]
 for x,y in slots:centered(im,box,(x,y));centered(im,f,(x,y))
 ImageDraw.Draw(im).text((56,920),'每箱1个光环；10箱=10贴图对象、额外粒子发射器0。蓝箱仅作尺寸参照。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('magnetic-lock',ims,[50]*52,16);del ims
# 4: tiles/cropped tail composed from a texture; no raster/vector line drawing.
rays=[((570,290),(1500,620)),((615,565),(1430,310)),((1460,735),(590,430))]
def texture_ray(im,a,b,frame):
 dx=b[0]-a[0];dy=b[1]-a[1];length=round(math.hypot(dx,dy));strip=Image.new('RGBA',(length,12))
 for x in range(0,length,64):strip.alpha_composite(frame.crop((0,0,min(64,length-x),12)),(x,0))
 centered(im,rot(strip,math.degrees(math.atan2(dy,dx))),((a[0]+b[0])/2,(a[1]+b[1])/2))
ims=[]
for n in range(56):
 t=n*50;phase=t%1100;im=base('4 橙红锁定线 / 4帧：多角度，锁定结束闪白')
 for a,b in rays:
  if phase<650:texture_ray(im,a,b,white[(t//100)%4] if phase>=600 else line[(t//100)%4])
  centered(im,box,a)
 ImageDraw.Draw(im).text((56,920),'64px重复段+末段裁切；线宽固定，不拉长贴图。白闪示例50ms；时机由核心事件控制。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('lock-line',ims,[50]*56,12);del ims
# 5: ring plus two pressure afterimages; projectile motion is an offline event illustration only.
ims=[]
for n in range(60):
 t=n*50;im=base('5 磁轨射出 / 电弧环8帧 + 风压残影6帧');im.alpha_composite(boss,(350,250));age=t-500
 if age<0:centered(im,box,(610,410))
 elif age<1500:
  x=610+.768*age
  for delay,opacity in [(90,.65),(180,.35)]:centered(im,fade(wind[(max(0,age-delay)//80)%6],opacity),(max(570,x-.768*delay),410))
  centered(im,box,(x,410))
 if 0<=age<400:centered(im,shot[age//50],(610,410))
 ImageDraw.Draw(im).text((56,920),'每箱1电弧环+最多2风压残影；箱速示例1600世界单位/秒，未接入游戏物理。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('rail-launch',ims,[50]*60,12);del ims
# 10: two episodes, normal expiration and early Blink. Player remains at canvas center.
ims=[]
for n in range(124):
 t=n*50;im=base('10 玩家磁化 / 8帧电弧与脚环；6帧碎散',floor=556);im.alpha_composite(player,(944,495));episode=t<3800;age=t if episode else t-3800;end=3000 if episode else 1200;show=age<end
 if episode and age>=2000 and age<3000:show=(age//100)%2==0
 if show:
  i=(age//160)%8;im.alpha_composite(arcs[i],(936,506));centered(im,foot[i],(960,552))
 if end<=age<end+480:centered(im,scatter[(age-end)//80],(960,531))
 caption='3秒到期：最后1秒闪烁，结束碎散' if episode else '闪烁解除示例：提前解除，立即电弧碎散'
 ImageDraw.Draw(im).text((56,920),caption+'。只演示贴图时序，不实现状态或输入。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('player-magnetized',ims,[50]*124,20);del ims
meta={'date':'2026-09-30','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'priorityItems':[1,3,4,5,10],'assets':assets,'lockLine':{'body':'lock-line-body','flash':'lock-line-flash','tileLengthPx':64,'maxLengthExampleWorld':2400,'maxTilesPerArrayCrate':18,'arbitraryAngle':'texture repetition and cropped end; renderer rotation required, three off-axis examples previewed; runtime pixel sampling to be verified by core','flashMsAssumption':50},'budget':{'maxCrates':10,'arrayCrates':6,'trackingCrates':4,'lockTilesConservative':108,'magneticHalos':10,'acceleratorRings':10,'pressureAfterimages':20,'bossField':1,'playerOverlays':2,'priorityBatchPeakTextureInstances':151,'extraEmitterParticles':0,'fullSkillProvisionalReserve':260,'remainingEffectsReserve':109,'notMeasuredRuntimePerformance':True},'colourRoles':{'magnetic':'palettes/magnetic-purple.png','lockLine':'palettes/danger.png','reflectedCrates':'palettes/reflected-cyan.png','dust':'palettes/dust.png'},'remainingItems':[2,6,7,8,9,11],'pending':['user visual confirmation for each priority preview','formal manifest and frameData packaging after confirmation','core runtime timing, arbitrary angle sampling and full-load performance']}
old_spec_path=D/'rail-tether-preview.json'
if old_spec_path.exists():
 old_spec=json.loads(old_spec_path.read_text(encoding='utf-8'))
 for key in ['approvals','approvedIntegrationScope']:
  if key in old_spec:meta[key]=old_spec[key]
(D/'rail-tether-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Five priority GIF pairs built; no runtime manifest or activation authorization.')
