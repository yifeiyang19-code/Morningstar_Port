"""Lossless 90-degree bitmap transpose of frozen vertical steam candidates.
Offline illustration only: never a substitute for live flow cells/arrival.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json,hashlib,shutil,math
P=Path(__file__).resolve().parents[1]; PROJECT=P.parents[4]; V=P.parent/'steam'; E=PROJECT/'artifacts/1010/valve-steam-horizontal'
CORE=Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-core')
DOC=CORE/'docs/West-valve-event-interface.md'; REPORT=Path('C:/Morningstar_Port/tmp/handoff/mail/boss-core/out/028-west-formal-valve-nozzle-events.md')
MAP_SOURCE=Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/map-art/artifacts/mail/data/underwest-valve-station-20261004.json')
BG=Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/map-art/artifacts/acceptance/underwest-valve-revised-20261004/V3-formal-camera.png'); CAM=BG.parent/'capture-only.json'
for d in [P/'source',P/'palettes',E]:d.mkdir(parents=True,exist_ok=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=json.loads((V/'manifest.json').read_text(encoding='utf8')); OBS={s['id']:s for s in old['sheets']}; oldani={a['sheet']:a for a in old['animations']}
ids=['boss-vent-outer-loop','boss-vent-core-loop','boss-vent-root-loop','boss-vent-head-loop','boss-leak-open','boss-leak-close','boss-residue']
protected={id:sha(V/OBS[id]['file']) for id in ids}; original_manifest_hash=sha(V/'manifest.json')
for id in ids:shutil.copy2(V/OBS[id]['file'],P/'source'/OBS[id]['file'])
for src,name in [(V/'manifest.json','vertical-candidate-manifest.json'),(DOC,'core-event-interface.md'),(REPORT,'core-report-028.md'),(MAP_SOURCE,'map-coordinate-data.json')]:shutil.copy2(src,P/'source'/name)
shutil.copy2(V/'palettes/boss-steam.png',P/'palettes/boss-steam.png');shutil.copy2(BG,E/'background-source.png')
base={'schemaVersion':1,'packageId':'skill.valve-station.steam-horizontal','kind':'skill','date':'2026-10-04','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'runtimeVisualApproved':False,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False,'dynamicVisualApproved':False,'offlinePreviewOnly':True,
'review':{'scope':'offline-material-preview-only','authority':'002 production/offline permission plus existing boss-core028 DATA; no runtime/core integration authorization, no transfer of001 skill scope. Candidate colors remain visually unapproved.'},'sheets':[],'animations':[],'frameData':{},'sources':[],'audio':[],'approvals':[]}
ALL={};MAP={};proof=[]
for id in ids:
 s=OBS[id];src=Image.open(P/'source'/s['file']).convert('RGBA');frames=[];newid=id+'-right';MAP[id]=newid
 w,h=s['frameWidth'],s['frameHeight'];neww,newh=h,w;cols=s['columns'];rows=s['rows'];pivot={'x':h-s['pivot']['y'],'y':s['pivot']['x']};out=Image.new('RGBA',(neww*cols,newh*rows));fd=[]
 for i in range(s['frameCount']):
  f=src.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h));g=f.transpose(Image.Transpose.ROTATE_270)
  assert g.transpose(Image.Transpose.ROTATE_90).tobytes()==f.tobytes();frames.append(g);out.alpha_composite(g,((i%cols)*neww,(i//cols)*newh));b=g.getbbox() or (0,0,0,0);sockets={'origin':pivot.copy()}
  if 'head' in id:sockets.update({'front':pivot.copy(),'bodyStart':{'x':18,'y':48}})
  if 'root' in id:sockets['outlet']=pivot.copy()
  fd.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':sockets,'contacts':[]})
 file=newid+'.png';out.save(P/file);news=dict(s,id=newid,file=file,frameWidth=neww,frameHeight=newh,pivot=pivot,palette='palettes/boss-steam.png',pngSha256=sha(P/file))
 news.pop('scrollCandidate',None);news.pop('uvPeriodSourcePx',None)
 base['sheets'].append(news);a=dict(oldani[id],id=newid,sheet=newid);base['animations'].append(a);base['frameData'][newid]=fd
 base['sources'].append({'files':[file],'classification':'modified','origin':'source/'+s['file'],'sourcePackage':'skill.valve-station.steam','sha256':protected[id],'license':'existing-project-art','changes':'Lossless native90deg clockwise transpose only. Pixels/RGB/alpha unchanged; uniform0.5 source derives from approved shaft steam. Vertical valve candidate is not user-approved.'})
 ALL[id]=frames;proof.append({'id':newid,'frameSize':[neww,newh],'pivot':pivot,'mirrorPivot':{'x':neww-pivot['x'],'y':pivot['y']},'rotateBackPixelMismatch':0,'frames':s['frameCount'],'sourceHash':protected[id]})
(P/'manifest.json').write_text(json.dumps(base,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(P/'.gitattributes').write_text('source/** filter=lfs diff=lfs merge=lfs -text\n',encoding='utf8')
camera=next(c for c in json.loads(CAM.read_text(encoding='utf8'))['captures'] if c.get('center')==[8050,7005])
MAP_DATA=json.loads(MAP_SOURCE.read_text(encoding='utf8'));MAP_PORTS=next(g for g in MAP_DATA['ventGroups'] if g['id']=='N3')['vents']
ports=[]
for i,v in enumerate(MAP_PORTS):
 x=v['x']+v['w']/2;y=v['y'];ports.append({'ventId':v['id'],'index':i,'mouthWorld':[x,y],'floorWorldY':v['feet'],'direction':v.get('direction',1),'mouthCanvasExact':[(x-6050)*.48,(y-5880)*.48],'mouthCanvasRounded':[round((x-6050)*.48),round((y-5880)*.48)],'fireAtRelativeMs':1800+i*600,'stopAtRelativeMs':5400+i*600,'illustratedVentEndRelativeMs':8260+i*600})
contract={'date':'2026-10-04','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False,'dynamicVisualApproved':False,'offlinePreviewOnly':True,'coreCommit':'6b8a27a22f43e84451abd3c13570b96a5e6eb9ad','mapDataSource':'source/map-coordinate-data.json','mapDataSha256':sha(MAP_SOURCE),'dataSource':'source/core-event-interface.md','reportSource':'source/core-report-028.md',
'position':{'mapOrigin':'art.leftTopRectangle','mouthX':'art.x+art.w/2','mouthY':'art.y=feet-32','portWorldSize':[112,32],'directionDefault':1,'explicitDirections':[-1,1],'positiveDirection':'horizontal-right','negativeDirection':'horizontal-left'},
'bossData':{'speedWorldUnitsPerSecond':400,'rangeWorldUnits':1104,'spreadWorldUnits':240,'cellWorldUnits':24,'warningMs':1800,'staggerMs':600,'durationMs':3600,'maxPropagationMs':2760,'removeDelayAfterFarthestTailMs':100,'clock':'worldMs','frontAuthority':'Live cast.nozzles[].cells/arrival including floor cut and delayed paths; scalar straight preview below is not actual flow cells.'},
'events':{'public':['castId','groupId','ventId','index','x','y','direction','worldMs','temporary','owner:boss'],'vent-warning':['warningMs','fireAt','stopAt'],'vent-erupt':['durationMs'],'vent-end':['reason'],'lifecycle':'Warning cancel clears immediately; ordinary interrupt preserves already emitted tail until actual vent-end; valve-open clears enemy group immediately. Boss recovery/action end does not remove tails.'},
'playerCompatibility':{'staticRuleBoundsWorld':[180,500],'ruleBoundsTemporary':True,'hasNewPerVentFront':False,'note':'No player horizontal/front asset or gameplay claim produced. Player old candidate/temporary static rule left unchanged.'},
'material':{'scale':{'numerator':25,'denominator':12},'stretch':'none','bodyFrameSize':[192,72],'bodyPivot':[96,36],'bodyVisibleTransversePx':50,'coreVisibleTransversePx':15,'widthNotRuleSpread':True,'periodSourcePx':192,'cosmeticTextureSpeedsSourcePxPerSecond':{'outer':205,'core':775},'origin':'Shared authoritative mouth world position; move UV to direction*speed*worldAge. Never reset at front/floor/camera.','rootFrameSize':[72,168],'rootPivotOutlet':[12,84],'rootMirrorPivot':[60,84],'headFrameSize':[48,96],'headPivotFront':[45,48],'headBodyJoin':[18,48],'headMirrorPivot':[3,48],'headMirrorBodyJoin':[30,48],'headBodyOverlapPx':18,'nativeTranspose':'90deg clockwise, point boundary formula(xPrime,yPrime)=(oldHeight-y,x). No filtering/RGB/alpha interpolation.'},
'camera':{'source':str(BG),'metadataSource':str(CAM),'worldView':camera['bounds'],'center':camera['center'],'zoom':camera['zoom'],'canvas':[1920,1080]},'portsIllustrated':ports,
'preview':{'scope':'Boss N3 horizontal material phase illustration on true V3 pixels; not real scene integration/collision screenshot','rangeCanvas':529.92,'speedCanvasPxPerSecond':192,'direction':1,'floorClip':'Known start-floor top7040 clips material below canvas556.8 only. Does not simulate full live flow graph.','samples':{'staticRelativeMs':4200,'totalMs':9760,'stepMs':80},'residueMs':2000,'residueStatus':'Brief cosmetic recommendation only; no replacement for vent-end or flow cells.'},
'budget':{'maxVents':9,'activeSpritesPerVent':4,'activeSpriteMax':36,'residueExtraMax':9,'peakSpriteMax':45,'particleEmitters':0,'individualParticles':0,'performanceMeasured':False},
'missing':['Map nozzle hardware artwork. Existing center/top DATA is sufficient registration, no new socket inferred.','Actual cast cells/arrival stream and worldMs for runtime flow/occlusion presentation.','Color and dynamic user visual review; runtime/core integration permission.']}
(P/'data-contract.json').write_text(json.dumps(contract,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(P/'README.md').write_text('''# 阀门站水平蒸汽候选\n\n2026-10-04：已实现待验收。仅离线素材生产及合成许可；formal/runtime/technical/dynamic均false，offlinePreviewOnly=true。002不转授001旧技能临时接入范围，028仅交已有核心DATA，不代表美术通过或接入许可。旧steam包与已交014不改。\n\n来源：全部7表/50帧由已交纵向Boss候选原生0.5档精确90度顺时针转置改造；每像素RGB/alpha不变，不画形状、不插值、不拉伸、不重画地图。内外/根/头各8时序帧；开/关泄压与残雾各6帧。白芯原有240/224两档脉动，8时序格不是8张全新剪影。source保留原7PNG/manifest和核心028接口来源。\n\n统一25/12。body192×72/p96,36，重复周期192px，实际汽宽50px、白芯15px，只是材料，不冒称spread240world。cosmetic UV外205/内775源px/s，对应原同源缩半节奏，绝非400world/s判定速度。头48×96/p45,48；bodyStart18,48、18px重叠；根72×168/p12,84且join=outlet。所有源像素只转置；横镜像注册点x'=frameWidth-x，根左向p60,84、头左向p3,48，镜像bodyStart30,48。泄压24×72/p6,36；余雾72×168/p36,84。\n\n真实DATA来源core6b8a27a22f43e84451abd3c13570b96a5e6eb9ad。Boss默认+1水平右，显式±1；mouthX=art.x+w/2、mouthY=art.y=feet-32。speed400world/s、range1104、spread240、cell24；warning1800+逐口600、喷3600ms。真正前沿只读cast.nozzles[].cells/arrival，保留楼板裁切、延迟路径；已发口中断尾流保留到vent-end，Boss收招不清尾流，阀门接管立即清敌方组。玩家仍180×500临时静态范围，无新逐口front，此包没有伪造玩家水平流。完整时钟/生命周期见data-contract.json。\n\n正式尺度预览底图保持V3真实1920×1080/0.48原像素，camera世界视野6050,5880,4000,2250。N3 mouthY7008在画布541.44（不是原floor556.8），三个mouthX8500/8800/9100在画布1176/1320/1464。各口默认向右；素材对齐核心已交中心/顶沿，没有新增喷口硬件或推断socket。用核心数值示意直线到达和尾流分离，仅phase illustration，未读取真实cells，不是实际战斗/地图验收。已知起始地板下裁切也不等同完整流场。\n\n九口候选预算活跃36张+最多9张余雾=45张，0粒子发射器/0单独粒子；不声称FPS通过。残雾2秒仍为brief建议；正式生命周期由真实worldMs、cells、vent-end驱动。颜色、动态、正式接入和地图口美术均待确认。\n''',encoding='utf8')
# Raster material sampling/composition only. ImageDraw below is annotation, never game art.
bg=Image.open(BG).convert('RGBA');font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
def annotate(im,xy,words,color=(244,240,223)):
 d=ImageDraw.Draw(im);d.text((xy[0]+1,xy[1]+1),words,font=font,fill=(8,13,18));d.text(xy,words,font=font,fill=color)
def put(layer,img,x,y,p):layer.alpha_composite(img,(round(x-p[0]),round(y-p[1])))
def phaseField(kind,age,left,right):
 image=np.array(ALL['boss-vent-'+kind+'-loop'][int(age/70)%8]);speed=205 if kind=='outer' else 775;xs=(np.arange(left,right)-math.floor(speed*age/1000))%192;out=image[:,xs].copy()
 # Existing-image alpha caps across head overlap, no new drawn geometry.
 for j,cap in enumerate([224,192,128,64,0]):
  a=max(0,out.shape[1]-10+j*2);b=min(out.shape[1],a+2);out[:,a:b,3]=np.minimum(out[:,a:b,3],cap)
 return Image.fromarray(out)
def compose(t):
 layer=Image.new('RGBA',bg.size)
 for q in ports:
  x,y=q['mouthCanvasRounded'];fire=q['fireAtRelativeMs'];stop=q['stopAtRelativeMs'];age=t-fire
  if t<fire:
   phase=min(5,max(0,int((t-(fire-300))/50)));put(layer,ALL['boss-leak-open'][phase],x,y,(6,36))
  else:
   front=min(529.92,max(0,age*192/1000));tail=max(0,(t-stop)*192/1000)
   left=round(tail);right=max(left,round(front-27))
   if front>tail and t<q['illustratedVentEndRelativeMs']:
    if right>left:
     for kind in ['outer','core']:put(layer,phaseField(kind,age,left,right),x+left,y,(0,36))
    head=ALL['boss-vent-head-loop'][int(age/70)%8];headStart=max(0,min(head.width,math.ceil(tail-(front-45))));head=head.crop((headStart,0,head.width,head.height));put(layer,head,x+front,y,(45-headStart,48))
   if t<stop:put(layer,ALL['boss-vent-root-loop'][int(age/80)%8],x,y,(12,84))
   elif t<stop+300:put(layer,ALL['boss-leak-close'][min(5,int((t-stop)/50))],x,y,(6,36))
   if stop<=t<stop+2000:
    n=next((i for i,v in enumerate(np.cumsum([400,400,400,400,200,200])) if t-stop<v),5);put(layer,ALL['boss-residue'][n],x,y,(36,84))
 # Verified start-floor registration; material-only crop, no drawing/replacing floor.
 a=np.array(layer);a[round((7040-5880)*.48):]=0;layer=Image.fromarray(a);out=Image.alpha_composite(bg,layer).convert('RGB')
 annotate(out,(24,28),'阀门站 Boss 水平蒸汽候选 · 正式镜头1920×1080 / 0.48 · 仅离线合成')
 annotate(out,(24,62),'实际 DATA：水平右 / 400世界单位每秒 / 1104范围；画面是 phase illustration，真实前沿须cells/arrival')
 annotate(out,(24,94),'颜色、动态和正式接入待验收；喷口以真实中心/顶沿定位，未生成地图口硬件')
 state='起手漏气（警告贴图未包含）' if t<1800 else '逐口喷发 / 前沿材料示例' if t<5400 else '喷口停喷，已发尾流继续' if t<8260 else '末口尾流结束阶段'
 annotate(out,(24,126),f'{t/1000:.2f}s · '+state)
 return out
static=compose(4200);static.save(E/'valve-steam-horizontal-static.png');gray=np.round(np.array(static).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8);Image.fromarray(gray).save(E/'valve-steam-horizontal-static-gray.png')
# Single fixed GIF palette, no dithering, phase images differ only by duration.
strip=Image.new('RGB',(1920,1080*3))
for i,t in enumerate([1200,4200,7400]):strip.paste(compose(t),(0,i*1080))
pal=strip.quantize(colors=256,method=Image.Quantize.MEDIANCUT);frames=[compose(t).quantize(palette=pal,dither=Image.Dither.NONE) for t in range(0,9760,80)]
for file,duration in [('valve-steam-horizontal.gif',80),('valve-steam-horizontal-quarter-speed.gif',320)]:frames[0].save(E/file,save_all=True,append_images=frames[1:],duration=duration,loop=0,optimize=True,disposal=1)
n=Image.open(E/'valve-steam-horizontal.gif');q=Image.open(E/'valve-steam-horizontal-quarter-speed.gif');assert n.n_frames==q.n_frames;nd=qd=0
for i in range(n.n_frames):
 n.seek(i);q.seek(i);assert n.convert('RGB').tobytes()==q.convert('RGB').tobytes();nd+=n.info['duration'];qd+=q.info['duration']
assert nd==9760 and qd==39040
assert protected=={id:sha(V/OBS[id]['file']) for id in ids} and original_manifest_hash==sha(V/'manifest.json')
checks={'status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False,'dynamicVisualApproved':False,'offlinePreviewOnly':True,'counts':{'sheets':len(base['sheets']),'frames':sum(s['frameCount'] for s in base['sheets']),'animations':len(base['animations'])},'sourceVerticalUnchanged':True,'sourceVerticalManifestHash':original_manifest_hash,'sourceHashes':protected,'transposeProof':proof,'backgroundUnchangedHash':sha(BG),'gif':{'decodedFrames':n.n_frames,'normalDurationMs':nd,'quarterDurationMs':qd,'decodedPixelsEqual':True},'coreDataProvenance':contract['coreCommit'],'maxFileBytes':max(p.stat().st_size for d in [P,E] for p in d.rglob('*') if p.is_file())}
(P/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf8');(E/'preview-data.json').write_text(json.dumps({'offlinePreviewOnly':True,'runtimePreviewAuthorized':False,'source':str(BG),'sourceSha256':sha(BG),'cameraWorldView':camera['bounds'],'cameraCenter':camera['center'],'zoom':.48,'ports':ports,'phaseIllustrationOnly':True,'actualCellsRead':False,'gif':checks['gif']},ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'package':str(P),'evidence':str(E),'counts':checks['counts'],'gif':checks['gif'],'sourceUnchanged':True,'maxFileBytes':checks['maxFileBytes']},ensure_ascii=False))
