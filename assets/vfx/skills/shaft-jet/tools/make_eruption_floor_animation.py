from pathlib import Path
from collections import deque
import hashlib, json, shutil
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]

_approval_manifest=Path(__file__).resolve().parents[1]/'manifest.json'
if any(v.get('id')=='eruption-root-grate' for v in __import__('json').loads(_approval_manifest.read_text(encoding='utf-8'))['sheets']):
    raise SystemExit('Approved eruption assets are locked. Create separate candidates instead of overwriting confirmed artwork/approval records.')

D=ROOT/'draft'; S=ROOT/'source'
SIZE=(336,144); PIVOT={'x':168,'y':72}
GEN=Path('C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f/exec-5c15d131-0ccd-49c1-8920-505b037fa26c.png')
static_paths=list(D.glob('*static*.png'))
static_hashes={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in static_paths}
if not (S/'eruption-floor-vapor-generated.png').exists():shutil.copy2(GEN,S/'eruption-floor-vapor-generated.png')
if not (S/'eruption-floor-approved-reference.png').exists():shutil.copy2(D/'steam-floor-static.png',S/'eruption-floor-approved-reference.png')
NEUTRAL=list(Image.open(ROOT/'palettes/steam-neutral-heat.png').convert('RGB').getdata())
WEST=list(Image.open(ROOT/'palettes/west.png').convert('RGB').getdata())
STEAM=NEUTRAL[:9]; HEAT=NEUTRAL[9:13]
static=Image.open(S/'eruption-floor-approved-reference.png').convert('RGBA')
a=np.array(static); assert static.size==SIZE
hardware=(a[:,:,3]==255)
heat=np.zeros(hardware.shape,dtype=bool)
for color in HEAT:heat|=(a[:,:,:3]==color).all(axis=2)&(a[:,:,3]>0)
hardware|=heat
left_mask=np.zeros(hardware.shape,dtype=bool);left_mask[54:72,94:125]=True
right_mask=np.zeros(hardware.shape,dtype=bool);right_mask[54:72,210:244]=True
left_mask&=hardware;right_mask&=hardware
base_mask=hardware&~left_mask&~right_mask

def select(mask):
    pixels=a.copy();pixels[~mask]=0
    return Image.fromarray(pixels,'RGBA')

left=select(left_mask);right=select(right_mask);base=select(base_mask)
left.save(S/'eruption-floor-grate-left.png')
right.save(S/'eruption-floor-grate-right.png')
base.save(S/'eruption-floor-grate-base.png')

def rot_sprite(sprite,angle,centre):
    if angle==0:return sprite.copy()
    large=sprite.resize((SIZE[0]*8,SIZE[1]*8),Image.Resampling.NEAREST)
    rotated=large.rotate(angle,resample=Image.Resampling.NEAREST,expand=False,center=(centre[0]*8,centre[1]*8))
    return rotated.resize(SIZE,Image.Resampling.NEAREST)

# Existing leaf pixels rotate around fixed floor hinges. The asymmetric authored
# leaves keep their original dimensions; no art lines or shapes are drawn.
angles=[-150,-100,-40,0,-10,-45,-100,-150]
grates=[]
for angle in angles:
    frame=base.copy()
    frame.alpha_composite(rot_sprite(left,angle,(123,72)))
    frame.alpha_composite(rot_sprite(right,-angle,(212,72)))
    grates.append(frame)

# The reference-edited loop has2x4 equal cells. The generator has a shared
# registration displacement on its later rows; correct whole rows together.
# Every cell then uses exactly the same crop, reduction and half placement.
raw=Image.open(S/'eruption-floor-vapor-generated.png').convert('RGBA')
assert raw.size==(1355,1161),raw.size
row_offsets=[0,4,22,33]
vapors=[]
for index in range(8):
    col,row=index%2,index//2
    box=(round(col*raw.width/2),round(row*raw.height/4),round((col+1)*raw.width/2),round((row+1)*raw.height/4))
    normalized=Image.new('RGBA',(678,330))
    normalized.paste(raw.crop(box),(0,row_offsets[row]))
    reduced=normalized.resize((280,136),Image.Resampling.NEAREST)
    placed=Image.new('RGBA',SIZE)
    placed.paste(reduced.crop((0,0,140,136)),(1,-11))
    placed.paste(reduced.crop((140,0,280,136)),(195,-11))
    p=np.array(placed);rgb=p[:,:,:3].astype(np.int32)
    valid=(p[:,:,3]>=160)&(rgb[:,:,2]-rgb[:,:,0]<25)&(rgb[:,:,1]-rgb[:,:,0]<25)
    pal=np.array(STEAM,dtype=np.int32)
    idx=((rgb[:,:,None,:]-pal[None,None,:,:])**2).sum(axis=3).argmin(axis=2)
    q=np.zeros_like(p)
    q[:,:,:3]=pal[idx].astype(np.uint8)
    q[:,:,3]=np.where(valid,np.array([64,64,64,128,128,128,192,192,192],dtype=np.uint8)[idx],0)
    q[~valid]=0
    # Remove only leftover generated baseline contamination from the required
    # aperture; this is pixel cleanup of a functional transparent cutout.
    q[70:75,125:210]=0
    q[:,153:183]=0
    vapors.append(Image.fromarray(q,'RGBA'))

