from pathlib import Path
import math,json
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source'
ref=S/'v2-reference'
dustcolor=tuple(Image.open(R/'palettes/dust.png').convert('RGB').getpixel((0,0)))
metal=np.array(list(Image.open(R/'palettes/metal.png').convert('RGB').get_flattened_data()),dtype=np.int32)
def split(im,w,h,cols,n):return [im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h)) for i in range(n)]
dust=split(Image.open(ref/'impact-dust.png').convert('RGBA'),192,96,8,8)
sparks=split(Image.open(ref/'friction-sparks.png').convert('RGBA'),24,24,8,8)
def dustsnap(im,opacity=220):
 a=np.array(im);mask=a[:,:,3]>=96
 a[:,:,:3]=dustcolor;a[:,:,3]=np.where(mask,opacity,0)
 return Image.fromarray(a)
raw=Image.open(S/'ground-impact-source.png').convert('RGBA');impact=[]
cw=raw.width/4;ch=raw.height/2
for i in range(8):
 # Uniform scale: crop each square source cell to a 2:1 rectangle around its baseline.
 x=(i%4)*cw;y=(i//4)*ch
 cell=raw.crop((round(x),round(y+ch*.405),round(x+cw),round(y+ch*.405+cw/2)))
 impact.append(dustsnap(cell.resize((192,96),Image.Resampling.LANCZOS),[240,240,220,190,150,110,70,35][i]))
raw=Image.open(S/'wind-pressure-source.png').convert('RGBA');wind=[]
for i in range(6):
 cell=raw.crop(((i%3)*512,(i//3)*512,(i%3+1)*512,(i//3+1)*512))
 wind.append(dustsnap(cell.resize((384,384),Image.Resampling.LANCZOS),[170,200,220,170,100,45][i]))
raw=Image.open(S/'ground-crack-source.png').convert('RGBA');a=np.array(raw);a[:,:,3]=np.where(a[:,:,3]>=128,255,0);raw=Image.fromarray(a);raw=raw.crop(raw.getbbox());raw.thumbnail((192,36),Image.Resampling.LANCZOS)
a=np.array(raw);rgb=a[:,:,:3].astype(np.int32);a[:,:,:3]=metal[:5][((rgb[:,:,None,:]-metal[:5])**2).sum(3).argmin(2)];a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
crack=Image.new('RGBA',(192,48));crack.paste(Image.fromarray(a),((192-raw.width)//2,12));crack.save(D/'ground-crack.png')
def sheet(ff,w,h,cols,path):
 out=Image.new('RGBA',(w*cols,h*math.ceil(len(ff)/cols)))
 for i,f in enumerate(ff):out.paste(f,((i%cols)*w,(i//cols)*h))
 out.save(path)
sheet(dust,192,96,8,D/'crate-impact-dust.png');sheet(sparks,24,24,8,D/'crate-impact-sparks.png')
sheet(impact,192,96,8,D/'ground-impact.png');sheet(wind,384,384,3,D/'wind-pressure.png')
# Offline nearest-neighbor supersampled rotations, fixed center, no scaling in the renderer.
def turned(f,angle):return f.resize((3072,3072),Image.Resampling.NEAREST).rotate(angle,resample=Image.Resampling.NEAREST).resize((384,384),Image.Resampling.NEAREST)
up=[turned(f,60) for f in wind];down=[turned(f,-60) for f in wind]
sheet(up,384,384,3,D/'wind-pressure-up.png');sheet(down,384,384,3,D/'wind-pressure-down.png')
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',28);small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',21)
boxatlas=Image.open(R.parents[2]/'images/rework/production-study-v1/cargo-short-atlas.png').convert('RGBA')
box=boxatlas.crop((23,243,608,518)).resize((262,123),Image.Resampling.LANCZOS)
actor=Image.open(ref/'K4.png').convert('RGBA').resize((384,384),Image.Resampling.NEAREST)
platform=Image.open(R.parents[2]/'images/rework/p7/platform.png').convert('RGBA')
def base(title):
 im=Image.new('RGBA',(1920,1080),(15,22,32,255));d=ImageDraw.Draw(im)
 d.text((64,40),title,font=font,fill='#dde1e6')
 d.text((64,86),'1920×1080 / 镜头0.48：特效1像素=画布1像素；素材离线合成，非实机',font=small,fill='#99a5b5')
 d.text((64,1015),'只审阅素材方向；不代表判定范围、击飞物理或游戏帧率验收。',font=small,fill='#7e8d9e')
 return im
# Shared palette for every frame of each GIF prevents palette flicker.
def savepair(name,ims,ds,still):
 rgb=[im.convert('RGB') for im in ims]
 palette=rgb[still].quantize(colors=255)
 frames=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in rgb]
 for suffix,mult in [('',1),('-quarter-speed',4)]:
  frames[0].save(D/(name+suffix+'.gif'),save_all=True,append_images=frames[1:],duration=[v*mult for v in ds],loop=0,disposal=2,optimize=False)
 rgb[still].save(D/(name+'-preview.png'))
 for suffix,mult in [('',1),('-quarter-speed',4)]:
  with Image.open(D/(name+suffix+'.gif')) as g:
   total=0
   for i in range(g.n_frames):g.seek(i);total+=g.info['duration']
   assert total==sum(ds)*mult
 # Compare decoded frames at corresponding timeline points, including encoder-merged stills.
 with Image.open(D/(name+'.gif')) as normal,Image.open(D/(name+'-quarter-speed.gif')) as slow:
  assert normal.n_frames==slow.n_frames
  for i in range(normal.n_frames):
   normal.seek(i);slow.seek(i)
   assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes()
   assert slow.info['duration']==4*normal.info['duration']
 print(name,sum(ds),'ms; normal/quarter pixel-identical')
ims=[]
for n in range(74):
 t=n*30;im=base('01 货箱击飞：轻量撞击火花 + 尘爆 / 12箱同屏')
 im.alpha_composite(actor,(0,460))
 for j in range(12):
  x=460+(j%4)*344;y=210+(j//4)*235;age=t-420
  u=max(0,min(age,400))/400;dx=round((12+(j%4)*6)*u);dy=round(-30*math.sin(u*math.pi/2))
  im.alpha_composite(box,(x+dx,y+dy))
  if 0<=age<480:
   im.alpha_composite(dust[min(7,int(age//60))],(x+75-96,y+100-80))
  if 0<=age<240:
   f=sparks[min(7,int(age//30))]
   for ox,oy in [(-12,-5),(0,0),(12,-8)]:im.alpha_composite(f,(x+75+ox-12,y+85+oy-24))
 d=ImageDraw.Draw(im);d.text((64,915),'每箱：1尘爆 + 3火花 = 4个动画实例；12箱峰值48个，无额外粒子发射器。',font=font,fill='#c6c0b9')
 d.text((64,960),'原机体包直接复用：尘爆192×96 / pivot96,80；火花24×24 / pivot12,24。',font=small,fill='#99a5b5')
 ims.append(im)
savepair('crate-launch',ims,[30]*74,16);del ims
# Ground sequence holds the crack exactly 8 seconds before fade begins.
timeline=[(0,420)]+[(420+i*60,60) for i in range(8)]+[(900,7520)]+[(t,100) for t in range(8420,9420,100)]+[(9420,400)]
ims=[]
for t,duration in timeline:
 im=base('02 锚落地：横向冲击波 + 碎石 / 裂纹停留8秒后淡出');im.alpha_composite(actor,(485,394))
 for x in range(320,1640,platform.width):im.alpha_composite(platform,(x,650))
 age=t-420
 if age>=0:
  f=crack.copy();opacity=1 if age<8000 else max(0,1-(age-8000)/1000)
  f.putalpha(f.getchannel('A').point(lambda a:round(a*opacity))); f=f.crop((0,0,192,28)); im.alpha_composite(f,(1050-96,650-12))
 if 0<=age<480:im.alpha_composite(impact[min(7,int(age//60))],(1050-96,650-80))
 d=ImageDraw.Draw(im);d.text((720,760),'实际画布尺度；仅真实接触地面时触发',font=font,fill='#c6c0b9')
 d.text((720,810),'8帧冲击 480ms；裂纹从命中起保持8000ms，再用1000ms淡出（淡出时长假设）。',font=small,fill='#99a5b5')
 ims.append(im)
savepair('ground-impact',ims,[d for t,d in timeline],3);del ims
ims=[]
for n in range(74):
 t=n*30;im=base('03 出手风压：上斩 / 平斩 / 下斩方向对照');age=t-420
 for j,ff in enumerate([up,wind,down]):
  x=350+j*570;y=565
  im.alpha_composite(actor,(x-192,y-140))
  if 0<=age<180:im.alpha_composite(ff[min(5,int(age//30))],(x-192,y-192))
  d=ImageDraw.Draw(im);d.text((x-80,855),['上斩 -60°','平斩 0°','下斩 +60°'][j],font=font,fill='#c6c0b9')
 d=ImageDraw.Draw(im);d.text((64,925),'6帧 × 30ms = 180ms；局部风压弧不是预警边界，不定义或缩小前方180°判定。',font=small,fill='#99a5b5')
 d.text((64,965),'角度只改变挥斩表现；正式半径待核心实测。左右朝向可镜像，机体不整体旋转。',font=small,fill='#99a5b5')
 ims.append(im)
savepair('wind-pressure',ims,[30]*74,16)
meta={'status':'implemented-awaiting-review','camera':{'canvas':[1920,1080],'zoom':0.48,'vfxScale':'25/12','offlinePreview':True},'crateLaunch':{'source':'direct mech friction-sparks + impact-dust','frames':8,'instancesPerCrate':4,'instancesAt12Crates':48,'extraEmitterParticles':0},'groundImpact':{'source':'reference-edited new art','frames':8,'frameSize':[192,96],'pivot':[96,80],'durationsMs':[60]*8},'groundCrack':{'source':'reference-edited new art','frames':1,'frameSize':[192,48],'pivot':[96,12],'holdMs':8000,'fadeMsAssumption':1000},'windPressure':{'source':'reference-edited new art','frames':6,'frameSize':[384,384],'pivot':[192,192],'durationsMs':[30]*6,'previewsDegrees':[-60,0,60],'radiusIsGameplayAuthority':False},'layerOrder':['crack','warning/outline','anchor/chain','sparks/dust','white-flash'],'warningProtection':'core must protect warning boundary through effect alpha/mask; no new warning art in batch1','authorizedForCoreIntegration':False,'pending':['user visual approval','formal manifest packaging','core measured radius for batch2','runtime performance and visibility checks']}
(D/'anchor-v2-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for ff,w,h in [(dust,192,96),(sparks,24,24),(impact,192,96),(wind,384,384)]:
 for f in ff:assert f.size==(w,h) and f.getbbox()
for f in impact+wind+up+down:
 a=np.array(f);assert all(tuple(v)==dustcolor for v in a[a[:,:,3]>0,:3])
assert Image.open(D/'crate-impact-dust.png').tobytes()==Image.open(ref/'impact-dust.png').tobytes()
assert Image.open(D/'crate-impact-sparks.png').tobytes()==Image.open(ref/'friction-sparks.png').tobytes()
print('PASS: original dust/spark exact pixels and pivots; source palettes; 8/8/6 frame counts; no engine changes.')

