"""Prepare bitmap-only pressure warning parts from reference edits.

Built-in imagegen edits the existing steam-warning / approved danger texture.
This script ONLY copies references, crops/resizes bitmaps uniformly, quantizes
RGB/alpha, mirrors a tile for seamless repetition, and pastes cropped pixels.
No drawing primitives or generated occupancy/shape arrays are used.
All outputs are pressure-graphic-*.png in this package source/ and draft/.
"""
from pathlib import Path
import argparse
import json
import shutil
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
if (ROOT / 'manifest.json').exists():
    raise RuntimeError('Approved pressure telegraph is locked; submit a new preview task before regenerating art.')
SOURCE = ROOT / 'source'
DRAFT = ROOT / 'draft'
STEAM_REFERENCE = Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-vfx/assets/vfx/common/steam/steam-warning.png')
DANGER_REFERENCE = Path('C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port/assets/vfx/skills/rail-tether/lock-line-body.png')
GENERATED_ROOT = Path('C:/Users/yifei/.codex/generated_images/01a0fa64-8dce-7790-afcd-8bbcb8a8286c')
EDGE_GENERATED = GENERATED_ROOT / 'exec-f0bfeeed-4472-4fee-b999-1add0db03548.png'
ARROW_GENERATED = GENERATED_ROOT / 'exec-f5047318-3781-46d3-b507-00f815e6250e.png'


def quantize_bitmap(image, alpha_cap=255):
    """Map existing pixels; transparent pixels never become occupied."""
    data = np.array(image.convert('RGBA'))
    rgb = data[:, :, :3].astype(np.int32)
    distances = ((rgb[:, :, None, :] - PALETTE.astype(np.int32)[None, None, :, :]) ** 2).sum(axis=-1)
    data[:, :, :3] = PALETTE[distances.argmin(axis=-1)]
    # Crisp source cutout; later alpha tiers affect existing art only.
    data[:, :, 3] = np.where(data[:, :, 3] >= 128, alpha_cap, 0)
    data[data[:, :, 3] == 0, :3] = 0
    return Image.fromarray(data, 'RGBA')


def local_source(name, original):
    destination = SOURCE / ('pressure-graphic-' + name + '.png')
    if not destination.exists():
        shutil.copy2(original, destination)
    return destination


def verify(name, image, expected, pivot, provenance):
    assert image.size == expected and image.getbbox(), name
    data = np.array(image.convert('RGBA'))
    occupied = data[:, :, 3] > 0
    colors = set(map(tuple, data[occupied, :3]))
    assert colors <= ALLOWED, name
    assert set(np.unique(data[:, :, 3])) <= {0, 64, 96, 128, 192, 255}, name
    path = DRAFT / ('pressure-graphic-' + name + '.png')
    image.save(path)
    return {'file':str(path), 'size':expected, 'frames':1, 'pivot':pivot,
            'scale':{'numerator':25,'denominator':12}, 'stretch':'none',
            'alphaLevels':list(map(int,np.unique(data[:,:,3]))),
            'colors':len(colors), 'source':provenance}


