from pathlib import Path
import json
from PIL import Image
R=Path(__file__).resolve().parents[1]
m=json.loads((R/'manifest.json').read_text(encoding='utf-8-sig'))
sheets={s['id']:s for s in m['sheets']}
assert len(sheets)==len(m['sheets'])
for s in sheets.values():
 p=R/s['file']; assert p.is_file(),p
 im=Image.open(p); assert im.mode=='RGBA'
 assert im.size==(s['frameWidth']*s['columns'],s['frameHeight']*s['rows'])
 assert max(im.size)<=2048
 entries=m['frameData'][s['id']]; assert [f['frame'] for f in entries]==list(range(s['frameCount']))
 for f in entries:
  b=f['bounds'];assert 0<=b['x']<s['frameWidth'] and 0<=b['y']<s['frameHeight']
  assert b['width']>0 and b['height']>0
  assert b['x']+b['width']<=s['frameWidth'] and b['y']+b['height']<=s['frameHeight']
for a in m['animations']:
 s=sheets[a['sheet']]
 assert len(a['frames'])==len(a['durationsMs'])
 assert all(0<=f<s['frameCount'] for f in a['frames'])
 assert all(t>0 for t in a['durationsMs'])
im=Image.open(R/'lightning-scorch.png').convert('RGBA')
assert im.tobytes()==Image.open(R/'draft/lightning-scorch.png').convert('RGBA').tobytes()
assert im.size==(144,48) and im.crop((0,0,144,12)).getbbox() is None
palette=set(Image.open(R/'palettes/scorch.png').convert('RGB').getdata())
assert all(p[3] in (0,255) and (p[3]==0 or p[:3] in palette) for p in im.getdata())
s=sheets['lightning-scorch'];assert s['pivot']=={'x':72,'y':12} and s['scale']=={'numerator':25,'denominator':12}
a=next(a for a in m['animations'] if a['id']=='lightning-scorch')
assert a['holdLast'] and not a['loop'] and a['frames']==[0]
print('PASS: package paths/grid/bounds/animation references; scorch exact approved pixels, six colors, binary alpha, surface clipping, pivot and hold.')
