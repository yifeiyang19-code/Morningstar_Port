"""Static review of one transient nozzle; raster compositing only."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np,json,hashlib
R=Path(__file__).resolve().parents[1];D=R/'draft'
if (D/'generated-nozzle-preview.json').exists() and json.loads((D/'generated-nozzle-preview.json').read_text(encoding='utf-8')).get('status')=='user-approved':
 raise SystemExit('Approved nozzle composite is locked; prepare a separate candidate.')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
locked=[R/'manifest.json',*R.glob('pressure-*.png'),*R.glob('eruption-*.png')]
locked_sha={str(p):sha(p) for p in locked}
nozzle=Image.open(D/'generated-nozzle-static.png').convert('RGBA')
assert nozzle.size==(96,48)
bg=Image.open(D/'existing-scene-background.png').convert('RGBA')
assert bg.size==(1920,1080)
root_vapor=Image.open(R/'eruption-root-vapor-loop.png').convert('RGBA').crop((0,0,336,144))
nozzle_layer=Image.new('RGBA',(336,144));nozzle_layer.alpha_composite(nozzle,(168-48,120-32))
# The nozzle and the accepted root vapor are one registered assembly.
new_root=Image.alpha_composite(nozzle_layer,root_vapor)
# Joining two semitransparent textures introduces blend colours. Re-quantize
# this new assembly only; neither accepted input file is altered.
bank=np.concatenate([np.array(Image.open(R/('palettes/'+n+'.png')).convert('RGB')).reshape(-1,3) for n in ['west','steam-neutral-heat']])
a=np.array(new_root)
u,inv=np.unique(a[:,:,:3].reshape(-1,3),axis=0,return_inverse=True)
di=((u[:,None,:].astype(np.int32)-bank[None,:,:].astype(np.int32))**2).sum(2)
a[:,:,:3]=bank[di.argmin(1)][inv].reshape(a.shape[:2]+(3,))
alpha_bank=np.array([0,32,64,96,128,160,192,224,240,255])
a[:,:,3]=alpha_bank[np.abs(a[:,:,3,None].astype(np.int16)-alpha_bank).argmin(2)]
a[a[:,:,3]==0]=0
new_root=Image.fromarray(a)
new_root.save(D/'generated-nozzle-root-static.png')
# High temperature and steel colours use the same approved bank.
pal=np.array(Image.open(R/'palettes/west.png').convert('RGB')).reshape(-1,3)
neutral=np.array(Image.open(R/'palettes/steam-neutral-heat.png').convert('RGB')).reshape(-1,3)
cool=np.array(nozzle)
original_rgb=cool[:,:,:3].astype(float)
value=original_rgb@np.array([.2126,.7152,.0722])
# Cooling maps the original visible material pixels to existing subdued metal shades.
western_luma=pal.astype(float)@np.array([.2126,.7152,.0722])
subdued=pal[(western_luma>=20)&(western_luma<=85)]
assert len(subdued)>0
q=original_rgb*.28
diff=((q[:,:,None,:]-subdued[None,None,:,:])**2).sum(3)
cool[:,:,:3]=subdued[diff.argmin(2)]
cool[:,:,3]=np.array([0,32,64,96,128,160,192,224,240,255])[np.abs(cool[:,:,3,None]*.52-np.array([0,32,64,96,128,160,192,224,240,255])).argmin(2)]
cool[cool[:,:,3]==0]=0
cooled=Image.fromarray(cool);cooled.save(D/'generated-nozzle-cool-static.png')
# Warning is visibly less hot than eruption: reuse the same aperture pixels.
warm=np.array(nozzle)
wrgb=warm[:,:,:3].astype(float)
wluma=wrgb@np.array([.2126,.7152,.0722])
heat_mask=(warm[:,:,3]>0)&((wrgb[:,:,0]>wrgb[:,:,1]*1.22)|(wluma>150))
warning_bank=np.array([[90,34,23],[135,58,39],[198,103,42],[222,147,72]],dtype=np.uint8)
wi=np.digitize(wluma,[80,140,205])
warm[heat_mask,:3]=warning_bank[wi[heat_mask]]
warm[:,:,3]=np.array([0,32,64,96,128,160,192,224,240,255])[np.abs(warm[:,:,3,None]*.74-np.array([0,32,64,96,128,160,192,224,240,255])).argmin(2)]
warm[warm[:,:,3]==0]=0
warning=Image.fromarray(warm);warning.save(D/'generated-nozzle-warning-static.png')
warning_layer=Image.new('RGBA',(336,144));warning_layer.alpha_composite(warning,(120,88))
outer=np.array(Image.open(D/'steam-column-static-outer.png').convert('RGBA'))
core=np.array(Image.open(D/'steam-column-static-core.png').convert('RGBA'))
head=Image.open(D/'steam-head-static.png').convert('RGBA')
# Above the first floor the approved vapor layer remains; no second nozzle/grid.
floor_vapor=Image.open(R/'eruption-floor-vapor-loop.png').convert('RGBA').crop((0,0,336,144))
cx,top,bottom,cross=1162,385,925,565
head_y=top-6;body_y=head_y+96
rows=np.arange(bottom-body_y)%384
art=Image.new('RGBA',bg.size)
art.alpha_composite(Image.fromarray(outer[rows]),(cx-60,body_y))
art.alpha_composite(Image.fromarray(core[rows]),(cx-60,body_y))
art.alpha_composite(head,(cx-90,head_y))
art.alpha_composite(new_root,(cx-168,bottom-120))
art.alpha_composite(floor_vapor,(cx-168,cross-72))
full=Image.alpha_composite(bg,art)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',17)
title=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',24)
draw=ImageDraw.Draw(full)
draw.text((52,610),'临时喷口：只在起始楼板生成一处',font=title,fill=(238,242,249))
draw.text((52,642),'以下为1:1素材关键状态对照；喷后冷却1–2秒，最终恢复原地板',font=small,fill=(215,225,236))
# Each lifecycle excerpt shares the same actual source floor pixels and native size.
base=bg.crop((cx-168,bottom-120,cx+168,bottom+24))
stages=[]
for label,name,offset,im in [
 ('预警：红热口临时生成','warning',(70,695),warning_layer),
 ('喷发：口与根部一体','eruption',(470,695),new_root),
 ('衰减后：冷却变暗','cooling',(70,900),None),
 ('1–2秒后：喷口消失','absent',(470,900),None)]:
 shot=base.copy()
 if name=='cooling':
  cold_layer=Image.new('RGBA',(336,144));cold_layer.alpha_composite(cooled,(120,88));shot.alpha_composite(cold_layer)
 elif im is not None:shot.alpha_composite(im)
 if name=='absent':assert np.array_equal(np.array(shot),np.array(base))
 full.alpha_composite(shot,offset)
 draw=ImageDraw.Draw(full);draw.text((offset[0],offset[1]-25),label,font=font,fill=(234,240,247))
 stages.append({'phase':name,'position':list(offset),'size':[336,144],'floorPivot':[offset[0]+168,offset[1]+120],'nozzleCount':0 if name=='absent' else 1})
# Captured source text is historical; new labels identify the current fixture.
draw.text((1440,177),'临时喷口静态合成 / 1920×1080 / 0.48',font=font,fill=(240,244,250))
draw.text((1440,207),'上层：穿层侧汽，无新增喷口',font=small,fill=(220,228,238))
full.convert('RGB').save(D/'generated-nozzle-composite.png')
a=np.array(full.convert('RGB')).astype(float)
Image.fromarray(np.round(a@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(D/'generated-nozzle-gray.png')
assert all(sha(p)==v for p,v in locked_sha.items())
meta={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'reviewImage':'draft/generated-nozzle-composite.png','grayImage':'draft/generated-nozzle-gray.png','stage':'static-first','canvas':[1920,1080],'combatZoom':.48,'scale':{'numerator':25,'denominator':12},'nozzleRule':'One temporary VFX nozzle at each column starting floor only; no map grate or upper-floor source nozzle','startingFloorPivot':[cx,bottom],'upperFloorPivot':[cx,cross],'mainColumnNozzleCount':1,'upperFloorNozzleCount':0,'nozzleCell':[96,48],'nozzlePivot':[48,32],'nominalColumnWidthWorld':180,'netNozzleWidthCanvasPx':86,'netNozzleWidthWorld':86*25/12,'rootCell':[336,144],'rootPivot':[168,120],'coolingAfterFadeMs':[1000,2000],'collisionOrDamageModified':False,'actualClocks':'Core supplies all real phases and floor positions; this is a key-state material board, not a runtime timing implementation','source':{'backgroundSha256':sha(D/'existing-scene-background.png'),'acceptedSteamBodyUnchanged':True,'newNozzle':'reference-edited single-frame molten floor opening; see generated-nozzle-static.json','assembly':'Nozzle first, accepted root vapor second; upper floor only accepted vapor texture, no nozzle layer'},'parts':[{'file':'draft/generated-nozzle-warning-static.png','classification':'modified','frames':1,'pivot':[48,32]},{'file':'draft/generated-nozzle-static.png','classification':'new','frames':1,'pivot':[48,32]},{'file':'draft/generated-nozzle-root-static.png','classification':'modified','frames':1,'pivot':[168,120]},{'file':'draft/generated-nozzle-cool-static.png','classification':'modified','frames':1,'pivot':[48,32]}],'lifecycleKeyStates':stages,'existingApprovedManifestAndRuntimePngUnchanged':True,'sheetsMaxDimension':336,'particleEmitters':0,'missing':['User static nozzle visual confirmation','Generate/heat/sustain/cool/disappear animation','New nozzle formal manifest and integration authorization'],'notRuntimeAcceptance':True}
(D/'generated-nozzle-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Update the single-layer provenance once this registered root assembly exists.
sm_path=D/'generated-nozzle-static.json'
sm=json.loads(sm_path.read_text(encoding='utf-8'))
def clear_pending(v):
 if isinstance(v,dict):
  for k,x in v.items():
   if k=='rootVaporCompositePending':v[k]=False
   else:clear_pending(x)
 elif isinstance(v,list):
  for x in v:clear_pending(x)
clear_pending(sm)
sm['rootComposite']='draft/generated-nozzle-root-static.png'
sm_path.write_text(json.dumps(sm,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'image':str(D/'generated-nozzle-composite.png'),'mainNozzles':1,'upperNozzles':0,'absentFloorIdentical':True,'oldRuntimeHashesUnchanged':True},ensure_ascii=False))
