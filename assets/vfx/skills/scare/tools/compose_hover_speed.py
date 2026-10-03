"""Native-pixel bitmap composition; no art lines, polygons or generated anatomy."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np, json, hashlib, shutil
S=Path(__file__).resolve().parents[1]
P=S.parent/'slaughter'
if (S/'draft/speed-hover-preview.json').exists() and json.loads((S/'draft/speed-hover-preview.json').read_text(encoding='utf-8')).get('directionApproval'):
 raise SystemExit('Approved direction reference is locked; revised animation uses separate outputs.')
PROJECT=S.parents[3]
MECH=Path('C:/Users/yifei/.codex/worktrees/boss-vfx-mech/Morningstar_Port/assets/vfx/mech/blue/rail-tether')
BLUE=np.array(Image.open(S/'palettes/blue-energy.png').convert('RGB')).reshape(-1,3)
source=S/'source'/'propulsion'/'approved-hover-gather-reference.png'
if not source.exists(): shutil.copyfile(MECH/'hover-gather.png',source)
approval=json.loads((MECH/'approved-motion.json').read_text(encoding='utf-8'))
sha=lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
assert sha(source)==approval['sha256']['hover-gather.png']
blue=Image.open(source).convert('RGBA').crop((0,0,192,192)).resize((384,384),Image.Resampling.NEAREST)
actors={'blue':blue}
actor_info={'blue':{'file':'source/propulsion/approved-hover-gather-reference.png','sourceFrame':0,'sourceFrameSize':[192,192],'pivot':[192,256],'sourceStatus':'user-approved','sourceApprovalDate':'2026-09-30','sourceSha256':sha(source),'canvasScale':2,'poseChanges':False}}
for c in ['purple','green']:
 src=PROJECT/('assets/images/rework/'+c+'_melee_original_pixels_v1.png')
 copied=P/'source'/'propulsion'/(c+'-current-flight-reference.png')
 if not copied.exists(): shutil.copyfile(src,copied)
 actors[c]=Image.open(copied).convert('RGBA').crop((5*128,0,6*128,128)).resize((256,256),Image.Resampling.NEAREST)
 actor_info[c]={'file':'source/propulsion/'+c+'-current-flight-reference.png','sourceFrame':5,'sourceFrameSize':[128,128],'pivot':[128,224],'sourceStatus':'current-user-approved-phantom-flight','sourceApprovalDate':'2026-10-01','sourceSha256':sha(copied),'canvasScale':2,'poseChanges':False}
# Each preview package retains all referenced actor sources locally.
for c,info in actor_info.items():
 origin=(S if c=='blue' else P)/info['file']
 for pkg in [S,P]:
  local=pkg/info['file']
  if not local.exists(): shutil.copyfile(origin,local)
  assert sha(local)==info['sourceSha256']
# Recolour only the afterimage layer. The foreground actor remains byte-exact.
a=np.array(blue)
visible=a[:,:,3]>0
luma=a[:,:,:3].astype(float)@np.array([.2126,.7152,.0722])
index=np.digitize(luma,[25,48,77,111,155,211])
a[visible,:3]=BLUE[index[visible]]
a[~visible]=0
blueghost=Image.fromarray(a)
blueghost.save(S/'draft/propulsion/hover-blue-afterimage.png')
ghosts={'blue':blueghost,'purple':actors['purple'],'green':actors['green']}
for c in ['purple','green']:
 ghosts[c].save(P/('draft/propulsion/hover-flight-afterimage-'+c+'.png'))
background=Image.open(S/'source/actual-scene.png').convert('RGBA')
# Native-size excerpt from the same actual 1920x1080 / .48 shot. No rescaling.
sceneCrop=[800,180,1760,660]
scene=background.crop(sceneCrop)
assert scene.size==(960,480)
board=Image.new('RGBA',(1920,1080),(10,22,35,255))
records=[]
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
large=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',25)
pivots={'thruster-dash':[360,60],'thruster-brake':[24,72],'startup-ring':[96,96],'dash-smear-strip':[576,60],'directional-speed-lines':[360,60],'ground-skid-sparks':[264,72]}

def sprite(name,color):
 if name=='ground-skid-sparks': return Image.open(S/'layers/ground-skid-sparks.png').convert('RGBA'), S/'layers/ground-skid-sparks.png'
 if name=='directional-speed-lines':
  path=S/'draft/propulsion/directional-speed-lines.png' if color=='blue' else P/('draft/speed-lines-'+color+'.png')
 else: path=S/('draft/propulsion/'+name+'.png') if color=='blue' else P/('draft/propulsion/'+name+'-'+color+'.png')
 return Image.open(path).convert('RGBA'),path

def opacity(im,value):
 a=np.array(im);a[:,:,3]=np.round(a[:,:,3]*value).astype(np.uint8);a[a[:,:,3]==0]=0
 return Image.fromarray(a)

def panel(color,phase,offset):
 out=scene.copy(); placed=[]
 actor=actors[color];ap=actor_info[color]['pivot']
 def put(name,x,y,o=1):
  im,path=sprite(name,color);p=pivots[name]
  out.alpha_composite(opacity(im,o),(x-p[0],y-p[1]))
  placed.append({'name':name,'file':path.as_posix(),'pivotCanvas':[x+offset[0],y+offset[1]],'opacity':o,'mirrorX':False,'scale':{'numerator':25,'denominator':12}})
 def ghost(x,y,o):
  out.alpha_composite(opacity(ghosts[color],o),(x-ap[0],y-ap[1]))
  placed.append({'name':'hover-afterimage','color':color,'pivotCanvas':[x+offset[0],y+offset[1]],'opacity':o,'poseChanges':False})
 if phase=='dash':
  x=805;y=382 if color=='blue' else 353
  center=272 if color=='blue' else 252
  put('startup-ring',220,center,.65)
  put('directional-speed-lines',505,center-51,.45)
  put('directional-speed-lines',761,center+54,.48)
  for gx,o in [(300,.10),(416,.17),(541,.27),(670,.40)]: ghost(gx,y,o)
  put('dash-smear-strip',782,center,.44)
  # Static review placement only, never a socket delivered to the core.
  flame=(x-76,y-110) if color=='blue' else (x-38,y-100)
  put('thruster-dash',*map(int,flame),.96)
 else:
  x=695;y=382 if color=='blue' else 353
  center=272 if color=='blue' else 252
  for gx,o in [(455,.10),(574,.20)]: ghost(gx,y,o)
  put('dash-smear-strip',x-28,center,.19)
  flame=(x+14,y-106) if color=='blue' else (x+40,y-102)
  put('thruster-brake',*map(int,flame),.95)
  put('ground-skid-sparks',x-3,380,.96)
 # Foreground body always last: preserve every original visible pixel.
 out.alpha_composite(actor,(x-ap[0],y-ap[1]))
 output=np.array(out);native=np.array(actor)
 x0=x-ap[0];y0=y-ap[1]
 vis=native[:,:,3]==255
 piece=output[y0:y0+actor.height,x0:x0+actor.width]
 ch,cw=piece.shape[:2]
 assert np.array_equal(piece[vis[:ch,:cw],:3],native[:ch,:cw][vis[:ch,:cw],:3])
 # Source player at (960,540) is left of the staged path, restored unchanged.
 out.paste(scene.crop((149,352,174,377)),(149,352))
 d=ImageDraw.Draw(out)
 label=('威吓突进 · 蓝色' if color=='blue' else '幻影突袭 · '+('紫色' if color=='purple' else '绿色'))+' / '+('冲刺' if phase=='dash' else '急停')
 d.text((26,18),label,font=font,fill=(235,242,250))
 if phase=='dash':
  d.text((28,423),'起步环 → 残影逐个变淡 → 后方拖影条 + 长喷焰 + 同向速度线',font=small,fill=(220,230,241))
 else:
  d.text((28,423),'反向短宽喷焰制动；地面擦痕是触地阶段的余痕示例',font=small,fill=(220,230,241))
 board.alpha_composite(out,offset)
 records.append({'color':color,'phase':phase,'panelOrigin':list(offset),'panelSize':[960,480],'actor':actor_info[color],'actorPivotCanvas':[x+offset[0],y+offset[1]],'unchangedForegroundPixels':int(vis.sum()),'foregroundDifferentPixels':0,'nozzlePlacement':'illustrative-back/front-placement-only','finalNozzleSocket':None,'groundContactTiming':'skid-only-on-real-contact-after-hover-braking','placements':placed})

for c,phase,pos in [('blue','dash',(0,76)),('blue','brake',(960,76)),('purple','dash',(0,584)),('green','brake',(960,584))]: panel(c,phase,pos)
d=ImageDraw.Draw(board)
d.text((27,12),'速度感特效合成：机体原帧不改，仅叠贴图',font=large,fill=(239,244,250))
d.text((27,48),'1920×1080 合成板 / 镜头0.48原生裁切 / 机体像素×2；喷焰位置为静态示意，最终喷口待机体对位',font=small,fill=(190,207,225))
for pkg in [S,P]:
 dest=pkg/'draft/speed-hover-composite.png';board.convert('RGB').save(dest)
 a=np.array(board.convert('RGB')).astype(float);Image.fromarray(np.round(a@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(pkg/'draft/speed-hover-gray.png')
 record={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'priority':'First skill VFX task after shaft-jet','reviewImage':'draft/speed-hover-composite.png','grayImage':'draft/speed-hover-gray.png','canvas':[1920,1080],'combatZoom':.48,'vfxScale':{'numerator':25,'denominator':12},'mechScale':{'numerator':25,'denominator':6},'kind':'Four native-size camera excerpts composed for static material direction review; not a new integrated gameplay screenshot','backgroundSourceSha256':sha(S/'source/actual-scene.png'),'nativeSceneCrop':sceneCrop,'originalActorPoseChanges':False,'nozzleSocketsPending':True,'animationsProduced':False,'runtimeEmitters':0,'speedPrimaryVfx':['Fading original-hover afterimage chain','Startup ring','Long thruster flame','Rear smear strip','Directional bitmap speed lines','Reverse brake flame','Contact-only ground skid'],'sourceSummary':{'direct':'Existing original hover/flight frames, current reference-edit ring/flames/smear/skid textures','modified':'Blue hover afterimage recolour and blue speed-line recolour; purple/green exact existing flight afterimages'},'phases':'Dash and braking are shown separately, no simultaneous long/reverse thrust; skid is a later real-contact layer','panels':records,'missing':['User static composite visual approval','Final nozzle sockets/alignment from mech agent','Animations and formal authorized package/core integration']}
 (pkg/'draft/speed-hover-preview.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'reviewImage':str(S/'draft/speed-hover-composite.png'),'foregroundDifferentPixels':[r['foregroundDifferentPixels'] for r in records],'priority':'after-shaft-jet-first','sourceHoverVerified':True},ensure_ascii=False))
