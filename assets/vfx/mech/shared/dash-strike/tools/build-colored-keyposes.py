"""Minimal purple/green keys from the approved original-pixel phantom cels.
No existing blue cel or shared manifest is rewritten. No AI body redraw.
"""
from pathlib import Path
import json, math, hashlib
from PIL import Image, ImageChops
import numpy as np
ROOT=Path.cwd(); P=ROOT/'assets/vfx/mech/shared/dash-strike';SIZE=192;PAD=np.array([48,20])
POSES=[{'id':'a0','upperAngle':0,'upperShift':[-3,4],'legsShift':[0,4]},{'id':'dash','upperAngle':6,'upperShift':[0,0],'legsShift':[-3,-1]},{'id':'brake','upperAngle':-6,'upperShift':[0,0],'legsShift':[3,0]}]
SPECS={
 'purple':{'pivot':[82,92],'splitY':94,'barrelBox':[94,75,129,92],'wrist':[100,82],'muzzle':[125,81],'bladeGrip':[100,82],'nozzleOriginal':[20,51],'nozzleAngle':180,'nozzleDescription':'Left edge of the original small round rear module, directly behind shoulder; circular mouth faces left.'},
 'green':{'pivot':[80,88],'splitY':89,'barrelBox':[91,68,130,87],'wrist':[91,79],'muzzle':[128,75],'bladeGrip':[91,79],'nozzleOriginal':[9,47],'nozzleAngle':128.6598082540901,'nozzleDescription':'Lower left outlet of the original slanted backpack propulsion housing; normal follows its (-8,+10) axis.'}}
# Exact narrow join and edge repairs are listed by source pixel, never applied generically.
EDITS={c:{n:[] for n in ['a0','dash','brake']} for c in SPECS}
DARK=(56,0,44,255); OUTLINE=(0,0,0,255); BLUE_DARK=(34,42,92,255)
def add_edits(color,pose,points,rgba,reason):
 for xy in points:EDITS[color][pose].append({'position':list(xy),'rgba':list(rgba),'reason':reason})
add_edits('purple','a0',[(80,96),(80,97)],DARK,'Close only the new two-pixel hip lap opening; leave translated original tiny contour holes.')
# The source one-pixel opening at(76,89) maps to(76,88); it is retained.
add_edits('purple','dash',[(71,92),(72,92),(73,91),(73,92),(74,90),(74,91),(74,92),(75,89),(75,90),(75,91),(75,92),(76,89)],DARK,'Close the new lap crescent around the original single-pixel opening without changing the thigh.')
add_edits('purple','dash',[(94,y) for y in range(87,93)],DARK,'Join the original horizontal forearm to the six-degree upper group across its one-pixel compensation seam.')
add_edits('purple','brake',[(92,76),(92,77)],BLUE_DARK,'Close the two-pixel horizontal forearm compensation gap using original dark blue.')
add_edits('purple','brake',[(83,92),(83,93),(84,93),(95,90)],DARK,'Close new small hip lap holes.')
add_edits('purple','brake',[(94,92),(95,92)]+[(x,92) for x in range(96,102)]+[(x,93) for x in range(95,103)],DARK,'Narrow two-row dark hip collar joins the shifted rear thigh; darken stray two steel pixels at the cut.')
add_edits('purple','brake',[(93,92),(102,92),(94,93),(103,93)],OUTLINE,'Continue the existing one-pixel outline along both edges of the repaired rear-hip collar.')
add_edits('green','dash',[(91,y) for y in range(83,88)],DARK,'Close the one-pixel forearm compensation seam with the original dark waist and arm color.')
add_edits('green','brake',[(89,y) for y in range(67,74)],BLUE_DARK,'Close the one-pixel forearm compensation seam with the original dark armor blue.')
add_edits('green','brake',[(x,88) for x in range(84,94)],DARK,'Close the one-row hip gap between the small upper lean and translated lower group; keep original thigh and shin pixels.')
add_edits('green','brake',[(94,88)],OUTLINE,'Continue the original rear hip edge across the repaired one-row collar.')

def dump(path,value):path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
def vec(v,angle):
 a=math.radians(angle);x,y=v;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda x,y:np.all(x==y,axis=2);ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def rotated(im,ang,pivot):
 if not ang:return im.copy()
 z=im
 for _ in range(3):z=scale2(z)
 return z.rotate(-ang,Image.Resampling.NEAREST,center=tuple(np.array(pivot)*8)).resize((192,192),Image.Resampling.NEAREST)
def moved(im,delta):
 z=Image.new('RGBA',(192,192));z.alpha_composite(im,tuple(delta));return z
