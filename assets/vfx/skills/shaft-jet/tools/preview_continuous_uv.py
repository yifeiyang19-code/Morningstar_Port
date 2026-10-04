"""Raster material composite on a historical actual screenshot, not runtime evidence."""
from pathlib import Path
import hashlib,json
from PIL import Image,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT.parents[3]
OUT=WORK/'artifacts'/'1010'/'shaft-continuous'; OUT.mkdir(parents=True,exist_ok=True)
M=json.loads((ROOT/'manifest.json').read_text(encoding='utf-8'))
BG=Image.open(ROOT/'draft'/'existing-scene-background.png').convert('RGBA');assert BG.size==(1920,1080)
BANK=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)
FONT=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
SHEETS={s['id']:s for s in M['sheets']}; FRAMES={}
for name,s in SHEETS.items():
 im=Image.open(ROOT/s['file']).convert('RGBA'); w=s['frameWidth'];h=s['frameHeight'];cols=s['columns']
 FRAMES[name]=[im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h)) for i in range(s['frameCount'])]
COLUMNS=[{'x':620,'top':565,'bottom':925,'floors':[]},
         {'x':1050,'top':385,'bottom':925,'floors':[565]},
         {'x':1380,'top':205,'bottom':925,'floors':[565,225]}]
LEAD=400;RISE=90;HOLD=1200;FADE=400;COOL=1500;TOTAL=3800

def atten(im,k):
 a=np.array(im);a[:,:,3]=BANK[np.abs(a[:,:,3,None].astype(float)*k-BANK).argmin(2)];a[a[:,:,3]==0]=0;return Image.fromarray(a)
def at(im,y,front):
 a=np.array(im);a[:max(0,min(im.height,int(front-y)))]=0;return Image.fromarray(a)
def material(t):
 age=t-LEAD;art=Image.new('RGBA',BG.size)
 for col in COLUMNS:
  x,top,bottom=col['x'],col['top'],col['bottom'];rooty=bottom-120
  nozzle=FRAMES['generated-nozzle-warning-static'][0] if age<0 else FRAMES['generated-nozzle-static'][0]
  if age<0:
   art.alpha_composite(atten(nozzle,.65),(x-48,bottom-32));continue
  fadeAge=age-RISE-HOLD;ended=fadeAge>=FADE
  phase=int(age/70)%8;vphase=int(age/80)%8;ff=min(7,max(0,int(fadeAge/50)))
  fading=fadeAge>=0;power=[1,.45,.82,.36,.62,.24,.10,0][ff] if fading else 1
  if ended:
   coolAge=fadeAge-FADE
   if coolAge<COOL:art.alpha_composite(atten(FRAMES['generated-nozzle-cool-static'][0],max(0,1-coolAge/COOL)),(x-48,bottom-32))
   continue
  progress=1-(1-min(1,age/RISE))**3;front=bottom-round((bottom-top)*progress)
  hy=front-6;reveal=hy+60;finalTop=top+54;fullHeight=bottom-finalTop
  if fullHeight>0 and bottom>reveal:
   for layer,speed in [('outer',410),('core',1550)]:
    body=FRAMES[f'eruption-{layer}-fade'][ff] if fading else FRAMES[f'eruption-{layer}-pulse'][phase]
    a=np.array(body)
    # Fixed native-pixel period; one continuous field per layer, no segment UV resets.
    rows=((np.arange(reveal,bottom)-bottom)+int(speed*age/1000)).astype(int)%384
    mapped=a[rows].copy()
    for start,cap in [(0,0),(4,64),(8,128),(12,192),(16,240)]:
     mapped[start:min(len(mapped),start+4),:,3]=np.minimum(mapped[start:min(len(mapped),start+4),:,3],cap)
    mapped[mapped[:,:,3]==0]=0;art.alpha_composite(Image.fromarray(mapped),(x-60,reveal))
  art.alpha_composite(at(atten(FRAMES['eruption-head-loop'][phase],power),hy,front),(x-90,hy))
  art.alpha_composite(nozzle,(x-48,bottom-32))
  art.alpha_composite(at(atten(FRAMES['eruption-root-vapor-loop'][vphase],power),rooty,front),(x-168,rooty))
  for floor in col['floors']:
   if front<=floor:art.alpha_composite(at(atten(FRAMES['eruption-floor-vapor-loop'][vphase],power),floor-72,front),(x-168,floor-72))
 result=Image.alpha_composite(BG,art).convert('RGB');d=ImageDraw.Draw(result)
 d.text((1060,1010),'10/04 连续差速 UV 素材合成 · 非新接入实机',font=FONT,fill=(237,241,238))
 return result
images=[material(t) for t in range(0,TOTAL,40)]
# A global palette prevents unrelated scene pixels flashing between frames.
colors=sorted(set(rgb[:3] for name in SHEETS for frame in FRAMES[name] for rgb in frame.get_flattened_data() if rgb[3]))
basecolors=min(220,256-len(colors));pbase=BG.convert('RGB').quantize(colors=basecolors,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
pal=pbase.getpalette()[:basecolors*3]
for rgb in colors:pal+=list(rgb)
pal=(pal+[0]*768)[:768];p=Image.new('P',(1,1));p.putpalette(pal)
gifs=[im.quantize(palette=p,dither=Image.Dither.NONE) for im in images]
for name,ms in [('column-animation.gif',40),('column-animation-quarter.gif',160)]:
 gifs[0].save(OUT/name,save_all=True,append_images=gifs[1:],duration=ms,loop=0,optimize=False,disposal=1)
peak=images[19];peak.save(OUT/'column-sustain.png');a=np.array(peak);gray=np.round(.2126*a[:,:,0]+.7152*a[:,:,1]+.0722*a[:,:,2]).astype(np.uint8);Image.fromarray(gray).save(OUT/'column-sustain-gray.png')
crops={'root':(870,785,1230,958),'floor':(870,481,1230,625),'middle':(966,650,1134,798)}
for name,box in crops.items():peak.crop(box).resize(((box[2]-box[0])*3,(box[3]-box[1])*3),Image.Resampling.NEAREST).save(OUT/('column-closeup-'+name+'.png'))
normal=Image.open(OUT/'column-animation.gif');slow=Image.open(OUT/'column-animation-quarter.gif');assert normal.n_frames==slow.n_frames
for i in range(normal.n_frames):
 normal.seek(i);slow.seek(i);assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes();assert normal.info['duration']*4==slow.info['duration']
record={'date':'2026-10-04','kind':'material-composite-not-runtime-capture','canvas':[1920,1080],'zoom':.48,
 'columns':COLUMNS,'particleEmitters':0,'bodyTexture':[120,384],'continuousNativeUVPerLayer':True,
 'bodyScroll':{'unit':'source-px-per-second','outer':410,'core':1550},'nativePartsUnscaled':['head','root','floor','nozzle'],
 'timingFixtureMs':{'lead':LEAD,'rise':RISE,'hold':HOLD,'fade':FADE,'cool':COOL,'total':TOTAL},
 'normalGifFrames':normal.n_frames,'quarterMultiplier':4,'backgroundSha256':hashlib.sha256((ROOT/'draft'/'existing-scene-background.png').read_bytes()).hexdigest(),
 'missing':['Current-event bottomY/frontY integrated runtime capture','User visual acceptance of current-event integrated playback']}
(OUT/'preview.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'artifactDirectory':str(OUT.resolve()),'frames':normal.n_frames,'files':{f.name:f.stat().st_size for f in OUT.iterdir()}},ensure_ascii=False,indent=2))
