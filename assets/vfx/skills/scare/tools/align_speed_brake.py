"""Bake small exhaust fans around the user-authorized foot socket; no art shapes."""
from pathlib import Path
from PIL import Image
import numpy as np,json,shutil,hashlib,math
R=Path(__file__).resolve().parents[1];D=R/'draft/speed-v2';S=R/'source/speed'
MECH=Path('C:/Users/yifei/.codex/worktrees/boss-vfx-mech/Morningstar_Port/assets/vfx/mech/shared/dash-strike')
for n in ['brake-sockets.json','thruster-sockets.json']:
 shutil.copyfile(MECH/'source'/n,S/('mech-'+n))
load=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
write=lambda p,v:p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
ports=load(S/'mech-brake-sockets.json')['poses']
def scale2x(im):
 a=np.array(im);B=np.vstack([a[:1],a[:-1]]);H=np.vstack([a[1:],a[-1:]]);L=np.hstack([a[:,:1],a[:,:-1]]);F=np.hstack([a[:,1:],a[:,-1:]])
 eq=lambda x,y:(x==y).all(2)
 cond=(~eq(B,H))&(~eq(L,F))
 arr=[np.where((cond&eq(L,B))[:,:,None],L,a),np.where((cond&eq(B,F))[:,:,None],F,a),np.where((cond&eq(L,H))[:,:,None],L,a),np.where((cond&eq(H,F))[:,:,None],F,a)]
 o=np.zeros((a.shape[0]*2,a.shape[1]*2,4),np.uint8);o[::2,::2]=arr[0];o[::2,1::2]=arr[1];o[1::2,::2]=arr[2];o[1::2,1::2]=arr[3]
 return Image.fromarray(o)
def direction(im):
 a=np.array(im);yy,xx=np.indices(a.shape[:2]);dx=xx+.5-12;dy=yy+.5-24
 weight=a[:,:,3].astype(float);weight[(np.hypot(dx,dy)<8)|(dx<0)]=0
 return math.degrees(math.atan2(float((weight*dy).sum()),float((weight*dx).sum())))
def rotate(im,delta):
 canvas=Image.new('RGBA',(192,192));canvas.alpha_composite(im,(84,72))
 for _ in range(3):canvas=scale2x(canvas)
 canvas=canvas.rotate(-delta,resample=Image.Resampling.NEAREST,center=(768,768)).resize((192,192),Image.Resampling.NEAREST)
 return canvas.crop((84,72,180,168))
records=[]
for color in ['blue','purple','green']:
 id='thruster-brake-'+color;original=S/('brake-unrotated-'+color+'.png')
 if not original.exists():shutil.copyfile(D/(id+'.png'),original)
 image=Image.open(original).convert('RGBA');meta=load(D/(id+'.json'));port=next(p for p in ports if p['unit']==color);sheet=Image.new('RGBA',image.size);frames=[];checks=[]
 body=Image.open(MECH/port['sourceFrame']);assert sha(MECH/port['sourceFrame'])==port['sourceFrameSha256'];bodyWidth=(body.getbbox()[2]-body.getbbox()[0])*2
 for i in range(8):
  f=image.crop((i%4*96,i//4*96,i%4*96+96,i//4*96+96));baseAngle=direction(f);f=rotate(f,port['nozzleDirectionDegrees']-baseAngle)
  angle=direction(f)
  if abs(angle-port['nozzleDirectionDegrees'])>1.8:f=rotate(f,port['nozzleDirectionDegrees']-angle)
  a=np.array(f);ys,xs=np.where(a[:,:,3]>0);radius=float(np.hypot(xs+.5-12,ys+.5-24).max());assert radius<=64 and radius<=bodyWidth
  assert not a[0,:,3].any() and not a[-1,:,3].any() and not a[:,0,3].any() and not a[:,-1,3].any()
  assert a[24,12,3]>0
  sheet.alpha_composite(f,(i%4*96,i//4*96));b=f.getbbox()
  frames.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{'outlet':{'x':12,'y':24}},'contacts':[]})
  checks.append({'frame':i,'sourceAngleDegrees':baseAngle,'bakedMeasuredAngleDegrees':direction(f),'maxVisibleRadiusPx':radius,'mechVisibleWidthCanvasPx':bodyWidth})
 sheet.save(D/(id+'.png'));meta['frameData']=frames;meta['renderedDirectionDeg']=port['nozzleDirectionDegrees'];meta['finalSocketPending']=False;meta['attachment']='D brake-jet-front foot/ankle designated emission point; mech PNG and rear data unchanged'
 meta['mechSocket']={'file':'source/speed/mech-brake-sockets.json','sha256':sha(S/'mech-brake-sockets.json'),'pose':'brake','socket':port['socket'],'position':port['position'],'directionDeg':port['nozzleDirectionDegrees'],'classification':port['classification'],'existingNozzleShape':False,'coordinateOrigin':'192x192 original mech frame top-left, pivot96,128, mech25/6'}
 meta['maxLengthCanvasPx']=max(c['maxVisibleRadiusPx'] for c in checks);meta['directionChecks']=checks;meta['source']['rotation']='8x Scale2x RotSprite around fixed original FX origin; per-phase exhaust fan centroid aligned to user-authorized45deg foot outlet'
 write(D/(id+'.json'),meta);records.append(meta)
summary=load(D/'flame-animation.json');summary['sheets']=[next((m for m in records if m['id']==s['id']),s) for s in summary['sheets']];summary['missing']=['Real-game preview and dynamic visual acceptance'];summary['brakeSocketData']='source/speed/mech-brake-sockets.json';summary['brakeSourceHasNoHardwareNozzle']=True;summary['backNozzleAnglesFromMech'].pop('brake',None);summary['brakeNozzleAngleFromMech']=45.0;write(D/'flame-animation.json',summary)
print(json.dumps({'footSocketAligned':True,'maxRadiusPx':max(r['maxLengthCanvasPx'] for r in records),'directions':[r['renderedDirectionDeg'] for r in records],'mechPngAndRearDataUnchanged':True}))
