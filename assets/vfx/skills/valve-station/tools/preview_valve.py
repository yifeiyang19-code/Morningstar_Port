from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageSequence
import numpy as np,json,hashlib
ROOT=Path(__file__).resolve().parents[1]
OWN=ROOT.parents[3]
OUT=OWN/'artifacts/1010/valve-station';OUT.mkdir(parents=True,exist_ok=True)
BG=Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/map-art/artifacts/acceptance/underwest-valve-revised-20261003/V4-formal-camera.png')
bg=Image.open(BG).convert('RGBA');assert bg.size==(1920,1080)
# Clear only the old graybox wheel via copied actual background raster column. No generated background.
base=bg.copy();roi=(924,487,996,559)
stripe=bg.crop((1000,487,1001,559))
for x in range(roi[0],roi[2]):base.paste(stripe,(x,roi[1]))
m=json.loads((ROOT/'manifest.json').read_text(encoding='utf-8')); sheets={s['id']:s for s in m['sheets']}
frames={}
for k,s in sheets.items():
 im=Image.open(ROOT/s['file']).convert('RGBA');w=s['frameWidth'];h=s['frameHeight'];c=s['columns']
 frames[k]=[im.crop(((i%c)*w,(i//c)*h,(i%c+1)*w,(i//c+1)*h)) for i in range(s['frameCount'])]
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',22)
def compose(angle,step,flow,t,impact=False):
 im=base.copy()
 im.alpha_composite(frames['handwheel-angle'][angle],(924,487))
 im.alpha_composite(frames['step-indicator'][step],(867,505))
 if flow:
  tile=frames['trunk-flow-east'][(t//80)%6];strip=Image.new('RGBA',(261,24))
  for x in range(0,261,48):strip.alpha_composite(tile,(x,0))
  im.alpha_composite(strip,(950,311))
 if impact:im.alpha_composite(frames['valve-impact-sparks'][(t//30)%8],(948,466))
 draw=ImageDraw.Draw(im)
 draw.text((24,24),'MATERIAL COMPOSITE | 1920x1080 / camera 0.48 | pending visual review',font=font,fill=(226,234,238))
 draw.text((24,55),'CW 300ms / step | asymmetric spoke | return-to-zero 5000ms | 25/12 native scale',font=font,fill=(196,212,224))
 return im
sequence=[];t=0
def add(angle,step,flow,duration,impact=False):
 global t
 sequence.append((compose(angle,step,flow,t,impact),duration));t+=duration
add(0,0,False,400)
for step in range(3):
 for j,(offset,duration) in enumerate(zip((0,4,8,13,12),(30,70,100,30,70))):
  add(step*12+offset,step+(j==4),step==2 and j==4,duration,j<3)
 add((step+1)*12,step+1,step==2,250)
for _ in range(10):add(36,3,True,80)
# Representative decay step CCW 500ms, then reopen 300ms.
for a,d in zip((36,32,28,24),(120,130,120,130)):add(a,2,False,d)
for a,d in zip((24,28,32,37,36),(30,70,100,30,70)):add(a,3,True,d)
# Native angle samples for last 5000ms. GIF10ms quantization totals exactly5000ms.
for i,a in enumerate(range(36,-1,-1)):add(a,min(3,(a+11)//12),a>0,140 if i<19 else 130)
add(0,0,False,400)
static=compose(36,3,True,120)
static.save(OUT/'valve-station-static.png')
ar=np.asarray(static.convert('RGB')); gray=np.round(ar @ np.array([.2126,.7152,.0722])).astype(np.uint8)
Image.fromarray(gray).save(OUT/'valve-station-static-gray.png')
static.crop((840,450,1080,585)).resize((960,540),Image.Resampling.NEAREST).save(OUT/'wheel-gauge-registration-closeup.png')
# One fixed palette for all GIF frames; runtime PNG remains native RGBA.
pal=bg.convert('RGB').quantize(colors=208,dither=Image.Dither.NONE)
rawpal=pal.getpalette()[:624]
extra=[]
for k,ff in frames.items():
 for f in ff:
  arr=np.asarray(f);extra.extend(map(tuple,arr[:,:,:3][arr[:,:,3]>0].tolist()))
extra=list(dict.fromkeys(extra));assert len(extra)<=48
allpal=rawpal+sum((list(c) for c in extra),[]);allpal+=(768-len(allpal))*[0]
master=Image.new('P',(1,1));master.putpalette(allpal)
indexed=[im.convert('RGB').quantize(palette=master,dither=Image.Dither.NONE) for im,d in sequence]
dur=[d for im,d in sequence]
for filename,factor in [('valve-station.gif',1),('valve-station-quarter-speed.gif',4)]:
 indexed[0].save(OUT/filename,save_all=True,append_images=indexed[1:],duration=[d*factor for d in dur],loop=0,optimize=False,disposal=1)
def read(name):
 im=Image.open(OUT/name);return [(np.array(f.convert('RGB')),f.info['duration']) for f in ImageSequence.Iterator(im)]
a=read('valve-station.gif');b=read('valve-station-quarter-speed.gif')
assert len(a)==len(b) and all(np.array_equal(x[0],y[0]) and y[1]==x[1]*4 for x,y in zip(a,b))
record={'kind':'offline-material-composite','notRuntimeEvidence':True,'userVisualApproved':False,'formalIntegrationAuthorized':False,'source':str(BG),'sourceSha256':hashlib.sha256(BG.read_bytes()).hexdigest(),'canvas':[1920,1080],'zoom':.48,'worldView':[8320,5880,4000,2250],'wheelWorld':[10320,6970],'wheelCanvas':[960,523.2],'roundingErrorCanvas':[.5,.3],'placeholderReplacement':{'roi':roi,'method':'repeat actual adjacent original raster column x1000; only graybox wheel masked','outsideRoiBackgroundUnchanged':True},'indicatorMount':'left native socket -26.5,36.5; candidate only','mainFlowGeometryWorld':[10300,6496,544,112],'mainFlowCanvas':[950,311,261,24],'previewFrameCount':len(a),'normalDurationMs':sum(x[1] for x in a),'quarterDurationMs':sum(x[1] for x in b),'equalRgbFrames':True,'closingDurationMs':5000,'forwardGifQuantization':'25/70/100/35/70 native durations shown30/70/100/30/70;total300ms preserved','maximumFileBytes':max((OUT/n).stat().st_size for n in ('valve-station.gif','valve-station-quarter-speed.gif')),'status':'implemented-awaiting-review'}
(OUT/'preview-data.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(record,ensure_ascii=False))
