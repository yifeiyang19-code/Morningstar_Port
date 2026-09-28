from pathlib import Path
from PIL import Image
from collections import Counter
import hashlib, json

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/map-rework'
def scan(folder):
    rows=[]
    for p in sorted(folder.rglob('*.png')):
        with Image.open(p) as im:
            rgba=im.convert('RGBA')
            rows.append({'path':p.relative_to(ROOT).as_posix(),'width':im.width,'height':im.height,
                         'rgbaHash':hashlib.sha256(str(im.size).encode()+rgba.tobytes()).hexdigest()})
    sizes=Counter(f"{x['width']}x{x['height']}" for x in rows)
    return {'files':len(rows),'uniquePixelImages':len({x['rgbaHash'] for x in rows}),
            'sizes':dict(sizes.most_common()),'items':rows}
sets={name:scan(ROOT/folder) for name,folder in {
 'p6':'assets/tiles/p6-input','seaport':'tmp/cargo-asset-review/seaport',
 'bridge':'tmp/cargo-asset-review/bridge','cargoSample':'assets/images/rework/cargo-sample',
 'p7':'assets/images/rework/p7','boss':'assets/images/boss','player':'assets/images/player',
 'brothers':'assets/images/brothers','drone':'assets/images/drone','effects':'assets/images/effects'}.items()}
for name in ['seaport','bridge']:
    group=Counter(str(Path(x['path']).parent.relative_to(Path('tmp/cargo-asset-review')/name)) for x in sets[name]['items'])
    sets[name]['directoryCounts']=dict(group)
# Count original source images once: copied sample files are not extra inventory.
source_names=['p6','seaport','bridge']
originals=[x for name in source_names for x in sets[name]['items']]
catalog=json.loads((OUT/'CraftPix-owned-catalog.json').read_text(encoding='utf-8-sig'))
result={'date':'2026-09-27','scope':'Workspace assets plus two unpacked source packs; not the entire purchased catalog.',
 'units':'PNG files are not module counts; atlases, examples, variations and frames may overlap.',
 'sourcePngCount':len(originals),'uniqueSourcePixelImages':len({x['rgbaHash'] for x in originals}),
 'ownedCatalogItems':len(catalog['items']),'sets':sets}
(OUT/'Full-port-asset-inventory-v1.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:{'png':v['files'],'uniquePixels':v['uniquePixelImages'],'topSizes':list(v['sizes'].items())[:5]} for k,v in sets.items()},ensure_ascii=False,indent=2))
print('Original source PNGs:',result['sourcePngCount'],'unique pixel images:',result['uniqueSourcePixelImages'])
