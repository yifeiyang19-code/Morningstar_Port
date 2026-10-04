"""Package approved candidate raster bytes without altering artwork or gameplay."""
from pathlib import Path
import json,copy,hashlib,shutil
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];D=R/'draft';DATE='2026-10-03'
def load(p):return json.loads(p.read_text(encoding='utf-8'))
def write(p,m):p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
m=load(R/'manifest.json');old=copy.deepcopy(m)
# Idempotent replacement of only this new eruption group; all old pressure entries stay exact.
for k in ('sheets','animations'):
 m[k]=[v for v in m[k] if not v['id'].startswith('eruption-')]
m['frameData']={k:v for k,v in m['frameData'].items() if not k.startswith('eruption-')}
m['sources']=[v for v in m['sources'] if not any(f.startswith('eruption-') for f in v['files'])]
base=copy.deepcopy(m);assert len(base['sheets'])==10 and sum(s['frameCount'] for s in base['sheets'])==33
pressure_hash={s['file']:sha(R/s['file']) for s in base['sheets']}
root=load(D/'eruption-root-animation.json');floor=load(D/'eruption-floor-animation.json');column=load(D/'eruption-column-animation.json')
scale={'numerator':25,'denominator':12}
# Union of already locked native palettes; no colour or alpha edit to any approved PNG.
pal=np.unique(np.concatenate([np.array(Image.open(R/'palettes/west.png').convert('RGB')).reshape(-1,3),np.array(Image.open(R/'palettes/steam-neutral-heat.png').convert('RGB')).reshape(-1,3)]),axis=0)
im=Image.new('RGB',(len(pal),1));im.putdata([tuple(v) for v in pal]);im.save(R/'palettes/steam-and-metal.png')
allowed={tuple(v) for v in pal};alpha={0,32,64,96,128,160,192,224,240,255}
entries=[]
def add(name,size,count,pivot,role,classification,origin,changes,sockets):
 src=D/(name+'.png');dst=R/(name+'.png');shutil.copy2(src,dst);assert sha(src)==sha(dst)
 a=np.array(Image.open(dst).convert('RGBA'));cols=4;rows=count//4
 assert a.shape==(size[1]*rows,size[0]*cols,4)
 assert {tuple(v) for v in np.unique(a[a[:,:,3]>0,:3],axis=0)}<=allowed
 assert set(np.unique(a[:,:,3]))<=alpha
 sheet={'id':name,'file':name+'.png','frameWidth':size[0],'frameHeight':size[1],'columns':cols,'rows':rows,'frameCount':count,'margin':0,'spacing':0,'scale':scale,'pivot':{'x':pivot[0],'y':pivot[1]},'mirrorX':True,'alphaMode':'blended','blendMode':'normal','layerRole':role,'stretch':'none','palette':'palettes/steam-and-metal.png'}
 frames=[]
 for i in range(count):
  f=Image.fromarray(a[(i//cols)*size[1]:(i//cols+1)*size[1],(i%cols)*size[0]:(i%cols+1)*size[0]])
  b=f.getbbox();bounds={'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0}
  if name.startswith('eruption-outer-') or name.startswith('eruption-core-'):assert np.array_equal(np.array(f)[0],np.array(f)[-1])
  frames.append({'frame':i,'bounds':bounds,'sockets':copy.deepcopy(sockets),'contacts':[]})
 m['sheets'].append(sheet);m['frameData'][name]=frames
 m['sources'].append({'files':[name+'.png'],'classification':classification,'origin':origin,'license':'existing-project-asset; builtin-imagegen-reference-edit','changes':changes+'; approved draft bytes copied exactly, no repixelation during packaging'})
 entries.append({'id':name,'file':name+'.png','sha256':sha(dst),'frameCount':count})
point=lambda p:{'x':p[0],'y':p[1]}
add('eruption-root-grate',[336,144],16,[168,120],'actor','modified','draft/steam-root-static.png; pressure-base-grate.png frame0','Original steel split into hinged leaves;8x nearest pixel rotation; cold source grate quantized to locked west palette',{'outlet':point([168,120]),'leftHinge':point([137,118]),'rightHinge':point([199,118])})
add('eruption-root-vapor-loop',[336,144],8,[168,120],'smoke','modified','draft/steam-root-static.png; draft/steam-column-static-outer.png; draft/steam-column-static-core.png','Existing approved root fog pixels advected outward and upward; hottest mouth stays fixed',{'outlet':point([168,120])})
for name,cls,origin,changes in [('eruption-floor-grate','modified','draft/steam-floor-static.png; source/eruption-floor-grate-base.png; source/eruption-floor-grate-left.png; source/eruption-floor-grate-right.png','Approved steel parts pixel rotation and native state assembly'),('eruption-floor-vapor-loop','new','source/eruption-floor-vapor-generated.png; source/eruption-floor-approved-reference.png','Builtin reference edit creates8 independent fog phases; uniform offline reduction, quantized palette and discrete alpha; central core passage transparent')]:
 add(name,[336,144],8,[168,72],'actor' if 'grate' in name else 'smoke',cls,origin,changes,{'flowCenter':point([168,72])})
add('eruption-head-loop',[180,96],8,[90,6],'smoke','modified','source/eruption-head-loop-generated.png; draft/steam-head-static.png','Approved cap reference edit; uniform fixed crop; original core and lower joining pixels retained',{'front':point([90,6]),'bodyStart':point([90,60])})
for part in ('outer','core'):
 for phase in ('pulse','fade'):
  add('eruption-'+part+'-'+phase,[120,384],8,[60,192],'body' if part=='outer' else 'core','modified','draft/steam-column-static-'+part+'.png','Approved continuous UV texture native opacity/outline variants, shared whole-column phase, no axis stretch' if phase=='pulse' else 'Existing raster crop and discrete alpha for three weakening pulses; final frame intentionally empty',{'uvOrigin':point([60,192])})
def anim(id,sheet,frames,durations,loop=False,hold=False):
 m['animations'].append({'id':id,'sheet':sheet,'frames':frames,'durationsMs':durations,'loop':loop,'holdLast':hold,'markers':[]})
anim('eruption-root-open','eruption-root-grate',list(range(8)),[10,10,10,10,10,10,15,15],hold=True)
anim('eruption-root-close','eruption-root-grate',list(range(8,16)),[50]*8,hold=True)
anim('eruption-root-vapor','eruption-root-vapor-loop',list(range(8)),[80]*8,loop=True)
anim('eruption-floor-open','eruption-floor-grate',list(range(4)),[20]*4,hold=True)
anim('eruption-floor-close','eruption-floor-grate',list(range(4,8)),[40]*4,hold=True)
anim('eruption-floor-vapor','eruption-floor-vapor-loop',list(range(8)),[80]*8,loop=True)
anim('eruption-head','eruption-head-loop',list(range(8)),[70]*8,loop=True)
for part in ('outer','core'):
 anim('eruption-'+part+'-pulse','eruption-'+part+'-pulse',list(range(8)),[70]*8,loop=True)
 anim('eruption-'+part+'-fade','eruption-'+part+'-fade',list(range(8)),[50]*8)
scope='Current eruption-animation.webm and quarter-speed material preview: root grate open/hold/close and hot-mouth lateral vapor, seamless two-layer upward UV flow and shared pulse, floor grate/vapor crossings, rolling steam head, narrow intermittent fade;9 sheets80 frames. Authorized for core integration; excludes remaining ring/lift/player statuses and whole-skill runtime/balance.'
m['status']='user-approved';m['authorization']='已授权交给核心接入';m['authorizedForCoreIntegration']=True
m['approvals']=[a for a in m['approvals'] if a.get('scope')!=scope]
m['approvals'].append({'date':DATE,'scope':scope,'status':'user-approved'})
for k in ('sheets','animations'):
 assert [v for v in m[k] if not v['id'].startswith('eruption-')]==base[k]
assert {k:v for k,v in m['frameData'].items() if not k.startswith('eruption-')}==base['frameData']
assert pressure_hash=={f:sha(R/f) for f in pressure_hash}
assert len(entries)==9 and sum(e['frameCount'] for e in entries)==80
write(R/'manifest.json',m)
# Approval records describe only the shown candidates, never absent effects or runtime acceptance.
for name in ['eruption-root-animation.json','eruption-floor-animation.json','eruption-column-animation.json','eruption-animation-preview.json']:
 p=D/name;v=load(p);v['status']='user-approved';v['authorizedForCoreIntegration']=True
 v['approval']={'date':DATE,'scope':scope,'authorization':'已授权交给核心接入','runtimeAcceptance':'pending'}
 if name=='eruption-animation-preview.json':v['missing']=['Formal-scene runtime integration/player-operation acceptance','Remaining unshown shaft-jet effects/audio']
 write(p,v)
write(D/'eruption-package-check.json',{'date':DATE,'status':'user-approved','authorizedForCoreIntegration':True,'approvalScope':scope,'newSheets':entries,'existingPressureSheetHashes':pressure_hash,'totalSheets':len(m['sheets']),'totalFrames':sum(s['frameCount'] for s in m['sheets']),'totalAnimations':len(m['animations']),'checks':['Runtime sheets are byte-identical to user-approved draft candidates','Old pressure sheets, frameData and animations unchanged','All native colours/alpha locked','All4 body/fade sheets each frame top/bottom RGBA identical','Source bounds and sockets recorded in manifest'],'intentionalEmptyFrames':['eruption-outer-fade frame7','eruption-core-fade frame7']})
print(json.dumps({'newSheets':9,'newFrames':80,'totalSheets':len(m['sheets']),'totalFrames':sum(s['frameCount'] for s in m['sheets']),'totalAnimations':len(m['animations']),'pressureUnchanged':True}))
