"""Pack reference-edited raster animation candidates; never creates artwork geometry."""
from pathlib import Path
import hashlib, json
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ALPHA = np.array([0, 64, 128, 192, 255], dtype=np.uint8)
SPECS = {
    'terrain-cut': ((192, 48), (96, 24), (313, 174), 'phantom-purple', [25,25,33,33,50,50,66,100], 'decal'),
    'hit-slash': ((96, 96), (48, 48), (248, 198), 'phantom-purple', [25,25,33,33,40,50,60,75], 'core'),
    'parry-sparks': ((120, 120), (60, 60), (447, 119), 'sparks', [20,20,30,30,40,40,50,70], 'debris'),
}

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def palette(name):
    return np.array(list(dict.fromkeys(Image.open(ROOT/'palettes'/f'{name}.png').convert('RGB').getdata())), dtype=np.uint8)

def clean(im, bank):
    a=np.array(im.convert('RGBA'))
    keep=(a[:,:,3]>=64)&(a[:,:,:3].max(axis=2)>40)
    a[:,:,3]=np.where(keep,a[:,:,3],0)
    # Discrete alpha and the existing locked regional effect palette.
    a[:,:,3]=ALPHA[np.abs(a[:,:,3,None].astype(np.int16)-ALPHA.astype(np.int16)).argmin(2)]
    d=((a[:,:,:3,None].astype(np.int32)-bank.T[None,None,:,:].astype(np.int32))**2).sum(axis=2)
    ix=d.argmin(2)
    a[:,:,:3]=bank[ix]
    a[a[:,:,3]==0]=0
    return Image.fromarray(a),ix

def component_count(im):
    a=np.array(im)[:,:,3]>=64
    seen=set(); count=0
    for y,x in zip(*np.where(a)):
        if (y,x) in seen: continue
        count+=1; stack=[(int(y),int(x))]; seen.add((y,x))
        while stack:
            cy,cx=stack.pop()
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    ny,nx=cy+dy,cx+dx
                    if 0<=ny<a.shape[0] and 0<=nx<a.shape[1] and a[ny,nx] and (ny,nx) not in seen:
                        seen.add((ny,nx)); stack.append((ny,nx))
    return count

manifest={'schemaVersion':1,'packageId':'skills.slaughter.interaction','kind':'skill','date':'2026-10-04',
 'status':'implemented-awaiting-review','deliveryStage':'animation-candidate',
 'authorization':'10/04任务授权制作；信箱001允许保持候选继续技术联调，仅核心自有分支临时预览。观感、实机动态及正式接入均待用户确认。',
 'authorizedForCoreIntegration':False,'review':{'dynamicVisualApproved':False,'runtimePreviewAuthorized':True,'authorizationScope':'temporary-core-branch-technical-preview-only','authorizationEvidence':'mail/boss-vfx-fx/in/001-reply.md第2条'},
 'candidateBuildTool':'tools/package_interactions.py','sheets':[],'animations':[],'frameData':{},'audio':[],'sources':[],
 'approvals':[]}
build=[]

def deliver(name, frames, size, pivot, bankname, durations, role, classification, origin, processing):
    sheet=Image.new('RGBA',(size[0]*4,size[1]*2))
    for i,f in enumerate(frames): sheet.paste(f,((i%4)*size[0],(i//4)*size[1]))
    out=ROOT/f'{name}.png'; sheet.save(out)
    levels=sorted(set(np.array(sheet)[:,:,3].ravel().tolist()))
    manifest['sheets'].append({'id':name,'file':out.name,'frameWidth':size[0],'frameHeight':size[1],
      'columns':4,'rows':2,'frameCount':8,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},
      'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,'alphaMode':'blended','alphaLevels':levels,
      'blendMode':'normal','layerRole':role,'stretch':'none','palette':f'palettes/{bankname}.png',
      'pngSha256':sha(out),'frameRgbaSha256':[hashlib.sha256(f.tobytes()).hexdigest() for f in frames]})
    manifest['animations'].append({'id':name,'sheet':name,'frames':list(range(8)),
      'durationsMs':durations,'loop':False,'holdLast':False,'markers':[{'name':'visual-peak','frame':2}]})
    manifest['frameData'][name]=[]
    for i,f in enumerate(frames):
        b=f.getbbox(); assert b is not None
        assert b[0]>=3 and b[1]>=3 and b[2]<=size[0]-3 and b[3]<=size[1]-3,(name,i,b)
        manifest['frameData'][name].append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},
          'sockets':{'contact':{'x':pivot[0],'y':pivot[1]}},'contacts':[]})
    assert len(set(s['frameRgbaSha256']))==8 if (s:=manifest['sheets'][-1]) else False
    manifest['sources'].append({'files':[out.name],'classification':classification,'origin':origin,
      'license':'existing-project-asset / reference-edited-project-art','changes':processing})
    build.append({'sheet':name,'classification':classification,'frameCount':8,
      'durationMs':sum(durations),'processing':processing,'maxRasterComponents':max(component_count(f) for f in frames),
      'independentParticleEmitters':0,'source':[{'file':s,'sha256':sha(ROOT/s)} for s in origin if (ROOT/s).is_file()]})

