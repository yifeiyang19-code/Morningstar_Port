"""Split one connected reference-edited atlas into matched steam parts.

Only bitmap crop, shared uniform offline scaling, palette/alpha quantization,
source-row reflection, and pixel extraction are performed here.
"""
from pathlib import Path
import argparse
import json
import shutil
import math

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FRAME_SIZE = (144, 288)
ALPHA_LEVELS = np.array([0, 64, 128, 192, 255], dtype=np.int16)


def palette_quantize(cell, palette):
    raw = np.array(cell.convert('RGBA'), dtype=np.uint8)
    distance = (raw[:, :, None, :3].astype(np.int32)
                - palette[None, None, :, :].astype(np.int32))
    color_index = np.argmin((distance * distance).sum(axis=3), axis=2)
    rgba = np.zeros_like(raw)
    rgba[:, :, :3] = palette[color_index]
    alpha_index = np.abs(raw[:, :, 3, None].astype(np.int16)
                         - ALPHA_LEVELS).argmin(axis=2)
    source_alpha = ALPHA_LEVELS[alpha_index]
    # Clear AI neon-blue/cyan fringe before it can become artificial steam outline.
    saturation = raw[:, :, :3].max(axis=2).astype(np.int16) - raw[:, :, :3].min(axis=2).astype(np.int16)
    source_alpha[saturation > 96] = 0
    # The same material opacity policy is applied to the entire connected jet.
    # The cyan-white core is normal-blended, never brightened a second time.
    color_alpha = np.array([64, 64, 128, 192, 192, 255, 128],
                           dtype=np.int16)[color_index]
    rgba[:, :, 3] = np.minimum(source_alpha, color_alpha).astype(np.uint8)
    rgba[rgba[:, :, 3] == 0] = 0
    return rgba


def row_difference(first, second):
    return float(np.abs(first.astype(np.int16)
                        - second.astype(np.int16)).mean())


def bounds(pixels):
    return Image.fromarray(pixels).getbbox()


def width_range(pixels):
    widths = []
    for row in pixels:
        active = np.flatnonzero(row[:, 3])
        widths.append(int(active[-1] - active[0] + 1) if len(active) else 0)
    return [min(widths), max(widths)]