allowed=set(NEUTRAL+WEST)

def export(frames,name):
    atlas=Image.new('RGBA',(1344,288))
    data=[]
    for i,frame in enumerate(frames):
        atlas.paste(frame,((i%4)*336,(i//4)*144))
        b=frame.getbbox();assert b
        data.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'pivot':PIVOT,'sockets':{'flowCenter':PIVOT},'contacts':[]})
        arr=np.array(frame)
        assert set(map(tuple,arr[arr[:,:,3]>0,:3]))<=allowed
        assert set(np.unique(arr[:,:,3]))<={0,64,128,192,255}
        assert not arr[:,153:183,3].any(),(name,i,'central30px flow passage')
        if name=='eruption-floor-vapor-loop':
            assert not arr[72,125:210,3].any()
            assert int(arr[:,:,3].max())<=192
    atlas.save(D/(name+'.png'))
    return {'id':name,'file':'draft/'+name+'.png','columns':4,'rows':2,'frameSize':list(SIZE),'frameCount':8,'pivot':PIVOT,'frameData':data,
            'alpha':sorted(map(int,np.unique(np.array(atlas)[:,:,3])))}

parts=[export(grates,'eruption-floor-grate'),export(vapors,'eruption-floor-vapor-loop')]
assert np.array_equal(np.array(grates[0]),np.array(grates[7])),'close returns to identical closed pixels'
assert len({hashlib.sha256(f.tobytes()).hexdigest() for f in vapors})==8
assert all(hashlib.sha256(Path(p).read_bytes()).hexdigest()==h for p,h in static_hashes.items())
meta={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,
 'scope':'Only newly animated floor grate and above/below lateral steam siblings. Approved static PNG hashes unchanged; no game code or manifest changes.',
 'scale':{'numerator':25,'denominator':12},'nativeFrame':list(SIZE),'pivot':PIVOT,'parts':parts,
 'animations':[
  {'id':'floor-grate-open','sheet':'eruption-floor-grate','frames':[0,1,2,3],'durationsMs':[20,20,20,20],'loop':False,'holdLastFrame':True},
  {'id':'floor-grate-hold','sheet':'eruption-floor-grate','frames':[3],'durationsMs':[80],'loop':True},
  {'id':'floor-grate-close','sheet':'eruption-floor-grate','frames':[4,5,6,7],'durationsMs':[40,40,40,40],'loop':False,'holdLastFrame':True},
  {'id':'floor-vapor-loop','sheet':'eruption-floor-vapor-loop','frames':list(range(8)),'durationsMs':[80]*8,'loop':True}],
 'stateInterface':{'key':['castId','columnId','floorWorldY'],
  'trigger':'For upward front motion, previousFrontY>floorWorldY and currentFrontY<=floorWorldY. Trigger once for this key; do not predict using a separate rise timer.',
  'open':'On real front crossing, play grate-open for80ms and begin vapor-loop. Hold grate frame3 after80ms.',
  'sustain':'Keep open grate frame3 and vapor-loop until the real sustain phase ends; loop phase uses the battle clock.',
  'fade':'Use actual400ms decay. Vapor opacity follows remaining pressure. Begin grate-close in the final160ms, at decayAgeMs240; clear on actual end.',
  'cancel':'Clear immediately on cancel; do not let leaf or steam animation continue.',
  'pause':'All local animation ages derive from the same paused battle clock.'},
 'corePassage':{'continuousTransparentX':[153,183],'floorTransparentX':[125,210],'floorRowY':72,'note':'85px open crossing applies to open state and vapor; returning leaves during decay are outside continuous30px core passage.'},
 'sources':{'grate':{'classification':'modified','reference':'source/eruption-floor-approved-reference.png','method':'Colour layer extraction and fixed-hinge8x pixel rotation/downsample; no new drawn art pixels','anglesLeftDeg':angles,'anglesRightDeg':[-a for a in angles],'hinges':[{'x':123,'y':72},{'x':212,'y':72}]},
  'vapor':{'classification':'new','reference':'source/eruption-floor-approved-reference.png','generated':'source/eruption-floor-vapor-generated.png','method':'Builtin reference edit into eight boiling steam poses; shared row registration and uniform reduction, neutral palette/discrete alpha cleanup','sourceRowOffsets':row_offsets}},
 'performance':{'particleEmitters':0,'drawLayersPerFloor':2,'grateFrameDurationMs':[20,20,20,20,40,40,40,40],'vaporLoopMs':640},
 'checks':['Both1344x288 sheets below2048','All eight vapor frames distinct','Frame0 and frame7 grate identical','336x144 frame/pivot fixed','Only approved neutral heat and west palette colours','Continuous30px clear core in every frame','Vapor85px floor aperture and alpha<=192','Approved static PNG hashes unchanged'],
 'staticHashes':static_hashes}
(D/'eruption-floor-animation.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'parts':[{k:v for k,v in p.items() if k!='frameData'} for p in parts],'meta':'draft/eruption-floor-animation.json','staticUnchanged':True},ensure_ascii=False))
