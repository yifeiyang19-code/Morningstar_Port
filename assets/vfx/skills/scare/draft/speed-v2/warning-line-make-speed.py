"""Build assigned speed-v2 bitmap candidates only; no geometric artwork drawing."""
from pathlib import Path
from collections import deque
import hashlib, json, math, shutil
import numpy as np
from PIL import Image, PngImagePlugin

OUT = Path(__file__).resolve().parent
PKG = OUT.parents[1]
SKILLS = PKG.parent
SOURCE = PKG / 'source/speed'
LEVELS = np.array([0,64,128,192,255], dtype=np.float32)
DATE = '2026-10-03'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def rel(path):
    return path.relative_to(PKG).as_posix()

def snap(a):
    a = a.copy()
    a[:,:,3] = LEVELS[np.abs(a[:,:,3,None].astype(float)-LEVELS).argmin(axis=2)].astype(np.uint8)
    a[a[:,:,3] == 0] = 0
    return a

def attenuate(a, factor):
    b=a.copy()
    b[:,:,3]=np.clip(np.rint(a[:,:,3].astype(float)*factor),0,255).astype(np.uint8)
    return snap(b)

def colors(path):
    return np.unique(np.array(Image.open(path).convert('RGB')).reshape(-1,3),axis=0)

def palette_indices(a,palette):
    distances=((a[:,:,:3].astype(np.int32)[:,:,None,:]-palette.astype(np.int32)[None,None,:,:])**2).sum(axis=3)
    return distances.argmin(axis=2)

def quantize(a,palette):
    b=snap(a); b[:,:,:3]=palette[palette_indices(b,palette)]; b[b[:,:,3]==0]=0; return b

def components(mask):
    seen=np.zeros(mask.shape,dtype=bool); result=[]
    for y,x in zip(*np.nonzero(mask)):
        if seen[y,x]: continue
        q=deque([(int(y),int(x))]); seen[y,x]=True; points=[]
        while q:
            yy,xx=q.popleft(); points.append((yy,xx))
            for dy,dx in ((-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)):
                ny,nx=yy+dy,xx+dx
                if 0<=ny<mask.shape[0] and 0<=nx<mask.shape[1] and mask[ny,nx] and not seen[ny,nx]:
                    seen[ny,nx]=True; q.append((ny,nx))
        ys,xs=zip(*points); result.append((points,(min(xs),min(ys),max(xs)+1,max(ys)+1)))
    return result

def piece(a,points,box):
    x0,y0,x1,y1=box; b=np.zeros((y1-y0,x1-x0,4),dtype=np.uint8)
    for y,x in points: b[y-y0,x-x0]=a[y,x]
    return b

def advected(base,palette,tile_box,step,phase,head_start,kind):
    # Existing raster colour/alpha becomes the moving internal texture, clipped to
    # the unchanged original silhouette. A full sprite is never translated.
    x0,x1=tile_box; tile=base[:,x0:x1,:]
    copies=math.ceil(base.shape[1]/tile.shape[1])+1
    texture=np.tile(tile,(1,copies,1))
    texture=np.roll(texture,phase*step,axis=1)[:,:base.shape[1],:]
    rank=palette_indices(base,palette)
    texture_rank=palette_indices(texture,palette)
    lit=(texture[:,:,3]>0)&(texture_rank>=len(palette)-3)
    dark=(texture[:,:,3]>0)&(texture_rank<=1)
    out=base.copy()
    dynamic=rank.copy()
    dynamic[lit]=np.minimum(dynamic[lit]+1,len(palette)-1)
    dynamic[dark]=np.maximum(dynamic[dark]-1,0)
    out[:,:,:3]=palette[dynamic]
    modulation=np.where(lit,1.06,np.where(dark,.72,.88))
    out[:,:,3]=np.clip(np.rint(base[:,:,3].astype(float)*modulation),0,255).astype(np.uint8)
    # The attachment end stays in place and opaque; only source RGB may pulse.
    out[:,head_start:,:]=base[:,head_start:,:]
    return snap(out)

