from pathlib import Path
import copy, hashlib, json, math, shutil
from PIL import Image
R=Path(__file__).resolve().parents[1]
if (R/'manifest.json').exists() and any(s.get('id')=='lock-line-body' for s in json.loads((R/'manifest.json').read_text(encoding='utf-8')).get('sheets',[])):
 print('Approved lock warning retained; legacy whole-batch packaging skipped.')
 raise SystemExit(0)

def read(name): return json.loads((R/name).read_text(encoding='utf-8'))
def write(name,data): (R/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
protected={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*') if p.suffix.lower() in ['.png','.gif']}
p=read('draft/cargo-colour-preview.json');m=read('manifest.json')
oldSheets=copy.deepcopy(m['sheets']);oldAnims=copy.deepcopy(m['animations']);oldFrames=copy.deepcopy(m['frameData'])
approval={'date':'2026-09-30','scope':'items2/6 cargo colour and native-size adaptation: blue/red/yellow artwork at world heights256/224/176, full-crate Boss-purple envelope and same-position terrain magnetic body; nine reviewed cases only','status':'user-approved','authorization':'已授权交给核心接入','source':'direct user reply: 视觉确认通过。允许打包交核心接入。','preview':'draft/cargo-colours.gif','additionalPreview':'draft/cargo-colours-terrain.gif'}
existing={s['id'] for s in m['sheets']};newIds=[]
for a in p['assets']:
 originalFile=a.get('approvedDraftFile',a['file']);source=R/originalFile;targetFile=a['id']+'.png';target=R/targetFile
 if source!=target: shutil.copyfile(source,target)
 assert source.read_bytes()==target.read_bytes(),a['id']
 a['approvedDraftFile']=originalFile;a['file']=targetFile;a['status']='user-approved';a['authorizedForCoreIntegration']=True
 if a['id'] in existing: continue
 newIds.append(a['id']);w,h=a['frameSize'];count=a['frames'];cols=a['columns'];im=Image.open(target).convert('RGBA');assert im.size==(w*cols,h*math.ceil(count/cols))
 m['sheets'].append({'id':a['id'],'file':targetFile,'frameWidth':w,'frameHeight':h,'columns':cols,'rows':math.ceil(count/cols),'frameCount':count,'margin':0,'spacing':0,'scale':a['scale'],'pivot':{'x':a['pivot'][0],'y':a['pivot'][1]},'mirrorX':True,'alphaMode':a['alphaMode'],'blendMode':'normal','layerRole':'body','stretch':'none','palette':'palettes/magnetic-purple.png'})
 m['animations'].append({'id':a['id'],'sheet':a['id'],'frames':list(range(count)),'durationsMs':a.get('durationsMs',[1000]*count),'loop':True,'holdLast':False,'markers':[]})
 frames=[]
 for i in range(count):
  f=im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h));b=f.getbbox();assert b
  frames.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{},'contacts':[]})
 m['frameData'][a['id']]=frames
 m['sources'].append({'files':[targetFile],'classification':a['classification'],'origin':a['origin'],'license':'existing-project-asset','changes':'Approved native-pixel candidate copied byte-for-byte. '+('Uniform offline scale '+str(a['offlineUniformFactor'])+' followed by locked Boss-purple RGB and blended-alpha cleanup.' if a['id'].startswith('magnetic-cargo-wrap') else 'Preserved own cargo source structure and native visible bounds; Boss-purple palette and alpha160. Source rect '+str(a['sourceRect'])+'.')})
if not any(x['scope']==approval['scope'] for x in m['approvals']):m['approvals'].append(approval)
m.update(status='user-approved',authorization='已授权交给核心接入',authorizedForCoreIntegration=True)
for s in oldSheets: assert next(x for x in m['sheets'] if x['id']==s['id'])==s
for a in oldAnims: assert next(x for x in m['animations'] if x['id']==a['id'])==a
for key,value in oldFrames.items(): assert m['frameData'][key]==value
write('manifest.json',m)
variants=[]
for case in p['cases']:
 case['status']='user-approved';case['approvalDate']='2026-09-30';case['authorizedForCoreIntegration']=True
 variants.append({k:case[k] for k in ['colour','worldHeight','nativeFootprint','bodyVisibleBounds','wrap','terrainBody']})
