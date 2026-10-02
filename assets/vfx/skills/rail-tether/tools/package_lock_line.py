from pathlib import Path
import copy,json,math,shutil,hashlib
from PIL import Image
import numpy as np
R=Path(__file__).resolve().parents[1]
def read(n):return json.loads((R/n).read_text(encoding='utf-8'))
def write(n,v):(R/n).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
protected={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*') if p.suffix.lower() in ['.png','.gif']}
m=read('manifest.json');p=read('draft/lock-line-preview.json');oldSheets=copy.deepcopy(m['sheets']);oldAnims=copy.deepcopy(m['animations']);oldFrames=copy.deepcopy(m['frameData'])
ids=['lock-line-body','lock-line-field','lock-line-pulse','lock-line-flash']
approval={'date':'2026-10-01','scope':'item4 lock warning: orange-red axis4, circulating magnetic-field arcs8, directionally accelerating pulse1 and terminal white flash1; native shape/colour/registration and reviewed visual rhythm','status':'user-approved','authorization':'已授权交给核心接入','source':'direct user: 已检查目前的预警线。视觉确认通过。允许接入','preview':'draft/lock-line.gif?style=magnetic-flow&reload=1','additionalPreview':'draft/lock-line-quarter-speed.gif?style=magnetic-flow&reload=1','assets':ids,'gameplayBoundary':'Uses existing actual lock/fire events; no change to targeting rules, lock window, projectile speed or launch sequence. Full integrated skill and other candidate effects still await acceptance.'}
existing={s['id'] for s in m['sheets']};palette={tuple(v) for v in Image.open(R/'palettes/danger.png').get_flattened_data()}
for a in p['assets']:
 source=R/a.get('approvedDraftFile',a['file']);targetFile=a['id']+'.png';target=R/targetFile
 if source!=target:shutil.copyfile(source,target)
 assert source.read_bytes()==target.read_bytes();a['approvedDraftFile']=str(source.relative_to(R)).replace('\\','/');a['file']=targetFile;a.update(status='user-approved',authorizedForCoreIntegration=True,approvalDate='2026-10-01')
 if a['id'] in existing:continue
 w,h=a['frameSize'];count=a['frames'];cols=a['columns'];im=Image.open(target).convert('RGBA');assert im.size==(w*cols,h*math.ceil(count/cols)) and max(im.size)<=2048
 m['sheets'].append({'id':a['id'],'file':targetFile,'frameWidth':w,'frameHeight':h,'columns':cols,'rows':math.ceil(count/cols),'frameCount':count,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':a['pivot'][0],'y':a['pivot'][1]},'mirrorX':False,'alphaMode':a['alphaMode'],'blendMode':'normal','layerRole':'core' if a['id']=='lock-line-flash' else 'warning','stretch':'none','palette':'palettes/danger.png'})
 m['animations'].append({'id':a['id'],'sheet':a['id'],'frames':list(range(count)),'durationsMs':a['durationsMs'],'loop':a['loop'],'holdLast':a['id']=='lock-line-pulse','markers':[]})
 frameData=[]
 for j in range(count):
  f=im.crop(((j%cols)*w,(j//cols)*h,(j%cols+1)*w,(j//cols+1)*h));b=f.getbbox();assert b and list(b)==a['visibleBounds'][j];arr=np.array(f);assert {tuple(c) for c in np.unique(arr[arr[:,:,3]>0,:3],axis=0)}<=palette
  frameData.append({'frame':j,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{},'contacts':[]})
 m['frameData'][a['id']]=frameData
 origins={'lock-line-body':'Existing project source/lock-beam.png; full horizontal segment, danger palette and non-white warning core','lock-line-field':'Built-in image_gen reference edit using source/lock-beam.png and approved source/magnetic-cargo-wrap-source.png; selected raw source/lock-line-magnetic-source.png','lock-line-pulse':'36x36 crop at [36,0,72,36] of native lock-line-field frame0, same generated reference energy texture','lock-line-flash':'White-mask conversion of native lock-line-body frame0; separate flash layer'}
 m['sources'].append({'files':[targetFile],'classification':a['classification'],'origin':origins[a['id']],'license':'existing-project-reference and project-generated-art' if a['id'] in ['lock-line-field','lock-line-pulse'] else 'existing-project-asset','changes':'Approved native PNG copied byte-for-byte from candidate. Fixed25/12, locked danger palette and alpha cleanup; no code-drawn geometry.'})
if not any(x['scope']==approval['scope'] for x in m['approvals']):m['approvals'].append(approval)
m.update(status='user-approved',authorization='已授权交给核心接入',authorizedForCoreIntegration=True)
for s in oldSheets:assert next(x for x in m['sheets'] if x['id']==s['id'])==s
for a in oldAnims:assert next(x for x in m['animations'] if x['id']==a['id'])==a
for key,v in oldFrames.items():assert m['frameData'][key]==v
write('manifest.json',m)
p.update(status='user-approved',authorizedForCoreIntegration=True,authorization='已授权交给核心接入',approval=approval,approvedManifest='manifest.json')
p['timing']['whiteFlashMs']=50;p['timing']['whiteFlashMsAssumption']=50;p['timing']['previewLockMs']=600;p['timing']['actualLockOwner']='Actual lockMs/start and fire event from skill;600ms is the reviewed example, never a hardcoded replacement for400-600ms gameplay.'
p['pending']=['core arbitrary-angle native sampling and clipping','core live lock/fire/cancel/pause/restart alignment','core full-load performance and integrated visual acceptance'];write('draft/lock-line-preview.json',p)
i=read('integration.json');i['date']=max(i.get('date','2026-10-01'),'2026-10-01');i['scope']=[s['id'] for s in m['sheets']];i['approvalScope']='item1 ripple, items2/6 nine native colour/size purple crate visuals, and item4 orange-red magnetic lock warning. Other candidate effects, speed/launch feel and whole integrated skill remain outside this approval.'
i['notApprovedByThisConfirmation']=[x for x in i['notApprovedByThisConfirmation'] if x!='lock-line']
i['lockLine']={'date':'2026-10-01','status':'user-approved','authorization':'已授权交给核心接入','approval':approval,'assets':ids,'registration':{'nativeFrame':[120,36],'pivot':[60,18],'pulseFrame':[36,36],'pulsePivot':[18,18],'scale':{'numerator':25,'denominator':12},'warningVisibleWidthPx':6,'fieldMaxVisibleWidthPx':24,'sourceAxis':'positive local X is crate-to-target; rotate once along actual target vector, do not mirror again by Boss facing'},'length':'120px body/field segments repeated independently; crop final segment and adjust its registration, never stretch or change warning width. World length250 per full native segment at25/12.','layers':['dust','lock-line-field','lock-line-body','real cargo and approved purple wrap','sparks and dust bursts','lock-line-flash'],'events':{'magnetic-lock':'bind castId/crateId; source actual crate centre, endpoint actual aim/target from skill. Sample body4x100ms and field8x80ms with encounter clock; update positions/target while the true crate is in lock.','magnetic-fire':'snapshot that crate final direction and endpoint; stop field/pulses, swap body pool to50ms white flash, clear warning only. Do not delay fire or clear purple wrap.','magnetic-end/cancel/removed':'clear un-fired warning records that actually leave lock; fired50ms flashes may finish independently. Does not define whole purple-crate lifetime.','pause':'freeze encounter-clock animation and pulse movement','R/scene-exit':'clear all warning records and pools'},'visualMotion':{'lockProgress':'u=clamp(actual elapsedLock/actual lockMs,0,1)','pulseCountPerLine':2,'pulsePositions':'u^1.4 and (u^1.4+0.5)%1 along source-to-target; one static pulse texture held until warning ends','fieldLoop':'base80ms per frame; accelerate sampled visual phase over final200ms of actual lock, without changing gameplay time','fieldFade':'fade arcs from full to35% over final200ms, then hide on fire; main orange warning stays readable','whiteFlashMs':50,'pulseHold':'manifest one-frame pulse holdLast=true; its50ms sample duration is not its lifetime','timingBoundary':'visual timing only; aim, lockMs, shots, projectile speed, radius and collisions remain skill-owned'},'renderingAcceptance':['verify pixel sampling and fixed warning width at horizontal, diagonal, near-vertical and mirrored target directions','danger line above dust; final white flash above box/wrap','target/length clipping coherent while actual crate moves; no stale segments after shortening','M freeze; R cleanup; crate/cast identity maintained','same preview pixel shapes and colours; integration does not substitute graphics lines'], 'budget':p['budget'],'integratedVisualAccepted':False}
i['metadataExceptions']=[{'asset':'departure-dust','scope':'legacy approved art retained byte-for-byte','issue':'Existing RGB(133,128,130) is absent from its declared palettes/dust.png; old palette metadata mismatch, not a new lock-warning pixel.','resolution':'Keep user-approved pixels; core may reconcile legacy palette metadata separately. All four new warning sheets match palettes/danger.png exactly.'}]
i['budget'].update({'lockWarningAt2400World':132,'approvedPacketConservativeIncludingRipple':193,'currentConservativeCombined':235,'performanceMeasured':False,'budgetNote':'193=60 prior crate layers+1 Boss ripple+132 lock layers;235 also includes42 still-unapproved priority candidate layers. Example assumes six2400-world locks; arbitrary length uses the documented segment formula.'});write('integration.json',i)
d=read('vfx-description.json');d['date']=max(d.get('date','2026-10-01'),'2026-10-01');d['approvals']=m['approvals'];d['approvedIntegrationScope']=i['scope'];d['lockLineApproval']=approval
for a in d['priorityPreviews']:
 if a['item']==4:a.update(status='user-approved',approvalDate='2026-10-01',authorizedForCoreIntegration=True,authorization='已授权交给核心接入',approvedManifest='manifest.json')
d['budget'].update({'lockTilesConservative':132,'priorityBatchPeakTextureInstances':175,'currentWithMotionConservative':235,'approvedPacketConservativeIncludingRipple':193,'remainingEffectsReserve':25,'notMeasuredRuntimePerformance':True,'budgetNote':'2400-world/six-lock example; source/body60, field60, pulses12. Provisional totals include still-unapproved candidate layers; not a runtime measurement.'})
# The eleven-item skill remains incomplete; only approvedIntegrationScope is active authorization.
write('vfx-description.json',d)
legacy=R/'draft/rail-tether-preview.json'
if legacy.exists():
 l=read('draft/rail-tether-preview.json');l['approvedIntegrationScope']=i['scope'];l['approvals']=m['approvals'];l['lockLine']={'status':'user-approved','currentSpec':'draft/lock-line-preview.json','approvedManifest':'manifest.json','authorization':'已授权交给核心接入','note':'Historical64px/four-frame plain line metadata replaced by approved120px axis+field+pulse packet.'}
 l['assets']=[a for a in l['assets'] if a['id'] not in ids]+copy.deepcopy(p['assets']);l['budget']=copy.deepcopy(d['budget']);write('draft/rail-tether-preview.json',l)
s=(R/'README.md').read_text(encoding='utf-8');h='## 锁定线单项预览（2026-10-01 已实现待验收）';
for heading in [h,'## 锁定线正式交付（2026-10-01 用户视觉已通过）']:
 if heading in s:s=s.split(heading)[0]
s=s.rstrip()+'\n\n'
s=s.replace('第3磁锁（新做8）、第4锁定线（改造4+白闪1）、第5射出环/风压','第3磁锁（新做8）、第5射出环/风压')
s=s.replace('与优先批保守合计211','加已批准波纹和锁定线的2400世界长度样例保守合计193')
s=s.replace('整批211对象预算不增加','已批准包当前2400世界长度样例193对象预算')
s+='## 锁定线正式交付（2026-10-01 用户视觉已通过）\n\n用户明确「已检查目前的预警线。视觉确认通过。允许接入」。锁定当前橙红主线、绕线磁场弧、向目标加速推进的双脉冲，以及锁定完成50ms白闪；正式尺度、颜色、像素、注册点和本轮视觉节奏保持。已授权交给核心接入。此确认仅第4项素材，整招机体、射速、其他候选特效和接入后的实机效果仍另验收。\n\n'
s+='| 素材 | 来源 | 帧数 / 原生尺寸 / 注册点 |\n|---|---|---|\n| lock-line-body | 改造：既有lock-beam，危险色量化 | 4循环，100ms /120×36/(60,18)，可见主线6px |\n| lock-line-field | 新做：image_gen参考编辑已有beam及通过的wrap | 8循环，80ms /120×36/(60,18)，最大可见24px |\n| lock-line-pulse | 改造：field第0帧裁切与alpha清理 | 1静态保持 /36×36/(18,18) |\n| lock-line-flash | 改造：body掩膜独立白闪 | 1，50ms /120×36/(60,18) |\n\n'
s+='四张root PNG与用户批准draft候选逐字节一致；manifest19张sheet/19动画、71非空帧。全部25/12、normal混合、danger色板，body/flash二值alpha，field/pulse分级alpha。方向0为朝右，沿真实箱→目标向量旋转一次，不能按Boss面向再翻转。120px重复段对应250世界单位，末段裁切并修正裁段注册点，不拉伸。脉冲单帧holdLast=true，直到该箱锁定结束，不在采样50ms后自行消失。\n\n'
s+='原正常GIF6秒、慢放24秒保持；均1920×1080/0.48，同图四倍时长，包含三角度和六线重叠压力样例。后者只检查辨识度，不代表改变逐箱发射。600ms是预览示例；实际400–600ms锁定窗口由技能事件给出。按实际锁定进度推进脉冲，最后200ms加快场弧/淡收，magnetic-fire事件立即触发50ms白闪，不能拖延真发射。取消/实体移除按实际锁定状态清预警；暂停冻结，R/退出清空；所有紫光逐箱寿命保持原授权。\n\n'
s+='同屏最多10箱，其中6阵列可有橙红线、4追踪不附橙红线。2400世界长度样例：6×10主线段+6×10场弧段+12脉冲=132贴图；白闪复用主线对象，场弧/脉冲结束，不额外翻倍。更长线按sum(2×ceil(画布长度/120)+2)计算。新增粒子发射器0。含旧货箱层60与Boss波纹1的已批准素材保守预算193；加其他未批准优先候选暂估235。此为预算，十箱性能尚待核心实测。\n\n'
s+='规范图层：尘土→场弧/橙红主线→真实货箱/紫光→火花尘爆→白闪。危险线不能被尘土遮住。接入说明在integration.lockLine，授权记录在manifest.approvals与vfx-description；本轮未改游戏代码、未合main。核心负责任意角度像素采样、裁段/端点、真实锁定与瞄准事件、取消/暂停/重开以及实机截图。旧全批打包入口已加保护，避免覆盖当前批准的19-sheet范围；新流程使用tools/package_lock_line.py。\n'
s+='\n既有元数据问题：departure-dust的通过像素RGB(133,128,130)未列在旧palettes/dust.png中；本轮保持原图逐字节不动，后续另核对旧色板声明。四张新增预警表全部严格来自danger色板，此问题不涉及本轮预警素材。\n'
(R/'README.md').write_text(s,encoding='utf-8')
# Historical whole-batch packagers rewrite metadata from the earlier blue-only workflow.
# Protect later approved warning and colour packages instead of silently dropping them.
for name in ['package_motion.py','sync_handoff_contract.py','package_cargo_colours.py']:
 path=R/'tools'/name;txt=path.read_text(encoding='utf-8');marker='\ndef '
 if 'Approved lock warning retained; legacy whole-batch packaging skipped.' not in txt:
  at=txt.index(marker);guard="\nif (R/'manifest.json').exists() and any(s.get('id')=='lock-line-body' for s in json.loads((R/'manifest.json').read_text(encoding='utf-8')).get('sheets',[])):\n print('Approved lock warning retained; legacy whole-batch packaging skipped.')\n raise SystemExit(0)\n";txt=txt[:at]+guard+txt[at:];path.write_text(txt,encoding='utf-8')
for name,digest in protected.items():assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest,'Approved visual changed:'+name
assert len(m['sheets'])==19 and len(m['animations'])==19 and sum(s['frameCount'] for s in m['sheets'])==71
print('PASS:4 approved lock sheets promoted byte-for-byte;19 sheets/animations,71 frames; all old visual/metadata preserved.')
