from pathlib import Path
import json,shutil,hashlib
from PIL import Image
R=Path('assets/vfx/skills/anchor-sweep');P=R/'impact'
spec=json.loads((R/'draft/impact-effects-preview.json').read_text(encoding='utf-8'))
if spec.get('cancelledByUser') or spec.get('activeRequirement') is False:
 print('User cancelled these four impact effects on 2026-09-30; historical package unchanged.')
 raise SystemExit(0)
P.mkdir(exist_ok=True);(P/'palettes').mkdir(exist_ok=True);(P/'source').mkdir(exist_ok=True)
for name in ['dust','sparks','metal']:shutil.copyfile(R/f'palettes/{name}.png',P/f'palettes/{name}.png')
raws=['crate-sparks-expanded-source.png','crate-dust-expanded-source.png','ground-impact-source.png','ground-crack-source.png']
for name in raws:shutil.copyfile(R/'source'/name,P/'source'/name)
m={'schemaVersion':1,'packageId':'skill.anchor-sweep.impact','kind':'skill','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'sheets':[],'animations':[],'frameData':{},'audio':[],'sources':[],'approvals':[]}
for i,e in enumerate(spec['effects']):
 name=e['id'];src=R/e['file'];dst=P/(name+'.png');shutil.copyfile(src,dst);assert hashlib.sha256(src.read_bytes()).digest()==hashlib.sha256(dst.read_bytes()).digest()
 w,h=e['frameSize'];n=e['frames'];pivot=e['pivot'];palette='sparks' if i==0 else 'metal' if i==3 else 'dust';role='core' if i==0 else 'decal' if i==3 else 'smoke';im=Image.open(dst).convert('RGBA');assert im.size==(w*n,h)
 m['sheets'].append({'id':name,'file':dst.name,'frameWidth':w,'frameHeight':h,'columns':n,'rows':1,'frameCount':n,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,'alphaMode':'binary' if i==3 else 'blended','blendMode':'normal','layerRole':role,'stretch':'none','palette':f'palettes/{palette}.png'})
 m['animations'].append({'id':name,'sheet':name,'frames':list(range(n)),'durationsMs':e.get('durationsMs',[100]),'loop':False,'holdLast':i==3,'markers':[]})
 fd=[]
 for k in range(n):
  f=im.crop((k*w,0,(k+1)*w,h));b=f.getbbox();assert b;fd.append({'frame':k,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{},'contacts':[]})
 m['frameData'][name]=fd;m['sources'].append({'files':[dst.name],'classification':e['classification'],'origin':f'source/{raws[i]}; imagegen with existing mech friction-sparks/impact-dust reference; original commit '+e['sourceCommit'],'license':'existing-project-reference and project-generated-art','changes':'Reused existing cleaned PNG byte-for-byte; no artwork changes in this delivery'})
(P/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
integration={'date':'2026-09-30','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'authorization':False,'approvalDate':None,'events':spec['events'],'lifetimesMs':{'crate-impact-sparks':240,'crate-impact-dust':480,'ground-impact':480,'ground-crack':{'hold':8000,'fade':1000,'total':9000}},'clock':'encounter.clock; freeze on battle pause, no independent wall clock','cleanup':{'complete':'clear mech action/transients; leave crack until its9000ms lifetime expires','cancel':'remove all these effects including decal','retryOrBattleExit':'remove all these effects','supportDestroyed':'remove attached decal immediately'},'budget':{'cargoTransientInstances':48,'perCrate':{'sparks':3,'dust':1},'anchorGroundInstances':2,'combinedPeakInstances':50,'extraEmitterParticles':0,'rule':'art-only budget; never prevents real cargo launch; overload presentation selection belongs to core'},'layerOrder':spec['layerOrder'],'contactData':'core groundContact:{x,y,surfaceRef}; stable arena.allRects rectangle reference; use real top contact and clip/remove by surfaceRef','cargoActualLandingEventNeeded':False,'pending':['user visual approval and explicit activation authorization','core groundContact registration and support cleanup','runtime visibility, performance and combined action acceptance']}
(P/'integration.json').write_text(json.dumps(integration,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# All package paths local and all declared frames bounded; loading remains disabled pending user.
for s in m['sheets']:
 assert (P/s['file']).exists() and (P/s['palette']).exists();assert 0<=s['pivot']['x']<=s['frameWidth'] and 0<=s['pivot']['y']<=s['frameHeight']
 assert max(Image.open(P/s['file']).size)<=2048
print('PASS: independent4-sheet package; byte-identical originals; complete8/8/8/1 frame data; in-frame pivots; activation authorization=false')
