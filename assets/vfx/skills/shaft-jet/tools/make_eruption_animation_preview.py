"""Formal-scale bitmap material recording; not a new runtime screenshot."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib,subprocess,io,math,struct
R=Path(__file__).resolve().parents[1];D=R/'draft'

_approval_manifest=Path(__file__).resolve().parents[1]/'manifest.json'
if any(v.get('id')=='eruption-root-grate' for v in __import__('json').loads(_approval_manifest.read_text(encoding='utf-8'))['sheets']):
    raise SystemExit('Approved eruption assets are locked. Create separate candidates instead of overwriting confirmed artwork/approval records.')

FF=Path(r'C:/Users/yifei/AppData/Local/ms-playwright/ffmpeg-1011/ffmpeg-win64.exe')
M=json.loads((D/'eruption-column-animation.json').read_text());BG=Image.open(D/'existing-scene-background.png').convert('RGBA')
CX,TOP,FLOOR,BOTTOM=1162,385,565,925
FPS=60;COUNT=168;LEAD=400;RISE=90;HOLD=1200;FADE=400
LOCK=json.loads((D/'steam-static-preview.json').read_text())['lockedStaticHashes']
PRESSURE=[R/'manifest.json',*R.glob('pressure-*.png'),*D.glob('pressure-*.png'),*D.glob('pressure-*.gif')]
PRESSURE_HASH={p:hashlib.sha256(p.read_bytes()).hexdigest() for p in PRESSURE}
def frames(file,w,h,n,cols=4):
 im=Image.open(R/file).convert('RGBA');return [im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h)) for i in range(n)]
head=frames(M['head']['file'],180,96,8);outer=frames(M['outer']['file'],120,384,8);core=frames(M['core']['file'],120,384,8)
outerfade=frames(M['outerFade']['file'],120,384,8);corefade=frames(M['coreFade']['file'],120,384,8)
READY=(D/'eruption-root-grate.png').exists() and (D/'eruption-floor-grate.png').exists()
if READY:
 rootgrate=frames('draft/eruption-root-grate.png',336,144,16);rootvapor=frames('draft/eruption-root-vapor-loop.png',336,144,8)
 floorgrate=frames('draft/eruption-floor-grate.png',336,144,8);floorvapor=frames('draft/eruption-floor-vapor-loop.png',336,144,8)
else:
 root=Image.open(D/'steam-root-static.png').convert('RGBA');cross=Image.open(D/'steam-floor-static.png').convert('RGBA')
 rootvapor=[root]*8;floorvapor=[cross]*8;rootgrate=[Image.new('RGBA',(336,144))]*16;floorgrate=[Image.new('RGBA',(336,144))]*8
A=np.array([0,32,64,96,128,160,192,224,240,255],dtype=np.int16)
def atten(im,k):
 a=np.array(im);a[:,:,3]=A[abs(a[:,:,3,None].astype(float)*k-A).argmin(2)];a[a[:,:,3]==0]=0;return Image.fromarray(a)
def clip(src,y,front):
 a=np.array(src);cut=max(0,min(src.height,front-y));a[:cut]=0;return Image.fromarray(a)
def material(age,only_art=False):
 art=Image.new('RGBA',BG.size)
 if age<0:
  if READY:
   art.alpha_composite(rootgrate[0],(CX-168,BOTTOM-120));art.alpha_composite(floorgrate[0],(CX-168,FLOOR-72))
  return art if only_art else Image.alpha_composite(BG,art).convert('RGB')
 fade_age=age-RISE-HOLD;ended=fade_age>=FADE
 progress=1-(1-min(1,age/RISE))**3;front=BOTTOM-round((BOTTOM-TOP)*progress)
 # Snapshot fixture mirrors the confirmed90ms curve. Actual core must read frontY.
 phase=int(age/70)%8;loop=int(age/80)%8
 fadeframe=min(7,max(0,int(fade_age/50)));fading=fade_age>=0
 pulse=[1,.45,.82,.36,.62,.24,.10,0][fadeframe] if fading else 1
 if not ended:
  hy=front-6;by=hy+60;hh=max(0,BOTTOM-by)
  if hh:
   tex_o=np.array(outerfade[fadeframe] if fading else outer[phase]);tex_c=np.array(corefade[fadeframe] if fading else core[phase])
   # Absolute Y UV, one continuous sample across every crossed floor; no chunk stack.
   row_y=np.arange(by,BOTTOM)-475
   oi=(row_y+int(410*age/1000))%384;ci=(row_y+int(1550*age/1000))%384
   o=tex_o[oi].copy();c=tex_c[ci].copy()
   for y,cap in [(0,0),(4,64),(8,128),(12,192),(16,240)]:
    o[y:min(hh,y+4),:,3]=np.minimum(o[y:min(hh,y+4),:,3],cap);c[y:min(hh,y+4),:,3]=np.minimum(c[y:min(hh,y+4),:,3],cap)
   art.alpha_composite(Image.fromarray(o),(CX-60,by));art.alpha_composite(Image.fromarray(c),(CX-60,by))
  h=head[phase] if not fading else atten(head[phase],pulse)
  art.alpha_composite(clip(h,hy,front),(CX-90,hy))
  rv=rootvapor[loop] if not fading else atten(rootvapor[loop],pulse)
  art.alpha_composite(clip(rv,BOTTOM-120,front),(CX-168,BOTTOM-120))
 crossing=RISE*(1-((FLOOR-TOP)/(BOTTOM-TOP))**(1/3))
 passed=front<=FLOOR
 if READY:
  rootframe=(min(7,int(np.searchsorted(np.cumsum([10,10,10,10,10,10,15,15]),age,side='right'))) if not fading else 8+min(7,max(0,int(fade_age/50)))) if not ended else 15
  art.alpha_composite(rootgrate[rootframe],(CX-168,BOTTOM-120))
  if not passed:floorframe=0
  elif ended:floorframe=7
  elif fade_age>=240:floorframe=4+min(3,int((fade_age-240)/40))
  else:floorframe=min(3,max(0,int((age-crossing)/20)))
  art.alpha_composite(floorgrate[floorframe],(CX-168,FLOOR-72))
 if passed and not ended:
  fv=floorvapor[loop] if not fading else atten(floorvapor[loop],pulse)
  art.alpha_composite(fv,(CX-168,FLOOR-72))
 return art if only_art else Image.alpha_composite(BG,art).convert('RGB')
def stills():
 age=RISE+320;im=material(age);im.save(D/'eruption-animation-preview.png')
 gray=np.round(np.array(im).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8);Image.fromarray(gray).save(D/'eruption-animation-gray.png')
 crops={'root':(CX-180,BOTTOM-135,CX+180,BOTTOM+33),'floor':(CX-180,FLOOR-84,CX+180,FLOOR+60),'middle':(CX-84,650,CX+84,798)}
 for name,box in crops.items():
  im.crop(box).resize(((box[2]-box[0])*3,(box[3]-box[1])*3),Image.Resampling.NEAREST).save(D/('eruption-closeup-'+name+'.png'))
 material(33).save(D/'eruption-animation-rising-preview.png')
 return crops

def ebml_items(buf,start=0,end=None):
 end=len(buf) if end is None else end
 def vint(pos,marker=False):
  first=buf[pos];n=next(n for n in range(1,9) if first&(1<<(8-n)))
  v=int.from_bytes(buf[pos:pos+n],'big');return (v if marker else v&((1<<(7*n))-1)),n
 pos=start
 containers={0x18538067,0x1549A966,0x1654AE6B,0xAE,0x1F43B675,0xA0}
 while pos<end:
  ident,ilen=vint(pos,True);length,slen=vint(pos+ilen);data=pos+ilen+slen
  stop=end if length==(1<<(7*slen))-1 else min(end,data+length)
  yield ident,pos,data,stop
  if ident in containers:yield from ebml_items(buf,data,stop)
  pos=stop

def fix_quarter_metadata(path,duration_ms):
 buf=bytearray(path.read_bytes())
 for ident,pos,data,stop in list(ebml_items(buf)):
  if ident==0x4489:
   assert stop-data==8;buf[data:stop]=struct.pack('>d',duration_ms)
  if ident==0x23E383:
   # Stream-copy retains the old17ms default frame duration. Timestamps already
   # define15fps. Replace optional default with a same-length EBML Void; keep
   # all seek offsets/codec packets and set the final sample hold via Duration.
   size=stop-pos;assert 2<=size<128;buf[pos:stop]=bytes([0xec,0x80|(size-2)])+bytes(size-2)
 path.write_bytes(buf)

def video_packets(path):
 buf=path.read_bytes();base=0;out=[];duration=None
 for ident,pos,data,stop in ebml_items(buf):
  if ident==0xE7:base=int.from_bytes(buf[data:stop],'big')
  elif ident==0x4489:duration=struct.unpack('>d',buf[data:stop])[0]
  elif ident in (0xa3,0xa1):
   n=next(n for n in range(1,9) if buf[data]&(1<<(8-n)));stamp=base+int.from_bytes(buf[data+n:data+n+2],'big',signed=True)
   out.append((stamp,hashlib.sha256(buf[data+n+3:stop]).hexdigest()))
 return out,duration

if __name__=='__main__':
 import sys
 crops=stills()
 if '--stills-only' not in sys.argv:
  assert READY,'Root/floor animation files required for delivery'
  out=D/'eruption-animation.webm'
  args=[str(FF),'-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',str(FPS),'-vcodec','mjpeg','-i','pipe:0','-c:v','libvpx','-b:v','24M','-crf','4','-qmin','4','-qmax','4','-g','999','-auto-alt-ref','0','-lag-in-frames','0','-cpu-used','4','-deadline','good','-threads','4',str(out)]
  proc=subprocess.Popen(args,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
  hashes=[]
  for i in range(COUNT):
   im=material(i*1000/FPS-LEAD);hashes.append(hashlib.sha256(im.tobytes()).hexdigest());b=io.BytesIO();im.save(b,format='JPEG',quality=100,subsampling=0);proc.stdin.write(b.getvalue())
  proc.stdin.close();error=proc.stderr.read().decode(errors='replace');assert proc.wait()==0,error
  slow=D/'eruption-animation-quarter-speed.webm'
  p=subprocess.run([str(FF),'-hide_banner','-loglevel','error','-y','-itsscale','4','-i',str(out),'-c:v','copy','-r',str(FPS//4),str(slow)],capture_output=True,text=True);assert p.returncode==0,p.stderr
  fix_quarter_metadata(slow,COUNT*1000/FPS*4)
  normal_packets,normal_duration=video_packets(out);slow_packets,slow_duration=video_packets(slow)
  assert len(normal_packets)==len(slow_packets)==COUNT
  assert all(a[1]==b[1] and a[0]*4==b[0] for a,b in zip(normal_packets,slow_packets))
  assert normal_duration*4==slow_duration==11200

  assert out.stat().st_size<50_000_000 and slow.stat().st_size<50_000_000
  record={'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'canvas':[1920,1080],'zoom':.48,'scale':{'numerator':25,'denominator':12},'fixture':{'centerX':CX,'topY':TOP,'sourceFloorY':BOTTOM,'floorCrossingY':FLOOR,'nominalColumnWidthCanvasPx':86},'timingMs':{'rise':RISE,'hold':HOLD,'fade':FADE,'inspectionLead':LEAD,'inspectionTail':COUNT*1000/FPS-LEAD-RISE-HOLD-FADE},'frameCount':COUNT,'durationMs':COUNT*1000/FPS,'quarterDurationMs':COUNT*1000/FPS*4,'normalFps':FPS,'quarterFps':FPS//4,'encoding':'VP8 high quality native1920x1080; quarter is stream copy with timestamps times4; PNG stills preserve exact native pixels','referenceFrameHashes':hashes,'closeupCrops':crops,'source':'Approved static artwork + reference-edited cap loop + pixel-part animation; unedited old real-game screenshot background. Material composite recording, not newly integrated gameplay.','particleEmitters':0,'corePackage':M,'missing':['User animation visual confirmation','Formal manifest packaging/core authorization','Formal-scene runtime integration/player-operation acceptance'],'files':{out.name:out.stat().st_size,slow.name:slow.stat().st_size},'checks':['Static image hashes locked','Approved pressure files/manifest unchanged','No engine or gameplay edits','Continuous UV each layer, no stacked texture blocks','Quarter stream-copy: identical encoded video packets']}
  for file,sha in LOCK.items():assert hashlib.sha256((R/file).read_bytes()).hexdigest()==sha,file
  for file,sha in PRESSURE_HASH.items():assert hashlib.sha256(file.read_bytes()).hexdigest()==sha,file
  (D/'eruption-animation-preview.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
  print(json.dumps({'ready':READY,'files':record['files'],'frames':COUNT,'normalMs':record['durationMs'],'quarterMs':record['quarterDurationMs']}))