support={'date':'2026-09-30','status':'user-approved','authorization':'已授权交给核心接入','cargoColours':['blue','red','yellow'],'scale':{'numerator':25,'denominator':12},'selection':'Select one variant by actual original cargo artwork/colour and native size tier. worldHeight identifies the existing tier; it never alters geometry. Verify the native frame and visible bounds, not height alone.','variants':variants,'sheets':[a['id'] for a in p['assets']],'unadapted':['any cargo artwork outside the reviewed blue/red/yellow atlas sources','any native size tier other than the reviewed256/224/176-world-height tiers'],'fallback':'omit unmatched dedicated layers and report unadapted; do not stretch, rescale at runtime or substitute another crate structure','registration':'wrap and terrain body both attach to actual crate center/id. Keep padded native frames and manifest pivot exactly; never recenter individual visible bounds.','visibleFramePadding':'Source art registered in nominal native frame from its top-left. Red/yellow retain their actual visible bounds; yellow source height271 versus registration height275 is preserved as transparent bottom padding.','worldGeometry':'unchanged; support scope affects visuals only','instancesPerCrate':{'envelope':1,'terrainBodyWhileObstructed':1}}
i=read('integration.json');i['scope']=[s['id'] for s in m['sheets']];i['approvalScope']='item1 ripple plus items2/6 full-crate purple visuals for the nine approved blue/red/yellow native-size variants. Speed/launch feel and full integrated skill remain pending.'
i['notApprovedByThisConfirmation']=[x for x in i['notApprovedByThisConfirmation'] if x!='other cargo size variants']
if 'unlisted cargo artwork/native size tiers' not in i['notApprovedByThisConfirmation']:i['notApprovedByThisConfirmation'].append('unlisted cargo artwork/native size tiers')
i['visualSupport']=support;i['crateEnvelope']['supportedCargo']=support;i['crateEnvelope']['otherSizeVariants']='Reviewed blue/red/yellow at world heights256/224/176 delivered as separate native sheets; unlisted tiers remain unadapted.'
i['crateEnvelope']['animationSelection']='visualSupport.variants[].wrap; one approved native sheet per crate, fixed25/12'
i['terrainCrossing']['supportedCargo']=support;i['terrainCrossing']['animationSelection']='visualSupport.variants[].terrainBody; original crate structure of the selected colour, same position only while obstructed'
i['colourAdaptationApproval']=approval;write('integration.json',i)
p.update(status='user-approved',authorizedForCoreIntegration=True,authorization='已授权交给核心接入',approval=approval,approvedManifest='manifest.json',scope='Approved cargo colour/native-size adaptation: blue/red/yellow x256/224/176; nine reviewed cases')
p['pending']=['core integrated registration/layering and actual performance','unlisted cargo artworks or native sizes'];write('draft/cargo-colour-preview.json',p)
meta=read('draft/motion-preview.json');meta['support']=support;meta['colourAdaptationApproval']=approval;meta['pending']=[x for x in meta['pending'] if x!='other crate size tiers'];write('draft/motion-preview.json',meta)
d=read('vfx-description.json');d['visualSupport']=support;d['approvedIntegrationScope']=i['scope'];d['approvals']=m['approvals'];d['colourAdaptation'].update(status='user-approved',authorization='已授权交给核心接入',authorizedForCoreIntegration=True,approvalOfNewCases=True,approvalDate='2026-09-30',approval=approval,approvedManifest='manifest.json',variants=variants)
# Whole eleven-item skill is still incomplete; only approvedIntegrationScope is authorized.
write('vfx-description.json',d)
s=(R/'README.md').read_text(encoding='utf-8')
for title in ['## 其他颜色适配预览（','## 三色三尺寸正式交付（']:
 if title in s:s=s.split(title,1)[0].rstrip()+'\n'
