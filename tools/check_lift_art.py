"""Check real asset opacity and construct an offline assembly QA sheet.
This is NOT a game capture or gameplay acceptance evidence.
"""
from pathlib import Path
import json
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
base=ROOT/'assets/images/rework/full-port/lift-doors'
specs=json.loads((base/'geometry.json').read_text())
sheet=Image.new('RGBA',(720,180))
for column,(width,g) in enumerate(specs.items()):
    cabin=Image.open(base/f'{width}-cabin.png').convert('RGBA')
    front=Image.open(base/f'{width}-frame.png').convert('RGBA')
    opaque=Image.new('RGBA',cabin.size)
    for side,x in [('left',g['left']),('right',g['right']-g['leafWidth'])]:
        door=Image.open(base/f'{width}-{side}.png').convert('RGBA')
        assert door.getchannel('A').getextrema()==(255,255), f'{width}: transparent metal door'
        opaque.alpha_composite(door,(x,g['top']))
    aperture=(g['left'],g['top'],g['right'],g['floor'])
    assert opaque.crop(aperture).getchannel('A').getextrema()==(255,255),'Closed gap'
    assert front.crop(aperture).getchannel('A').getextrema()==(0,0),'Frame blocks the open passage'
    cabin.alpha_composite(opaque);cabin.alpha_composite(front)
    sheet.alpha_composite(cabin,(column*240,160-g['floor']))
out=ROOT/'docs/map-rework/lift-door-review'
out.mkdir(exist_ok=True)
sheet.save(out/'Lift-asset-assembly-NOT-live.png')
print('PASS three opaque door apertures; no centre/edge holes; open frame clears aperture. Offline assembly saved, not a live screenshot.')
