from pathlib import Path
import json, math, hashlib
import numpy as np
from PIL import Image, ImageDraw
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
if (R/'manifest.json').exists() and any(a.get('id')=='lock-line-body' for a in json.loads((R/'manifest.json').read_text(encoding='utf-8')).get('sheets',[])):
 print('Approved lock-line packet is locked; preview regeneration skipped.')
 raise SystemExit(0)
allowed={'draft/lock-line-body.png','draft/lock-line-flash.png','draft/lock-line.gif','draft/lock-line-quarter-speed.gif','draft/lock-line-preview.png','draft/lock-line-gray.png'}
locked={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*') if (p.suffix.lower() in ['.png','.gif'] or p.name in ['manifest.json','integration.json']) and str(p.relative_to(R)).replace('\\','/') not in allowed}
old=(R/'tools/build_priority_previews.py').read_text(encoding='utf-8')
exec(old[:old.index('field=grid_source')]);exec(old[old.index('atlas=Image.open'):old.index('# 1:')])
# Texture adaptation only: crop the existing beam and quantize it to the warning palette.
# White is reserved for the final lock flash rather than the ordinary line core.
source=Image.open(S/'lock-beam.png').convert('RGBA');line=[]
for i in range(4):
 f=source.crop((i*24,0,(i+1)*24,240)).rotate(90,expand=True).resize((120,12),Image.Resampling.LANCZOS).crop((28,0,92,12))
 f=snap(f,DANGER);a=np.array(f);original=a[:,:,:3].copy();a[np.all(original==(255,244,224),axis=2),:3]=[(255,121,46),(255,76,32),(255,76,32),(255,121,46)][i]
 if i==2:a[np.all(original==(255,121,46),axis=2),:3]=(230,60,26)
 if i==3:a[np.all(original==(255,121,46),axis=2),:3]=(255,76,32)
 line.append(Image.fromarray(a))
lineData=sheet('lock-line-body',line,4)
a=np.array(line[0]);a[:,:,:3]=(255,244,224);flash=Image.fromarray(a)
flashData=sheet('lock-line-flash',[flash],1)
wrapRaw=Image.open(R/'magnetic-cargo-wrap.png').convert('RGBA')
wrap=[wrapRaw.crop(((i%4)*336,(i//4)*216,(i%4+1)*336,(i//4+1)*216)) for i in range(8)]
boxes={'blue':box}
for colour,rect in [('red',(647,243,584,275)),('yellow',(24,734,584,271))]:
 x,y,w,h=rect;src=atlas.crop((x,y,x+w,y+h));vis=(math.floor(w*256*.48/275+.5),math.floor(h*256*.48/275+.5));f=Image.new('RGBA',(262,123));f.paste(src.resize(vis,Image.Resampling.LANCZOS),(0,0));boxes[colour]=f

def texture_ray(im,start,end,tile):
 dx,dy=end[0]-start[0],end[1]-start[1];length=round(math.hypot(dx,dy));strip=Image.new('RGBA',(length,12))
 for x in range(0,length,64):strip.alpha_composite(tile.crop((0,0,min(64,length-x),12)),(x,0))
 # Preview-only nearest-pixel oversampling; the core must verify runtime orientation separately.
 centered(im,rot(strip,math.degrees(math.atan2(dy,dx))),((start[0]+end[0])/2,(start[1]+end[1])/2))
 return math.ceil(length/64)

target=(960,535)
cases=[{'name':'水平锁定','starts':[(430,535)],'colours':['blue']},{'name':'斜向锁定','starts':[(1480,285)],'colours':['red']},{'name':'接近垂直的锁定','starts':[(1010,250)],'colours':['yellow']},{'name':'六线同时出现：辨识度压力样例','starts':[(380,275),(920,275),(1460,275),(380,705),(920,705),(1460,705)],'colours':['blue','red','yellow','red','yellow','blue']}]
ims=[];ds=[];samples=[];peakTiles=0
for n in range(120):
 t=n*50;caseIndex=t//1500;age=t%1500;case=cases[caseIndex]
 im=base('4 橙红锁定线 / 4帧循环 + 1帧锁定闪白')
 # The platform is an existing texture placed under the centred player as a scale reference.
 im.alpha_composite(beam,(779,560));centered(im,player,target)
 ImageDraw.Draw(im).text((56,139),case['name'],font=FONT,fill='#dde1e6')
 active=250<=age<850;white=850<=age<900;tiles=0
 if active:
  for start in case['starts']:tiles+=texture_ray(im,start,target,line[((age-250)//100)%4])
 for start,colour in zip(case['starts'],case['colours']):
  centered(im,boxes[colour],start);centered(im,wrap[(t//80)%8],start)
 # White is drawn last, above cargo and magnetic wrap.
 if white:
  for start in case['starts']:tiles+=texture_ray(im,start,target,flash)
 peakTiles=max(peakTiles,tiles)
 caption='橙红锁定中：600毫秒' if active else '锁定完成：闪白50毫秒' if white else '待锁定' if age<250 else '锁定线消失；箱体紫光仍保留'
 ImageDraw.Draw(im).text((56,920),caption,font=SMALL,fill='#c6c0b9')
 ImageDraw.Draw(im).text((56,961),'前三段看方向；末段仅测试六线重叠，不代表实际同时发射。',font=SMALL,fill='#99a5b5')
 ims.append(im.convert('RGB'));ds.append(50)
 if n in [5,8,10,12,15,17,35,45,47,65,75,77,95,100,105,107]:samples.append(ims[-1].resize((480,270),Image.Resampling.NEAREST))
# Reserve exact warning and magnetic colours in the common GIF palette, including the white flash.
sample=Image.new('RGB',(480,270*len(samples)))
for i,f in enumerate(samples):sample.paste(f,(0,i*270))
q=sample.quantize(colors=240,dither=Image.Dither.NONE);ordinary=q.getpalette()[:720]
reserved=[tuple(c) for c in DANGER]+[tuple(c) for c in PURPLE]
colors=list(dict.fromkeys(reserved));colors += [tuple(ordinary[i:i+3]) for i in range(0,len(ordinary),3) if tuple(ordinary[i:i+3]) not in colors]
colors=colors[:256];colors.extend([(0,0,0)]*(256-len(colors)))
pal=Image.new('P',(1,1));pal.putpalette([v for c in colors for v in c]);ff=[f.quantize(palette=pal,dither=Image.Dither.NONE) for f in ims]
for suffix,m in [('',1),('-quarter-speed',4)]:ff[0].save(D/('lock-line'+suffix+'.gif'),save_all=True,append_images=ff[1:],duration=[v*m for v in ds],loop=0,disposal=2,optimize=False)
ims[100].save(D/'lock-line-preview.png');ims[100].convert('L').save(D/'lock-line-gray.png')
checks={'canvas':[1920,1080],'sourceFramesDistinct':len({f.tobytes() for f in line})==4,'nativeTileSeamsContinuous':all(np.array_equal(np.array(f)[:,0,3],np.array(f)[:,-1,3]) for f in line),'normalContainsWhiteCore':False,'normalDurationMs':0,'decodedFrames':0,'quarterSpeedSamePixels':True,'quarterSpeedDurationRatio':4,'previewPeakTiles':peakTiles}
with Image.open(D/'lock-line.gif') as normal,Image.open(D/'lock-line-quarter-speed.gif') as slow:
 assert normal.size==slow.size==(1920,1080);assert normal.n_frames==slow.n_frames
 for i in range(normal.n_frames):
  normal.seek(i);slow.seek(i);assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes();assert slow.info['duration']==normal.info['duration']*4;checks['normalDurationMs']+=normal.info['duration']
 checks['decodedFrames']=normal.n_frames
assert checks['normalDurationMs']==6000 and checks['sourceFramesDistinct'] and checks['nativeTileSeamsContinuous']
for f in line:
 a=np.array(f);assert not np.any(np.all(a[a[:,:,3]>0,:3]==(255,244,224),axis=1))
for name,digest in locked.items():assert hashlib.sha256((R/name).read_bytes()).hexdigest()==digest,'Protected approved asset changed: '+name
for asset in [lineData,flashData]:asset.update({'classification':'modified','source':'source/lock-beam.png','pivot':[32,6],'visibleThicknessPx':6,'alphaMode':'binary','loop':asset['id']=='lock-line-body','durationsMs':[100]*4 if asset['id']=='lock-line-body' else [50],'stretch':'none'})
spec={'date':'2026-10-01','item':4,'name':'锁定线','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'normal':'draft/lock-line.gif','slow':'draft/lock-line-quarter-speed.gif','assets':[lineData,flashData],'textureContract':{'tileLengthPx':64,'tileWorldLength':{'numerator':400,'denominator':3},'scale':{'numerator':25,'denominator':12},'visibleThicknessPx':6,'lengthRule':'repeat full texture tiles; crop the final tile; no nonuniform scaling','origin':'line centre from crate centre; crates/wrap occlude the body at source; white flash last','angles':'horizontal, diagonal, near vertical and six simultaneous rays','runtimeOrientationValidationPending':True},'timing':{'previewLockMs':600,'warningFrameMs':100,'whiteFlashMsAssumption':50,'lockWindowContractMs':[400,600],'launchTimingOwner':'skill/core; preview does not authorize game timing or speed'},'budget':{'maxCrates':10,'maxArrayCrates':6,'maxTrackingCrates':4,'trackingOrangeLines':0,'maxRangeExampleWorld':2400,'maxTilesPerArrayCrate':18,'lineTextureInstancesAt2400World':108,'generalCountRule':'sum ceil(lineCanvasLength/64) over active array locks','flashReusesLinePool':True,'extraEmitterParticles':0,'actualRuntimePerformanceMeasured':False},'layerOrder':['dust','orange lock line','cargo and purple wrap','sparks and dust bursts','white flash'],'sources':{'warningLine':'modified existing source/lock-beam.png; quantized to danger palette; ordinary white core converted to saturated orange','context':'direct approved magnetic-cargo-wrap.png, existing blue/red/yellow cargo atlas and player-idle; no new mech action'},'validation':checks,'pending':['user visual approval','formal manifest packaging after approval','core arbitrary-angle sampling, live timing and full-load validation']}
(D/'lock-line-preview.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
desc=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'))
for entry in desc['priorityPreviews']:
 if entry['item']==4:entry.update({'date':'2026-10-01','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'previewSpec':'draft/lock-line-preview.json','classification':'modified','frames':4,'flashFrames':1})
(R/'vfx-description.json').write_text(json.dumps(desc,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'README.md';text=p.read_text(encoding='utf-8');heading='## 锁定线单项预览（2026-10-01 已实现待验收）';text=text.split(heading)[0].rstrip()+'\n\n'+heading+'\n\n'
text+='第4项锁定线改造现有lock-beam贴图，4帧橙红循环+1帧白闪。普通线身不保留白芯，白色只用于锁定完成。原生帧64×12、可见线宽6px，注册点(32,6)，固定25/12；靠64px重复段和末段裁切适配距离，不拉伸。色板固定palettes/danger.png。\n\n'
text+='正常GIF draft/lock-line.gif（6秒）与quarter-speed（24秒）均1920×1080/0.48，内容为水平、斜向、近垂直与六线重叠压力样例，保留已通过的三色整箱紫光和原玩家作尺度参照。末段六线同时出现只检查辨识度，不代表实际同时发射；当前逐箱规则保持。\n\n'
text+='示例锁定600ms，白闪50ms是本轮制作假设，待视觉确认；400–600ms锁定窗口和具体发射时刻由技能/核心事件提供。长度以2400世界单位作预算样例，每阵列箱18段，6箱共108段；更长锁线按实际长度除64px向上取整；4追踪箱不额外加橙红线。白闪复用线对象，不另建108段，额外粒子0。此为对象预算，不是实机满载性能结果。\n\n'
text+='本项尚未视觉确认，未提升到正式manifest，未授权加载接入。已批准15张素材、manifest/integration与所有其他PNG/GIF逐字节保持。用户确认后再正式打包；任意角度的运行时采样和实机遮挡由核心验收。详情在draft/lock-line-preview.json。\n'
p.write_text(text,encoding='utf-8')
print(json.dumps(checks));print('PASS: approved assets protected; no formal packaging or runtime changes.')
