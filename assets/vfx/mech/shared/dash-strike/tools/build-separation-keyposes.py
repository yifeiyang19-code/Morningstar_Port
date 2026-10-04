"""Blue caster release based on the approved rail gather pose; no body redraw."""
from pathlib import Path
import json,math,hashlib
from PIL import Image
import numpy as np
ROOT=Path.cwd();P=ROOT/'assets/vfx/mech/shared/dash-strike';R=ROOT/'assets/vfx/mech/blue/rail-tether'
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def v(v,a):a=math.radians(a);x,y=v;return np.array([x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)])
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
source=R/'gather.png';im=Image.open(source).convert('RGBA');sourceMeta=next(r for r in json.loads((R/'source/poses.json').read_text(encoding='utf-8')) if r['id']=='gather')
# These are already accepted spread arms, chest and suspended legs, moved at most 2px.
port=np.array([81.,82.])+v((-23,-14),-10);direction=128.63353933657-7
poses=[];atlas=Image.new('RGBA',(384,192))
for i,(name,dx) in enumerate([('separate-half',0),('separate-full',-2)]):
 c=Image.new('RGBA',(192,192));c.alpha_composite(im,(dx,0));c.save(P/f'blue-{name}.png');atlas.alpha_composite(c,(i*192,0))
 black=Image.new('RGBA',(192,192));black.putalpha(c.getchannel('A'));black.save(P/'source'/f'blue-{name}-silhouette.png')
 b=c.getbbox();sockets={k:{'x':r['x']+dx,'y':r['y']} for k,r in sourceMeta['sockets'].items()}
 sockets['thruster-main']={'x':float(port[0]+dx),'y':float(port[1])};sockets['phantom-origin']={'x':66.+dx,'y':73.}
 poses.append({'unit':'blue','id':name,'source':'assets/vfx/mech/blue/rail-tether/gather.png','sourceSha256':sha(source),'sourceApproval':'2026-09-30 rail-tether keys and full motion','spec':{'wholeFrameTranslation':[dx,0],'bodyRotationDelta':0,'bodyStretch':False,'armReposing':False},'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':sockets,'socketDirectionsDegrees':{'palm-far':-150,'palm-near':-30,'muzzle':-30,'phantom-origin':0,'thruster-main':direction},'thrusterDirectionDegrees':direction,'thrusterUnitVector':v((1,0),direction).tolist(),'contacts':[],'hoverClearanceSourcePixels':128-b[3]})
 assert c.crop((0,0,192+min(dx,0),192)).tobytes()==im.crop((-min(dx,0),0,192,192)).tobytes()
atlas.save(P/'blue-separate-keys.png')
# Ghosts share the caster registration but occupy a wider layer; they emerge forward.
ghosts={}
for color in ['purple','green']:
 q=P/f'{color}-a0.png';assert q.exists(),f'{color} hover agent output is required'
 ref=Image.open(q).convert('RGBA');sheet=Image.new('RGBA',(768,192));meta=[]
 for i,(dx,opacity,stage) in enumerate([(36,160,'half-overlap'),(84,255,'fully-separated')]):
  c=Image.new('RGBA',(384,192));ghost=ref.copy();ghost.putalpha(ghost.getchannel('A').point(lambda a:round(a*opacity/255)))
  c.alpha_composite(ghost,(dx,0));sheet.alpha_composite(c,(384*i,0));c.save(P/f'{color}-separate-{i}.png');b=c.getbbox()
  meta.append({'frame':i,'stage':stage,'translation':[dx,0],'opacity':opacity/255,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sourceA0Sha256':sha(q),'sourcePose':'a0','casterBehindOverlap':'Draw ghost first, caster above it; first image overlaps caster, second clears forward.'})
 sheet.save(P/f'{color}-separate-ghost.png');ghosts[color]=meta
checks={'date':'2026-10-03','blueSourceAccepted':True,'blueNewPartPosing':False,'blueLargestTranslationPixels':2,'ghostFullySeparatedUsesExactA0':True,'scale':{'numerator':25,'denominator':6},'bodyFrameSize':[192,192],'ghostFrameSize':[384,192],'pivot':{'x':96,'y':128},'bodyPaletteOnly':True,'motionInbetweensProduced':False}
dump(P/'source/separation-keypose-rig.json',{'blue':poses,'ghosts':ghosts,'checks':checks})
print('PASS blue original gather release + half/full A0 ghost layers.')
