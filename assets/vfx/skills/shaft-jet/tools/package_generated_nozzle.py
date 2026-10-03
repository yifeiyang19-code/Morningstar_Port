"""Package only the three approved transient nozzle states; preserve earlier sheets."""
from pathlib import Path
import json,hashlib,copy,shutil
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];D=R/'draft'
load=lambda p:json.loads(p.read_text(encoding='utf-8'))
write=lambda p,v:p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
preview=load(D/'generated-nozzle-preview.json')
assert preview['status']=='user-approved' and preview['authorizedForCoreIntegration'] is True
for n,h in preview['lockedStaticHashes'].items():assert sha(D/n)==h,n
m=load(R/'manifest.json');old=copy.deepcopy(m)
specs=[('generated-nozzle-warning-static','generated-nozzle-warning-static.png','modified','Existing approved hot nozzle pixels mapped to locked orange-red tiers and discrete alpha'),('generated-nozzle-static','generated-nozzle-static.png','new','Builtin imagegen reference edit of approved pressure grate and root; uniform offline resize, native86px opening, west/steam-heat quantization and discrete alpha'),('generated-nozzle-cool-static','generated-nozzle-cool-static.png','modified','Existing approved nozzle geometry mapped to cold west steel palette and discrete alpha')]
ids={s[0] for s in specs}
base={k:copy.deepcopy([v for v in m[k] if v['id'] not in ids]) for k in ('sheets','animations')}
base['frameData']={k:copy.deepcopy(v) for k,v in m['frameData'].items() if k not in ids}
old_hashes={s['file']:sha(R/s['file']) for s in base['sheets']}
assert len(base['sheets'])==19 and sum(s['frameCount'] for s in base['sheets'])==113
m['sheets']=copy.deepcopy(base['sheets']);m['animations']=copy.deepcopy(base['animations']);m['frameData']=copy.deepcopy(base['frameData'])
m['sources']=[v for v in m['sources'] if not any(f in {i+'.png' for i in ids} for f in v['files'])]
entries=[]
palette=np.array(Image.open(R/'palettes/steam-and-metal.png').convert('RGB')).reshape(-1,3);allowed={tuple(x) for x in palette}
for id,draft,cls,changes in specs:
 src=D/draft;dst=R/(id+'.png');shutil.copyfile(src,dst)
 im=Image.open(dst);assert im.mode=='RGBA' and im.size==(96,48)
 a=np.array(im);assert {tuple(x) for x in a[a[:,:,3]>0,:3]}<=allowed
 assert set(np.unique(a[:,:,3]))<={0,32,64,96,128,192,255}
 b=im.getbbox();bounds={'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]}
 assert bounds=={'x':0,'y':21,'width':96,'height':17}
 m['sheets'].append({'id':id,'file':id+'.png','frameWidth':96,'frameHeight':48,'columns':1,'rows':1,'frameCount':1,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':48,'y':32},'mirrorX':True,'alphaMode':'blended','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/steam-and-metal.png'})
 m['frameData'][id]=[{'frame':0,'bounds':bounds,'sockets':{'outlet':{'x':48,'y':32}},'contacts':[]}]
 m['animations'].append({'id':id,'sheet':id,'frames':[0],'durationsMs':[100],'loop':False,'holdLast':True,'markers':[]})
 m['sources'].append({'files':[id+'.png'],'classification':cls,'origin':'draft/'+draft+'; source/generated-nozzle-source.png; see draft/generated-nozzle-static.json','license':'existing-project-asset; builtin-imagegen-reference-edit','changes':changes+'; approved candidate bytes copied exactly; one-frame state held by real phase, no independent clock','sha256':sha(dst)})
 entries.append({'id':id,'file':id+'.png','draft':'draft/'+draft,'sha256':sha(dst),'classification':cls,'frameCount':1})
scope=preview['approval']['scope']
m['status']='user-approved';m['authorization']='已授权交给核心接入';m['authorizedForCoreIntegration']=True
m['approvals']=[v for v in m['approvals'] if v.get('scope')!=scope]+[{'date':'2026-10-03','scope':scope,'status':'user-approved'}]
for k in ('sheets','animations'):assert [v for v in m[k] if v['id'] not in ids]==base[k]
assert {k:v for k,v in m['frameData'].items() if k not in ids}==base['frameData']
assert old_hashes=={n:sha(R/n) for n in old_hashes}
assert len(m['sheets'])==22 and sum(s['frameCount'] for s in m['sheets'])==116 and len(m['animations'])==27
write(R/'manifest.json',m)
write(D/'generated-nozzle-package-check.json',{'date':'2026-10-03','status':'user-approved','authorizedForCoreIntegration':True,'authorization':'已授权交给核心接入','approvalScope':scope,'newSheets':entries,'existingSheetHashes':old_hashes,'existingSheetDefinitionsAndAnimationsUnchanged':True,'totalSheets':22,'totalFrames':116,'totalAnimations':27,'singleFrameHold':'100ms sample is a hold; actual phases/cooling1000–2000ms and cleanup come from core','startingFloorNozzlesPerColumn':1,'upperFloorNozzlesPerColumn':0,'rootVaporAnimation':'eruption-root-vapor; overlay nozzle beneath existing vapor loop; root static composite is reference only','retiredBindings':['pressure-base-grate','eruption-root-grate','eruption-floor-grate'],'runtimeAcceptance':'pending','multiFrameNozzleAnimation':'not produced'})
print(json.dumps({'newSheets':3,'newFrames':3,'sheets':22,'frames':116,'animations':27,'old19SheetsUnchanged':True}))
