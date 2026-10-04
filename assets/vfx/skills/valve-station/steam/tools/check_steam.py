from pathlib import Path
from PIL import Image
import numpy as np,hashlib,json
P=Path(__file__).resolve().parents[1];ROOT=P.parents[4];E=ROOT/'artifacts/1010/valve-steam'
m=json.loads((P/'manifest.json').read_text(encoding='utf8'));old=json.loads((P/'source/approved-shaft-manifest.json').read_text(encoding='utf8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert m['authorizedForCoreIntegration'] is False and m['runtimeVisualApproved'] is False
assert m['review']['technicalPreviewAuthorized'] is False and m['review']['dynamicVisualApproved'] is False
S={x['id']:x for x in m['sheets']};O={x['id']:x for x in old['sheets']};ALPHA={0,32,64,96,128,160,192,224,240,255}
def frame(id,n,source=False):
 s=(O if source else S)[id]; im=Image.open(P/('source' if source else '')/s['file']).convert('RGBA');w=s['frameWidth'];h=s['frameHeight'];c=s['columns'];return np.array(im.crop(((n%c)*w,(n//c)*h,(n%c+1)*w,(n//c+1)*h)))
assert m['runtimePreviewAuthorized'] is False and m['offlinePreviewOnly'] is True
report={'scope':'candidate bitmap readback; not user visual approval or runtime FPS','counts':{'sheets':len(S),'frames':sum(x['frameCount'] for x in S.values()),'animations':len(m['animations'])},'assets':[],'sourceHashesUnchanged':True,'authorization':{'authorizedForCoreIntegration':False,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False,'offlinePreviewOnly':True}}
for s in S.values():
 p=P/s['file'];a=np.array(Image.open(p).convert('RGBA'));w=s['frameWidth'];h=s['frameHeight'];pal=Image.open(P/s['palette']).convert('RGBA');colors=set(map(tuple,np.array(pal)[:,:,:3].reshape(-1,3)))
 assert a.shape[:2]==(h*s['rows'],w*s['columns']) and max(a.shape[:2])<=2048
 assert sha(p)==s['pngSha256'] and s['stretch']=='none' and s['scale']=={'numerator':25,'denominator':12}
 assert set(np.unique(a[:,:,3]))<=ALPHA and set(map(tuple,np.unique(a[a[:,:,3]>0,:3],axis=0)))<=colors
 widths=[];digests=[]
 for i in range(s['frameCount']):
  f=frame(s['id'],i);q=np.where(f[:,:,3]>0); b=m['frameData'][s['id']][i]['bounds'];actual={'x':int(q[1].min()),'y':int(q[0].min()),'width':int(q[1].max()-q[1].min()+1),'height':int(q[0].max()-q[0].min()+1)} if len(q[0]) else {'x':0,'y':0,'width':0,'height':0};assert actual==b
  assert m['frameData'][s['id']][i]['sockets']['origin']==s['pivot'];widths.append(actual['width']);digests.append(hashlib.sha256(f.tobytes()).hexdigest())
 for i in range(s['frameCount'],s['rows']*s['columns']):
  assert not a[(i//s['columns'])*h:(i//s['columns']+1)*h,(i%s['columns'])*w:(i%s['columns']+1)*w,3].any()
 report['assets'].append({'id':s['id'],'visibleWidths':widths,'uniquePhaseBitmaps':len(set(digests)),'paletteAndAlphaOK':True,'fixedPivot':s['pivot']})
for anim in m['animations']:
 assert len(anim['frames'])==len(anim['durationsMs']) and all(t>0 for t in anim['durationsMs']);assert all(0<=i<S[anim['sheet']]['frameCount'] for i in anim['frames'])
body={}
for owner in ['player','boss']:
 overlap=[];seams=[];shapes=[]
 for i in range(8):
  out=frame(owner+'-vent-outer-loop',i);core=frame(owner+'-vent-core-loop',i);overlap.append(int(np.count_nonzero((out[:,:,3]>0)&(core[:,:,3]>0))))
  for part,arr in [('outer',out),('core',core)]:
   assert np.array_equal(arr[0],arr[-1]);seams.append(int(np.abs(arr[0].astype(int)-arr[-1].astype(int)).sum()))
   expected=frame('eruption-'+part+'-pulse',i,True)[1::2,1::2,3]>0;expected[-1]=expected[0];shapes.append(int(np.count_nonzero(expected!=(arr[:,6:66,3]>0))))
  for name,origin in [('root','eruption-root-vapor-loop'),('head','eruption-head-loop')]:
   actual=frame(owner+'-vent-'+name+'-loop',i)[:,:,3]>0;expected=frame(origin,i,True)[1::2,1::2,3]>0
   if name=='head':actual=actual[:,3:93]
   assert np.array_equal(actual,expected)
 assert max(overlap)==0 and max(seams)==0 and max(shapes)==0
 assert not frame(owner+'-leak-close',5)[:,:,3].any() and not frame(owner+'-residue',5)[:,:,3].any()
 body[owner]={'samePhaseOuterCoreMaskOverlapPixels':overlap,'firstLastRowRGBAAbsoluteDifferenceMax':max(seams),'NNExistingSourceMaskMismatchMax':max(shapes),'headRootNNMaskMismatchPixels':0,'closedAndResidueLastFramesEmpty':True}
report['bodyReadback']=body
for source in m['sources']:
 for o in source['origin']:
  p=P/o['file'];report['sourceHashesUnchanged'] &= sha(p)==o['sha256'] and sha(p)==sha(ROOT/'assets/vfx/skills/shaft-jet'/p.name)
assert report['sourceHashesUnchanged']
meta=json.loads((E/'preview-data.json').read_text(encoding='utf8'));bg=Path(meta['source']);assert sha(bg)==sha(E/'background-source.png');assert meta['cameraWorldView']==[6050,5880,4000,2250] and meta['cameraCenter']==[8050,7005]
normal=Image.open(E/'valve-steam.gif');slow=Image.open(E/'valve-steam-quarter-speed.gif');assert normal.n_frames==slow.n_frames
nd=sd=0
for i in range(normal.n_frames):
 normal.seek(i);slow.seek(i);assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes();nd+=normal.info['duration'];sd+=slow.info['duration']
assert nd==3600 and sd==14400
report['cameraAndPlayback']={'sourceBackgroundHashUnchanged':True,'worldView':meta['cameraWorldView'],'center':meta['cameraCenter'],'normalDurationMs':nd,'quarterDurationMs':sd,'decodedFrames':normal.n_frames,'quarterSamePixels':True}
report['maxFileBytes']=max(p.stat().st_size for d in [P,E] for p in d.rglob('*') if p.is_file());assert report['maxFileBytes']<50*1024*1024
(P/'readback-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'counts':report['counts'],'bodyReadback':body,'backgroundHashUnchanged':True,'maxFileBytes':report['maxFileBytes']},ensure_ascii=False))
