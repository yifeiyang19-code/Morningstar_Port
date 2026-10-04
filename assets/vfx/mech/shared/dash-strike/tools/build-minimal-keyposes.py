"""Minimal pixel edits of the approved rail-tether lock cel; no idle reposing."""
from pathlib import Path
import json, math, hashlib, shutil, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT=Path.cwd();P=ROOT/'assets/vfx/mech/shared/dash-strike';R=ROOT/'assets/vfx/mech/blue/rail-tether'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
expected='3586ca2814e37819b006ca0d11b1825d0b81d7a6714754b45b0fab12ebbe4860'
assert sha(R/'lock.png')==expected
base=Image.open(R/'lock.png').convert('RGBA');assert base.size==(192,192)
shutil.copyfile(R/'lock.png',P/'blue-hover-reference.png');assert sha(P/'blue-hover-reference.png')==expected
shutil.copyfile(R/'palettes/blue.png',P/'palettes/blue.png')
palette=set(Image.open(P/'palettes/blue.png').convert('RGBA').get_flattened_data())-{(0,0,0,0)}
a=np.array(base);u=a.copy();u[86:]=0;l=a.copy();l[:86]=0
# The already-approved front end stays horizontal, with all original visible pixels.
b=a.copy();mask=np.zeros((192,192),bool);mask[62:76,106:122]=True;b[~mask]=0;u[mask]=0
upper=Image.fromarray(u);legs=Image.fromarray(l);barrel=Image.fromarray(b)
reassembled=Image.new('RGBA',(192,192))
for im in [legs,upper,barrel]:reassembled.alpha_composite(im)
assert reassembled.tobytes()==base.tobytes()
for f,im in [('minimal-upper',upper),('minimal-legs',legs),('horizontal-barrel',barrel)]:im.save(P/'rig/blue'/(f+'.png'))
lockMeta=next(m for m in json.loads((R/'source/poses.json').read_text(encoding='utf-8')) if m['id']=='lock');near=next(m for m in lockMeta['arms'] if m['id']=='near');WRIST=np.array(near['wrist']);MUZZLE=np.array([lockMeta['sockets']['muzzle']['x'],lockMeta['sockets']['muzzle']['y']]);PIVOT=np.array([81.,83.]);# Exact existing thruster port (10,48), transformed by the accepted lock torso -3deg/[0,-12].
a=math.radians(-3);NOZZLE=np.array([81.,82.])+[-23*math.cos(a)+14*math.sin(a),-23*math.sin(a)-14*math.cos(a)];JET=128.63353933657
POSES=[{'id':'a0','label':'A0 蓄力','upperAngle':0,'upperShift':[-3,4],'legsShift':[0,4],'hint':'降低4px · 上身后移3px · 不转动'}, {'id':'dash','label':'B 悬浮冲刺','upperAngle':6,'upperShift':[0,0],'legsShift':[-3,-1],'hint':'上半身前倾6° · 双腿后移3px、上收1px'}, {'id':'brake','label':'D 急停','upperAngle':-6,'upperShift':[0,0],'legsShift':[3,0],'hint':'上半身后仰6° · 双腿前移3px'}]
PIXEL_EDITS={'a0':[],'dash':[],'brake':[{'position':[x,85],'rgba':list(base.getpixel((x-3,85))),'originalPosition':[x-3,85],'reason':'Keep one original waist/thigh overlap row; repair the 1px seam without new artwork.'} for x in range(88,95)]}
WAIST=json.loads((P/'source/waist-repair.json').read_text(encoding='utf-8'))
WAIST_EDITS=WAIST['edits']
REVIEW_FULL='--full-review' in sys.argv
def vec(v,deg):
 a=math.radians(deg);x,y=v;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2);ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def rotate_upper(im,ang):
 if not ang:return im.copy()
 z=im
 for _ in range(3):z=scale2(z)
 return z.rotate(-ang,Image.Resampling.NEAREST,center=tuple(PIVOT*8)).resize((192,192),Image.Resampling.NEAREST)
