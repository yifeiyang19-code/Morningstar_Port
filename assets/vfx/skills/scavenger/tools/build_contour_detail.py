from pathlib import Path
import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
R=Path(__file__).resolve().parents[1]
PAL=np.array([tuple(bytes.fromhex(x)) for x in ['101d3a','17385b','185c80','219bc0','54d3ec','a1edfa','edfaff']],dtype=np.int32)
DUR=[100,80,60,60,100,80,60,100]
def index(t):
 t%=640
 for i,d in enumerate(DUR):
  if t<d:return i
  t-=d
def frames(path,w,h,cols):
 s=Image.open(path).convert('RGBA')
 return [s.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h)) for i in range(8)]
F=frames(R/'draft/surface-flat-loop-sheet.png',168,72,2)
W=frames(R/'draft/surface-wall-loop-sheet.png',96,168,4)
def quant(im):
 a=np.array(im.resize((24,24),Image.Resampling.LANCZOS)); rgb=np.minimum(255,a[:,:,:3].astype(np.float32)*1.55).astype(np.int32)
 a[:,:,:3]=PAL[((rgb[:,:,None,:]-PAL)**2).sum(3).argmin(2)]
 a[:,:,3]=np.where((a[:,:,3]>100)&(rgb.max(2)>65),255,0)
 return Image.fromarray(a)
cs=Image.open(R/'source/contour-corner-loop-source.png').convert('RGBA')
es=Image.open(R/'source/contour-endcap-loop-source.png').convert('RGBA')
C=[]; E=[]
for i in range(8):
 # Measured fixed junctions in generated source, then uniform 18:1 reduction.
 x=[180,625,1070,1515][i%4]; y=202 if i<4 else 610
 c=quant(cs.crop((x-216,y-216,x+216,y+216)))
 # Source-pixel ports exactly match the approved repeat strips, at every phase.
 c.paste(F[0].crop((0,48,2,72)),(22,0))
 c.paste(W[0].transpose(Image.Transpose.FLIP_LEFT_RIGHT).crop((59,0,83,2)),(0,22))
 C.append(c)
 x=[222,665,1109,1552][i%4]; y=225 if i<4 else 669
 e=quant(es.crop((x-216,y-216,x+216,y+216)))
 a=np.array(e); a[:,12:,3]=0; e=Image.fromarray(a)
 e.paste(F[0].crop((166,48,168,72)),(0,0))
 E.append(e)
variants={}
for suffix,trans in [('tl',None),('tr',Image.Transpose.FLIP_LEFT_RIGHT),('bl',Image.Transpose.FLIP_TOP_BOTTOM),('br',Image.Transpose.ROTATE_180)]:
 variants['surface-corner-'+suffix+'-loop']=[c.transpose(trans) if trans is not None else c.copy() for c in C]
for suffix,trans in [('right',None),('left',Image.Transpose.FLIP_LEFT_RIGHT),('down',Image.Transpose.ROTATE_270),('up',Image.Transpose.ROTATE_90)]:
 out=[e.transpose(trans) if trans is not None else e.copy() for e in E]
 if suffix=='down':
  for e in out:e.paste(W[0].crop((12,166,36,168)),(0,0))
 if suffix=='up':
  for e in out:e.paste(W[0].crop((12,0,36,2)),(0,22))
 variants['surface-endcap-'+suffix+'-loop']=out
