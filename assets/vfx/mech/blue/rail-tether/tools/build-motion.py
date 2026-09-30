"""Bake approved original-pixel rail tether motion and socket direction banks."""
from pathlib import Path
import copy,json,math,hashlib,bisect
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path.cwd();P=R/'assets/vfx/mech/blue/rail-tether';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
locked=json.loads((P/'approved-keys.json').read_text());before={f:sha(P/f) for f in locked['sha256']};assert before==locked['sha256']
ns={};exec((P/'tools/rig.py').read_text(),ns)
key_specs={s['id']:copy.deepcopy(s) for s in ns['poses']};key_meta={d['id']:d for d in json.loads((P/'source/poses.json').read_text())};key_images={k:Image.open(P/(k+'.png')).convert('RGBA') for k in key_specs}
frame_cache={};rig_records=[];sheets=[];frame_data={};animations=[];angle_list=list(range(-90,91,5))
fields=['lean','shift','chestOpen','near','far']
def baked(s):
 token=json.dumps(s,sort_keys=True)
 if token not in frame_cache:
  for name,k in key_specs.items():
   if all(s[f]==k[f] for f in fields) and s.get('palmOpen',True):
    im=key_images[name].copy();d=copy.deepcopy(key_meta[name]);d['spec']=copy.deepcopy(s);break
  else:
   old=ns['palm'];ns['palm']=old if s.get('palmOpen',True) else ns['hand']
   im,d=ns['render'](s);ns['palm']=old
  frame_cache[token]=(im,d)
 return frame_cache[token]
def delta(a,b):return (b-a+180)%360-180
def blend(a,b,q,name='blend'):
 if q<=0:return copy.deepcopy(a)
 if q>=1:return copy.deepcopy(b)
 s=copy.deepcopy(a);s['id']=name;s['label']='motion';s['lean']=a['lean']+(b['lean']-a['lean'])*q;s['shift']=(np.array(a['shift'])*(1-q)+np.array(b['shift'])*q).tolist();s['chestOpen']=round(a['chestOpen']+(b['chestOpen']-a['chestOpen'])*q)
 for arm in ['near','far']:s[arm]=[x+delta(x,y)*q for x,y in zip(a[arm],b[arm])]
 s['palmOpen']=q<.55 if not b.get('palmOpen',True) else True
 return s
rest=copy.deepcopy(key_specs['lock']);rest.update(id='hover-rest',label='稳悬停',near=[60,45,65],chestOpen=0,palmOpen=False)
def aimed(kind,a):
 s=copy.deepcopy(key_specs[kind]);s['id']=kind+'-'+str(a)
 if a==0:return s
 ua,fa,_=s['near'];v=ns['vec']((12,0),ua)+ns['vec']((16,0),fa);v=ns['vec'](v,a)+[14*max(0,math.sin(math.radians(a))),0]
 length=np.linalg.norm(v);v*=min(1,27.8/length);length=np.linalg.norm(v);u=v/length;x=(144-256+length*length)/(2*length);h=math.sqrt(max(0,144-x*x));el=u*x-np.array([-u[1],u[0]])*h
 s['near']=[ns['deg'](el),ns['deg'](v-el),float(a)];return s
def overshoot(fire):
 s=copy.deepcopy(fire);s['id']='recoil-'+s['id'];s['lean']=-18;s['shift']=[-6,-13.5];return s
