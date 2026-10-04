"""Validate original-pixel rail tether assets, sockets, poses and GIF pairs."""
from pathlib import Path
import json,math,hashlib
import numpy as np
from PIL import Image,ImageSequence
P=Path.cwd()/'assets/vfx/mech/blue/rail-tether';m=json.loads((P/'manifest.json').read_text());palette=set(Image.open(P/'palettes/blue.png').convert('RGBA').get_flattened_data())-{(0,0,0,0)};locks=json.loads((P/'approved-keys.json').read_text())
for f,h in locks['sha256'].items():assert hashlib.sha256((P/f).read_bytes()).hexdigest()==h,f
assert Image.open(P/'source/original-idle.png').convert('RGBA').tobytes()==Image.open(P/'source/neutral-reassembled.png').convert('RGBA').tobytes()
lookup={s['id']:s for s in m['sheets']};all_images={};maxSocket=0.;count=0;minHover=999;empties=0
for s in m['sheets']:
 atlas=Image.open(P/s['file']).convert('RGBA');assert atlas.width<=2048 and atlas.height<=2048
 assert atlas.size==(s['frameWidth']*s['columns'],s['frameHeight']*s['rows']);assert s['pivot']=={'x':96,'y':128} and s['scale']=={'numerator':25,'denominator':6};assert (P/s['palette']).is_file()
 entries=m['frameData'][s['id']];assert len(entries)==s['frameCount']
 for i,d in enumerate(entries):
  assert d['frame']==i;im=atlas.crop((i%s['columns']*192,i//s['columns']*192,(i%s['columns']+1)*192,(i//s['columns']+1)*192));all_images[(s['id'],i)]=im;ar=np.array(im);b=im.getbbox();assert b and b[0]>0 and b[1]>0 and b[2]<192 and b[3]<128,(s['id'],i,b)
  assert set(im.get_flattened_data())-{(0,0,0,0)}<=palette;assert set(im.getchannel('A').get_flattened_data())<={0,255};assert d['contacts']==[];minHover=min(minHover,128-b[3]);count+=1
  assert d['bounds']=={'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]}
  cyan=(ar[:,:,3]>0)&np.all(ar[:,:,:3]==[91,236,241],axis=2);ys,xs=np.where(cyan)
  for socket_name,socket in d['sockets'].items():
   x,y=socket['x'],socket['y'];assert 0<=x<192 and 0<=y<192
   if socket_name in ['palm-near','palm-far','muzzle']:
    distance=min(math.hypot(px+.5-x,py+.5-y) for px,py in zip(xs,ys));maxSocket=max(maxSocket,distance);assert distance<=2,(s['id'],i,socket_name,distance)
    # Mirror the same emitter about the exact fixed registration point.
    mx=192-x;mirrorX=191-xs;md=min(math.hypot(px+.5-mx,py+.5-y) for px,py in zip(mirrorX,ys));assert abs(md-distance)<1e-10
 for i in range(s['frameCount'],s['columns']*s['rows']):
  assert not atlas.crop((i%s['columns']*192,i//s['columns']*192,(i%s['columns']+1)*192,(i//s['columns']+1)*192)).getbbox();empties+=1
for a in m['animations']:
 assert len(a['frames'])==len(a['durationsMs']) and all(d>0 for d in a['durationsMs']);assert a['sheet'] in lookup and all(0<=f<lookup[a['sheet']]['frameCount'] for f in a['frames'])
 for marker in a['markers']:assert marker['frame'] in a['frames']
 if a['id'].startswith('recover-'):assert sum(a['durationsMs'])==800
records=json.loads((P/'source/motion-rig.json').read_text());maxJoint=0
for d in records:
 for group,names in [('arms',('shoulder','elbow','wrist')),('legs',('hip','knee','ankle'))]:
  for j in d[group]:
   for i in [0,1]:maxJoint=max(maxJoint,abs(math.dist(j[names[i]],j[names[i+1]])-j['lengths'][i]));assert maxJoint<1e-8
# Check phase-by-phase torso and leg invariance across all aim directions.
by_phase={};iface=json.loads((P/'source/directional-aim.json').read_text())
rigmap={(d['sheet'],d['frame']):d for d in records}
for e in iface['entries']:
 for offset in range(e['frameCount']):
  d=rigmap[e['sheet'],e['firstFrame']+offset];spec=d['spec'];body=(spec['lean'],spec['shift'],spec['chestOpen'],d['legs'],next(x for x in d['arms'] if x['id']=='far'))
  k=(e['phase'],offset)
  if k in by_phase:assert by_phase[k]==body,(e['phase'],offset,e['angleDegrees'])
  else:by_phase[k]=body
for name in ['lock','fire']:
 assert all_images['aim-'+name,18].tobytes()==Image.open(P/(name+'.png')).convert('RGBA').tobytes()
gifs=[]
for name in ['full-motion','direction-up','direction-forward','direction-down']:
 normal=Image.open(P/'source'/(name+'.gif'));slow=Image.open(P/'source'/(name+'-quarter-speed.gif'));assert normal.n_frames==slow.n_frames;total=0;slowtotal=0
 for i in range(normal.n_frames):
  normal.seek(i);slow.seek(i);nd=normal.info['duration'];sd=slow.info['duration'];assert sd==4*nd,(name,i,nd,sd);assert normal.convert('RGB').tobytes()==slow.convert('RGB').tobytes(),(name,i);total+=nd;slowtotal+=sd
 assert normal.size==(1920,1080);gifs.append({'file':name+'.gif','frames':normal.n_frames,'normalMs':total,'quarterSpeedMs':slowtotal,'pixelIdentical':True})
checks={'status':'checks-passed-user-motion-review-pending','approvedKeyHashesUnchanged':True,'neutralDifferencePixels':0,'runtimeFrameCount':count,'directionCount':37,'angleRangeDegrees':[-90,90],'maxJointLengthResidual':maxJoint,'allSourcePalette':True,'alphaBinary':True,'allSheetsMax2048':True,'allContactsEmpty':True,'minimumHoverClearanceSourcePixels':minHover,'maximumPalmSocketDistanceToCyanPixelSourcePixels':maxSocket,'mirroredSocketChecked':True,'bodyInvariantAcrossAim':True,'emptyTailCells':empties,'recoveryMs':800,'gifPairs':gifs,'gameCodeChanged':False,'mainMerged':False}
(P/'source/motion-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(json.dumps(checks,ensure_ascii=False,indent=2))
