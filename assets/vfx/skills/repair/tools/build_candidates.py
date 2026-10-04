"""Package existing raster derivatives and an explicitly offline material preview."""
from pathlib import Path
import hashlib,json
from PIL import Image,ImageOps,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
PREVIEW=ROOT.parents[3]/'artifacts'/'1010'/'repair'
DATE='2026-10-04'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def frames(name,w,h):
 im=Image.open(ROOT/'source'/name).convert('RGBA');return [im.crop((i*w,0,(i+1)*w,h)) for i in range(8)]
def bank_from(images):
 colors=[]
 for im in images:
  a=np.array(im);colors.extend(map(tuple,a[:,:,:3][a[:,:,3]>0].tolist()))
 return list(dict.fromkeys(colors))
def save_palette(name,bank):
 im=Image.new('RGB',(len(bank),1));im.putdata(bank);im.save(ROOT/'palettes'/f'{name}.png')
spark=frames('rail-departure-sparks.png',24,24);dust=frames('rail-departure-dust.png',192,96)
flash_reference=Image.open(ROOT/'source'/'rail-lock-flash-color-reference.png').convert('RGBA')
white=max(bank_from([flash_reference]),key=lambda c:.2126*c[0]+.7152*c[1]+.0722*c[2])
source_alpha=np.array(sorted(set(np.array(Image.open(ROOT/'source'/'rail-departure-sparks.png'))[:,:,3].ravel())),dtype=np.uint8)
completion=[]
for f in spark:
 # Four exact quarter-turn copies of approved spark pixels; no resampling or geometric drawing.
 out=Image.new('RGBA',(48,48))
 for tile,pos in [(f,(12,0)),(f.transpose(Image.Transpose.ROTATE_90),(0,12)),(f.transpose(Image.Transpose.ROTATE_180),(12,24)),(f.transpose(Image.Transpose.ROTATE_270),(24,12))]:out.alpha_composite(tile,pos)
 a=np.array(out);a[:,:,:3]=white
 a[:,:,3]=source_alpha[np.abs(a[:,:,3,None].astype(np.int16)-source_alpha.astype(np.int16)).argmin(2)]
 a[a[:,:,3]==0]=0;completion.append(Image.fromarray(a))
manifest={'schemaVersion':1,'packageId':'skills.repair','kind':'skill','date':DATE,'status':'implemented-awaiting-review',
 'deliveryStage':'material-animation-candidate','authorization':'002-start-next-batch permits production only; repair visuals and runtime placement await review.',
 'authorizedForCoreIntegration':False,'review':{'dynamicVisualApproved':False,'runtimePreviewAuthorized':False},
 'candidateBuildTool':'tools/build_candidates.py','sheets':[],'animations':[],'frameData':{},'audio':[],'sources':[],
 'approvals':[{'date':DATE,'scope':'Production of three repair material candidates only','status':'production-authorized'}],
 'rasterBudget':{'independentParticleEmitters':0,'recommendedWeldingSpritesPerActiveSite':1,'recommendedDustSpritesPerActiveSite':1,
  'completionSpritesPerDoneEvent':1,'recommendedMaxLiveRepairSprites':3,'note':'Visual object recommendation only; core owns the job, budget, collision and timing.'},
 'integration':{'clock':'world','source':'core','identity':['region','segmentId'],
  'events':['repair-segment-start','repair-segment-done','repair-interrupted','repair-idle','terrain-changed'],
  'snapshotFields':['state','reason','current.progress','current.elapsedMs','current.job.polygons'],
  'welding':'Sample welding-loop while core snapshot state is working; preserve world-clock pause. Waiting/rage suppresses welding.',
  'dust':'Only a core-provided real material contact may trigger dust. The offline preview trigger sequence is not a gameplay rule.',
  'completion':'Play once only after repair-segment-done; never restore terrain or invoke damage.',
  'interrupted':'Reset visual work cycle after the real interrupted event; core progress owns the restart.',
  'clear':'Remove owned VFX on idle/unavailable, retry or shutdown; do not change scheduler state.',
  'requiredPlacement':['actual weld world attachment','actual dust surface point and normal','depth and occlusion'],
  'placementKnown':False,'collisionDefined':False}}
