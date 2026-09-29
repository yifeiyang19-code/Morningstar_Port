from pathlib import Path
import json,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1]
pal=np.array(list(Image.open(R/'palettes/signal-purple.png').convert('RGB').get_flattened_data()),dtype=np.int32)
def snap(im,colors):
 a=np.array(im); rgb=a[:,:,:3].astype(np.int32)
 a[:,:,:3]=colors[((rgb[:,:,None,:]-colors)**2).sum(3).argmin(2)]
 return a
src=Image.open(R/'source/signal-flare-loop-source.png').convert('RGBA')
body=[]
for i in range(4):
 a=snap(src.crop((i*512,0,(i+1)*512,768)).resize((96,144),Image.Resampling.LANCZOS),pal)
 a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
 white=(a[:,:,0]>=240)&(a[:,:,1]>=220)&(a[:,:,3]>0)
 rows=white.sum(1); yy=int(np.median(np.where(rows==rows.max())[0]));xx=round(np.where(white[yy])[0].mean())
 f=Image.new('RGBA',(96,144)); f.paste(Image.fromarray(a),(48-xx,48-yy));body.append(f)
smoke=[]
src=Image.open(R/'source/signal-smoke-puff-source.png').convert('RGBA')
for i,level in enumerate([144,112,104,80,48,24]):
 cell=src.crop(((i%3)*512,(i//3)*512,(i%3+1)*512,(i//3+1)*512))
 a=np.array(cell);a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
 a=snap(Image.fromarray(a).resize((48,48),Image.Resampling.LANCZOS),pal[:5])
 a[:,:,3]=np.where(a[:,:,3]>=40,level,0)
 smoke.append(Image.fromarray(a))
items=[('signal-flare-loop',body,96,144,4,(48,48),[80]*4,True,'binary','body'),('signal-smoke-puff',smoke,48,48,3,(24,24),[100,140,180,220,260,300],False,'blended','smoke')]
m=json.loads((R/'manifest.json').read_text(encoding='utf-8-sig'))
for key,ff,w,h,cols,pivot,durations,loop,alpha,role in items:
 sheet=Image.new('RGBA',(w*cols,h*math.ceil(len(ff)/cols)))
 for i,f in enumerate(ff):sheet.paste(f,((i%cols)*w,(i//cols)*h))
 sheet.save(R/(key+'.png'))
 m['sheets']=[x for x in m['sheets'] if x['id']!=key]
 m['animations']=[x for x in m['animations'] if x['id']!=key]
 m['sheets'].append(dict(id=key,file=key+'.png',frameWidth=w,frameHeight=h,columns=cols,rows=math.ceil(len(ff)/cols),frameCount=len(ff),margin=0,spacing=0,scale={'numerator':25,'denominator':12},pivot={'x':pivot[0],'y':pivot[1]},mirrorX=False,alphaMode=alpha,blendMode='normal',layerRole=role,stretch='none',palette='palettes/signal-purple.png'))
 m['animations'].append(dict(id=key,sheet=key,frames=list(range(len(ff))),durationsMs=durations,loop=loop,holdLast=False,markers=[]))
 m['frameData'][key]=[]
 for i,f in enumerate(ff):
  assert f.getbbox(),(key,i)
  x,y,x1,y1=f.getbbox();assert 0<x<x1<w and 0<y<y1<h,(key,i,f.getbbox())
  m['frameData'][key].append(dict(frame=i,bounds={'x':x,'y':y,'width':x1-x,'height':y1-y},sockets={'core':{'x':48,'y':48}} if loop else {},contacts=[]))
 origin='source/'+key+'-source.png'
 m['sources']=[s for s in m['sources'] if s.get('origin')!=origin]
 m['sources'].append(dict(files=[key+'.png'],classification='modified',origin=origin,license='AI output based on approved project reference',reference='draft/signal-flare-trail-sheet.png; approved direction 88035ca',changes='Built-in imagegen reference edit into independent local animation; uniform offline resize, locked signal-purple palette, fixed core registration / graded particle opacity. No baked ascent path.'))
(R/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def stage(age):
 for i,d in enumerate([100,140,180,220,260,300]):
  if age<d:return i
  age-=d
 return None
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',13)
# Demonstration only: sample a path at uniform travel distances, not one baked trail.
emissions=[(300+500*math.sqrt(d/440),d) for d in range(36,441,36)]
frames=[]
for n in range(80):
 t=n*40
 im=Image.new('RGBA',(760,500),(15,22,32,255))
 for born,distance in emissions:
  age=t-born
  if age<0:continue
  si=stage(age)
  if si is None:continue
  x=175+round(7*math.sin(distance/28));y=410-distance
  f=smoke[si]
  if int(distance/36)%2:f=f.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
  im.alpha_composite(f,(x-24,y-24))
 if 300<=t<800:
  u=(t-300)/500;y=410-440*u*u
  im.alpha_composite(body[int((t-300)//80)%4],(175-48,round(y)-48))
 im.alpha_composite(body[int(t//80)%4],(448,116))
 si=stage(t%1400)
 if si is not None:im.alpha_composite(smoke[si].resize((144,144),Image.Resampling.NEAREST),(568,120))
 d=ImageDraw.Draw(im)
 d.text((24,18),'信号弹正式拆分 · 独立弹体与稀疏烟迹',font=font,fill='#dfd4ef')
 d.text((24,48),'沿用已通过的紫白亮核、短尾焰与断续灰紫烟',font=small,fill='#a89bb8')
 d.text((60,455),'按真实路径间隔采样的离线演示',font=small,fill='#a89bb8')
 d.text((433,96),'弹体 1:1',font=small,fill='#a89bb8')
 d.text((570,96),'烟段 3 倍细节',font=small,fill='#a89bb8')
 d.text((405,309),'弹体：4 帧循环 / 320ms',font=small,fill='#dfd4ef')
 d.text((405,339),'烟段：6 阶段 / 1200ms / 不循环',font=small,fill='#dfd4ef')
 d.text((405,382),'两张表各自定位；没有整条路线贴图',font=small,fill='#a89bb8')
 d.text((24,478),'素材检查预览，非实机；发射位置、路径与采样由核心提供。',font=small,fill='#79899d')
 frames.append(im.convert('RGB'))
frames[16].save(R/'draft/signal-separated-preview.png')
frames[0].save(R/'draft/signal-separated.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,disposal=2,optimize=False)
for ff in (body,smoke):
 assert len({f.tobytes() for f in ff})==len(ff)
 for f in ff:
  a=np.array(f);assert set(map(tuple,a[a[:,:,3]>0,:3]))<=set(map(tuple,pal))
assert all(set(np.unique(np.array(f)[:,:,3]))<={0,255} for f in body)
assert all(np.array(smoke[i])[:,:,3].sum()>np.array(smoke[i+1])[:,:,3].sum() for i in range(5))
with Image.open(R/'draft/signal-separated.gif') as g:
 duration=0
 for i in range(g.n_frames):g.seek(i);duration+=g.info['duration']
 assert duration==3200
print('PASS: 4 unique body frames; 6 unique smoke stages with decreasing alpha coverage; palette/bounds; GIF 3200ms.')

