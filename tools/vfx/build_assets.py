from pathlib import Path
from PIL import Image
import json, math
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets/vfx'; OUT.mkdir(parents=True,exist_ok=True)
FIRE=['251c31','582535','97332e','d44b27','f77928','ffa83b','ffdb79','fff4cd','ffffff']
PURPLE=['231c38','45305f','754a99','ad75cf','ddacf4','fff4ff']
SMOKE=['282735','444151','625967','827982','a39ca4','cbc4cc']
def recolor(im,palette):
 im=im.convert('RGBA'); colors=[tuple(bytes.fromhex(c)) for c in palette]; px=[]
 for r,g,b,a in im.getdata():
  if a<96: px.append((0,0,0,0)); continue
  # Luminance indexing intentionally maps the original cyan explosion to warm fire.
  lum=(r*.2126+g*.7152+b*.0722)/255
  px.append((*colors[min(len(colors)-1,int(lum*len(colors)))],255))
 im.putdata(px);return im
manifest={}
def sheet(name,frames,fps,source,category,scale=25/12):
 w,h=frames[0].size;cols=min(len(frames),2048//w);rows=math.ceil(len(frames)/cols)
 atlas=Image.new('RGBA',(cols*w,rows*h))
 for i,im in enumerate(frames):atlas.paste(im,(i%cols*w,i//cols*h))
 assert max(atlas.size)<=2048
 atlas.save(OUT/(name+'.png'))
 manifest[name]={'frameWidth':w,'frameHeight':h,'count':len(frames),'fps':fps,'scale':scale,'source':source,'category':category}
# A fixed crop across all source frames preserves the original pivot and expansion.
original=[Image.open(ROOT/f'assets/images/effects/Explosion_{i}.png').convert('RGBA').crop((0,216,760,636)).resize((288,160),Image.Resampling.LANCZOS) for i in range(10)]
# Peak first, then receding flame. No stretched frames, only reordered original animation.
order=[7,8,9,6,5,4,3,2,1,0]
fire=[recolor(original[i],FIRE) for i in order]
sheet('explosion',fire,24,'assets/images/effects/Explosion_0..9.png','改造',25/6)
core=[]
for im in fire:
 c=im.copy();c.putdata([(255,255,255,a if r>=255 and g>=219 else 0) for r,g,b,a in c.getdata()]);core.append(c)
sheet('core',core,24,'Explosion bright regions, separate additive layer','改造',25/6)
charge=[recolor(original[i].resize((96,54),Image.Resampling.NEAREST),PURPLE) for i in [8,7,6,5,4,3,2,0]]
sheet('charge',charge,14,'Explosion frames reversed and palette converted','改造')
smoke=Image.open(ROOT/'assets/source-packs/craftpix/basement/original/4 Animated objects/Smoke.png')
sheet('smoke',[recolor(smoke.crop((i*48,0,(i+1)*48,48)),SMOKE) for i in range(6)],12,'CraftPix Basement / 4 Animated objects/Smoke.png','已购')
missiles=Image.open(ROOT/'assets/images/rework/missile_current_frames_v1.png');cw=missiles.width/4;ch=missiles.height/2
mf=[]
for i in range(4):
 frame=missiles.crop((int((i+.035)*cw),int(.29*ch),int((i+.965)*cw),int(.71*ch)))
 frame.thumbnail((72,32),Image.Resampling.LANCZOS);frame=recolor(frame,['141a2c','263753','45527e','746397','a98dc9','d5dbe3','f18a32','ffc55b','fff3c7'])
 cell=Image.new('RGBA',(80,80));cell.paste(frame,((80-frame.width)//2,(80-frame.height)//2));mf.append(cell)
# Pre-rendered direction frames avoid runtime resampling (5-degree steps).
for i,frame in enumerate(mf):
 angles=[frame.rotate(-a*5,resample=Image.Resampling.NEAREST,expand=False) for a in range(72)]
 sheet('missile-'+str(i),angles,20,'missile_current_frames_v1.png / top row','改造')
# Derive debris from original metal pixels, rather than drawing runtime rectangles.
boss=Image.open(ROOT/'assets/images/boss/blue_attack.png').convert('RGBA')
debris=[boss.crop((x,y,x+6,y+6)) for x,y in [(14,34),(33,48),(40,60),(29,71)]]
sheet('debris',debris,12,'blue_attack.png: original metal fragments','改造')
sheet('muzzle',[recolor(im.resize((72,40),Image.Resampling.NEAREST),FIRE) for im in original[:8]],24,'Explosion frames, small fixed scale','改造')
sheet('white',[Image.new('RGBA',(1,1),'white')],1,'single white overlay pixel','新做')
owned=Image.open(OUT/'source/owned-explosion-2.png')
sheet('fireball',[recolor(owned.crop((i*96,0,(i+1)*96,96)),FIRE) for i in range(8)],24,'CraftPix Bombs and Explosions / 3 Effects/4 High/2.png','已购',25/6)
sheet('dust',[recolor(Image.open(OUT/f'source/smoke-{i}.png'),SMOKE) for i in [1,2,3,4,6,7,9,10]],12,'CraftPix Smoke Effects / PNG/Circle_smoke','已购')
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'palettes.json').write_text(json.dumps({'fire':FIRE,'energy':PURPLE,'smoke':SMOKE,'warning':['ff491f']},indent=2),encoding='utf-8')
print('Generated',len(manifest),'atlases')
