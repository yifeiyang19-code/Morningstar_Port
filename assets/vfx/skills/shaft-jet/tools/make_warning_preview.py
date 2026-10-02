from pathlib import Path
import argparse, json, shutil, hashlib
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
if (ROOT / 'manifest.json').exists():
    raise RuntimeError('Approved pressure telegraph is locked; submit a new preview task before regenerating art.')
DRAFT = ROOT / 'draft'
SOURCE = ROOT / 'source'
parser = argparse.ArgumentParser()
parser.add_argument('--generated', type=Path, required=True)
parser.add_argument('--background', type=Path, required=True)
parser.add_argument('--old-warning', type=Path, required=True)
args = parser.parse_args()
references = {
    'range-fill-reference.png': Path('C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port/assets/vfx/skills/anchor-sweep/warning-fill-1428.png'),
    'edge-reference.png': Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-vfx/assets/vfx/common/steam/steam-warning.png'),
    'nozzle-reference.png': Path('C:/Morningstar_Port/assets/images/rework/full-port/steam-nozzle.png'),
    'warning-source-generated.png': args.generated,
}
for name, path in references.items():
    shutil.copy2(path, SOURCE / name)
shutil.copy2(args.background, DRAFT / 'existing-scene-background.png')
shutil.copy2(args.old_warning, DRAFT / 'existing-warning.png')
shutil.copy2('C:/Morningstar_Port/assets/palettes/west-tower-concept.png', ROOT / 'palettes' / 'west.png')
shutil.copy2('C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port/assets/vfx/skills/anchor-sweep/palettes/warning.png', ROOT / 'palettes' / 'warning.png')

# Offline crop, palette cleanup and compositing of existing bitmap art only.
# No lines, rectangles, ellipses, particles or other art primitives are drawn.
warning_colors = np.array(Image.open(ROOT / 'palettes' / 'warning.png').convert('RGB')).reshape(-1, 3)
west_colors = np.array(Image.open(ROOT / 'palettes' / 'west.png').convert('RGB')).reshape(-1, 3)

def remap(im, colors, alpha=None):
    arr = np.array(im.convert('RGBA'))
    rgb = arr[:, :, :3].astype(np.int32)
    distances = ((rgb[:, :, None, :] - colors.astype(np.int32)[None, None, :, :]) ** 2).sum(axis=-1)
    arr[:, :, :3] = colors[np.argmin(distances, axis=-1)]
    if alpha is not None:
        arr[:, :, 3] = np.where(arr[:, :, 3] >= 128, alpha, 0)
    arr[arr[:, :, 3] == 0, :3] = 0
    return Image.fromarray(arr, 'RGBA')

fill_base = Image.open(SOURCE / 'range-fill-reference.png').crop((160, 200, 256, 296)).convert('RGBA')
fill_base.putalpha(fill_base.getchannel('A').point(lambda a: 255 if a > 0 else 0))
fill = remap(fill_base, warning_colors, 255)
fill.save(DRAFT / 'warning-fill.png')
# Preserve a single six-pixel bitmap edge, mapped from old creamy-yellow to dangerous orange.
edge_reference = Image.open(SOURCE / 'edge-reference.png').crop((9, 0, 15, 96)).convert('RGBA')
edge = remap(edge_reference, warning_colors[[0, 1, 3]], 255)
edge.save(DRAFT / 'warning-edge.png')
cap = edge.transpose(Image.Transpose.ROTATE_90)
cap.save(DRAFT / 'warning-cap.png')

