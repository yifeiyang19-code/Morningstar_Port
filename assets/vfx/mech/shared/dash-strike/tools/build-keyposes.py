"""Original-pixel shared dash keys. No runtime changes or AI redraw.
Run from repository root. Approval is required before producing motion banks.
"""
raise SystemExit('Rejected pose pipeline disabled. Use build-minimal-keyposes.py with original rigid components; no body stretch.')
from pathlib import Path
import ast, math, json, hashlib, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT=Path.cwd(); OUT=ROOT/'assets/vfx/mech/shared/dash-strike'
for d in ['source','palettes','rig/blue','rig/purple','rig/green']:(OUT/d).mkdir(parents=True,exist_ok=True)
if (OUT/'approved-keys.json').exists():raise SystemExit('Approved keys are locked; do not overwrite.')
SIZE=192;PAD=np.array([48.,32.]);PIVOT={'x':96,'y':128}
def dump(path,v):path.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def vec(v,a):
 a=math.radians(a);x,y=v;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
def deg(v):return math.degrees(math.atan2(v[1],v[0]))
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2);ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
cache={}
def place(c,im,pivot,target,angle=0):
 token=(id(im),round(angle,6))
 if token not in cache:
  b=im.getbbox();radius=math.ceil(max(math.hypot(x-pivot[0],y-pivot[1]) for x in [b[0],b[2]] for y in [b[1],b[3]]))+3
  size=radius*2;z=Image.new('RGBA',(size,size));z.alpha_composite(im.crop(b),(round(b[0]-pivot[0]+radius),round(b[1]-pivot[1]+radius)))
  if angle:
   for _ in range(3):z=scale2(z)
   z=z.rotate(-angle,Image.Resampling.NEAREST,center=(radius*8,radius*8)).resize((size,size),Image.Resampling.NEAREST)
  cache[token]=(z,radius)
 z,r=cache[token];pos=np.array(target)+PAD-r;c.alpha_composite(z,tuple(np.rint(pos).astype(int)))
def polygon(points):
 mask=Image.new('L',(96,96));ImageDraw.Draw(mask).polygon(points,fill=255);return mask
