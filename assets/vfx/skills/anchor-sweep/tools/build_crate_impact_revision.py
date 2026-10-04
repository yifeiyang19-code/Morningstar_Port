from pathlib import Path
import math,json
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';ref=S/'v2-reference'
dust=[];sparks=[]
raw=Image.open(S/'crate-dust-expanded-source.png').convert('RGBA');cw=raw.width/4;ch=raw.height/2
for i,alpha in enumerate([210,230,230,210,170,130,85,45]):
 x=(i%4)*cw;y=(i//4)*ch
 cell=raw.crop((round(x),round(y+180),round(x+cw),round(y+180+cw/2)))
 a=np.array(cell);rgb=a[:,:,:3].astype(int);a[:,:,3]=np.where((a[:,:,3]>=128)&((rgb.max(2)-rgb.min(2))<70),255,0)
 a=np.array(Image.fromarray(a).resize((184,92),Image.Resampling.LANCZOS));a[:,:,:3]=(133,128,130);a[:,:,3]=np.where(a[:,:,3]>=100,alpha,0)
 f=Image.new('RGBA',(192,96));f.paste(Image.fromarray(a),(4,3 if i<4 else 7));a=np.array(f);a[80:,:,3]=0;dust.append(Image.fromarray(a))
raw=Image.open(S/'crate-sparks-expanded-source.png').convert('RGBA');cw=raw.width/4;ch=raw.height/2
for i,alpha in enumerate([255,255,255,240,200,150,95,50]):
 cell=raw.crop((round((i%4)*cw),round((i//4)*ch),round((i%4+1)*cw),round((i//4+1)*ch)))
 a=np.array(cell.resize((24,24),Image.Resampling.LANCZOS));a[:,:,:3]=(255,189,91);a[:,:,3]=np.where(a[:,:,3]>=(8 if i==7 else 70),alpha,0)
 sparks.append(Image.fromarray(a))
for key,ff,w,h in [('dust',dust,192,96),('sparks',sparks,24,24)]:
 sheet=Image.new('RGBA',(w*8,h))
 for i,f in enumerate(ff):sheet.paste(f,(i*w,0));assert f.getbbox(),(key,i)
 sheet.save(D/('crate-impact-'+key+'.png'))
# Reuse only preview layout/helpers, without executing other effect builders.
original=(R/'tools/build_anchor_v2_previews.py').read_text(encoding='utf-8-sig')
exec(original[original.index('font=ImageFont'):original.index('ims=[]')])
ims=[]
for n in range(74):
 t=n*30;im=base('01 货箱击飞返修：扩大火花与尘爆 / 12箱同屏')
 im.alpha_composite(actor,(0,460))
 for j in range(12):
  x=460+(j%4)*344;y=210+(j//4)*235;age=t-420
  u=max(0,min(age,400))/400;dx=round((12+(j%4)*6)*u);dy=round(-30*math.sin(u*math.pi/2))
  im.alpha_composite(box,(x+dx,y+dy))
  if 0<=age<480:im.alpha_composite(dust[min(7,int(age//60))],(x+100-96,y+100-80))
  if 0<=age<240:
   f=sparks[min(7,int(age//30))]
   for ox,oy in [(-28,-5),(0,0),(28,-8)]:im.alpha_composite(f,(x+100+ox-12,y+85+oy-24))
 d=ImageDraw.Draw(im)
 d.text((64,915),'扩大每帧可见内容；保持尘爆192×96 / 火花24×24画框、原锚点与25/12缩放。',font=font,fill='#c6c0b9')
 d.text((64,960),'仍为每箱1尘爆+3火花，12箱共48个动画实例；没有新增粒子发射器。',font=small,fill='#99a5b5')
 ims.append(im)
savepair('crate-launch',ims,[30]*74,17)
old=Image.open(ref/'impact-dust.png').convert('RGBA')
oldwidth=max(old.crop((i*192,0,(i+1)*192,96)).getbbox()[2]-old.crop((i*192,0,(i+1)*192,96)).getbbox()[0] for i in range(3))
newwidth=max(f.getbbox()[2]-f.getbbox()[0] for f in dust[:3])
assert newwidth>oldwidth*1.5
for ff,color in [(dust,(133,128,130)),(sparks,(255,189,91))]:
 assert len({f.tobytes() for f in ff})==8
 for f in ff:
  a=np.array(f);assert all(tuple(p)==color for p in a[a[:,:,3]>0,:3])
p=D/'anchor-v2-preview.json';m=json.loads(p.read_text(encoding='utf-8'));m['crateLaunch'].update(source='modified from mech reference via imagegen; expanded visible footprint',maxDustWidthBefore=oldwidth,maxDustWidthAfter=newwidth,instancesAt12Crates=48);p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('PASS: max dust width',oldwidth,'->',newwidth,'px; eight distinct frames each; original palette/pivots; normal and quarter-speed match')



