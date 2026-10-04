"""Original-pixel phantom draw/cut keys, rigid source weapon and separate metal blade/slash."""
from pathlib import Path
import json, math, hashlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageChops
ROOT=Path.cwd();P=ROOT/'assets/vfx/mech/shared/dash-strike';SIZE=192
SPECS={'purple':{'pivot':[82,92],'wrist':[100,82],'muzzle':[125,81]},'green':{'pivot':[80,88],'wrist':[91,79],'muzzle':[128,75]}}
POSES=[{'id':'draw','upperAngle':0,'upperShift':[-2,0],'legsShift':[-3,-1],'armAngle':-8,'armExtraShift':[-3,0],'bladeAngle':-140},{'id':'cut','upperAngle':6,'upperShift':[2,0],'legsShift':[-3,-1],'armAngle':8,'armExtraShift':[0,0],'bladeAngle':12}]
EDITS={c:{n:[] for n in ['draw','cut']} for c in SPECS}
EDITS['purple']['draw']=[{'position':[x,y],'rgba':[56,0,44,255],'reason':'Close the newly exposed waist/upper-thigh pinhole with original deep shadow.'} for x,y in [(71,92),(72,91),(72,92),(73,90),(73,91),(73,92)]]+[{'position':[90,92],'rgba':[34,42,92,255],'reason':'Close the new one-pixel waist seam, original palette dark.'}]
EDITS['purple']['cut']=[{'position':[x,y],'rgba':[56,0,44,255],'reason':'Close the newly exposed crescent waist/hip overlap after the cut upper group moves two pixels forward; preserve the inherited one-pixel hole at78,88.'} for x,y in [(73,92),(74,92),(75,91),(75,92),(76,90),(76,91),(76,92),(77,89),(77,90),(77,91),(77,92),(78,89)]]
EDITS['green']['cut']=[{'position':[94,y],'rgba':[34,42,92,255],'reason':'Close the new rigid forearm/receiver seam using original dark metal.'} for y in [74,75]]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def dump(f,v):f.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def vec(p,a):
 a=math.radians(a);x,y=p;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
def scale2(im):
 a=np.array(im);p=np.pad(a,((1,1),(1,1),(0,0)),mode='edge');E=p[1:-1,1:-1];B=p[:-2,1:-1];D=p[1:-1,:-2];F=p[1:-1,2:];H=p[2:,1:-1]
 eq=lambda a,b:np.all(a==b,axis=2);ok=~eq(B,H)&~eq(D,F);out=np.repeat(np.repeat(a,2,0),2,1)
 for y,x,u,v in [(0,0,D,B),(0,1,B,F),(1,0,D,H),(1,1,H,F)]:out[y::2,x::2]=np.where((ok&eq(u,v))[...,None],u,E)
 return Image.fromarray(out)
def rotated(im,a,pivot):
 if not a:return im.copy()
 z=im
 for _ in range(3):z=scale2(z)
 return z.rotate(-a,Image.Resampling.NEAREST,center=tuple(np.array(pivot)*8)).resize(im.size,Image.Resampling.NEAREST)
def moved(im,p):
 z=Image.new('RGBA',im.size);z.alpha_composite(im,tuple(np.rint(p).astype(int)));return z
def components(im):
 a=np.array(im);ps={(int(x),int(y)) for y,x in np.argwhere(a[:,:,3]>0)};out=[]
 while ps:
  st=[ps.pop()];now=[]
  while st:
   x,y=st.pop();now.append([x,y])
   for q in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
    if q in ps:ps.remove(q);st.append(q)
  out.append(now)
 return sorted(out,key=len,reverse=True)
