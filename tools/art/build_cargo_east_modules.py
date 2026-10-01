"""Cargo east asset variants from existing approved pixels only.

No line/shape drawing, no scaling, no source overwrites.
Tall bodies insert a safe body strip rather than another top/bottom frame.
"""
from pathlib import Path
import json, hashlib
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/images/rework/cargo-east-final'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = ROOT / 'assets/images/rework/cargo-lower-final'
PALETTE = ROOT / 'assets/palettes/cargo-concept.png'
pal_colors = list(Image.open(PALETTE).convert('RGB').get_flattened_data())
allowed = set(pal_colors)
palette = Image.new('P', (1, 1))
palette.putpalette([n for c in pal_colors[:256] for n in c])
modules = []
source_hashes = {}

def quantize(im):
    alpha = im.getchannel('A')
    out = im.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE).convert('RGBA')
    out.putalpha(alpha)
    return out

for color in ['blue', 'red', 'yellow', 'damaged']:
    path = SOURCE / ('crate-' + color + '.png')
    source_hashes[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    im = Image.open(path).convert('RGBA')
    assert im.height == 123
    # Keep the complete original upper and lower frame; the inserted material
    # has vertical ribs and no horizontal frame/angles, at exactly the source pitch.
    body = im.crop((0, 40, im.width, 101))
    out = Image.new('RGBA', (im.width, 184))
    out.paste(im.crop((0, 0, im.width, 70)), (0, 0))
    out.paste(body, (0, 70))
    out.paste(im.crop((0, 70, im.width, 123)), (0, 131))
    # Source palette already valid; preserve exact approved RGB values.
    if not {tuple(c) for c in np.asarray(out)[:, :, :3].reshape(-1, 3)} <= allowed:
        out = quantize(out)
    out.save(OUT / ('crate-' + color + '-tall.png'))
    assert np.array_equal(np.asarray(out)[:13], np.asarray(im)[:13])
    assert np.array_equal(np.asarray(out)[-13:], np.asarray(im)[-13:])
    rgba = np.asarray(out)
    rgb = {tuple(c) for c in rgba[:, :, :3].reshape(-1, 3)}
    assert rgb <= allowed
    modules.append(dict(
        name='crate-' + color + '-tall',
        file='crate-' + color + '-tall.png',
        pixels=list(out.size),
        source='assets/images/rework/cargo-lower-final/' + path.name,
        method='source raster copy; insert body rows 40..100 at y70; preserve original complete top/bottom 13px; no draw/resize',
        states=['damaged' if color == 'damaged' else 'intact'],
        movingParts=[],
        runtimeUse='crate height 384 world units (184 canvas pixels); framed width repetition only'
    ))

concept = 'docs/map-rework/cargo-whole/east-concept/Cargo-east-material-concept.png'
wall_crop = [260,35,417,180]
wall = Image.open(ROOT/concept).convert('RGBA').crop(wall_crop)
wall = quantize(wall)
wall.save(OUT/'east-wall.png')
assert {tuple(c) for c in np.asarray(wall)[:, :, :3].reshape(-1, 3)} <= allowed
modules.append(dict(name='east-wall', file='east-wall.png', pixels=list(wall.size),
    source=concept, crop=wall_crop, method='unobstructed approved concept crop at original pixel pitch; palette quantize only; no painting/resize',
    states=['intact'], movingParts=[]))

mapping = [
    [7250,6096,'yellow'],[7250,5920,'blue'],[7750,5888,'blue'],
    [8850,6016,'yellow'],[8850,5760,'red'],[8850,5584,'yellow'],
    [9300,5888,'yellow'],[9364,5632,'red'],[10200,5888,'red'],[10744,6016,'yellow'],
    [7450,5584,'red'],[7570,5328,'red'],[8100,5504,'blue'],[8100,5328,'yellow'],
    [10050,5584,'blue'],[10670,5584,'red'],
    [8700,5200,'yellow'],[9300,5200,'red'],[10000,5200,'yellow'],[10720,5200,'yellow'],
    [7450,4736,'yellow'],[7570,4560,'blue'],[8100,4736,'yellow'],[8100,4480,'red'],
    [8720,4816,'yellow'],[9340,4816,'red'],[10030,4736,'blue'],[10170,4480,'yellow'],
    [10680,4736,'yellow'],[10680,4560,'red'],[8810,4096,'yellow']
]
manifest = dict(
    status='已实现待验收',
    approval='2026-09-30 approved Cargo east material concept; only this screen',
    approvedConcept='docs/map-rework/cargo-whole/east-concept/Cargo-east-material-concept.png',
    scope=[7232,4096,4000,2250],
    pixelScale='25/12',
    palette='assets/palettes/cargo-concept.png',
    newModules=modules,
    reuse={
        'cargo-lower-final': ['crate-blue','crate-red','crate-yellow','crate-damaged','beam','joint','post','foot','lamp','halo']
    },
    wall=dict(
        source='assets/images/rework/cargo-east-final/east-wall.png',
        pixels=[157,145],
        crop=[260,35,417,180],
        anchor=[7232+260*25/12,4096+35*25/12],
        method='tile original-scale unobstructed quiet thick-frame ribbed wall; never bake rear cargo into the wall',
        reason='Live review required replacing dense faint rear-crate silhouettes with a more legible quiet ribbed wall matching the approved concept.'
    ),
    colorMapping=[dict(x=x,y=y,color=c) for x,y,c in mapping],
    preservedC2=dict(bounds=[9100,3350,2214,1180], scope='existing approved wall, posts and four crates unchanged'),
    states=dict(crate=['intact','existing damaged'], structure=['intact'], destroyed='existing runtime disappearance, no new deformation art'),
    movingParts='Existing loose crates only; no new mechanism',
    sourceHashes=source_hashes,
    checks=dict(paletteValid=True, topBottomFrameUnchanged=True, noInternalFrameCopied=True, noScaling=True)
)
(OUT/'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
for name, digest in source_hashes.items():
    assert hashlib.sha256((SOURCE/name).read_bytes()).hexdigest() == digest
print('Saved 4 tall crate modules and 1 unobstructed wall; source frames unchanged; palette valid; original files untouched.')