def main():
    SOURCE.mkdir(parents=True, exist_ok=True)
    DRAFT.mkdir(parents=True, exist_ok=True)
    edge_source = local_source('edge-generated', EDGE_GENERATED)
    arrow_source = local_source('arrow-generated', ARROW_GENERATED)
    steam_source = local_source('steam-reference', STEAM_REFERENCE)
    local_source('danger-reference', DANGER_REFERENCE)

    raw_edge = Image.open(edge_source).convert('RGBA')
    assert raw_edge.size == (1145,1374), 'Reference-edit crop registration changed'
    # The reference edit contains an over-wide left core. Keep its narrow inner
    # rim plus existing inward dither; crop 55x240 and uniformly shrink 5x.
    half = quantize_bitmap(raw_edge.crop((361,300,416,540)).resize((11,48),Image.Resampling.NEAREST))
    # Three discrete inward alpha bands; source dither occupancy is unchanged.
    alpha = half.getchannel('A')
    for left,right,level in [(2,5,192),(5,8,128),(8,11,64)]:
        band = alpha.crop((left,0,right,48)).point(lambda a, cap=level:min(a,cap))
        alpha.paste(band,(left,0))
    half.putalpha(alpha)
    edge = Image.new('RGBA',(12,96))
    edge.alpha_composite(half,(0,0))
    edge.alpha_composite(half.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(0,48))
    e = np.array(edge)
    assert np.array_equal(e[0],e[-1]) and not e[:,11,3].any()
    assert (e[:,0:2,3]==255).all(), 'Narrow outer rim must remain continuous'

    raw_arrow = Image.open(arrow_source).convert('RGBA')
    mask = raw_arrow.getchannel('A').point(lambda a:255 if a>=128 else 0)
    arrow_pixels = ImageOps.contain(raw_arrow.crop(mask.getbbox()),(36,20),Image.Resampling.NEAREST)
    arrow_pixels = quantize_bitmap(arrow_pixels)
    arrow = Image.new('RGBA',(48,48))
    arrow.alpha_composite(arrow_pixels,((48-arrow_pixels.width)//2,(48-arrow_pixels.height)//2))
    assert arrow.getpixel((24,35))[3]==0, 'Chevron interior must be open'

    # Direct approved-bitmap modification: copy existing small line segments,
    # leaving gaps transparent; no arrays are used to construct art.
    steam = Image.open(steam_source).convert('RGBA')
    dash_segment = quantize_bitmap(steam.crop((9,0,15,12)),128)
    dashed = Image.new('RGBA',(6,96))
    for y in (0,24,48,72):
        dashed.alpha_composite(dash_segment,(0,y))
    assert not np.array(dashed)[12:24,:,3].any()

    # Existing two-pixel bright rim, cropped then turned 90 degrees, forms a
    # left/top corner. The interior stays transparent at native line width.
    corner_line = quantize_bitmap(steam.crop((11,0,13,24)))
    corner = Image.new('RGBA',(24,24))
    corner.alpha_composite(corner_line,(0,0))
    corner.alpha_composite(corner_line.transpose(Image.Transpose.ROTATE_270),(0,0))
    assert corner.getpixel((12,12))[3]==0

    parts = [
      verify('edge-left',edge,(12,96),[0,96],
             'pressure-graphic-edge-generated.png: built-in reference edit; crop361,300,416,540; uniform5x shrink; existing dither alpha tiers; mirrored 48px half for seamless96px tile'),
      verify('arrow-up',arrow,(48,48),[24,24],
             'pressure-graphic-arrow-generated.png: built-in reference edit; alpha cutout; uniform contain36x20; centered in48x48; warning palette'),
      verify('edge-dashed',dashed,(6,96),[0,96],
             'pressure-graphic-steam-reference.png: existing approved bitmap crop9,0,15,12; twelve-pixel segments and twelve-pixel transparent gaps; alpha128'),
      verify('corner-top-left',corner,(24,24),[0,0],
             'pressure-graphic-steam-reference.png: existing approved bitmap crop11,0,13,24; exact90-degree turn and overlap; two-pixel fixed line'),
    ]
    print(json.dumps({'status':'implemented-awaiting-review','authorizedForCoreIntegration':False,
                     'parts':parts,'edgeSeamPixelsEqual':True,'rightEdgeFullyTransparent':True,
                     'mirrorPivots':{'edge-right':[12,96],'dashed-right':[6,96],'corner-top-right':[24,0]}},ensure_ascii=True))


PALETTE = np.array(Image.open(ROOT/'palettes'/'warning.png').convert('RGB')).reshape(-1,3)
ALLOWED = set(map(tuple,PALETTE))
if __name__=='__main__':
    main()
