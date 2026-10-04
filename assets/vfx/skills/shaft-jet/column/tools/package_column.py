"""The 10/04 single-column texture adapter: merge existing RGBA only."""
from pathlib import Path
import hashlib, json, copy
from PIL import Image
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
OLD=json.loads((ROOT/'source'/'original-manifest.json').read_text(encoding='utf-8'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
m={'schemaVersion':1,'packageId':'skills.shaft-jet.column','kind':'skill','date':'2026-10-04',
 'status':'implemented-awaiting-review','deliveryStage':'inactive-column-playback-candidate',
 'authorization':'10/04任务明确允许整柱纵向伸展并要求直接动画/实机录像；本新播放契约只用于核心自有分支临时联调录制，正式动态待验收。旧批准包不变。',
 'authorizedForCoreIntegration':False,'review':{'runtimePreviewAuthorized':False,'dynamicVisualApproved':False,
   'authorizationScope':'temporary-core-branch-preview-only','evidence':'tmp/handoff/agent-orders-1004.md boss-vfx-fx第1项：直接出动画和实机录像；boss-vfx第2项：一张循环贴图拉伸到柱高并滚动纹理'},
 'sheets':[],'animations':[],'frameData':{},'audio':[],'sources':[],'approvals':[]}
for suffix,output,loop,duration in [('pulse','eruption-column-loop',True,70),('fade','eruption-column-fade',False,50)]:
 outer=Image.open(ROOT/'source'/f'eruption-outer-{suffix}.png').convert('RGBA')
 core=Image.open(ROOT/'source'/f'eruption-core-{suffix}.png').convert('RGBA')
 oa=np.array(outer);ca=np.array(core)
 assert not ((oa[:,:,3]>0)&(ca[:,:,3]>0)).any()
 # No interpolation, RGB modification, added shapes or individual-cell movement.
 im=Image.alpha_composite(outer,core); im.save(ROOT/f'{output}.png');a=np.array(im)
 frames=[im.crop(((i%4)*120,(i//4)*384,(i%4+1)*120,(i//4+1)*384)) for i in range(8)]
 assert all(np.array_equal(np.array(f)[0],np.array(f)[-1]) for f in frames)
 s={'id':output,'file':output+'.png','frameWidth':120,'frameHeight':384,'columns':4,'rows':2,'frameCount':8,
    'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':{'x':60,'y':192},'mirrorX':True,
    'alphaMode':'blended','alphaLevels':sorted(set(a[:,:,3].ravel().tolist())),'blendMode':'normal','layerRole':'body',
    'stretch':'y','palette':'palettes/steam-and-metal.png','pngSha256':sha(ROOT/(output+'.png')),
    'frameRgbaSha256':[hashlib.sha256(f.tobytes()).hexdigest() for f in frames]}
 m['sheets'].append(s);m['animations'].append({'id':output,'sheet':output,'frames':list(range(8)),
    'durationsMs':[duration]*8,'loop':loop,'holdLast':False,'markers':[]})
 m['frameData'][output]=[]
 for i,f in enumerate(frames):
  b=f.getbbox() or (0,0,0,0)
  m['frameData'][output].append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},
   'sockets':{'uvOrigin':{'x':60,'y':192}},'contacts':[]})
 m['sources'].append({'files':[output+'.png'],'classification':'modified',
  'origin':[f'source/eruption-outer-{suffix}.png',f'source/eruption-core-{suffix}.png'],
  'license':'existing-approved-project-art','changes':'Alpha-composite two mutually-exclusive approved pixel masks; original source RGB/alpha and coordinates exactly preserved. New 10/04 body-only Y-stretch playback; no new artwork.'})
for id in ['eruption-head-loop','eruption-root-vapor-loop','eruption-floor-vapor-loop','generated-nozzle-warning-static','generated-nozzle-static','generated-nozzle-cool-static']:
 s=copy.deepcopy(next(s for s in OLD['sheets'] if s['id']==id));s.pop('source',None)
 s['pngSha256']=sha(ROOT/s['file']);assert s['stretch']=='none';m['sheets'].append(s)
 m['frameData'][id]=copy.deepcopy(OLD['frameData'][id])
 m['animations']+=copy.deepcopy([a for a in OLD['animations'] if a['sheet']==id])
 m['sources'].append({'files':[s['file']],'classification':'direct','origin':'Existing approved skill.shaft-jet / '+s['file'],
 'license':'existing-approved-project-art','changes':'Exact PNG copy; frameData/pivot and original animation timings preserved; no stretch permitted.'})
contract={'date':'2026-10-04','authorizedForCoreIntegration':False,
 'authorizationScope':'temporary-core-branch-preview-only','dynamicVisualApproved':False,
 'authority':'User instructed agent-orders-1004.md boss-vfx第2项 body-only vertical stretch and boss-vfx-fx第1项 direct animation/runtime recording. No main merge authorization.',
 'packageId':m['packageId'],'manifest':'manifest.json',
 'body':{'id':'eruption-column-loop','file':'eruption-column-loop.png','frameWidth':120,'frameHeight':384,
  'stretch':'vertical-column','scroll':{'unit':'source-px-per-second','speed':1550},
  'fadeId':'eruption-column-fade','note':'Single texture with original baked white core + outer steam; one UV speed. Old independently scrolling two-layer package remains unchanged.'},
 'head':{'id':'eruption-head-loop','frameWidth':180,'frameHeight':96,'stretch':'none','pivot':{'x':90,'y':6},'join':{'x':90,'y':60}},
 'root':{'id':'eruption-root-vapor-loop','frameWidth':336,'frameHeight':144,'stretch':'none','pivot':{'x':168,'y':120},'join':{'x':168,'y':120},
  'note':'New explicit join aliases existing outlet. Body extends to actual starting slab; overlaps root vapor, not a butt joint at root top.'},
 'floor':{'id':'eruption-floor-vapor-loop','frameWidth':336,'frameHeight':144,'stretch':'none','pivot':{'x':168,'y':72}},
 'nozzle':{'warning':'generated-nozzle-warning-static','hot':'generated-nozzle-static','cool':'generated-nozzle-cool-static',
  'frameWidth':96,'frameHeight':48,'stretch':'none','pivot':{'x':48,'y':32},'countPerColumn':1},
 'joins':{'unit':'source-pixels','headOverlapRows':[60,96],'headFadeRows':[80,96],
  'bodyFrontRevealAlpha':{'rows':20,'stepRows':4,'levels':[0,64,128,192,240],'space':'head-native-source-pixels, unaffected by body Y stretch'},'rootBlendRows':[0,24]},
 'clock':'authoritative-worldMs','widthScale':{'numerator':25,'denominator':12},
 'mapping':'Final top/bottom determine full-height body rectangle before reveal. frontY/view merely crop; never restart UV at floors, front, tiles or viewport.'}
(ROOT/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(ROOT/'column-contract.json').write_text(json.dumps(contract,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'sheets':len(m['sheets']),'frames':sum(s['frameCount'] for s in m['sheets']),'animations':len(m['animations']),
 'singleBodyLoop':contract['body'],'nativeJoins':[contract['head'],contract['root']],'originalBodyMasksOverlap':0},ensure_ascii=False,indent=2))