def moved(im,delta):
 z=Image.new('RGBA',(192,192));z.alpha_composite(im,tuple(delta));return z
frames={};records=[]
for s in POSES:
 c=moved(legs,s['legsShift']);c.alpha_composite(moved(rotate_upper(upper,s['upperAngle']),s['upperShift']))
 transform=lambda pt:PIVOT+vec(np.array(pt)-PIVOT,s['upperAngle'])+s['upperShift']
 gunDelta=np.rint(transform(WRIST)-WRIST).astype(int).tolist();c.alpha_composite(moved(barrel,gunDelta))
 for edit in PIXEL_EDITS[s['id']]+WAIST_EDITS[s['id']]:c.putpixel(tuple(edit['position']),tuple(edit['rgba']))
 bounds=c.getbbox();assert bounds and bounds[3]<128
 assert set(c.get_flattened_data())-{(0,0,0,0)}<=palette
 black=Image.new('RGBA',(192,192));black.putalpha(c.getchannel('A'));black.save(P/'source'/('blue-'+s['id']+'-silhouette.png'))
 c.save(P/('blue-'+s['id']+'.png'));frames[s['id']]=c
 nozzle=transform(NOZZLE);muzzle=MUZZLE+gunDelta
 records.append({'id':s['id'],'spec':s,'barrelShift':gunDelta,'barrelDirectionDegrees':0,'bounds':{'x':bounds[0],'y':bounds[1],'width':bounds[2]-bounds[0],'height':bounds[3]-bounds[1]},'sockets':{'thruster-main':{'x':float(nozzle[0]),'y':float(nozzle[1])},'muzzle':{'x':float(muzzle[0]),'y':float(muzzle[1])}},'thrusterDirectionDegrees':JET+s['upperAngle'],'hoverClearanceSourcePixels':128-bounds[3],'contacts':[]})
