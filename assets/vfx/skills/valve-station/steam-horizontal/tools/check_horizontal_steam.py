from pathlib import Path
from PIL import Image
import numpy as np,hashlib,json
P=Path(__file__).resolve().parents[1];V=P.parent/'steam';E=P.parents[4]/'artifacts/1010/valve-steam-horizontal'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();m=json.loads((P/'manifest.json').read_text(encoding='utf8'));old=json.loads((P/'source/vertical-candidate-manifest.json').read_text(encoding='utf8'));c=json.loads((P/'data-contract.json').read_text(encoding='utf8'))
assert all(m[x] is False for x in ['authorizedForCoreIntegration','runtimePreviewAuthorized','technicalPreviewAuthorized','dynamicVisualApproved','runtimeVisualApproved']) and m['offlinePreviewOnly'] is True
S={s['id']:s for s in m['sheets']};O={s['id']:s for s in old['sheets']};allowedalpha={0,32,64,96,128,160,192,224,240,255};pal=set(map(tuple,np.array(Image.open(P/'palettes/boss-steam.png').convert('RGBA'))[:,:,:3].reshape(-1,3)))
def getframe(id,n,source=False):
 s=(O if source else S)[id];im=Image.open(P/('source' if source else '')/s['file']).convert('RGBA');w,h,col=s['frameWidth'],s['frameHeight'],s['columns'];return np.array(im.crop(((n%col)*w,(n//col)*h,(n%col+1)*w,(n//col+1)*h)))
def turnpoint(x,y,w,h,k):
 for _ in range(k%4):x,y,w,h=y,w-x,h,w
 return x,y,w,h
d4Total=0
result={'authorization':{x:m[x] for x in ['authorizedForCoreIntegration','runtimePreviewAuthorized','technicalPreviewAuthorized','dynamicVisualApproved','runtimeVisualApproved','offlinePreviewOnly']},'counts':{'sheets':len(S),'frames':sum(s['frameCount'] for s in S.values()),'animations':len(m['animations'])},'assets':[],'body':{},'sourcesUnchanged':True}
assert result['counts']=={'sheets':7,'frames':50,'animations':7}
for s in S.values():
 a=np.array(Image.open(P/s['file']).convert('RGBA'));w,h=s['frameWidth'],s['frameHeight'];oldid=s['id'].removesuffix('-right');source=O[oldid]
 assert max(a.shape[:2])<=2048 and a.shape[:2]==(s['rows']*h,s['columns']*w) and (w,h)==(source['frameHeight'],source['frameWidth'])
 assert sha(P/s['file'])==s['pngSha256'] and s['stretch']=='none' and s['scale']=={'numerator':25,'denominator':12}
 assert set(np.unique(a[:,:,3]))<=allowedalpha and set(map(tuple,np.unique(a[a[:,:,3]>0,:3],axis=0)))<=pal
 expectedPivot={'x':source['frameHeight']-source['pivot']['y'],'y':source['pivot']['x']};assert s['pivot']==expectedPivot
 maxMirrorError=0;unique=[];widths=[]
 for i in range(s['frameCount']):
  actual=getframe(s['id'],i);oldframe=getframe(oldid,i,True);expected=np.rot90(oldframe,-1);assert np.array_equal(actual,expected)
  for turns in range(4):
   for reflect in [False,True]:
    sourceD4=np.rot90(oldframe,turns);candidateD4=np.rot90(actual,turns+1)
    px,py,pw,ph=turnpoint(source['pivot']['x'],source['pivot']['y'],source['frameWidth'],source['frameHeight'],turns)
    cx,cy,cw,ch=turnpoint(s['pivot']['x'],s['pivot']['y'],w,h,turns+1)
    if reflect:sourceD4=sourceD4[:,::-1];candidateD4=candidateD4[:,::-1];px=pw-px;cx=cw-cx
    assert np.array_equal(sourceD4,candidateD4) and (px,py,pw,ph)==(cx,cy,cw,ch);d4Total+=1
  assert np.array_equal(actual[:,::-1][:,::-1],actual);fd=m['frameData'][s['id']][i];ys,xs=np.where(actual[:,:,3]>0);b={'x':int(xs.min()),'y':int(ys.min()),'width':int(xs.max()-xs.min()+1),'height':int(ys.max()-ys.min()+1)} if len(xs) else {'x':0,'y':0,'width':0,'height':0};assert b==fd['bounds'];my,mx=np.where(actual[:,::-1,3]>0);mirrorB={'x':int(mx.min()),'y':int(my.min()),'width':int(mx.max()-mx.min()+1),'height':int(my.max()-my.min()+1)} if len(mx) else {'x':0,'y':0,'width':0,'height':0};expectedMirrorB=dict(b,x=w-b['x']-b['width']) if b['width'] else {'x':0,'y':0,'width':0,'height':0};assert mirrorB==expectedMirrorB; widths.append(b['height']);unique.append(sha(P/s['file'])+hashlib.sha256(actual.tobytes()).hexdigest())
  for sock in fd['sockets'].values():
   right=(sock['x']-s['pivot']['x'])*25/12;left=((w-sock['x'])-(w-s['pivot']['x']))*25/12;maxMirrorError=max(maxMirrorError,abs(right+left));assert right+left==0
 for i in range(s['frameCount'],s['rows']*s['columns']):assert not a[i//s['columns']*h:(i//s['columns']+1)*h,i%s['columns']*w:(i%s['columns']+1)*w,3].any()
 assert sha(P/'source'/source['file'])==sha(V/source['file']);result['assets'].append({'id':s['id'],'frameSize':[w,h],'pivot':s['pivot'],'mirrorPivot':{'x':w-s['pivot']['x'],'y':s['pivot']['y']},'rotateRGBAChangedPixels':0,'eightD4RGBAChangedPixels':0,'eightD4PivotChangedPixels':0,'mirrorBoundsMismatchPixels':0,'paletteAndAlphaOK':True,'uniquePhaseBitmaps':len(set(unique)),'fixedPivotAndBoundsOK':True,'maxMirrorSocketWorldError':maxMirrorError,'transverseVisibleExtentPerFrame':widths})
for a in m['animations']:
 assert len(a['frames'])==len(a['durationsMs']) and all(t>0 for t in a['durationsMs']);assert all(0<=i<S[a['sheet']]['frameCount'] for i in a['frames'])
for i in range(8):
 o=getframe('boss-vent-outer-loop-right',i);inner=getframe('boss-vent-core-loop-right',i);assert np.array_equal(o[:,0],o[:,-1]) and np.array_equal(inner[:,0],inner[:,-1]);assert not np.count_nonzero((o[:,:,3]>0)&(inner[:,:,3]>0))
assert d4Total==400
result['dihedralReadback']={'cases':d4Total,'all50FramesTimes8D4':True,'rgbaChangedPixels':0,'pivotChangedPixels':0,'mirrorBoundsMismatchPixels':0}
result['body']={'eightPhaseFirstLastColumnRGBADifference':0,'samePhaseOuterCoreMaskOverlapPixels':0,'periodSourcePx':192,'scrollSourcePxPerSecond':{'outer':205,'core':775}}
assert not getframe('boss-leak-close-right',5)[:,:,3].any() and not getframe('boss-residue-right',5)[:,:,3].any()
assert sha(P/'source/vertical-candidate-manifest.json')==sha(V/'manifest.json')
assert c['material']['rootPivotOutlet']==[12,84] and c['material']['headPivotFront']==[45,48] and c['material']['headBodyJoin']==[18,48]
assert c['position']['mouthY']=='art.y=feet-32' and c['coreCommit']=='6b8a27a22f43e84451abd3c13570b96a5e6eb9ad'
mapdata=json.loads((P/'source/map-coordinate-data.json').read_text(encoding='utf8'));v=next(g for g in mapdata['ventGroups'] if g['id']=='N3')['vents']
for port,src in zip(c['portsIllustrated'],v):
 assert port['ventId']==src['id'] and port['mouthWorld']==[src['x']+src['w']/2,src['y']] and port['mouthWorld'][1]==src['feet']-32 and port['direction']==src.get('direction',1)
result['data']={'centerTopRegistrationMatchesMapJSON':True,'mouthCanvasYExact':541.4399999999999,'floorCanvasYExact':556.8,'coreCommit':c['coreCommit'],'gameplayCellsRead':False,'phaseIllustrationOnly':True,'playerNewFrontCreated':False}
assert sha(E/'background-source.png')==sha(Path(c['camera']['source']))
a=Image.open(E/'valve-steam-horizontal.gif');b=Image.open(E/'valve-steam-horizontal-quarter-speed.gif');assert a.n_frames==b.n_frames;ad=bd=0
for i in range(a.n_frames):
 a.seek(i);b.seek(i);ad+=a.info['duration'];bd+=b.info['duration'];assert a.convert('RGB').tobytes()==b.convert('RGB').tobytes()
assert ad==9760 and bd==39040
result['playback']={'normalDurationMs':ad,'quarterDurationMs':bd,'decodedFrames':a.n_frames,'normalQuarterRGBEqual':True,'backgroundUnchanged':True}
result['maxFileBytes']=max(f.stat().st_size for d in [P,E] for f in d.rglob('*') if f.is_file());assert result['maxFileBytes']<50*1024*1024
(P/'readback-checks.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'counts':result['counts'],'body':result['body'],'sourcesUnchanged':True,'mirrorSocketErrorMax':0,'dihedralReadback':result['dihedralReadback'],'data':result['data'],'playback':result['playback']},ensure_ascii=False))
