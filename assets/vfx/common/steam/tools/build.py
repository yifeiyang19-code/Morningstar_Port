"""Build the authored steam references into the shared VFX delivery contract.

Requires Pillow. Run from any directory:
    python tools/build.py [source/steam-source.png]

Only files within this package are written. No runtime or gameplay is changed.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from PIL import Image

PACKAGE = Path(__file__).resolve().parents[1]
PROJECT = PACKAGE.parents[3]
PALETTE = [(244, 246, 233), (216, 227, 220), (168, 190, 186),
           (109, 133, 137), (68, 87, 95), (255, 207, 121), (232, 128, 73)]
ALPHAS = (0, 64, 128, 192, 255)
SCALE = {"numerator": 25, "denominator": 12}
PIVOTS = {"front": {"x": 48, "y": 12},
          "body": {"x": 48, "y": 48},
          "base": {"x": 48, "y": 84}}


def pixels(image):
    return list(image.getdata())


def quantize(image):
    """Nearest palette/alpha values; transparent pixels carry zero RGB."""
    result = image.convert("RGBA")
    converted = []
    for r, g, b, alpha in pixels(result):
        a = min(ALPHAS, key=lambda candidate: abs(candidate - alpha))
        if not a:
            converted.append((0, 0, 0, 0))
        else:
            rgb = min(PALETTE, key=lambda c: sum((v - t) ** 2 for v, t in zip((r, g, b), c)))
            converted.append((*rgb, a))
    result.putdata(converted)
    return result


def source_frames(path):
    im = Image.open(path).convert("RGBA")
    if im.width % 4 or im.height % 6 or im.width // 4 != im.height // 6:
        raise ValueError(f"Source must be 4 columns x 6 rows of square cells; got {im.size}")
    size = im.width // 4
    if size < 96:
        raise ValueError("Source cells must be >=96px; do not enlarge low-resolution art")
    frames = []
    for index in range(24):
        x, y = index % 4 * size, index // 4 * size
        cell = im.crop((x, y, x + size, y + size))
        alpha = cell.getchannel("A")
        if not alpha.point(lambda a: 255 if a >= 32 else 0).getbbox():
            raise ValueError(f"Empty source frame {index}")
        corners = [alpha.crop((cx, cy, cx + 6, cy + 6))
                   for cx, cy in ((0, 0), (size - 6, 0), (0, size - 6), (size - 6, size - 6))]
        corner_values = [a for corner in corners for a in pixels(corner)]
        if sum(a >= 128 for a in corner_values) / len(corner_values) > .90:
            raise ValueError(f"Frame {index} has opaque corners: possible baked background/checkerboard")
        if min(pixels(alpha)) > 0:
            raise ValueError(f"Frame {index} has no transparent pixels")
        frames.append(cell)
    return frames


def normalize(frames, name):
    """One shared transformation per category preserves registered motion."""
    bounds = [f.getchannel("A").point(lambda a: 255 if a >= 32 else 0).getbbox() for f in frames]
    left = max(0, min(b[0] for b in bounds) - 2)
    top = max(0, min(b[1] for b in bounds) - 2)
    right = min(frames[0].width, max(b[2] for b in bounds) + 2)
    bottom = min(frames[0].height, max(b[3] for b in bounds) + 2)
    width, height = right - left, bottom - top
    max_height = 82 if name in ("front", "base") else 92
    ratio = min(1, 92 / width, max_height / height)
    target_width, target_height = max(1, int(width * ratio)), max(1, int(height * ratio))
    target_y = 12 if name == "front" else 84 - target_height if name == "base" else (96 - target_height) // 2
    offset = ((96 - target_width) // 2, target_y)
    output = []
    for frame in frames:
        cropped = frame.crop((left, top, right, bottom))
        reduced = cropped.resize((target_width, target_height), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (96, 96))
        canvas.paste(reduced, offset)
        output.append(quantize(canvas))
    transform = {"sourceCrop": [left, top, right, bottom], "targetSize": [target_width, target_height],
                 "targetOffset": list(offset), "sharedAcrossFrames": True,
                 "sampling": "nearest", "perFrameRecentering": False}
    return output, transform


def join_body_edges(frame):
    """Use original center rows at both ends; no stretching or drawn pixels."""
    result = frame.copy()
    result.paste(frame.crop((0, 48, 96, 54)), (0, 0))
    result.paste(frame.crop((0, 42, 96, 48)), (0, 90))
    # One identical authored row gives exactly continuous repeated edges.
    result.paste(frame.crop((0, 48, 96, 49)), (0, 95))
    return result


def extract_core(frame):
    result = Image.new("RGBA", frame.size)
    result.putdata([px if 24 <= index % 96 < 72 and px[:3] == PALETTE[0] else (0, 0, 0, 0)
                    for index, px in enumerate(pixels(frame))])
    if not result.getbbox():
        raise ValueError("Body frame has no authored white-hot center pixels for the separate core layer")
    return result



def flow_profile(frame, row):
    """Center the nearest bright trunk, excluding detached cloud branches."""
    lit = []
    for x in range(36, 60):
        r, g, b, a = frame.getpixel((x, row))
        if r >= 216 and g >= 220 and a >= 192:
            lit.append(x)
    runs = []
    for x in lit:
        if not runs or x > runs[-1][-1] + 1:
            runs.append([x])
        else:
            runs[-1].append(x)
    if runs:
        trunk = min(runs, key=lambda run: (abs((run[0] + run[-1] + 1) / 2 - 48), -len(run)))
        axis = (trunk[0] + trunk[-1] + 1) / 2
    else:
        visible = [(x + .5, frame.getpixel((x, row))[3]) for x in range(96) if frame.getpixel((x, row))[3] > 0]
        axis = sum(x * a for x, a in visible) / sum(a for x, a in visible) if visible else 48
    solid = [x for x in range(96) if frame.getpixel((x, row))[3] >= 128]
    return round(axis, 6), min(solid) if solid else axis, max(solid) + 1 if solid else axis


def seam_score(a, b):
    return abs(a[1] - a[0] - b[1] + b[0]) + abs(a[2] - a[0] - b[2] + b[0])


def write_sheet(name, frames, columns):
    width, height = frames[0].size
    rows = (len(frames) + columns - 1) // columns
    sheet = Image.new("RGBA", (width * columns, height * rows))
    for index, frame in enumerate(frames):
        sheet.paste(frame, (index % columns * width, index // columns * height))
    if max(sheet.size) > 2048:
        raise ValueError(f"Sheet {name} exceeds 2048px")
    sheet.save(PACKAGE / f"steam-{name}.png")
    return rows


def describe(name, frames, columns, pivot, role, palette, blend="normal"):
    identifier = f"steam-{name}"
    width, height = frames[0].size
    rows = write_sheet(name, frames, columns)
    description = {"id": identifier, "file": f"{identifier}.png", "frameWidth": width,
        "frameHeight": height, "columns": columns, "rows": rows, "frameCount": len(frames),
        "margin": 0, "spacing": 0, "scale": SCALE, "pivot": pivot, "mirrorX": False,
        "alphaMode": "blended" if any(0 < p[3] < 255 for f in frames for p in pixels(f)) else "binary",
        "blendMode": blend, "layerRole": role, "stretch": "none", "palette": palette}
    data = []
    for index, frame in enumerate(frames):
        bbox = frame.getbbox()
        if bbox is None:
            raise ValueError(f"Empty output frame {identifier}:{index}")
        x, y, right, bottom = bbox
        if name in ("front", "base") and (x <= 0 or y <= 0 or right >= width or bottom >= height):
            raise ValueError(f"Unexpected clipped outer edge {identifier}:{index}")
        if name in ("body", "core") and (x <= 0 or right >= width):
            raise ValueError(f"Unexpected clipped side edge {identifier}:{index}")
        data.append({"frame": index, "bounds": {"x": x, "y": y, "width": right - x, "height": bottom - y},
                     "sockets": {}, "contacts": []})
    return description, data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, default=PACKAGE / "source/steam-source.png")
    args = parser.parse_args()
    src = args.source.resolve()
    if not src.is_file():
        parser.error(f"Source missing: {src}")
    try:
        relative = src.relative_to(PACKAGE).as_posix()
    except ValueError:
        parser.error("Source must be inside this package (normally source/steam-source.png)")
    authored = source_frames(src)
    groups, transforms = {}, {}
    for index, name in enumerate(("front", "body", "base")):
        groups[name], transforms[name] = normalize(authored[index * 8:(index + 1) * 8], name)
    groups["body"] = [join_body_edges(frame) for frame in groups["body"]]
    for frame in groups["body"]:
        if pixels(frame.crop((0, 0, 96, 1))) != pixels(frame.crop((0, 95, 96, 96))):
            raise AssertionError("Body edge rows must match exactly")
    groups["core"] = [extract_core(frame) for frame in groups["body"]]
    smoke_path = PROJECT / "assets/images/rework/full-port/steam-smoke.png"
    smoke = Image.open(smoke_path).convert("RGBA")
    if smoke.size != (288, 48):
        raise ValueError(f"Existing smoke sheet changed: {smoke.size}")
    groups["smoke"] = [smoke.crop((i * 48, 0, (i + 1) * 48, 48)) for i in range(6)]
    beam_path = PROJECT / "assets/vfx/common/targeting/beam.png"
    beam = Image.open(beam_path).convert("RGBA")
    if beam.size != (96, 240):
        raise ValueError(f"Approved warning beam changed: {beam.size}")
    groups["warning"] = [beam.crop((i * 24, 72, (i + 1) * 24, 168)) for i in range(4)]
    palette_dir = PACKAGE / "palettes"
    palette_dir.mkdir(exist_ok=True)
    palette = Image.new("RGB", (len(PALETTE), 1))
    palette.putdata(PALETTE)
    palette.save(palette_dir / "steam.png")
    sheets, animations, frame_data = [], [], {}
    for name, frames in groups.items():
        pivot = PIVOTS.get(name, {"x": 48, "y": 48})
        role = {"front": "body", "body": "body", "base": "body", "core": "core",
                "smoke": "smoke", "warning": "warning"}[name]
        if name == "smoke": pivot = {"x": 24, "y": 24}
        if name == "warning": pivot = {"x": 12, "y": 48}
        definition, data = describe(name, frames, 6 if name == "smoke" else 4,
            pivot, role, "palettes/steam.png" if name in ("front", "body", "base", "core") else None,
            "add" if name == "core" else "normal")
        if name in ("front", "body", "base"):
            for descriptor, image in zip(data, frames):
                for row in range(image.height):
                    axis, left, right = flow_profile(image, row)
                    descriptor["sockets"][f"flow-{row}"] = {"x": axis, "y": row + .5}
                    descriptor["sockets"][f"left-{row}"] = {"x": left, "y": row + .5}
                    descriptor["sockets"][f"right-{row}"] = {"x": right, "y": row + .5}
                if name == "front":
                    body_edge = flow_profile(groups["body"][descriptor["frame"]], 0)
                    row = min(range(52, 71), key=lambda y: seam_score(flow_profile(image, y), body_edge) + .15 * abs(y - 67))
                    descriptor["sockets"]["bodyJoin"] = {"x": flow_profile(image, row)[0], "y": row + 1}
                elif name == "base":
                    descriptor["sockets"]["bodyJoin"] = {"x": flow_profile(image, 68)[0], "y": 68}
        sheets.append(definition)
        frame_data[definition["id"]] = data
        duration = 1000 / 12 if name == "smoke" else 100 if name == "warning" else 80
        animations.append({"id": definition["id"], "sheet": definition["id"],
            "frames": list(range(len(frames))), "durationsMs": [duration] * len(frames),
            "loop": True, "holdLast": False, "markers": []})
    # Preserve purchased smoke exactly rather than rewriting its PNG container.
    (PACKAGE / "steam-smoke.png").write_bytes(smoke_path.read_bytes())
    manifest = {"schemaVersion": 1, "packageId": "common.steam", "kind": "common",
        "status": "implemented-awaiting-review", "sheets": sheets, "animations": animations,
        "frameData": frame_data, "audio": [], "sources": [
            {"files": [f"steam-{n}.png" for n in ("front", "body", "base", "core")],
             "classification": "new", "origin": relative,
             "license": "AI output using existing project/owned CraftPix references",
             "reference": "assets/images/rework/full-port/steam-smoke.png (byte-identical owned CraftPix Basement Smoke)",
             "tool": "built-in imagegen reference editing",
             "changes": "24 equal source cells; category-shared crop/nearest downsample/registration; locked seven-color palette; alpha 0/64/128/192/255; body seams copied from original center rows; white center pixels extracted into independent additive core"},
            {"files": ["steam-smoke.png"], "classification": "direct",
             "origin": "assets/images/rework/full-port/steam-smoke.png (byte-identical CraftPix Basement / 4 Animated objects/Smoke.png)",
             "license": "owned CraftPix bundle; original License.txt points to https://craftpix.net/file-licenses/",
             "changes": "Byte-identical copy, six 48x48 authored frames; purchased source"},
            {"files": ["steam-warning.png"], "classification": "modified",
             "origin": "assets/vfx/common/targeting/beam.png",
             "license": "existing project reference and generated derivative; targeting manifest",
             "changes": "Approved orange-red warning; each 24x240 frame center y72..168 cropped to24x96; no stretched pixels or recoloring"}],
        "approvals": []}
    (PACKAGE / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (PACKAGE / "source/build-registration.json").write_text(json.dumps(transforms, indent=2) + "\n", encoding="utf-8")
    print(f"Built {len(sheets)} sheets / {sum(s['frameCount'] for s in sheets)} frames in {PACKAGE}")
    print("Status: implemented-awaiting-review; no gameplay, timing, or damage authorization implied.")


if __name__ == "__main__":
    main()