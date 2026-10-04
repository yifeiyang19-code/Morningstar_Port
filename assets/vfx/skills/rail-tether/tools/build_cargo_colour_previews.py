from pathlib import Path
import json,hashlib,math
from PIL import Image,ImageDraw
import numpy as np
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
if (D/'cargo-colour-preview.json').exists() and json.loads((D/'cargo-colour-preview.json').read_text(encoding='utf-8')).get('authorizedForCoreIntegration') is True:
 print('Approved cargo colour/native-size visuals are locked; preserve PNGs and GIFs.')
 raise SystemExit(0)
locked={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*') if p.suffix.lower() in ['.png','.gif'] or p.name in ['manifest.json','integration.json']}
old=(R/'tools/build_priority_previews.py').read_text(encoding='utf-8');exec(old[:old.index('field=grid_source')]);exec(old[old.index('atlas=Image.open'):old.index('# 1:')])
atlas=Image.open(S/'cargo-atlas.png').convert('RGBA');rects={'blue':(23,243,585,275),'red':(647,243,584,275),'yellow':(24,734,584,271)}
colours=['blue','red','yellow'];names={'blue':'蓝箱','red':'红箱','yellow':'黄箱'};heights=[256,224,176];native={256:(262,123),224:(229,108),176:(180,84)}
originals={};bodies={};cases=[];assetMap={};wraps={};wrapRaw=Image.open(R/'magnetic-cargo-wrap.png').convert('RGBA');baseWrap=[wrapRaw.crop(((i%4)*336,(i//4)*216,(i%4+1)*336,(i//4+1)*216)) for i in range(8)]
for worldH in heights:
 w,h=native[worldH]
 if worldH==256:
  wraps[worldH]=baseWrap;wrapId='magnetic-cargo-wrap';wrapFile='magnetic-cargo-wrap.png';fw,fh=336,216;pivot=[168,108];kind='direct'
 else:
  factor=worldH/256;inner=(math.floor(336*factor+.5),math.floor(216*factor+.5));fw=math.ceil(inner[0]/12)*12;fh=math.ceil(inner[1]/12)*12;offset=((fw-inner[0])//2,(fh-inner[1])//2);pivot=[offset[0]+inner[0]/2,offset[1]+inner[1]/2]
  ff=[]
  for f in baseWrap:
   # Native-size offline scaling, then locked RGB palette and blended-alpha cleanup; never runtime stretch.
   g=f.resize(inner,Image.Resampling.LANCZOS);a=np.array(g);rgb=a[:,:,:3].astype(np.int32);a[:,:,:3]=PURPLE[:4][((rgb[:,:,None,:]-PURPLE[:4])**2).sum(3).argmin(2)];a[:,:,3]=np.where(a[:,:,3]>=8,np.round(a[:,:,3]/8)*8,0).clip(0,232);g=Image.fromarray(a.astype(np.uint8));out=Image.new('RGBA',(fw,fh));out.paste(g,offset);ff.append(out)
  wraps[worldH]=ff;wrapId=f'magnetic-cargo-wrap-{worldH}';wrapFile='draft/'+wrapId+'.png';kind='modified';sheet(wrapId,ff,4)
 assetMap[wrapId]={'id':wrapId,'file':wrapFile,'frames':8,'frameSize':[fw,fh],'columns':4,'pivot':pivot,'scale':{'numerator':25,'denominator':12},'durationsMs':[80]*8,'loop':True,'alphaMode':'blended','classification':kind,'origin':'approved magnetic-cargo-wrap.png','offlineUniformFactor':worldH/256}
 for colour in colours:
  x,y,rw,rh=rects[colour];raw=atlas.crop((x,y,x+rw,y+rh));raw.save(S/f'cargo-{colour}-reference.png')
  if colour=='blue' and worldH==256:full=box.copy()
  else:
   factor=worldH*.48/275;visible=(min(w,math.floor(rw*factor+.5)),min(h,math.floor(rh*factor+.5)));g=raw.resize(visible,Image.Resampling.LANCZOS);full=Image.new('RGBA',(w,h));full.paste(g,(0,0))
  originals[colour,worldH]=full
  if colour=='blue' and worldH==256:body=Image.open(R/'terrain-magnetic-body.png').convert('RGBA');bodyId='terrain-magnetic-body';bodyFile='terrain-magnetic-body.png';kind='direct'
  else:
   # Preserve source structure and alpha; turn metal luminance into the fixed Boss-purple palette.
   a=np.array(full);lum=(a[:,:,:3]*np.array([.2126,.7152,.0722])).sum(2);plum=(PURPLE[:4]*np.array([.2126,.7152,.0722])).sum(1);indices=abs(lum[:,:,None]-plum).argmin(2);a[:,:,:3]=PURPLE[:4][indices];a[:,:,3]=np.where(a[:,:,3]>=64,160,0);body=Image.fromarray(a.astype(np.uint8));bodyId=f'terrain-magnetic-body-{colour}-{worldH}';bodyFile='draft/'+bodyId+'.png';kind='modified';body.save(R/bodyFile)
  bodies[colour,worldH]=body
  assetMap[bodyId]={'id':bodyId,'file':bodyFile,'frames':1,'frameSize':[w,h],'columns':1,'pivot':[w/2,h/2],'scale':{'numerator':25,'denominator':12},'alphaMode':'blended','classification':kind,'origin':f'source/cargo-{colour}-reference.png','sourceRect':[x,y,rw,rh],'offlineUniformFactor':worldH*.48/275}
  cases.append({'colour':colour,'worldHeight':worldH,'nativeFootprint':[w,h],'wrap':wrapId,'terrainBody':bodyId,'bodyVisibleBounds':list(full.getbbox()),'status':'user-approved' if colour=='blue' and worldH==256 else 'implemented-awaiting-review'})
# Common preview placement only, never geometric art.
xs=[410,960,1510];ys=[280,505,710]
def cargo_wrap(im,f,pos,worldH):
 a=assetMap['magnetic-cargo-wrap' if worldH==256 else f'magnetic-cargo-wrap-{worldH}'];px,py=a['pivot'];im.alpha_composite(f,(round(pos[0]-px),round(pos[1]-py)))
ims=[]
for n in range(64):
 t=n*50;im=base('其它颜色货箱适配 / 蓝、红、黄 × 三档原生尺寸')
 for row,h in enumerate(heights):
  for col,colour in enumerate(colours):
   center=(xs[col],ys[row]);centered(im,originals[colour,h],center)
   if t>=350:cargo_wrap(im,fade(wraps[h][((t-350)//80)%8],min(1,(t-350)/120)),center,h)
   ImageDraw.Draw(im).text((xs[col]-135,ys[row]+85),f'{names[colour]} / 世界高{h}',font=SMALL,fill='#adb5c2')
 ImageDraw.Draw(im).text((56,920),'紫光保持同一画风；每个颜色使用自己的原箱结构。先看未包裹原色，再看整箱包裹。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('cargo-colours',ims,[50]*64,20);del ims
vertical=beam.rotate(90,expand=True);ims=[]
for n in range(80):
 t=n*50;age=t-400;progress=max(0,min(1,age/1100));im=base('其它颜色穿墙适配 / 各自原箱结构 + 同一紫色包裹')
 for col,colour in enumerate(colours):
  wx=xs[col]-36
  for wy in [175,536]:im.alpha_composite(vertical.crop((0,0,72,min(361,840-wy))),(wx,wy))
  for row,h in enumerate(heights):
   pos=(xs[col]+190-progress*380,ys[row]);w,hh=native[h];cross=pos[0]+w/2>wx and pos[0]-w/2<wx+72
   # Draw actual cargo below opaque terrain, then the same-position magnetic body only while occluded.
   centered(im,originals[colour,h],pos)
   sy=ys[row]-math.ceil(hh/2)-10;im.alpha_composite(vertical.crop((0,0,72,hh+20)),(wx,sy))
   if cross and age>=0:centered(im,bodies[colour,h],pos)
   if age>=0:cargo_wrap(im,fade(wraps[h][(age//80)%8],min(1,age/120)),pos,h)
   ImageDraw.Draw(im).text((xs[col]-160,ys[row]+85),f'{names[colour]} / 世界高{h}',font=SMALL,fill='#adb5c2')
 ImageDraw.Draw(im).text((56,920),'箱体结构按颜色分档；穿墙后保持紫光，包裹寿命仍由该箱自己的终点控制。',font=SMALL,fill='#c6c0b9');ims.append(im)
savepair('cargo-colours-terrain',ims,[50]*80,19);del ims
spec={'date':'2026-09-30','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'scope':'Colour adaptation blue/red/yellow, native size checks256/224/176; new cases await visual confirmation','source':'existing cargo-short-atlas pixels, source rectangle structure retained; approved wrap directly reused or uniformly resized offline; no new drawn lines/shapes','cases':cases,'assets':list(assetMap.values()),'budget':{'previewCrates':9,'maxRuntimeCrates':10,'envelopesAt10':10,'terrainBodiesAt10':10,'extraEmitterParticles':0,'sameMotionTexturePool':60,'withPriorityConservative':211,'note':'size/colour switches select one native sheet, not additional sprites'},'pending':['user review of new red/yellow and smaller size candidates','manifest/core support expansion only after approval','actual integrated layering and performance']}
(D/'cargo-colour-preview.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
desc=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'));desc['colourAdaptation']={'date':'2026-09-30','status':'implemented-awaiting-review','previewSpec':'draft/cargo-colour-preview.json','authorizedForCoreIntegration':False,'requestedByUser':'visual approved; adapt other cargo colours','approvalOfNewCases':False};(R/'vfx-description.json').write_text(json.dumps(desc,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for name,digest in locked.items():assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest,'Approved or existing art changed:'+name
p=R/'README.md';s=p.read_text(encoding='utf-8');s=s.split('## 其他颜色适配预览')[0];s+='\n## 其他颜色适配预览（2026-09-30 已实现待验收）\n\n用户再次确认当前视觉通过，并要求适配其他颜色。新增蓝/红/黄三色×256/224/176世界高九种预览；当前formal manifest与原蓝箱批准范围不变，未确认的新颜色/尺寸不擅自加载。\n\n来源：各色原箱分别从cargo-atlas裁取，红箱使用[647,243,584,275]、黄箱使用[24,734,584,271]，保留加强角件与原面板结构。256档直接复用通过的8帧wrap；224/176档从通过wrap按同一比例离线缩至原生像素，并吸附相同紫色板，运行时都固定25/12。穿墙箱体按各自source像素量化Boss紫，并保持原始尺寸差异，以透明边补齐帧，不能把蓝箱结构当红黄箱。黄箱原271高与275注册高度的差别保留。\n\n新增wrap候选各8帧（224档300×192、176档240×156）；新穿墙结构候选各1张。256档蓝箱通过图全字节保持。原生箱帧分别262×123、229×108、180×84；实际可见尺寸保存在cargo-colour-preview.json，注册点按原框中心。没有运行时非等比拉伸。\n\n两个正常GIF：cargo-colours、cargo-colours-terrain，各附quarter-speed；均1920×1080/0.48，同图逐帧4倍延时。预览9箱，运行最多10箱仍只有10包裹+10穿墙箱体；按尺寸/颜色选表不叠加更多对象，整招当前保守对象211、额外粒子0，性能仍待核心实测。新案例待用户确认后扩展manifest与supportedCargo。\n';p.write_text(s,encoding='utf-8')
print('PASS colour/native-size previews built; approved art and runtime manifest/integration unchanged.')
