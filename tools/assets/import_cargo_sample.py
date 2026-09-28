"""Copy the selected licensed sprites intact; keep source provenance and dimensions."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'tmp/cargo-asset-review'
OUT = ROOT / 'assets/images/rework/cargo-sample'
OUT.mkdir(parents=True, exist_ok=True)
records = []

def copy(source, name):
    target = OUT / name
    shutil.copy2(source, target)
    record = {'file': name, 'source': source.relative_to(SOURCE).as_posix(),
              'sha256': hashlib.sha256(target.read_bytes()).hexdigest()}
    if target.suffix == '.png':
        with Image.open(target) as im:
            record['width'], record['height'] = im.size
    records.append(record)

for n in range(1, 31):
    copy(SOURCE / f'seaport/3 Objects/1 Cargos/{n}.png', f'cargo-{n:02}.png')
for n in range(1, 10):
    copy(SOURCE / f'seaport/3 Objects/4 Overhead crane/1 Base/Tile{n}.png', f'crane-{n}.png')
for source, name in [
    ('seaport/3 Objects/4 Overhead crane/1 Base/Base.png', 'crane-base.png'),
    ('seaport/3 Objects/4 Overhead crane/2 Cart/Move.png', 'crane-trolley.png'),
    ('seaport/3 Objects/4 Overhead crane/3 Grab/1Grab.png', 'crane-grab.png'),
    ('seaport/3 Objects/4 Overhead crane/3 Grab/Rope1.png', 'crane-rope.png'),
    ('seaport/3 Background/Night/Background.png', 'night.png'),
    ('bridge/1 Tiles/Bridge_tileset.png', 'bridge.png'),
    ('bridge/License.txt', 'bridge-license.txt'),
    ('seaport/license.txt', 'seaport-license.txt'),
]:
    copy(SOURCE / source, name)
(OUT / 'manifest.json').write_text(json.dumps({
    'sources': [
        {'name': 'Free Seaport Tileset', 'url': 'https://free-game-assets.itch.io/free-seaport-tileset-3232-pixel-art-for-platformer'},
        {'name': 'Bridge Constructor Tileset', 'url': 'https://free-game-assets.itch.io/bridge-constructor-tileset-pixel-art', 'ownership': 'Purchased CraftPix 10-Year Anniversary bundle'},
    ], 'license': 'https://craftpix.net/file-licenses/',
    'pixelEdits': False, 'files': records
}, indent=2), encoding='utf-8')
print(f'Copied {len(records)} original files to {OUT}')