for stem,(size,pivot,anchor,bankname,durations,role) in SPECS.items():
    src=Image.open(ROOT/'source'/f'{stem}-generated.png').convert('RGBA'); w,h=src.size
    cells=[]
    for i in range(8):
        col=i%2; row=i//2
        box=(round(col*w/2),round(row*h/4),round((col+1)*w/2),round((row+1)*h/4))
        cell=src.crop(box); a=np.array(cell); keep=(a[:,:,3]>=64)&(a[:,:,:3].max(2)>40)
        a[~keep]=0; cells.append(Image.fromarray(a))
    # One global uniform downscale and one fixed anchor for all eight frames.
    ratios=[]
    for c in cells:
        x0,y0,x1,y1=c.getbbox()
        for dist,space in [(anchor[0]-x0,pivot[0]-4),(x1-anchor[0],size[0]-pivot[0]-4),
                           (anchor[1]-y0,pivot[1]-4),(y1-anchor[1],size[1]-pivot[1]-4)]:
            if dist>0: ratios.append(space/dist)
    scale=min(1.0,*ratios)
    bank=palette(bankname); frames=[]; indices=[]
    for c in cells:
        scaled=c.resize((round(c.width*scale),round(c.height*scale)),Image.Resampling.NEAREST)
        frame=Image.new('RGBA',size)
        frame.paste(scaled,(round(pivot[0]-anchor[0]*scale),round(pivot[1]-anchor[1]*scale)))
        q,ix=clean(frame,bank); frames.append(q); indices.append(ix)
    name=stem+'-purple' if bankname=='phantom-purple' else stem
    process={'tool':'image_gen.reference_edit','sourceGrid':[2,4],'fixedSourceAnchor':list(anchor),
       'uniformOfflineScale':scale,'resampling':'nearest','paletteQuantization':'existing-five-color-bank',
       'alphaQuantization':[0,64,128,192,255],'frameRecentering':False,'newGeometricDrawing':False}
    deliver(name,frames,size,pivot,bankname,durations,role,'new',
      [f'source/{stem}-generated.png',f'source/{stem}-reference.png'],process)
    if bankname=='phantom-purple':
        gbank=palette('phantom-green'); green=[]
        for f,ix in zip(frames,indices):
            a=np.array(f); a[:,:,:3]=gbank[ix]; a[a[:,:,3]==0]=0; green.append(Image.fromarray(a))
        deliver(stem+'-green',green,size,pivot,'phantom-green',durations,role,'modified',
           [name+'.png','palettes/phantom-purple.png','palettes/phantom-green.png'],
           {'changes':'Exact palette-index substitution; identical silhouette, alpha, pivot and time sequence'})

src=Image.open(ROOT/'source'/'departure-sparks.png').convert('RGBA'); frames=[]
for i in range(8):
    f=Image.new('RGBA',(96,72)); f.paste(src.crop((i*24,0,(i+1)*24,24)),(36,12)); frames.append(f)
deliver('terrain-sparks',frames,(96,72),(48,36),'sparks',[30]*8,'debris','modified',
 ['source/departure-sparks.png'],{'changes':'Approved rail departure sparks copied without RGB/alpha/scale changes; transparent padding and 4x2 repack only',
 'originalRepositoryFile':'assets/vfx/skills/rail-tether/departure-sparks.png','originalPivot':[12,24],'paddingOffset':[36,12]})
manifest['rasterBudget']={'independentParticleEmitters':0,'passTerrainSpritesPerContact':2,'hitSpritesPerEvent':1,
 'parrySpritesPerEvent':1,'recommendedMaxLiveInteractionSprites':12,
 'note':'推荐仅为核心对象预算；超限时保留命中和格挡，切痕/火星仅省略视觉。不能省略判定或改变技能事件。'}
(ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(ROOT/'source'/'processing.json').write_text(json.dumps({'date':'2026-10-04','sheets':build},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'sheets':len(manifest['sheets']),'frames':sum(s['frameCount'] for s in manifest['sheets']),'animations':len(manifest['animations']),'build':build},ensure_ascii=False,indent=2))
