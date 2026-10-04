from pathlib import Path
import hashlib,json,shutil
import numpy as np
from PIL import Image,ImageFilter

ROOT=Path(__file__).resolve().parents[1]
D=ROOT/'draft'; S=ROOT/'source'; P=ROOT/'palettes'
GEN=Path('C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f/exec-33a76ccc-a07b-495c-8ced-247d34e35f50.png')
if not (S/'support-static-generated.png').exists():shutil.copy2(GEN,S/'support-static-generated.png')
PALETTES={
 'phantom-purple':[(75,37,110),(120,53,182),(177,105,238),(214,181,255),(255,244,255)],
 'phantom-green':[(31,73,40),(45,125,62),(82,188,99),(165,240,164),(244,255,238)],
 'sparks':[(94,59,28),(177,109,35),(255,189,91),(255,229,163),(255,254,235)],
 'dust':[(59,61,63),(90,89,91),(133,128,130),(166,160,153),(196,189,175)],
 'rain':[(35,51,65),(68,93,108),(122,154,165),(188,209,211),(235,245,238)]}
for name,colors in PALETTES.items():
 im=Image.new('RGB',(len(colors),1));im.putdata(colors);im.save(P/(name+'.png'))
raw=Image.open(S/'support-static-generated.png').convert('RGBA')
assert raw.size==(1536,1024)
cells=[]
for i in range(6):
 box=(768*(i%2),round(raw.height*(i//2)/3),768*(i%2+1),round(raw.height*(i//2+1)/3))
 cells.append(raw.crop(box))

# Split warm sparks from the independently authored purple terrain trace.
terrain=np.array(cells[1]); rgb=terrain[:,:,:3].astype(np.int32)
hot=(rgb[:,:,0]>=rgb[:,:,1])&(rgb[:,:,1]-rgb[:,:,2]>=12)&(rgb[:,:,0]-rgb[:,:,2]>20)&(terrain[:,:,3]>=160)
# Colour-matte growth keeps existing pale-white pixels attached to gold shards.
# No art is painted; all visible result pixels come from the generated raster.
matte=Image.fromarray((hot*255).astype(np.uint8),'L').filter(ImageFilter.MaxFilter(7))
hot=np.array(matte)>0
cut=terrain.copy();cut[hot]=0
sparks=terrain.copy();sparks[~hot]=0
cut=Image.fromarray(cut,'RGBA');sparks=Image.fromarray(sparks,'RGBA')

specs=[
 ('speed-lines-purple',cells[0],(384,120),(360,60),(716,231),(350,100),'phantom-purple','body'),
 ('terrain-cut-purple',cut,(192,48),(96,24),(380,263),(176,36),'phantom-purple','decal'),
 ('terrain-sparks',sparks,(96,72),(48,36),(420,264),(56,48),'sparks','debris'),
 ('ground-dust',cells[2],(384,96),(360,72),(725,261),(336,56),'dust','smoke'),
 ('ground-rain',cells[3],(384,96),(360,72),(698,267),(336,62),'rain','debris'),
 ('hit-slash-purple',cells[4],(96,96),(48,48),(408,145),(78,78),'phantom-purple','core'),
 ('parry-sparks',cells[5],(120,120),(60,60),(423,174),(100,100),'sparks','core')]
entries=[]

def clean(im):
 a=np.array(im).copy();a[a[:,:,3]<160]=0
 return Image.fromarray(a,'RGBA')

def fit_asset(im,canvas,pivot,anchor,max_ink):
 im=clean(im);b=im.getbbox();assert b
 # Single still regions are fitted uniformly, retaining the stated contact point.
 sw,sh=b[2]-b[0],b[3]-b[1]
 dx,dy=anchor[0]-b[0],anchor[1]-b[1]
 limits=[max_ink[0]/sw,max_ink[1]/sh]
 if dx>0:limits.append(pivot[0]/dx)
 if sw-dx>0:limits.append((canvas[0]-pivot[0])/(sw-dx))
 if dy>0:limits.append(pivot[1]/dy)
 if sh-dy>0:limits.append((canvas[1]-pivot[1])/(sh-dy))
 factor=min(limits)
 size=(max(1,round(sw*factor)),max(1,round(sh*factor)))
 sprite=im.crop(b).resize(size,Image.Resampling.NEAREST)
 place=(round(pivot[0]-dx*factor),round(pivot[1]-dy*factor))
 frame=Image.new('RGBA',canvas);frame.paste(sprite,place)
 return frame,{'sourceBounds':list(b),'sourceAnchor':list(anchor),'uniformFactor':factor,'reducedSize':list(size),'placement':list(place)}

def quantize(frame,bank):
 a=np.array(frame).copy();rgb=a[:,:,:3].astype(np.int32);visible=a[:,:,3]>=160
 # Green variants reuse the exact purple pixel mask and five colour bands.
 search_bank=PALETTES['phantom-purple'] if bank.startswith('phantom') else PALETTES[bank]
 p=np.array(search_bank,dtype=np.int32)
 nearest=((rgb[:,:,None,:]-p[None,None,:,:])**2).sum(axis=3).argmin(axis=2)
 pal=np.array(PALETTES[bank],dtype=np.uint8)
 a[:,:,:3]=pal[nearest]
 levels={'dust':[64,64,128,128,128],'rain':[64,64,128,192,192]}.get(bank,[64,128,192,255,255])
 a[:,:,3]=np.where(visible,np.array(levels,dtype=np.uint8)[nearest],0)
 a[~visible]=0
 return Image.fromarray(a,'RGBA')

def save(name,frame,bank,pivot,role,process):
 path=D/(name+'.png');frame.save(path)
 b=frame.getbbox();assert b
 a=np.array(frame)
 colors=set(map(tuple,a[a[:,:,3]>0,:3]));assert colors<=set(PALETTES[bank])
 assert set(np.unique(a[:,:,3]))<={0,64,128,192,255}
 assert max(frame.size)<=2048
 entry={'id':name,'file':'draft/'+name+'.png','frameWidth':frame.width,'frameHeight':frame.height,'columns':1,'rows':1,'frameCount':1,'pivot':{'x':pivot[0],'y':pivot[1]},'scale':{'numerator':25,'denominator':12},'mirrorX':True,'stretch':'none','palette':'palettes/'+bank+'.png','alphaMode':'blended','blendMode':'normal','layerRole':role,'frameData':[{'frame':0,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{'contact':{'x':pivot[0],'y':pivot[1]}},'contacts':[] }],
 'source':{'classification':'new','origin':'source/support-static-generated.png; reference-edited from existing-project scene/blade/sparks/dust inputs','license':'reference-existing-project-assets; builtin-imagegen-output','process':process},'nontransparentPixels':int((a[:,:,3]>0).sum()),'alphaLevels':sorted(map(int,np.unique(a[:,:,3])))}
 if name.startswith('ground-'):entry['frameData'][0]['contacts']=[{'x':pivot[0],'y':pivot[1]}]
 entries.append(entry)

for name,source,size,pivot,anchor,max_ink,bank,role in specs:
 native,process=fit_asset(source,size,pivot,anchor,max_ink)
 save(name,quantize(native,bank),bank,pivot,role,process)
 if bank=='phantom-purple':
  green=name.replace('-purple','-green')
  save(green,quantize(native,'phantom-green'),'phantom-green',pivot,role,process)

meta={'date':'2026-10-03','status':'implemented-awaiting-review','stage':'static-composite-candidates','authorizedForCoreIntegration':False,
 'scope':'Ten independent one-frame supplementary textures only. Existing approved mechs, blade, ghosts and warning remain untouched; no animation/manifest/game-code changes.',
 'formalCamera':{'canvas':[1920,1080],'zoom':.48},'sheets':entries,
 'sourceReferences':['source/support-scene-reference.png','source/support-slash-reference.png','source/support-sparks-reference.png','source/support-dust-reference.png'],
 'paletteOrigins':{'phantom-purple':'existing rail-tether magnetic-purple five-colour bank','phantom-green':'matching five tones for existing approved green glow; static candidate','sparks':'existing25518991 gold plus sparse dark/white bands','dust':'existing133128130 dust grey plus restrained soil-tone bands','rain':'restrained cool grey-white wet-ground spray'},
 'checks':['Every sheet one static frame and no animation or gameplay timing','RGBA/hard thresholded alpha and locked five-colour banks','Uniform offline resizing only','Actual contact pivots and bounds recorded','PNG dimensions below2048','Ten separated layers, no warnings or actors baked in'],
 'limitations':['Static supplementary candidates await main composite and user visual approval','New green/gold/dust/rain tonal banks are candidates, not an update to existing approved art','No core integration authorization','No runtime/player acceptance claimed']}
(D/'support-static-assets.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'files':[e['file'] for e in entries],'metadata':'draft/support-static-assets.json','sizes':{e['id']:[e['frameWidth'],e['frameHeight']] for e in entries}},ensure_ascii=False))
