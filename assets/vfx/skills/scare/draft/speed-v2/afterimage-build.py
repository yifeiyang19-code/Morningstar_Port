"""Build only speed-v2 afterimage candidates from the current actual mech-package B source pixels.
No line/shape drawing, interpolation, pose editing, or edits to older sources/references. Source copies are confined to source/speed.
"""
from pathlib import Path
from PIL import Image
import numpy as np
import hashlib, json, shutil

OUT=Path(__file__).resolve().parent
S=OUT.parents[1]
SRC=S/'source'/'speed'
PROVIDER=Path(r'C:/Users/yifei/.codex/worktrees/boss-vfx-mech/Morningstar_Port/assets/vfx/mech/shared/dash-strike')
DURATIONS=[100,40,40,40,40,40]
ALPHA=[128,96,64,48,32,0]
ALPHA_BY_COLOR={'blue':ALPHA,'purple':ALPHA,'green':[144,112,80,56,32,0]}
WEIGHTS=np.array([.2126,.7152,.0722])
SOURCES={
 'blue':('blue-dash-reference.png',192,0,(192,256),'48882baadfec8bc126dc9bf30d9eb98e0400a4dee54bb3386ad7335b80e6da8a','2026-10-03'),
 'purple':('purple-dash-reference.png',192,0,(192,256),'4b98981564b3d05285dc85bdfb8b14b3e17e6110d73b4b9bdb3858a16f281da3','2026-10-03'),
 'green':('green-dash-reference.png',192,0,(192,256),'cc0efd27329bb16a3fdb3a3e367ead05ea600e581539a72231ec7b33f3fa6a73','2026-10-03'),
}
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def bound(im):
 b=im.getbbox()
 return {'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0}
def rel(p): return p.relative_to(S).as_posix()
def write(name,data): (OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
protected=[S/'draft/speed-hover-composite.png',S/'draft/speed-hover-gray.png',S/'source/actual-scene.png']+[S/'source/propulsion'/n for n in ['approved-hover-gather-reference.png','purple-current-flight-reference.png','green-current-flight-reference.png']]+[PROVIDER/(c+'-dash.png') for c in SOURCES]+[PROVIDER/'approved-blue-keys.json']
before={str(p):sha(p) for p in protected}
SRC.mkdir(parents=True,exist_ok=True)
for color,v in SOURCES.items():
 provider=PROVIDER/(color+'-dash.png');dst=SRC/v[0]
 assert sha(provider)==v[4], f'Provider B frame changed unexpectedly: {color}'
 if dst.exists(): assert sha(dst)==v[4], f'Refusing to replace a different B reference: {dst}'
 else: shutil.copyfile(provider,dst)
 assert sha(dst)==sha(provider)
approved_blue=json.loads((PROVIDER/'approved-blue-keys.json').read_text(encoding='utf-8'))
assert approved_blue['status']=='user-approved' and approved_blue['sha256']['blue-dash.png']==SOURCES['blue'][4]
actors={}; outputs={}; checks={}
for color,(file,size,index,pivot,digest,approval) in SOURCES.items():
 path=SRC/file
 assert sha(path)==digest, f'Unexpected current source {path}'
 source=Image.open(path).convert('RGBA')
 native=source.crop((index*size,0,(index+1)*size,size)).resize((size*2,size*2),Image.Resampling.NEAREST)
 base=np.asarray(native).copy(); mask=base[:,:,3]>0
 assert set(np.unique(base[:,:,3])).issubset({0,255}), f'{color} source alpha is not discrete binary'
 palette=np.unique(base[:,:,:3][mask],axis=0)
 sheet=Image.new('RGBA',(native.width*3,native.height*2))
 frames=[]; frame_list=[]
 alphas=ALPHA_BY_COLOR[color]
 for i,alpha in enumerate(alphas):
  a=base.copy(); a[:,:,3]=np.where(mask,alpha,0).astype(np.uint8); a[a[:,:,3]==0]=0
  frame=Image.fromarray(a,'RGBA'); frames.append(frame)
  px=(i%3)*native.width; py=(i//3)*native.height
  sheet.alpha_composite(frame,(px,py))
  frame_list.append({'index':i,'rectangle':{'x':px,'y':py,'width':native.width,'height':native.height},'bounds':bound(frame),'alpha':alpha,'durationMs':DURATIONS[i]})
 out=OUT/f'afterimage-{color}.png';sheet.save(out)
 actors[color]=native; outputs[color]=frames
 assert np.array_equal(np.asarray(frames[0])[:,:,:3][mask],base[:,:,:3][mask])
 assert all(np.array_equal(np.asarray(f)[:,:,3]>0,mask) for f in frames[:-1])
 assert frames[-1].getbbox() is None
 info={
  'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'scope':'animation',
  'file':out.name,'frameCount':6,'atlas':{'columns':3,'rows':2,'width':sheet.width,'height':sheet.height},
  'nativeFrameSize':{'width':native.width,'height':native.height},'pivot':{'x':pivot[0],'y':pivot[1]},
  'renderScale':{'numerator':25,'denominator':12},'combatZoom':0.48,
  'worldFrameSize':{'width':native.width*25/12,'height':native.height*25/12},
  'loop':False,'durationMs':sum(DURATIONS),'firstFrameHoldMs':100,'fullyTransparentFromMs':260,
  'nominalLifetimeMs':300,'destroyAtEnd':True,'opacity':1,'blendMode':'NORMAL',
  'alphaLevels':alphas,'alphaAdjustment':'Green held alpha144 and discrete fade112/80/56/32 so both real backgrounds meet the existing purple reference contrast' if color=='green' else 'Original candidate alpha128/96/64/48/32 retained','alphaPolicy':'Original binary source alpha replaced by discrete frame alpha; zero-alpha RGB cleared. Do not multiply by the old static ghost opacity again.',
  'palette':{'source':'Exact visible RGB values of the current actual mech B frame','rgbCount':len(palette),'rgb':palette.tolist(),'recolourApplied':False},
  'source':{'type':'modified','file':rel(path),'sha256':digest,'frameIndex':index,'originalFrameSize':{'width':size,'height':size},'crop':{'x':index*size,'y':0,'width':size,'height':size},'offlineScale':2,'sampling':'NEAREST','sourcePose':'B / dash','providerPackageFile':'assets/vfx/mech/shared/dash-strike/'+color+'-dash.png','sourceApprovalDate':approval if color=='blue' else None,'sourceStatus':'user-approved' if color=='blue' else 'production-authorized-under-approved-blue-method','productionAuthorizationDate':approval,'approvalScope':'Blue A0/B/D keypose method approved; purple/green authorised to use the same method and proceed directly to animation. This is not new afterimage animation approval.'},
  'poseChanges':False,'foregroundActorChanges':False,'sourcePixelToNativePixel':2,
  'registration':'Current actual B source frame192x192, source pivot(96,128), exact integer2x native pivot(192,256). Animation has one shared frame box and no per-frame recentering.',
  'frames':frame_list,
 }
 write(f'afterimage-{color}.json',info)
 checks[color]={
  'sourceHashMatches':True,'sourceAlphaLevels':np.unique(base[:,:,3]).tolist(),
  'visibleSourcePixels':int(mask.sum()),'actualBMatching':{'rgbDifferentVisiblePixels':0,'silhouetteDifferentPixels':0,'differentPixelsIgnoringLifetimeAlpha':0,'sourceCopyHashEqualsMechB':True},'initialRgbDifferentFromOriginalVisiblePixels':0,
  'nonterminalSilhouetteDifferentPixels':0,'frameOffsetsChanged':False,
  'nativePixelBlocks':'2x2 exactly; no resampling besides integer nearest-neighbour source expansion',
  'alphaLevels':alphas,'visibleRgbCount':len(palette),'atlasMaximumDimension':max(sheet.size),'pngBytes':out.stat().st_size,
 }

# Native-size diagnostic only: actual dark screen and bright floor backgrounds,
# plus the old purple reference opacity for a side-by-side colour-contrast check.
reference_path=S/'source/propulsion/purple-current-flight-reference.png'
purple_reference=Image.open(reference_path).convert('RGBA').crop((5*128,0,6*128,128)).resize((256,256),Image.Resampling.NEAREST)
bg_path=S/'source/actual-scene.png'; bg=Image.open(bg_path).convert('RGBA')
assert bg.size==(1920,1080)
PATCHES=[('darkest-safe-room',(672,150)),('brightest-safe-room',(992,422))]
contrast_image=Image.new('RGBA',(768,384)); contrast_data=[]
for row,(kind,(x,y)) in enumerate(PATCHES):
 patch=bg.crop((x,y,x+192,y+192)); b=np.asarray(patch)[:,:,:3].astype(float)
 metrics={}
 for col,color in enumerate(['blue','purple','green','purple-static-reference']):
  native=purple_reference if color=='purple-static-reference' else actors[color]
  alpha=102 if color=='purple-static-reference' else ALPHA_BY_COLOR[color][0]
  crop=native.crop(native.getbbox());a=np.asarray(crop).copy();m=a[:,:,3]>0;a[:,:,3]=np.where(m,alpha,0).astype(np.uint8)
  pos=((192-crop.width)//2,(192-crop.height)//2)
  result=patch.copy();result.alpha_composite(Image.fromarray(a,'RGBA'),pos)
  contrast_image.alpha_composite(result,(col*192,row*192))
  q=np.asarray(result)[:,:,:3].astype(float);mask=np.zeros((192,192),bool)
  mask[pos[1]:pos[1]+crop.height,pos[0]:pos[0]+crop.width]=m
  d=q-b;rgb=np.linalg.norm(d,axis=2);luma=np.abs(d@WEIGHTS)
  metrics[color]={'meanRgbDistance':round(float(rgb[mask].mean()),4),'meanAbsoluteLumaDifference':round(float(luma[mask].mean()),4),'p75RgbDistance':round(float(np.percentile(rgb[mask],75)),4)}
 ref=metrics['purple-static-reference']['meanRgbDistance']
 for color in ['blue','purple','green']:
  metrics[color]['ratioToExistingPurpleReference']=round(metrics[color]['meanRgbDistance']/ref,4)
 contrast_data.append({'background':kind,'actualSceneCrop':{'x':x,'y':y,'width':192,'height':192},'medianBackgroundLuma':round(float(np.median(b@WEIGHTS)),4),'metrics':metrics})
assert all(row['metrics']['green']['ratioToExistingPurpleReference']>=1.0 for row in contrast_data), 'Green contrast remains below existing purple reference'
contrast_image.save(OUT/'afterimage-contrast-check.png')
write('afterimage-animation.json',{
 'date':'2026-10-03','status':'implemented-awaiting-review','scope':'animation','authorizedForCoreIntegration':False,
 'sourceSummary':'Modified: actual current mech B dash frames expanded by exact2x bitmap blocks, with discrete lifetime alpha. Blue B source is approved; purple/green production follows the approved blue method. New afterimage animation is awaiting visual review. No new art, pose change or runtime implementation.',
 'entries':[f'afterimage-{c}.json' for c in SOURCES],
 'bodyPose':'Current mech B / dash','sourceFrameSize':{'width':192,'height':192},'sharedNativeFrameSize':{'width':384,'height':384},'sharedPivot':{'x':192,'y':256},
 'nominalLifetimeMs':300,'frameDurationsMs':DURATIONS,'alphaLevelsByColor':ALPHA_BY_COLOR,'loop':False,
 'formalCamera':{'width':1920,'height':1080,'zoom':0.48},'fixedScale':{'numerator':25,'denominator':12},
 'spacingSuggestion':{
  'units':'native canvas pixels at camera0.48','direction':'Behind actual dash direction. Follow the foreground actor facing/flipX with the same existing rigid bitmap transform; never edit the pose.',
  'nearToFarOffsets':[40,100,190,320],'successiveGaps':[40,60,90,130],
  'ageMsAt2600WorldPerSecond':[32.05,80.13,152.24,256.41],
  'opacityPolicy':'Each ghost uses this atlas at opacity1. Older far ghosts are already dimmer by baked age alpha; avoid an additional old 0.1..0.4 multiplier.',
  'runtimePositions':'Advice only. Core must derive emitted pose positions and age from actual motion, not teleport sprites or change the foreground actor.',
 },
 'contrastDiagnostic':{'file':'afterimage-contrast-check.png','columnOrder':['blue candidate','purple candidate','green candidate','existing purple reference at0.4'],'rows':['dark actual monitor background','bright actual lit floor background'],'nativePanelSize':{'width':192,'height':192},'notGameplayScreenshot':True,'usesOriginalActualScenePixels':True},
 'integrationPending':['Parent formal-camera runtime preview','Runtime ghost sampling/dense-near sparse-far placement','User visual acceptance'],
})
assert before=={str(p):sha(p) for p in protected}, 'A protected source/reference changed during this task'
write('afterimage-checks.json',{
 'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,
 'actualBSourcePixelMatching':{'blue':0,'purple':0,'green':0,'metric':'Different visible RGB or silhouette pixels after exact2x source expansion, excluding intentionally replaced lifetime alpha'},
 'checks':checks,'referenceFile':'../speed-hover-composite.png','referenceBaseline':'Original purple flight frame at opacity0.4, as used by the existing purple dash panel',
 'backgroundSource':{'file':rel(bg_path),'sha256':sha(bg_path),'kind':'Byte-copied real1920x1080/.48 game capture; no AI background'},
 'backgroundSelection':'Minimum/maximum median Rec.709 luma of safe192x192 real room patches sampled16px apart (x480..1608/y150..508), excluding the original actor, player and HUD. These are regional practical background extremes, not isolated pixel extremes.',
 'contrastMethod':'RGBA NORMAL composite at native1:1; per-visible-source-pixel Euclidean RGB delta and absolute Rec.709 luma delta compared with the unchanged source background. Quantitative visibility check only; user review remains pending.',
 'contrast':contrast_data,'protectedSourceAndReferenceHashesUnchanged':True,
})
print(json.dumps({'outputs':{c:{'sheetSize':list(Image.open(OUT/f'afterimage-{c}.png').size),'frameSize':list(actors[c].size),'pivot':list(SOURCES[c][3]),'bounds':bound(outputs[c][0]),'frames':6} for c in SOURCES},'contrast':contrast_data,'protectedUnchanged':True},ensure_ascii=False,indent=2))
