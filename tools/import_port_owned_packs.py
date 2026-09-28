"""Import the seven user-owned packs; preserve originals and public provenance only."""
from pathlib import Path
from zipfile import ZipFile
from collections import Counter
from PIL import Image
import hashlib, json, shutil

ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = Path('C:/Users/yifei/Downloads')
DEST = ROOT / 'assets/source-packs/craftpix'
PACKS = [
    ('basement', 'basement-tileset-pixel-art.zip', 'basement-tileset-pixel-art'),
    ('sewerage', 'Sewerage Platformer Tileset.zip', 'sewerage-platformer-tileset-pixel-art'),
    ('doors', 'doors-and-portals-pixel-art-asset-pack.zip', 'doors-and-portals-pixel-art-asset-pack'),
    ('energy', 'energy-sources-for-cyberpunk-pixel-platformers.zip', 'energy-sources-for-cyberpunk-pixel-platformers'),
    ('dump', 'dump-2d-tileset-pixel-art.zip', 'dump-2d-tileset-pixel-art'),
    ('city', 'pixel-art-game-city-backgrounds.zip', 'game-city-backgrounds-pixel-art'),
    ('station', 'space-station-pixel-art-backgrounds.zip', 'space-station-pixel-art-backgrounds'),
]

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

result = {'date': '2026-09-27', 'purchase': 'CraftPix 10-Year Anniversary Game Assets Bundle',
          'scope': 'Seven newly downloaded owned packs. File counts are not approved module counts.', 'packs': []}
for slug, filename, product in PACKS:
    source = DOWNLOADS / filename
    folder = DEST / slug
    folder.mkdir(parents=True, exist_ok=True)
    archive = folder / filename
    if not archive.exists():
        shutil.copy2(source, archive)
    assert digest(source) == digest(archive), filename
    extracted = folder / 'original'
    extracted.mkdir(exist_ok=True)
    with ZipFile(archive) as z:
        assert z.testzip() is None, filename
        for member in z.infolist():
            target = (extracted / member.filename).resolve()
            assert target.is_relative_to(extracted.resolve()), member.filename
        z.extractall(extracted)
    files = [p for p in extracted.rglob('*') if p.is_file() and '__MACOSX' not in p.parts and not p.name.startswith('._') and p.name != '.DS_Store']
    images = []
    for p in files:
        if p.suffix.lower() != '.png':
            continue
        with Image.open(p) as im:
            rgba = im.convert('RGBA')
            images.append({'path': p.relative_to(ROOT).as_posix(), 'width': im.width,
                           'height': im.height, 'sha256': digest(p),
                           'pixelHash': hashlib.sha256(str(im.size).encode() + rgba.tobytes()).hexdigest()})
    row = {'id': slug, 'publicUrl': 'https://free-game-assets.itch.io/' + product,
           'archive': archive.relative_to(ROOT).as_posix(), 'archiveSha256': digest(archive),
           'files': len(files), 'png': len(images), 'uniquePixelImages': len({i['pixelHash'] for i in images}),
           'formats': dict(Counter(p.suffix.lower() for p in files)),
           'imageSizes': dict(Counter(f"{i['width']}x{i['height']}" for i in images)),
           'licenses': [p.relative_to(ROOT).as_posix() for p in files if 'licen' in p.name.lower()],
           'images': images}
    result['packs'].append(row)
    print(json.dumps({k:v for k,v in row.items() if k not in ['images','imageSizes','archiveSha256','licenses']},ensure_ascii=False))
result['totalPNG'] = sum(p['png'] for p in result['packs'])
result['uniquePixelImages'] = len({i['pixelHash'] for p in result['packs'] for i in p['images']})
(ROOT / 'docs/map-rework/Owned-packs-inspection-v1.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print('total',result['totalPNG'],'unique',result['uniquePixelImages'])
