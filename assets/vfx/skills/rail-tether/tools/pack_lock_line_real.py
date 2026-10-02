"""Package captured FullPortScene PNGs without changing their composition.

Usage: python pack_lock_line_real.py <temporary-capture-directory> [output-stem]
The only outputs are five preview files in ../draft/; the default stem is lock-line-real.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
import statistics
import sys
from pathlib import Path

from PIL import Image


CANVAS = (1920, 1080)
ZOOM = 0.48
MIN_SAMPLE_MS = 100
MAX_FILE_BYTES = 50 * 1024 * 1024
PACKAGE = Path(__file__).resolve().parents[1]
OUTPUT = PACKAGE / "draft"
OUTPUT_NAMES = (
    "lock-line-real.gif",
    "lock-line-real-quarter-speed.gif",
    "lock-line-real-preview.png",
    "lock-line-real-gray.png",
    "lock-line-real-preview.json",
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def finite(value):
    return isinstance(value, (int, float)) and math.isfinite(value)


def flash(frame):
    return any(line.get("phase") == "flash" for line in frame.get("lines", []))


def png_path(capture_dir, frame):
    return capture_dir / (str(frame["index"]).zfill(4) + ".png")


def read_rgb(file):
    with Image.open(file) as image:
        require(image.size == CANVAS, "Captured frame must be 1920x1080: " + file.name)
        require(image.mode in ("RGB", "RGBA"), "Captured frame must be RGB or opaque RGBA: " + file.name)
        if image.mode == "RGBA":
            require(image.getchannel("A").getextrema() == (255, 255), "Captured frame has transparency: " + file.name)
        return image.convert("RGB")


def source_position(frame, line, zoom):
    position = line.get("sourceCanvas")
    if isinstance(position, dict) and finite(position.get("x")) and finite(position.get("y")):
        return float(position["x"]), float(position["y"])
    ray, view = line.get("ray", {}), frame.get("worldView", {})
    if all(finite(value) for value in (ray.get("x"), ray.get("y"), view.get("x"), view.get("y"))):
        return (ray["x"] - view["x"]) * zoom, (ray["y"] - view["y"]) * zoom
    return None


def source_size(meta, line, zoom):
    for crate in meta.get("fixture", {}).get("candidates", []):
        if crate.get("id") == line.get("crateId") and finite(crate.get("w")) and finite(crate.get("h")):
            return crate["w"] * zoom, crate["h"] * zoom
    return None


def preview_score(meta, frame, zoom):
    locks = [line for line in frame.get("lines", []) if line.get("phase") == "lock"]
    visible, complete, best_margin = 0, 0, -float("inf")
    for line in locks:
        position = source_position(frame, line, zoom)
        if position is None:
            continue
        x, y = position
        if not (0 <= x < CANVAS[0] and 0 <= y < CANVAS[1]):
            continue
        visible += 1
        size = source_size(meta, line, zoom)
        half_w, half_h = (size[0] / 2, size[1] / 2) if size else (0, 0)
        margin = min(x - half_w, CANVAS[0] - x - half_w, y - half_h, CANVAS[1] - y - half_h)
        if size and margin >= 0:
            complete += 1
        best_margin = max(best_margin, margin)
    # A complete source box is preferred, then source centres and distance from canvas edges.
    return complete, visible, best_margin, len(locks)


def select_frames(frames):
    selected, last_at = [], -float("inf")
    for number, frame in enumerate(frames):
        if number == 0 or number == len(frames) - 1 or flash(frame) or frame["at"] - last_at >= MIN_SAMPLE_MS - 1e-6:
            selected.append(frame)
            last_at = frame["at"]
    require(any(flash(frame) for frame in selected), "No actual flash frame was retained")
    return selected


def gif_duration(milliseconds):
    # GIF time is centiseconds; use explicit half-up rounding, rather than Python's even rounding.
    return max(10, int(math.floor(milliseconds / 10 + 0.5)) * 10)


def durations(meta, frames, selected):
    raw_gaps = [b["at"] - a["at"] for a, b in zip(frames, frames[1:]) if b["at"] > a["at"]]
    final_gap = meta.get("recordingDurationMs", meta.get("clock", frames[-1]["at"])) - selected[-1]["at"]
    inferred_tail = not finite(final_gap) or final_gap <= 0
    if inferred_tail:
        final_gap = statistics.median(raw_gaps) if raw_gaps else MIN_SAMPLE_MS
    actual = [b["at"] - a["at"] for a, b in zip(selected, selected[1:])] + [final_gap]
    return actual, [gif_duration(gap) for gap in actual], inferred_tail


def build_palette(capture_dir, selected):
    reserved = [(255, 244, 224), (255, 255, 255)]
    danger_file = PACKAGE / "palettes" / "danger.png"
    if danger_file.exists():
        with Image.open(danger_file) as image:
            rgba = image.convert("RGBA")
            pixels = rgba.get_flattened_data() if hasattr(rgba, "get_flattened_data") else rgba.getdata()
            reserved.extend(pixel[:3] for pixel in pixels if pixel[3])
    reserved = list(dict.fromkeys(reserved))
    require(len(reserved) <= 64, "Danger palette leaves too few colours for the actual scene")
    # Small copies are used only for palette analysis. Output frames retain all original pixels.
    sample_ids = set(round(i * (len(selected) - 1) / max(1, min(48, len(selected)) - 1)) for i in range(min(48, len(selected))))
    sample_ids.update(i for i, frame in enumerate(selected) if flash(frame))
    sample_ids = sorted(sample_ids)
    sample = Image.new("RGB", (480, 270 * len(sample_ids)))
    for row, number in enumerate(sample_ids):
        with read_rgb(png_path(capture_dir, selected[number])) as image:
            sample.paste(image.resize((480, 270), Image.Resampling.NEAREST), (0, row * 270))
    ordinary = sample.quantize(colors=256 - len(reserved), method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    raw = ordinary.getpalette()
    colours = reserved + [tuple(raw[offset:offset + 3]) for offset in range(0, 768, 3) if tuple(raw[offset:offset + 3]) not in reserved]
    colours = list(dict.fromkeys(colours))[:256]
    colours.extend([(0, 0, 0)] * (256 - len(colours)))
    palette = Image.new("P", (1, 1))
    palette.putpalette([channel for colour in colours for channel in colour])
    return palette, reserved


def quantize_frames(capture_dir, selected, timing, palette):
    images, holds, groups, hashes = [], [], [], []
    for frame, duration in zip(selected, timing):
        file = png_path(capture_dir, frame)
        with read_rgb(file) as image:
            quantized = image.quantize(palette=palette, dither=Image.Dither.NONE)
        digest = hashlib.sha256(quantized.tobytes()).hexdigest()
        # Combine only pixel-identical consecutive frames; retain their real capture metadata.
        if hashes and digest == hashes[-1]:
            holds[-1] += duration
            groups[-1].append(frame)
            quantized.close()
        else:
            images.append(quantized)
            holds.append(duration)
            groups.append([frame])
            hashes.append(digest)
    require(images, "No frames to encode")
    return images, holds, groups


def encode_and_check(images, holds):
    normal_file, slow_file = OUTPUT / OUTPUT_NAMES[0], OUTPUT / OUTPUT_NAMES[1]
    common = dict(save_all=True, append_images=images[1:], loop=0, disposal=1, optimize=True)
    images[0].save(normal_file, duration=holds, **common)
    images[0].save(slow_file, duration=[duration * 4 for duration in holds], **common)
    normal_total, slow_total = 0, 0
    with Image.open(normal_file) as normal, Image.open(slow_file) as slow:
        require(normal.size == slow.size == CANVAS, "Encoded GIF canvas size changed")
        require(normal.n_frames == slow.n_frames == len(images), "Encoded frame count changed unexpectedly")
        for number, expected in enumerate(images):
            normal.seek(number)
            slow.seek(number)
            expected_rgb = expected.convert("RGB").tobytes()
            require(normal.convert("RGB").tobytes() == expected_rgb, "Normal GIF altered frame pixels")
            require(slow.convert("RGB").tobytes() == expected_rgb, "Slow GIF altered frame pixels")
            normal_ms, slow_ms = normal.info["duration"], slow.info["duration"]
            require(normal_ms == holds[number] and slow_ms == normal_ms * 4, "Encoded timing differs from actual rounded timing")
            normal_total += normal_ms
            slow_total += slow_ms
    require(slow_total == normal_total * 4, "Total slow duration is not four times normal")
    return normal_total, slow_total


def main():
    global OUTPUT_NAMES
    require(len(sys.argv) in (2, 3), "Usage: pack_lock_line_real.py <capture-directory> [output-stem]")
    if len(sys.argv) == 3:
        stem = sys.argv[2]
        require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", stem) is not None, "Output stem must be a simple local name")
        OUTPUT_NAMES = (stem + ".gif", stem + "-quarter-speed.gif", stem + "-preview.png", stem + "-gray.png", stem + "-preview.json")
    capture_dir = Path(sys.argv[1]).resolve()
    manifest_file = capture_dir / "capture.json"
    meta = json.loads(manifest_file.read_text(encoding="utf-8-sig"))
    frames = meta.get("frames", [])
    require(isinstance(frames, list) and len(frames) >= 20, "Capture requires at least twenty actual frames; sparse snapshot previews are not accepted")
    canvas = meta.get("canvas", meta.get("camera", {}).get("canvas"))
    zoom = meta.get("zoom", meta.get("camera", {}).get("zoom"))
    require(canvas == list(CANVAS) and finite(zoom) and abs(zoom - ZOOM) < 1e-9, "Capture must use the formal 1920x1080 / 0.48 camera")
    seen = set()
    for number, frame in enumerate(frames):
        require(isinstance(frame.get("index"), int) and frame["index"] >= 0 and frame["index"] not in seen, "Frame indices must be unique nonnegative integers")
        require(finite(frame.get("at")) and finite(frame.get("elapsed")), "Capture frame clocks must be finite")
        require(number == 0 or frame["at"] > frames[number - 1]["at"], "Capture frame encounter clocks must strictly increase")
        require(isinstance(frame.get("lines"), list), "Frame must include actual line records")
        require(png_path(capture_dir, frame).is_file(), "Missing actual PNG: " + png_path(capture_dir, frame).name)
        seen.add(frame["index"])
    require(any(flash(frame) for frame in frames), "Capture contains no actual white-flash record")
    lock_frames = [frame for frame in frames if any(line.get("phase") == "lock" for line in frame["lines"])]
    require(lock_frames, "Capture contains no actual lock frame")
    preview = max(lock_frames, key=lambda frame: preview_score(meta, frame, zoom))
    score = preview_score(meta, preview, zoom)
    selected = select_frames(frames)
    actual_gaps, timing, inferred_tail = durations(meta, frames, selected)
    palette, reserved = build_palette(capture_dir, selected)
    images, holds, groups = quantize_frames(capture_dir, selected, timing, palette)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    normal_total, slow_total = encode_and_check(images, holds)
    shutil.copyfile(png_path(capture_dir, preview), OUTPUT / OUTPUT_NAMES[2])
    with read_rgb(png_path(capture_dir, preview)) as image:
        image.convert("L", (0.2126, 0.7152, 0.0722, 0)).save(OUTPUT / OUTPUT_NAMES[3])
    issues = list(meta.get("knownIssues", []))
    if score[0] == 0:
        issues.append("No captured lock frame has a fully visible source box; the most visible real source frame was selected without reframing.")
    if score[1] == 0:
        issues.append("No captured lock source centre is inside the canvas, or source coordinates are missing.")
    if inferred_tail:
        issues.append("Capture omitted a later final clock; the final hold uses the median actual capture interval.")
    if meta.get("errors"):
        issues.append({"captureErrors": meta["errors"]})
    preview_meta = {
        "status": "implemented-awaiting-review",
        "scope": "Actual FullPortScene capture preview; no user approval of the integrated skill is implied.",
        "source": {key: meta[key] for key in ("date", "provenance", "sourceRoot", "sourceCommit", "sourceHashes", "fixture", "cast", "codec", "decoderNote") if key in meta},
        "captureManifest": {"file": str(manifest_file), "sha256": hashlib.sha256(manifest_file.read_bytes()).hexdigest()},
        "camera": {"canvas": list(CANVAS), "zoom": zoom, "reframed": False, "redrawn": False},
        "capturedFrameCount": len(frames), "selectedFrameCount": len(selected), "encodedFrameCount": len(images),
        "actualFlashFrameCount": sum(flash(frame) for frame in frames),
        "retainedFlashFrameCount": sum(flash(frame) for frame in selected),
        "timing": {"source": "actual recorded media timestamps, with encounter-clock observations in capture metadata", "samplingMinimumMs": MIN_SAMPLE_MS, "allFlashFramesRetained": True,
                   "rounding": "each actual selected frame interval rounded half-up to 10ms; slow holds are exactly four times normal",
                   "actualSelectedIntervalsMs": actual_gaps, "normalDurationMs": normal_total, "quarterSpeedDurationMs": slow_total},
        "encodedFrames": [{"sourceIndices": [frame["index"] for frame in group], "at": group[0]["at"], "elapsed": group[0]["elapsed"],
                           "normalDurationMs": hold, "quarterSpeedDurationMs": hold * 4, "hasActualFlashRecord": any(flash(frame) for frame in group)}
                          for group, hold in zip(groups, holds)],
        "palette": {"colours": 256, "sharedAcrossAllFrames": True, "dither": False, "reservedDangerAndWhiteColours": reserved},
        "previewFrame": {"sourceIndex": preview["index"], "at": preview["at"], "elapsed": preview["elapsed"],
                         "fullyVisibleSourceBoxes": score[0], "visibleSourceCentres": score[1], "lines": preview["lines"]},
        "gray": {"sourceIndex": preview["index"], "method": "Rec.709 coefficients applied directly to sRGB values"},
        "checks": {"canvas": list(CANVAS), "normalAndSlowPixelsIdentical": True, "slowTotalDurationRatio": 4,
                   "atLeastOneActualFlashRetained": True},
        "knownIssues": issues,
        "integrationEvidence": meta.get("integrationEvidence"),
    }
    (OUTPUT / OUTPUT_NAMES[4]).write_text(json.dumps(preview_meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    oversize = [name for name in OUTPUT_NAMES if (OUTPUT / name).stat().st_size > MAX_FILE_BYTES]
    result = {"status": "PASS", "capturedFrames": len(frames), "encodedFrames": len(images),
              "flashFramesRetained": sum(flash(frame) for frame in selected), "normalMs": normal_total,
              "quarterSpeedMs": slow_total, "previewSourceIndex": preview["index"], "over50MB": oversize}
    if oversize:
        result["warning"] = "Files exceed 50MB; do not commit without notifying the user."
    print(json.dumps(result, ensure_ascii=True, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"status": "FAIL", "error": str(error)}, ensure_ascii=True, separators=(",", ":")))
        raise SystemExit(1)
