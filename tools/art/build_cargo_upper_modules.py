"""Extract approved upper modules; image crops only, no drawn geometry."""
from pathlib import Path
import json
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets/images/rework/cargo-upper-final';OUT.mkdir(parents=True,exist_ok=True)
source='docs/map-rework/cargo-whole/upper-art/Cargo-upper-material-concept-adjusted.png'
im=Image.open(ROOT/source).convert('RGBA')
modules=[]
for name,box in [('portal-beam',(777,208,1185,246)),('portal-left',(777,254,808,584)),('portal-right',(1151,254,1182,584)),('upper-wall',(0,0,530,968)),('upper-post',(777,315,808,555)),('upper-yellow-large',(1423,340,1667,582))]:
 part=im.crop(box);part.save(OUT/(name+'.png'))
 modules.append(dict(name=name,file=name+'.png',pixels=list(part.size),source=source,crop=box,method='approved-image crop, no stretching or line drawing',states=['intact'],movingParts=[]))
manifest=dict(status='å·²å®žçŽ°å¾…éªŒæ”¶',approvedConcept='2026-09-29 Cargo upper adjusted concept',scope=[3232,1856,4000,2240],pixelScale='25/12',reuse='../cargo-lower-final/manifest.json',reusedModules=['crate-blue','crate-red','crate-yellow','crate-damaged','beam','joint','post','foot','lamp','halo'],modules=modules)
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('Extracted',len(modules),'upper image modules')
