"""Offline raster processing for two new one-frame blue propulsion candidates.
Uses only generated/reference raster pixels; no drawn lines, ellipses or art primitives.
Existing approved assets are read only. No runtime socket or animation is defined.
"""
from pathlib import Path
from PIL import Image
import numpy as np
import json, hashlib

PKG = Path(__file__).resolve().parent.parent
DRAFT = PKG / 'draft' / 'propulsion'
SOURCE = PKG / 'source' / 'propulsion'
DRAFT.mkdir(parents=True, exist_ok=True)
SOURCE.mkdir(parents=True, exist_ok=True)
PAL_PATH = PKG / 'palettes' / 'blue-energy.png'
PAL = np.array(Image.open(PAL_PATH).convert('RGB')).reshape(-1, 3)
ALPHAS = np.array([0, 64, 128, 192, 255], dtype=np.int16)
# Discrete visual layer opacity; dark blue has no full opaque surround.
PALETTE_ALPHA = np.array([64, 128, 192, 192, 255, 255, 255], dtype=np.uint8)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def make(key, filename, size, pivot, source_anchor, pad, max_visible):
    raw = Image.open(SOURCE / filename).convert('RGBA')
    a = np.array(raw)
    a[a[:, :, 3] < 128] = 0
    yy, xx = np.where(a[:, :, 3] > 0)
    bounds = (int(xx.min()), int(yy.min()), int(xx.max()+1), int(yy.max()+1))
    w, h = bounds[2]-bounds[0], bounds[3]-bounds[1]
    ax, ay = source_anchor
    factors = [max_visible[0]/w, max_visible[1]/h]
    for space, extent in [
        (pivot[0]-pad, ax-bounds[0]),
        (size[0]-pivot[0]-pad, bounds[2]-ax),
        (pivot[1]-pad, ay-bounds[1]),
        (size[1]-pivot[1]-pad, bounds[3]-ay)]:
        if extent > 0:
            factors.append(space/extent)
    factor = min(factors)
    nw, nh = max(1, round(w*factor)), max(1, round(h*factor))
    cropped = Image.fromarray(a).crop(bounds)
    # One uniform offline scaling factor. Rounding introduces <=1px grid error.
    small = np.array(cropped.resize((nw, nh), Image.Resampling.NEAREST))
    opaque = small[:, :, 3] > 0
    rgb = small[:, :, :3].astype(np.int32)
    d = ((rgb[:, :, None, :]-PAL[None, None, :, :].astype(np.int32))**2).sum(axis=3)
    idx = d.argmin(axis=2)
    small[:, :, :3] = PAL[idx]
    qa = ALPHAS[np.abs(small[:, :, 3].astype(np.int16)[:, :, None]-ALPHAS).argmin(axis=2)].astype(np.uint8)
    small[:, :, 3] = np.minimum(qa, PALETTE_ALPHA[idx])
    small[~opaque] = 0
    placement = (round(pivot[0]-(ax-bounds[0])*factor), round(pivot[1]-(ay-bounds[1])*factor))
    frame = Image.new('RGBA', size, (0,0,0,0))
    frame.paste(Image.fromarray(small), placement)
    target = DRAFT / (key+'.png')
    frame.save(target)
    result = np.array(frame)
    y, x = np.where(result[:, :, 3] > 0)
    b = {'x':int(x.min()), 'y':int(y.min()), 'width':int(x.max()-x.min()+1), 'height':int(y.max()-y.min()+1)}
    visible_colours = set(map(tuple, result[:, :, :3][result[:, :, 3]>0]))
    assert visible_colours <= set(map(tuple, PAL))
    assert set(np.unique(result[:, :, 3])) <= set(ALPHAS)
    assert frame.width <= 2048 and frame.height <= 2048
    if key == 'startup-ring':
        # Read-only verification: center aperture has no ink; nothing is erased.
        assert not result[76:116, 76:116, 3].any(), 'Generated ring center is not empty'
    return {
        'id':key, 'file':'draft/propulsion/'+key+'.png',
        'frameWidth':size[0], 'frameHeight':size[1], 'columns':1, 'rows':1, 'frameCount':1,
        'pivot':{'x':pivot[0], 'y':pivot[1]},
        'scale':{'numerator':25,'denominator':12}, 'mirrorX':True,
        'stretch':'none', 'alphaMode':'blended', 'blendMode':'normal', 'layerRole':'core',
        'palette':'palettes/blue-energy.png', 'socketsPending':True,
        'frameData':[{'frame':0, 'bounds':b, 'sockets':{}, 'contacts':[]}],
        'status':'pending', 'authorized':False,
        'source':{'classification':'new', 'origin':'source/propulsion/'+filename,
                  'tool':'builtin-imagegen-reference-edit',
                  'references':['source/propulsion/brake-ring-blue-trail-reference.png',
                                'source/propulsion/brake-ring-blue-idle-reference.png'] +
                                (['source/propulsion/brake-ring-field-reference.png'] if key=='startup-ring' else []),
                  'license':'existing-project-reference-assets; builtin-imagegen-output',
                  'process':{'sourceBounds':list(bounds), 'sourceAnchor':list(source_anchor),
                             'uniformFactor':factor, 'reducedSize':[nw,nh],
                             'placement':list(placement), 'alphaThreshold':128,
                             'paletteAlpha':PALETTE_ALPHA.tolist()}},
        'alphaLevels':np.unique(result[:, :, 3]).tolist(),
        'visibleColors':len(visible_colours), 'nontransparentPixels':int((result[:,:,3]>0).sum()),
        'sha256':sha(target)}

sheets = [
    make('thruster-brake','thruster-brake-generated.png',(240,144),(24,72),(180,516),8,(224,128)),
    make('startup-ring','startup-ring-generated.png',(192,192),(96,96),(633.5,623.5),8,(148,164))
]
refs = [SOURCE/'brake-ring-blue-trail-reference.png', SOURCE/'brake-ring-blue-idle-reference.png', SOURCE/'brake-ring-field-reference.png']
meta = {
    'date':'2026-10-03','status':'pending','stage':'static-candidates',
    'authorized':False,'authorizedForCoreIntegration':False,'socketsPending':True,
    'scope':'Two blue one-frame propulsion candidates only. Actual mech nozzle sockets are not provided or attached.',
    'formalCamera':{'canvas':[1920,1080],'zoom':0.48},
    'sheets':sheets,
    'sourceReferences':[{'file':str(p.relative_to(PKG)).replace('\\','/'),'sha256':sha(p)} for p in refs],
    'paletteOriginal':{'file':'palettes/blue-energy.png','sha256':sha(PAL_PATH),'colors':PAL.tolist()},
    'interface':{
        'thrusterBrake':'Pivot is provisional plume origin. Baseline faces right; exhaust expands rightward for braking. Do not attach until true nozzle socket is returned.',
        'startupRing':'Pivot is ring center. Empty center. Neither independent timing nor collision is included.'},
    'checks':['Two separate builtin reference-edit calls; no drawn primitives',
              'Uniform offline downsampling and source-anchor placement',
              'Same existing seven-color blue-energy palette, discrete alpha 0/64/128/192/255',
              'Dimensions, real visible bounds and empty ring center verified'],
    'limitations':['Pending static composite and user confirmation','No animation, manifest, game code or integration authorization','Mech socket remains pending']}
(DRAFT/'brake-ring-static.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps([{'id':s['id'],'size':[s['frameWidth'],s['frameHeight']],'pivot':s['pivot'],'bounds':s['frameData'][0]['bounds'],'alpha':s['alphaLevels']} for s in sheets],ensure_ascii=False))
