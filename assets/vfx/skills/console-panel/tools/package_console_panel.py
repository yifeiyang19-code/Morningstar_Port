from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json,hashlib,shutil
ROOT=Path(r'C:/Users/yifei/.codex/worktrees/boss-vfx-fx/Morningstar_Port')
PKG=ROOT/'assets/vfx/skills/console-panel'; ART=ROOT/'artifacts/1010/console-panel'
MAIN=Path(r'C:/Morningstar_Port')
GEN=Path(r'C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f')
source_map={
 'frame-reference.png':MAIN/'assets/images/rework/production-study-v1/engine-buttons-v1.png',
 'frame-first-reference.png':GEN/'exec-1bc770d2-2b8a-492d-800d-be771da11a6b.png',
 'frame-state-generated.png':GEN/'exec-2aefe2d0-b86f-41ec-93fd-c7bbcb76d8a3.png',
 'turret-reference.png':MAIN/'assets/images/brothers/turret_attack.png',
 'player-reference.png':MAIN/'assets/images/player/player_idle.png',
 'gate-reference.png':MAIN/'assets/source-packs/craftpix/energy/original/2 Objects/6_2.png',
 'controls-reference.png':MAIN/'tmp/handoff/console-keys-proposal.png'}
sc=json.loads((ROOT/'assets/vfx/skills/scavenger/manifest.json').read_text(encoding='utf-8'))
emp_sheet=next(x for x in sc['sheets'] if x['id']=='afterbolt');source_map['emp-reference.png']=ROOT/'assets/vfx/skills/scavenger'/emp_sheet['file']
for name,p in source_map.items():shutil.copyfile(p,PKG/'source'/name)
BG=Path(r'C:/Morningstar_Port/tmp/worktrees/console-ui/artifacts/acceptance/console-panel/2026-10-04T09-44-22-538Z/frame-defense-default.png')
shutil.copyfile(BG,ART/'source-background.png')
source_hashes={name:{'original':str(p).replace('\\','/'),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for name,p in source_map.items()}
source_hashes['source-background.png']={'original':str(BG).replace('\\','/'),'sha256':hashlib.sha256(BG.read_bytes()).hexdigest(),'realSceneCapture':True,'canvas':[1920,1080],'newRuntimeEvidence':False}
# Colour extraction from existing/generated reference pixels, never code-drawn art.
gen=Image.open(PKG/'source/frame-state-generated.png').convert('RGBA')
a=np.array(gen);vis=a[a[:,:,3]>220,:3];strip=Image.fromarray(vis.reshape(1,-1,3),'RGB').quantize(colors=22,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
pp=strip.getpalette();metal=[tuple(pp[i*3:i*3+3])for i in range(22)]
region=Image.open(MAIN/'assets/palettes/underEast.png').convert('RGB');region_colors=list(region.getdata())
controls=Image.open(PKG/'source/controls-reference.png').convert('RGB')
accents=[controls.getpixel(p) for p in [(74,210),(733,210),(1340,214),(96,656),(710,657),(1342,652)]]
# Add colour samples belonging to confirmed control accents and existing UI text.
accents += [(104,226,163),(85,215,231),(243,203,80),(255,132,54),(186,132,248),(186,235,212),(101,122,131),(150,174,179)]
colors=list(dict.fromkeys(region_colors+metal+accents))
pal=Image.new('RGB',(len(colors),1));pal.putdata(colors);pal.save(PKG/'palettes/console.png')
palarr=np.array(colors,dtype=np.int16)
def quant(im,binary=True):
 arr=np.array(im.convert('RGBA'));rgb=arr[:,:,:3].reshape(-1,3).astype(np.int16);idx=[]
 for start in range(0,len(rgb),8192):
  diff=rgb[start:start+8192,None,:]-palarr[None,:,:];idx.extend(np.argmin(np.sum(diff.astype(np.int32)**2,axis=2),axis=1))
 arr[:,:,:3]=np.array(colors,dtype=np.uint8)[np.array(idx)].reshape(arr.shape[:2]+(3,))
 if binary:arr[:,:,3]=np.where(arr[:,:,3]>=220,255,0)
 else:arr[:,:,3]=np.array([0,64,128,192,255],np.uint8)[np.clip(np.rint(arr[:,:,3]/64),0,4).astype(int)]
 arr[arr[:,:,3]==0,:3]=0;return Image.fromarray(arr,'RGBA')
def fit(im,size):
 scale=min(size[0]/im.width,size[1]/im.height);w=max(1,round(im.width*scale));h=max(1,round(im.height*scale));im=im.resize((w,h),Image.Resampling.NEAREST)
 out=Image.new('RGBA',size);out.alpha_composite(im,((size[0]-w)//2,(size[1]-h)//2));return out
# Shared source crop, equal cells, common resize; no visible-bound per-frame re-centering.
boxes=[(0,324,512,556),(512,324,1024,556),(0,669,512,901),(512,669,1024,901),(0,1016,512,1248),(512,1016,1024,1248)]
raw=[quant(fit(gen.crop(b),(250,108)))for b in boxes]
# Thin bevel: repeat/crop existing border pixels and corners. No lines/shapes drawn.
seed=raw[0].crop(raw[0].getbbox())
def tiled_patch(out,patch,box):
 x,y,w,h=box
 for yy in range(y,y+h,patch.height):
  for xx in range(x,x+w,patch.width):out.alpha_composite(patch.crop((0,0,min(patch.width,x+w-xx),min(patch.height,y+h-yy))),(xx,yy))
def border(size,thick=2):
 w,h=size;out=Image.new('RGBA',size);s=seed;t=thick
 # Two-native-pixel blue/brass bevel cut from existing painted material, then repeated.
 corner=s.crop((6,6,6+t,6+t))
 for pos in [(0,0),(w-t,0),(0,h-t),(w-t,h-t)]:out.alpha_composite(corner,pos)
 tiled_patch(out,s.crop((12,6,s.width-12,6+t)),(t,0,w-2*t,t))
 tiled_patch(out,s.crop((12,s.height-6-t,s.width-12,s.height-6)),(t,h-t,w-2*t,t))
 tiled_patch(out,s.crop((6,12,6+t,s.height-12)),(0,t,t,h-2*t))
 tiled_patch(out,s.crop((s.width-6-t,12,s.width-6,s.height-12)),(w-t,t,t,h-2*t));return out

base=border((250,108));frames=[base.copy()]
# Pressed palette edit acts on the inner side of the already-painted bevel, preserving its silhouette.
pressed=np.array(base);pa=pressed.copy();sel=pa[:,:,3]>0
pa[sel,:3]=(pa[sel,:3].astype(float)*.68).astype(np.uint8);frames.append(quant(Image.fromarray(pa,'RGBA')))
dis=np.array(base);gray=(dis[:,:,:3].astype(float)@np.array([.2126,.7152,.0722]));dis[:,:,:3]=np.stack([gray*.78,gray*.88,gray],axis=2).astype(np.uint8);frames.append(quant(Image.fromarray(dis,'RGBA')))
# Amber cues are original pixels cropped from generated busy light, not procedural rectangles.
cue=gen.crop((607,839,683,890));cue=quant(cue.resize((24,16),Image.Resampling.NEAREST))
for x in [21,113,205]:
 f=base.copy();f.alpha_composite(cue,(x,91));frames.append(f)
sheet=Image.new('RGBA',(500,324))
for i,f in enumerate(frames):sheet.alpha_composite(f,((i%2)*250,(i//2)*108))
sheet.save(PKG/'key-frame-states.png');base.save(PKG/'key-frame.png')
# Dedicated tokens reused from existing weapon, electrical, button, halo and player pixels.
tur=Image.open(PKG/'source/turret-reference.png').convert('RGBA');tur=tur.crop((0,0,58,tur.height))
em=Image.open(PKG/'source/emp-reference.png').convert('RGBA').crop((0,0,emp_sheet['frameWidth'],emp_sheet['frameHeight']))
button=Image.open(PKG/'source/frame-reference.png').convert('RGBA')
power=button.crop((214,214,445,448));heat=button.crop((248,859,411,1024))
gate=Image.open(PKG/'source/gate-reference.png').convert('RGBA')
player=Image.open(PKG/'source/player-reference.png').convert('RGBA').crop((0,0,128,128));player=player.crop(player.getbbox())
inputs=[tur,em,power,heat,gate,player];names=['turret','emp','power','heat','gate','decoy'];icons=[]
for i,im in enumerate(inputs):
 if i not in [0,2,3]:
  ar=np.array(im);v=ar[:,:,3]>0;gray=ar[:,:,:3].astype(float)@np.array([.2126,.7152,.0722]);rgb=np.array([accents[k] for k in [1,4,5]][[1,4,5].index(i)],dtype=float)if i in [1,4,5]else np.array(accents[i],dtype=float)
  ar[:,:,:3]=np.clip(gray[:,:,None]/255*rgb[None,None,:]*1.35,0,255).astype(np.uint8);im=Image.fromarray(ar,'RGBA')
 icon=quant(fit(im,(56,56)));icon.save(PKG/f'key-{names[i]}-mark.png');icons.append(icon)
icon_sheet=Image.new('RGBA',(168,112))
for i,f in enumerate(icons):icon_sheet.alpha_composite(f,((i%3)*56,(i//3)*56))
icon_sheet.save(PKG/'key-marks.png')
# EMP hold direction uses a bar, not the obsolete ring. Provisional art, slot size pending.
track=controls.crop((100,760,560,800)).convert('RGBA');track=quant(fit(track,(144,16)));track.save(PKG/'source/emp-track-early-provisional.png')
cursor=quant(fit(controls.crop((377,731,411,761)).convert('RGBA'),(12,12)));cursor.save(PKG/'source/emp-cursor-early-provisional.png')
# Existing full panel regions; frames are OUTSIDE each native slot and feeds stay untouched.
areas={'main':(336,102,1248,482),'room':(643,712,634,287),'guardian':(336,712,288,287),'log':(1296,712,288,287),'adjacent':(57,113,250,459),'power':(48,27,250,60),'tabs':(336,27,1248,38)}
area_images={}
for name,(x,y,w,h)in areas.items():
 art=border((w+12,h+12));art.save(PKG/f'panel-frame-{name}.png');area_images[name]=art
positions=[(48,637),(48,761),(48,886),(1622,637),(1622,761),(1622,886)]
background=Image.open(ART/'source-background.png').convert('RGB');assert background.size==(1920,1080)
font=ImageFont.truetype(r'C:/Windows/Fonts/consola.ttf',14)
def composite(state,label):
 out=background.convert('RGBA')
 for name,(x,y,w,h)in areas.items():out.alpha_composite(area_images[name],(x-6,y-6))
 out.alpha_composite(area_images['adjacent'],(1612-6,113-6));out.alpha_composite(area_images['power'],(1622-6,27-6))
 for i,(x,y)in enumerate(positions):out.alpha_composite(frames[state],(x,y));out.alpha_composite(icons[i],(x+173,y+26))
 # Restore exact protected live viewport pixels; this is source preservation, not repainting.
 for name in ['main','room']:
  x,y,w,h=areas[name];out.paste(background.crop((x,y,x+w,y+h)),(x,y))
 draw=ImageDraw.Draw(out);draw.text((48,1008),'ART COMPOSITE / SIZE PENDING / '+label,font=font,fill=(162,190,195,255));return out.convert('RGB')
static=composite(0,'SOURCE TEXT AND LIVE FEEDS RETAINED');static.save(ART/'console-panel-static.png')
ar=np.array(static,dtype=np.float32);gray=np.rint(ar@np.array([.2126,.7152,.0722])).clip(0,255).astype(np.uint8);Image.fromarray(gray,'L').save(ART/'console-panel-static-gray.png')
order=[0,1,0,2,3,4,5,3,4,5,0];durations=[800,90,200,800,120,120,120,120,120,120,600]
labels=['IDLE','PRESSED','IDLE','DISABLED','BUSY A','BUSY B','BUSY C','BUSY A','BUSY B','BUSY C','IDLE']
full=[composite(s,'MATERIAL '+labels[i]+' / ACTUAL TEXT REMAINS PENDING')for i,s in enumerate(order)]
fixedpal=full[0].quantize(colors=224,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
gifs=[im.quantize(palette=fixedpal,dither=Image.Dither.NONE)for im in full]
for name,times in [('console-panel-states.gif',durations),('console-panel-states-quarter-speed.gif',[d*4 for d in durations])]:gifs[0].save(ART/name,save_all=True,append_images=gifs[1:],duration=times,loop=0,optimize=False,disposal=2)
def bounds(im):
 b=im.getbbox();return {'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]}if b else {'x':0,'y':0,'width':0,'height':0}
sheets=[];framedata={};animations=[];sources=[]
def entry(id,file,fw,fh,cols,rows,fs,pivot,origin,classification='modified'):
 sheets.append({'id':id,'file':file,'frameWidth':fw,'frameHeight':fh,'columns':cols,'rows':rows,'frameCount':len(fs),'margin':0,'spacing':0,'scale':{'numerator':1,'denominator':1},'pivot':pivot,'mirrorX':False,'alphaMode':'binary','blendMode':'normal','layerRole':'body','stretch':'none','palette':'palettes/console.png'})
 framedata[id]=[{'frame':i,'bounds':bounds(f),'sockets':{},'contacts':[]}for i,f in enumerate(fs)]
 sources.append({'files':[file],'classification':classification,'origin':origin,'license':'existing-project-asset or project-generated reference edit; see source hashes','changes':'Offline nearest-neighbour uniform fit, existing pixel crop/repetition, locked palette and binary alpha; no code-drawn artwork'})
entry('key-frame-states','key-frame-states.png',250,108,2,3,frames,{'x':0,'y':0},'source/frame-state-generated.png (built-in reference edit of frame-first-reference.png and existing frame-reference.png)')
entry('key-frame','key-frame.png',250,108,1,1,[base],{'x':0,'y':0},'key-frame-states idle pixels')
entry('key-marks','key-marks.png',56,56,3,2,icons,{'x':28,'y':28},'six named reference crops listed in registration.json')
for i,n in enumerate(names):entry('key-'+n+'-mark','key-'+n+'-mark.png',56,56,1,1,[icons[i]],{'x':28,'y':28},['source/turret-reference.png','source/emp-reference.png','source/frame-reference.png green cap','source/frame-reference.png safety cap','source/gate-reference.png','source/player-reference.png'][i])
# No hold/drag table in active candidate manifest; source-only archived prior bar samples.
for n,im in area_images.items():entry('panel-frame-'+n,'panel-frame-'+n+'.png',im.width,im.height,1,1,[im],{'x':0,'y':0},'key-frame-states idle bevel strips/corners cropped and repeated; no texture stretch')
for name,fs,ds,loop in [('key-idle',[0],[100],False),('key-pressed',[1],[90],False),('key-disabled',[2],[100],False),('key-busy',[3,4,5],[120,120,120],True),('key-state-review',order,durations,False)]:animations.append({'id':name,'sheet':'key-frame-states','frames':fs,'durationsMs':ds,'loop':loop,'holdLast':not loop,'markers':[]})
manifest={'schemaVersion':1,'packageId':'skill.console-panel','kind':'skill','status':'implemented-awaiting-review','coordinateSpace':'ui-canvas-pixels','referenceCanvas':[1920,1080],'clock':'real UI clock; never world clock','formalApproved':False,'dynamicVisualApproved':False,'authorizedForCoreIntegration':False,'runtimePreviewAuthorized':False,'technicalPreviewAuthorized':True,'authorizationScope':'offline material/composite candidates only; dimensions and user visuals pending','sheets':sheets,'animations':animations,'frameData':framedata,'audio':[],'sources':sources,'approvals':[]}
(PKG/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
registration={'date':'2026-10-04','status':'implemented-awaiting-review','finalSlotConfirmed':False,'uiScale':{'numerator':1,'denominator':1},'candidateFrame':[250,108],'logicalSlot':[249.6,108],'commonPivot':{'x':0,'y':0},'keyPositionsCanvas':positions,'logicalPositionsCanvas':[(48,637.2),(48,761.4),(48,885.6),(1622.4,637.2),(1622.4,761.4),(1622.4,885.6)],'rounding':'Preview rounds top-left for offline paste only; no runtime/layout change','candidateSafeTextRect':{'x':20,'y':20,'width':209,'height':68},'candidateIconRect':{'x':173,'y':26,'width':56,'height':56},'iconLocalCenter':{'x':201,'y':54},'text':'real UI owns English number/name/power/status; static preserves screenshot text','portPower':'three approved routes,5 each,total15; fourth stability route not enabled','emp':'bar plus cursor; no ring mechanic inferred; current144x16/12x12 are provisional art sizes only','unconfirmed':['Final integer frame size and origin/pivot','content/text/icon safe rectangles','hold-expanded overlay rectangles and dimensions','UI metal palette acceptance','key press/busy art timing and formal UI integration'],'sourceCrops':{'frameCells':boxes,'frameCellSharedSize':[512,232],'frameFit':'one ratio per equally sized cell; no single-frame visible-bound re-centering','turret':[0,0,58,tur.height],'power':[214,214,445,448],'heat':[248,859,411,1024],'emp':'first existing afterbolt frame','gate':'full existing6_2 halo','decoy':'first original player idle frame visible crop'},'sourceHashes':source_hashes,'sourceClassification':{'frame':'modified / built-in reference edit with pixel processing','icons':'modified existing project/purchased reference pixels','liveFeeds':'direct historical actual screenshot; not newly integrated UI'},'extraEmitterParticles':0}
(PKG/'registration.json').write_text(json.dumps(registration,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Verify asset transparency, colour locks, frame bounds, and GIF decoded pair.
checks={'pngAssets':[],'protectedFeeds':{},'gif':{}}
for s in sheets:
 im=Image.open(PKG/s['file']).convert('RGBA');arr=np.array(im);assert im.width<=2048 and im.height<=2048
 assert im.size==(s['frameWidth']*s['columns'],s['frameHeight']*s['rows']);assert set(np.unique(arr[:,:,3]))<={0,255}
 assert all(tuple(x)in colors for x in np.unique(arr[arr[:,:,3]>0,:3],axis=0));assert not np.any(arr[arr[:,:,3]==0,:3])
 checks['pngAssets'].append({'file':s['file'],'size':list(im.size),'frames':s['frameCount'],'alpha':sorted(map(int,np.unique(arr[:,:,3]))),'sha256':hashlib.sha256((PKG/s['file']).read_bytes()).hexdigest()})
for n in ['main','room']:
 x,y,w,h=areas[n];diff=int(np.any(np.array(static.crop((x,y,x+w,y+h)))!=np.array(background.crop((x,y,x+w,y+h))),axis=2).sum());assert diff==0;checks['protectedFeeds'][n]={'changedPixels':diff,'rect':[x,y,w,h]}
one=Image.open(ART/'console-panel-states.gif');two=Image.open(ART/'console-panel-states-quarter-speed.gif');assert one.n_frames==two.n_frames
for i in range(one.n_frames):
 one.seek(i);two.seek(i);assert np.array_equal(np.array(one.convert('RGB')),np.array(two.convert('RGB')));assert two.info['duration']==one.info['duration']*4
checks['gif']={'frames':one.n_frames,'canvas':[1920,1080],'normalMs':sum(durations),'quarterMs':sum(durations)*4,'decodedPixelsIdentical':True,'durationMultiplier':4,'realRuntimeCapture':False,'paletteEncoding':'one fixed palette; protected feeds remain constant in every GIF state; source-preservation0 diff asserted on full-colour PNG'}
checks['counts']={'sheets':len(sheets),'frames':sum(s['frameCount']for s in sheets),'animations':len(animations)}
(ART/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(PKG/'.gitattributes').write_text('source/** filter=lfs diff=lfs merge=lfs -text\n',encoding='utf-8')
(PKG/'README.md').write_text('''# 总控台面板素材候选\n\n2026-10-04，已实现待验收。002仅授权提前制作，当前250×108为尺寸候选，正式/动态批准false；technicalPreviewAuthorized=true只指离线素材合成，未授权UI实机接入。没有改UI代码、引擎、真实布局或main。\n\n共用frame/idle/pressed/disabled/busy，六键标记改造既有炮台、余雷、启动/保险按钮、能源halo和玩家原帧；所有UI素材1:1画布像素，scale1/1，不套世界25/12。蓝钢框来自内置image_gen参考编辑现有发动机按钮，随后等比离线缩图、既有边条裁切重复、统一限定色板和硬边alpha；未用代码画美术线/形状。按下通过既有内边条变暗表现凹陷，busy有三帧既有琥珀灯像素移动，非功能发动。六键标记及新用法均待用户确认，不冒充原素材使用范围已通过。\n\n文字、能耗、设备与实际状态全部由UI动态管理。PORT POWER沿当前三路5/路共15；第四稳定路不启用。EMP采用往返条候选144×16与12×12指针，未做旧参考圆环。hold展开区尺寸缺失，未实现任何新精细机制。\n\nregistration.json列原逻辑槽249.6×108、六键浮点位置、原生候选尺寸、pivot、安全区、来源和缺失交接。每键top-left pivot0,0；标记56×56 pivot28,28，对齐局部214,54。safeTextRect18,14,154,80只是准备值，等待console-ui合同。外围panel-frame基于已有bezel条/角重复，中心全透明，不拉伸，也不覆盖真正主屏/ROOM。\n\n离线证据在本地artifacts/1010/console-panel：console-panel-static.png、同帧Rec709灰度、正常与0.25状态GIF、checks.json。以console-ui真实frame-defense-default.png为底，PNG主屏/ROOM逐像素差异0；GIF使用同一固定色板，只演示框材质，原PENDING文字保持。主屏实时内容不能由生成图替代，此素材合成不是新实机。\n\n来源原图全部本包source，工具tools/package_console_panel.py只做现有位图处理与素材合成。18表29帧，5段状态动画；粒子发射器0。未来事件采用console-key-begin/progress/fire/reject等实际UI/核心状态，不能让本预览时间轴发技能、扣电或改变两套时钟。最终槽/安全区/精细操作尺寸、色板及观感确认和正式接入尚缺；不提交，不写其它agent发件箱。\n''',encoding='utf-8')
print(json.dumps({'status':'CANDIDATES_READY','directory':str(PKG),'artifacts':str(ART),'counts':checks['counts'],'protectedFeeds':checks['protectedFeeds'],'gif':checks['gif']},ensure_ascii=False))

exec(compile((PKG/'tools/repair_console_icon_readability.py').read_text(encoding='utf-8-sig'),str(PKG/'tools/repair_console_icon_readability.py'),'exec'))
