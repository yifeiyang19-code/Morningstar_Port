"""Animate approved root raster pixels; no new geometric artwork is drawn."""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]

_approval_manifest=Path(__file__).resolve().parents[1]/'manifest.json'
if any(v.get('id')=='eruption-root-grate' for v in __import__('json').loads(_approval_manifest.read_text(encoding='utf-8'))['sheets']):
    raise SystemExit('Approved eruption assets are locked. Create separate candidates instead of overwriting confirmed artwork/approval records.')

DRAFT=ROOT/'draft'
SIZE=(336,144)
PIVOT=(168,120)
LEVELS=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)


def rot_sprite(image,angle,pivot):
    enlarged=image.resize((SIZE[0]*8,SIZE[1]*8),Image.Resampling.NEAREST)
    turned=enlarged.rotate(angle,resample=Image.Resampling.NEAREST,
                            center=(pivot[0]*8,pivot[1]*8),expand=False)
    return turned.resize(SIZE,Image.Resampling.NEAREST)


def bounds_object(image):
    b=image.getbbox()
    return {'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0}


def main():
    protected={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in DRAFT.glob('steam-*-static*.png')}
    static_path=DRAFT/'steam-root-static.png'
    static=np.array(Image.open(static_path).convert('RGBA'))
    # Recover the approved source's exact steel selector; no inferred new shapes.
    generated=Image.open(ROOT/'source/steam-root-generated.png').convert('RGBA')
    ratio=336/generated.width
    raw_canvas=Image.new('RGBA',SIZE)
    raw_canvas.paste(generated.resize((336,round(generated.height*ratio)),Image.Resampling.NEAREST),(0,-10))
    raw=np.array(raw_canvas)
    rgb=raw[:,:,:3].astype(np.int16)
    y,x=np.indices((144,336))
    lum=.2126*rgb[:,:,0]+.7152*rgb[:,:,1]+.0722*rgb[:,:,2]
    steel=(rgb[:,:,2]>rgb[:,:,0]+15)&(rgb[:,:,1]>rgb[:,:,0]+4)&(lum<155)&(y>=88)&(x>=105)&(x<=231)&(static[:,:,3]>0)
    metal=np.zeros_like(static);metal[steel]=static[steel]
    vapor=static.copy();vapor[steel]=0
    # Two authored leaves rotate around fixed hinges; the hardware base stays still.
    left_pixels=steel&(y<116)&(x<168)
    right_pixels=steel&(y<116)&(x>=168)
    left=np.zeros_like(static);left[left_pixels]=static[left_pixels]
    right=np.zeros_like(static);right[right_pixels]=static[right_pixels]
    base=metal.copy();base[left_pixels|right_pixels]=0
    left_pivot=(137,118);right_pivot=(199,118)
    opening_angles=[-135,-118,-96,-70,-44,-22,-8,0]
    closing_angles=[0,-8,-22,-44,-70,-96,-118,-135]
    # Clear closed metal comes from the existing native grate, never a new drawn shape.
    cold=np.array(Image.open(ROOT/'pressure-base-grate.png').convert('RGBA').crop((0,0,96,24)))
    west=np.array(Image.open(ROOT/'palettes/west.png').convert('RGB').get_flattened_data(),dtype=np.int16)
    warm=(cold[:,:,0].astype(np.int16)>cold[:,:,2].astype(np.int16)+12)&(cold[:,:,0]>170)&(cold[:,:,3]>0)
    for cy,cx in zip(*np.where(warm)):
        old=cold[cy,cx,:3].astype(float)
        value=.2126*old[0]+.7152*old[1]+.0722*old[2]
        target=np.array([30+.22*value,42+.26*value,58+.28*value])
        selected=np.argmin(((west-target)**2).sum(axis=1))
        cold[cy,cx,:3]=west[selected]
    closed=Image.fromarray(base)
    cold_cover=Image.new('RGBA',SIZE)
    cold_cover.paste(Image.fromarray(cold),(120,108))
    closed=Image.alpha_composite(closed,cold_cover)
    palette=np.unique(np.concatenate([np.array(Image.open(ROOT/'palettes/west.png').convert('RGB')).reshape(-1,3),np.array(Image.open(ROOT/'palettes/steam-neutral-heat.png').convert('RGB')).reshape(-1,3)]),axis=0).astype(np.int32)
    allowed={tuple(c) for c in palette}
    def quantized(image):
        a=np.array(image).copy()
        visible=a[:,:,3]>0
        colors,inverse=np.unique(a[visible,:3],axis=0,return_inverse=True)
        picked=palette[((colors.astype(np.int32)[:,None,:]-palette[None,:,:])**2).sum(axis=2).argmin(axis=1)]
        a[visible,:3]=picked[inverse].astype(np.uint8)
        a[:,:,3]=LEVELS[np.abs(a[:,:,3].astype(np.int16)[...,None]-LEVELS).argmin(axis=-1)].astype(np.uint8)
        a[a[:,:,3]==0]=0
        assert {tuple(c) for c in np.unique(a[a[:,:,3]>0,:3],axis=0)}.issubset(allowed)
        assert set(np.unique(a[:,:,3])).issubset(set(LEVELS))
        return Image.fromarray(a)
    grate_sheet=Image.new('RGBA',(1344,576))
    grate_frames=[]
    for f,angle in enumerate(opening_angles+closing_angles):
        state=Image.fromarray(base)
        state=Image.alpha_composite(state,rot_sprite(Image.fromarray(left),angle,left_pivot))
        state=Image.alpha_composite(state,rot_sprite(Image.fromarray(right),-angle,right_pivot))
        if f in (0,15):state=closed.copy()
        prior=np.array(state)
        state=quantized(state)
        if f==7:assert np.array_equal(np.array(state),prior)
        grate_sheet.paste(state,((f%4)*336,(f//4)*144))
        grate_frames.append({'frame':f,'bounds':bounds_object(state),'leftAngleDeg':angle,'rightAngleDeg':-angle})
    grate_sheet.save(DRAFT/'eruption-root-grate.png')
    # Source bitmap features advect through the unchanged fog footprint.
    # Ground mist drifts left/right; central vapor moves upward. No stretching.
    vapor_sheet=Image.new('RGBA',(1344,288))
    vapor_frames=[]
    outer=Image.open(DRAFT/'steam-column-static-outer.png').convert('RGBA')
    core=Image.open(DRAFT/'steam-column-static-core.png').convert('RGBA')
    periodic=np.array(Image.alpha_composite(outer,core))
    assert periodic.shape==(384,120,4)
    assert np.array_equal(periodic[0],periodic[-1])
    allowed_colors={tuple(c) for c in np.unique(static[static[:,:,3]>0,:3],axis=0)}
    allowed_colors|={tuple(c) for c in np.unique(periodic[periodic[:,:,3]>0,:3],axis=0)}
    for f in range(8):
        frame=vapor.copy()
        for start,end,sign in ((0,112,-1),(224,336,1)):
            patch=vapor[:,start:end].copy()
            flowed=np.roll(patch,sign*14*f,axis=1)
            local_y,local_x=np.indices(patch.shape[:2])
            if sign<0:mix=np.minimum(1,(111-local_x)/24)
            else:mix=np.minimum(1,local_x/24)
            choose=((local_x*3+local_y*5)%16)<mix*16
            existing=(patch[:,:,3]>0)&(flowed[:,:,3]>0)&choose
            section=frame[:,start:end]
            section[existing,:3]=flowed[existing,:3]
            # Retain the original fog outline and maximum coverage.
            section[existing,3]=np.minimum(patch[existing,3],flowed[existing,3])
        patch=vapor[:96,112:224].copy()
        flowed=periodic[(np.arange(96)+48*f)%384,4:116].copy()
        local_y,local_x=np.indices(patch.shape[:2])
        mix=np.minimum(1,(95-local_y)/24)
        choose=((local_x*3+local_y*5)%16)<mix*16
        existing=(patch[:,:,3]>0)&(flowed[:,:,3]>0)&choose
        central=frame[:96,112:224]
        central[existing,:3]=flowed[existing,:3]
        # The real outlet stays brightest and fixed; it is never shifted with vapor.
        for row in range(24):
            cap=64 if row<8 else 128 if row<16 else 160
            frame[row,:,3]=np.minimum(frame[row,:,3],cap)
        frame[frame[:,:,3]==0]=0
        assert not np.any((frame[:,:,3]>0)&steel)
        colors={tuple(c) for c in np.unique(frame[frame[:,:,3]>0,:3],axis=0)}
        assert colors.issubset(allowed_colors)
        assert set(np.unique(frame[:,:,3])).issubset(set(LEVELS))
        assert np.array_equal(frame[111:123,154:182],vapor[111:123,154:182])
        im=Image.fromarray(frame)
        vapor_sheet.paste(im,((f%4)*336,(f//4)*144))
        vapor_frames.append({'frame':f,'bounds':bounds_object(im),'upwardSourceOffset':48*f,
                             'leftSourceOffset':-14*f,'rightSourceOffset':14*f})
    vapor_sheet.save(DRAFT/'eruption-root-vapor-loop.png')
    assert protected=={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in DRAFT.glob('steam-*-static*.png')}
    info={'status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'scope':'root and grate animation preview','date':'2026-10-03',
          'sourceClassification':'modified','source':['draft/steam-root-static.png','draft/steam-column-static-outer.png','draft/steam-column-static-core.png','pressure-base-grate.png frame0'],
          'frameSize':[336,144],'pivot':[168,120],'scale':{'numerator':25,'denominator':12},
          'grate':{'file':'draft/eruption-root-grate.png','columns':4,'rows':4,'frameCount':16,
                   'openFrames':list(range(8)),'openDurationsMs':[10,10,10,10,10,10,15,15],
                   'holdFrame':7,'closedSource':'pressure-base-grate.png frame0; hot pixels remapped to existing cold west colors','closeFrames':list(range(8,16)),'closeDurationsMs':[50]*8,
                   'leftHinge':list(left_pivot),'rightHinge':list(right_pivot),
                   'rotation':'8x nearest enlargement, pixel rotation, nearest reduction; source palette retained',
                   'frames':grate_frames},
          'vapor':{'file':'draft/eruption-root-vapor-loop.png','columns':4,'rows':2,'frameCount':8,
                   'durationsMs':[80]*8,'loop':True,'containsMetal':False,
                   'upperTransitionRows':24,'upperAlphaCaps':[64,128,160],
                   'leftOutwardStep':14,'rightOutwardStep':14,'upwardStep':48,
                   'cycleDisplacement':{'sidePx':112,'upwardPx':384},'frames':vapor_frames},
          'integration':'Metal fixed at real floor; clip/fade only vapor by actual frontY and exposure. Open90ms / hold actual phase / close400ms. Cancel clears immediately.',
          'checks':{'staticHashesUnchanged':True,'vaporMetalOverlapPixels':0,'paletteLocked':True,
                    'rootMouthPositionAndBrightnessFixed':True},
          'staticSourceSha256':protected[static_path.name]}
    (DRAFT/'eruption-root-animation.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'grateSize':grate_sheet.size,'vaporSize':vapor_sheet.size,
                      'staticHashesUnchanged':True,'vaporMetalOverlapPixels':0,
                      'hinges':[left_pivot,right_pivot],'metadata':'draft/eruption-root-animation.json'},ensure_ascii=False))


if __name__=='__main__':main()