m=json.loads((R/'manifest.json').read_text(encoding='utf-8-sig'))
for key,ff in variants.items():
 s=Image.new('RGBA',(96,48))
 for i,f in enumerate(ff):s.paste(f,((i%4)*24,(i//4)*24))
 s.save(R/(key+'.png'))
 m['sheets']=[v for v in m['sheets'] if v['id']!=key]
 m['animations']=[v for v in m['animations'] if v['id']!=key]
 m['sheets'].append(dict(id=key,file=key+'.png',frameWidth=24,frameHeight=24,columns=4,rows=2,frameCount=8,margin=0,spacing=0,scale=dict(numerator=25,denominator=12),pivot=dict(x=12,y=12),mirrorX=False,alphaMode='binary',blendMode='normal',layerRole='body',stretch='none',palette='palettes/effect.png'))
 m['animations'].append(dict(id=key,sheet=key,frames=list(range(8)),durationsMs=DUR,loop=True,holdLast=False,markers=[]))
 m['frameData'][key]=[]
 for i,f in enumerate(ff):
  x0,y0,x1,y1=f.getbbox(); m['frameData'][key].append(dict(frame=i,bounds=dict(x=x0,y=y0,width=x1-x0,height=y1-y0),sockets={},contacts=[]))
  a=np.array(f); assert set(np.unique(a[:,:,3]))<={0,255}
  assert all(tuple(c) in {tuple(v) for v in PAL} for c in a[a[:,:,3]>0,:3])
for kind in ('corner','endcap'):
 origin='source/contour-'+kind+'-loop-source.png'
 m['sources']=[v for v in m['sources'] if v.get('origin')!=origin]
 m['sources'].append(dict(files=[k+'.png' for k in variants if kind in k],classification='modified',origin=origin,license='AI output based on existing project references',changes='Built-in imagegen reference editing; measured anchors, uniform offline downsample, seven-color quantization, binary alpha, approved source-pixel seam ports; offline lossless flips and quarter-turns.',reference='source/contour-corner-source.png; draft/surface-flat-loop-sheet.png; draft/surface-wall-loop-sheet.png'))
(R/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Pixel-port and bounds validation, including phase-independent connections.
for c in C:
 assert c.crop((22,0,24,24)).tobytes()==F[0].crop((0,48,2,72)).tobytes()
 assert c.crop((0,22,24,24)).tobytes()==W[0].transpose(Image.Transpose.FLIP_LEFT_RIGHT).crop((59,0,83,2)).tobytes()
for e in E:
 assert e.crop((12,0,24,24)).getbbox() is None
 assert e.crop((0,0,2,24)).tobytes()==F[0].crop((166,48,168,72)).tobytes()
box=Image.open(R.parents[2]/'images/rework/production-study-v1/cargo-short-atlas.png').convert('RGBA').crop((23,243,608,518))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',13)
def at(im,key,t,x,y,flip=False):
 f=variants[key][index(t)]
 if flip:f=f.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 im.alpha_composite(f,(round(x)-12,round(y)-12))
def boxview(im,x,y,hw,t):
 w=round(585/275*hw*.48); h=round(hw*.48); full=2*(585/275*hw+hw)<900
 im.alpha_composite(box.resize((w,h),Image.Resampling.LANCZOS),(x,y))
 for side in ('top','left','right','bottom'):
  if side=='bottom' and not full:continue
  horiz=side in ('top','bottom'); length=w if horiz else h
  end=length if full or horiz else round(216-w/2)
  strip=Image.new('RGBA',(length,72) if horiz else (96,length))
  for p in range(0,length,168):
   tile=(F if horiz else W)[index(t+p/.48)]
   if side=='bottom':tile=tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
   if side=='left':tile=tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
   strip.alpha_composite(tile,(p,0) if horiz else (0,p))
  # Connectors replace the last 12 px instead of piling two bright spines.
  if horiz:
   strip=strip.crop((12,0,length-12,72)); pos=(x+12,y-60 if side=='top' else y+h-11)
  else:
   strip=strip.crop((0,12,96,end-12)); pos=(x-71 if side=='left' else x+w-24,y+12)
  im.alpha_composite(strip,pos)
  if not full and not horiz:at(im,'surface-endcap-down-loop',t,x if side=='left' else x+w,y+end,side=='left')
 for suffix,cx,cy in [('tl',x,y),('tr',x+w,y),('bl',x,y+h),('br',x+w,y+h)]:
  if suffix in ('bl','br') and not full:continue
  at(im,'surface-corner-'+suffix+'-loop',t,cx,cy)
imgs=[]
for n in range(80):
 t=n*40; im=Image.new('RGBA',(900,520),(15,22,32,255)); d=ImageDraw.Draw(im)
 d.text((24,18),'转角连接件与端帽 · 8 帧循环精修',font=font,fill='#d8eef7')
 d.text((24,48),'上方为实际画布像素尺寸；下方 6 倍放大检查。离线拼接，非实机。',font=small,fill='#8eb9c9')
 boxview(im,110+round(12*math.sin(t/1000)),150,256,t)
 boxview(im,615+round(12*math.sin(t/1000)),155,128,t)
 d.text((85,300),'900 到此收口，端帽不向前越界',font=small,fill='#9bb2c4')
 d.text((568,250),'闭环没有端帽，保留连续电面',font=small,fill='#9bb2c4')
 for j,key in enumerate(['surface-corner-tl-loop','surface-corner-br-loop','surface-endcap-right-loop','surface-endcap-down-loop']):
  f=variants[key][index(t)].resize((144,144),Image.Resampling.NEAREST)
  im.alpha_composite(f,(35+j*220,350))
  d.text((35+j*220,328),['左上转角','右下转角','水平收口','竖直收口'][j],font=small,fill='#d8eef7')
 imgs.append(im.convert('RGB'))
imgs[6].save(R/'draft/contour-detail-preview.png')
imgs[0].save(R/'draft/contour-detail.gif',save_all=True,append_images=imgs[1:],duration=40,loop=0,optimize=False,disposal=2)
with Image.open(R/'draft/contour-detail.gif') as g:
 total=0
 for i in range(g.n_frames):g.seek(i);total+=g.info['duration']
 assert total==3200
print('PASS: 8 sheets / 64 frames; hard alpha and seven colors; fixed seam ports; endcap excludes forward half; GIF 3200ms.')