processing=[]
def deliver(name,seq,size,pivot,palname,origin,changes):
 out=Image.new('RGBA',(size[0]*4,size[1]*2))
 for i,f in enumerate(seq):out.paste(f,((i%4)*size[0],(i//4)*size[1]))
 path=ROOT/f'{name}.png';out.save(path);save_palette(palname,bank_from(seq))
 hashes=[hashlib.sha256(f.tobytes()).hexdigest() for f in seq];assert len(set(hashes))==8
 manifest['sheets'].append({'id':name,'file':path.name,'frameWidth':size[0],'frameHeight':size[1],'columns':4,'rows':2,'frameCount':8,
  'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,
  'alphaMode':'blended','alphaLevels':sorted(np.unique(np.array(out)[:,:,3]).tolist()),'blendMode':'normal',
  'layerRole':'smoke' if name=='construction-dust' else 'core','stretch':'none','palette':f'palettes/{palname}.png',
  'pngSha256':sha(path),'frameRgbaSha256':hashes})
 manifest['frameData'][name]=[]
 for i,f in enumerate(seq):
  b=f.getchannel('A').getbbox();assert b
  manifest['frameData'][name].append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},
   'sockets':{'attachment':{'x':pivot[0],'y':pivot[1]}},'contacts':[]})
 manifest['sources'].append({'files':[path.name],'classification':'modified','origin':origin,'license':'existing-project-assets','changes':changes})
 processing.append({'sheet':name,'source':[{'file':v,'sha256':sha(ROOT/v)} for v in origin],'changes':changes,'frameCount':8,'uniqueFrames':8})
deliver('welding-sparks',spark,(24,24),(12,24),'welding-gold',['source/rail-departure-sparks.png'],
 'All eight approved rail spark RGBA frames unchanged; 4x2 repack only. Welding use remains a new material candidate.')
deliver('construction-dust',dust,(192,96),(96,80),'construction-gray',['source/rail-departure-dust.png'],
 'All eight approved rail dust RGBA frames unchanged; 4x2 repack only. Construction use remains a new material candidate.')
deliver('completion-flash',completion,(48,48),(24,24),'completion-white',['source/rail-departure-sparks.png','source/rail-lock-flash-color-reference.png'],
 {'rasterDerivation':'Four quarter-turn original spark bitmaps with fixed center; exact raster transposes, no resampling or drawn lines/shapes.','rgbMapping':'Gold maps to brightest visible existing approved flash RGB.',
 'mappedRgb':list(white),'alphaQuantization':source_alpha.tolist(),'scaleChange':False})
for name,sheet,dur,loop in [('welding-loop','welding-sparks',[30]*8,True),('welding-burst','welding-sparks',[30]*8,False),
 ('construction-dust','construction-dust',[60]*8,False),('completion-flash','completion-flash',[30]*8,False)]:
 manifest['animations'].append({'id':name,'sheet':sheet,'frames':list(range(8)),'durationsMs':dur,'loop':loop,'holdLast':False,'markers':[]})
# Static steel is a copied reference fixture, not a delivered runtime structure.
parts=json.loads((ROOT/'source'/'steel-parts-preview-reference.json').read_text(encoding='utf-8-sig'))['parts']
atlas=Image.open(ROOT/'source'/'steel-atlas-preview-reference.png').convert('RGBA')
def steel(part):
 x,y,w,h=parts[part]['rect'];return atlas.crop((x,y,x+w,y+h)).resize((round(w*.5),round(h*.5)),Image.Resampling.NEAREST)
beam,truss=steel('beam'),steel('truss');font=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',30);small=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',22)
base=Image.new('RGB',(1920,1080),(9,20,28));draw=ImageDraw.Draw(base)
draw.text((80,65),'REPAIR MATERIAL CANDIDATE // OFFLINE COMPOSITE',font=font,fill=(219,231,235))
draw.text((80,110),'1920 x 1080 | native FX pixels | 25/12 at camera 0.48 | production permission only',font=small,fill=(142,171,185))
draw.text((80,153),'No runtime placement / collision / repair timing is demonstrated.',font=small,fill=(142,171,185))
for x,label in [(155,'DOCK MATERIAL FIXTURE'),(1115,'BRIDGE MATERIAL FIXTURE')]:
 draw.text((x,295),label,font=font,fill=(196,211,219));draw.text((x,345),'Same sprites; steel is source reference only',font=small,fill=(142,171,185))
 for pos in [(x,556),(x+beam.width,556)]:base.paste(truss,pos,truss)
 for pos in [(x,485),(x+beam.width,485)]:base.paste(beam,pos,beam)
 draw.text((x,790),'Weld 24x24 / dust 192x96 / flash 48x48',font=small,fill=(196,211,219))
 draw.text((x,835),'Anchors in this sheet are illustrative.',font=small,fill=(142,171,185))