def flow_frames(base,palette,kind):
    if kind=='smear':
        cfg=((192,288),-12,540)
    else:
        cfg=((240,304),8,344)
    work=base.copy(); fragments=[]
    for points,box in components(base[:,:,3]>0):
        x0,y0,x1,y1=box
        if 2<=len(points)<=80 and x1<cfg[2]-24:
            fragments.append((piece(base,points,box),box,len(points)))
            for y,x in points: work[y,x]=0
    frames=[]
    jitter=(-3,-2,0,2,3,2,0,-2)
    opacity=(.75,1,.9,.7,.6,.8,1,.9)
    for phase in range(8):
        out=Image.fromarray(advected(work,palette,*cfg[:2],phase,cfg[2],kind))
        for n,(raster,box,count) in enumerate(fragments):
            x0,y0,_,_=box
            shift=jitter[(phase+n)%8]*(1+n%2)
            fragment=attenuate(raster,opacity[(phase+n)%8])
            out.alpha_composite(Image.fromarray(fragment),(x0+shift,y0))
        frames.append(quantize(np.array(out),palette))
    return frames,{'internalTextureSourceCrop':{'x':cfg[0][0],'y':0,'width':cfg[0][1]-cfg[0][0],'height':base.shape[0]},'internalTextureStepPixelsPerFrame':cfg[1],'internalTextureCyclePixels':8*abs(cfg[1]),'fixedAttachmentFromX':cfg[2],'independentOriginalRasterFragments':len(fragments),'method':'Source-raster internal colour/alpha advection inside original silhouette; source-only fragments flutter with separate opacity. No whole-frame translation, new line drawing, resampling or stretch.'}

def skid_frames(base):
    palette=np.unique(np.concatenate([colors(PKG/'palettes/room-metal.png'),colors(PKG/'palettes/friction-sparks.png')]),axis=0)
    # Separate actual warm spark pixels from the original metal scuff raster.
    warm=((base[:,:,0]>=250)&(base[:,:,1]>=180)&(base[:,:,2]<245)&(base[:,:,3]>0))
    hot=components(warm); metal=base.copy(); metal[warm]=0
    sparks=[(piece(base,p,b),b,len(p)) for p,b in hot]
    contact_curve=(.45,.75,1,.95,.75,.5,.25,0)
    mark_curve=(.30,.65,.90,1,.85,.60,.35,.15)
    frames=[]
    for phase in range(8):
        out=Image.fromarray(attenuate(metal,mark_curve[phase]))
        for n,(raster,box,count) in enumerate(sparks):
            x0,y0,x1,y1=box
            contact=x1>262 and y1>67
            if contact:
                dx=dy=0; factor=contact_curve[phase]
            else:
                dx=-round(phase*(1.1+(n%3)*.35))
                dy=round(-phase*(1.1+(n%2)*.25)+.16*phase*phase)
                factor=contact_curve[(phase+n%2)%8] if phase<6 else contact_curve[phase]
            out.alpha_composite(Image.fromarray(attenuate(raster,factor)),(x0+dx,y0+dy))
        frames.append(quantize(np.array(out),palette))
    return frames,{'sourceWarmSparkComponents':len(sparks),'contactAnchorFixed':True,'metalScuffOpacityCurve':list(mark_curve),'warmSparkOpacityCurve':list(contact_curve),'method':'Existing warm spark connected components copied along separate short backward/upward/downward trajectories; original metal scuff pulses/fades. No drawn particle geometry, whole-frame shift or scaling.'}

def bounds(a):
    y,x=np.nonzero(a[:,:,3]>0)
    return {'x':int(x.min()),'y':int(y.min()),'width':int(x.max()-x.min()+1),'height':int(y.max()-y.min()+1)} if len(x) else {'x':0,'y':0,'width':0,'height':0}

def source_record(path,classification='modified'):
    return {'file':rel(path),'sha256':digest(path),'classification':classification}