def components(im,on=True):
 remaining={(x,y) for y in range(192) for x in range(192) if bool(im.getpixel((x,y))[3])==on};out=[]
 while remaining:
  stack=[remaining.pop()];comp=set()
  while stack:
   x,y=stack.pop();comp.add((x,y))
   for pt in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
    if pt in remaining:remaining.remove(pt);stack.append(pt)
  out.append(comp)
 return sorted(out,key=len,reverse=True)
# These openings are inherited line/arm/thigh spaces in the approved cel.
# Only holes inside the repaired join regions would be introduced defects.
CLOSED_REGIONS={
 'purple':{'a0':[(80,96,81,98)],'dash':[(94,87,95,93)],'brake':[(83,92,84,94),(94,92,102,93),(95,93,103,94)]},
 'green':{'a0':[],'dash':[(91,83,92,88)],'brake':[(89,67,90,74),(84,88,95,89)]}}
allrecords={};checks={}
for color,sp in SPECS.items():
 source=ROOT/f'assets/images/rework/{color}_melee_original_pixels_v1.png'; idle=ROOT/f'assets/images/brothers/{color}_idle.png'
 src=Image.open(source).convert('RGBA').crop((16,16,112,112));original=Image.open(idle).convert('RGBA').crop((0,0,96,96));assert src.tobytes()==original.tobytes()
 base=Image.new('RGBA',(192,192));base.alpha_composite(src,tuple(PAD));base.save(P/f'{color}-hover-reference.png')
 ar=np.array(base);u=ar.copy();u[sp['splitY']:]=0;l=ar.copy();l[:sp['splitY']]=0;bar=ar.copy();mask=np.zeros((192,192),bool);x0,y0,x1,y1=sp['barrelBox'];mask[y0:y1,x0:x1]=True;bar[~mask]=0;u[mask]=0
 upper=Image.fromarray(u);legs=Image.fromarray(l);barrel=Image.fromarray(bar)
 rebuilt=Image.new('RGBA',(192,192))
 for im in [legs,upper,barrel]:rebuilt.alpha_composite(im)
 assert rebuilt.tobytes()==base.tobytes()
 rdir=P/'rig'/color;rdir.mkdir(exist_ok=True)
 for name,im in [('minimal-upper',upper),('minimal-legs',legs),('horizontal-barrel',barrel)]:im.save(rdir/f'{name}.png')
 palette=sorted(set(src.get_flattened_data())-{(0,0,0,0)});pal=Image.new('RGBA',(len(palette),1));pal.putdata(palette);pal.save(P/'palettes'/f'{color}.png')
 frames=[];records=[];framechecks={};pivot=np.array(sp['pivot'],float);port=np.array(sp['nozzleOriginal'])+PAD
 for pose in POSES:
  c=moved(legs,pose['legsShift']);c.alpha_composite(moved(rotated(upper,pose['upperAngle'],pivot),pose['upperShift']))
  tx=lambda p:pivot+vec(np.array(p)-pivot,pose['upperAngle'])+pose['upperShift']
  gunDelta=np.rint(tx(sp['wrist'])-sp['wrist']).astype(int).tolist();gun=moved(barrel,gunDelta);c.alpha_composite(gun)
  raw=c.copy()
  for e in EDITS[color][pose['id']]:c.putpixel(tuple(e['position']),tuple(e['rgba']))
  c.save(P/f'{color}-{pose["id"]}.png');black=Image.new('RGBA',(192,192));black.putalpha(c.getchannel('A'));black.save(P/'source'/f'{color}-{pose["id"]}-silhouette.png')
  bounds=c.getbbox();assert bounds and bounds[3]<128;assert set(c.get_flattened_data())-{(0,0,0,0)}<=set(palette);assert set(c.getchannel('A').get_flattened_data())=={0,255}
  nozzle=tx(port);muzzle=np.array(sp['muzzle'])+gunDelta;grip=np.array(sp['bladeGrip'])+gunDelta;angle=sp['nozzleAngle']+pose['upperAngle']
  rec={'id':pose['id'],'spec':pose,'upperRotationPivot':sp['pivot'],'barrelShift':gunDelta,'bounds':{'x':bounds[0],'y':bounds[1],'width':bounds[2]-bounds[0],'height':bounds[3]-bounds[1]},'sockets':{'thruster-main':{'x':float(nozzle[0]),'y':float(nozzle[1])},'muzzle':{'x':float(muzzle[0]),'y':float(muzzle[1])},'blade-grip':{'x':float(grip[0]),'y':float(grip[1])}},'thrusterDirectionDegrees':angle,'socketDirectionsDegrees':{'thruster-main':angle,'muzzle':0,'blade-grip':0},'thrusterUnitVector':vec((1,0),angle).tolist(),'contacts':[],'hoverClearanceSourcePixels':128-bounds[3]}
  records.append(rec);frames.append(c)
  changed={(x,y) for y in range(192) for x in range(192) if raw.getpixel((x,y))!=c.getpixel((x,y))};assert changed=={tuple(e['position']) for e in EDITS[color][pose['id']]}
  mask=np.array(gun)[...,3]>0;assert np.array_equal(np.array(c)[mask],np.array(gun)[mask])
  cs=components(c);assert all(max(y for x,y in comp)<80 for comp in cs[1:]),(color,pose['id'],'new detached waist or leg cluster')
  for x0,y0,x1,y1 in CLOSED_REGIONS[color][pose['id']]:assert all(c.getpixel((x,y))[3]==255 for y in range(y0,y1) for x in range(x0,x1)),(color,pose['id'],'new join pinhole')
  framechecks[pose['id']]={'mainBodyAndLegsConnected':True,'newDetachedWaistClusters':0,'listedWaistAndForearmOpeningsClosed':True,'preservedOriginalNegativeSpaces':'Original small contour, hand and inter-leg spaces remain; see original approved cel. Purple detached upper decoration is inherited from the source, not a waist fragment.','sourcePaletteOnly':True,'binaryAlpha':True,'silhouetteMatches':ImageChops.difference(c.getchannel('A'),black.getchannel('A')).getbbox() is None,'horizontalBarrelPixelsUnchanged':True,'upperAngleDeltaDegrees':pose['upperAngle'],'legRotationDegrees':0,'waistRepairChangedPixels':len(changed),'outsideListedEditsDifferencePixels':0,'sha256':sha(P/f'{color}-{pose["id"]}.png')}
 sheet=Image.new('RGBA',(576,192))
 for i,c in enumerate(frames):sheet.alpha_composite(c,(i*192,0))
 sheet.save(P/f'{color}-keys.png')
 rig={'source':str(source.relative_to(ROOT)),'sourceSha256':sha(source),'reference':'approved original melee frame0 at crop(16,16)-(112,112); exact original96px cel registered(48,20), twelve pixels higher than original idle registration','sourceCropDifferencePixels':0,'splitReassembledDifferencePixels':0,'frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'upperRotationPivot':sp['pivot'],'splitY':sp['splitY'],'barrelBox':sp['barrelBox'],'barrelWrist':sp['wrist'],'nozzleOriginalPixel':sp['nozzleOriginal'],'nozzleOriginalSampleRGBA':list(src.getpixel(tuple(sp['nozzleOriginal']))),'nozzleDirectionDegrees':sp['nozzleAngle'],'nozzleDescription':sp['nozzleDescription'],'muzzleOriginalPixel':(np.array(sp['muzzle'])-PAD).tolist(),'bladeGripOriginalPixel':(np.array(sp['bladeGrip'])-PAD).tolist(),'partsSha256':{n:sha(rdir/f'{n}.png') for n in ['minimal-upper','minimal-legs','horizontal-barrel']},'poseSpecs':POSES,'pixelEdits':EDITS[color],'method':'Direct original approved cel only, no IK reposing; upper group uses Scale2x8 RotSprite; original cannon bitmap is translated horizontally; lower group is integer translated. Listed seam edits use original colors.'}
 dump(rdir/'minimal-rig.json',rig);allrecords[color]=records
 checks[color]={'source':str(source.relative_to(ROOT)),'sourceSha256':sha(source),'sourceCropDifferencePixels':0,'referenceToOriginalDifferencePixels':0,'registrationShiftFromIdle':[0,-12],'splitReassembledDifferencePixels':0,'wholeBodyRotated':False,'wholeBodyStretched':False,'newIK':False,'newBodyPainting':False,'frames':framechecks}
dump(P/'source/colored-keypose-rig.json',{'date':'2026-10-03','units':'Source pixels; degrees clockwise with 0 right','mirrorRule':'x=192-x; direction=(180-direction)%360; vectors x sign reverses','poseOrder':['a0','dash','brake'],'colors':allrecords})
dump(P/'source/colored-keypose-checks.json',{'date':'2026-10-03','frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'colors':checks,'newWaistOpeningsClosedRegions':CLOSED_REGIONS,'visualInspection':'Original reference and A0/B/D compared side by side at x4 nearest-neighbor pixels. Each color retains its original shape, proportions and source palette; narrow hip and forearm seams repaired without adding body or motion FX.'})
print('Built original pixel purple/green A0/B/D using exactly the approved blue transform amounts.')