sheet=Image.new('RGBA',(576,192))
for i,n in enumerate(['a0','dash','brake']):sheet.alpha_composite(frames[n],(192*i,0))
sheet.save(P/'blue-keys.png')
def dump(path,data):path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
dump(P/'source/keypose-rig.json',records)
dump(P/'rig/blue/minimal-rig.json',{'baseFrame':'blue-hover-reference.png','source':'assets/vfx/mech/blue/rail-tether/lock.png','sourceSha256':expected,'splitReassembledDifferencePixels':0,'upperRotationPivot':PIVOT.tolist(),'horizontalBarrelCompensation':'Original endpoint bitmap translated to the rotated wrist; never angled, stretched or replaced','partsSha256':{n:sha(P/'rig/blue'/(n+'.png')) for n in ['minimal-upper','minimal-legs','horizontal-barrel']},'pixelEdits':PIXEL_EDITS,'waistRepairEdits':WAIST_EDITS,'seamRepair':{'sourceOwnership':'Keep original arm and waist pixels through row85 in the upper group; lower-body translation begins at86. The initial split retains original hand and waist ownership. Final narrow dark repairs close belt pinholes and the D forward hip edge; explicitly listed stray pixels are cleared under the 2026-10-03 request.'},'thrusterOriginalKitPort':[10,48],'thrusterApprovedFramePort':NOZZLE.tolist(),'poseSpecs':POSES})
# Whole-pose board is historical; this repair delivers only the requested waist closeup.
if REVIEW_FULL:
 # Review only: no guides, text or arrows in runtime cels.
 board=Image.new('RGB',(1920,1080),(229,233,236));d=ImageDraw.Draw(board);font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
 d.text((30,20),'蓝色本体 · 已通过悬浮帧上的最小改动',font=font(29),fill=(31,46,61))
 d.text((30,64),'基准：磁轨已通过「锁定」悬浮帧  |  固定25/6 · 镜头0.48  |  前向炮口三帧水平  |  原样基准逐张对照',font=font(19),fill=(72,91,108))
 def put(im,cx,ground,k):
  z=im.resize((192*k,192*k),Image.Resampling.NEAREST);board.paste(z,(round(cx-96*k),round(ground-128*k)),z)
 def arrow(x,y,a):
  end=np.array([x,y])+vec((30,0),a);d.ellipse((x-3,y-3,x+3,y+3),fill=(154,65,185));d.line([(x,y),tuple(end)],fill=(154,65,185),width=2)
  for da in [-150,150]:tip=end+vec((7,0),a+da);d.line([tuple(end),tuple(tip)],fill=(154,65,185),width=2)
 for i,s in enumerate(POSES):
  x=25+i*630;r=records[i];n=s['id'];d.rounded_rectangle((x,111,x+600,1038),radius=8,fill=(247,249,250),outline=(183,193,201),width=2)
  d.text((x+25,130),s['label'],font=font(27),fill=(36,62,84));d.text((x+25,181),s['hint'],font=font(18),fill=(81,103,120))
  d.text((x+65,257),'已通过悬浮帧',font=font(20),fill=(86,107,120));d.text((x+349,257),'最小改动姿势',font=font(20),fill=(45,82,110))
  g=583;d.line((x+20,g,x+580,g),fill=(130,149,163),width=2);put(base,x+155,g,3);put(frames[n],x+420,g,3)
  no=r['sockets']['thruster-main'];arrow(x+420+(no['x']-96)*3,g+(no['y']-128)*3,r['thrusterDirectionDegrees'])
  d.text((x+106,604),'大图×3 · 同比例、同地面线、同朝向',font=font(17),fill=(89,110,124))
  g=825;d.line((x+20,g,x+580,g),fill=(130,149,163),width=2);put(base,x+135,g,2);put(frames[n],x+325,g,2);put(Image.open(P/'source'/('blue-'+n+'-silhouette.png')).convert('RGBA'),x+505,g,2)
  for xx,lab in [(x+49,'原悬浮帧 ×2'),(x+257,'新姿势 ×2'),(x+435,'纯黑剪影 ×2')]:d.text((xx,851),lab,font=font(16),fill=(67,87,102))
  d.text((x+25,907),f"喷口 ({no['x']:.1f}, {no['y']:.1f}) / 本体喷流 {r['thrusterDirectionDegrees']:.1f}°",font=font(17),fill=(122,62,151))
  d.text((x+25,945),'紫色箭头仅为喷口对位标记；喷焰由特效层制作',font=font(16),fill=(91,111,127));d.text((x+25,989),'此轮通过后直接做紫 / 绿，不再单独确认',font=font(16),fill=(111,128,139))
 board.save(P/'source/keyposes-review.png')
print('Direct approved hover frame; exact split; 0 / +6 / -6 upper angles; original horizontal endpoint preserved.')

from PIL import ImageChops
# User explicitly requested clearing isolated join pixels; the remaining actor must be connected.
def components(im):
 remaining={(x,y) for y in range(192) for x in range(192) if im.getpixel((x,y))[3]};out=[]
 while remaining:
  stack=[remaining.pop()];ps=set()
  while stack:
   x,y=stack.pop();ps.add((x,y))
   for pt in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
    if pt in remaining:remaining.remove(pt);stack.append(pt)
  out.append(ps)
 return sorted(out,key=len,reverse=True)
