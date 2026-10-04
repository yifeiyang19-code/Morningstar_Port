from pathlib import Path
from PIL import Image
import numpy as np
from collections import deque
import shutil,json

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'source'
DRAFT=ROOT/'draft'
GEN=Path(r'C:\Users\yifei\.codex\generated_images\01a0fe5a-9025-7fd1-ab06-9af9b6ba1c75\exec-b0b11f8c-4225-40a9-a9c9-02dddc9c4777.png')
COMMON=Path(r'C:\Users\yifei\Documents\Codex\Morningstar_Port-worktrees\boss-vfx\assets\vfx\common\steam')
SRC.mkdir(exist_ok=True);DRAFT.mkdir(exist_ok=True)
shutil.copyfile(GEN,SRC/'eruption-body-generated.png')
shutil.copyfile(COMMON/'steam-body.png',SRC/'eruption-body-reference.png')
shutil.copyfile(COMMON/'steam-core.png',SRC/'eruption-body-core-reference.png')
pal=np.array(Image.open(ROOT/'palettes/steam.png').convert('RGB').get_flattened_data(),dtype=np.int16)
source=Image.open(SRC/'eruption-body-generated.png').convert('RGBA')
sw,sh=source.size
assert sw%4==0 and sh%2==0 and (sw//4)*3==(sh//2)*2
cw,ch=sw//4,sh//2
body_sheet=Image.new('RGBA',(384,288))
core_sheet=Image.new('RGBA',(384,288))
records=[]
for f in range(8):
    # Shared complete cell bounds and exact uniform offline reduction, no per-frame centering.
    cell=source.crop(((f%4)*cw+16,(f//4)*ch+24,(f%4)*cw+346,(f//4)*ch+519)).resize((96,144),Image.Resampling.NEAREST)
    raw=np.array(cell,dtype=np.uint8)
    dif=raw[:,:,:3].astype(np.int32)[:,:,None,:]-pal.astype(np.int32)[None,None,:,:]
    idx=np.argmin((dif*dif).sum(axis=3),axis=2)
    rgba=np.empty_like(raw);rgba[:,:,:3]=pal[idx]
    alpha=np.array([0,64,128,192,255],dtype=np.int16)
    src_alpha=alpha[np.abs(raw[:,:,3,None].astype(np.int16)-alpha).argmin(axis=2)]
    # Discrete authored color bands retain translucent exterior; the white center remains high pressure.
    band_alpha=np.array([64,64,128,192,192,255,128],dtype=np.int16)[idx]
    rgba[:,:,3]=np.minimum(src_alpha,band_alpha).astype(np.uint8)
    rgba[rgba[:,:,3]==0]=0
    # Build a genuinely closed texture from authored source rows before any roll.
    # A 72-row center crop plus its integer-pixel vertical reflection closes both joins.
    source_band=rgba[36:108].copy()
    rgba=np.concatenate((source_band,source_band[::-1]),axis=0)
    # Source texture moves upward 18 native pixels per 80 ms; translation/crop only.
    rgba=np.roll(rgba,-18*f,axis=0)
    # Copy existing rows around the seam, no drawn geometry or interpolation.
    # At the shared boundary the identical first/last row hides a hard tile edge.
    seam=rgba[0].copy()
    rgba[-1]=seam
    core=np.zeros_like(rgba)
    # Separate the existing cyan-white central art by palette and source-pixel crop.
    bright=((rgba[:,:,:3]==pal[3]).all(axis=2)|(rgba[:,:,:3]==pal[4]).all(axis=2)|(rgba[:,:,:3]==pal[5]).all(axis=2))&(rgba[:,:,3]>0)
    bright[:,:34]=False;bright[:,62:]=False
    core[bright]=rgba[bright]
    body=rgba.copy();body[bright]=0
    body_image=Image.fromarray(body);core_image=Image.fromarray(core)
    body_sheet.paste(body_image,((f%4)*96,(f//4)*144))
    core_sheet.paste(core_image,((f%4)*96,(f//4)*144))
    merged=Image.alpha_composite(body_image,core_image)
    bb=merged.getbbox()
    visible_rows=[int((rgba[y,:,3]>0).sum()) for y in range(144)]
    core_rows=[int((core[y,:,3]>0).sum()) for y in range(144)]
    assert np.array_equal(body[0],body[-1]) and np.array_equal(core[0],core[-1])
    assert not np.any((body[:,:,3]>0)&(core[:,:,3]>0))
    assert set(tuple(c) for c in np.unique(rgba[rgba[:,:,3]>0,:3],axis=0)).issubset(set(tuple(c) for c in pal))
    assert bb and 0<=bb[0]<bb[2]<=96 and 0<=bb[1]<bb[3]<=144
    records.append({'frame':f,'bounds':bb,'visibleWidth':bb[2]-bb[0],
                    'rowWidthMinMax':[min(visible_rows),max(visible_rows)],
                    'coreWidthMinMax':[min(core_rows),max(core_rows)],
                    'alphaValues':sorted(int(x) for x in np.unique(rgba[:,:,3])),
                    'flowLeft':{'x':34,'y':72},'flowRight':{'x':62,'y':72},
                    'bodyBounds':body_image.getbbox(),'coreBounds':core_image.getbbox(),
                    'meanAdjacentRowRgbaDifference':float(np.abs(np.diff(rgba.astype(np.int16),axis=0)).mean()),
                    'maxAdjacentRowRgbaDifference':float(np.abs(np.diff(rgba.astype(np.int16),axis=0)).mean(axis=(1,2)).max()),
                    'internalRollSeamRow':(144-18*f)%144,
                    'internalRollSeamRgbaDifference':float(np.abs(rgba[(144-18*f)%144].astype(np.int16)-rgba[((144-18*f)%144-1)%144].astype(np.int16)).mean()),
                    'internalMirrorSeamRow':(72-18*f)%144,
                    'internalMirrorSeamRgbaDifference':float(np.abs(rgba[(72-18*f)%144].astype(np.int16)-rgba[((72-18*f)%144-1)%144].astype(np.int16)).mean())})
body_sheet.save(DRAFT/'eruption-body.png')
core_sheet.save(DRAFT/'eruption-core.png')
print(json.dumps({'sheetSize':[384,288],'frameSize':[96,144],'frames':8,'columns':4,'rows':2,
                  'pivot':{'x':48,'y':72},'durationsMs':[80]*8,'scale':{'numerator':25,'denominator':12},
                  'classification':'new','origin':'built-in reference edit of common/steam/steam-body.png and steam-core.png',
                  'seamRowsEqual':True,'nonOverlappingLayers':True,'framesData':records},ensure_ascii=False,indent=2))
