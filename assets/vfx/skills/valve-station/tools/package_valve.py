from pathlib import Path
from PIL import Image
import numpy as np, json, hashlib, shutil
ROOT=Path(__file__).resolve().parents[1]
OWN=ROOT.parents[3]
PALETTE_DIR=ROOT/'palettes'; PALETTE_DIR.mkdir(exist_ok=True)
REF=OWN/'assets/vfx/skills/shaft-jet'
def colors(path):
 a=np.asarray(Image.open(path).convert('RGB')); return list(dict.fromkeys(map(tuple,a.reshape(-1,3).tolist())))
west=colors(REF/'palettes/west.png'); steam=colors(REF/'palettes/steam.png'); danger=colors(REF/'palettes/warning.png')
basepal=[west[i] for i in [0,2,4,6,8,13,15,17,23,30,37,45,55,73,110,230]]
palette=list(dict.fromkeys(basepal+danger+steam))
pal=np.array(palette,dtype=np.int32)
Image.fromarray(np.array(palette,dtype=np.uint8).reshape(1,-1,3)).save(PALETTE_DIR/'valve-metal.png')
Image.fromarray(np.array(steam,dtype=np.uint8).reshape(1,-1,3)).save(PALETTE_DIR/'flow.png')
def quant(im,binary=True):
 a=np.array(im.convert('RGBA')); rgb=a[:,:,:3].astype(np.int32); ix=((rgb[:,:,None,:]-pal[None,None,:,:])**2).sum(3).argmin(2); a[:,:,:3]=pal[ix]
 if binary:a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
 a[a[:,:,3]==0,:3]=0
 return Image.fromarray(a)
def bbox(im):
 box=im.getbbox(); return {'x':box[0],'y':box[1],'width':box[2]-box[0],'height':box[3]-box[1]} if box else {'x':0,'y':0,'width':0,'height':0}