draw.text((80,975),'Preview 1800ms is a material fixture; core owns actual world-time duration and lifecycle.',font=small,fill=(142,171,185))
anchors=[(155+beam.width,485),(1115+beam.width,485)]
def put(canvas,sprite,point,pivot):canvas.alpha_composite(sprite,(round(point[0]-pivot[0]),round(point[1]-pivot[1])))
def preview_frame(t,static=False):
 im=base.convert('RGBA')
 for px,py in anchors:
  if static or t<1200:put(im,spark[2 if static else (t//30)%8],(px,py),(12,24))
  age=180 if static else t-((t-240)//480*480+240)
  if (static or 240<=t<1200) and 0<=age<480:put(im,dust[3 if static else age//60],(px,py+72),(96,80))
  if static:put(im,completion[2],(px+150,py),(24,24))
  elif 1200<=t<1440:put(im,completion[(t-1200)//30],(px,py),(24,24))
 return im.convert('RGB')
PREVIEW.mkdir(parents=True,exist_ok=True);static=preview_frame(0,True);static.save(PREVIEW/'repair-material-preview.png')
a=np.array(static).astype(np.float32);gray=np.rint(a[:,:,0]*.2126+a[:,:,1]*.7152+a[:,:,2]*.0722).astype(np.uint8)
Image.fromarray(gray).save(PREVIEW/'repair-material-gray.png')
rgb_frames=[preview_frame(t) for t in range(0,1800,30)]
probe=Image.new('RGB',(480,270*len(rgb_frames)))
for i,f in enumerate(rgb_frames):probe.paste(f.resize((480,270),Image.Resampling.NEAREST),(0,i*270))
quant=probe.quantize(colors=252,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
palette=[*white,*bank_from(spark)[0],133,128,130,219,231,235]+quant.getpalette()[:252*3]
pal=Image.new('P',(1,1));pal.putpalette(palette);indexed=[f.quantize(palette=pal,dither=Image.Dither.NONE) for f in rgb_frames]
normal=PREVIEW/'repair-material.gif';quarter=PREVIEW/'repair-material-quarter-speed.gif'
for path,mult in [(normal,1),(quarter,4)]:indexed[0].save(path,save_all=True,append_images=indexed[1:],duration=[30*mult]*len(indexed),loop=0,optimize=False,disposal=2)
def decode_gif(path):
 im=Image.open(path);seq=[];dur=[]
 for i in range(im.n_frames):im.seek(i);seq.append(np.array(im.convert('RGB')));dur.append(im.info['duration'])
 return im.size,seq,dur
ns,nf,nd=decode_gif(normal);qs,qf,qd=decode_gif(quarter)
assert ns==qs==(1920,1080) and len(nf)==len(qf)
assert all(np.array_equal(a,b) for a,b in zip(nf,qf)) and all(b==a*4 for a,b in zip(nd,qd))
assert sum(nd)==1800 and sum(qd)==7200
static.crop((anchors[0][0]-180,410,anchors[0][0]+240,695)).resize((1260,855),Image.Resampling.NEAREST).save(PREVIEW/'repair-material-closeup.png')
preview_meta={'date':DATE,'status':'implemented-awaiting-review','type':'offline-material-composite','runtimeCapture':False,
 'authorizedForCoreIntegration':False,'runtimePreviewAuthorized':False,'dynamicVisualApproved':False,'canvas':[1920,1080],
 'referenceZoom':.48,'scale':{'numerator':25,'denominator':12},'sourceCameraUsed':False,'source':processing,
 'fixture':{'durationMs':1800,'weldingEndsAtMs':1200,'dustExampleStartsAtMs':240,'completionExampleAtMs':1200,
 'note':'Illustrative phases only; actual dock/bridge work timing is owned by the core.'},
 'gif':{'normal':normal.name,'quarter':quarter.name,'frameCount':len(nf),'normalDurationsMs':nd,'quarterDurationsMs':qd,
 'normalTotalMs':sum(nd),'quarterTotalMs':sum(qd),'sameDecodedRgbPerFrame':True,'paletteColors':256,'dither':'none'},
 'staticNote':'Inspection shows weld, dust and completion side by side, not one real gameplay moment.',
 'previewSteel':{'source':'source/steel-atlas-preview-reference.png','sha256':sha(ROOT/'source'/'steel-atlas-preview-reference.png'),
 'parts':'source/steel-parts-preview-reference.json','partsSha256':sha(ROOT/'source'/'steel-parts-preview-reference.json'),
 'partsUsed':['beam','truss'],'uniformOfflineScale':.5,'runtimeAsset':False},
 'closeup':{'file':'repair-material-closeup.png','inspectionScale':3,'runtimeScaleUnchanged':True},
 'knownLimitations':['Actual weld/dust anchors, surface normals and foreground depth remain missing.',
 'No actual construction or completed collision geometry is demonstrated.','Repurposed spark readability awaits visual review.','Audio is not delivered.'],
 'files':[]}
preview_meta['files']=[{'file':v.name,'sha256':sha(v),'bytes':v.stat().st_size} for v in [normal,quarter,PREVIEW/'repair-material-preview.png',PREVIEW/'repair-material-gray.png',PREVIEW/'repair-material-closeup.png']]
(ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
origin_map={'rail-departure-sparks.png':'assets/vfx/skills/rail-tether/departure-sparks.png',
 'rail-departure-dust.png':'assets/vfx/skills/rail-tether/departure-dust.png',
 'rail-lock-flash-color-reference.png':'assets/vfx/skills/rail-tether/lock-line-flash.png',
 'rail-origin-manifest.json':'assets/vfx/skills/rail-tether/manifest.json',
 'steel-atlas-preview-reference.png':'assets/images/rework/production-study-v1/steel-atlas.png',
 'steel-parts-preview-reference.json':'assets/images/rework/production-study-v1/parts.json'}
(ROOT/'source'/'origin-chain.json').write_text(json.dumps({'date':DATE,'entries':[
 {'cache':'source/'+cache,'originalRepositoryFile':original,'sha256':sha(ROOT/'source'/cache),
  'runtimeReference':False,'use':'preview-only steel reference' if cache.startswith('steel') else 'approved existing-project reference raster/metadata'}
 for cache,original in origin_map.items()]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(ROOT/'source'/'derivation.json').write_text(json.dumps({'date':DATE,'sheets':processing},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(PREVIEW/'repair-material-preview.json').write_text(json.dumps(preview_meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
readme='''# Repair material candidates

2026-10-04: 002-start-next-batch permits production only. Status: implemented-awaiting-review. Formal integration, runtime preview permission and dynamic visual approval are all false.

Three shared dock/bridge sheets,24 frames: welding-sparks24x24/pivot12,24 (8x30ms); construction-dust192x96/pivot96,80 (8x60ms); completion-flash48x48/pivot24,24 (8x30ms). Exact25/12; stretch:none. Welding provides burst and loop; dust/completion are non-looping, holdLast:false. Particle emitters0, recommended peak3 sprites for one active site; this is a visual budget, not gameplay.

Welding/dust retain every approved rail RGBA frame unchanged, with4x2 repacking. Completion combines four exact quarter-turn copies of original spark bitmaps around a fixed center and maps gold to existing approved flash white. No lines/shapes were drawn. Source files and derivation hashes are retained; source/** uses LFS. Runtime PNG/palettes use ordinary Git. Upstream approved files are untouched.

Core events own repair start/done/interrupted/idle and terrain-changed; all sampling uses world time. Read repairSquad.snapshot for working/waiting/paused/progress, without a second timer. Only actual done triggers completion. Retry/shutdown clears owned VFX. Actual contact points, normals and depth are missing: event bounds is not a weld socket. No collision, damage, terrain restoration or crew actor is introduced. No audio delivered.

Local artifacts/1010/repair contains the PNG static/Rec.709 gray, normal GIF and0.25 GIF, and3x nearest-neighbor inspection closeup. They are offline material composites. Static shows three effects side by side, not a real gameplay instant. The1800ms illustration does not replace actual work duration. Steel is copied reference art, not delivered repair geometry. No runtime evidence or user acceptance is claimed.

Bundled Python runs tools/build_candidates.py. Writes only this package and local repair previews. Normal/quarter share decoded RGB frames and exact4x durations. Files over50MB must be reported before submission. Do not load source/tools/palettes at runtime. Visual review and exact placement remain required.
'''
(ROOT/'README.md').write_text(readme,encoding='utf-8')
print(json.dumps({'sheets':3,'frames':24,'animations':4,'gifFrames':len(nf),'normalMs':sum(nd),'quarterMs':sum(qd),'whiteRgb':white,'output':str(PREVIEW),'largestBytes':max(v.stat().st_size for v in PREVIEW.iterdir() if v.is_file())}))