framechecks={}
for i,r in enumerate(records):
 n=r['id'];im=frames[n];spec=r['spec'];alpha=im.getchannel('A');black=Image.open(P/'source'/('blue-'+n+'-silhouette.png')).convert('RGBA')
 assert set(alpha.get_flattened_data())=={0,255}
 assert ImageChops.difference(alpha,black.getchannel('A')).getbbox() is None
 assert {px[:3] for px in black.get_flattened_data()}=={(0,0,0)}
 assert ImageChops.difference(im,sheet.crop((i*192,0,(i+1)*192,192))).getbbox() is None
 actual=components(im)[1:];assert not actual,(n,actual)
 before=Image.open(P/WAIST['beforeFiles'][n]).convert('RGBA')
 changed={(x,y) for y in range(192) for x in range(192) if before.getpixel((x,y))!=im.getpixel((x,y))}
 assert changed=={tuple(e['position']) for e in WAIST_EDITS[n]}
 x0,y0,x1,y1=WAIST['closedBeltRegions'][n];assert all(im.getpixel((x,y))[3]==255 for y in range(y0,y1) for x in range(x0,x1))
 if n=='brake':assert all(im.getpixel((x,85))[3]==255 for x in range(85,95))
 # The emitted front-end pixels retain exactly the horizontal source layout.
 gun=moved(barrel,r['barrelShift']);g=np.array(gun);o=np.array(im);mask=g[...,3]>0;assert np.array_equal(g[mask],o[mask])
 assert abs(spec['upperAngle'])<=10 and r['barrelDirectionDegrees']==0
 framechecks[n]={'bounds':r['bounds'],'hoverClearanceSourcePixels':r['hoverClearanceSourcePixels'],'sourcePaletteOnly':True,'binaryAlpha':True,'silhouetteMatches':True,'pureBlackSilhouette':True,'sheetMatchesIndividual':True,'newDetachedPixelClusters':0,'isolatedJoinDetailCleared':True,'waistRepairChangedPixels':len(changed),'outsideListedWaistEditsDifferencePixels':0,'beltPinholesClosed':True,'waistOutlineJoined':True,'horizontalFrontEndPixelPatternUnchanged':True,'upperAngleDeltaDegrees':spec['upperAngle'],'legGeometry':'Integer translation of exact approved lower-body pixels; only the listed four-pixel inner-leg fragment is cleared','sha256':sha(P/('blue-'+n+'.png'))}
