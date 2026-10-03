from pathlib import Path
import shutil
import json
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GENERATED = Path('C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f/exec-7239d97a-0cce-4968-b05d-db806d418553.png')
REFERENCE = Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-vfx/assets/vfx/common/steam/steam-front.png')
FRAME_SIZE = (144, 96)
PIVOT = (72, 8)
DURATION_MS = 80

for folder in ('source', 'draft'):
    (ROOT / folder).mkdir(parents=True, exist_ok=True)
for origin, name in ((GENERATED, 'eruption-head-generated.png'), (REFERENCE, 'eruption-head-reference.png')):
    dest = ROOT / 'source' / name
    if not dest.exists():
        shutil.copy2(origin, dest)

palette = list(Image.open(ROOT / 'palettes/steam.png').convert('RGB').getdata())[:6]
raw = Image.open(ROOT / 'source/eruption-head-generated.png').convert('RGBA')
assert raw.size == (1774, 887)

# The authored bottom row has a common 76px atlas baseline offset. Correct the
# entire row together, then apply one equal source-cell size, crop and uniform
# reduction to all eight frames. No frame is independently recentered.
normalized = []
for index in range(8):
    col, row = index % 4, index // 4
    box = (round(col * raw.width / 4), round(row * raw.height / 2),
           round((col + 1) * raw.width / 4), round((row + 1) * raw.height / 2))
    cell = raw.crop(box)
    equal_cell = Image.new('RGBA', (444, 520))
    equal_cell.paste(cell, (0, 76 * row))
    normalized.append(equal_cell)

# The common bottom crop removes only the generated atlas's stray flat baseline.
# All remaining visible pixels originate in the reference-edited raster.
shared_crop = (8, 216, 436, 427)
scale = 132 / (shared_crop[2] - shared_crop[0])
reduced_size = (132, round((shared_crop[3] - shared_crop[1]) * scale))
frames = []
for cell in normalized:
    reduced = cell.crop(shared_crop).resize(reduced_size, Image.Resampling.NEAREST)
    pixels = np.asarray(reduced).copy()
    colour = pixels[:, :, :3].astype(np.int32)
    pal = np.asarray(palette, dtype=np.int32)
    distances = ((colour[:, :, None, :] - pal[None, None, :, :]) ** 2).sum(axis=3)
    closest = distances.argmin(axis=2)
    source_alpha = pixels[:, :, 3]
    # Transparent contamination and smooth outer glow are discarded. The
    # surviving steam uses four hard alpha grades from the agreed five-level set.
    visible = source_alpha >= 160
    pixels[:, :, :3] = pal[closest].astype(np.uint8)
    levels = np.array([64, 128, 192, 192, 255, 255], dtype=np.uint8)
    pixels[:, :, 3] = np.where(visible, levels[closest], 0)
    pixels[~visible] = 0
    sprite = Image.fromarray(pixels, 'RGBA')
    frame = Image.new('RGBA', FRAME_SIZE)
    frame.paste(sprite, (6, 8))
    frames.append(frame)

atlas = Image.new('RGBA', (FRAME_SIZE[0] * 8, FRAME_SIZE[1]))
for index, frame in enumerate(frames):
    atlas.paste(frame, (FRAME_SIZE[0] * index, 0))
output = ROOT / 'draft/eruption-head.png'
atlas.save(output)

report = []
for index, frame in enumerate(frames):
    arr = np.asarray(frame)
    seam = {}
    for y in (48, 54, 60, 66, 70):
        mask = arr[y, :, 3] >= 192
        x = np.where(mask)[0]
        seam[str(y)] = [int(x.min()), int(x.max()) + 1] if len(x) else None
    report.append({'index': index, 'bounds': frame.getbbox(), 'seamVisibleX': seam})
visible_colours = {p[:3] for p in atlas.getdata() if p[3]}
alpha = sorted({p[3] for p in atlas.getdata()})
assert visible_colours.issubset(set(palette))
assert set(alpha).issubset({0,64,128,192,255})
assert atlas.size == (1152,96)
assert all(8 <= frame.getbbox()[1] <= 11 for frame in frames)
print(json.dumps({'output': str(output), 'frameSize': FRAME_SIZE, 'frameCount': 8,
                  'pivot': PIVOT, 'durationMs': DURATION_MS, 'loop': True,
                  'sourceCrop': shared_crop, 'rowRegistrationOffset': [0,76],
                  'uniformReductionSize': reduced_size, 'alpha': alpha,
                  'colours': sorted(visible_colours), 'frames': report}, ensure_ascii=False))
