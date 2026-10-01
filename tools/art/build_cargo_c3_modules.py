"""Extract the approved C3 camera slice into independent bitmap modules.

No structure is drawn or stretched. The unseen beam length is assembled offline
from the approved beam's own web; C1/C2 and the unapproved lower mast are excluded.
"""
from pathlib import Path
from collections import deque
from hashlib import sha256
from PIL import Image
import json

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs/map-rework/cargo-whole/c3-concept/Cargo-C3-clean-concept.png'
PALETTE = ROOT / 'assets/palettes/cargo-concept.png'
OUT = ROOT / 'assets/images/rework/cargo-c3-final'
SCALE = 25 / 12
CAMERA = [9000, 240, 4000, 2250]


def remove_sky(im, edge_only=False, top_sky_rows=0):
    """Remove the source sky matte, retaining the actual dark steel/web pixels."""
    im = im.convert('RGBA')
    pixels = im.load()
    w, h = im.size
    sky_colors = [(5, 43, 65), (5, 42, 64), (5, 42, 63),
                  (5, 43, 66), (5, 43, 64)]

    def is_sky(x, y):
        rgb = pixels[x, y][:3]
        tolerance = 4 if y < top_sky_rows else 3
        return any(max(abs(rgb[k] - sky[k]) for k in range(3)) <= tolerance
                   for sky in sky_colors)

    if edge_only:
        queue = deque()
        seen = set()
        for x in range(w):
            for y in (0, h - 1):
                if is_sky(x, y):
                    queue.append((x, y)); seen.add((x, y))
        for y in range(h):
            for x in (0, w - 1):
                if (x, y) not in seen and is_sky(x, y):
                    queue.append((x, y)); seen.add((x, y))
        while queue:
            x, y = queue.popleft()
            pixels[x, y] = (*pixels[x, y][:3], 0)
            for nx, ny in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if 0 <= nx < w and 0 <= ny < h and (nx, ny) not in seen and is_sky(nx, ny):
                    seen.add((nx, ny)); queue.append((nx, ny))
    else:
        for y in range(h):
            for x in range(w):
                if is_sky(x, y):
                    pixels[x, y] = (*pixels[x, y][:3], 0)
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source = Image.open(SOURCE).convert('RGBA')
    assert source.size == (1920, 1080), source.size
    palette_colors = list(Image.open(PALETTE).convert('RGB').get_flattened_data())
    allowed = set(palette_colors)
    pal = Image.new('P', (1, 1))
    pal.putpalette([v for color in palette_colors[:256] for v in color])
    modules = []

    def save(name, im, anchor, depth, crop, method):
        alpha = im.getchannel('A')
        im = im.convert('RGB').quantize(palette=pal, dither=Image.Dither.NONE).convert('RGBA')
        im.putalpha(alpha)
        # Transparent RGB is also palette-valid, avoiding hidden off-palette color.
        assert all(tuple(rgb[:3]) in allowed for rgb in im.get_flattened_data())
        assert set(alpha.get_flattened_data()).issubset({0, 255})
        im.save(OUT / (name + '.png'))
        opaque = sum(a != 0 for a in alpha.get_flattened_data())
        modules.append({
            'name': name,
            'path': name + '.png',
            'pixels': list(im.size),
            'anchor': anchor,
            'origin': [0, 0],
            'depth': depth,
            'worldSize': [im.width * SCALE, im.height * SCALE],
            'sourceCrop': crop,
            'source': str(SOURCE.relative_to(ROOT)).replace('\\', '/'),
            'method': method,
            'states': ['intact'],
            'alpha': {'opaquePixels': opaque, 'transparentPixels': im.width * im.height - opaque},
            'paletteValid': True,
        })
        print(name, list(im.size), 'anchor', anchor, 'alpha', im.width * im.height - opaque)
        return im

    # The approved camera starts 1250 world units / exactly 600 canvas pixels
    # right of the full C3 boom. Repeat only its own 466px middle web, offline.
    visible_beam = remove_sky(source.crop((0, 192, 1453, 307)), edge_only=True)
    beam = Image.new('RGBA', (2053, 115), (0, 0, 0, 0))
    repeat = visible_beam.crop((0, 0, 466, 115))
    left = 0
    while left < 600:
        src_x = (left - 600) % repeat.width
        length = min(repeat.width - src_x, 600 - left)
        beam.paste(repeat.crop((src_x, 0, src_x + length, 115)), (left, 0))
        left += length
    beam.paste(visible_beam, (600, 0))
    saved_beam = save('shore-beam', beam, [7750, 640], -52, [0, 192, 1453, 115],
        'Unscaled approved crop; 600px unseen left extension from its own 466px web; edge-connected sky removed; palette quantized')

    mast = remove_sky(source.crop((1392, 307, 1453, 1080)), edge_only=True)
    save('mast-upper', mast, [11900, 240 + 307 * SCALE], -53, [1392, 307, 61, 773],
        'Unscaled approved mast upper section only; edge-connected sky removed; palette quantized')

    # This bounded crop contains the distant warehouse only. It deliberately
    # excludes the C1/C2 wall, posts, girders, lamps and the lower foreground box.
    warehouse = remove_sky(source.crop((675, 605, 1087, 976)), top_sky_rows=70)
    save('warehouse', warehouse, [9000 + 675 * SCALE, 240 + 605 * SCALE], -90, [675, 605, 412, 371],
        'Bounded distant warehouse crop; top 70px sky-distance tolerance 4 removes source noise matte; lower pixels tolerance 3 retains roof/mast/lamps; no C1/C2 structure; palette quantized')
    assert modules[-1]['alpha']['transparentPixels'] > 0

    # Visible structure may differ only by the mandatory palette quantization.
    reference_alpha = visible_beam.getchannel('A')
    expected = visible_beam.convert('RGB').quantize(palette=pal, dither=Image.Dither.NONE).convert('RGBA')
    expected.putalpha(reference_alpha)
    assert saved_beam.crop((600, 0, 2053, 115)).tobytes() == expected.tobytes()

    manifest = {
        'status': '已实现待验收',
        'approval': '2026-09-30 用户通过 Cargo-C3-clean-concept 镜头概念；仅本屏主梁、接点和桅杆上段',
        'pixelScale': '25/12',
        'scope': CAMERA,
        'palette': str(PALETTE.relative_to(ROOT)).replace('\\', '/'),
        'sourceSha256': sha256(SOURCE.read_bytes()).hexdigest(),
        'modules': modules,
        'geometry': {'boom': [7750, 640, 4278, 240], 'mast': [11900, 640, 128, 5632]},
        'checks': {'visibleBeamMatchesQuantizedConcept': True, 'allRgbFromCargoPalette': True,
                   'binaryAlphaPreserved': True, 'runtimeScale': '25/12', 'newCollision': False,
                   'newInteractiveParts': False, 'newMovingParts': False},
        'incomplete': [
            '横臂未见的左端只以已通过梁中段延长，专属左端结构未制作。',
            '桅杆 y2490 以下不在本屏范围，暂保留后续任务。',
            '只有 intact 状态；不新增吊箱、破坏状态或互动。'
        ]
    }
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
