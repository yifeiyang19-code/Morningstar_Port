"""Static steam material fixture. Artwork comes from reference-edited rasters."""
from pathlib import Path
from PIL import Image
import numpy as np,json,shutil,hashlib
ROOT=Path(__file__).resolve().parents[1]; D=ROOT/'draft'; S=ROOT/'source'
GEN=Path(r'C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-e1039dde-381a-46ff-b5e3-5ab4baace4d5.png')
locked_files=[ROOT/'manifest.json',*ROOT.glob('pressure-*.png'),*D.glob('pressure-*.png'),*D.glob('pressure-*.gif')]
locked={p:hashlib.sha256(p.read_bytes()).hexdigest() for p in locked_files}
if not (S/'steam-column-generated.png').exists():
    shutil.copyfile(GEN,S/'steam-column-generated.png')
P=np.array(Image.open(ROOT/'palettes/steam-neutral-heat.png').convert('RGB')).reshape(-1,3).astype(np.int32)
ALPHA=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)
raw=Image.open(S/'steam-column-generated.png').convert('RGBA'); assert raw.size==(724,2172)
master=np.array(raw.resize((180,540),Image.Resampling.NEAREST))
# Uniform 45/181 offline reduction. The source itself is one connected jet.
maxc=master[:,:,:3].max(axis=2).astype(int); minc=master[:,:,:3].min(axis=2).astype(int)
contamination=(maxc-minc>80)&(master[:,:,2].astype(int)>master[:,:,0].astype(int)+30)
master[contamination]=0
idx=((master[:,:,:3].astype(np.int32)[:,:,None,:]-P[None,None,:,:])**2).sum(axis=3).argmin(axis=2)
a=ALPHA[np.abs(master[:,:,3,None].astype(np.int16)-ALPHA).argmin(axis=2)]
master[:,:,:3]=P[idx].astype(np.uint8)
# One opacity policy across the authored head and trunk; pale hard core is isolated.
xx=np.arange(180)[None,:]; core_mask=(xx>=75)&(xx<105)&(idx>=5)&(master[:,:,3]>=160)
steam_levels=np.array([32,64,96,128,160,160,192,192,224,224,192,160,128,224],dtype=np.int16)
master[:,:,3]=np.minimum(a,steam_levels[idx]).astype(np.uint8)
master[core_mask,3]=240
# The outer vapor is neutral gray-white. Warm colors remain in core and front only.
outer_hot=(idx>=8)&~core_mask
outer_hot[0:96]=False
master[outer_hot,:3]=P[6].astype(np.uint8)
master[outer_hot,3]=np.minimum(master[outer_hot,3],160)
master[master[:,:,3]==0]=0
Image.fromarray(master).save(D/'steam-jet-static-reference.png')
head=master[:96].copy()
field=master[96:480,30:150].copy()
# Close a texture field by blending existing edge rows in five discrete bands.
# No reflection, rings, drawn lines, or independent tile pieces.
seam=field[0].copy()
for y in range(360,384):
 w=[0,64,128,192,255][min(4,(y-360)*5//24)]/255
 field[y]=np.round(field[y].astype(float)*(1-w)+seam.astype(float)*w).astype(np.uint8)
 colors=field[y,:,:3].astype(np.int32)
 nearest=((colors[:,None,:]-P[None,:,:])**2).sum(axis=2).argmin(axis=1)
 field[y,:,:3]=P[nearest].astype(np.uint8)
 field[y,:,3]=ALPHA[np.abs(field[y,:,3,None].astype(np.int16)-ALPHA).argmin(axis=1)].astype(np.uint8)
field[-1]=field[0]
field[field[:,:,3]==0]=0
white=((field[:,:,:3].astype(int).mean(axis=2)>210)&(field[:,:,3]>=192))
white[:,:45]=False;white[:,75:]=False
core=np.zeros_like(field);core[white]=field[white]
core[white,3]=240
outer=field.copy();outer[white]=0
assert np.array_equal(outer[0],outer[-1]) and np.array_equal(core[0],core[-1])
assert not np.any((outer[:,:,3]>0)&(core[:,:,3]>0))
Image.fromarray(head).save(D/'steam-head-static.png')
Image.fromarray(outer).save(D/'steam-column-static-outer.png')
Image.fromarray(core).save(D/'steam-column-static-core.png')
# Formal-camera STATIC composite, one full pixel field sampled continuously in Y.
# This is the texture scrolling layout; no independent stacked segment sprites.
bg=Image.open(D/'existing-scene-background.png').convert('RGBA')
cx,top,bottom,floor=1162,385,925,565
head_y=top-6;body_y=head_y+96
height=bottom-body_y
phase_rows=np.arange(height)%384
body_layer=Image.fromarray(outer[phase_rows]);core_layer=Image.fromarray(core[phase_rows])
art=Image.new('RGBA',bg.size);art.alpha_composite(body_layer,(cx-60,body_y));art.alpha_composite(core_layer,(cx-60,body_y));art.alpha_composite(Image.fromarray(head),(cx-90,head_y))
root=Image.open(D/'steam-root-static.png').convert('RGBA');cross=Image.open(D/'steam-floor-static.png').convert('RGBA')
assert root.size==cross.size==(336,144)
art.alpha_composite(root,(cx-168,bottom-120));art.alpha_composite(cross,(cx-168,floor-72))
still=Image.alpha_composite(bg,art).convert('RGB');still.save(D/'steam-static-composite.png')
rec709=np.round(np.array(still).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8)
Image.fromarray(rec709).save(D/'steam-static-gray.png')
for p,sha in locked.items():assert hashlib.sha256(p.read_bytes()).hexdigest()==sha,p
widths=[np.count_nonzero(row[:,3]>=224) for row in core]
meta={'date':'2026-10-02','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'deliveryStage':'Static first; animation starts only after user confirmation','formalCamera':{'canvas':[1920,1080],'zoom':.48},'scale':{'numerator':25,'denominator':12},'fixture':{'centerX':cx,'topY':top,'bottomY':bottom,'floorY':floor,'nominalColumnWidth':86,'rootFlareWidthApprox':129},'source':'Reference-edited raster art; old unedited scene PTS3.015s background. Composite is not new runtime acceptance.','parts':[{'file':'draft/steam-root-static.png','source':'new','frames':1,'pivot':[168,120]},{'file':'draft/steam-floor-static.png','source':'new','frames':1,'pivot':[168,72]},{'file':'draft/steam-head-static.png','source':'modified','frames':1,'pivot':[90,6]},{'file':'draft/steam-column-static-outer.png','source':'modified','frames':1,'pivot':[60,192]},{'file':'draft/steam-column-static-core.png','source':'modified','frames':1,'pivot':[60,192]}],'textureLayout':'One continuous384px periodic Y field per layer, no independent chunks; top/base/floor are separate assets. No mirror closure. Animation/tilePosition and whole-column pulse deferred to next approved stage.','coreWidthCanvasPx':{'min':int(min(widths)),'median':float(np.median(widths)),'max':int(max(widths))},'coreAlpha':240,'coreOuterOverlapPixels':0,'particleEmitters':0,'gameplay':'Read only; no judgment, damage, time or collision edits','checks':['1920x1080 formal canvas','same native texture rows in head/body','body outer/core repeated boundary equal','limited palette and alpha grades','approved pressure assets/manifest hashes unchanged'],'missing':['User static visual confirmation','Grate lift/hold/return animations','Fast core/slow vapor scroll and coherent whole-column pulse','Formal-camera recording and0.25slow plus three requested closeups','Runtime packaging/authorization and integration']}
for part in meta['parts']:
 im=Image.open(ROOT/part['file']).convert('RGBA');b=im.getbbox();part['frameSize']=list(im.size);part['bounds']=list(b)
(D/'steam-static-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'static':str(D/'steam-static-composite.png'),'coreWidth':meta['coreWidthCanvasPx'],'warningUnchanged':True},ensure_ascii=True))
