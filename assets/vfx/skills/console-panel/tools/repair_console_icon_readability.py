from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json,hashlib,shutil
ROOT=Path(r'C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port');PKG=ROOT/'assets/vfx/skills/console-panel';ART=ROOT/'artifacts/1010/console-panel'
reference=ROOT/'assets/vfx/skills/rail-tether/magnetic-field.png';shutil.copyfile(reference,PKG/'source/emp-ring-reference.png')
palette=Image.open(PKG/'palettes/console.png').convert('RGB');colors=list(palette.getdata());bright=[(43,103,126),(85,215,231),(162,228,233),(213,252,247)]
colors=list(dict.fromkeys(colors+bright));palette=Image.new('RGB',(len(colors),1));palette.putdata(colors);palette.save(PKG/'palettes/console.png')
# Existing ring pixels become a discrete cyan-white function glyph. Do not widen a bolt.
field=Image.open(PKG/'source/emp-ring-reference.png').convert('RGBA');ring=field.crop((576,576,1152,1152));ar=np.array(ring)
bg=ar[0,0,:3];is_bg=np.all(ar[:,:,:3]==bg,axis=2);ar[is_bg,3]=0
print('EMP reference background',bg.tolist(),'source0alpha',int(ar[0,0,3]))
ring=Image.fromarray(ar,'RGBA');b=ring.getbbox();ring=ring.crop(b)if b else ring
halo=Image.open(PKG/'source/gate-reference.png').convert('RGBA')
def token(im):
 im=im.convert('RGBA');a=np.array(im);visible=a[:,:,3]>0
 if visible.any():
  yx=np.argwhere(visible);xmin,ymin=int(yx[:,1].min()),int(yx[:,0].min());xmax,ymax=int(yx[:,1].max()+1),int(yx[:,0].max()+1);im=im.crop((xmin,ymin,xmax,ymax))
 scale=min(52/im.width,52/im.height);size=(max(1,round(im.width*scale)),max(1,round(im.height*scale)));im=im.resize(size,Image.Resampling.NEAREST)
 a=np.array(im);lum=a[:,:,:3].astype(float)@np.array([.2126,.7152,.0722]);v=a[:,:,3]>0
 if v.any():
  lo,hi=float(lum[v].min()),float(lum[v].max());levels=np.floor((lum-lo)/max(hi-lo,1)*2).astype(int)+1;levels=np.clip(levels,1,3)
  a[:,:,:3]=np.array(bright,dtype=np.uint8)[levels];a[:,:,3]=np.where(v,255,0).astype(np.uint8);a[~v,:3]=0
 out=Image.new('RGBA',(56,56));out.alpha_composite(Image.fromarray(a,'RGBA'),((56-size[0])//2,(56-size[1])//2));return out
emp=token(ring);gate=token(halo);emp.save(PKG/'key-emp-mark.png');gate.save(PKG/'key-gate-mark.png')
names=['turret','emp','power','heat','gate','decoy'];icons=[Image.open(PKG/f'key-{n}-mark.png').convert('RGBA')for n in names]
sheet=Image.new('RGBA',(168,112))
for i,im in enumerate(icons):sheet.alpha_composite(im,((i%3)*56,(i//3)*56))
sheet.save(PKG/'key-marks.png')
reg=json.loads((PKG/'registration.json').read_text(encoding='utf-8'));reg['sourceHashes']['emp-ring-reference.png']={'original':str(reference).replace('\\','/'),'sha256':hashlib.sha256(reference.read_bytes()).hexdigest()};reg['sourceCrops']['emp']={'file':'source/emp-ring-reference.png','sheetFrame':4,'frameRect':[576,576,576,576],'visibleCrop':list(b),'role':'function glyph only; actual hold UI remains a bar','process':'uniform NN fit, exact constant background removal, discrete cyan-white remap'};reg['sourceCrops']['gate']={'file':'source/gate-reference.png','role':'function glyph only','process':'same original halo shape and uniform NN fit; minimum cyan midtone, no stretch'};reg['offlinePreviewOnly']=True;reg['technicalPreviewAuthorized']=False;reg['runtimePreviewAuthorized']=False

dataPath=Path(r'C:/Morningstar_Port/tmp/handoff/mail/console-ui/out/022-console-texture-slot-data.md');shutil.copyfile(dataPath,PKG/'source/console-texture-slot-data.md')
reg.update({'sourceSlotDataReceived':True,'sourceSlotDataDate':'2026-10-04 10:07 UTC','sourceSlotDataFile':'source/console-texture-slot-data.md','sourceSlotDataSHA256':hashlib.sha256(dataPath.read_bytes()).hexdigest(),'finalSlotConfirmed':False,'candidateNativeSizeSuitableByUIData':True,'borderPx':2,'logicalBorderPx':1.92,'candidateSafeTextRect':{'x':20,'y':20,'width':209,'height':68},'safeZoneEndpoints':{'x':[20,229],'y':[20,88]},'candidateIconRect':{'x':173,'y':26,'width':56,'height':56},'iconLocalCenter':{'x':201,'y':54},'actualTextPositions':{'title':[19.2,19.2],'status':[19.2,53.76],'titleFontPx':16.32,'statusFontPx':12.48},'widthDifferenceResolution':'250 vs249.6: crop or uniform fit only, no non-uniform stretch and no logical-slot change','liveFeedHoles':{'main':[336,102.6,1248,480.6],'room':[643.2,712.8,633.6,286.2]},'holdDragAssets':'No active hold/drag textures; prior source samples archived only; fixed expanded slots await UI contract'})
reg['unconfirmed']=['User material/dynamic acceptance','Final E-stage texture keys/registration','Hold/drag expanded slots and dimensions; not preproduced','Final artwork palette/timing and formal integration']
reg['emp']='Clear cyan-white ring function glyph only; hold contract remains bar, no active hold texture pending dimensions'

(PKG/'registration.json').write_text(json.dumps(reg,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
m=json.loads((PKG/'manifest.json').read_text(encoding='utf-8'));m['technicalPreviewAuthorized']=False;m['offlinePreviewOnly']=True;m['runtimePreviewAuthorized']=False;m['sourceSlotDataReceived']=True;m['candidateNativeSizeSuitableByUIData']=True;m['borderPx']=2;m['authorizationScope']='002 authorizes offline candidate creation only; no real core/UI preview or formal integration authorization'
def bd(im):
 b=im.getbbox();return {'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]}
m['frameData']['key-emp-mark'][0]['bounds']=bd(emp);m['frameData']['key-gate-mark'][0]['bounds']=bd(gate);m['frameData']['key-marks'][1]['bounds']=bd(emp);m['frameData']['key-marks'][4]['bounds']=bd(gate)
for source in m['sources']:
 if source['files']==['key-emp-mark.png']:source['origin']='source/emp-ring-reference.png frame4';source['changes']='Uniform NN fit of existing ring shape, discrete cyan-white UI remap; function glyph only, no magnetic gameplay or EMP ring mechanic'
 if source['files']==['key-gate-mark.png']:source['changes']='Original energy halo silhouette; uniform NN fit; visible pixels mapped to cyan-white mid/high palette; no stretch'
(PKG/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Recompose only from final candidate textures and unchanged historical actual screenshot.
bg=Image.open(ART/'source-background.png').convert('RGB');font=ImageFont.truetype(r'C:/Windows/Fonts/consola.ttf',14)
areas={'main':(336,102,1248,482),'room':(643,712,634,287),'guardian':(336,712,288,287),'log':(1296,712,288,287),'adjacent':(57,113,250,459),'power':(48,27,250,60),'tabs':(336,27,1248,38)}
state_sheet=Image.open(PKG/'key-frame-states.png').convert('RGBA');frames=[state_sheet.crop(((i%2)*250,(i//2)*108,(i%2+1)*250,(i//2+1)*108))for i in range(6)]
positions=reg['keyPositionsCanvas']
def comp(state,label):
 out=bg.convert('RGBA')
 for n,(x,y,w,h)in areas.items():out.alpha_composite(Image.open(PKG/f'panel-frame-{n}.png').convert('RGBA'),(x-6,y-6))
 for n,x,y in [('adjacent',1612,113),('power',1622,27)]:out.alpha_composite(Image.open(PKG/f'panel-frame-{n}.png').convert('RGBA'),(x-6,y-6))
 for i,(x,y)in enumerate(positions):out.alpha_composite(frames[state],(x,y));out.alpha_composite(icons[i],(x+173,y+26))
 for n in ['main','room']:
  x,y,w,h=areas[n];out.paste(bg.crop((x,y,x+w,y+h)),(x,y))
 ImageDraw.Draw(out).text((48,1008),'OFFLINE ART / SIZE PENDING / '+label,font=font,fill=(162,190,195,255));return out.convert('RGB')
static=comp(0,'SOURCE TEXT AND LIVE FEEDS RETAINED');static.save(ART/'console-panel-static.png');gray=np.rint(np.array(static).astype(float)@np.array([.2126,.7152,.0722])).clip(0,255).astype(np.uint8);Image.fromarray(gray,'L').save(ART/'console-panel-static-gray.png')
order=[0,1,0,2,3,4,5,3,4,5,0];dur=[800,90,200,800,120,120,120,120,120,120,600];labels=['IDLE','PRESSED','IDLE','DISABLED','BUSY A','BUSY B','BUSY C','BUSY A','BUSY B','BUSY C','IDLE'];full=[comp(s,'MATERIAL '+labels[i]+' / ACTUAL TEXT REMAINS PENDING')for i,s in enumerate(order)];fixed=full[0].quantize(colors=224,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE);gif=[im.quantize(palette=fixed,dither=Image.Dither.NONE)for im in full]
for file,times in [('console-panel-states.gif',dur),('console-panel-states-quarter-speed.gif',[t*4 for t in dur])]:gif[0].save(ART/file,save_all=True,append_images=gif[1:],duration=times,loop=0,optimize=False,disposal=2)
checks=json.loads((ART/'checks.json').read_text(encoding='utf-8'));checks['offlinePreviewOnly']=True;checks['sourceBackgroundSHA256']=hashlib.sha256((ART/'source-background.png').read_bytes()).hexdigest()
for row in checks['pngAssets']:
 p=PKG/row['file'];im=Image.open(p).convert('RGBA');arr=np.array(im);assert set(np.unique(arr[:,:,3]))<={0,255};assert all(tuple(c)in colors for c in np.unique(arr[arr[:,:,3]>0,:3],axis=0));row['sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
for n in ['main','room']:
 x,y,w,h=areas[n];assert np.array_equal(np.array(static.crop((x,y,x+w,y+h))),np.array(bg.crop((x,y,x+w,y+h))))
a=Image.open(ART/'console-panel-states.gif');b2=Image.open(ART/'console-panel-states-quarter-speed.gif');assert a.n_frames==b2.n_frames
for i in range(a.n_frames):
 a.seek(i);b2.seek(i);assert np.array_equal(np.array(a.convert('RGB')),np.array(b2.convert('RGB')));assert b2.info['duration']==a.info['duration']*4
checks['iconReadability']={'empVisiblePixels':int((np.array(emp)[:,:,3]>0).sum()),'gateVisiblePixels':int((np.array(gate)[:,:,3]>0).sum()),'visibleLuminanceMin':float(np.array(bright[1])@np.array([.2126,.7152,.0722])),'noBoltStretch':True}
(ART/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=PKG/'README.md';text=p.read_text(encoding='utf-8').replace('technicalPreviewAuthorized=true只指离线素材合成','technical/runtimePreviewAuthorized=false，offlinePreviewOnly=true只指離线素材合成').replace('余雷、启动/保险按钮','磁场清晰环（仅UI标记）、启动/保险按钮').replace('18表29帧','18表28帧');text=text.replace('18表28帧','16表26帧').replace('EMP采用往返条候选144×16与12×12指针，未做旧参考圆环。hold展开区尺寸缺失，未实现任何新精细机制。','EMP精细合同仍为往返条；本包仅交功能图标，hold/drag展开槽未定，未提前制作或注册其纹理。早期条/指针样例仅留source归档。').replace('对齐局部214,54','对齐局部201,54').replace('safeTextRect18,14,154,80只是准备值，等待console-ui合同。','022 DATA已收：safe区x20..229/y20..88，2px边框，标记173,26,56,56位于其内；文字位置保持19.2/19.2与19.2/53.76。250与249.6的0.4px差仅裁切或等比处理，真实槽不变。')
text+='\nEMP图标改造已有磁场波纹第4帧，固定环形UI标记且映射青白；不调用磁力玩法，hold仍为往返条。GATE沿用现有能源halo形状并离散提亮。两者新用途和观感待用户。\n';text+='\n已收到console-ui 022尺寸DATA（2026-10-04 10:07UTC），sourceSlotDataReceived=true仅指数据收讫，不代表用户美术通过。主屏/ROOM孔位保持透明，真正相机由UI实时渲染。hold/drag展开槽尚未定，本轮不制作其功能；正式加载留E阶段。\n';p.write_text(text,encoding='utf-8')
print(json.dumps({'status':'READABILITY_REPAIRED','counts':checks['counts'],'checks':checks['iconReadability'],'mainRoomPixelsChanged':0,'offlinePreviewOnly':True,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':False},ensure_ascii=False))
