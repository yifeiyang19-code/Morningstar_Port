"""Package review-only speed candidates for scare/slaughter; never grant integration."""
from pathlib import Path
import argparse,copy,hashlib,json,shutil
import numpy as np
from PIL import Image

SCARE=Path(__file__).resolve().parents[1]
SKILLS=SCARE.parent
SLAUGHTER=SKILLS/'slaughter'
REPO=SKILLS.parents[2]
DRAFT=SCARE/'draft/speed-v2'
DATE='2026-10-03'
AUTHORIZATION='尚待动态视觉确认与正式接入授权'
TEMP_PREVIEW_SCOPE={'date':'2026-10-03','type':'preview-only','branch':'core-owned feature branch only','purpose':'temporary integration and recording only','canvas':{'width':1920,'height':1080,'zoom':0.48},'playbackSpeeds':[1,0.25],'mergeToMain':False,'formalIntegrationAuthorized':False,'dynamicVisualApproved':False}
BLUE_TO_FIVE=np.array([0,1,1,2,3,4,4],dtype=np.uint8)
PROTECTED={}


def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):
    PROTECTED[p]=sha(p)
    return json.loads(p.read_text(encoding='utf-8-sig'))
def protect(p): PROTECTED[p]=sha(p); return p

def local(p,pkg):
    r=p.relative_to(pkg).as_posix()
    assert not any(s in ('..','.','draft') for s in r.split('/')) and ':' not in r and '\\' not in r
    return r

def guard(pkg):
    p=pkg/'manifest.json'
    if p.exists():
        m=json.loads(p.read_text(encoding='utf-8-sig'))
        if m.get('authorizedForCoreIntegration') or m.get('status') in ('user-approved','用户已通过'):
            raise RuntimeError('Approved package is locked: '+str(pkg))
        assert m.get('kind')=='speed-animation-candidate-package' or (m.get('kind')=='skill' and m.get('candidateBuildTool')=='tools/package_speed_candidates.py'),'Refusing to replace an unrelated manifest'
    return p

def archive(pkg,p,label):
    if p.stat().st_size>50*1024*1024: raise RuntimeError('Source exceeds50MB; notify user before copying: '+p.name)
    protect(p); h=sha(p)
    prefix={'exact-animation-candidate':'candidate','original-animation-descriptor':'descriptor','original-source-chain':'origin','original-palette':'palette','mapping-source-palette':'mapping-source','mapping-target-palette':'mapping-target','mech-socket-source':'socket'}[label]
    dest=pkg/'source/speed-package'/(prefix+'-'+p.name)
    dest.parent.mkdir(parents=True,exist_ok=True)
    if dest.exists() and sha(dest)!=h:
        previous=pkg/'manifest.json'
        known=json.loads(previous.read_text(encoding='utf-8')) if previous.exists() else {}
        claimed={n['file'] for item in known.get('sources',[]) for n in item.get('originalChain',[])}
        assert local(dest,pkg) in claimed,'Refusing unrelated source archive collision'
        shutil.copyfile(p,dest)
    elif not dest.exists(): shutil.copyfile(p,dest)
    assert sha(dest)==h
    return {'file':local(dest,pkg),'sha256':h,'role':label,'originalRepositoryFile':p.relative_to(REPO).as_posix() if p.is_relative_to(REPO) else p.name}

def existing_ref(value,source_pkg):
    if not isinstance(value,str) or not value.lower().endswith(('.png','.json')): return None
    candidates=[source_pkg/value,DRAFT/value,REPO/value]
    for p in candidates:
        try: q=p.resolve()
        except OSError: continue
        if q.is_file(): return q
    return None

def referenced_files(value,source_pkg):
    found=[]
    def walk(v):
        if isinstance(v,dict):
            for k,item in v.items():
                if k in ('file','reference','generated','origin','sourcePalette','targetPalette','registrationRecord','originalReference','providerPackageFile','originalFiles'):
                    if isinstance(item,list):
                        for t in item:
                            p=existing_ref(t,source_pkg)
                            if p: found.append(p)
                    else:
                        p=existing_ref(item,source_pkg)
                        if p: found.append(p)
                if isinstance(item,(dict,list)): walk(item)
        elif isinstance(v,list):
            for x in v: walk(x)
    walk(value)
    return found