def bounds(im):
 b=im.getbbox();return {'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]} if b else {'x':0,'y':0,'width':0,'height':0}
records={};checks={}
colored=json.loads((P/'source/colored-keypose-rig.json').read_text(encoding='utf-8'))
for color,sp in SPECS.items():
 rdir=P/'rig'/color;rig=json.loads((rdir/'minimal-rig.json').read_text(encoding='utf-8'))
 base=Image.open(P/f'{color}-hover-reference.png').convert('RGBA');upper=Image.open(rdir/'minimal-upper.png').convert('RGBA');legs=Image.open(rdir/'minimal-legs.png').convert('RGBA');arm=Image.open(rdir/'horizontal-barrel.png').convert('RGBA')
 for n,im in [('sword-upper',upper),('sword-legs',legs),('sword-weapon',arm)]:im.save(rdir/f'{n}.png')
 palette=set(Image.open(P/'palettes'/f'{color}.png').convert('RGBA').get_flattened_data())-{(0,0,0,0)}
 # Offline pixel-painted mechanical blade attachment, original metal and trim colors only.
 blade=Image.new('RGBA',(192,192));d=ImageDraw.Draw(blade);anchor=np.array([96,96]);K=(0,0,0,255);D=(34,42,92,255);M=(55,68,110,255);L=(139,171,191,255);trim=(230,51,106,255) if color=='purple' else max(palette,key=lambda c:c[1]-c[0])
 def poly(pts,col):d.polygon([(x+96,y+96) for x,y in pts],fill=col)
 poly([(-7,-3),(-2,-4),(1,-2),(4,-5),(8,-5),(8,-3),(38,-3),(49,-1),(43,4),(9,5),(7,3),(4,5),(1,4),(1,2),(-6,3)],K)
 poly([(-6,-1),(-2,-2),(1,-1),(1,1),(-5,1)],M)
 poly([(2,-3),(5,-3),(6,-2),(6,3),(3,3),(2,1)],D)
 poly([(8,-2),(36,-2),(45,-1),(39,2),(9,3)],M)
 poly([(9,-2),(36,-2),(44,-1),(35,0),(10,0)],L)
 poly([(9,1),(36,1),(40,0),(37,3),(10,4)],D)
 poly([(10,2),(31,2),(34,1),(31,3),(10,3)],trim)
 blade.save(rdir/'sword-blade-base.png');assert set(blade.get_flattened_data())-{(0,0,0,0)}<=palette
 cs=[];bs=[];bladeFrames=[];slashFrames=[];colorrecords=[];colorchecks={}
 sourceSlash=Image.open(ROOT/'assets/images/rework/boss_arsenal_v1.png').convert('RGBA');sw,sh=sourceSlash.size
 # Exact crop used by the confirmed phantom presentation; offline 440x520 world dimensions at25/6.
 slash=sourceSlash.crop((int(sw*.60),int(sh*.49),sw,int(sh*.98))).resize((106,125),Image.Resampling.NEAREST)
 a=np.array(slash).copy();tint=np.array([219,154,255] if color=='purple' else [140,255,146]);a[:,:,:3]=np.rint(a[:,:,:3].astype(float)*tint/255).astype('uint8');slash=Image.fromarray(a)
 for s in POSES:
  p=np.array(sp['pivot'],float);tx=lambda q:p+vec(np.array(q)-p,s['upperAngle'])+s['upperShift']
  c=moved(legs,s['legsShift']);c.alpha_composite(moved(rotated(upper,s['upperAngle'],p),s['upperShift']))
  wristTarget=tx(sp['wrist'])+s['armExtraShift'];armShift=np.rint(wristTarget-sp['wrist']).astype(int).tolist();weapon=moved(rotated(arm,s['armAngle'],sp['wrist']),armShift);c.alpha_composite(weapon)
  raw=c.copy()
  for e in EDITS[color][s['id']]:c.putpixel(tuple(e['position']),tuple(e['rgba']))
  grip=tx(sp['wrist'])+s['armExtraShift'];origin=grip+vec(np.array(sp['muzzle'])-sp['wrist'],s['armAngle']);origin=np.rint(origin).astype(int)
  metal=moved(rotated(blade,s['bladeAngle'],anchor),origin-anchor);combined=c.copy();combined.alpha_composite(metal)
  assert metal.getbbox() and metal.getbbox()[0]>0 and metal.getbbox()[1]>0 and metal.getbbox()[2]<192 and metal.getbbox()[3]<192
  c.save(P/f'{color}-{s["id"]}-body.png');combined.save(P/f'{color}-{s["id"]}.png');black=Image.new('RGBA',(192,192));black.putalpha(combined.getchannel('A'));black.save(P/'source'/f'{color}-{s["id"]}-silhouette.png')
  # Independent glow layer, no slash pixels enter any mech or blade output.
  glow=Image.new('RGBA',(384,192));phaseSlash=slash.rotate(-11.4591559026,Image.Resampling.NEAREST,expand=True);alpha=.18 if s['id']=='draw' else 1;phaseSlash.putalpha(phaseSlash.getchannel('A').point(lambda v:round(v*alpha)))
  glow.alpha_composite(phaseSlash,(round(origin[0]+7-phaseSlash.width/2),round(origin[1]-phaseSlash.height/2)));slashFrames.append(glow)
  gb=glow.getbbox();assert gb[0]>0 and gb[1]>0 and gb[2]<384 and gb[3]<192
  assert abs(math.dist(grip,grip+vec(np.array(sp['muzzle'])-sp['wrist'],s['armAngle']))-math.dist(sp['wrist'],sp['muzzle']))<1e-10
  for e in EDITS[color][s['id']]:assert c.getpixel(tuple(e['position']))[3]==255
  if color=='purple' and s['id']=='cut':assert c.getpixel((78,88))[3]==0
  # All detached antenna sparks come from the upper source cel, not the repaired waist/arm.
  upperNow=moved(rotated(upper,s['upperAngle'],p),s['upperShift'])
  for cluster in components(c)[1:]:
   assert all(upperNow.getpixel(tuple(q))==c.getpixel(tuple(q)) for q in cluster)
   assert max(y for x,y in cluster)<60
  nozzle0=np.array(rig['nozzleOriginalPixel'])+[48,20];nozzle=tx(nozzle0);jet=rig['nozzleDirectionDegrees']+s['upperAngle']
  rec={'id':s['id'],'spec':s,'bounds':bounds(combined),'bodyBounds':bounds(c),'bladeBounds':bounds(metal),'slashBounds':bounds(glow),'sockets':{'thruster-main':{'x':float(nozzle[0]),'y':float(nozzle[1])},'grip':{'x':float(grip[0]),'y':float(grip[1])},'blade-origin':{'x':int(origin[0]),'y':int(origin[1])},'blade-tip':{'x':float(origin[0]+vec((49,0),s['bladeAngle'])[0]),'y':float(origin[1]+vec((49,0),s['bladeAngle'])[1])}},'socketDirectionsDegrees':{'thruster-main':jet,'grip':s['armAngle'],'blade-origin':s['bladeAngle'],'blade-tip':s['bladeAngle']},'thrusterUnitVector':vec((1,0),jet).tolist(),'armRigidTranslation':armShift,'contacts':[],'layerOrder':['body','blade','slash'],'bladeGripMethod':'Original forearm retained byte-for-byte before rigid transform; metal hilt attaches to its original weapon endpoint, while source hand clamp remains the grip socket.'}
  colorrecords.append(rec);cs.append(combined);bs.append(c);bladeFrames.append(metal)
  assert set(c.get_flattened_data())-{(0,0,0,0)}<=palette;assert set(combined.get_flattened_data())-{(0,0,0,0)}<=palette
  assert set(combined.getchannel('A').get_flattened_data())=={0,255};assert ImageChops.difference(combined.getchannel('A'),black.getchannel('A')).getbbox() is None
  changes={(x,y) for y in range(192) for x in range(192) if raw.getpixel((x,y))!=c.getpixel((x,y))};assert changes=={tuple(e['position']) for e in EDITS[color][s['id']]}
  colorchecks[s['id']]={'lockedOriginalPaletteOnly':True,'binaryActorAndBladeAlpha':True,'bodyWholeRotated':False,'bodyWholeStretched':False,'bladeSeparateFromBody':True,'slashSeparateFromBodyAndBlade':True,'silhouetteIncludesMetalBlade':True,'bladeNoClipping':True,'armLengthResidual':0,'slashNoClipping':True,'newWaistAndArmPinholesClosed':True,'newDetachedJoinComponents':0,'bodyComponents4Neighbor':[len(x) for x in components(c)],'combinedComponents4Neighbor':[len(x) for x in components(combined)],'manualSeamEdits':EDITS[color][s['id']],'outsideListedSeamEditsDifferencePixels':0,'bodySha256':sha(P/f'{color}-{s["id"]}-body.png'),'combinedSha256':sha(P/f'{color}-{s["id"]}.png')}
 for name,ims in [('sword-keys',cs),('sword-body',bs),('blade',bladeFrames),('slash',slashFrames)]:
  fw=384 if name=='slash' else 192;sheet=Image.new('RGBA',(fw*2,192))
  for i,im in enumerate(ims):sheet.alpha_composite(im,(fw*i,0))
  sheet.save(P/f'{color}-{name}.png')
 records[color]=colorrecords;checks[color]={'referenceSha256':sha(P/f'{color}-hover-reference.png'),'sourcePartSha256':{n:sha(rdir/f'sword-{n}.png') for n in ['upper','legs','weapon']},'frames':colorchecks}
dump(P/'source/sword-keypose-rig.json',{'date':'2026-10-03','frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'poseOrder':['draw','cut'],'sameSlashDirection':'Rear upper toward forward lower; draw blade -140deg and cut+12deg in both colors','mirrorRule':'x=192-x;direction=(180-direction)%360; vector.x reversed; body never rotated for aim','colors':records,'layerDefinitions':{'body':{'alphaMode':'binary','blendMode':'normal','layerRole':'actor','palette':'Per original mech'},'blade':{'alphaMode':'binary','blendMode':'normal','layerRole':'actor','palette':'Per original mech, metal/trim only'},'slash':{'frameSize':[384,192],'sheetSize':[768,192],'pivot':{'x':96,'y':128},'alphaMode':'blended','blendMode':'add','layerRole':'core','palette':None,'source':'Confirmed boss_arsenal_v1.png slash crop .60,.49,.40,.49; off-line native106x125. Tint copied from the confirmed phantom colors; +11.459deg fixed angle. No runtime stretch.'}},'bodySourceMethod':'Minimal source upper/legs groups from accepted original cel; upper0/-2 draw and+6/+2 cut, integer translated legs; original weapon rotated only -8/+8 degrees with Scale2x8 RotSprite; no whole actor rotation/stretch or AI painting.'})
dump(P/'source/sword-keypose-checks.json',{'date':'2026-10-03','status':'pixel-checks-passed-keypose-visual-review-pending','frameSize':[192,192],'pivot':{'x':96,'y':128},'scale':{'numerator':25,'denominator':6},'sameTwoBladeAnglesBothColors':True,'colorBodiesRepainted':False,'colors':checks,'gameCodeChanged':False,'mainMerged':False})
if '--inspect' in sys.argv:
 # Internal pixel inspection only, never an alternative design board.
 board=Image.new('RGB',(192*4*3,192*3*2),(229,233,236))
 for row,color in enumerate(SPECS):
  for column,name in enumerate(['hover-reference','draw-body','draw','cut']):
   im=Image.open(P/f'{color}-{name}.png').convert('RGBA').resize((576,576),Image.Resampling.NEAREST);board.paste(im,(column*576,row*576),im)
 board.save(P/'source/sword-keyposes-inspection.png')
print('Sword draw/cut bodies and attached physical blade exported; original body colors only; glow fully separate.')