def angle_id(a):return 'forward' if a==0 else ('up-' if a<0 else 'down-')+str(abs(a))
def export(sheet_id,file,items,columns=10):
 rows=math.ceil(len(items)/columns);atlas=Image.new('RGBA',(192*columns,192*rows));fd=[]
 for i,(im,d) in enumerate(items):
  atlas.alpha_composite(im,(i%columns*192,i//columns*192));fd.append({'frame':i,'bounds':d['bounds'],'sockets':d['sockets'],'contacts':[]});rig_records.append({'sheet':sheet_id,'frame':i,**d})
 assert atlas.width<=2048 and atlas.height<=2048;atlas.save(P/file)
 sheets.append({'id':sheet_id,'file':file,'frameWidth':192,'frameHeight':192,'columns':columns,'rows':rows,'frameCount':len(items),'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':{'x':96,'y':128},'mirrorX':True,'alphaMode':'binary','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/blue.png'});frame_data[sheet_id]=fd
 print('export',sheet_id,len(items),flush=True)
keys_manifest=json.loads((P/'manifest.json').read_text());sheets.append(keys_manifest['sheets'][0]);frame_data.update(keys_manifest['frameData'])
# Stable floating stance -> magnetic gather; exact accepted gather is held at the end.
gather_q=[0,.07,.18,.35,.60,.82,1,1];gather=[baked(blend(rest,key_specs['gather'],q,'gather-in')) for q in gather_q];gather_durations=[100,100,90,90,90,90,110,130]
export('hover-gather','hover-gather.png',gather,8);animations.append({'id':'gather','sheet':'hover-gather','frames':list(range(8)),'durationsMs':gather_durations,'loop':False,'holdLast':True,'markers':[{'name':'gather-pose','frame':6}]})
lock_bank={a:baked(aimed('lock',a)) for a in angle_list};fire_bank={a:baked(aimed('fire',a)) for a in angle_list}
export('aim-lock','aim-lock.png',list(lock_bank.values()));export('aim-fire','aim-fire.png',list(fire_bank.values()))
entry_bank={};cycle_bank={};recover_bank={};entries=[]
entry_durations=[70,80,90,80];cycle_durations=[20,20,30,40,60,80,100,150];recover_durations=[60,60,80,100,120,140,140,100]
for a in angle_list:
 lk=aimed('lock',a);fr=aimed('fire',a);ov=overshoot(fr)
 entry_bank[a]=[baked(blend(key_specs['gather'],lk,q,'lock-entry')) for q in [.2,.55,.85,1]]
 cycle_bank[a]=[baked(s) for s in [lk,blend(lk,fr,.44,'push'),fr,ov,blend(ov,lk,.24,'return'),blend(ov,lk,.56,'return'),blend(ov,lk,.86,'return'),lk]]
 recover_bank[a]=[baked(blend(fr,rest,q,'recover')) for q in [0,.13,.30,.49,.68,.84,.96,1]]
for phase,bank,durations,size in [('lock-entry',entry_bank,entry_durations,20),('fire',cycle_bank,cycle_durations,10),('recover',recover_bank,recover_durations,10)]:
 for group_no,start in enumerate(range(0,37,size),1):
  angles=angle_list[start:start+size];items=[it for a in angles for it in bank[a]];sid=f'{phase}-{group_no:02d}';export(sid,sid+'.png',items)
  for j,a in enumerate(angles):
   first=j*len(durations);anim={'id':phase+'-'+angle_id(a),'sheet':sid,'frames':list(range(first,first+len(durations))),'durationsMs':durations,'loop':False,'holdLast':phase!='fire','markers':[]}
   if phase=='fire':anim['markers']=[{'name':'launch-pose','frame':first+2},{'name':'recoil-peak','frame':first+3}]
   animations.append(anim)
   entries.append({'angleDegrees':a,'phase':phase,'sheet':sid,'animation':anim['id'],'firstFrame':first,'frameCount':len(durations),'launchFrame':first+2 if phase=='fire' else None})
(P/'source/motion-rig.json').write_text(json.dumps(rig_records,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
interface={'status':'implemented-awaiting-review','localRangeDegrees':[-90,90],'poseStepDegrees':5,'directionCount':37,'zero':'right/forward','positive':'down/clockwise','sourceCoordinates':'frame top-left, original pixels','pivot':[96,128],'scale':{'numerator':25,'denominator':6},'mirrorFacing':'Flip image; xMirrored = 192 - x; worldSocket = registration + (facing*(x-96),y-128)*25/6','index':'clamp(floor((clamp(angleDegrees,-90,90)+90)/5+0.5),0,36)','muzzleSocket':'muzzle','lockSheet':'aim-lock','fireSheet':'aim-fire','entries':entries,'bodyAimRotation':False,'bodyPosture':'Each phase keeps the same torso, pelvis and feet for all aim directions','eventPolicy':'Actual magnetic-fire selects the launchFrame and its exact muzzle. A visual marker never delays or creates a real projectile. Pre-push cels may be played before the real event. Each next lock may select its own direction; no target/damage logic is in this package.','cycleMs':500,'entryMs':320,'recoveryMs':800,'hoverThroughout':True,'contacts':[]}
(P/'source/directional-aim.json').write_text(json.dumps(interface,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',28);small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',21);tile=Image.open(P/'source/preview-ground-tile.png').convert('RGBA')
base=Image.new('RGB',(1920,1080),(23,29,42));d=ImageDraw.Draw(base)
for x in range(0,1920,tile.width):base.paste(tile,(x,760),tile)
d.text((54,42),'磁轨牵引 · 蓝色机体 · 完整动作预览',font=font,fill=(226,236,245));d.text((54,87),'1920 × 1080 / 镜头 0.48 / 整招悬停 / 三张关键姿势已通过',font=small,fill=(154,176,196));d.text((54,1026),'素材动作预览，尚未接入正式场景；磁场与货箱特效由技能素材／核心叠加。',font=small,fill=(154,176,196))
# Reserve all exact mech colors in the GIF palette, then use background/text colors.
palcolors=sorted({x[:3] for x in ns['palette']});bg=base.quantize(colors=220).getpalette();palcolors+=[tuple(bg[i:i+3]) for i in range(0,660,3) if tuple(bg[i:i+3]) not in palcolors];palcolors=palcolors[:256];palcolors+=[(0,0,0)]*(256-len(palcolors));pal=Image.new('P',(1,1));pal.putpalette([v for rgb in palcolors for v in rgb])
def from_duration(items,durations,t):return items[min(len(items)-1,bisect.bisect_right(np.cumsum(durations).tolist(),t))]
def chosen(a):return angle_list[max(0,min(36,math.floor((a+90)/5+.5)))]
def sample(t,aims):
 if t<800:return from_duration(gather,gather_durations,t),'吸附',None
 if t<1120:return from_duration(entry_bank[aims[0]],entry_durations,t-800),'锁定',aims[0]
 if t<1400:return lock_bank[aims[0]],'锁定停顿',aims[0]
 last=1400+(len(aims)-1)*500;recovery=last+70
 if t>=recovery:
  if t<recovery+800:return from_duration(recover_bank[aims[-1]],recover_durations,t-recovery),'收招 · 0.8 秒',aims[-1]
  return baked(rest),'稳住悬停',None
 shot=min(len(aims)-1,int((t-1400)//500));elapsed=t-(1400+shot*500);a=aims[shot]
 if elapsed>=350 and shot<len(aims)-1:
  a=chosen(a+(aims[shot+1]-a)*((elapsed-350)/150));return lock_bank[a],f'下一发锁定 · 第 {shot+2} 发',a
 return from_duration(cycle_bank[a],cycle_durations,elapsed),('快速推掌' if elapsed<70 else '后坐 → 回稳')+f' · 第 {shot+1} 发',a
preview_checks=[];snapshots=[]
def gif(name,aims):
 end=1400+(len(aims)-1)*500+70+800+300;times=sorted(set(range(0,end+1,20))|{800,1120,1400,end,1400+(len(aims)-1)*500+70,1400+(len(aims)-1)*500+870})
 # Keep short peak cels present in normal and slow previews.
 for j in range(len(aims)):
  times+=list(1400+j*500+np.cumsum([0]+cycle_durations[:-1]))
 times=sorted(set(int(t) for t in times if t<=end));frames=[];durations=[]
 for i,t in enumerate(times[:-1]):
  (im,meta),phase,a=sample(t,aims);c=base.copy();c.paste(im.resize((384,384),Image.Resampling.NEAREST),(768,404),im.resize((384,384),Image.Resampling.NEAREST));draw=ImageDraw.Draw(c);draw.text((740,270),phase,font=font,fill=(226,236,245))
  if a is not None:draw.text((740,320),f'掌心方向 {a:+d}°',font=small,fill=(154,176,196))
  frames.append(c.quantize(palette=pal,dither=Image.Dither.NONE));durations.append(times[i+1]-t)
  if name=='full-motion' and t in [700,1200,1440,1940,2440,2940,3440,4250]:snapshots.append((t,c))
 frames[0].save(P/'source'/(name+'.gif'),save_all=True,append_images=frames[1:],duration=durations,loop=0,disposal=2,optimize=False)
 frames[0].save(P/'source'/(name+'-quarter-speed.gif'),save_all=True,append_images=frames[1:],duration=[4*v for v in durations],loop=0,disposal=2,optimize=False)
 preview_checks.append({'file':name+'.gif','durationMs':sum(durations),'quarterSpeedMs':sum(durations)*4,'resolution':[1920,1080],'aims':aims,'samePixelSequenceExpected':True,'hoverThroughout':True});print('gif',name,sum(durations),len(frames),flush=True)
gif('full-motion',[-60,-25,0,35,60])
for name,a in [('up',-60),('forward',0),('down',60)]:gif('direction-'+name,[a])
# Six peak silhouettes at the exact game camera scale: right / mirrored left.
board=Image.new('RGB',(1920,1080),(23,29,42));dr=ImageDraw.Draw(board);dr.text((54,42),'上射方向 / 平射方向 / 下射方向 · 右向与镜像验证',font=font,fill=(226,236,245));dr.text((54,87),'机体不随瞄准旋转；手臂与掌心逐方向预绘；1920×1080 / 0.48',font=small,fill=(154,176,196))
for row,facing in enumerate([1,-1]):
 for col,a in enumerate([-60,0,60]):
  im=fire_bank[a][0];im=im if facing==1 else im.transpose(Image.Transpose.FLIP_LEFT_RIGHT);cx=[384,960,1536][col];regy=[540,900][row];im2=im.resize((384,384),Image.Resampling.NEAREST);board.paste(im2,(cx-192,regy-256),im2);dr.text((cx-110,regy-230),f'{"面右" if facing==1 else "面左镜像"} {a:+d}°',font=small,fill=(197,217,234))
board.save(P/'source/directions-review.png')
if snapshots:
 # Same-scale excerpts, not resized source sprites.
 contacts=Image.new('RGB',(1920,1080),(23,29,42));di=ImageDraw.Draw(contacts)
 for i,(t,c) in enumerate(snapshots[:6]):contacts.paste(c.crop((640,360,1280,720)),(i%3*640,i//3*440+100));di.text((i%3*640+20,i//3*440+60),f'{t} ms',font=small,fill=(197,217,234))
 contacts.save(P/'source/motion-stages.png')
m=keys_manifest;m['sheets']=sheets;m['frameData']=frame_data;m['animations']=animations;m['status']='implemented-awaiting-review';m['review'].update(status='key-poses-approved-full-motion-awaiting-review',inbetweensProduced=True,fullMotionProduced=True,image='source/full-motion.gif',normalGif='source/full-motion.gif',quarterSpeedGif='source/full-motion-quarter-speed.gif',directionExamples=['source/direction-up.gif','source/direction-forward.gif','source/direction-down.gif']);m['directionInterface']=interface;m['handoff'].update(authorization='已授权交给核心接入',readyForFinalIntegration=True,productionGate='三张关键姿势2026-09-30已通过；中间帧／方向帧及完整动作已制作，完整动态等待用户验收',events=['magnetic-gather','magnetic-lock','magnetic-fire','magnetic-end'],notes='Visual poses and sockets only. Scene decides event clock, facing, target, actual crates, interruption, field fade and damage. Never rotate the whole actor to aim. Preserve hover until skill end.')
m['sources'][0]['files']=[s['file'] for s in sheets]+['gather.png','lock.png','fire.png'];(P/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert {f:sha(P/f) for f in locked['sha256']}==before
(P/'source/preview-metadata.json').write_text(json.dumps(preview_checks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('DONE. Approved key hashes unchanged. Runtime atlases',len(sheets),'unique specs',len(frame_cache),flush=True)