def palette_array(p):
    protect(p)
    return np.array(Image.open(p).convert('RGB')).reshape(-1,3)

def palette_file(pkg,name,paths=None,values=None):
    dest=pkg/'palettes'/name
    if paths:
        rgb=np.unique(np.concatenate([palette_array(p) for p in paths]),axis=0)
    else: rgb=np.unique(np.asarray(values,dtype=np.uint8).reshape(-1,3),axis=0)
    dest.parent.mkdir(parents=True,exist_ok=True)
    if dest.exists():
        existing=np.unique(np.array(Image.open(dest).convert('RGB')).reshape(-1,3),axis=0)
        assert np.array_equal(existing,rgb),'Refusing to change existing palette '+str(dest)
    else: Image.fromarray(rgb[None,:,:]).save(dest)
    return dest,rgb

def standard(name):
    p=DRAFT/(name+'.json'); d=read(p); image=DRAFT/(name+'.png');protect(image)
    return {'id':name,'metadata':d,'metadataPath':p,'image':image,'sourcePackage':SCARE}

def afterimage(color):
    e=standard('afterimage-'+color);d=e['metadata']
    e['metadata']={**d,'id':e['id'],'frameWidth':d['nativeFrameSize']['width'],'frameHeight':d['nativeFrameSize']['height'],'columns':d['atlas']['columns'],'rows':d['atlas']['rows'],'scale':{'numerator':25,'denominator':12},'mirrorX':True,'stretch':'none','blendMode':'normal','alphaMode':'blended','frameData':[{'frame':f['index'],'bounds':f['bounds'],'sockets':{'actorOrigin':copy.deepcopy(d['pivot'])},'contacts':[]} for f in d['frames']],'animations':[{'id':e['id']+'-fade','frames':list(range(d['frameCount'])),'durationsMs':[f['durationMs'] for f in d['frames']],'loop':False,'holdLast':False}],'paletteKind':'original-b-rgb','paletteRGB':d['palette']['rgb']}
    return e

def ground_entries():
    p=DRAFT/'ground-interaction.json'; d=read(p); result=[]
    for s in d['sheets']:
        a=s['animation']; item={**s,'animations':[{'id':s['id']+'-burst','frames':a['frames'],'durationsMs':a['durations'],'loop':a['loop'],'holdLast':a['holdLast']}],'status':d['status'],'authorizedForCoreIntegration':d['authorizedForCoreIntegration']}
        image=SCARE/s['file'];protect(image)
        result.append({'id':s['id'],'metadata':item,'metadataPath':p,'image':image,'sourcePackage':SCARE})
    return result

def all_entries():
    env=ground_entries()
    scare=[standard('thruster-dash-blue'),standard('thruster-brake-blue'),standard('startup-ring-blue'),afterimage('blue'),standard('warning-line-repeat'),standard('warning-line-end'),standard('dash-smear'),standard('directional-speed-lines'),standard('ground-skid-sparks'),*env]
    slaughter=[]
    for c in ('purple','green'):
        slaughter.extend([standard('thruster-dash-'+c),standard('thruster-brake-'+c),standard('startup-ring-'+c),afterimage(c)])
        for stem in ('dash-smear','directional-speed-lines'):
            e=standard(stem);e['id']=stem+'-'+c;e['recolour']=c;slaughter.append(e)
    slaughter.extend([standard('ground-skid-sparks'),*env])
    return [(SCARE,scare),(SLAUGHTER,slaughter)]

def actual_bounds(a):
    y,x=np.nonzero(a[:,:,3])
    return {'x':int(x.min()),'y':int(y.min()),'width':int(x.max()-x.min()+1),'height':int(y.max()-y.min()+1)} if len(x) else {'x':0,'y':0,'width':0,'height':0}

def animations(e):
    d=e['metadata'];id=e['id']
    if 'animations' in d: result=copy.deepcopy(d['animations'])
    else:
        suffix='loop' if d.get('loop') else ('stop' if id.startswith('thruster-brake') else 'burst')
        result=[{'id':id+'-'+suffix,'frames':list(range(d['frameCount'])),'durationsMs':d['durationsMs'],'loop':d.get('loop',False),'holdLast':d.get('holdLast',False)}]
    for a in result:
        if e.get('recolour'): a['id']=a['id'].replace(d['id'],id)
        a['sheet']=id;a['markers']=[]
    return result