raw = Image.open(args.generated).convert('RGBA')
mask = raw.getchannel('A').point(lambda a: 255 if a >= 128 else 0)
cropped = raw.crop(mask.getbbox())
# Uniform offline shrink; no independent axis resizing or runtime stretch.
marker = ImageOps.contain(cropped, (92, 20), Image.Resampling.LANCZOS)
arr = np.array(marker)
rgb = arr[:, :, :3].astype(np.int32)
orange = (rgb[:, :, 0] > rgb[:, :, 1] * 1.55) & (rgb[:, :, 0] > 110)
blue_image = remap(marker, west_colors, 255)
orange_image = remap(marker, warning_colors[[0, 1, 3]], 255)
a, b = np.array(blue_image), np.array(orange_image)
a[orange] = b[orange]
marker_frame = Image.new('RGBA', (96, 24))
marker_frame.alpha_composite(Image.fromarray(a, 'RGBA'), ((96 - marker.width) // 2, (24 - marker.height) // 2))
marker_frame.save(DRAFT / 'warning-source.png')

white_fill = remap(fill, warning_colors[[2]], 255)
white_edge = remap(edge, warning_colors[[2]], 255)
white_fill.save(DRAFT / 'warning-flash-fill.png')
white_edge.save(DRAFT / 'warning-flash-edge.png')

# Repeated/cropped pixels retain their native line width at every example size.
def tiled(tile, w, h):
    out = Image.new('RGBA', (w, h))
    for y in range(0, h, tile.height):
        for x in range(0, w, tile.width):
            segment = tile.crop((0, 0, min(tile.width, w-x), min(tile.height, h-y)))
            out.alpha_composite(segment, (x, y))
    return out

def opacity(im, amount):
    out = im.copy()
    out.putalpha(out.getchannel('A').point(lambda a: round(a * amount)))
    return out

columns = [
    {'centerX': 758, 'bottomY': 925, 'height': 360, 'width': 96},
    {'centerX': 960, 'bottomY': 925, 'height': 540, 'width': 96},
    {'centerX': 1162, 'bottomY': 925, 'height': 720, 'width': 96},
]
bg = Image.open(args.background).convert('RGBA')
assert bg.size == (1920, 1080)

def compose(progress=None, flash=False):
    scene = bg.copy()
    for c in columns:
        cx, bottom, height, width = c['centerX'], c['bottomY'], c['height'], c['width']
        scene.alpha_composite(marker_frame, (cx-48, bottom-8))
        if progress is None:
            continue
        x, top = cx-width//2, bottom-height
        scene.alpha_composite(opacity(tiled(fill, width, height), .10), (x, top))
        # Dim static range edges distinguish the unfilled portion.
        for edge_x, tile in [(x, edge), (x+width-edge.width, edge.transpose(Image.Transpose.FLIP_LEFT_RIGHT))]:
            scene.alpha_composite(opacity(tiled(tile, tile.width, height), .55), (edge_x, top))
        scene.alpha_composite(opacity(tiled(cap, width, cap.height), .70), (x, top))
        reveal_h = min(height, round(height * progress))
        if reveal_h:
            front = bottom-reveal_h
            scene.alpha_composite(opacity(tiled(white_fill if flash else fill, width, reveal_h), .62 if flash else .37), (x, front))
            for edge_x, tile in [(x, white_edge if flash else edge), (x+width-edge.width, (white_edge if flash else edge).transpose(Image.Transpose.FLIP_LEFT_RIGHT))]:
                scene.alpha_composite(opacity(tiled(tile, tile.width, reveal_h), .95 if flash else .80), (edge_x, front))
            front_tile = (white_edge if flash else edge).transpose(Image.Transpose.ROTATE_90)
            scene.alpha_composite(opacity(tiled(front_tile, width, min(front_tile.height, reveal_h)), .95 if flash else .70), (x, front))
    return scene.convert('RGB')

# Source presence is an inspection lead-in/reset gap, not a new gameplay stage.
# The actual warning example is still the supplied 900ms three-column fixture.
phases = [(None, False, 500)]
phases += [(i/18, False, 50) for i in range(18)]
phases += [(1., True, 20), (None, False, 980)]
images = [compose(p, f) for p, f, d in phases]
durations = [d for p, f, d in phases]
preview = compose(.75)
preview.save(DRAFT / 'warning-column-preview.png')
rgb = np.array(preview).astype(np.float32)
gray = np.clip(np.round(rgb @ np.array([.2126, .7152, .0722])), 0, 255).astype(np.uint8)
Image.fromarray(gray).save(DRAFT / 'warning-column-gray.png')
compose(1., True).save(DRAFT / 'warning-column-flash-preview.png')
# Same shared GIF palette for all frames; reserve orange/white warnings explicitly.
contact = Image.new('RGB', (640, 360*4))
for row, im in enumerate([images[0], images[6], images[15], images[-2]]):
    contact.paste(im.resize((640, 360), Image.Resampling.NEAREST), (0, row*360))
quantized = contact.quantize(colors=252, method=Image.Quantize.MEDIANCUT)
pal = quantized.getpalette()[:252*3] + warning_colors.astype(int).ravel().tolist()
pal_image = Image.new('P', (1, 1))
pal_image.putpalette(pal)
frames = [im.quantize(palette=pal_image, dither=Image.Dither.NONE) for im in images]
for name, factor in [('warning-column.gif', 1), ('warning-column-quarter-speed.gif', 4)]:
    frames[0].save(DRAFT / name, save_all=True, append_images=frames[1:], duration=[d*factor for d in durations], loop=0, optimize=False, disposal=2)

assets = [
    ('warning-fill', 96, 96, 'modified', [48, 96]),
    ('warning-edge', 6, 96, 'modified', [0, 96]),
    ('warning-cap', 96, 6, 'modified', [48, 0]),
    ('warning-source', 96, 24, 'new', [48, 8]),
    ('warning-flash-fill', 96, 96, 'modified', [48, 96]),
    ('warning-flash-edge', 6, 96, 'modified', [0, 96]),
]
checks = []
for name, w, h, classification, pivot in assets:
    im = Image.open(DRAFT / (name+'.png')).convert('RGBA')
    assert im.size == (w,h) and im.getbbox()
    data = np.array(im)
    colors = set(map(tuple, data[data[:, :, 3]>0, :3]))
    allowed = set(map(tuple, warning_colors)) | set(map(tuple, west_colors))
    assert colors <= allowed, name
    assert im.size[0] <= 2048 and im.size[1] <= 2048
    checks.append({'id':name, 'file':'draft/'+name+'.png', 'nativeSize':[w,h], 'frameCount':1,
                   'sourceClassification':classification, 'pivot':{'x':pivot[0],'y':pivot[1]},
                   'alphaMode':'binary', 'blendMode':'normal', 'stretch':'none', 'paletteColorsUsed':len(colors)})
for name in ['warning-column.gif','warning-column-quarter-speed.gif']:
    im = Image.open(DRAFT / name)
    assert im.size == (1920,1080) and im.n_frames == len(phases)
    duration = sum((im.seek(i) or im.info['duration']) for i in range(im.n_frames))
    assert duration == sum(durations) * (4 if 'quarter' in name else 1)
report = {
    'date':'2026-10-02', 'status':'implemented-awaiting-review', 'authorizedForCoreIntegration':False,
    'scope':'Item 1 texture direction preview only; no new runtime integration or gameplay verification.',
    'scale':{'numerator':25,'denominator':12}, 'formalCamera':{'canvas':[1920,1080],'zoom':.48},
    'backgroundSource':'User-confirmed shaft-jet-demo.webm, decoded original frame at actual PTS 3.015s; unedited real FullPortScene fixture background.',
    'columns':columns, 'actualExampleWarningMs':900, 'progressContract':'(actualClock-warningAt)/actualWarningMs; bottom-up reveal; no independent gameplay clock',
    'whiteFlash':{'previewFrame':19,'normalDurationMs':20,'quarterSpeedDurationMs':80,'count':1,'trigger':'actual full/jet fired boundary; no additional release delay'},
    'inspectionGapsMs':[500,980], 'gifFrames':len(phases), 'durationMs':sum(durations),
    'sourceType':'floor grating; joint indicator cancelled by 2026-10-02 user update',
    'layers':'source and warning above all steam; fill/edge/cap separate; native repeat/crop/offset for width or height; no line-width scaling',
    'sources':checks, 'audioFiles':[], 'missing':['Floor-grating weak/strong leak, lifting and return previews', 'Items 4-10 texture previews', 'Front steam head, player burn, slowdown trail and HUD no-regeneration marker previews','User approval of item 1','Full manifest/package after approval','Core runtime integration and player-operation acceptance'],
    'checks':['Exact 1920x1080 canvas','0.25 speed is exactly 4x duration','One white flash frame','900ms bottom-up example fill','Fixed 6px edge','All six candidate texture pixels in local west/danger palettes','No procedural art primitives','No game code or collision/damage/time changes']
}
(DRAFT / 'warning-column-preview.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps({'frames':len(phases),'durationMs':sum(durations),'files':[{ 'file':p.name,'bytes':p.stat().st_size} for p in DRAFT.glob('warning*')]},ensure_ascii=False))
