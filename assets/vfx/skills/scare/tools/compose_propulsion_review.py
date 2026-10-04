"""Compose independent approved-reference sprites; no new art shapes are drawn."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json,hashlib
R=Path(__file__).resolve().parents[1];OTHER=R.parent/'slaughter';D=R/'draft'/'propulsion';P=OTHER/'draft'/'propulsion'
P.mkdir(parents=True,exist_ok=True)
NAMES=['thruster-charge','thruster-dash','thruster-brake','startup-ring','dash-smear-strip']
PIVOTS={'thruster-charge':[120,48],'thruster-dash':[360,60],'thruster-brake':[24,72],'startup-ring':[96,96],'dash-smear-strip':[576,60]}
SIZES={'thruster-charge':[144,96],'thruster-dash':[384,120],'thruster-brake':[240,144],'startup-ring':[192,192],'dash-smear-strip':[600,120]}
bluepal=np.array(Image.open(R/'palettes/blue-energy.png').convert('RGB')).reshape(-1,3)
variants={}
for color in ['purple','green']:
 bank=np.array(Image.open(OTHER/('palettes/phantom-'+color+'.png')).convert('RGB')).reshape(-1,3)
 # Match seven source energy tones to the existing five-tone colour banks.
 tonal=np.array([0,1,2,2,3,4,4])
 for name in NAMES:
  im=Image.open(D/(name+'.png')).convert('RGBA');assert list(im.size)==SIZES[name]
  a=np.array(im);visible=a[:,:,3]>0
  indexes=((a[:,:,:3].astype(np.int32)[:,:,None,:]-bluepal.astype(np.int32)[None,None,:,:])**2).sum(axis=3).argmin(axis=2)
  assert {tuple(v) for v in np.unique(a[visible,:3],axis=0)}<={tuple(v) for v in bluepal}
  a[visible,:3]=bank[tonal[indexes[visible]]];a[~visible]=0
  out=P/(name+'-'+color+'.png');Image.fromarray(a).save(out)
  assert np.array_equal(a[:,:,3],np.array(im)[:,:,3])
  variants[(color,name)]=out
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',17)
records=[]
def preview(kind):
 phantom=kind=='slaughter';root=OTHER if phantom else R
 bg=Image.open(root/('source/phantom-flight-live-reference.png' if phantom else 'source/actual-scene.png')).convert('RGBA');assert bg.size==(1920,1080)
 overlay=Image.new('RGBA',bg.size);placements=[]
 def put(name,color,x,y,mirror=False,opacity=1):
  path=variants[(color,name)] if color!='blue' else D/(name+'.png')
  im=Image.open(path).convert('RGBA');pivot=PIVOTS[name].copy()
  if mirror:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT);pivot[0]=im.width-pivot[0]
  if opacity!=1:
   a=np.array(im);a[:,:,3]=np.round(a[:,:,3]*opacity).astype(np.uint8);im=Image.fromarray(a)
  overlay.alpha_composite(im,(x-pivot[0],y-pivot[1]))
  placements.append({'asset':path.relative_to(root).as_posix() if path.is_relative_to(root) else path.as_posix(),'pivotCanvas':[x,y],'mirrorX':mirror,'opacity':opacity,'socketAlignment':False})
 if phantom:
  put('dash-smear-strip','green',399,473,opacity=.55)
  put('dash-smear-strip','purple',933,473,opacity=.8)
  put('startup-ring','purple',634,478,opacity=.65)
  # Preserve the exact original actor pixels in both current mech locations.
  result=Image.alpha_composite(bg,overlay)
  source_palette=set()
  project=R.parents[3]
  for c in ['purple','green']:
   a=np.array(Image.open(project/('assets/images/rework/'+c+'_melee_original_pixels_v1.png')).convert('RGBA'))
   source_palette|={tuple(v) for v in np.unique(a[a[:,:,3]>0,:3],axis=0)}
  native=np.array(bg);composed=np.array(result)
  for x0,x1 in [(316,511),(907,1025)]:
   zone=native[400:557,x0:x1,:3];mask=np.array([tuple(v) in source_palette for v in zone.reshape(-1,3)]).reshape(zone.shape[:2]);piece=composed[400:557,x0:x1];piece[mask]=native[400:557,x0:x1][mask]
  result=Image.fromarray(composed)
  # Independent dual-colour flame material strip; no arbitrary nozzle is invented.
  overlay2=Image.new('RGBA',bg.size);old=overlay;overlay=overlay2
  for name,x in [('thruster-charge',360),('thruster-dash',1110),('thruster-brake',1460)]:
   put(name,'purple',x,224);put(name,'green',x,305)
  result=Image.alpha_composite(result,overlay2)
  text=ImageDraw.Draw(result);text.text((56,139),'幻影突袭：紫 / 绿喷焰仅独立展示，喷口待对位；下方为拖影条和起步环示例',font=font,fill=(235,241,249))
  for x,t in [(240,'蓄力短喷'),(840,'冲刺长喷'),(1440,'反向制动')]:text.text((x,178),t,font=small,fill=(220,228,239))
  output=OTHER/'draft/propulsion-speed-composite.png'
 else:
  put('dash-smear-strip','blue',704,479,mirror=True,opacity=.85)
  put('startup-ring','blue',1060,479,opacity=.65)
  result=Image.alpha_composite(bg,overlay)
  foreground=Image.open(R/'source/actual-boss-foreground.png').convert('RGBA');result.alpha_composite(foreground,(634,371))
  # Restore the tiny player where a trailing stripe crosses its pixels.
  result.paste(bg.crop((949,532,973,556)),(949,532))
  overlay2=Image.new('RGBA',bg.size);overlay=overlay2
  for name,x in [('thruster-charge',360),('thruster-dash',1080),('thruster-brake',1480)]:put(name,'blue',x,845)
  result=Image.alpha_composite(result,overlay2)
  text=ImageDraw.Draw(result);text.text((56,727),'威吓突进：喷焰独立展示，喷口待对位；上方为拖影条和起步环示例',font=font,fill=(230,241,250))
  for x,t in [(240,'蓄力短喷'),(840,'冲刺长喷'),(1440,'反向制动')]:text.text((x,782),t,font=small,fill=(220,230,240))
  output=R/'draft/propulsion-speed-composite.png'
 result.convert('RGB').save(output)
 a=np.array(result.convert('RGB')).astype(float);Image.fromarray(np.round(a@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(output.with_name('propulsion-speed-gray.png'))
 rec={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'canvas':[1920,1080],'zoom':.48,'scale':{'numerator':25,'denominator':12},'stage':'static-direction-composite','reviewImage':output.relative_to(root).as_posix(),'sourceBackground':'source/phantom-flight-live-reference.png' if phantom else 'source/actual-scene.png','socketsPending':True,'nozzlePositions':None,'velocityPresentation':'Primary speed impression: three thrust states, startup ring and extended streak; existing ghosts are secondary','composition':'Independent flame specimens at native canvas size plus ring/streak samples on unedited real-game background. Multiple phases together, not runtime integration.','placements':placements,'sourceMode':'Builtin imagegen reference edits for five blue shapes; identical alpha/pixels recoloured for purple/green','missing':['User static visual confirmation','Final nozzle sockets from mech agent and alignment','Animation frames','Formal manifest/core integration authorization']}
 (root/'draft/propulsion-speed-preview.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');records.append(rec)
for kind in ['scare','slaughter']:preview(kind)
# A local source snapshot makes palette derivation reproducible without runtime cross-package use.
for color in ['purple','green']:
 for name in NAMES:
  p=variants[(color,name)];a=np.array(Image.open(p).convert('RGBA'));assert set(np.unique(a[:,:,3]))<={0,64,128,192,255}
print(json.dumps({'reviewImages':[v['reviewImage'] for v in records],'allSocketsPending':True,'newBlueShapes':5,'phantomVariants':10}))
