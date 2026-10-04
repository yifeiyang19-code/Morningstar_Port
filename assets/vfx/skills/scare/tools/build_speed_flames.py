"""Prepare reference-edited animated bitmaps; no procedural art shapes."""
from pathlib import Path
from PIL import Image
import numpy as np,json,math,hashlib,shutil
R=Path(__file__).resolve().parents[1];D=R/'draft/speed-v2';S=R/'source/speed'
D.mkdir(parents=True,exist_ok=True);S.mkdir(parents=True,exist_ok=True)
raws={'dash':'C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-abd4c57b-e15d-4d21-a826-29bf9956cad2.png','brake':'C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-842f74d3-25e2-4c87-aff5-b09a10235f7a.png','ring':'C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-9cb1eeda-f215-4d6d-ba77-6cb5f31bfa1c.png'}
for kind,path in raws.items():
 dst=S/('startup-ring-source.png' if kind=='ring' else 'thruster-'+kind+'-source.png')
 if not dst.exists():shutil.copyfile(path,dst)
raws={k:S/('startup-ring-source.png' if k=='ring' else 'thruster-'+k+'-source.png') for k in raws}
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
write=lambda p,v:p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
BLUE=np.array([(19,34,74),(34,65,136),(51,104,220),(61,171,234),(125,249,255),(217,250,255),(255,255,245)],np.uint8)
PURPLE=np.array([(75,37,110),(120,53,182),(120,53,182),(177,105,238),(214,181,255),(255,244,255),(255,244,255)],np.uint8)
GREEN=np.array([(31,73,40),(45,125,62),(45,125,62),(82,188,99),(165,240,164),(244,255,238),(244,255,238)],np.uint8)
BANKS={'blue':BLUE,'purple':PURPLE,'green':GREEN};ALPHAS=np.array([0,64,128,192,240,255],np.int16)
# Angles from the mech agent's source/thruster-sockets.json, dash pose.
ANGLES={'blue':134.63353933657,'purple':186.,'green':134.660,'brake':30.}
def quant(im,color='blue'):
 a=np.array(im.convert('RGBA'));u,inv=np.unique(a[:,:,:3].reshape(-1,3),axis=0,return_inverse=True)
 dist=((u[:,None,:].astype(np.int32)-BLUE[None,:,:].astype(np.int32))**2).sum(2)
 a[:,:,:3]=BANKS[color][dist.argmin(1)][inv].reshape(a.shape[:2]+(3,))
 a[:,:,3]=ALPHAS[np.abs(a[:,:,3,None].astype(np.int16)-ALPHAS).argmin(2)];a[a[:,:,3]==0]=0
 return Image.fromarray(a)