checks={'date':'2026-10-03','status':'pixel-checks-passed-user-review-pending','source':'assets/vfx/mech/blue/rail-tether/lock.png','sourceSha256':expected,'approvedDate':'2026-09-30','baseReferenceDifferencePixels':0,'splitReassembledDifferencePixels':0,'idleRearticulationUsed':False,'newIKUsed':False,'wholeBodyRotated':False,'wholeBodyStretched':False,'newBodyPainting':False,'frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'cameraResolution':[1920,1080],'combatZoom':.48,'enlargedSourcePixelScale':6,'gameSourcePixelScale':2,'barrelDirectionDegrees':0,'lowerBodyRotationDegrees':0,'seamRepair':'Listed dark waist/hip pixel edits close all belt pinholes, join the D lower waist edge, clear stray light and isolated pixels; original separation between the thighs remains. See source/waist-repair.json.','frames':framechecks,'inbetweensProduced':False,'gameCodeChanged':False,'mainMergedFromThisBranch':False}
dump(P/'source/keypose-checks.json',checks)
alignment={'units':'source pixels; degrees clockwise; 0 right','sourcePort':[10,48],'approvedFramePort':NOZZLE.tolist(),'mirrorRule':'x=192-x; direction=(180-direction)%360; vector.x changes sign','frames':[{'frame':i,'pose':r['id'],'socket':'thruster-main','position':r['sockets']['thruster-main'],'nozzleDirectionDegrees':r['thrusterDirectionDegrees'],'unitVector':vec((1,0),r['thrusterDirectionDegrees']).tolist(),'muzzle':r['sockets']['muzzle'],'muzzleDirectionDegrees':0} for i,r in enumerate(records)]}
dump(P/'source/thruster-sockets.json',alignment)
m={'schemaVersion':1,'packageId':'mech.shared.dash-strike','kind':'mech','status':'implemented-awaiting-review','sheets':[{'id':'blue-keys','file':'blue-keys.png','frameWidth':192,'frameHeight':192,'columns':3,'rows':1,'frameCount':3,'margin':0,'spacing':0,'scale':{'numerator':25,'denominator':6},'pivot':{'x':96,'y':128},'mirrorX':True,'alphaMode':'binary','blendMode':'normal','layerRole':'actor','stretch':'none','palette':'palettes/blue.png'}],'animations':[],'frameData':{'blue-keys':[{'frame':i,'bounds':r['bounds'],'sockets':r['sockets'],'contacts':[]} for i,r in enumerate(records)]},'audio':[],'sources':[{'files':['blue-keys.png','blue-a0.png','blue-dash.png','blue-brake.png'],'classification':'modified','origin':'Approved rail-tether/lock.png; SHA256 '+expected,'license':'existing-project-asset','changes':'Direct accepted hover cel only: A0 lower4/rear upper3; B upper+6deg and lower-body(-3,-1); D upper-6deg and lower-body(+3,0). Original front end kept horizontal at0deg. Waist split repaired pixel-by-pixel; no new IK, part posing, new body artwork, whole body rotation/stretch or body FX.'},{'files':['blue-hover-reference.png'],'classification':'direct','origin':'assets/vfx/mech/blue/rail-tether/lock.png','license':'existing-project-asset','changes':'Exact file copy; no changed pixels.'}],'approvals':[{'date':'2026-10-03','scope':'Blue A0/B/D direction: direct accepted hover cel, minimal transforms and horizontal barrel. Waist repair still pending.','status':'user-approved'}],'review':{'image':'source/waist-closeup-review.png','previousDirectionReview':'source/keyposes-review.png','cameraResolution':[1920,1080],'combatZoom':.48,'poseIds':['a0','dash','brake'],'unit':'blue','reference':'blue-hover-reference.png','referenceApproval':'2026-09-30 rail-tether lock key and full motion','allFacing':'right','groundSourceY':128,'enlargedSourcePixelScale':6,'gameSourcePixelScale':2,'silhouettes':['source/blue-'+n+'-silhouette.png' for n in ['a0','dash','brake']],'checks':'source/keypose-checks.json','rig':'rig/blue/minimal-rig.json','thrusterAlignment':'source/thruster-sockets.json','inbetweensProduced':False,'scope':'Blue A0/B/D waist repair only; x6 original reference, before/after and before/after black silhouettes.'},'handoff':{'readyForFinalIntegration':False,'productionGate':'方向和水平炮管已通过；仅腰部x6特写等待用户确认','afterApproval':'User2026-10-03 explicitly authorizes proceeding directly to purple/green after this blue review passes; no separate purple/green confirmation gate.','notes':'FX owns flames, trails, streaks and translucency. Socket positions and physical nozzle directions provided in review.thrusterAlignment. No gameplay clock, path or damage logic.'},'directionMethod':{'status':'method-approved-waist-closeup-pending','zero':'right','positive':'down/clockwise','rear':'Mirror image, sockets and nozzle vectors together','bodyAimRotation':False,'wholeBodyStretch':False,'rule':'Use the accepted minimal phase posture for direction frames; never rotate the entire actor.'},'rejectedReview':{'date':'2026-10-03','status':'rejected-by-user','supersededCommits':['7225b0f','2a54b54','c3b6d7f'],'scope':'Old stretch, redraw and large joint articulation rejected; direct accepted hover frame is now required.','archive':'Old artwork and rig history retained but excluded from active manifest; former generators disabled.'}}
if not (P/'source/complete-keypose-rig.json').exists():dump(P/'manifest.json',m)
print('PASS: exact accepted-frame reference / exact split / front end0deg / lower-body integer translations / no new detached pixel clusters / palette and silhouettes.')

# Requested x6 waist review and detailed validation are generated separately.
import runpy
runpy.run_path(str(P/'tools/build-waist-review.py'),run_name='__main__')
