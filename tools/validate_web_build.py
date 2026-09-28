#!/usr/bin/env python3
"""Pre-deploy checks for the Morningstar Port static web build."""
from __future__ import annotations

import json
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSET_RE = re.compile(r"[\"'`](assets/[A-Za-z0-9_./ -]+\.(?:png|jpg|jpeg|gif|wav|mp3|json))[\"'`]")


def fail(message: str) -> None:
    raise SystemExit(f"FAIL: {message}")


def read_png_size(path: Path) -> tuple[int, int]:
    with path.open("rb") as fh:
        signature = fh.read(24)
    if len(signature) < 24 or signature[:8] != b"\x89PNG\r\n\x1a\n":
        fail(f"Not a PNG or truncated: {path.relative_to(ROOT)}")
    return struct.unpack(">II", signature[16:24])


def merged_rects_from_layer(tilemap: dict, layer: dict) -> list[list[int]]:
    width = layer["width"]
    height = layer["height"]
    tile_width = tilemap["tilewidth"]
    tile_height = tilemap["tileheight"]
    data = layer["data"]
    occupied = [[bool(data[y * width + x]) for x in range(width)] for y in range(height)]
    visited = [[False] * width for _ in range(height)]
    rects: list[list[int]] = []

    for y in range(height):
        for x in range(width):
            if not occupied[y][x] or visited[y][x]:
                continue
            run_width = 1
            while x + run_width < width and occupied[y][x + run_width] and not visited[y][x + run_width]:
                run_width += 1
            run_height = 1
            while y + run_height < height:
                if any(
                    not occupied[y + run_height][xx] or visited[y + run_height][xx]
                    for xx in range(x, x + run_width)
                ):
                    break
                run_height += 1
            for yy in range(y, y + run_height):
                for xx in range(x, x + run_width):
                    visited[yy][xx] = True
            rects.append([
                x * tile_width,
                y * tile_height,
                run_width * tile_width,
                run_height * tile_height,
            ])
    return rects


def classify_legacy(rects: list[list[int]], tilemap: dict) -> tuple[list[list[int]], list[list[int]]]:
    tw = tilemap["tilewidth"]
    th = tilemap["tileheight"]
    world_width = tilemap["width"] * tw
    world_height = tilemap["height"] * th
    solids: list[list[int]] = []
    platforms: list[list[int]] = []

    for x, y, width, height in rects:
        touches_edge = x <= 0.5 or y <= 0.5 or x + width >= world_width - 0.5 or y + height >= world_height - 0.5
        thin_horizontal = height <= th + 0.5 and width >= tw - 0.5
        if not touches_edge and thin_horizontal:
            platforms.append([x, y, width, min(18, height)])
        else:
            solids.append([x, y, width, height])
    return solids, platforms


def main() -> None:
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    if 'id="game-container"' not in index:
        fail("index.html is missing #game-container")
    if "100vw" not in index or "100vh" not in index:
        fail("game container is not explicitly sized to the viewport")
    if "cdn.jsdelivr.net/npm/phaser@3.80.1" not in index or "cdnjs.cloudflare.com/ajax/libs/phaser/3.80.1" not in index:
        fail("Phaser CDN fallback pair is incomplete")

    missing: list[str] = []
    checked = 0
    for path in list(ROOT.rglob("*.js")) + list(ROOT.rglob("*.json")) + [ROOT / "index.html"]:
        text = path.read_text(encoding="utf-8", errors="ignore")
        for match in ASSET_RE.finditer(text):
            checked += 1
            rel = match.group(1)
            if not (ROOT / rel).is_file():
                missing.append(f"{path.relative_to(ROOT)} -> {rel}")
    if missing:
        fail("Missing case-sensitive asset references:\n  " + "\n  ".join(missing))

    # Spritesheets declared in BootScene must divide exactly into whole frames.
    boot = (ROOT / "src/Scenes/BootScene.js").read_text(encoding="utf-8")
    sheet_re = re.compile(
        r'this\.load\.spritesheet\(\s*["\']([^"\']+)["\']\s*,\s*["\']([^"\']+)["\']\s*,\s*\{\s*frameWidth:\s*(\d+)\s*,\s*frameHeight:\s*(\d+)',
        re.S,
    )
    sheets = 0
    for key, rel, fw, fh in sheet_re.findall(boot):
        path = ROOT / rel
        if not path.is_file():
            fail(f"Spritesheet {key} is missing: {rel}")
        width, height = read_png_size(path)
        fw_i, fh_i = int(fw), int(fh)
        if width % fw_i or height % fh_i:
            fail(f"Spritesheet {key} ({width}x{height}) is not divisible by frame {fw_i}x{fh_i}")
        sheets += 1

    tilemap = json.loads((ROOT / "assets/tilemaps/MorningStarPort.json").read_text(encoding="utf-8"))
    solid_layer = next((layer for layer in tilemap["layers"] if layer.get("name") == "Solid"), None)
    if not solid_layer:
        fail("MorningStarPort.json has no Solid layer")
    rects = merged_rects_from_layer(tilemap, solid_layer)
    solids, platforms = classify_legacy(rects, tilemap)
    if not solids or not platforms:
        fail("Legacy collision migration did not produce both hard blockers and one-way platforms")
    if len(platforms) < 10:
        fail(f"Unexpectedly few one-way platforms after migration: {len(platforms)}")

    print("Morningstar Port web build validation passed.")
    print(f"  Asset references checked: {checked}")
    print(f"  Spritesheets checked: {sheets}")
    print(f"  Legacy collision rects: {len(rects)} -> {len(solids)} hard blockers + {len(platforms)} one-way platforms")


if __name__ == "__main__":
    main()