def cells(kind,count,cols,rows):
 im=Image.open(raws[kind]).convert('RGBA');out=[]
 for i in range(count):
  box=(round(i%cols*im.width/cols),round(i//cols*im.height/rows),round((i%cols+1)*im.width/cols),round((i//cols+1)*im.height/rows))
  a=np.array(im.crop(box));a[a[:,:,3]<64]=0;cell=Image.fromarray(a);b=cell.getbbox();assert b
  # Locate the attached hot origin, not frame-dependent overall bounds.
  strength=(a[:,:,:3].min(2)).astype(float);strength[a[:,:,3]<192]=0
  xlim=(b[2]-12,b[2]) if kind=='dash' else (b[0],b[0]+max(24,(b[2]-b[0])//5))
  region=strength[:,xlim[0]:xlim[1]];yy,xx=np.unravel_index(region.argmax(),region.shape)
  origin=[float(xx+xlim[0]),float(yy)]
  if kind=='ring':origin=[cell.width/2,cell.height/2]
  out.append((cell,origin,box))
 return out

def scale2x(im):
 a=np.array(im);H,W=a.shape[:2];B=np.vstack([a[:1],a[:-1]]);Hh=np.vstack([a[1:],a[-1:]]);Dd=np.hstack([a[:,:1],a[:,:-1]]);F=np.hstack([a[:,1:],a[:,-1:]])
 eq=lambda x,y:(x==y).all(2)
 cond=(~eq(B,Hh))&(~eq(Dd,F))
 e=[np.where((cond&eq(Dd,B))[:,:,None],Dd,a),np.where((cond&eq(B,F))[:,:,None],F,a),np.where((cond&eq(Dd,Hh))[:,:,None],Dd,a),np.where((cond&eq(Hh,F))[:,:,None],F,a)]
 o=np.zeros((H*2,W*2,4),np.uint8);o[::2,::2]=e[0];o[::2,1::2]=e[1];o[1::2,::2]=e[2];o[1::2,1::2]=e[3]
 return Image.fromarray(o)
def rotate_at(im,origin,angle,canvas=(384,384),pivot=(348,60)):
 # Origin placed in a roomy temporary canvas before three Scale2x passes.
 big=Image.new('RGBA',(960,960));center=(480,480);big.alpha_composite(im,(round(center[0]-origin[0]),round(center[1]-origin[1])))
 for _ in range(3):big=scale2x(big)
 big=big.rotate(-(angle-180),resample=Image.Resampling.NEAREST,center=(3840,3840))
 big=big.resize((960,960),Image.Resampling.NEAREST)
 return big.crop((480-pivot[0],480-pivot[1],480-pivot[0]+canvas[0],480-pivot[1]+canvas[1]))
entries=[]
def save(id,frames,pivot,cols,durations,color,kind,angle=None,extra=None):
 w,h=frames[0].size;rows=math.ceil(len(frames)/cols);sheet=Image.new('RGBA',(w*cols,h*rows));fd=[]
 for i,frame in enumerate(frames):
  assert frame.size==(w,h);sheet.alpha_composite(frame,(i%cols*w,i//cols*h));b=frame.getbbox();assert b
  fd.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{'outlet':{'x':pivot[0],'y':pivot[1]}},'contacts':[]})
 assert max(sheet.size)<=2048;sheet.save(D/(id+'.png'))
 palette='palettes/blue-energy.png' if color=='blue' else 'palettes/speed-'+color+'.png'
 if color!='blue':
  bank=np.unique(BANKS[color],axis=0);Image.fromarray(bank.reshape(1,-1,3)).save(R/palette)
 record={'id':id,'file':id+'.png','frameWidth':w,'frameHeight':h,'columns':cols,'rows':rows,'frameCount':len(frames),'pivot':{'x':pivot[0],'y':pivot[1]},'scale':{'numerator':25,'denominator':12},'mirrorX':True,'alphaMode':'blended','blendMode':'normal','stretch':'none','palette':palette,'frameData':fd,'durationsMs':durations,'loop':kind=='dash','holdLast':False,'status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'directionApprovalOnly':True,'source':{'file':str(raws[kind].relative_to(R)).replace('\\','/'),'sha256':sha(raws[kind]),'classification':'new' if color=='blue' else 'modified','tool':'builtin-imagegen-reference-edit','reference':'draft/propulsion/startup-ring.png' if kind=='ring' else 'draft/propulsion/thruster-'+kind+'.png','process':'Shared uniform offline scale; source-socket anchor; limited palette/discrete alpha;8x Scale2x rotation for pre-rendered back nozzle angle, never runtime axis stretch'},'renderedDirectionDeg':angle,'runtimeEmitters':0}
 if extra:record.update(extra)
 write(D/(id+'.json'),record);entries.append(record)

dash=cells('dash',8,4,2);long_factor=340/max(cell.getbbox()[2]-cell.getbbox()[0] for cell,_,_ in dash)
for color in BANKS:
 frames=[]
 for cell,origin,box in dash:
  reduced=cell.resize((round(cell.width*long_factor),round(cell.height*long_factor)),Image.Resampling.NEAREST);anchor=[round(v*long_factor) for v in origin]
  frames.append(quant(rotate_at(quant(reduced),anchor,ANGLES[color]),color))
 save('thruster-dash-'+color,frames,[348,60],4,[45]*8,color,'dash',ANGLES[color],{'attachment':'mech thruster-main dash socket; coordinates supplied separately by mech, never use shoulder origin','uniformFactor':long_factor})

brake=cells('brake',8,4,2)
maxrad=max(math.hypot(x-origin[0],y-origin[1]) for cell,origin,_ in brake for x,y in [(cell.getbbox()[0],cell.getbbox()[1]),(cell.getbbox()[2],cell.getbbox()[3])])
brake_factor=60/maxrad
for color in BANKS:
 frames=[]
 for cell,origin,_ in brake:
  reduced=cell.resize((round(cell.width*brake_factor),round(cell.height*brake_factor)),Image.Resampling.NEAREST);anchor=[round(v*brake_factor) for v in origin];out=Image.new('RGBA',(96,96));out.alpha_composite(reduced,(12-anchor[0],24-anchor[1]));frames.append(quant(out,color))
 save('thruster-brake-'+color,frames,[12,24],4,[25]*8,color,'brake',30,{'maxLengthCanvasPx':62,'attachment':'Leg/foot braking socket REQUIRED from mech; existing back port is invalid for this forward-down jet','finalSocketPending':True,'uniformFactor':brake_factor})

ring=cells('ring',6,3,2);k=176/max(max(c.getbbox()[2]-c.getbbox()[0],c.getbbox()[3]-c.getbbox()[1]) for c,_,_ in ring)
for color in BANKS:
 frames=[]
 for cell,origin,_ in ring:
  reduced=cell.resize((round(cell.width*k),round(cell.height*k)),Image.Resampling.NEAREST);out=Image.new('RGBA',(192,192));out.alpha_composite(reduced,(96-round(origin[0]*k),96-round(origin[1]*k)));frames.append(quant(out,color))
 save('startup-ring-'+color,frames,[96,96],3,[25]*6,color,'ring',None,{'attachment':'Stay at dash departure point, not moving with actor; normal transient150ms','uniformFactor':k})
write(D/'flame-animation.json',{'date':'2026-10-03','status':'implemented-awaiting-review','authorization':'Direction approved; revised animations pending visual review','sheets':entries,'new':3,'modified':6,'particleEmitters':0,'backNozzleAnglesFromMech':ANGLES,'missing':['Final leg/foot braking socket and actual-game recording','Dynamic visual acceptance']})
print(json.dumps({'sheets':len(entries),'frames':sum(e['frameCount'] for e in entries),'fixedNativeScaling':True,'brakeMaxLengthCanvasPx':62,'legSocketPending':True}))
