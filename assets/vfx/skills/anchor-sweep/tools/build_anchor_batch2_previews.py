from pathlib import Path
import json,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';ref=S/'v2-reference'
old=(R/'tools/build_anchor_v2_previews.py').read_text(encoding='utf-8');exec(old[old.index('font=ImageFont'):old.index('ims=[]')])
ORANGE=(255,76,32);BRIGHT=(255,121,46);WHITE=(255,244,224);DUST=(133,128,130)
pal=Image.new('RGB',(4,1));pal.putdata([ORANGE,BRIGHT,WHITE,(230,60,26)]);pal.save(R/'palettes/warning.png')
player=Image.open(R.parents[2]/'images/player/player_idle.png').convert('RGBA').crop((0,0,128,128)).resize((61,61),Image.Resampling.NEAREST)
def rgba(mask,col,alpha=255):
 a=np.zeros((*mask.shape,4),dtype=np.uint8);a[:,:,:3]=col;a[:,:,3]=mask.astype(np.uint8)*alpha;return Image.fromarray(a)
def erode2(m):
 p=np.pad(m,2);out=m.copy();h,w=m.shape
 for dy in range(-2,3):
  for dx in range(-2,3):
   if dx*dx+dy*dy<=4:out &= p[2+dy:2+dy+h,2+dx:2+dx+w]
 return out
def scene(title):
 im=base(title)
 for x in range(0,1920,32):im.alpha_composite(platform,(x,584))
 for x,y in [(540,675),(860,675),(1150,675),(650,302),(970,302)]:im.alpha_composite(box,(x,y))
 im.alpha_composite(actor,(84,328));im.alpha_composite(player,(930,527));return im