def write_sheet(id,frames,pivot,palettes,sources,animations,method,sockets,contacts=None,extra=None):
    height,width=frames[0].shape[:2]
    columns=min(len(frames),2048//width,4 if len(frames)>5 else len(frames)); rows=math.ceil(len(frames)/columns)
    sheet=Image.new('RGBA',(columns*width,rows*height))
    data=[]; hashes=[]; union=set()
    for p in palettes: union.update(tuple(c) for c in colors(p))
    alphas=set(); variants=set()
    for f,a in enumerate(frames):
        assert a.shape==(height,width,4)
        assert {tuple(c) for c in np.unique(a[a[:,:,3]>0,:3],axis=0)}.issubset(union),id+' off palette'
        alphas.update(int(v) for v in np.unique(a[:,:,3])); assert alphas.issubset({0,64,128,192,255})
        sheet.paste(Image.fromarray(a),((f%columns)*width,(f//columns)*height))
        h=hashlib.sha256(a.tobytes()).hexdigest();hashes.append(h);variants.add(h)
        data.append({'frame':f,'bounds':bounds(a),'sockets':sockets,'contacts':contacts or []})
    assert len(variants)==len(frames),id+' duplicate animation frame'
    info={'schemaVersion':1,'packageId':'skills.scare','id':id,'date':DATE,'status':'implemented-awaiting-review','reviewState':'pending','authorizedForCoreIntegration':False,'directionApproved':True,'animationVisualApprovalPending':True,'socketsPending':id not in ('warning-line-repeat','warning-line-end'),'file':rel(OUT/(id+'.png')),'frameWidth':width,'frameHeight':height,'columns':columns,'rows':rows,'frameCount':len(frames),'margin':0,'spacing':0,'pivot':{'x':pivot[0],'y':pivot[1]},'scale':{'numerator':25,'denominator':12},'mirrorX':True,'stretch':'none','alphaMode':'blended' if alphas!={0,255} else 'binary','alphaLevels':sorted(alphas),'blendMode':'normal','layerRole':'warning' if id.startswith('warning') else 'body','palette':[rel(p) for p in palettes] if len(palettes)>1 else rel(palettes[0]),'paletteSources':[source_record(p,'direct') for p in palettes],'frameData':data,'animations':animations,'source':sources,'derivation':method,'direction':'canonical right-facing; mirror bitmap and registration for left-facing','runtimeIntegrationProduced':False,'gameCodeModified':False,'formalManifestProduced':False,'frameRgbaSha256':hashes,'checks':{'allFramesUnique':True,'palettePixelsOutside':0,'alphaOutsidePolicy':[],'noAxisStretch':True,'noWholeFrameTranslation':True,'nativeSheetMaximum2048':True,'allFrameBoundsAndSockets':True}}
    if extra: info.update(extra)
    sheet.save(OUT/(id+'.png'))
    info['pngSha256']=digest(OUT/(id+'.png'))
    (OUT/(id+'.json')).write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return {'id':id,'size':list(sheet.size),'cell':[width,height],'frames':len(frames),'pivot':list(pivot),'alpha':sorted(alphas),'pngSha256':info['pngSha256'],'animations':animations}

def main():
    assert OUT==PKG/'draft/speed-v2','Output must remain in assigned speed-v2 folder'
    OUT.mkdir(parents=True,exist_ok=True); SOURCE.mkdir(parents=True,exist_ok=True)
    originals=[PKG/'draft/propulsion/dash-smear-strip.png',PKG/'draft/propulsion/directional-speed-lines.png',PKG/'layers/ground-skid-sparks.png',SKILLS/'rail-tether/lock-line-body.png',SKILLS/'rail-tether/lock-line-flash.png',SKILLS/'rail-tether/palettes/danger.png',PKG/'palettes/blue-energy.png',PKG/'palettes/friction-sparks.png',PKG/'palettes/room-metal.png']
    before={p:digest(p) for p in originals}
    copied={}
    for src,name in [(originals[3],'warning-line-magnetic-body-reference.png'),(originals[4],'warning-line-magnetic-flash-reference.png'),(originals[5],'warning-line-danger-palette.png')]:
        dst=SOURCE/name
        if dst.exists() and digest(dst)!=digest(src): raise RuntimeError('Refusing to replace changed local source '+name)
        if not dst.exists(): shutil.copyfile(src,dst)
        copied[name]=dst
    body=np.array(Image.open(copied['warning-line-magnetic-body-reference.png']).convert('RGBA'))
    white=np.array(Image.open(copied['warning-line-magnetic-flash-reference.png']).convert('RGBA'))
    danger=copied['warning-line-danger-palette.png']; blue=PKG/'palettes/blue-energy.png'
    repeat=[]; end=[]
    for phase in range(5):
        raster=body if phase<4 else white
        origin=phase*120 if phase<4 else 0
        a=Image.new('RGBA',(24,8));a.paste(Image.fromarray(raster[16:19,origin+48:origin+72]),(0,3));repeat.append(np.array(a))
        b=Image.new('RGBA',(12,8));b.paste(Image.fromarray(raster[16:19,origin+108:origin+120]),(0,3));end.append(np.array(b))
    animations=[{'id':'warning-line-loop','frames':[0,1,2,3],'durationsMs':[90,90,90,90],'loop':True,'holdLast':False},{'id':'warning-line-lock-flash','frames':[4],'durationsMs':[50],'loop':False,'holdLast':False}]
    origin={'originalPackage':'skills.rail-tether','originalFiles':['assets/vfx/skills/rail-tether/lock-line-body.png','assets/vfx/skills/rail-tether/lock-line-flash.png'],'sourceArtworkApproval':'2026-10-01 magnetic lock line approval; approval does not extend to this derived scare candidate','runtimeFilesAreLocal':True,'localCopies':[source_record(copied['warning-line-magnetic-body-reference.png'],'direct'),source_record(copied['warning-line-magnetic-flash-reference.png'],'direct')]}
    warning={'centerLineNativeThicknessPixels':3,'visualFlashMs':50,'flashTrigger':'Actual lock completion / rush activation; does not add warning delay or change launch time','placement':{'repeat':'Start at locked source with pivot0,4; repeat at25/12, crop final tile only','end':'Anchor pivot12,4 at actual locked endpoint, over terminal12 native pixels; crop when line shorter','mirroring':'Reverse tile order and mirror bitmap/pivot at same native thickness'},'timingRule':'Warning duration and progress come from real skill clock; loop/flash timing is visual only'}
    reports=[]
    reports.append(write_sheet('warning-line-repeat',repeat,(0,4),[danger],origin,animations,{'method':'Exact centre-three-row crops from each approved bitmap frame; no resampling, new line geometry or RGB drawing','originalRowRange':[16,19],'loopOriginalXRange':[48,72]}, {'start':{'x':0,'y':4},'end':{'x':24,'y':4}},extra=warning))
    end_animations=[dict(a,id=a['id'].replace('warning-line','warning-line-end')) for a in animations]
    reports.append(write_sheet('warning-line-end',end,(12,4),[danger],origin,end_animations,{'method':'Exact terminal-three-row crops from each approved bitmap frame; independent endpoint placement','originalRowRange':[16,19],'originalXRange':[108,120]}, {'target':{'x':12,'y':4}},extra=warning))
    for id,src,kind,pivot in [('dash-smear',originals[0],'smear',(576,60)),('directional-speed-lines',originals[1],'speed',(360,60))]:
        frames,method=flow_frames(np.array(Image.open(src).convert('RGBA')),colors(blue),kind)
        animations=[{'id':id+'-loop','frames':list(range(8)),'durationsMs':[40]*8,'loop':True,'holdLast':False}]
        reports.append(write_sheet(id,frames,pivot,[blue],source_record(src),animations,method,{'attachment':{'x':pivot[0],'y':pivot[1]}},extra={'lifecycle':'Attach to actual actor motion; stop new samples at actual stop/cancel. These are energy textures, not300ms machine afterimages.','socketNote':'Texture attachment registration only; actual thruster socket comes from mech metadata.'}))
    src=originals[2]; frames,method=skid_frames(np.array(Image.open(src).convert('RGBA')))
    reports.append(write_sheet('ground-skid-sparks',frames,(264,72),[PKG/'palettes/room-metal.png',PKG/'palettes/friction-sparks.png'],source_record(src),[{'id':'ground-skid-sparks-burst','frames':list(range(8)),'durationsMs':[50]*8,'loop':False,'holdLast':False}],method,{'contact':{'x':264,'y':72}},[{'x':264,'y':72}],{'trigger':'Actual foot-ground braking contact only; no hover or airborne phase may trigger this effect','lifecycle':'Single400ms visual burst; real stop does not delay player/Boss rules.'}))
    assert all(digest(p)==h for p,h in before.items()),'Original static references changed'
    print(json.dumps({'status':'CANDIDATES_PENDING_VISUAL_REVIEW','authorizedForCoreIntegration':False,'sourcesUnchanged':True,'outputFolder':str(OUT),'sheets':reports},ensure_ascii=True))

if __name__=='__main__': main()
