"""Prepare the single generated dash-smear candidate; never draw new artwork geometry."""
from pathlib import Path
import hashlib
import json
import numpy as np
from PIL import Image, PngImagePlugin

PKG = Path(__file__).resolve().parents[1]
SOURCE = PKG / 'source/propulsion/dash-smear-generated.png'
OUTPUT = PKG / 'draft/propulsion/dash-smear-strip.png'
METADATA = PKG / 'draft/propulsion/smear-static.json'
REFERENCE = PKG / 'layers/blue-trail-light.png'
PALETTE = PKG / 'palettes/blue-energy.png'
CELL = (600, 120)
PIVOT = (576, 60)
LEVELS = np.array([0, 64, 128, 192, 255], dtype=np.int16)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    if METADATA.exists():
        prior = json.loads(METADATA.read_text(encoding='utf-8'))
        if prior.get('authorizedForCoreIntegration') or prior.get('status') == 'user-approved':
            raise SystemExit('Approved smear is locked; create a separate candidate instead.')
    source = Image.open(SOURCE).convert('RGBA')
    source_array = np.array(source)
    yy, xx = np.nonzero(source_array[:, :, 3] >= 32)
    if not len(xx):
        raise SystemExit('Generated source contains no visible raster pixels.')
    crop_box = (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1)
    crop = source.crop(crop_box)
    uniform_scale = min(576 / crop.width, 108 / crop.height)
    native_size = (max(1, round(crop.width * uniform_scale)), max(1, round(crop.height * uniform_scale)))
    native = np.array(crop.resize(native_size, Image.Resampling.LANCZOS))
    palette = np.unique(np.array(Image.open(PALETTE).convert('RGB')).reshape(-1, 3), axis=0)
    palette32 = palette.astype(np.int32)
    colors, inverse = np.unique(native[:, :, :3].reshape(-1, 3), axis=0, return_inverse=True)
    distance = ((colors.astype(np.int32)[:, None, :] - palette32[None, :, :]) ** 2).sum(axis=2)
    native[:, :, :3] = palette[distance.argmin(axis=1)][inverse].reshape(native[:, :, :3].shape)
    # Fade only the already-generated footprint; no line, rectangle, or silhouette is drawn.
    tail_opacity = np.linspace(0.25, 1.0, native_size[0], dtype=np.float32)
    existing_alpha = native[:, :, 3].astype(np.float32) * tail_opacity[None, :]
    native[:, :, 3] = LEVELS[np.abs(existing_alpha[:, :, None] - LEVELS).argmin(axis=2)].astype(np.uint8)
    native[native[:, :, 3] == 0] = 0
    canvas = Image.new('RGBA', CELL)
    offset = (588 - native_size[0], PIVOT[1] - native_size[1] // 2)
    canvas.paste(Image.fromarray(native), offset)
    a = np.array(canvas)
    colors = {tuple(c) for c in np.unique(a[a[:, :, 3] > 0, :3], axis=0)}
    assert colors.issubset({tuple(c) for c in palette})
    assert set(int(v) for v in np.unique(a[:, :, 3])).issubset(set(int(v) for v in LEVELS))
    assert canvas.size == CELL
    assert np.any(a[:, :, 3] == 0)
    box = canvas.getbbox()
    bounds = {'x':box[0], 'y':box[1], 'width':box[2]-box[0], 'height':box[3]-box[1]}
    info = {
        'date':'2026-10-03', 'id':'dash-smear-strip', 'scope':'single blue static propulsion smear candidate',
        'status':'implemented-awaiting-review', 'reviewState':'pending', 'authorizedForCoreIntegration':False,
        'socketsPending':True, 'classification':'new', 'sourceClassification':'new',
        'file':'draft/propulsion/dash-smear-strip.png', 'frameCount':1, 'frameWidth':600, 'frameHeight':120,
        'columns':1, 'rows':1, 'pivot':{'x':576, 'y':60}, 'bounds':bounds,
        'scale':{'numerator':25, 'denominator':12}, 'direction':'right', 'mirrorX':True,
        'stretch':'none', 'blendMode':'normal', 'alphaMode':'blended', 'alphaLevels':[0,64,128,192,255],
        'palette':'palettes/blue-energy.png',
        'frames':[{'frame':0, 'bounds':bounds, 'sockets':{}, 'contacts':[]}],
        'source':{'file':'source/propulsion/dash-smear-generated.png', 'sha256':sha(SOURCE),
                  'reference':'layers/blue-trail-light.png', 'referenceSha256':sha(REFERENCE),
                  'generator':'builtin image_gen reference edit',
                  'promptSummary':'Thick layered blue horizontal dash smear, white-blue right attachment, two to three broad ribbons fading and fragmenting left; transparent pixel industrial artwork, no mech/no nozzle/no thin ray field.'},
        'cleanup':{'sourceSize':list(source.size), 'sourceCrop':list(crop_box),
                   'uniformOfflineScale':uniform_scale, 'nativeVisibleSize':list(native_size), 'canvasOffset':list(offset),
                   'method':'uniform offline Lanczos reduction; existing RGB quantized to blue-energy; existing alpha faded left and snapped to five levels; no geometric artwork drawing'},
        'registration':'Provisional right attachment pivot; parent must align to final thruster socket before runtime. No confirmed socket inferred from standalone artwork.',
        'animationProduced':False, 'gameCodeModified':False, 'runtimeIntegrationProduced':False,
        'checks':{'singleFrame':True, 'paletteLocked':True, 'alphaDiscrete':True, 'transparentBackground':True,
                  'nativeSizeExact':True, 'noAxisStretch':True}
    }
    pnginfo = PngImagePlugin.PngInfo()
    pnginfo.add_text('vfxCandidate', json.dumps(info, ensure_ascii=True))
    canvas.save(OUTPUT, pnginfo=pnginfo)
    info['pngSha256'] = sha(OUTPUT)
    METADATA.write_text(json.dumps(info, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    print(json.dumps({'file':str(OUTPUT), 'source':str(SOURCE), 'metadata':str(METADATA),
                      'size':list(canvas.size), 'bounds':bounds, 'pivot':list(PIVOT),
                      'colors':len(colors), 'alpha':sorted(int(v) for v in np.unique(a[:, :, 3])),
                      'authorizedForCoreIntegration':False, 'socketsPending':True}, ensure_ascii=True))


if __name__ == '__main__':
    main()