raw=Image.open(S/'semicircle-warning-source.png').convert('RGBA');a=np.array(raw);mask=Image.fromarray(np.uint8(a[:,:,3]>=200)*255);raw=raw.crop(mask.getbbox())
records={}
for world,r in [(1428,685),(1430,686)]:
 src=np.array(raw.resize((r+1,2*r+1),Image.Resampling.NEAREST));rect=np.zeros_like(src)
 # Offline registration correction of AI ellipse; resample its raster rows onto exact radial spans.
 for y in range(2*r+1):
  xs=np.flatnonzero(src[y,:,3]>=200)
  if not len(xs):continue
  end=round(math.sqrt(max(0,r*r-(y-r)**2)));idx=np.rint(np.linspace(xs.min(),xs.max(),end+1)).astype(int)
  rect[y,:end+1]=src[y,idx];rect[y,:end+1,3]=255
 m=np.pad(rect[:,:,3]>0,4);edge=m & ~erode2(m)
 fill=rgba(m,ORANGE,42);border=rgba(edge,BRIGHT);flash=rgba(edge,WHITE)
 for label,f in [('fill',fill),('edge',border),('flash',flash)]:f.save(D/f'warning-{label}-{world}.png')
 xs=np.where(edge[r+4])[0];assert len(xs[xs>r//2])==2
 records[str(world)]={'radiusWorld':world,'rasterRadiusPx':r,'size':list(fill.size),'pivot':[4,r+4],'edgeWidthPx':2,'scale':{'numerator':25,'denominator':12},'roundingErrorCanvasPx':round(r-world*.48,4)}
 timeline=[(-300,300)]+[(t,100) for t in range(0,1600,100)]+[(1600,180),(1780,520)];ims=[]
 for t,dt in timeline:
  im=scene(f'04 半圆预警 / 半径 {world} 世界单位 / 正式镜头 0.48')
  if 0<=t<1600:
   u=min(1,max(.001,t/1400));fw=max(1,round((r+1)*u));fh=max(1,round((2*r+1)*u))
   body=fill.crop((4,4,r+5,2*r+5)).resize((fw,fh),Image.Resampling.NEAREST)
   im.alpha_composite(body,(275,540-fh//2));im.alpha_composite(border,(271,536-r))
   if t>=1400:im.alpha_composite(flash,(271,536-r))
  im.alpha_composite(player,(930,527));d=ImageDraw.Draw(im)
  d.text((64,865),'橙红边界始终标出最终范围；填充由内向外推进；最后0.2秒边缘闪白。',font=font,fill='#e0b5a0')
  d.text((64,910),f'半径 {world*.48:.2f} 画布像素；上下出屏正常，不缩小适屏。两档外沿均2像素。',font=small,fill='#b6bdc7')
  d.text((64,955),'玩家位于镜头中心附近；货箱仅作遮挡与尺度参考，静态机体不代表接入动作。',font=small,fill='#99a5b5');ims.append(im)
 savepair(f'semicircle-warning-{world}',ims,[v for t,v in timeline],14);del ims
# Outline registered to the cargo raster, preserving clipped corners. Generated palette treatment only on outside border.
m=np.pad(np.array(box.getchannel('A'))>=160,6);outline=(np.array(Image.fromarray(np.uint8(m)*255).filter(ImageFilter.MaxFilter(5)))>0)&~m
art=Image.open(S/'crate-outline-source.png').convert('RGBA');art=art.crop(art.getbbox()).resize(box.size,Image.Resampling.NEAREST);a=np.array(art)
high=np.zeros_like(m);high[6:129,6:268]=(a[:,:,1]>90)&(a[:,:,3]>100);high=np.array(Image.fromarray(np.uint8(high)*255).filter(ImageFilter.MaxFilter(9)))>0
ff=[]
for col,alpha in [(ORANGE,200),(BRIGHT,235),(ORANGE,255),((230,60,26),230)]:
 a=np.array(rgba(outline,col,alpha));a[outline&high,:3]=BRIGHT;ff.append(Image.fromarray(a))
out=Image.new('RGBA',(1096,135))
for i,f in enumerate(ff):out.paste(f,(i*274,0))
out.save(D/'crate-warning-outline.png');ims=[]
for n in range(20):
 im=base('05 货箱危险描边 / 4帧循环 / 12箱同屏')
 for j in range(12):
  x=300+(j%4)*350;y=220+(j//4)*205;im.alpha_composite(box,(x,y));im.alpha_composite(ff[n%4],(x-6,y-6))
 d=ImageDraw.Draw(im);d.text((64,910),'只描外轮廓和角部亮点：不填红箱体、不加外发光；全部同步也保留箱间间隙。',font=font,fill='#e0b5a0')
 d.text((64,955),'每箱1个描边动画，12箱共12个；4帧 × 120ms = 480ms循环。无额外粒子。',font=small,fill='#99a5b5');ims.append(im)
savepair('crate-warning-outline',ims,[120]*20,2);del ims
# Six original generated wind frames: offline enlargement and nearest sampling, never runtime texture stretch.
raw=Image.open(S/'wind-pressure-source.png').convert('RGBA');cells=[];rmax=0
for i in range(6):
 a=np.array(raw.crop(((i%3)*512,(i//3)*512,(i%3+1)*512,(i//3+1)*512)));m=(a[:,:,3]>=128)&(a[:,:,:3].mean(2)>160)
 y,x=np.where(m);rmax=max(rmax,float(np.hypot(x-256,y-256).max()));cells.append(rgba(m,DUST,[180,210,230,180,110,55][i]))
# 1392-square master is partitioned into six 696x464 sections. Six-frame sheet is 1392x1392, within contract.
N=1392;C=696;H=464;scale=685/rmax;wind={}
for label,angle in [('up',-60),('flat',0),('down',60)]:
 theta=math.radians(angle);co=math.cos(theta)/scale;si=math.sin(theta)/scale
 frames=[]
 for i,f in enumerate(cells):
  transformed=f.transform((N,N),Image.Transform.AFFINE,(co,si,256-co*C-si*C,-si,co,256+si*C-co*C),Image.Resampling.BICUBIC)
  clean=transformed.getchannel('A').filter(ImageFilter.MedianFilter(3));m=np.array(clean)>=[180,210,230,180,110,55][i]*.5
  frames.append(rgba(m,DUST,[180,210,230,180,110,55][i]))
 wind[label]=frames
 for q in range(6):
  ox=(q%2)*C;oy=(q//2)*H;out=Image.new('RGBA',(C*2,H*3))
  for i,f in enumerate(frames):out.paste(f.crop((ox,oy,ox+C,oy+H)),((i%2)*C,(i//2)*H))
  out.save(D/f'wind-radius-1428-{label}-part-{q+1}.png')
ims=[];ds=[]
for label,caption in [('up','上斩 -60°'),('flat','平斩 0°'),('down','下斩 +60°')]:
 for index,dt in [(-1,420)]+[(i,30) for i in range(6)]+[(-1,400)]:
  im=scene('03 出手风压 / 半径1428尺度 / '+caption)
  if index>=0:im.alpha_composite(wind[label][index],(275-C,540-C))
  d=ImageDraw.Draw(im);d.text((64,865),'六帧 × 30ms = 180ms；上斩、平斩、下斩依次播放，使用同一握持点。',font=font,fill='#c6c0b9')
  d.text((64,915),'沿用尘土色板，无外发光；挥斩方向不改变前方完整180°判定，左右朝向可镜像。',font=small,fill='#99a5b5');ims.append(im);ds.append(dt)
savepair('wind-pressure-radius-1428',ims,ds,3);del ims
meta={'date':'2026-09-29','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'confirmedRadiusWorld':1428,'radiusConfirmation':'Latest user confirmation relayed by VFX core; supersedes1314.1430 is optional only.','optionalRadiusWorld':1430,'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'warning':{'source':'new/reference-edited with imagegen; offline silhouette registration correction and palette quantization','layers':['fill','edge','white-flash'],'sizes':records,'windupPreviewMs':1600,'fillCompleteMs':1400,'preReleaseWhiteFlashMs':200,'runtimeStrategy':'choose baked exact radius edge; fill scales nearest independently; never scale edge bitmap; offline exporter can regenerate intermediate radii with same2px width','collisionAuthority':'core, not texture','layerProtection':'core must mask dust alpha within3px guard band around edge, preserving specified layer order'},'crateOutline':{'source':'modified cargo alpha silhouette plus imagegen warning treatment','frames':4,'frameSize':[274,135],'pivot':[137,129],'boxSize':[262,123],'durationsMs':[120]*4,'instancesAt12Crates':12,'extraEmitterParticles':0,'otherBoxSizes':'derive additional silhouette size variants; never stretch outline'},'windPressure':{'source':'modified existing generated six-frame art','frames':6,'radiusWorld':1428,'masterSize':[1392,1392],'masterPivot':[696,696],'anglesClockwise':[-60,0,60],'tileSize':[696,464],'tileGrid':[2,3],'sheetSize':[1392,1392],'synchronizedPartsPerDirection':6,'partPivots':[[0,0]]*6,'partOffsetsCanvasPx':[[-696, -696], [0, -696], [-696, -232], [0, -232], [-696, 232], [0, 232]],'durationsMs':[30]*6},'pending':['user visual approval','formal manifest packaging and integration authorization','core runtime visibility and final radius acceptance']}
(D/'anchor-v2-batch2-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
v=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'));v['v2Batch1']['secondBatch']='preview ready at1428;1314 superseded';v['v2Batch2']={'date':'2026-09-29','status':'implemented-awaiting-review','confirmedRadiusWorld':1428,'optionalRadiusWorld':1430,'previewSpec':'draft/anchor-v2-batch2-preview.json','authorizedForCoreIntegration':False};(R/'vfx-description.json').write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
v=json.loads((D/'anchor-v2-preview.json').read_text(encoding='utf-8'));v['windPressure']['supersededBy']='draft/anchor-v2-batch2-preview.json';v['pending']=[p for p in v['pending'] if p!='core measured radius for batch2'];(D/'anchor-v2-preview.json').write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for p in list(D.glob('warning-*-14*.png'))+list(D.glob('wind-radius-1428-*.png'))+[D/'crate-warning-outline.png']:
 im=Image.open(p);assert max(im.size)<=2048 and im.mode=='RGBA'
assert len({f.tobytes() for f in ff})==4
print('PASS: fixed2px edge; four outline frames; six wind frames; sheets<=2048; all GIF slow frames match normal and duration4x.')