raw=Image.open(ROOT/'source/handwheel-imagegen.png').convert('RGBA'); ar=np.array(raw); ar[:,:,3]=np.where(ar[:,:,3]>=128,255,0); raw=Image.fromarray(ar)
b=raw.getbbox(); side=max(b[2]-b[0],b[3]-b[1]); source=Image.new('RGBA',(side,side)); source.alpha_composite(raw.crop(b),((side-(b[2]-b[0]))//2,(side-(b[3]-b[1]))//2))
native=quant(source.resize((67,67),Image.Resampling.LANCZOS)); wheel=Image.new('RGBA',(72,72)); wheel.alpha_composite(native,(3,3))
base=np.array(wheel); yy,xx=np.indices((72,72)); radius=np.sqrt((xx+.5-36.5)**2+(yy+.5-36.5)**2); fixed=(radius>=29)|(radius<=8)
# Keep the rim/hub lighting fixed, while original spoke pixels rotate. Remove only the red paint in the stationary rim by palette remap.
red=(base[:,:,0]>1.8*base[:,:,1])&(base[:,:,0]>1.5*base[:,:,2])&(base[:,:,0]>80)&(radius>=29)&(base[:,:,3]>0)
base[red,:3]=west[37]; wheel=Image.fromarray(base)
angles=list(np.arange(48)*7.5); wheel_frames=[]
large=wheel.resize((576,576),Image.Resampling.NEAREST)
for angle in angles:
 rotated=large.rotate(-float(angle),resample=Image.Resampling.BICUBIC,center=(292,292)).resize((72,72),Image.Resampling.NEAREST)
 out=np.array(quant(rotated)); out[fixed]=base[fixed]; wheel_frames.append(Image.fromarray(out))
# All indicator states keep the SAME case pixels. Only generated lamp insert pixels are copied, at fixed source anchors and fixed native regions.
rawg=Image.open(ROOT/'source/indicator-imagegen.png').convert('RGBA'); gframes=[]
for index in range(4):
 x=126+(index%2)*887; y=133+(index//2)*324
 g=quant(rawg.crop((x,y,x+640,y+320)).resize((48,24),Image.Resampling.LANCZOS)); frame=Image.new('RGBA',(60,36)); frame.alpha_composite(g,(6,6)); gframes.append(frame)
baseg=gframes[0]; lamps=[(15,15,24,22),(26,15,35,22),(37,15,46,22)]; gauge_frames=[]
for count in range(4):
 frame=baseg.copy()
 for i in range(count): frame.paste(gframes[count].crop(lamps[i]),lamps[i][:2])
 gauge_frames.append(frame)
# Reuse raster arrow shape, exact90-degree transpose and color-index conversion only; no new drawn geometry.
arrow=Image.open(REF/'pressure-graphic-arrow-up.png').convert('RGBA').resize((24,24),Image.Resampling.NEAREST)
a=np.array(arrow); luminance=.2126*a[:,:,0]+.7152*a[:,:,1]+.0722*a[:,:,2]; levels=np.clip(np.floor(luminance/64).astype(int),0,3); cy=np.array([steam[1],steam[2],steam[3],steam[5]],dtype=np.uint8); a[:,:,:3]=cy[levels]; a[:,:,3]=np.minimum(a[:,:,3],192); a[a[:,:,3]==0,:3]=0
arrow=Image.fromarray(a); east=arrow.transpose(Image.Transpose.ROTATE_270)
flow=[]
for phase in range(0,48,8):
 frame=Image.new('RGBA',(48,24))
 for offset in (-48,0,48): frame.alpha_composite(east,(phase+offset,0))
 flow.append(frame)
boost=[]
for shift in (0,-2,-4,-6):
 frame=Image.new('RGBA',(24,48)); frame.alpha_composite(arrow,(0,12+shift)); frame.alpha_composite(arrow,(0,30+shift)); boost.append(frame)
sparks=Image.open(OWN/'assets/vfx/skills/rail-tether/departure-sparks.png').convert('RGBA'); spark_frames=[sparks.crop((i*24,0,(i+1)*24,24)) for i in range(8)]
shutil.copyfile(OWN/'assets/vfx/skills/rail-tether/palettes/departure-sparks.png',PALETTE_DIR/'sparks.png')
items=[('handwheel-angle',wheel_frames,(36.5,36.5),'actor','valve-metal.png'),('step-indicator',gauge_frames,(30,18),'actor','valve-metal.png'),('trunk-flow-east',flow,(0,12),'edge','flow.png'),('turret-boost-up',boost,(12,48),'edge','flow.png'),('valve-impact-sparks',spark_frames,(12,24),'debris','sparks.png')]
sheets=[]; fd={}; manifests={}; facts=[]
for name,frames,pivot,role,palf in items:
 w,h=frames[0].size; n=len(frames); cols=min(4,n); rows=(n+cols-1)//cols; atlas=Image.new('RGBA',(w*cols,h*rows))
 for i,im in enumerate(frames): atlas.paste(im,((i%cols)*w,(i//cols)*h))
 atlas.save(ROOT/(name+'.png')); manifests[name]=frames
 sockets={'center':{'x':pivot[0],'y':pivot[1]}}
 if name=='handwheel-angle': sockets['indicator']={'x':-26.5,'y':36.5}; sockets['impact']={'x':36.5,'y':3}
 sheets.append({'id':name,'file':name+'.png','frameWidth':w,'frameHeight':h,'columns':cols,'rows':rows,'frameCount':n,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':False,'alphaMode':'binary' if name in ('handwheel-angle','step-indicator') else 'blended','blendMode':'normal','layerRole':role,'stretch':'none','palette':'palettes/'+palf})
 fd[name]=[{'frame':i,'bounds':bbox(im),'sockets':sockets,'contacts':[]} for i,im in enumerate(frames)]
 facts.append({'id':name,'frames':n,'uniqueFrames':len(set(hashlib.sha256(im.tobytes()).hexdigest() for im in frames)),'size':[w,h],'maxAlpha':max(np.array(im)[:,:,3].max().item() for im in frames)})
animations=[]
for step in range(3):
 origin=step*12; frames=[origin,origin+4,origin+8,origin+13,origin+12]
 animations.append({'id':'turn-forward-'+str(step+1),'sheet':'handwheel-angle','frames':frames,'durationsMs':[25,70,100,35,70],'loop':False,'holdLast':True,'markers':[{'name':'visual-stop','frame':4}]})
 animations.append({'id':'turn-back-'+str(step+1),'sheet':'handwheel-angle','frames':[origin+12,origin+8,origin+4,origin],'durationsMs':[125]*4,'loop':False,'holdLast':True,'markers':[]})
for step in range(4):
 animations.extend([{'id':'wheel-state-'+str(step),'sheet':'handwheel-angle','frames':[step*12],'durationsMs':[100],'loop':False,'holdLast':True,'markers':[]},{'id':'indicator-state-'+str(step),'sheet':'step-indicator','frames':[step],'durationsMs':[100],'loop':False,'holdLast':True,'markers':[]}])
animations.extend([{'id':'closing-to-zero','sheet':'handwheel-angle','frames':list(range(36,-1,-1)),'durationsMs':[5000/37]*37,'loop':False,'holdLast':True,'markers':[]},{'id':'trunk-flow-east-loop','sheet':'trunk-flow-east','frames':list(range(6)),'durationsMs':[80]*6,'loop':True,'holdLast':False,'markers':[]},{'id':'turret-boost-loop','sheet':'turret-boost-up','frames':list(range(4)),'durationsMs':[120]*4,'loop':True,'holdLast':False,'markers':[]},{'id':'valve-impact','sheet':'valve-impact-sparks','frames':list(range(8)),'durationsMs':[30]*8,'loop':False,'holdLast':False,'markers':[]}])
sourceInfo=[{'files':['handwheel-angle.png'],'classification':'new','origin':'engine-buttons-v1.png + pressure-base-grate.png + existing steam-nozzle.png, imagegen reference edit','license':'existing-project-reference/imagegen-output','changes':'67px native wheel, west+danger palette;8x RotSprite-style angle rasterization, fixed rim/hub lighting;single red spoke','reference':'source/handwheel-imagegen.png'},{'files':['step-indicator.png'],'classification':'new','origin':'Same blue steel reference edit, generated four indicator states','license':'existing-project-reference/imagegen-output','changes':'Uniform48x24 offline source crop in60x36 frame;keep frame0 case pixels and copy only generated lamp inserts','reference':'source/indicator-imagegen.png'},{'files':['trunk-flow-east.png','turret-boost-up.png'],'classification':'modified','origin':'shaft-jet/pressure-graphic-arrow-up.png','license':'existing-project-asset','changes':'Offline uniform0.5 size tier,exact90-degree direction frame, steam-cyan palette indexing and wrapped native raster phases'},{'files':['valve-impact-sparks.png'],'classification':'direct','origin':'rail-tether/departure-sparks.png8frames','license':'existing-project-asset','changes':'Repack only;all native RGBA pixels unchanged'}]
pkg={'schemaVersion':1,'packageId':'skill.valve-station','kind':'skill','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'review':{'runtimePreviewAuthorized':False,'dynamicVisualApproved':False,'scope':'offline-material-preview-only; mail002 authorizes production, not runtime integration','assumptions':['Clockwise positive, 90 degrees per step as material candidate, not a gameplay decision','closing 5000ms and turn 300ms are brief reference durations, playback takes actual event/snapshot progress','Indicator left socket offset is a candidate registration, not map collision/layout edit']},'sheets':sheets,'animations':animations,'frameData':fd,'audio':[],'sources':sourceInfo,'approvals':[]}
(ROOT/'manifest.json').write_text(json.dumps(pkg,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
contract={'coordinateSystem':'worldpixels input, native texture sockets;25/12 fixedscale','wheel':{'nominalWorldDiameter':140,'nativeDiameter':67,'nativeWorldDiameter':67*25/12,'pivot':[36.5,36.5],'inputAnchor':'valve x,wheelCenterY=feet-70','clockwisePositive':True,'degreesPerStepCandidate':90,'prepaintedAngleIncrement':7.5,'angleCount':48,'noRuntimeRotation':True},'indicator':{'stepFrames':[0,1,2,3],'mountCandidateSocket':[-26.5,36.5],'mapFinalAttachmentPending':True},'flow':{'direction':'east/right','nativePeriod':48,'repeatX':True,'tailCrop':True,'noLineWidthScaling':True,'clock':'worldMs','bindOnlyToActualMainTrunkGeometry':True},'turretBoost':{'attachmentPending':True,'allWorkingBoostedTurretsRequired':True,'doNotInferAutoTurretOnly':True},'budgets':{'independentEmitters':0,'eachTurningValveSprites':3,'fourValvesMaxSprites':12,'eachImpactBakedSparkClusters':6,'fourSimultaneousImpactsBakedClusters':24},'notDefinedByArt':['collision','damage','jetdirection/range','turretpower','valveopen/decaytime'],'sourcesSha256':{name:hashlib.sha256((ROOT/'source'/name).read_bytes()).hexdigest() for name in ('handwheel-imagegen.png','indicator-imagegen.png')}}
(ROOT/'registration-contract.json').write_text(json.dumps(contract,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(ROOT/'source/processing.json').write_text(json.dumps({'wheelSourceOpaqueBox':b,'squareSide':side,'nativeSize':67,'frame':72,'pivot':[36.5,36.5],'rotSpriteUpscale':8,'rotorRadius':29,'fixedHubRadius':8,'gaugeSourceOrigins':[[126,133],[1013,133],[126,457],[1013,457]],'gaugeSourceSize':[640,320],'gaugeOutputBeforePad':[48,24],'gaugeLampRects':lamps,'gaugeCaseSharedAcrossStates':True,'facts':facts},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'package':pkg['packageId'],'sheets':len(sheets),'frames':sum(s['frameCount'] for s in sheets),'animations':len(animations),'facts':facts},ensure_ascii=False))
