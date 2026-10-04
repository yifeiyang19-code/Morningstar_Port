from pathlib import Path
import json, math, hashlib
import numpy as np
from PIL import Image, ImageDraw
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';P=R/'palettes'
if (R/'manifest.json').exists() and any(a.get('id')=='lock-line-body' for a in json.loads((R/'manifest.json').read_text(encoding='utf-8')).get('sheets',[])):
 print('Approved lock-line packet is locked; preview regeneration skipped.')
 raise SystemExit(0)
allowed={'draft/lock-line-body.png','draft/lock-line-flash.png','draft/lock-line.gif','draft/lock-line-quarter-speed.gif','draft/lock-line-preview.png','draft/lock-line-gray.png','draft/lock-line-field.png','draft/lock-line-pulse.png'}
locked={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*') if (p.suffix.lower() in ['.png','.gif'] or p.name in ['manifest.json','integration.json']) and str(p.relative_to(R)).replace('\\','/') not in allowed}
old=(R/'tools/build_priority_previews.py').read_text(encoding='utf-8')
exec(old[:old.index('field=grid_source')]);exec(old[old.index('atlas=Image.open'):old.index('# 1:')])
# Existing warning texture remains the straight, readable axis; AI-reference energy curves are a separate layer.
source=Image.open(S/'lock-beam.png').convert('RGBA');line=[]
for i in range(4):
 f=source.crop((i*24,0,(i+1)*24,240)).rotate(90,expand=True).resize((120,12),Image.Resampling.LANCZOS)
 f=snap(f,DANGER);a=np.array(f);original=a[:,:,:3].copy();a[np.all(original==(255,244,224),axis=2),:3]=[(255,121,46),(255,76,32),(255,76,32),(255,121,46)][i]
 if i==2:a[np.all(original==(255,121,46),axis=2),:3]=(230,60,26)
 if i==3:a[np.all(original==(255,121,46),axis=2),:3]=(255,76,32)
 out=Image.new('RGBA',(120,36));out.paste(Image.fromarray(a),(0,12));line.append(out)
lineData=sheet('lock-line-body',line,4)
a=np.array(line[0]);a[:,:,:3]=(255,244,224);flash=Image.fromarray(a);flashData=sheet('lock-line-flash',[flash],1)
raw=Image.open(S/'lock-line-magnetic-source.png').convert('RGBA');cw=raw.width/4;field=[]
orange=DANGER[[0,1,3]]
for i in range(8):
 cx=cw*(i%4+.5);cy=[316,716][i//4]
 # A uniformly downsampled crop keeps fixed native registration; no runtime deformation or drawn geometry.
 crop=raw.crop((round(cx-cw/2),round(cy-133/2),round(cx+cw/2),round(cy+133/2)))
 inner=(120,round(crop.height*120/crop.width));f=crop.resize(inner,Image.Resampling.LANCZOS);out=Image.new('RGBA',(120,36));out.paste(f,(0,(36-inner[1])//2));a=np.array(out);rgb=a[:,:,:3].astype(np.int32);a[:,:,:3]=orange[((rgb[:,:,None,:]-orange)**2).sum(3).argmin(2)]
 a[:,:,3]=np.where(a[:,:,3]>=24,np.round(a[:,:,3]/16)*16,0).clip(0,176)
 # A cyclic translation of the source texture creates rightward field flow, without drawing new strokes.
 a=np.roll(a,15*i,axis=1);field.append(Image.fromarray(a.astype(np.uint8)))
fieldData=sheet('lock-line-field',field,4)
a=np.array(field[0].crop((36,0,72,36)));a[:,:,3]=np.where(a[:,:,3]>0,np.minimum(232,np.round(a[:,:,3]*1.35/8)*8),0);pulse=Image.fromarray(a.astype(np.uint8));pulseData=sheet('lock-line-pulse',[pulse],1)
wrapRaw=Image.open(R/'magnetic-cargo-wrap.png').convert('RGBA')
wrap=[wrapRaw.crop(((i%4)*336,(i//4)*216,(i%4+1)*336,(i//4+1)*216)) for i in range(8)]
boxes={'blue':box}
for colour,rect in [('red',(647,243,584,275)),('yellow',(24,734,584,271))]:
 x,y,w,h=rect;src=atlas.crop((x,y,x+w,y+h));vis=(math.floor(w*256*.48/275+.5),math.floor(h*256*.48/275+.5));f=Image.new('RGBA',(262,123));f.paste(src.resize(vis,Image.Resampling.LANCZOS),(0,0));boxes[colour]=f

def texture_ray(im,start,end,tile,elapsed=None):
 dx,dy=end[0]-start[0],end[1]-start[1];length=round(math.hypot(dx,dy));strip=Image.new('RGBA',(length,36))
 if elapsed is not None:
  fi=int(elapsed/80+(max(0,elapsed-400)/50))%8;f=fade(field[fi],1-max(0,elapsed-400)/200*.65)
  for x in range(0,length,120):strip.alpha_composite(f.crop((0,0,min(120,length-x),36)),(x,0))
 for x in range(0,length,120):strip.alpha_composite(tile.crop((0,0,min(120,length-x),36)),(x,0))
 if elapsed is not None:
  progress=(elapsed/600)**1.4
  for offset in [0,.5]:strip.alpha_composite(pulse,(round(((progress+offset)%1)*length)-18,0))
 # Preview-only nearest-pixel oversampling; the core verifies runtime orientation separately.
 centered(im,rot(strip,math.degrees(math.atan2(dy,dx))),((start[0]+end[0])/2,(start[1]+end[1])/2))
 return math.ceil(length/120)*(2 if elapsed is not None else 1)+(2 if elapsed is not None else 0)

target=(960,535)
cases=[{'name':'水平锁定','starts':[(430,535)],'colours':['blue']},{'name':'斜向锁定','starts':[(1480,285)],'colours':['red']},{'name':'接近垂直的锁定','starts':[(1010,250)],'colours':['yellow']},{'name':'六线同时出现：辨识度压力样例','starts':[(380,275),(920,275),(1460,275),(380,705),(920,705),(1460,705)],'colours':['blue','red','yellow','red','yellow','blue']}]
ims=[];ds=[];samples=[];peakTiles=0
for n in range(120):
 t=n*50;caseIndex=t//1500;age=t%1500;case=cases[caseIndex]
 im=base('4 磁力锁定线 / 橙红轴线 + 磁场弧 + 定向脉冲')
 # The platform is an existing texture placed under the centred player as a scale reference.
 im.alpha_composite(beam,(779,560));centered(im,player,target)
 ImageDraw.Draw(im).text((56,139),case['name'],font=FONT,fill='#dde1e6')
 active=250<=age<850;white=850<=age<900;tiles=0
 if active:
  for start in case['starts']:tiles+=texture_ray(im,start,target,line[((age-250)//100)%4],age-250)
 for start,colour in zip(case['starts'],case['colours']):
  centered(im,boxes[colour],start);centered(im,wrap[(t//80)%8],start)
 # White is drawn last, above cargo and magnetic wrap.
 if white:
  for start in case['starts']:tiles+=texture_ray(im,start,target,flash)
 peakTiles=max(peakTiles,tiles)
 caption=('橙红锁定：磁场弧绕线流动，脉冲从箱子指向目标' if age<650 else '锁定末段：脉冲加快、磁场弧淡收') if active else '锁定完成：闪白50毫秒' if white else '待锁定' if age<250 else '锁定线消失；箱体紫光仍保留'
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
for asset in [lineData,fieldData,pulseData,flashData]:asset.update({'classification':'new' if asset['id']=='lock-line-field' else 'modified','source':'source/lock-line-magnetic-source.png' if asset['id'] in ['lock-line-field','lock-line-pulse'] else 'source/lock-beam.png','pivot':[18,18] if asset['id']=='lock-line-pulse' else [60,18],'visibleThicknessPx':6 if asset['id'] in ['lock-line-body','lock-line-flash'] else 36,'alphaMode':'blended' if asset['id'] in ['lock-line-field','lock-line-pulse'] else 'binary','loop':asset['id'] in ['lock-line-body','lock-line-field'],'durationsMs':[100]*4 if asset['id']=='lock-line-body' else [80]*8 if asset['id']=='lock-line-field' else [50],'stretch':'none'})
for asset in [lineData,fieldData,pulseData,flashData]:
 rawAsset=Image.open(R/asset['file']).convert('RGBA');w,h=asset['frameSize'];asset['visibleBounds']=[]
 for j in range(asset['frames']):
  f=rawAsset.crop(((j%asset['columns'])*w,(j//asset['columns'])*h,(j%asset['columns']+1)*w,(j//asset['columns']+1)*h));asset['visibleBounds'].append(list(f.getbbox()))
 if asset['id'] in ['lock-line-field','lock-line-pulse']:asset['visibleThicknessPx']=max(b[3]-b[1] for b in asset['visibleBounds'])
spec={'date':'2026-10-01','item':4,'name':'锁定线','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'camera':{'canvas':[1920,1080],'zoom':.48,'offlinePreview':True},'normal':'draft/lock-line.gif','slow':'draft/lock-line-quarter-speed.gif','assets':[lineData,fieldData,pulseData,flashData],'textureContract':{'tileLengthPx':120,'tileWorldLength':{'numerator':250,'denominator':1},'scale':{'numerator':25,'denominator':12},'visibleThicknessPx':6,'lengthRule':'repeat body and field textures independently; crop final tiles; fixed line thickness; never nonuniform scaling','origin':'line centre from crate centre; crates/wrap occlude the body at source; white flash last','angles':'horizontal, diagonal, near vertical and six simultaneous rays','runtimeOrientationValidationPending':True},'timing':{'previewLockMs':600,'warningFrameMs':100,'fieldFrameMs':80,'movingPulseCountPerLine':2,'pulseProgressExample':'pow(elapsedLockFraction,1.4); second packet phase offset0.5; no projectile speed change','fieldFinalFadeMs':200,'whiteFlashMsAssumption':50,'lockWindowContractMs':[400,600],'launchTimingOwner':'skill/core; preview does not authorize game timing or speed'},'budget':{'maxCrates':10,'maxArrayCrates':6,'maxTrackingCrates':4,'trackingOrangeLines':0,'maxRangeExampleWorld':2400,'maxTilesPerLayerPerArrayCrateAt2400World':10,'bodyInstancesAt2400World':60,'fieldInstancesAt2400World':60,'movingPulseInstances':12,'lineTextureInstancesAt2400World':132,'generalCountRule':'sum 2*ceil(lineCanvasLength/120)+2 over active array locks','flashReusesLinePool':True,'extraEmitterParticles':0,'actualRuntimePerformanceMeasured':False},'layerOrder':['dust','orange lock line','cargo and purple wrap','sparks and dust bursts','white flash'],'sources':{'warningLine':'modified source/lock-beam.png for straight warning body and final flash; AI-reference edited magnetic field from existing warning beam and approved magnetic wrap, downsampled to 120x36, danger-palette quantized; pulse is a 36x36 crop of that field texture','context':'direct approved magnetic-cargo-wrap.png, existing blue/red/yellow cargo atlas and player-idle; no new mech action'},'validation':checks,'pending':['user visual approval','formal manifest packaging after approval','core arbitrary-angle sampling, live timing and full-load validation']}
(D/'lock-line-preview.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
desc=json.loads((R/'vfx-description.json').read_text(encoding='utf-8'))
for entry in desc['priorityPreviews']:
 if entry['item']==4:entry.update({'date':'2026-10-01','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'previewSpec':'draft/lock-line-preview.json','classification':'modified','frames':4,'fieldFrames':8,'pulseFrames':1,'flashFrames':1,'classification':'new + modified'})
(R/'vfx-description.json').write_text(json.dumps(desc,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'README.md';text=p.read_text(encoding='utf-8');heading='## 锁定线单项预览（2026-10-01 已实现待验收）';text=text.split(heading)[0].rstrip()+'\n\n'+heading+'\n\n'
text+='用户要求锁定线更帅并有磁力感。本轮保留橙红危险主线，新增绕线磁场弧及从箱子向目标推进的能量脉冲，最后200ms加快流动并淡收场弧，锁定结束闪白。箱体紫光与九档已批准资源保持。\n\n'
text+='来源与帧数：线身改造现有lock-beam，4帧；磁场弧参考编辑新做8帧（image_gen，参考lock-beam与已通过magnetic-cargo-wrap-source），脉冲由场弧裁切改造1帧，白闪由线身掩膜改造1帧。选用源图在source/lock-line-magnetic-source.png；已完成离线等比缩图、danger色板量化及alpha清理。未采用的生成候选不引用、不交付。\n\n'
text+='线身/场弧/白闪原生120×36、注册点(60,18)，其中危险主线可见6px；脉冲36×36、注册点(18,18)。全部固定25/12。普通状态不含白芯，白色仅用于终端闪光。body和field分层重复，末段裁切，保持线宽；field8帧×80ms，body4帧×100ms。预览中场弧纹理循环向目标流动，两个贴图脉冲加速推进；这属于素材节奏示例，不改变任何货箱飞速或逐箱规则。\n\n'
text+='正常GIF draft/lock-line.gif（6秒）与quarter-speed（24秒）均1920×1080/0.48；内容为水平、斜向、近垂直与六线重叠压力样例，保留三色整箱紫光和原玩家作尺度参照。末段六线同时出现仅检查辨识度，不代表实际同时发射。\n\n'
text+='锁定示例600ms，白闪50ms仍为待确认假设。2400世界长度预算样例：每条线每层10段，6阵列箱60主线+60场弧+12脉冲=132贴图对象；更长线按2×ceil(画布长度/120)+2逐条计算。4追踪箱不额外加橙红线，新增粒子发射器0。白闪复用主线对象，场弧隐藏。图层为尘土→场弧/主线→箱体/紫光→火花尘爆→白闪。实际池化、方向采样和满载性能由核心验收。\n\n'
text+='当前锁定线仍已实现待验收，未升到正式manifest或授权接入。已批准15张素材、manifest/integration及其他PNG/GIF逐字节保持。方向确认后再打包；详情在draft/lock-line-preview.json。\n'
p.write_text(text.replace('\\n','\n'),encoding='utf-8')
print(json.dumps(checks));print('PASS: approved assets protected; no formal packaging or runtime changes.')
