"""Derive valve steam candidates from approved raster frames; no generated geometry."""
from pathlib import Path
import hashlib,json,shutil,math
from PIL import Image,ImageDraw,ImageFont
import numpy as np
P=Path(__file__).resolve().parents[1]; PROJECT=P.parents[4]
OLD=PROJECT/'assets/vfx/skills/shaft-jet'; E=PROJECT/'artifacts/1010/valve-steam'
for d in [P/'source',P/'palettes',E]:d.mkdir(parents=True,exist_ok=True)
BG_SOURCE=Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/map-art/artifacts/acceptance/underwest-valve-revised-20261004/V3-formal-camera.png')
SOURCE_IDS=['eruption-root-vapor-loop','eruption-floor-vapor-loop','eruption-head-loop','eruption-outer-pulse','eruption-core-pulse','pressure-steam-leak']
old=json.loads((OLD/'manifest.json').read_text(encoding='utf-8'))
assert old['status']=='user-approved' and old['authorizedForCoreIntegration']
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
protected={i:sha(OLD/(i+'.png')) for i in SOURCE_IDS}
for i in SOURCE_IDS:shutil.copy2(OLD/(i+'.png'),P/'source'/(i+'.png'))
shutil.copy2(OLD/'manifest.json',P/'source/approved-shaft-manifest.json')
shutil.copy2(BG_SOURCE,E/'background-source.png')
A=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)
PALETTES={'player':[(41,65,77),(76,104,117),(123,160,168),(185,216,218),(226,243,239),(250,253,241),(250,253,241)],
'boss':[(60,66,69),(198,103,42),(230,60,26),(255,76,32),(255,121,46),(244,207,125),(255,244,224)]}
for owner,pal in PALETTES.items():Image.fromarray(np.array([[(*c,255) for c in pal]],dtype=np.uint8)).save(P/'palettes'/(owner+'-steam.png'))
def cells(id):
 s=next(s for s in old['sheets'] if s['id']==id);im=Image.open(P/'source'/(id+'.png')).convert('RGBA')
 return [im.crop(((i%s['columns'])*s['frameWidth'],(i//s['columns'])*s['frameHeight'],(i%s['columns']+1)*s['frameWidth'],(i//s['columns']+1)*s['frameHeight'])) for i in range(s['frameCount'])]
SRC={i:cells(i) for i in SOURCE_IDS}
def reduced(im):return im.resize((im.width//2,im.height//2),Image.Resampling.NEAREST)
def remap(im,owner,factor=1,cap=255):
 a=np.array(im);v=a[:,:,:3].astype(float)@np.array([.2126,.7152,.0722]);idx=np.digitize(v,[85,125,160,190,220,242]);a[:,:,:3]=np.array(PALETTES[owner],dtype=np.uint8)[idx]
 raw=np.minimum(a[:,:,3].astype(float)*factor,cap);a[:,:,3]=A[np.abs(raw[:,:,None]-A).argmin(2)];a[a[:,:,3]==0]=0
 return Image.fromarray(a)
def pad(im,size,xy):
 result=Image.new('RGBA',size);result.alpha_composite(im,xy);return result
m={'schemaVersion':1,'packageId':'skill.valve-station.steam','kind':'skill','date':'2026-10-04',
'status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'runtimeVisualApproved':False,'runtimePreviewAuthorized':False,'offlinePreviewOnly':True,
'review':{'technicalPreviewAuthorized':False,'dynamicVisualApproved':False,'scope':'offline-material-preview-only','authority':'002 authorizes asset production and offline composition only, no core runtime integration and no reuse of001 skill scope; 002-start-next-batch.md; west-underground-valve-brief.md section5. Candidate player cyan-white and Boss orange-red follow recommended colors; no color approval asserted.'},
'sheets':[],'animations':[],'frameData':{},'sources':[],'audio':[],'approvals':[]}
ALL={};checks=[]
def save(id,frames,pivot,owner,role,durations,loop,source,changes,terminal=False,extra=None):
 w,h=frames[0].size;n=len(frames);cols=min(4,n);rows=math.ceil(n/cols);sheet=Image.new('RGBA',(w*cols,h*rows))
 data=[]
 for i,f in enumerate(frames):
  assert f.size==(w,h);sheet.alpha_composite(f,((i%cols)*w,(i//cols)*h));b=f.getbbox() or (0,0,0,0)
  data.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{'origin':{'x':pivot[0],'y':pivot[1]}},'contacts':[]})
 sheet.save(P/(id+'.png'));a=np.array(sheet);allowed=set(PALETTES[owner]);rgb={tuple(v) for v in np.unique(a[a[:,:,3]>0,:3],axis=0)}
 assert rgb<=allowed and set(np.unique(a[:,:,3]))<=set(A.tolist()) and sheet.width<=2048 and sheet.height<=2048
 s={'id':id,'file':id+'.png','frameWidth':w,'frameHeight':h,'columns':cols,'rows':rows,'frameCount':n,'margin':0,'spacing':0,
 'scale':{'numerator':25,'denominator':12},'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,'alphaMode':'blended','blendMode':'normal','layerRole':role,'stretch':'none','palette':'palettes/'+owner+'-steam.png','alphaLevels':sorted(np.unique(a[:,:,3]).tolist()),'pngSha256':sha(P/(id+'.png'))}
 if extra:s.update(extra)
 m['sheets'].append(s);m['animations'].append({'id':id,'sheet':id,'frames':list(range(n)),'durationsMs':durations,'loop':loop,'holdLast':False,'markers':[]})
 m['frameData'][id]=data;m['sources'].append({'files':[id+'.png'],'classification':'modified','origin':[{'file':'source/'+x+'.png','originalPackage':'skill.shaft-jet','sha256':protected[x]} for x in source],
 'license':'existing-approved-project-art','changes':changes,'note':'Source artwork approval does not approve this recolored/downsampled valve candidate.'})
 ALL[id]=frames;checks.append({'id':id,'dimensions':[sheet.width,sheet.height],'paletteOK':True,'alphaOK':True,'terminalEmpty':terminal,'frameBounds':data})
 if terminal:assert frames[-1].getbbox() is None
for owner in PALETTES:
 for layer in ['outer','core']:
  source='eruption-'+layer+'-pulse';frames=[]
  for f in SRC[source]:
   a=np.array(reduced(f));a[-1]=a[0] # Existing raster row repeat closes the offline-downsampled period.
   out=remap(pad(Image.fromarray(a),(72,192),(6,0)),owner,cap=160 if layer=='outer' else 240)
   assert np.array_equal(np.array(out)[0],np.array(out)[-1]);frames.append(out)
  save(owner+'-vent-'+layer+'-loop',frames,(36,96),owner,'body' if layer=='outer' else 'core',[70]*8,True,[source],
   'Uniform nearest-neighbor 0.5 offline scale:120x384 to60x192; transparent6px left/right padding; repeat existing first row at last row; direct palette bin mapping and discrete alpha. No geometry drawn.',extra={'uvPeriodSourcePx':192,'scrollCandidate':{'unit':'source-px-per-second','speed':205 if layer=='outer' else 775}})
 frames=[remap(reduced(f),owner,cap=192) for f in SRC['eruption-root-vapor-loop']]
 save(owner+'-vent-root-loop',frames,(84,60),owner,'smoke',[80]*8,True,['eruption-root-vapor-loop'],
      'Uniform nearest-neighbor0.5 and candidate color mapping. Approved root vapor only; no separate grate, permanent nozzle or molten-floor hardware copied.')
 frames=[remap(pad(reduced(f),(96,48),(3,0)),owner,cap=192) for f in SRC['eruption-head-loop']]
 save(owner+'-vent-head-loop',frames,(48,3),owner,'smoke',[70]*8,True,['eruption-head-loop'],
      'Uniform nearest-neighbor0.5:180x96 to90x48; transparent3px horizontal padding; same6px-front and60px-body socket coordinates scaled0.5.')
 for state,factors in [('open',[.35,.5,.65,.8,1,1]),('close',[1,.8,.6,.4,.2,0])]:
  frames=[remap(reduced(SRC['pressure-steam-leak'][i]),owner,factors[i],cap=160) for i in range(6)]
  save(owner+'-leak-'+state,frames,(36,18),owner,'smoke',[50]*6,False,['pressure-steam-leak'],
       'Uniform nearest-neighbor0.5 and discrete-alpha ramp of original weak-leak phases. 300ms is inspection-only timing, not valve timing.',terminal=state=='close')
 frames=[]
 for i,k in enumerate([.8,.65,.5,.35,.2,0]):
  source=SRC['eruption-floor-vapor-loop'][i].crop((0,0,336,66));small=reduced(source);frames.append(remap(pad(small,(168,72),(0,0)),owner,k,cap=96))
 save(owner+'-residue',frames,(84,36),owner,'smoke',[400,400,400,400,200,200],False,['eruption-floor-vapor-loop'],
      'Crop existing upper cloud rows0..66 to omit floor seam; uniform0.5 resize and fixed transparent lower padding. Existing raster only; fade6 phases. 2s is brief recommended cosmetic duration, not gameplay rule.',terminal=True)
(P/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
contract={'date':'2026-10-04','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'runtimeVisualApproved':False,'runtimePreviewAuthorized':False,'offlinePreviewOnly':True,'technicalPreviewAuthorized':False,
 'packageId':m['packageId'],'scale':{'numerator':25,'denominator':12},'nominalPort':{'world':[112,32],'canvasExact':[53.76,15.36],'roundedNative':[54,15]},
 'body':{'frameSize':[72,192],'sourceUniformScale':{'numerator':1,'denominator':2},'rawResizedWidth':60,'horizontalPaddingEach':6,'visibleOuterWidthMaxPx':max(f.getbbox()[2]-f.getbbox()[0] for f in ALL['player-vent-outer-loop']),'visibleCoreWidthMaxPx':15,'sourcePeriodPx':192,'speedsSourcePxPerSecond':{'outer':205,'core':775},'origin':'authoritative vent mouth; one shared origin for both layers; absolute worldY/scale + sourceSpeed*worldAge. No reset at floors/front/camera.'},
 'head':{'frameSize':[96,48],'pivot':[48,3],'bodyJoin':[48,30],'nominalOverlapRows':[30,48]},'root':{'frameSize':[168,72],'pivot':[84,60],'join':[84,60]},
 'leak':{'frameSize':[72,24],'pivot':[36,18]},'residue':{'frameSize':[168,72],'pivot':[84,36],'recommendationMs':2000},
 'color':{'player':'cyan-white candidate','boss':'orange-red candidate','approved':False,'paletteMapping':'Discrete source-luma bins to project steam/warning palette colors. No smooth RGB interpolation.'},
 'timing':'All actual live phases and state durations belong to core worldMs; GIF is material montage only. Examples300ms open,1000ms jet,300ms close,2000ms residue.',
 'missing':['Actual vent-burst direction and damage-width/length/front or range geometry','Actual opening/closing/stop timing and ownership state snapshot','Map nozzle artwork and exact mouth socket','Formal scene integration and user dynamic/color visual review'],
 'budget':{'maxVents':9,'activeSpritesPerVent':4,'peakActiveSprites':36,'residueOverlapExtraMax':9,'peakIncludingResidue':45,'codeParticleEmitters':0,'independentParticleObjects':0,'note':'Candidate object budget; not runtime fps evidence.'},
 'nozzleSource':'Map-art owns fixed112x32world flat nozzle. No nozzle hardware exists in this steam package. Do not use old16x30 nozzle or shaft temporary molten opening.'}
(P/'preview-contract.json').write_text(json.dumps(contract,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(P/'.gitattributes').write_text('source/** filter=lfs diff=lfs merge=lfs -text\n',encoding='utf8')
(P/'README.md').write_text('''# 阀门站蒸汽候选\n\n2026-10-04：已实现待验收；technicalPreviewAuthorized=false、runtimePreviewAuthorized=false、offlinePreviewOnly=true；正式接入、颜色与动态视觉批准均false，不合main。依据002-start-next-batch.md与阀门站任务书第5节，仅交蒸汽材料。002只允许素材生产及离线合成，不转授001旧技能的临时核心接入许可。\n\n全部14表/100帧来自批准井道位图改造，未生成新形状、未用代码画线。source保留六张原PNG及批准manifest哈希。玩家青白、Boss橙红按brief推荐制作候选，未声称用户批准。原图不改。\n\n每色：外汽/白芯/根汽/头各8帧循环；开泄压/关泄压/残雾各6帧。白芯继承原表240/224两档脉动（8个时序帧，非8个全新剪影），持续上行依靠同源纹理差速UV。固定25/12，stretch:none。柱身原120×384等比离线缩0.5为60×192，左右各6px透明padding得到72×192；外汽可见宽50px，比名义54px喷口窄4px（两侧各2px），不冒充判定宽度，不横向拉伸。白芯约15px；192周期，示例外205/内775源像素每秒是同源缩半后的美术节奏，不是判定速度。\n\n根汽168×72/pivot84,60；头96×48/pivot48,3，bodyJoin48,30、18px重叠；泄压72×24/pivot36,18；残雾168×72/pivot84,36。所有pivot和bounds为左上原生像素；横镜像x'=frameWidth-x。根汽来自批准vapor表，不含独立喷口硬件；固定喷口由map-art负责。\n\n根部/穿层/柱身/漏气源的颜色使用离散亮度档映射到项目steam/warning色；alpha仅0/32/64/96/128/160/192/224/240/255，不做平滑透明过渡。body上下接缝通过重复现有源像素行闭合，不画新形状。残雾只取已画外雾，并明确去掉原楼板交点条缝。\n\n现真实喷口方向、判定宽长/前沿、开关/喷发/结束实际时序尚未给出。预览向上200画布px是材料示例，不能用作范围或伤害依据。300ms开/1000ms喷/300ms关只为分阶段查看；残雾2s为brief推荐美术时长。所有正式phase/UV应来自worldMs，M暂停冻结、cancel/R/shutdown清除，素材不生成技能逻辑。\n\n九口预算：活跃每口外/内/头/根4张，共36；若上次残雾与新喷发重叠最多加9，共45；0粒子发射器/0独立粒子对象。这是候选预算，不是实机fps验收。音效为空，由音频处理。\n\n合成底图是map-art的真实V3正式1920×1080/0.48灰盒截图，保持背景原像素，六个可见口对齐其N1/N3坐标。只添加本候选贴图与说明文字；不宣称实机接入，未修改地图。检查与正常/0.25 GIF见本任务artifacts/1010/valve-steam/。\n''',encoding='utf8')
# Offline formal-scale bitmap composite. Text is annotation only, never runtime art.
BG=Image.open(E/'background-source.png').convert('RGBA');assert BG.size==(1920,1080)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22);small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
def text(im,xy,words,color=(240,245,246)):
 d=ImageDraw.Draw(im);d.text((xy[0]+1,xy[1]+1),words,font=small,fill=(8,13,18,255));d.text(xy,words,font=small,fill=(*color,255))
CAMERA_META=BG_SOURCE.parent/'capture-only.json'
CAMERA=next(c for c in json.loads(CAMERA_META.read_text(encoding='utf8'))['captures'] if c.get('center')==[8050,7005])
PORTS_WORLD={'player':[(8200,7808),(8500,7808),(8800,7808)],'boss':[(8500,7040),(8800,7040),(9100,7040)]}
PORTS={o:[(round((x-CAMERA['bounds'][0])*CAMERA['zoom']),round((y-CAMERA['bounds'][1])*CAMERA['zoom'])) for x,y in ports] for o,ports in PORTS_WORLD.items()}
def stamp(layer,im,xy,pivot):layer.alpha_composite(im,(round(xy[0]-pivot[0]),round(xy[1]-pivot[1])))
def field(owner,name,age,h):
 f=np.array(ALL[owner+'-vent-'+name+'-loop'][int(age/70)%8]);speed=205 if name=='outer' else 775
 rows=(np.arange(h)-h+int(speed*age/1000))%192;a=f[rows].copy()
 for y,cap in [(0,0),(2,64),(4,128),(6,192),(8,224)]:a[y:min(h,y+2),:,3]=np.minimum(a[y:min(h,y+2),:,3],cap)
 return Image.fromarray(a)
def material(t,annotation=True):
 layer=Image.new('RGBA',BG.size)
 for owner,ports in PORTS.items():
  for x,y in ports:
   if t<300:stamp(layer,ALL[owner+'-leak-open'][min(5,t//50)],(x,y),(36,18))
   elif t<1300:
    age=t-300;front=y-200;by=front+27;h=y-by
    for kind in ['outer','core']:stamp(layer,field(owner,kind,age,h),(x,by),(36,0))
    stamp(layer,ALL[owner+'-vent-head-loop'][int(age/70)%8],(x,front),(48,3))
    stamp(layer,ALL[owner+'-vent-root-loop'][int(age/80)%8],(x,y),(84,60))
   elif t<1600:stamp(layer,ALL[owner+'-leak-close'][min(5,(t-1300)//50)],(x,y),(36,18))
   else:
    age=t-1600;dur=[400,400,400,400,200,200];f=next((i for i,end in enumerate(np.cumsum(dur)) if age<end),5)
    stamp(layer,ALL[owner+'-residue'][f],(x,y),(84,36))
 out=Image.alpha_composite(BG,layer)
 if annotation:
  text(out,(24,28),'阀门站蒸汽候选 · 1920×1080 / 0.48 · 正式接入与颜色待验收')
  text(out,(1040,270),'Boss 橙红候选 · N3', (255,156,100));text(out,(900,690),'玩家青白候选 · N1',(186,238,240))
  phase='开泄压' if t<300 else '持续喷发（范围仅材料示例）' if t<1300 else '关泄压' if t<1600 else '残雾（2秒为建议）'
  text(out,(24,62),phase+' · 地图喷口/方向/实际范围待数据交接')
 return out.convert('RGB')
still=material(700);still.save(E/'valve-steam-static.png');gray=np.round(np.array(still).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8);Image.fromarray(gray).save(E/'valve-steam-static-gray.png')
frames=[material(t) for t in range(0,3600,50)]
# One fixed GIF palette contains both colored active jets and residual/open phases.
paletteSource=Image.new('RGB',(1920,1080*3))
for i,t in enumerate([100,700,1900]):paletteSource.paste(material(t),(0,i*1080))
palette=paletteSource.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
indexed=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
for name,duration in [('valve-steam.gif',50),('valve-steam-quarter-speed.gif',200)]:indexed[0].save(E/name,save_all=True,append_images=indexed[1:],duration=duration,loop=0,optimize=True,disposal=1)
# Inspect playback decoders and equal normal/slow visual frames.
normal=Image.open(E/'valve-steam.gif');slow=Image.open(E/'valve-steam-quarter-speed.gif');nd=sd=0;equal=True
assert normal.n_frames==slow.n_frames
for i in range(normal.n_frames):
 normal.seek(i);slow.seek(i);nd+=normal.info['duration'];sd+=slow.info['duration'];equal &= normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes()
assert sd==4*nd and equal
assert protected=={i:sha(OLD/(i+'.png')) for i in SOURCE_IDS}
allChecks={'date':'2026-10-04','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'technicalPreviewAuthorized':False,
'counts':{'sheets':len(m['sheets']),'frames':sum(s['frameCount'] for s in m['sheets']),'animations':len(m['animations'])},'sourceHashes':protected,'approvedSourcesUnchanged':True,
'background':{'source':str(BG_SOURCE),'sha256':sha(BG_SOURCE),'nativeSize':[1920,1080],'cameraZoom':.48,'cameraWorldView':CAMERA['bounds'],'cameraCenter':CAMERA['center'],'cameraMetadataSource':str(CAMERA_META),'backgroundPixelsUnedited':True,'notRuntimeAcceptance':True},
'gif':{'decodedFrames':normal.n_frames,'normalDurationMs':nd,'quarterDurationMs':sd,'normalAndQuarterFramesIdentical':equal,'fileBytes':{n:(E/n).stat().st_size for n in ['valve-steam.gif','valve-steam-quarter-speed.gif']}},
'budgets':contract['budget'],'assets':checks,'missing':contract['missing']}
(P/'checks.json').write_text(json.dumps(allChecks,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(E/'preview-data.json').write_text(json.dumps({'date':'2026-10-04','source':str(BG_SOURCE),'viewport':[1920,1080],'zoom':.48,'scale':{'numerator':25,'denominator':12},'previewOnly':True,'offlinePreviewOnly':True,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False,'portsCanvas':PORTS,'previewPortsWorldFloorReference':PORTS_WORLD,'exactMouthSocketPending':True,'cameraWorldView':CAMERA['bounds'],'cameraCenter':CAMERA['center'],'cameraMetadataSource':str(CAMERA_META),'materialHeightCanvas':200,'materialRangeNotGameplay':True,'durationsMs':[300,1000,300,2000],'gifChecks':allChecks['gif'],'budget':contract['budget'],'colorApproval':False},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'package':str(P),'evidence':str(E),'counts':allChecks['counts'],'gif':allChecks['gif'],'sourcesUnchanged':True},ensure_ascii=False))