brother_ast=ast.parse((ROOT/'tools/art/build_brother_attacks.py').read_text())
SPECS=next(ast.literal_eval(n.value) for n in brother_ast.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='SPECS' for t in n.targets))
rigs={}
for color in ['blue','purple','green']:
 source=ROOT/f'assets/images/{"boss" if color=="blue" else "brothers"}/{color}_idle.png'
 src=Image.open(source).convert('RGBA').crop((0,0,96,96));original=src.copy();palette=sorted(set(src.get_flattened_data())-{(0,0,0,0)})
 parts={};rdir=OUT/'rig'/color;neutral_names=[]
 if color=='blue':
  k=ROOT/'assets/vfx/mech/blue/kit';data=json.loads((k/'kit.json').read_text());parts={n:Image.open(k/(n+'.png')).convert('RGBA') for n in data['parts']}
  neutral=Image.new('RGBA',(96,96))
  for n in data['parts']:neutral.alpha_composite(parts[n])
  neutral_names=list(data['parts'])
  body=parts['torso'].copy()
  for n in ['thruster','head','right_upper_arm']:body.alpha_composite(parts[n])
  repair=Image.open(k/'torso-occlusion.png').convert('RGBA')
  body.alpha_composite(repair)
  a=ROOT/'assets/vfx/mech/blue/rail-tether/rig'
  parts['upper-arm']=Image.open(a/'upper-arm.png').convert('RGBA');parts['forearm']=Image.open(a/'forearm.png').convert('RGBA')
  hand=Image.new('RGBA',(96,96));hand.alpha_composite(Image.open(a/'gripping-hand.png').convert('RGBA'),(50,46));parts['hand']=hand
  arm={'shoulder':[43,47],'elbow':[40,52],'upperPivot':[28,50],'upperBaseline':0,'forePivot':[40,52],'foreBaseline':0,'upperLength':12.,'wristLength':16.,'gripOffset':[14,1],'tipOffset':[18,0]}
  legs=[{'id':'left','hip':[24,62],'knee':[22,70],'ankle':[20,81],'thigh':'left_thigh','shin':'left_shin','foot':'left_foot'}, {'id':'right','hip':[41,62],'knee':[47,70],'ankle':[43,81],'thigh':'right_thigh','shin':'right_shin','foot':'right_foot'}]
  hip=[33,62]
 else:
  spec=SPECS[color];owners=Image.new('L',(96,96));parents={}
  for name in ['arm','front','back']:
   mask=polygon(spec[name]);md=ImageDraw.Draw(mask)
   if name=='arm':md.rectangle((43 if color=='green' else 45,48 if color=='green' else 55,95,68 if color=='green' else 73),fill=255)
   if name=='front':md.rectangle((0,73 if color=='purple' else 69,33 if color=='purple' else 29,95),fill=255)
   if name=='back':md.rectangle((34 if color=='purple' else 30,73 if color=='purple' else 69,95,95),fill=255)
   ar=np.array(mask);used=np.array(owners);ar[used>0]=0;owners=Image.fromarray(np.maximum(used,ar));mask=Image.fromarray(ar)
   layer=Image.new('RGBA',(96,96));layer.paste(src,(0,0),mask);parents[name]=layer
  torso=src.copy();torso.paste((0,0,0,0),(0,0),owners)
  cutoff=46 if color=='purple' else 42
  parts['head-thruster']=torso.copy();parts['head-thruster'].paste((0,0,0,0),(0,cutoff,96,96))
  parts['torso']=torso.copy();parts['torso'].paste((0,0,0,0),(0,0,96,cutoff))
  xcut=44 if color=='purple' else 34
  parts['upper-arm']=parents['arm'].copy();parts['upper-arm'].paste((0,0,0,0),(xcut,0,96,96))
  parts['forearm']=parents['arm'].copy();parts['forearm'].paste((0,0,0,0),(0,0,xcut,96))
  if color=='purple':
   hip=[34,72];arm={'shoulder':[33,61],'elbow':[44,62],'upperPivot':[33,61],'forePivot':[44,62],'upperBaseline':deg((11,1)),'foreBaseline':0,'upperLength':math.hypot(11,1),'wristLength':8.,'gripOffset':[8,0],'tipOffset':[33,-1]}
   legpoints=[('front',[30,74],[23,84],[18,90]),('back',[38,72],[47,82],[48,91])]
  else:
   hip=[32,68];arm={'shoulder':[18,54],'elbow':[34,56],'upperPivot':[18,54],'forePivot':[34,56],'upperBaseline':deg((16,2)),'foreBaseline':0,'upperLength':math.hypot(16,2),'wristLength':9.,'gripOffset':[9,3],'tipOffset':[45,0]}
   legpoints=[('front',[26,68],[20,81],[16,90]),('back',[35,68],[36,82],[43,91])]
  legs=[]
  for name,hp,kn,an in legpoints:
   foot_top=87 if color=='green' and name=='back' else an[1];img=parents[name];t=img.copy();t.paste((0,0,0,0),(0,kn[1],96,96));sh=img.copy();sh.paste((0,0,0,0),(0,0,96,kn[1]));sh.paste((0,0,0,0),(0,foot_top,96,96));f=img.copy();f.paste((0,0,0,0),(0,0,96,foot_top))
   for key,im in [('thigh',t),('shin',sh),('foot',f)]:parts[name+'-'+key]=im
   legs.append({'id':name,'hip':hp,'knee':kn,'ankle':an,'thigh':name+'-thigh','shin':name+'-shin','foot':name+'-foot'})
  neutral=Image.new('RGBA',(96,96))
  for im in parts.values():neutral.alpha_composite(im)
  neutral_names=list(parts)
  body=torso.copy();repair=Image.new('RGBA',(96,96));rd=ImageDraw.Draw(repair)
  for poly,sample in spec['patches']:rd.polygon(poly,fill=src.getpixel(sample))
  repair.paste((0,0,0,0),(0,0),Image.eval(owners,lambda v:255-v));body.alpha_composite(repair)
  # Restore the source core armor behind the moving forearm; the old arm mask
  # includes chest/waist pixels that cannot move with the weapon.
  box=(24,55,44,75) if color=='purple' else (17,48,43,72)
  body.alpha_composite(src.crop(box),box[:2])
 assert neutral.tobytes()==original.tobytes(),color
 parts['body-articulated']=body;parts['occlusion-repair']=repair
 for name,im in parts.items():im.save(rdir/(name+'.png'))
 src.save(OUT/'source'/(color+'-original-idle.png'));neutral.save(OUT/'source'/(color+'-neutral-reassembled.png'))
 pal=Image.new('RGBA',(len(palette),1));pal.putdata(palette);pal.save(OUT/'palettes'/(color+'.png'))
 for l in legs:l['lengths']=[math.dist(l['hip'],l['knee']),math.dist(l['knee'],l['ankle'])]
 cap=Image.new('RGBA',(5,5));cd=ImageDraw.Draw(cap);dark=palette[1];mid=palette[min(4,len(palette)-1)]
 cd.ellipse((0,0,4,4),fill=dark);cd.ellipse((1,1,3,3),fill=mid);cap.save(rdir/'joint-cap.png')
 rigs[color]={'parts':parts,'body':body,'cap':cap,'hip':hip,'arm':arm,'legs':legs,'palette':set(palette),'original':original}
 dump(rdir/'rig.json',{'source':str(source.relative_to(ROOT)).replace('\\','/'),'neutralDifferencePixels':0,'neutralParts':neutral_names,'hip':hip,'arm':arm,'legs':legs,'palette':[list(x) for x in palette],'jointAngleLimitsDegrees':{'body':[-25,60],'upperArm':[-175,175],'forearm':[-180,180],'thigh':[-180,180],'shin':[-180,180]},'repair':'Hidden surfaces copied or filled from locked source colors only. Repair is not included in neutral reconstruction.','method':'Disjoint source partition / existing blue kit / RotSprite Scale2x x3 / original palette','stretchException':'Only dash-peak is offline pixel deformation requested by user; all rigid base poses preserve joint lengths.'})