def make(generated_path):
    generated_path = Path(generated_path).resolve(strict=True)
    source_dir, draft_dir = ROOT / 'source', ROOT / 'draft'
    source_dir.mkdir(exist_ok=True)
    draft_dir.mkdir(exist_ok=True)
    retained_path = source_dir / 'eruption-connected-generated.png'
    if generated_path != retained_path.resolve():
        shutil.copyfile(generated_path, retained_path)
    source = Image.open(retained_path).convert('RGBA')
    sw, sh = source.size
    if sw < 8 or sh < 4:
        raise ValueError(f'Expected complete 4 x 2 atlas, got {sw} x {sh}')
    logical_width, logical_height = sw / 4, sh / 2
    source_cell_width, source_cell_height = math.ceil(logical_width), math.ceil(logical_height)
    # For fractional atlas boundaries, enlarge the common crop by at most one
    # transparent separator pixel to retain the native 1:2 cell aspect ratio.
    if abs(logical_height - 2 * logical_width) < 1:
        source_cell_height = 2 * source_cell_width
    scale = min(FRAME_SIZE[0] / source_cell_width,
                FRAME_SIZE[1] / source_cell_height)
    scaled_size = (max(1, round(source_cell_width * scale)),
                   max(1, round(source_cell_height * scale)))
    offset = ((FRAME_SIZE[0] - scaled_size[0]) // 2,
              (FRAME_SIZE[1] - scaled_size[1]) // 2)
    palette = np.array(Image.open(ROOT / 'palettes' / 'steam.png')
                       .convert('RGB').get_flattened_data(), dtype=np.int16)
    palette_set = {tuple(c) for c in palette}
    head_sheet = Image.new('RGBA', (576, 288))
    body_sheet = Image.new('RGBA', (384, 288))
    core_sheet = Image.new('RGBA', (384, 288))
    frame_records = []

    for frame in range(8):
        cx, cy = frame % 4, frame // 4
        # Full equal source cells, one uniform ratio, one common registration.
        source_x, source_y = round(cx * logical_width), round(cy * logical_height)
        source_cell = source.crop((source_x, source_y,
                                   source_x + source_cell_width,
                                   source_y + source_cell_height))
        scaled = source_cell.resize(scaled_size, Image.Resampling.NEAREST)
        cell = Image.new('RGBA', FRAME_SIZE)
        cell.paste(scaled, offset)
        connected = palette_quantize(cell, palette)
        head = connected[:144].copy()
        # The first row below the head is preserved from the same source jet.
        first_half = connected[144:216, 24:120].copy()
        body_and_core = np.concatenate((first_half, first_half[::-1]), axis=0)
        # No offline roll: phase and upward flow are inherited from generated frames.
        bright = ((body_and_core[:, :, :3] == palette[3]).all(axis=2)
                  | (body_and_core[:, :, :3] == palette[4]).all(axis=2)
                  | (body_and_core[:, :, :3] == palette[5]).all(axis=2))
        bright &= body_and_core[:, :, 3] > 0
        bright[:, :34] = False
        bright[:, 62:] = False
        core = np.zeros_like(body_and_core)
        core[bright] = body_and_core[bright]
        body = body_and_core.copy()
        body[bright] = 0
        combined = np.array(Image.alpha_composite(Image.fromarray(body),
                                                  Image.fromarray(core)))
        assert np.array_equal(combined, body_and_core), 'Layer extraction changed pixels'
        assert not np.any((body[:, :, 3] > 0) & (core[:, :, 3] > 0))
        assert np.array_equal(body[0], body[-1])
        assert np.array_equal(core[0], core[-1])
        assert np.array_equal(combined[0], connected[144, 24:120])
        assert np.array_equal(head[-1, 24:120], connected[143, 24:120])
        for part in (head, body, core):
            visible = part[part[:, :, 3] > 0]
            colors = {tuple(c) for c in np.unique(visible[:, :3], axis=0)}
            assert colors.issubset(palette_set)
            assert set(np.unique(part[:, :, 3])).issubset(set(ALPHA_LEVELS))
            assert bounds(part), f'Frame {frame} has empty material part'
        source_joint_difference = row_difference(connected[143, 24:120],
                                                 connected[144, 24:120])
        output_joint_difference = row_difference(head[-1, 24:120], combined[0])
        assert source_joint_difference == output_joint_difference
        differences = np.abs(np.diff(combined.astype(np.int16), axis=0)).mean(axis=(1, 2))
        head_sheet.paste(Image.fromarray(head), (cx * 144, cy * 144))
        body_sheet.paste(Image.fromarray(body), (cx * 96, cy * 144))
        core_sheet.paste(Image.fromarray(core), (cx * 96, cy * 144))
        head_outside_neck = np.concatenate((head[-1, :24], head[-1, 120:]), axis=0)
        frame_records.append({
            'frame': frame,
            'headBounds': bounds(head),
            'firstInkRow': bounds(head)[1],
            'bodyBounds': bounds(body),
            'coreBounds': bounds(core),
            'headRowWidths': width_range(head),
            'bodyRowWidths': width_range(combined),
            'coreRowWidths': width_range(core),
            'sourceNeckAdjacentRgbaDifference': source_joint_difference,
            'outputNeckAdjacentRgbaDifference': output_joint_difference,
            'neckUnchangedBySplitting': True,
            'neckOutsideBodyCropVisiblePixels': int(np.count_nonzero(head_outside_neck[:, 3])),
            'repeatFirstLastRgbaDifference': row_difference(combined[0], combined[-1]),
            'mirrorSeamAdjacentRgbaDifference': row_difference(combined[71], combined[72]),
            'meanAdjacentRowRgbaDifference': float(differences.mean()),
            'maxAdjacentRowRgbaDifference': float(differences.max()),
            'headAlphaValues': sorted(int(x) for x in np.unique(head[:, :, 3])),
            'bodyAlphaValues': sorted(int(x) for x in np.unique(body[:, :, 3])),
            'coreAlphaValues': sorted(int(x) for x in np.unique(core[:, :, 3])),
            'flowLeft': {'x': 34, 'y': 72},
            'flowRight': {'x': 62, 'y': 72},
        })

    head_sheet.save(draft_dir / 'eruption-connected-head.png')
    body_sheet.save(draft_dir / 'eruption-connected-body.png')
    core_sheet.save(draft_dir / 'eruption-connected-core.png')
    print(json.dumps({
        'status': 'draft-preview-only',
        'sourceAtlasSize': [sw, sh],
        'sourceCellSize': [source_cell_width, source_cell_height],
        'uniformScale': scale,
        'uniformScaledSize': scaled_size,
        'sharedOffset': offset,
        'connectedFrameSize': FRAME_SIZE,
        'headFrameSize': [144, 144],
        'bodyCoreFrameSize': [96, 144],
        'headPivot': {'x': 72, 'y': 16},
        'bodyCorePivot': {'x': 48, 'y': 72},
        'headJoinRow': 144,
        'columns': 4, 'rows': 2, 'frameCount': 8,
        'durationsMs': [80] * 8,
        'scale': {'numerator': 25, 'denominator': 12},
        'blendMode': 'normal',
        'coreOverlapsBodyPixels': False,
        'classification': 'modified',
        'origin': 'One built-in reference-edited connected steam atlas',
        'frameData': frame_records,
    }, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('generated_path', type=Path,
                        help='Full path to the generated transparent 4 x 2 connected jet atlas')
    make(parser.parse_args().generated_path)
