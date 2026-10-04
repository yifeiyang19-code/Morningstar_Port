"""Make one static opened steam grate from reference-edited bitmap pixels."""
from pathlib import Path
import argparse,json,shutil
from PIL import Image
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
GENERATED=Path(r'C:\Users\yifei\.codex\generated_images\01a0fe5a-9025-7fd1-ab06-9af9b6ba1c75\exec-6def2c7b-eacc-4326-99b7-ce5b8e00647e.png')
COMMON=Path(r'C:\Users\yifei\Documents\Codex\Morningstar_Port-worktrees\boss-vfx\assets\vfx\common\steam')
ALPHA=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)


def nearest_colors(rgb,palette):
    difference=rgb[:,:,None,:].astype(np.int32)-palette[None,None,:,:].astype(np.int32)
    return np.argmin((difference*difference).sum(axis=3),axis=2)


def make(generated_path):
    source_dir=ROOT/'source';draft_dir=ROOT/'draft'
    source_dir.mkdir(exist_ok=True);draft_dir.mkdir(exist_ok=True)
    generated_path=Path(generated_path).resolve(strict=True)
    retained=source_dir/'steam-root-generated.png'
    if generated_path!=retained.resolve():shutil.copyfile(generated_path,retained)
    shutil.copyfile(ROOT/'pressure-base-grate.png',source_dir/'steam-root-grate-reference.png')
    shutil.copyfile(COMMON/'steam-base.png',source_dir/'steam-root-vapor-reference.png')
    source=Image.open(retained).convert('RGBA')
    native_width=336
    uniform_scale=native_width/source.width
    native_size=(native_width,round(source.height*uniform_scale))
    scaled=source.resize(native_size,Image.Resampling.NEAREST)
    # Register the authored white-hot outlet to the fixed floor point.
    # The entire image moves by the same integer offset; no parts are stretched.
    canvas=Image.new('RGBA',(336,144))
    shared_offset=(0,-10)
    canvas.paste(scaled,shared_offset)
    raw=np.array(canvas)
    neutral=np.array(Image.open(ROOT/'palettes/steam-neutral-heat.png').convert('RGB').get_flattened_data(),dtype=np.int16)
    metal=np.array(Image.open(ROOT/'palettes/west.png').convert('RGB').get_flattened_data(),dtype=np.int16)
    assert len(neutral)==14
    # The highest white is reserved for the real outlet; other steam uses base neutral/heat colors.
    index=nearest_colors(raw[:,:,:3],neutral[:-1])
    rgba=np.zeros_like(raw);rgba[:,:,:3]=neutral[index]
    src_alpha=ALPHA[np.abs(raw[:,:,3,None].astype(np.int16)-ALPHA).argmin(axis=2)]
    rgb=raw[:,:,:3].astype(np.int16)
    saturation=rgb.max(axis=2)-rgb.min(axis=2)
    # AI cyan/blue fringe is not part of the industrial gray-white steam palette.
    is_hot=(rgb[:,:,0]>rgb[:,:,1]+20)&(rgb[:,:,0]>rgb[:,:,2]+40)
    src_alpha[(saturation>96)&~is_hot]=0
    y,x=np.indices((144,336))
    # Preserve the authored cool blue metal surfaces around the existing grate.
    luminance=.2126*rgb[:,:,0]+.7152*rgb[:,:,1]+.0722*rgb[:,:,2]
    metal_pixels=(rgb[:,:,2]>rgb[:,:,0]+15)&(rgb[:,:,1]>rgb[:,:,0]+4)&(luminance<155)&(y>=88)&(x>=105)&(x<=231)&(src_alpha>0)
    metal_index=nearest_colors(raw[:,:,:3],metal)
    rgba[metal_pixels,:3]=metal[metal_index[metal_pixels]]
    band=np.array([64,64,96,96,128,160,192,192,192,192,160,160,160],dtype=np.int16)[index]
    alpha=np.minimum(src_alpha,band)
    # Only existing central white/heat pixels become the high-pressure core.
    core_pixels=(x>=154)&(x<182)&(index>=6)&(src_alpha>0)
    alpha[core_pixels]=np.minimum(src_alpha[core_pixels],240)
    outlet_pixels=core_pixels&(y>=111)&(y<=122)&(rgb.min(axis=2)>=235)
    rgba[outlet_pixels,:3]=neutral[13]
    alpha[outlet_pixels]=src_alpha[outlet_pixels]
    alpha[metal_pixels]=src_alpha[metal_pixels]
    # Step the source steam alpha at the upper overlap, without drawing a new edge.
    for top_y,cap in ((0,32),(1,32),(2,32),(3,64),(4,64),(5,64),(6,96),(7,96),(8,128),(9,128),(10,160),(11,160)):
        alpha[top_y]=np.minimum(alpha[top_y],cap)
    rgba[:,:,3]=alpha.astype(np.uint8);rgba[rgba[:,:,3]==0]=0
    output=Image.fromarray(rgba)
    output.save(draft_dir/'steam-root-static.png')
    visible=rgba[rgba[:,:,3]>0]
    all_colors={tuple(v) for v in np.concatenate((neutral,metal),axis=0)}
    assert {tuple(v) for v in np.unique(visible[:,:3],axis=0)}.issubset(all_colors)
    assert set(np.unique(rgba[:,:,3])).issubset(set(ALPHA))
    assert np.any(outlet_pixels)&np.any(metal_pixels)
    widths=[]
    for row in rgba:
        active=np.flatnonzero(row[:,3]>0)
        widths.append(int(active[-1]-active[0]+1) if len(active) else 0)
    print(json.dumps({'status':'static-draft-preview-only','classification':'new',
        'origin':'Built-in reference edit of approved pressure-base-grate and common steam-base; width correction and dry-mist morphology correction',
        'source':str(retained),'sourceSize':source.size,'uniformScale':uniform_scale,
        'nativeScaledSize':native_size,'sharedOffset':shared_offset,
        'file':'draft/steam-root-static.png','size':[336,144],'pivot':{'x':168,'y':120},
        'bounds':output.getbbox(),'alphaValues':[int(v) for v in np.unique(rgba[:,:,3])],
        'rowWidths':{'top0':widths[0],'top12':widths[12],'top24':widths[24],
                     'flare88':widths[88],'outlet120':widths[120]},
        'outletPeakColor':neutral[13].tolist(),'outletPeakPixels':int(np.count_nonzero(outlet_pixels)),
        'blueSteelPixels':int(np.count_nonzero(metal_pixels)),
        'openedGrateStateOnly':True,'scale':{'numerator':25,'denominator':12},
        'noAnimation':True,'existingApprovedAssetsChanged':False},ensure_ascii=False,indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('generated_path',type=Path,nargs='?',default=GENERATED)
    make(parser.parse_args().generated_path)
