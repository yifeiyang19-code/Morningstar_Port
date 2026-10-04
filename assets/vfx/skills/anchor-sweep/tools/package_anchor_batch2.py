from pathlib import Path
import json,shutil
from PIL import Image
R=Path('assets/vfx/skills/anchor-sweep');D=R/'draft'
m=json.loads((R/'manifest.json').read_text(encoding='utf-8'));spec=json.loads((D/'anchor-v2-batch2-preview.json').read_text(encoding='utf-8'))
newids=[]
def add(name,w,h,cols,rows,n,pivot,durations,loop,role,palette,classification,origin,alpha='blended'):
 src=D/(name+'.png');dst=R/(name+'.png');shutil.copyfile(src,dst);im=Image.open(dst).convert('RGBA');assert im.size==(w*cols,h*rows) and max(im.size)<=2048
 newids.append(name);m['sheets']=[s for s in m['sheets'] if s['id']!=name];m['animations']=[a for a in m['animations'] if a['id']!=name]
 m['sheets'].append({'id':name,'file':name+'.png','frameWidth':w,'frameHeight':h,'columns':cols,'rows':rows,'frameCount':n,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,'alphaMode':alpha,'blendMode':'normal','layerRole':role,'stretch':'none','palette':palette})
 m['animations'].append({'id':name,'sheet':name,'frames':list(range(n)),'durationsMs':durations,'loop':loop,'holdLast':n==1,'markers':[]})
 fd=[]
 for i in range(n):
  f=im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h));b=f.getbbox();fd.append({'frame':i,'bounds':{'x':b[0] if b else 0,'y':b[1] if b else 0,'width':b[2]-b[0] if b else 0,'height':b[3]-b[1] if b else 0},'sockets':{},'contacts':[]})
 m['frameData'][name]=fd;m.setdefault('sources',[]).append({'files':[name+'.png'],'classification':classification,'origin':origin,'license':'existing-project-reference; generated/edit output','changes':'Offline raster cleanup, palette quantization and fixed registration. See README.'})
for part in ['fill','edge','flash']:
 p=D/f'warning-{part}-1428.png';w,h=Image.open(p).size
 add(p.stem,w,h,1,1,1,[4,689],[100],False,'warning' if part!='flash' else 'core','palettes/warning.png','new','source/semicircle-warning-source.png; imagegen with existing wind reference','blended' if part=='fill' else 'binary')
add('crate-warning-outline',274,135,4,1,4,[137,129],[120]*4,True,'warning','palettes/warning.png','modified','Existing cargo silhouette and source/crate-outline-source.png imagegen reference edit')
for direction in ['up','flat','down']:
 for q in range(6):
  add(f'wind-radius-1428-{direction}-part-{q+1}',696,464,2,3,6,[0,0],[30]*6,False,'body','palettes/dust.png','modified','source/wind-pressure-source.png; existing six-frame reference-edited imagegen art')
m.setdefault('approvals',[]).append({'date':'2026-09-29','scope':'1428 semicircle warning, four-frame crate outline, six-frame directional wind; exact ids in integration.json','status':'user-approved'})
(R/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
handoff={'date':'2026-09-29','status':'user-approved','authorization':'已授权交给核心接入','scope':newids,'notApprovedByThisConfirmation':['anchor-angles','other first-batch effects'],'radiusWorld':1428,'warning':{'pivot':[4,689],'finalBoundaryFromWindupStart':True,'fill':'warning-fill-1428','edge':'warning-edge-1428','whiteFlash':'warning-flash-1428','preReleaseWhiteMs':200,'timingAuthority':'actual skill windup/release events; do not use placeholder100ms static texture duration as lifecycle','scalePolicy':'edge fixed25/12; fill expands uniformly from grip; final radius changes require native edge variant','dustProtection':'preserve warning boundary with local dust alpha mask'},'crateOutline':{'animation':'crate-warning-outline','boxCanvasSize':[262,123],'pivot':[137,129],'removeOn':'release/cancel or no longer targeted','instancesAt12Crates':12},'wind':{'directionsClockwise':{'up':-60,'flat':0,'down':60},'masterSize':[1392,1392],'masterPivot':[696,696],'parts':6,'sameEventAndFrameClock':True,'durationMs':180,'attachTo':'same locked grip/aim used by mech action; never rotate mech sprite as a whole','blankTileFrames':'expected; keep frame clock synchronized even when a tile is transparent','mirrorPolicy':'mirror offsets and pivots with facing, not texture alone'},'layerOrder':['crack','warning/outline','anchor/chain','sparks/dust','white-flash'],'runtimeAcceptance':'pending; material approval does not approve integrated action','mergeMain':False}
handoff['wind'].update({'mirrorPolicy': 'flipX with origin.x=(frameWidth-pivot.x)/frameWidth; mirror offsetX once only', 'partPivot': [0, 0], 'partSize': [696, 464], 'partOffsetsCanvasPx': [[-696, -696], [0, -696], [-696, -232], [0, -232], [-696, 232], [0, 232]], 'offsetReference': 'part local pivot relative to masterPivot; indexed part1..6, same for all directions', 'placement': 'worldAnchor=grip+(facingSign*offsetX,offsetY)*25/12; then VfxAssetPackage.place mirrors texture around its own pivot'})
handoff['crateOutline'].update({'supportedBoxCanvasSizes':[[262,123]],'otherSizes':'unsupported; never stretch; additional silhouette variants pending'})
handoff['warning']['orientation']={'confirmationDate': '2026-09-29', 'confirmationSource': 'latest user confirmation relayed by VFX core', 'radiusWorld': 1428, 'center': 'locked grip', 'semicircleDegrees': 180, 'warningAndHitRegionRotateTogether': True, 'axis': '(facing*cos(aim), sin(aim))', 'textureRotationRadians': 'facing*aim after facing mirror', 'layers': ['warning-fill-1428', 'warning-edge-1428', 'warning-flash-1428'], 'rotationPivot': 'each warning layer own pivot aligned at locked grip', 'safety': 'outside radius or outside rotated half-plane; behind Boss is not always safe', 'runtimeVisualAcceptance': 'user-approved', 'runtimeVisualApprovalDate': '2026-09-29', 'runtimeVisualApprovalScope': 'R1428; locked grip; aim rotation and facing mirror; orange-red progressive fill; fixed2px edge; last200ms white flash; warning only'}
(R/'integration.json').write_text(json.dumps(handoff,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for path in [R/'vfx-description.json',D/'anchor-v2-batch2-preview.json']:
 v=json.loads(path.read_text(encoding='utf-8'))
 target=v['v2Batch2'] if path.name=='vfx-description.json' else v
 target.update({'status':'user-approved','authorizedForCoreIntegration':True,'approvalDate':'2026-09-29','authorization':'已授权交给核心接入','runtimeAcceptance':'pending'})
 if 'pending' in target:target['pending']=['core runtime action integration and visual acceptance']
 path.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Validate formal references, frame metadata and synchronization.
for s in m['sheets']:
 im=Image.open(R/s['file']);assert im.size==(s['frameWidth']*s['columns'],s['frameHeight']*s['rows']);assert len(m['frameData'][s['id']])==s['frameCount']
for s in m['sheets']:assert 0<=s['pivot']['x']<=s['frameWidth'] and 0<=s['pivot']['y']<=s['frameHeight']
for a in m['animations']:assert len(a['frames'])==len(a['durationsMs'])
print('PASS:22 newly approved sheets; paths/dimensions/pivots/frame bounds/timings; legacy approval unchanged')
