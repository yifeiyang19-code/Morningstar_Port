"""Animate approved bitmap materials; no code-drawn art and no static overwrite."""
from pathlib import Path
import json,hashlib,shutil
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source'

_approval_manifest=Path(__file__).resolve().parents[1]/'manifest.json'
if any(v.get('id')=='eruption-root-grate' for v in __import__('json').loads(_approval_manifest.read_text(encoding='utf-8'))['sheets']):
    raise SystemExit('Approved eruption assets are locked. Create separate candidates instead of overwriting confirmed artwork/approval records.')

locks=json.loads((D/'steam-static-preview.json').read_text())['lockedStaticHashes']
P=np.array(Image.open(R/'palettes/steam-neutral-heat.png').convert('RGB')).reshape(-1,3).astype(np.int32)
A=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)
def quant(a):
    a=a.copy();a[:,:,:3]=P[((a[:,:,:3].astype(np.int32)[:,:,None,:]-P[None,None,:,:])**2).sum(axis=3).argmin(axis=2)]
    a[:,:,3]=A[abs(a[:,:,3,None].astype(np.int16)-A).argmin(axis=2)];a[a[:,:,3]==0]=0;return a.astype(np.uint8)
def save_sheet(frames,name,cols=4):
    h,w,_=frames[0].shape;out=Image.new('RGBA',(w*cols,h*((len(frames)+cols-1)//cols)))
    bounds=[]
    for i,a in enumerate(frames):
        im=Image.fromarray(a);out.alpha_composite(im,((i%cols)*w,(i//cols)*h));b=im.getbbox();bounds.append({'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0})
    out.save(D/name);return {'file':'draft/'+name,'frameSize':[w,h],'columns':cols,'rows':out.height//h,'frames':len(frames),'bounds':bounds}
src=Path(r'C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-a3f4d655-2977-4bbb-b169-fd4c3c1aca94.png')
retained=S/'eruption-head-loop-generated.png'
if not retained.exists():shutil.copyfile(src,retained)
src=retained
raw=Image.open(src).convert('RGBA');arr=np.array(raw);arr[arr[:,:,3]<64]=0
# Equal fixed grid and one shared source crop. Never fit/recenter individual phases.
raw=Image.fromarray(arr);variants=[]
for i in range(6):
    left=round(i*raw.width/6);right=round((i+1)*raw.width/6)
    cell=raw.crop((left,380,right,666));cell=cell.resize((103,103),Image.Resampling.NEAREST)
    native=Image.new('RGBA',(180,96));native.alpha_composite(cell,(38,-4));variants.append(quant(np.array(native)))
base=np.array(Image.open(D/'steam-head-static.png').convert('RGBA'))
xs=np.arange(180)[None,:];core=((xs>=75)&(xs<105)&(base[:,:,:3].mean(axis=2)>210)&(base[:,:,3]>=192))
frames=[]
for phase,(idx,w) in enumerate(zip([0,0,1,2,3,4,5,5],[0,.32,.48,.48,.48,.48,.32,.12])):
    a=quant(np.round(base.astype(float)*(1-w)+variants[idx].astype(float)*w))
    # Preserve approved hot core and the lower join pixels; fog shifts only in the compact cap.
    a[core]=base[core]
    for y in range(72,96):
        mix=[.75,.5,.25,0][min(3,(y-72)//6)]
        a[y]=quant(np.round(a[y:y+1].astype(float)*mix+base[y:y+1].astype(float)*(1-mix)))[0]
    # Cap joins the scrolling field by discrete alpha fade, not a separate connector.
    a[80:84,:,3]=(a[80:84,:,3].astype(float)*.75).round();a[84:88,:,3]=(a[84:88,:,3].astype(float)*.5).round();a[88:92,:,3]=(a[88:92,:,3].astype(float)*.25).round();a[92:,:,3]=0
    a=quant(a);frames.append(a)
head=save_sheet(frames,'eruption-head-loop.png');head['pivot']=[90,6];head['source']='modified';head['frameMs']=70
# Native pulse variants from approved texture pixels. Low-opacity outer wisps recede;
# coordinates, widths, palette remain native: no axis resize or segment scaling.
outer=np.array(Image.open(D/'steam-column-static-outer.png').convert('RGBA'));core=np.array(Image.open(D/'steam-column-static-core.png').convert('RGBA'))
pulse=[1,.94,.86,.90,1,.96,.88,.94];out_frames=[];core_frames=[]
for level in pulse:
    o=outer.copy();edge=(o[:,:,3]<=96)
    o[:,:,3]=np.round(o[:,:,3].astype(float)*level);o[edge,3]=np.round(o[edge,3].astype(float)*max(.25,(level-.8)/.2));o=quant(o)
    c=core.copy();c[c[:,:,3]>0,3]=240 if level>=.93 else 224
    assert np.array_equal(o[0],o[-1]) and np.array_equal(c[0],c[-1])
    out_frames.append(o);core_frames.append(c)
body=save_sheet(out_frames,'eruption-outer-pulse.png');hard=save_sheet(core_frames,'eruption-core-pulse.png')
for part in (body,hard):part.update({'pivot':[60,192],'source':'modified','frameMs':70,'uvPeriodPx':384,'pulse':'8 native opacity/contour phases shared by the entire column; no axis scale'})
meta={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'head':head,'outer':body,'core':hard,'scrollCanvasPxPerSec':{'core':1550,'outer':410},'scrollWorldUnitsPerSec':{'core':1550*25/12,'outer':410*25/12},'texturePeriodPx':384,'headBodyJoin':{'headTopAtFrontMinus':6,'bodyBeginsAtHeadRow':60,'overlapRows':[60,96],'headFadeRows':[80,96],'bodyRevealRows':[60,80],'uvReference':'absolute canvasY minus source floor; add positive speed*time for upward motion'},'pulseFrameMs':70,'particleEmitters':0,'checks':['static pixel hashes unchanged','core/outer first and last rows equal each pulse frame','all UV sampling uses one continuous field per layer','no draw geometry/lines or runtime axis stretch']}
for file,sha in locks.items():assert hashlib.sha256((R/file).read_bytes()).hexdigest()==sha,file
# Native8-frame narrowing/three weakening pulses fit the authoritative400ms fade.
for name,src,widths in [('outer',outer,[101,88,92,76,72,64,52,0]),('core',core,[30,24,26,20,22,16,12,0])]:
    fadeframes=[]
    for width,k in zip(widths,[1,.45,.82,.36,.62,.24,.10,0]):
        a=src.copy();crop=(np.abs(np.arange(120)[None,:]-59.5)>=width/2).repeat(384,0);a[crop]=0
        a[:,:,3]=A[abs(a[:,:,3,None].astype(float)*k-A).argmin(2)];a[a[:,:,3]==0]=0;fadeframes.append(a)
    info=save_sheet(fadeframes,'eruption-'+name+'-fade.png');info.update({'pivot':[60,192],'source':'modified','frameMs':50,'notes':'Existing source pixels cropped narrower and stepped alpha during400ms; no axis stretch'})
    meta[name+'Fade']=info
(D/'eruption-column-animation.json').write_text(json.dumps(meta,indent=2)+'\n')
print(json.dumps({'head':head,'outer':body,'core':hard,'staticLocked':True}))