# Shared action specification, used by all three original machines.
POSES={
 'separate':{'lean':-18,'shift':[0,3],'arm':[-55,-8],'far':[-155,-130],'stance':[-6,6],'float':False},
 'dash':{'lean':55,'shift':[8,10],'arm':[130,175],'far':[155,175],'float':True},
 'cut':{'lean':28,'shift':[2,3],'arm':[-24,-14],'far':[90,-130],'stance':[6,8],'float':False},
 'brake':{'lean':-15,'shift':[2,4],'arm':[-12,12],'far':[65,-120],'stance':[-10,10],'float':False}}
records={};frames={};bases={};max_residual=0

def joint(c,rig,p):c.alpha_composite(rig['cap'],tuple(np.rint(np.array(p)+PAD-2).astype(int)))
def ik(hp,an,l1,l2,bend):
 v=np.array(an)-hp;d=np.linalg.norm(v);assert abs(l1-l2)+.02<d<l1+l2-.02,(hp,an,l1,l2,d)
 u=v/d;x=(l1*l1-l2*l2+d*d)/(2*d);h=math.sqrt(max(0,l1*l1-x*x));return hp+u*x+bend*np.array([-u[1],u[0]])*h

def render(color,name):
 global max_residual
 r=rigs[color];s=POSES[name];c=Image.new('RGBA',(192,192));hip=np.array(r['hip'],float);origin=hip+np.array(s['shift']);origin[1] += (62-hip[1]) if s['float'] else 0;tx=lambda p:origin+vec(np.array(p)-hip,s['lean']);joints=[];contacts=[]
 for i,l in enumerate(r['legs']):
  hp=tx(l['hip']);l1,l2=l['lengths'];original_a1=deg(np.array(l['knee'])-l['hip']);original_a2=deg(np.array(l['ankle'])-l['knee'])
  if s['float']:
   a1=160 if i==0 else 140;a2=250 if i==0 else 210;kn=hp+vec((l1,0),a1);an=kn+vec((l2,0),a2);foot=-10 if i==0 else 10
  else:
   stance=([-6,6] if color=='blue' else [0,6]) if name=='brake' else s['stance'];an=np.array(l['ankle'],float)+[stance[i],0];kn=ik(hp,an,l1,l2,1 if i==0 else -1);kn=ik(hp,an,l1,l2,-1 if i==0 else 1) if kn[1]>an[1]-3 else kn;a1=deg(kn-hp);a2=deg(an-kn);foot=0
   contacts.append({'x':float(an[0]+PAD[0]),'y':128})
  joint(c,r,hp);joint(c,r,kn)
  place(c,r['parts'][l['thigh']],l['hip'],hp,a1-original_a1);place(c,r['parts'][l['shin']],l['knee'],kn,a2-original_a2);place(c,r['parts'][l['foot']],l['ankle'],an,foot)
  joints.append({'id':l['id'],'hip':(hp+PAD).tolist(),'knee':(kn+PAD).tolist(),'ankle':(an+PAD).tolist(),'lengths':[l1,l2]})
 place(c,r['body'],r['hip'],origin,s['lean'])
 arm=r['arm'];sh=tx(arm['shoulder']);ua,fa=s['arm'];el=sh+vec((arm['upperLength'],0),ua);wr=el+vec((arm['wristLength'],0),fa)
 # Blue has a separate original near/far hand kit; brothers retain their own barrel/forearm armor.
 if color=='blue':
  far=Image.new('RGBA',(192,192));fsh=tx((27,50));fua,ffa=s['far'];fel=fsh+vec((12,0),fua);fwr=fel+vec((16,0),ffa)
  place(far,r['parts']['upper-arm'],(28,50),fsh,fua);place(far,r['parts']['forearm'],(40,52),fel,ffa);place(far,r['parts']['hand'],(54,53),fwr,ffa)
  below=Image.new('RGBA',(192,192));below.alpha_composite(far);below.alpha_composite(c);c=below
  place(c,r['parts']['upper-arm'],(28,50),sh,ua);place(c,r['parts']['forearm'],(40,52),el,fa);place(c,r['parts']['hand'],(54,53),wr,fa)
  grip=wr+vec((7,0),fa);tip=wr+vec((10,0),fa)
 else:
  joint(c,r,sh);joint(c,r,el);place(c,r['parts']['upper-arm'],arm['upperPivot'],sh,ua-arm['upperBaseline']);place(c,r['parts']['forearm'],arm['forePivot'],el,fa-arm['foreBaseline'])
  grip=el+vec(arm['gripOffset'],fa);tip=el+vec(arm['tipOffset'],fa)
 emit=tx((r['hip'][0],r['hip'][1]-13));sockets={'grip':{'x':float(grip[0]+48),'y':float(grip[1]+32)},'blade-origin':{'x':float(tip[0]+48),'y':float(tip[1]+32)},'phantom-origin':{'x':float(emit[0]+48),'y':float(emit[1]+32)},'thruster':{'x':float(tx((hip[0]-12,hip[1]-20))[0]+48),'y':float(tx((hip[0]-12,hip[1]-20))[1]+32)}}
 arms=[{'shoulder':(sh+PAD).tolist(),'elbow':(el+PAD).tolist(),'wrist':(wr+PAD).tolist(),'lengths':[arm['upperLength'],arm['wristLength']]}]
 for group,names in [(joints,['hip','knee','ankle']),(arms,['shoulder','elbow','wrist'])]:
  for j in group:
   for i in [0,1]:max_residual=max(max_residual,abs(math.dist(j[names[i]],j[names[i+1]])-j['lengths'][i]))
 assert max_residual<1e-8
 b=c.getbbox();assert b[0]>0 and b[1]>0 and b[2]<192 and b[3]<=128,(color,name,b)
 assert set(c.get_flattened_data())-{(0,0,0,0)}<=r['palette'];bases[color,name]=c.copy()
 deform=None
 if name=='dash':
  # One bake-only peak: extend 24% along travel and squash 10% vertically.
  # No runtime scale change; accepted rigid pose remains the base for all other cels.
  ar=np.array(c);out=np.zeros_like(ar);px,py=96.,105.;sx,sy=1.24,.90
  yy,xx=np.indices((192,192));ix=np.rint((xx-px)/sx+px).astype(int);iy=np.rint((yy-py)/sy+py).astype(int);valid=(ix>=0)&(ix<192)&(iy>=0)&(iy<192);out[valid]=ar[iy[valid],ix[valid]];c=Image.fromarray(out)
  for so in sockets.values():so['x']=px+(so['x']-px)*sx;so['y']=py+(so['y']-py)*sy
  contacts=[];deform={'offlineOnly':True,'oneFrameOnly':True,'anchor':[px,py],'x':sx,'y':sy,'purpose':'User-requested acceleration smear; joints checked on rigid base, not affine peak.'}
 b=c.getbbox();assert b[0]>0 and b[1]>0 and b[2]<192 and b[3]<=128,(color,name,b)
 rec={'unit':color,'pose':name,'spec':s,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':sockets,'contacts':contacts,'rigidBaseJoints':{'legs':joints,'arms':arms},'deformation':deform}
 return c,rec
sheets=[];frameData={}
for color,ids in [('blue',['separate','dash','brake']),('purple',['dash','cut','brake']),('green',['dash','cut','brake'])]:
 sheet=Image.new('RGBA',(192*len(ids),192));meta=[]
 for i,name in enumerate(ids):
  im,rec=render(color,name);im.save(OUT/(color+'-'+name+'.png'));sheet.alpha_composite(im,(192*i,0));records[color,name]=rec;frames[color,name]=im;meta.append({'frame':i,'bounds':rec['bounds'],'sockets':rec['sockets'],'contacts':rec['contacts']})
 file=color+'-keys.png';sid=color+'-keys';sheet.save(OUT/file)
 sheets.append({'id':sid,'file':file,'frameWidth':192,'frameHeight':192,'columns':len(ids),'rows':1,'frameCount':len(ids),'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':PIVOT,'mirrorX':True,'alphaMode':'binary','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/'+color+'.png'});frameData[sid]=meta
for color in ['blue','purple','green']:bases[color,'dash'].save(OUT/'source'/(color+'-dash-rigid-base.png'))
dump(OUT/'source/keypose-rig.json',list(records.values()))
# Review board is explicitly a material board, not a game screenshot.
font_path='C:/Windows/Fonts/msyh.ttc'
font=lambda n:ImageFont.truetype(font_path,n)
board=Image.new('RGB',(1920,1080),(17,24,35));dr=ImageDraw.Draw(board)
# Existing approved slash, preview context only. This package does not replace it.
atlas=Image.open(ROOT/'assets/images/rework/boss_arsenal_v1.png').convert('RGBA');w,h=atlas.size
slash=atlas.crop((int(w*.60),int(h*.49),w,int(h*.98))).resize((round(440*.48),round(520*.48)),Image.Resampling.NEAREST)
def existing_slash(color,cx,ground):
 ar=np.array(slash);tint=np.array([219,154,255] if color=='purple' else [140,255,146]);ar[:,:,:3]=(ar[:,:,:3].astype(float)*tint/255).round().astype('uint8')
 im=Image.fromarray(ar).rotate(-math.degrees(.2),Image.Resampling.NEAREST,expand=True)
 board.paste(im,(round(cx+36*.48-im.width/2),round(ground-200*.48-im.height/2)),im)

dr.text((40,18),'共用冲刺姿态 · 幻影突袭 / 威吓突进',font=font(30),fill=(218,230,238))
dr.text((42,62),'关键姿势待确认  |  1920×1080 / 0.48  |  原像素 2×2  |  a 蓝本体；b/d 三机共用动作；c 紫/绿',font=font(19),fill=(151,171,187))
panels=[('a','分身剥离','本体后仰打开双臂，幻影从背肩释放',30,110),('b','冲刺峰值','压低前倾 · 只这一帧离线拉伸 24% / 压低 10%',990,110),('c','出刀','身体前送，持刃臂向前挥出；刀光仍由现有效果接入',30,590),('d','收刀 / 急停转向','宽步制动、上身反向回收；下一段通过方向帧转向',990,590)]
def sprite(im,cx,ground):
 large=im.resize((384,384),Image.Resampling.NEAREST);board.paste(large,(round(cx-192),round(ground-256)),large)
def neutral(color,cx,ground):
 im=Image.new('RGBA',(192,192));im.alpha_composite(rigs[color]['original'],(48,32));sprite(im,cx,ground)
for letter,title,sub,x,y in panels:
 dr.rounded_rectangle((x,y,x+900,y+450),radius=9,fill=(22,32,46),outline=(47,64,81),width=2)
 dr.text((x+25,y+17),letter.upper()+'  '+title,font=font(27),fill=(219,232,240));dr.text((x+25,y+59),sub,font=font(18),fill=(148,172,193))
 ground=y+365
 # Line is a review guide only; no line is baked into runtime assets.
 dr.line((x+25,ground,x+875,ground),fill=(60,78,91),width=2)
 if letter=='a':
  neutral('blue',x+125,ground);dr.text((x+76,ground+20),'原待机',font=font(18),fill=(140,165,190))
  ghost=frames['purple','dash'].copy();ghost.putalpha(ghost.getchannel('A').point(lambda a:round(a*.48)))
  sprite(ghost,x+687,ground-55);sprite(frames['blue','separate'],x+440,ground)
  dr.text((x+379,ground+20),'蓝色本体',font=font(18),fill=(107,185,238));dr.text((x+633,ground+20),'剥离方向示意',font=font(18),fill=(220,108,186))
 elif letter=='b':
  for i,color in enumerate(['blue','purple','green']):
   sprite(frames[color,'dash'],x+155+i*280,ground);dr.text((x+113+i*280,ground+20),{'blue':'蓝色','purple':'紫色','green':'绿色'}[color],font=font(19),fill={'blue':(107,185,238),'purple':(238,120,189),'green':(137,208,130)}[color])
 elif letter=='c':
  for i,color in enumerate(['purple','green']):
   cx=x+260+i*440;existing_slash(color,cx,ground);sprite(frames[color,'cut'],cx,ground);dr.text((cx-35,ground+20),{'purple':'紫色','green':'绿色'}[color],font=font(19),fill=(202,214,221))
 else:
  for i,color in enumerate(['blue','purple','green']):sprite(frames[color,'brake'],x+155+i*280,ground);dr.text((x+105+i*280,ground+20),{'blue':'本体急停','purple':'幻影收刀','green':'幻影收刀'}[color],font=font(18),fill=(184,203,218))
board.save(OUT/'source/keyposes-review.png')
# Pixel-size detail for internal QA; not another proposal version.
detail=Image.new('RGB',(192*4*3,192*3*3),(18,24,34))
for y,color in enumerate(['blue','purple','green']):
 for x,name in enumerate(['separate','dash','cut','brake']):
  im=frames.get((color,name))
  if im:detail.paste(im.resize((576,576),Image.Resampling.NEAREST),(x*576,y*576),im.resize((576,576),Image.Resampling.NEAREST))
detail.save(OUT/'source/keyposes-detail.png')
checks={'neutralDifferencePixels':{c:0 for c in rigs},'maxRigidJointLengthResidual':max_residual,'lockedPaletteOnly':True,'binaryAlpha':True,'frameSize':[192,192],'pivot':PIVOT,'scale':{'numerator':25,'denominator':6},'noGroundPenetration':True,'deformedCels':3,'deformedCelRule':'One shared dash-peak per unit; not a loop or runtime stretch','runtimeFilesMax2048':True,'fullAnimationProduced':False,'gameCodeChanged':False,'mainMergedFromThisBranch':False}
dump(OUT/'source/keypose-checks.json',checks)
manifest={'schemaVersion':1,'packageId':'mech.shared.dash-strike','kind':'mech','status':'implemented-awaiting-review','sheets':sheets,'animations':[],'frameData':frameData,'audio':[], 'sources':[{'files':[s['file'] for s in sheets],'classification':'modified','origin':'assets/images/boss/blue_idle.png and assets/images/brothers/purple_idle.png, green_idle.png frame 0; existing blue rigid kit and original brother partition','license':'existing-project-asset','changes':'Original-pixel articulation with RotSprite; same shared pose specification; one offline dash-peak deformation explicitly requested by user; no AI redraw'}], 'approvals':[], 'review':{'image':'source/keyposes-review.png','cameraResolution':[1920,1080],'combatZoom':.48,'poseIds':['separate','dash','cut','brake'],'inbetweensProduced':False,'scope':'Key poses only. Full motion and direction banks wait for user approval.'}, 'handoff':{'readyForFinalIntegration':False,'productionGate':'四个关键姿势等待用户确认；通过后才制作完整动画','notes':'Phantom b/c/d purple+green; blue caster a per real 700ms release event. Scare b/d blue and blended afterimage frames. No timers or damage logic in package.'},'directionMethod':{'status':'planned-after-key-approval','localRangeDegrees':[-90,90],'stepDegrees':5,'zero':'right','positive':'down/clockwise','rear':'mirrorX together with sockets','bodyAimRotation':False,'rule':'Keep phase body posture fixed across directions; solve arm, wrist and leg direction variants, do not rotate whole machine. Movement path comes from skill core.','stretch':'Only the single acceleration peak is baked with deformation; every other frame rigid.'}}
dump(OUT/'manifest.json',manifest)
print(json.dumps(checks,ensure_ascii=False,indent=2))
