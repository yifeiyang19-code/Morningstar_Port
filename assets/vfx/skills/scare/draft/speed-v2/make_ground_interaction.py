"""Build two independent eight-frame dash/ground bitmap animations.
Only processing generated existing-reference pixels: equal-cell cropping,
uniform nearest downscale, palette snapping, discrete alpha, anchor placement.
No drawing or procedural art geometry.
"""
from pathlib import Path
import hashlib, json, shutil
import numpy as np
from PIL import Image

PROJECT=Path(__file__).resolve().parents[6]
SCARE=PROJECT/'assets/vfx/skills/scare'
OUT=SCARE/'draft/speed-v2'
SOURCE=SCARE/'source/speed'
REF=PROJECT/'assets/vfx/skills/slaughter'
GENROOT=Path(r'C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f')
GENERATED={
 'dust':'exec-71c16940-5d0c-4f5d-803b-15c64b86affd.png',
 'rain':'exec-60dc67d5-21ff-4068-8eb9-e7089353da68.png',
}
W,H=288,96
PIVOT=(264,72)
CEL=(768,256)
FACTOR=3/8
LEVELS=np.array([0,64,128,192,255],dtype=np.int16)

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def component_sizes(mask):
 seen=np.zeros(mask.shape,dtype=bool); sizes=[]
 for y,x in zip(*np.nonzero(mask)):
  if seen[y,x]: continue
  stack=[(int(y),int(x))];seen[y,x]=True;n=0
  while stack:
   yy,xx=stack.pop();n+=1
   for dy,dx in [(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]:
    y2,x2=yy+dy,xx+dx
    if 0<=y2<mask.shape[0] and 0<=x2<mask.shape[1] and mask[y2,x2] and not seen[y2,x2]:
     seen[y2,x2]=True;stack.append((y2,x2))
  sizes.append(n)
 return sizes

SOURCE.mkdir(parents=True,exist_ok=True); OUT.mkdir(parents=True,exist_ok=True)
sheets=[]
for kind,generated in GENERATED.items():
 raw=SOURCE/f'ground-{kind}-generated.png'
 reference=SOURCE/f'ground-{kind}-reference.png'
 if not raw.exists(): shutil.copy2(GENROOT/generated,raw)
 if not reference.exists(): shutil.copy2(REF/'draft'/f'ground-{kind}.png',reference)
 plate=Image.open(raw).convert('RGBA')
 assert plate.size==(1536,1024),plate.size
 palette=np.array(list(dict.fromkeys(tuple(p[:3]) for p in Image.open(REF/'palettes'/f'{kind}.png').convert('RGBA').get_flattened_data())),dtype=np.int16)
 frames=[]; fd=[];process=[]
 for i in range(8):
  x0,y0=(i%2)*CEL[0],(i//2)*CEL[1]
  cell=plate.crop((x0,y0,x0+CEL[0],y0+CEL[1]))
  pixels=np.array(cell)
  keep=(pixels[:,:,3]>=96)&(pixels[:,:,:3].max(2)>=45)
  pixels[~keep]=0
  sy,sx=np.nonzero(keep)
  # Registration is the existing art's lower-right source tip, never a drawn marker.
  source_anchor=(int(sx.max()+1),int(sy.max()+1))
  reduced=Image.fromarray(pixels,'RGBA').resize((W,H),Image.Resampling.NEAREST)
  a=np.array(reduced)
  present=a[:,:,3]>0
  yy,xx=np.nonzero(present)
  # Align the same semantic source tip at one ground registration in every frame.
  anchor=(int(xx.max()+1),int(yy.max()+1))
  offset=(PIVOT[0]-anchor[0],PIVOT[1]-anchor[1])
  rgb=a[:,:,:3].astype(np.int16)
  dist=((rgb[:,:,None,:].astype(np.int32)-palette[None,None,:,:])**2).sum(3)
  a[:,:,:3]=palette[dist.argmin(2)].astype(np.uint8)
  cap=128 if kind=='dust' else 192
  scaled=a[:,:,3].astype(np.float32)*cap/255
  alpha=LEVELS[np.abs(scaled[:,:,None]-LEVELS).argmin(2)].astype(np.uint8)
  alpha[~present]=0
  a[:,:,3]=alpha;a[alpha==0]=0
  frame=Image.new('RGBA',(W,H),(0,0,0,0))
  frame.paste(Image.fromarray(a,'RGBA'),offset)
  b=frame.getbbox(); arr=np.array(frame); mask=arr[:,:,3]>0
  assert b is not None
  assert b[2]==PIVOT[0] and b[3]==PIVOT[1],(i,b)
  assert set(map(tuple,arr[:,:,:3][mask])).issubset(set(map(tuple,palette)))
  assert set(np.unique(arr[:,:,3])).issubset(set(LEVELS))
  clusters=component_sizes(mask)
  fd.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},
    'sockets':{'groundContact':{'x':PIVOT[0],'y':PIVOT[1]}},
    'contacts':[{'x':PIVOT[0],'y':PIVOT[1]}],
    'nontransparentPixels':int(mask.sum()),'bakedClusterCount':len(clusters),
    'readableClusterCountAtLeast4Pixels':sum(n>=4 for n in clusters)})
  process.append({'frame':i,'sourceCell':{'x':x0,'y':y0,'width':CEL[0],'height':CEL[1]},
    'sourceArtContact':list(source_anchor),'nativeArtContactBeforePlacement':list(anchor),
    'anchorTranslation':list(offset)})
  frames.append(frame)
 sheet=Image.new('RGBA',(W*2,H*4),(0,0,0,0))
 for i,f in enumerate(frames): sheet.paste(f,((i%2)*W,(i//2)*H))
 out=OUT/f'ground-{kind}.png';sheet.save(out)
 assert len({hashlib.sha256(f.tobytes()).hexdigest() for f in frames})==8
 sheets.append({'id':f'ground-{kind}','file':f'draft/speed-v2/ground-{kind}.png',
  'frameWidth':W,'frameHeight':H,'columns':2,'rows':4,'frameCount':8,
  'pivot':{'x':PIVOT[0],'y':PIVOT[1]},'scale':{'numerator':25,'denominator':12},
  'mirrorX':True,'stretch':'none','alphaMode':'blended','blendMode':'normal',
  'layerRole':'smoke' if kind=='dust' else 'debris',
  'palette':f'../slaughter/palettes/{kind}.png','paletteRGB':palette.tolist(),
  'alphaLevels':sorted(set(np.array(sheet)[:,:,3].flatten().tolist())),
  'frameData':fd,'animation':{'frames':list(range(8)),'durations':[40]*8,'durationMs':320,'loop':False,'holdLast':False,'clearOnEnd':True},
  'orientation':{'actorFacing':'right','airflow':'left/backward','sourceGroundTip':{'x':264,'y':72}},
  'source':{'classification':'new','method':'builtin-imagegen-reference-edit of existing project ground bitmap',
   'generated':f'source/speed/ground-{kind}-generated.png','reference':f'source/speed/ground-{kind}-reference.png',
   'generatedSHA256':sha(raw),'referenceSHA256':sha(reference),'originalReference':f'assets/vfx/skills/slaughter/draft/ground-{kind}.png',
   'license':'existing-project-reference and built-in imagegen output'},
  'process':{'uniformScale':{'numerator':3,'denominator':8},'sameSourceCellSize':[768,256],
   'operations':['threshold generated low-alpha halo','uniform nearest-neighbor reduction','locked palette quantization','discrete alpha','register semantic ground tip'],
   'frames':process},'particleEmitterCount':0,
  'peakBakedClusters':max(f['bakedClusterCount'] for f in fd),
  'peakReadableClustersAtLeast4Pixels':max(f['readableClusterCountAtLeast4Pixels'] for f in fd),
  'runtimePNGsha256':sha(out)})

metadata={'date':'2026-10-03','status':'implemented-awaiting-review','stage':'animation-candidates',
 'authorizedForCoreIntegration':False,'userApproved':False,
 'scope':'Only two independent ground-interaction bitmap animations; no actors, warnings, game code or manifest changes.',
 'formalCamera':{'canvas':[1920,1080],'zoom':0.48},'sheets':sheets,
 'particleEmitterCount':0,
 'triggerRecommendation':{
  'contactSource':'Core supplies actual solid-terrain contact where the lower propulsion airflow intersects ground; do not infer or draw a floor.',
  'spawnOnlyWhen':'Dash airflow has a real near-ground terrain contact; emit no ground sprite during unsupported flight.',
  'material':'Dry/dusty ground uses dust; an actually wet/rain-covered contact uses rain. Choose one per contact.',
  'anchor':'Place groundContact socket at the real contact point; facing left mirrors around the fixed pivot.',
  'motion':'After spawn keep each wake at its contacted ground world position; actor continues ahead.',
  'cadence':'One 320ms wake per actual contact sample; prevent repeated same-sample spawns and cap overlap to two wakes per actor.',
  'slope':'This candidate is horizontal-ground art. Core must request angle frames for a slope rather than stretching it.',
  'pauseCancel':'Use combat clock, freeze with combat, clear immediately on cancel or scene disposal.'},
 'checks':['Each8frames is pixel-distinct; true reference-generated silhouette evolution, not just translations/fades.',
  'RGBA sprite sheets576x384; each frame288x96; below2048.',
  'All nontransparent RGB snapped to existing dust/rain project palette.',
  'Discrete alpha and fixed ground registration(264,72), no pixels below ground.',
  'No procedural art primitives or particle emitters.'],
 'limitations':['Animation candidates await parent formal-camera composition and user runtime review; no new approval claimed.',
  'No existing approved textures, manifest or game code modified.']}
(OUT/'ground-interaction.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':'PASS','sheetCount':2,'frames':16,'sheets':[{k:s[k] for k in ['id','frameWidth','frameHeight','frameCount','pivot','alphaLevels','peakBakedClusters','peakReadableClustersAtLeast4Pixels']} for s in sheets]},ensure_ascii=False))
