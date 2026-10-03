"""Deliver the complete authorized key-pose set, silhouettes and FX sockets."""
from pathlib import Path
import json,math,hashlib,runpy
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageChops
ROOT=Path.cwd();P=ROOT/'assets/vfx/mech/shared/dash-strike'
def dump(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
runpy.run_path(str(P/'tools/build-separation-keyposes.py'),run_name='__main__')
blue=json.loads((P/'source/keypose-rig.json').read_text(encoding='utf-8'))
colored=json.loads((P/'source/colored-keypose-rig.json').read_text(encoding='utf-8'))
sword=json.loads((P/'source/sword-keypose-rig.json').read_text(encoding='utf-8'))
separation=json.loads((P/'source/separation-keypose-rig.json').read_text(encoding='utf-8'))
units={'blue':blue+separation['blue']}
for color in ['purple','green']:units[color]=colored['colors'][color]+sword['colors'][color]
for color,records in units.items():
 for r in records:
  r['unit']=color;dirs=r.setdefault('socketDirectionsDegrees',{})
  dirs['thruster-main']=r.get('thrusterDirectionDegrees',dirs.get('thruster-main'))
  if 'muzzle' in r['sockets']:dirs.setdefault('muzzle',0)
  r['thrusterDirectionDegrees']=dirs['thruster-main']
  a=math.radians(dirs['thruster-main']);r['thrusterUnitVector']=[math.cos(a),math.sin(a)]
dump(P/'source/complete-keypose-rig.json',{'date':'2026-10-03','units':units,'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'registration':'Source pixel coordinates, fixed actor pivot; use same pivot for wider FX/ghost layers.','mirror':'x=frameWidth-x for bitmap and sockets; physical vector X sign flips; angle=(180-angle)%360.'})
# Freeze only the blue A0/B/D scope which the user actually approved.
dump(P/'approved-blue-keys.json',{'date':'2026-10-03','scope':'Blue A0/B/D minimal accepted hover method, horizontal front end and waist/hip repair; includes the specifically requested inspection correction.','status':'user-approved','referenceSha256':sha(P/'blue-hover-reference.png'),'followupInspection':json.loads((P/'source/waist-repair.json').read_text(encoding='utf-8'))['followupInspection'],'sha256':{f:sha(P/f) for f in ['blue-a0.png','blue-dash.png','blue-brake.png','blue-keys.png']},'otherKeyPosesApproved':False})
# Review uses real 2x source pixels: scale25/6 multiplied by the formal camera0.48.
font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
labels={'a0':'A0 蓄力','dash':'B 悬浮冲刺','brake':'D 急停','draw':'C1 起刀','cut':'C2 斩出','separate-half':'A1 半重叠','separate-full':'A2 完全脱离'}
orders={'blue':['a0','dash','brake','separate-half','separate-full'],'purple':['a0','dash','draw','cut','brake'],'green':['a0','dash','draw','cut','brake']}
colorLabels={'blue':'蓝色本体','purple':'紫色幻影','green':'绿色幻影'}
def poseimage(color,name,ghost=False):
 im=Image.open(P/f'{color}-{name}.png').convert('RGBA')
 if ghost and name.startswith('separate'):
  idx=0 if name=='separate-half' else 1;c=Image.open(P/f'purple-separate-{idx}.png').convert('RGBA');c.alpha_composite(im);return c
 return im
def black(im):
 z=Image.new('RGBA',im.size);z.putalpha(im.getchannel('A').point(lambda a:255 if a else 0));return z
def place(board,im,cx,ground,k=2):
 z=im.resize((im.width*k,im.height*k),Image.Resampling.NEAREST);board.paste(z,(round(cx-96*k),round(ground-128*k)),z)
def arrow(d,pt,angle):
 a=math.radians(angle);tip=(pt[0]+24*math.cos(a),pt[1]+24*math.sin(a));d.ellipse((pt[0]-3,pt[1]-3,pt[0]+3,pt[1]+3),fill=(142,58,174));d.line([pt,tip],fill=(142,58,174),width=2)
 for da in [-150,150]:b=math.radians(angle+da);d.line([tip,(tip[0]+7*math.cos(b),tip[1]+7*math.sin(b))],fill=(142,58,174),width=2)
for color in units:
 board=Image.new('RGB',(1920,1080),(231,235,239));d=ImageDraw.Draw(board)
 d.text((28,22),f'{colorLabels[color]} · 悬浮最小改动关键姿势',font=font(29),fill=(26,45,60))
 d.text((28,68),'每个原像素 = 2×2 画布像素（25/6 × 0.48） · 固定注册 · 朝右 · 机体与实体刀无刀光 · 下排纯黑剪影',font=font(18),fill=(67,88,106))
 for i,name in enumerate(orders[color]):
  x=22+i*378;cx=x+140;r=next(r for r in units[color] if r['id']==name)
  d.rounded_rectangle((x,118,x+368,850),radius=6,fill=(248,250,251),outline=(185,197,207),width=1)
  d.text((x+18,139),labels[name],font=font(25),fill=(34,58,78))
  g=448;d.line((x+12,g,x+356,g),fill=(152,168,182),width=1)
  im=poseimage(color,name,color=='blue');place(board,im,cx,g)
  no=r['sockets']['thruster-main'];arrow(d,(cx+(no['x']-96)*2,g+(no['y']-128)*2),r['thrusterDirectionDegrees'])
  d.text((x+18,474),'机体 + 实体刀（无刀光）' if name in ['draw','cut'] else ('紫色A0示意剥离，绿色同注册' if name.startswith('separate') else '已通过基准上的最小改动'),font=font(16),fill=(82,105,122))
  g=724;d.line((x+12,g,x+356,g),fill=(152,168,182),width=1);place(board,black(im),cx,g)
  d.text((x+18,751),'喷口：'+f"({no['x']:.1f}, {no['y']:.1f})",font=font(17),fill=(94,58,126))
  d.text((x+18,786),f"喷流朝向：{r['thrusterDirectionDegrees']:.1f}°",font=font(17),fill=(94,58,126))
 ref=Image.open(P/f'{color}-hover-reference.png').convert('RGBA');place(board,ref,145,1030)
 d.text((264,904),'左下：原悬浮参照，比例不变。紫色箭头仅标喷口，不烘焙在素材内。',font=font(18),fill=(61,82,101))
 if color=='blue':
  d.text((264,944),'核对：A0左上孔原图已有，保留；B左缘新生3px横缝已补。',font=font(18),fill=(61,82,101))
  d.text((264,982),'剥离沿用已通过磁轨展开悬浮帧；幻影完整脱离后是A0姿势。',font=font(18),fill=(61,82,101))
 else:
  d.text((264,944),'A0 后移3px / B 前倾6° / D 后仰6°；原腿间负形、原部件形状保留。',font=font(18),fill=(61,82,101))
  d.text((264,982),'两色挥刀方向一致：后上起刀 → 前下斩出；刀光另层，喷焰交特效素材。',font=font(18),fill=(61,82,101))
 board.save(P/'source'/f'{color}-keyposes-review.png')
# Both layers are shown separately in addition to the required no-light actor cels.
layerBoard=Image.new('RGB',(1920,900),(23,31,45));d=ImageDraw.Draw(layerBoard)
d.text((25,18),'刀身与刀光分层 · 两色相同挥刀方向',font=font(28),fill=(223,232,240))
for i,color in enumerate(['purple','green']):
 y=78+i*410;d.text((25,y),colorLabels[color],font=font(23),fill=(219,230,239))
 for j,(name,mode) in enumerate([('draw','metal'),('cut','metal'),('cut','slash'),('cut','combined')]):
  cx=240+j*475;ground=y+335;actor=poseimage(color,name);slash=Image.open(P/f'{color}-slash.png').convert('RGBA').crop((384,0,768,192))
  if mode=='slash':im=slash
  elif mode=='combined':im=slash.copy();im.alpha_composite(actor)
  else:im=actor
  place(layerBoard,im,cx,ground);d.text((cx-116,y+358),{'metal':labels[name]+' · 无刀光','slash':'独立刀光层','combined':'分层合成示意'}[mode],font=font(18),fill=(194,211,224))
layerBoard.save(P/'source/blade-slash-review.png')
# Runtime sheets and per-frame data. Static key tables only; no unapproved inbetweens.
sheets=[];data={};sources=[]
def add(sid,file,w,h,records,alpha='binary',role='actor',blend='normal',palette=None):
 im=Image.open(P/file).convert('RGBA');assert im.width%w==0 and im.height%h==0 and im.width<=2048 and im.height<=2048
 sheet={'id':sid,'file':file,'frameWidth':w,'frameHeight':h,'columns':im.width//w,'rows':im.height//h,'frameCount':len(records),'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':{'x':96,'y':128},'mirrorX':True,'alphaMode':alpha,'blendMode':blend,'layerRole':role,'stretch':'none','palette':palette}
 entries=[]
 for i,r in enumerate(records):
  frame=im.crop((i%sheet['columns']*w,i//sheet['columns']*h,(i%sheet['columns']+1)*w,(i//sheet['columns']+1)*h));b=frame.getbbox();assert b and 0<=b[0]<b[2]<=w and 0<=b[1]<b[3]<=h
  if alpha=='binary':assert set(frame.getchannel('A').get_flattened_data())<={0,255}
  if palette:
   colors=set(Image.open(P/palette).convert('RGBA').get_flattened_data());assert {p for p in frame.get_flattened_data() if p[3]}<=colors
  entries.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':r.get('sockets',{}),'socketDirectionsDegrees':r.get('socketDirectionsDegrees',{}),'contacts':[]})
 sheets.append(sheet);data[sid]=entries
for color in units:
 records=units[color][:3];add(f'{color}-keys',f'{color}-keys.png',192,192,records,palette=f'palettes/{color}.png')
add('blue-separate-keys','blue-separate-keys.png',192,192,separation['blue'],palette='palettes/blue.png')
for color in ['purple','green']:
 records=sword['colors'][color]
 for suffix,alpha,role,blend,palette in [('sword-keys','binary','actor','normal',f'palettes/{color}.png'),('sword-body','binary','actor','normal',f'palettes/{color}.png'),('blade','binary','actor','normal',f'palettes/{color}.png'),('slash','blended','core','add',None)]:
  add(f'{color}-{suffix}',f'{color}-{suffix}.png',384 if suffix=='slash' else 192,192,records,alpha,role,blend,palette)
 ghostRecords=[]
 for g in separation['ghosts'][color]:
  base=units[color][0];dx=g['translation'][0];sockets={k:{'x':p['x']+dx,'y':p['y']} for k,p in base['sockets'].items()}
  ghostRecords.append({'sockets':sockets,'socketDirectionsDegrees':base['socketDirectionsDegrees']})
 add(f'{color}-separate-ghost',f'{color}-separate-ghost.png',384,192,ghostRecords,'blended','actor','normal',None)
# Requested blue residual cels: fixed actor pixels, alpha only; no deformation.
after=Image.open(P/'blue-keys.png').convert('RGBA');after.putalpha(after.getchannel('A').point(lambda a:round(a*0.32)));after.save(P/'blue-afterimage-keys.png')
add('blue-afterimage-keys','blue-afterimage-keys.png',192,192,blue,'blended','actor','normal',None)
for color in units:
 files=[s['file'] for s in sheets if s['id'].startswith(color)]
 sources.append({'files':files,'classification':'modified','origin':('Approved blue rail-tether/lock.png and gather.png' if color=='blue' else f'Approved assets/images/rework/{color}_melee_original_pixels_v1.png cel0; byte-identical to brothers/{color}_idle.png cel0. Slash from approved boss_arsenal_v1.png.'),'license':'existing-project-asset','changes':'Original pixels, fixed native proportion, minimal upper/leg translations and RotSprite; listed dark join repair only. Metal blade separate; slash separate; alpha-only ghost/afterimage cels.'})
manifest={'schemaVersion':1,'packageId':'mech.shared.dash-strike','kind':'mech','status':'implemented-awaiting-review','sheets':sheets,'animations':[],'frameData':data,'audio':[],'sources':sources,'approvals':[{'date':'2026-10-03','scope':'Blue A0/B/D minimal hover method and horizontal front end','status':'user-approved'},{'date':'2026-10-03','scope':'Blue waist/hip repair; inspect A0 inherited hole and close only B newly exposed3px notch','status':'user-approved'},{'date':'2026-10-03','scope':'Proceed to purple/green with identical minimal movement, add2 sword keys and blue caster separation; no separate color confirmation','status':'approved-to-implement'}],'review':{'images':[f'source/{c}-keyposes-review.png' for c in units],'layerImage':'source/blade-slash-review.png','cameraResolution':[1920,1080],'combatZoom':.48,'sourcePixelScale':2,'silhouettes':{c:[f'source/{c}-{n}-silhouette.png' for n in orders[c]] for c in units},'rig':'source/complete-keypose-rig.json','checks':'source/complete-keypose-checks.json','thrusterAlignment':'source/thruster-sockets.json','sourceInspection':'source/waist-repair.json','inbetweensProduced':False},'handoff':{'readyForFinalIntegration':False,'productionGate':'Blue A0/B/D已通过；紫绿同方法已授权直接制作。新增剥离/出刀本轮交关键帧，尚未做中间帧。','fxAlignmentAuthorized':True,'notes':'Every pose includes physical thruster port/direction. FX owns flames/reverse jets, speed lines and scrape marks. Sword actor keys have metal but no slash; alternative sword-body+blade layers share registration. Do not draw combined sword-keys and blade together. Caster/ghost keys register at same96,128 despite ghost384 frame width; draw ghost behind caster. For mirrored wider layers also reflect local pivot X to frameWidth-96 so world registration stays fixed. Ghost fully separated uses exact A0. Real release event is700ms from core; this package has no gameplay timing.'},'directionMethod':{'status':'keypose-stage','bodyAimRotation':False,'wholeBodyStretch':False,'zero':'right','positive':'down/clockwise','rear':'Mirror actor, attached layers, sockets and vector X together','rule':'Next motion/direction bank will change limb/wrist direction frames, never rotate entire actor; travel vector supplied by skill core.'},'rejectedReview':{'supersededCommits':['7225b0f','2a54b54','c3b6d7f'],'archive':'Rejected original proposals retained outside active sheet list.'}}
dump(P/'manifest.json',manifest)
# All pose ports in one handoff file, keeping physical port direction distinct from desired jet FX.
dump(P/'source/thruster-sockets.json',{'date':'2026-10-03','units':'source pixels and clockwise degrees','pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'mirror':'Use the sheet frameWidth for bitmap/socket reflection; mirror vector X and angle180-angle. World registration stays fixed; mirrored wider layers reflect their local pivot X as frameWidth-96.','poses':[{'unit':c,'pose':r['id'],'socket':'thruster-main','position':r['sockets']['thruster-main'],'nozzleDirectionDegrees':r['thrusterDirectionDegrees'],'unitVector':r['thrusterUnitVector']} for c in units for r in units[c]],'reverseJet':'Desired braking plume direction is FX-controlled; physical original port itself does not swivel.'})
checks={'date':'2026-10-03','status':'pixel-checks-passed-new-keys-visual-review-pending','blueApprovedScope':'A0/B/D waist and method','newKeyPoses':{'blue':['separate-half','separate-full'],'purple':orders['purple'],'green':orders['green']},'frameRegistration':[96,128],'scale':{'numerator':25,'denominator':6},'sourcePixelScaleAtFormalCamera':2,'runtimeSheetsMax2048':True,'sheetPathsExist':True,'binaryActorAlpha':True,'actorAndBladeOriginalPalette':True,'physicalBladeSeparate':True,'slashSeparate':True,'socketCoverage':{c:len(units[c]) for c in units},'waistInspection':json.loads((P/'source/waist-repair.json').read_text(encoding='utf-8'))['followupInspection'],'sourceChecks':['source/keypose-checks.json','source/colored-keypose-checks.json','source/sword-keypose-checks.json','source/separation-keypose-rig.json'],'inbetweensProduced':False,'gameCodeChanged':False,'mainMerged':False,'runtimeHashes':{s['file']:sha(P/s['file']) for s in sheets}}
dump(P/'source/complete-keypose-checks.json',checks)
print('PASS full keypose delivery:',len(sheets),'runtime tables; 15 pose sockets;3 silhouette boards; separate metal/slash/ghost layers.')

# Reapply authorized ankle alignment after regenerating the base key metadata.
if (P/'source/brake-sockets.json').exists():
 runpy.run_path(str(P/'tools/apply-brake-sockets.py'),run_name='__main__')
