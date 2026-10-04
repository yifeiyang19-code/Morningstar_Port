"""Validate native delivery format and approved raster identity, not game behavior."""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1]
m=json.loads((R/'manifest.json').read_text(encoding='utf-8'))
ids=[s['id'] for s in m['sheets']];assert len(ids)==len(set(ids))
byid={s['id']:s for s in m['sheets']}
intentional={('eruption-outer-fade',7),('eruption-core-fade',7)}
for s in m['sheets']:
 p=R/s['file'];assert p.is_file() and not Path(s['file']).is_absolute() and '..' not in Path(s['file']).parts and 'draft' not in Path(s['file']).parts
 im=Image.open(p);assert im.mode=='RGBA';assert im.size==(s['frameWidth']*s['columns'],s['frameHeight']*s['rows']);assert max(im.size)<=2048
 assert s['margin']==s['spacing']==0 and s['scale']=={'numerator':25,'denominator':12}
 assert 0<=s['pivot']['x']<=s['frameWidth'] and 0<=s['pivot']['y']<=s['frameHeight']
 a=np.array(im);frames=m['frameData'][s['id']];assert len(frames)==s['frameCount'];assert [v['frame'] for v in frames]==list(range(s['frameCount']))
 if s['id'].startswith('eruption-'):
  assert p.read_bytes()==(R/'draft'/p.name).read_bytes()
  palette=np.array(Image.open(R/s['palette']).convert('RGB')).reshape(-1,3)
  assert {tuple(c) for c in np.unique(a[a[:,:,3]>0,:3],axis=0)}<={tuple(c) for c in palette}
  assert set(np.unique(a[:,:,3]))<={0,32,64,96,128,160,192,224,240,255}
 if s['id'].startswith('generated-nozzle-'):
  check=json.loads((R/'draft/generated-nozzle-package-check.json').read_text(encoding='utf-8'))
  entry=next(v for v in check['newSheets'] if v['id']==s['id'])
  assert p.read_bytes()==(R/entry['draft']).read_bytes()
  assert hashlib.sha256(p.read_bytes()).hexdigest()==entry['sha256']
  assert s['frameCount']==s['columns']==s['rows']==1 and s['pivot']=={'x':48,'y':32}
  assert s['alphaMode']=='blended' and s['blendMode']=='normal' and s['stretch']=='none'
  palette=np.array(Image.open(R/s['palette']).convert('RGB')).reshape(-1,3)
  assert {tuple(c) for c in np.unique(a[a[:,:,3]>0,:3],axis=0)}<={tuple(c) for c in palette}
  assert set(np.unique(a[:,:,3]))<={0,32,64,96,128,192,255}
 for i,f in enumerate(frames):
  x=(i%s['columns'])*s['frameWidth'];y=(i//s['columns'])*s['frameHeight'];cell=im.crop((x,y,x+s['frameWidth'],y+s['frameHeight']));b=cell.getbbox()
  expected={'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0}
  assert f['bounds']==expected,(s['id'],i)
  if not b:assert (s['id'],i) in intentional
  assert isinstance(f['sockets'],dict) and isinstance(f['contacts'],list)
  for sock in f['sockets'].values():assert 0<=sock['x']<=s['frameWidth'] and 0<=sock['y']<=s['frameHeight']
  if s['id'] in ['eruption-outer-pulse','eruption-core-pulse','eruption-outer-fade','eruption-core-fade']:assert np.array_equal(np.array(cell)[0],np.array(cell)[-1])
 for i in range(s['frameCount'],s['columns']*s['rows']):
  x=(i%s['columns'])*s['frameWidth'];y=(i//s['columns'])*s['frameHeight'];assert im.crop((x,y,x+s['frameWidth'],y+s['frameHeight'])).getbbox() is None
animids=[v['id'] for v in m['animations']];assert len(animids)==len(set(animids))
for v in m['animations']:
 assert len(v['frames'])==len(v['durationsMs']) and all(t>0 for t in v['durationsMs'])
 assert v['sheet'] in byid and all(0<=i<byid[v['sheet']]['frameCount'] for i in v['frames'])
 assert isinstance(v['loop'],bool) and isinstance(v['holdLast'],bool)
assert m['status']=='user-approved' and m['authorizedForCoreIntegration'] is True
for n in ['steam-static-preview.json']:
 v=json.loads((R/'draft'/n).read_text(encoding='utf-8'))
 for file,h in v['lockedStaticHashes'].items():assert hashlib.sha256((R/file).read_bytes()).hexdigest()==h,file
if (R/'draft/generated-nozzle-package-check.json').exists():
 v=json.loads((R/'draft/generated-nozzle-package-check.json').read_text(encoding='utf-8'))
 for n,h in v['existingSheetHashes'].items():assert hashlib.sha256((R/n).read_bytes()).hexdigest()==h,n
 approval=json.loads((R/'draft/generated-nozzle-preview.json').read_text(encoding='utf-8'))
 assert approval['status']=='user-approved' and approval['authorizedForCoreIntegration'] is True
 for n,h in approval['lockedStaticHashes'].items():assert hashlib.sha256((R/'draft'/n).read_bytes()).hexdigest()==h,n
 for e in v['newSheets']:
  a=next(x for x in m['animations'] if x['id']==e['id']);assert a['frames']==[0] and not a['loop'] and a['holdLast']
  assert next(x for x in m['sources'] if e['file'] in x['files'])['classification']==e['classification']
print(json.dumps({'sheets':len(ids),'frames':sum(s['frameCount'] for s in m['sheets']),'animations':len(animids),'newEruptionPngIdentical':True,'allBoundsAndPathsValid':True,'staticHashesLocked':True}))