a=s.index('## 箱型适配范围');b=s.index('## 每箱寿命与收招',a)
s=s[:a]+'## 箱型适配范围\n\n（2026-09-30 最新用户已通过：磁轨第2/6项三色三尺寸）蓝/红/黄三色×256/224/176世界高九种原生档的整箱紫光及各自原箱结构的穿墙磁光已通过，已授权交给核心接入。锁定通过PNG的像素、颜色、透明度、帧数和注册点；此确认不包含发射速度、机体、整招实机效果或青白反弹。\n\n核心按integration.visualSupport.variants选择一个尺寸包裹和一个本色穿墙箱体；所有运行时比例固定25/12，保留原框透明边与精确pivot，不重新按可见bounds居中。九种之外的箱型/尺寸仍未适配，专属层留空并报告，不换箱结构或改真实几何。\n\n'+s[b:]
s=s.replace('第7/8/9/11、其他箱型尺寸档、整招声音及核心实机联调仍未完成。','第7/8/9/11、九种之外的箱型尺寸档、整招声音及核心实机联调仍未完成。')
s+='\n## 三色三尺寸正式交付（2026-09-30 用户已通过）\n\n用户明确「视觉确认通过。允许打包交核心接入。」本轮新增10张正式PNG，manifest共15张sheet/15个动画；已有5张sheet及所有已通过PNG/GIF保持。所有提升的root PNG与预览候选逐字节相同。\n\n| 素材 | 来源 | 帧数 / 原生帧 / 注册点 |\n|---|---|---|\n| magnetic-cargo-wrap（256档共用） | 直接使用已通过包裹 | 8循环 / 336×216 / (168,108)，80ms |\n| magnetic-cargo-wrap-224 | 改造：通过wrap离线等比224/256缩小并量化 | 8循环 / 300×192 / (150,95.5)，80ms |\n| magnetic-cargo-wrap-176 | 改造：通过wrap离线等比176/256缩小并量化 | 8循环 / 240×156 / (119.5,77.5)，80ms |\n| terrain-magnetic-body（蓝256） | 直接使用已通过图 | 1 / 262×123 / (131,61.5) |\n| terrain-magnetic-body-red-256 / yellow-256 | 改造：各自原箱结构量化Boss紫 | 各1 / 262×123 / (131,61.5) |\n| terrain-magnetic-body-blue-224 / red-224 / yellow-224 | 改造：各自原箱结构离线缩图、量化 | 各1 / 229×108 / (114.5,54) |\n| terrain-magnetic-body-blue-176 / red-176 / yellow-176 | 改造：各自原箱结构离线缩图、量化 | 各1 / 180×84 / (90,42) |\n\n来源裁框：蓝[23,243,585,275]、红[647,243,584,275]、黄[24,734,584,271]，均来自source/cargo-atlas.png，独立crop在source/cargo-*-reference.png。按原箱像素保留面板/加强角件；黄箱271原高与275注册高度的差别保留，不能换成蓝箱结构。每档实际可见bounds在draft/cargo-colour-preview.json和integration.visualSupport.variants；bounds只作美术检查，不定义碰撞。\n\ncargo-colours与cargo-colours-terrain的正常及quarter-speed预览均1920×1080/0.48，已获用户视觉确认，原GIF不重做。10箱仍仅10包裹+最多10穿墙箱体；包括脱离尘土火花的60对象保守预算及整批211对象预算不增加，额外粒子0。实际性能、遮挡层与逐箱终点清理由核心实测，不以离线预览代替实机验收。\n'
(R/'README.md').write_text(s,encoding='utf-8')
for name,digest in protected.items():assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest,'Visual changed: '+name
assert len(m['sheets'])==15 and len(m['animations'])==15
print('PASS colour package:15 sheets/animations,9 authorized variants; new sheets',len(newIds),'; approved art/GIF untouched.')