def package_entry(pkg,e):
    d=e['metadata'];id=e['id'];src=e['image'];original=np.array(Image.open(src).convert('RGBA'));output=original.copy()
    chain=[archive(pkg,src,'exact-animation-candidate'),archive(pkg,e['metadataPath'],'original-animation-descriptor')]
    mech_socket=None
    if id.startswith('thruster'):
        socket_path=SCARE/'source/speed'/('mech-brake-sockets.json' if id.startswith('thruster-brake') else 'mech-thruster-sockets.json')
        book=read(socket_path);unit=id.rsplit('-',1)[-1];pose='brake' if id.startswith('thruster-brake') else 'dash'
        point=next(v for v in book['poses'] if v['unit']==unit and v['pose']==pose)
        record=archive(pkg,socket_path,'mech-socket-source');chain.append(record)
        if id.startswith('thruster-brake'):
            assert d.get('finalSocketPending') is False and d['mechSocket']['sha256']==sha(socket_path)
            assert d['mechSocket']['position']==point['position']
        assert abs(d['renderedDirectionDeg']-point['nozzleDirectionDegrees'])<.05
        mech_socket={'file':record['file'],'sha256':record['sha256'],'unit':unit,'pose':pose,'socket':point['socket'],'position':point['position'],'directionDeg':point['nozzleDirectionDegrees'],'mirroredDirectionDeg':(180-point['nozzleDirectionDegrees'])%360,'sourceFrameSize':{'width':192,'height':192},'sourcePivot':book['pivot'],'sourceScale':book['scale'],'classification':point.get('classification','existing-nozzle'),'existingNozzleShape':point.get('existingLegNozzleShape',True)}
    refs=referenced_files(d.get('source',{}),SCARE)
    if id.startswith('dash-smear'):
        refs.extend([SCARE/'draft/propulsion/smear-static.json',SCARE/'source/propulsion/dash-smear-generated.png',SCARE/'layers/blue-trail-light.png'])
    elif id.startswith('directional-speed-lines'):
        refs.extend([SCARE/'draft/propulsion/directional-speed-lines-derivation.json',SLAUGHTER/'draft/speed-lines-purple.png',SLAUGHTER/'draft/support-static-assets.json',SLAUGHTER/'palettes/phantom-purple.png'])
    elif id=='ground-skid-sparks': refs.extend([SCARE/'source/ground-skid-generated.png',SCARE/'source/friction-sparks-reference.png'])
    unique=[]
    for p in refs:
        if p.exists() and p not in unique: unique.append(p)
    chain.extend(archive(pkg,p,'original-source-chain') for p in unique)
    mapping=None
    if e.get('recolour'):
        blue=palette_array(SCARE/'palettes/blue-energy.png');target_path=SLAUGHTER/('palettes/phantom-'+e['recolour']+'.png');target=palette_array(target_path)
        assert len(blue)==7 and len(target)==5
        visible=original[:,:,3]>0
        mapping=[{'sourceRGB':rgb.tolist(),'targetRGB':target[int(BLUE_TO_FIVE[i])].tolist()} for i,rgb in enumerate(blue)]
        matched=np.zeros(visible.shape,dtype=bool)
        for i,rgb in enumerate(blue):
            mask=np.all(original[:,:,:3]==rgb,axis=2)&visible
            output[mask,:3]=target[int(BLUE_TO_FIVE[i])];matched|=mask
        assert np.array_equal(matched,visible),'Blue source has colours outside mapping'
        output[~visible]=0
        assert np.array_equal(output[:,:,3],original[:,:,3]),'Recolour altered alpha'
        palette_path=target_path;allowed=np.unique(target,axis=0)
        chain.extend([archive(pkg,SCARE/'palettes/blue-energy.png','mapping-source-palette'),archive(pkg,target_path,'mapping-target-palette')])
    elif d.get('paletteKind')=='original-b-rgb':
        palette_path,allowed=palette_file(pkg,'speed-'+id+'.png',values=d['paletteRGB'])
    else:
        paths=d['palette'] if isinstance(d.get('palette'),list) else [d['palette']]
        originals=[existing_ref(p,SCARE) for p in paths]
        assert all(originals),'Palette not found for '+id
        if len(paths)==1 and originals[0].is_relative_to(pkg/'palettes'):
            palette_path=originals[0];allowed=np.unique(palette_array(palette_path),axis=0)
        else:
            palette_path,allowed=palette_file(pkg,'speed-'+id+'.png',paths=originals)
            chain.extend(archive(pkg,p,'original-palette') for p in originals)
    width,height=d['frameWidth'],d['frameHeight'];count=d['frameCount'];cols,rows=d['columns'],d['rows']
    assert output.shape==(height*rows,width*cols,4),id+' atlas mismatch'
    assert max(width*cols,height*rows)<=2048 and count<=cols*rows
    expected={tuple(c) for c in allowed}
    assert {tuple(c) for c in np.unique(output[output[:,:,3]>0,:3],axis=0)}.issubset(expected),id+' off palette'
    frames=[];rgba_hashes=[];alphas=set();old_frames={f['frame']:f for f in d['frameData']}
    for i in range(count):
        x=i%cols*width;y=i//cols*height;a=output[y:y+height,x:x+width]
        b=actual_bounds(a);assert b==old_frames[i]['bounds'],id+' actual bounds mismatch at '+str(i)
        f=copy.deepcopy(old_frames[i]);f['bounds']=b
        for point in [*f['sockets'].values(),*f['contacts']]:
            assert 0<=point['x']<=width and 0<=point['y']<=height,id+' point outside frame'
        frames.append(f);rgba_hashes.append(hashlib.sha256(a.tobytes()).hexdigest());alphas.update(int(v) for v in np.unique(a[:,:,3]))
    if id.startswith('afterimage'):
        assert frames[-1]['bounds']['width']==0 and frames[-1]['bounds']['height']==0
        source_path=existing_ref(d['source']['file'],SCARE);source=np.array(Image.open(source_path).convert('RGBA').crop((0,0,192,192)).resize((384,384),Image.Resampling.NEAREST))
        mask=source[:,:,3]>0
        for i in range(count-1):
            x=i%cols*width;y=i//cols*height;a=output[y:y+height,x:x+width]
            assert np.array_equal(a[:,:,3]>0,mask) and np.array_equal(a[mask,:3],source[mask,:3]),id+' no longer exact B pixels'
        assert sum(animations(e)[0]['durationsMs'])==300
    dest=pkg/(id+'.png')
    if dest.exists() and sha(dest)!=sha(src):
        previous=pkg/'manifest.json'
        assert previous.exists() and any(s['file']==dest.name for s in json.loads(previous.read_text(encoding='utf-8'))['sheets']),'Refusing existing artwork collision: '+str(dest)
    if e.get('recolour'): Image.fromarray(output).save(dest)
    elif not dest.exists() or sha(dest)!=sha(src): shutil.copyfile(src,dest)
    assert np.array_equal(np.array(Image.open(dest).convert('RGBA')),output)
    if not e.get('recolour'): assert sha(dest)==sha(src),'Direct package copy changed bytes'
    entry={'id':id,'file':dest.name,'frameWidth':width,'frameHeight':height,'columns':cols,'rows':rows,'frameCount':count,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':12},'pivot':copy.deepcopy(d['pivot']),'mirrorX':True,'alphaMode':'binary' if alphas.issubset({0,255}) else 'blended','alphaLevels':sorted(alphas),'blendMode':'normal','layerRole':'warning' if id.startswith('warning') else ('body' if id.startswith('afterimage') else ('debris' if id.startswith('ground') else 'body')),'stretch':'none','palette':local(palette_path,pkg),'classification':'modified' if e.get('recolour') or id.startswith('warning') else d.get('source',{}).get('classification',d.get('source',{}).get('type','direct')),'pngSha256':sha(dest),'frameRgbaSha256':rgba_hashes,'socketsPending':False,'sourceSocketCoordinatesComplete':True,'runtimeSocketBindingVerified':False,'source':{'file':chain[0]['file'],'sha256':chain[0]['sha256'],'descriptor':chain[1]['file'],'originalChain':chain}}
    for k in ('renderedDirectionDeg','maxLengthCanvasPx','visualFlashMs','centerLineNativeThicknessPixels','trigger','lifecycle','attachment','fullyTransparentFromMs','nominalLifetimeMs','alphaPolicy'):
        if k in d: entry[k]=d[k]
    if pkg==SLAUGHTER and id in ('ground-skid-sparks','ground-dust','ground-rain'):
        entry['source']['upstreamClassification']=entry['classification'];entry['classification']='direct'
    if mech_socket: entry['mechSocket']=mech_socket
    if id.startswith('thruster-brake'): entry['finalSocketPending']=False
    if mapping: entry['colourMapping']=mapping;entry['geometryAndAlphaMatchBlueSource']=True
    return entry,frames,animations(e)

def validate(pkg,m):
    assert m['authorizedForCoreIntegration'] is False and m['status']=='implemented-awaiting-review'
    preview=m['review']['runtimePreviewAuthorized']
    assert isinstance(preview,bool)
    if preview:
        assert m['review']['runtimePreviewScope']==TEMP_PREVIEW_SCOPE
        assert any(a.get('status')=='preview-only' and a.get('scope')==TEMP_PREVIEW_SCOPE for a in m['approvals'])
        assert m['authorization']==AUTHORIZATION+'；仅核心自有分支临时接入录像已获授权，不合main'
    else: assert m['authorization']==AUTHORIZATION
    sheets={s['id']:s for s in m['sheets']};assert len(sheets)==len(m['sheets'])
    ids=set()
    for s in m['sheets']:
        for key in ('file','palette'):
            p=s[key];assert ':' not in p and '\\' not in p and not any(x in ('..','.','draft') for x in p.split('/'));assert (pkg/p).is_file()
        assert sha(pkg/s['file'])==s['pngSha256'] and s['scale']=={'numerator':25,'denominator':12}
        assert len(m['frameData'][s['id']])==s['frameCount']
    for a in m['animations']:
        assert a['id'] not in ids;ids.add(a['id']);s=sheets[a['sheet']]
        assert len(a['frames'])==len(a['durationsMs']) and a['frames'] and all(0<=i<s['frameCount'] for i in a['frames']) and all(t>0 for t in a['durationsMs'])
    assert m['particleEmitters']==0 and m['review']['dynamicVisualApproved'] is False
    assert m['kind']=='skill' and all(s['layerRole'] in ('actor','shadow','warning','core','body','edge','smoke','debris','decal') for s in m['sheets'])
    assert all(s['socketsPending'] is False and s['finalSocketPending'] is False and abs(s['renderedDirectionDeg']-45)<1e-9 for s in m['sheets'] if s['id'].startswith('thruster-brake'))
    assert all(all(k in item for k in ('files','classification','origin','license','changes')) for item in m['sources'])
    assert {f for item in m['sources'] for f in item['files']}=={s['file'] for s in m['sheets']}
    return {'packageId':m['packageId'],'sheets':len(m['sheets']),'frames':sum(s['frameCount'] for s in m['sheets']),'animations':len(m['animations']),'alphaByAfterimage':{s['id']:s['alphaLevels'] for s in m['sheets'] if s['id'].startswith('afterimage')},'largestFileBytes':max((pkg/s['file']).stat().st_size for s in m['sheets']),'runtimePreviewAuthorized':m['review']['runtimePreviewAuthorized']}

def write_readme(pkg,m):
    p=pkg/'README.md';text=p.read_text(encoding='utf-8-sig')
    text=text.replace('没有制作动画、正式manifest、游戏接入或合并main。','本段记录旧静态参考；当时未制作动画或清单，当前动画候选以文末交付状态为准，未游戏接入或合并main。')
    text=text.replace('这是方向确认阶段，不作正式manifest；用户确认后再做逐帧动画，之后按用户授权打包。','本段为旧静态参考归档；当前已按最新方向与制作授权完成动画候选打包，详见文末，仍待动态验收及接入授权。')
    text=text.replace('当前未制作动画或正式manifest，未授权当前未修正候选直接接入；用户已允许修正后直接做动画，不再增加静态确认步骤。','旧静态参考当时未制作动画或清单；当前已按最新制作授权完成动画候选包，不再增加静态确认步骤，仍未授权接入。')
    text=text.replace('最终推进器喷口尚待机体agent给出；板上喷焰只按背部/前方做静态位置示意，不作为最终socket交付。','旧静态板上的喷焰只按背部/前方做位置示意；当前背喷口及D腿脚出点均已补齐，准确源坐标和预绘角度见文末候选manifest，实机绑定仍待验收。')
    text=text.replace('用户确认静态后才继续动画与正式包装。','此句对应旧静态阶段；最新方向已通过并获直接动画制作授权，当前候选包装见文末。')
    start='<!-- speed-candidate-package:start -->';end='<!-- speed-candidate-package:end -->'
    if start in text:
        begin=text.index(start);finish=text.index(end,begin)+len(end);text=text[:begin]+text[finish:]
    preview_text='用户于2026-10-03明确允许临时接入并录制：仅核心自有分支、1920×1080/0.48、正常与0.25慢放、不合main。review.runtimePreviewAuthorized=true只记录此限定；正式接入授权与动态通过均false。' if m['review']['runtimePreviewAuthorized'] else '实机临时接入录像尚待必要授权；当前runtimePreviewAuthorized=false。'
    body=['',start,'## 动画候选包（2026-10-03 最新交付状态）','',f"根目录候选为{len(m['sheets'])}表、{sum(s['frameCount'] for s in m['sheets'])}帧、{len(m['animations'])}动画；`manifest.json`状态为已实现待验收，`authorizedForCoreIntegration=false`：尚待动态视觉确认与正式接入授权。仅不改机体、由特效承担速度的方向及直接制作动画获得授权；上文静态说明保留为历史参考，不代表本轮动画或实机通过。",'', '| 素材 | 帧数 | 来源 |','| --- | ---: | --- |']
    for s in m['sheets']:
        if pkg==SLAUGHTER and s['id'] in ('ground-skid-sparks','ground-dust','ground-rain'): origin='直接复制scare本轮候选，非已批准素材；上游新做/改造来源链保留'
        elif s['id'].startswith('afterimage'): origin='真实机体B帧逐像素派生；固定原RGB/剪影，离散透明度衰减'
        elif s['id'].startswith('warning'): origin='已批准磁轨中心3行位图裁切改造；批准不扩展至威吓新动画'
        elif 'colourMapping' in s: origin='蓝色动画固定五色重映射；形状、alpha、尺寸、pivot不变'
        elif s['id'].startswith('thruster-brake'): origin='蓝色参考编辑新做、紫绿改造；D脚踝出点朝前下45°预绘'
        elif s['id'].startswith('thruster-dash'): origin='蓝色参考编辑新做、紫绿改造；真实B背喷口角预绘'
        elif s['id'].startswith('startup'): origin='蓝色参考编辑新做、紫绿改造；起步空心环留在出发点'
        elif s['id'] in ('ground-dust','ground-rain'): origin='现有项目地面位图参考编辑生成；同包来源副本'
        else: origin='现有位图内部纹理移位、片段运动及alpha改造'
        label={'new':'新做','modified':'改造','direct':'直接使用'}[s['classification']]
        body.append(f"| `{s['id']}` | {s['frameCount']} | {label}：{origin} |")
    body.extend(['','全部运行贴图固定25/12，无拉伸；素材、色板及来源副本均为本包相对路径。碎片烘入贴图，粒子发射器0。原方向参考与前景机体PNG保持。','', '长喷焰已按真实B背喷口方向预绘；D腿脚指定出点已齐：蓝(96,112.5)、紫(103,111.5)、绿(105,113.5)，坐标为原192×192机体帧，pivot96,128、机体25/6。三色制动焰均预绘45°，镜像135°，最大原生长度56.147px；`socketsPending=false`，源坐标已齐，实机绑定待验收。机体PNG不加新喷口，FX以本表pivot和25/12对齐源socket换算后的世界点。尘土/雨水仅按真实地面与材质接触二选一、擦痕仅真实触地；残影非均匀近密远疏采样，按战斗时钟衰减，暂停冻结、重开清理。','', '三色残影均384×384/pivot192,256、6帧300ms；蓝紫alpha为128/96/64/48/32/0，绿为144/112/80/56/32/0，不叠乘旧静态透明度。当前只交待动态验收候选包。', '', preview_text+' 离线合成不替代实机证据。',end,''])
    p.write_text(text.rstrip()+'\n'+'\n'.join(body),encoding='utf-8')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');parser.add_argument('--temporary-runtime-preview',action='store_true',help='Use only after explicit user authorization for core-owned-branch recording; never authorizes formal integration');args=parser.parse_args()
    if args.check:
        print(json.dumps([validate(p,json.loads((p/'manifest.json').read_text(encoding='utf-8'))) for p in (SCARE,SLAUGHTER)],ensure_ascii=True));return
    for pkg in (SCARE,SLAUGHTER): guard(pkg)
    reports=[]
    for pkg,entries in all_entries():
        m={'schemaVersion':1,'packageId':'skills.'+pkg.name,'kind':'skill','deliveryStage':'animation-candidate','candidateBuildTool':'tools/package_speed_candidates.py','date':DATE,'status':'implemented-awaiting-review','authorization':AUTHORIZATION,'authorizedForCoreIntegration':False,'sheets':[],'animations':[],'frameData':{},'audio':[],'sources':[],'particleEmitters':0,'approvals':[{'date':DATE,'scope':'用户仅确认不改原机体、由特效承担速度的方向，并授权按修正要求直接制作动画；不包含新动画动态通过、接入或实机预览授权。','status':'direction-approved','productionScope':'revision and animation production only','animationVisualApproved':False,'runtimeIntegrationAuthorized':False}],'review':{'dynamicVisualApproved':False,'runtimePreviewAuthorized':False,'wholeSkillUserApproved':False,'formalCamera':{'width':1920,'height':1080,'zoom':.48},'normalAndQuarterSpeedRuntimeCapturePending':True},'integrationContract':{'clock':'actual pausable combat clock; never Phaser wall timers','scale':{'numerator':25,'denominator':12},'stretch':'none','foregroundMechChanges':False,'backNozzle':'Use supplied same-frame mech source socket plus pivot conversion; bitmap outlet is not actor origin','brake':'D leg/foot designated source outlet supplied;45deg right/135deg mirrored pre-rendered, maximum native length56.147px. Source coordinates complete, runtime binding/visual review pending' ,'groundContact':'Actual ground/material contact required; airborne is not contact; dust/rain mutually exclusive','afterimage':'Nonuniform near-dense/far-sparse emission, original B-frame pixels,300ms independent fade; do not clear latest ghosts at old150ms recovery','pauseRestart':'Freeze animation/UV/fade with combat; clear every instance on restart/shutdown','warning':'Scare only: fixed3px native orange-red repeat/end; white flash at actual lock/rush edge without launch delay','runtimeParticles':0}}
        prior=pkg/'manifest.json'
        old=json.loads(prior.read_text(encoding='utf-8')) if prior.exists() else {}
        preview=args.temporary_runtime_preview or (old.get('review',{}).get('runtimePreviewAuthorized') is True and old.get('review',{}).get('runtimePreviewScope')==TEMP_PREVIEW_SCOPE)
        if preview:
            m['review']['runtimePreviewAuthorized']=True;m['review']['runtimePreviewScope']=copy.deepcopy(TEMP_PREVIEW_SCOPE)
            m['authorization']=AUTHORIZATION+'；仅核心自有分支临时接入录像已获授权，不合main'
            m['approvals'].append({'date':DATE,'status':'preview-only','scope':copy.deepcopy(TEMP_PREVIEW_SCOPE),'evidence':'2026-10-03 human user explicitly allowed temporary integration and recording','authorizedForCoreIntegration':False,'dynamicVisualApproved':False})
        for e in entries:
            s,fd,an=package_entry(pkg,e);m['sheets'].append(s);m['frameData'][s['id']]=fd;m['animations'].extend(an);m['sources'].append({'files':[s['file']],'classification':s['classification'],'origin':'; '.join(n['originalRepositoryFile'] for n in s['source']['originalChain'] if n['role']=='original-source-chain') or s['source']['originalChain'][0]['originalRepositoryFile'],'license':'existing-project-asset and builtin-imagegen-output where declared by source','changes':s.get('colourMapping') and 'Fixed seven-blue to five-target palette remapping only; geometry/alpha unchanged' or ('Exact current candidate byte copy; upstream creation/modification remains in the archived source descriptor; this copy does not claim artwork approval'),'sheet':s['id'],**s['source']})
        report=validate(pkg,m)
        if report['largestFileBytes']>50*1024*1024: raise RuntimeError('File exceeds50MB; notify user before further packaging')
        (pkg/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        write_readme(pkg,m);reports.append(report)
    assert all(sha(p)==h for p,h in PROTECTED.items()),'Source changed during package; rerun from current producer output'
    print(json.dumps({'status':'CANDIDATES_ONLY','authorizedForCoreIntegration':False,'protectedSourcesUnchanged':True,'packages':reports},ensure_ascii=True))

if __name__=='__main__':main()
