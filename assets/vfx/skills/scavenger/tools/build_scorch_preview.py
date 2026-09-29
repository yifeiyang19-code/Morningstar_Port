from pathlib import Path
import json
import numpy as np
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1]
D=R/'draft'
colors=['121820','1b2530','26313c','394653','53606a','74808a']
pal=np.array([tuple(bytes.fromhex(x)) for x in colors],dtype=np.int32)
src=Image.open(R/'source/lightning-scorch-source.png').convert('RGBA')
a=np.array(src);a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
src=Image.fromarray(a);src=src.crop(src.getbbox());src.thumbnail((144,36),Image.Resampling.LANCZOS)
a=np.array(src);rgb=a[:,:,:3].astype(np.int32)
a[:,:,:3]=pal[((rgb[:,:,None,:]-pal)**2).sum(3).argmin(2)]
a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
# Register the widest upper horizontal part to the receiving surface.
row=int((a[:max(1,len(a)//2),:,3]>0).sum(1).argmax())
mark=Image.new('RGBA',(144,48));mark.paste(Image.fromarray(a),((144-src.width)//2,12-row))
a=np.array(mark); a[:12,:,3]=0; mark=Image.fromarray(a) # Clip ash above the receiving surface.
mark.save(D/'lightning-scorch.png')
palette=Image.new('RGB',(6,1));palette.putdata([tuple(v) for v in pal]);palette.save(R/'palettes/scorch.png')
atlas=Image.open(R.parents[2]/'images/rework/production-study-v1/cargo-short-atlas.png').convert('RGBA')
boxes=[atlas.crop((23,243,608,518)),atlas.crop((647,243,1232,518))]
boxes=[b.resize((262,123),Image.Resampling.LANCZOS) for b in boxes]
light=Image.open(D/'main-lightning-sheet.png').convert('RGBA')
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',13)
def opacity(im,v):
 out=im.copy();out.putalpha(out.getchannel('A').point(lambda x:round(x*v)));return out
frames=[]
for n in range(100):
 t=n*40
 fade=1 if t<2500 else max(0,1-(t-2500)/1000)
 phase='落雷余光' if t<400 else ('冷却焦痕' if t<2500 else ('渐隐' if t<3500 else '表面恢复'))
 im=Image.new('RGBA',(800,550),(15,22,32,255))
 for j,x in enumerate((66,472)):
  im.alpha_composite(boxes[j],(x,185))
  if t>=160:im.alpha_composite(opacity(mark,fade),(x+131-72,191-12))
  if 160<=t<400:
   i=min(7,2+(t-160)//40)
   f=light.crop(((i%4)*384,(i//4)*576,(i%4+1)*384,(i//4+1)*576))
   # Existing bolt raster is cropped by the preview viewport; it is never rescaled.
   im.alpha_composite(opacity(f,.8),(x+131-192,191-552))
 detail=im.crop((125,177,269,225)).resize((432,144),Image.Resampling.NEAREST)
 im.alpha_composite(detail,(24,377))
 draw=ImageDraw.Draw(im)
 draw.text((24,18),'雷击焦痕 · 方向粗预览',font=font,fill='#d8eef7')
 draw.text((24,49),'同一焦痕贴在两种现有金属材质上，画布像素 1:1',font=small,fill='#9bb2c4')
 draw.text((66,325),'蓝色金属',font=small,fill='#9bb2c4')
 draw.text((472,325),'红色金属',font=small,fill='#9bb2c4')
 draw.text((24,351),'3 倍像素细节',font=small,fill='#9bb2c4')
 draw.text((485,390),phase,font=font,fill='#d8eef7')
 draw.text((485,425),'单张灼痕 + 渐隐',font=small,fill='#9bb2c4')
 draw.text((485,451),'局部残留，不覆盖整个电面',font=small,fill='#9bb2c4')
 draw.text((24,527),'离线素材演示 / 非实机；4 秒压缩预览不代表正式存留时长。',font=small,fill='#7d92a6')
 frames.append(im.convert('RGB'))
frames[30].save(D/'lightning-scorch-preview.png')
frames[0].save(D/'lightning-scorch.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,optimize=False,disposal=2)
m=json.loads((R/'manifest.json').read_text(encoding='utf-8-sig'))
formal=(R/'lightning-scorch.png').exists()
k='lightning-scorch' if formal else 'lightning-scorch-draft'
asset='lightning-scorch.png' if formal else 'draft/lightning-scorch.png'
m['sheets']=[s for s in m['sheets'] if s['id']!=k]
m['sheets'].append(dict(id=k,file=asset,frameWidth=144,frameHeight=48,columns=1,rows=1,frameCount=1,margin=0,spacing=0,scale=dict(numerator=25,denominator=12),pivot=dict(x=72,y=12),mirrorX=False,alphaMode='binary',blendMode='normal',layerRole='decal',stretch='none',palette='palettes/scorch.png'))
m['animations']=[s for s in m['animations'] if s['id']!=k]
m['animations'].append(dict(id=k,sheet=k,frames=[0],durationsMs=[100],loop=False,holdLast=True,markers=[]))
x,y,x1,y1=mark.getbbox();m['frameData'][k]=[dict(frame=0,bounds=dict(x=x,y=y,width=x1-x,height=y1-y),sockets={},contacts=[])]
m['sources']=[s for s in m['sources'] if s.get('origin')!='source/lightning-scorch-source.png']
m['sources'].append(dict(files=[asset],classification='modified',origin='source/lightning-scorch-source.png',license='AI output based on existing project references',changes='Built-in imagegen reference edit; uniform offline downsample, six cold charcoal colors, hard alpha and surface registration; formal asset preserves approved draft pixels.',reference='draft/main-lightning-sheet.png; assets/images/rework/production-study-v1/cargo-short-atlas.png'))
(R/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
a=np.array(mark);assert set(np.unique(a[:,:,3]))<={0,255};assert mark.getbbox()
assert set(map(tuple,a[a[:,:,3]>0,:3]))<=set(map(tuple,pal))
with Image.open(D/'lightning-scorch.gif') as gif:
 total=0
 for i in range(gif.n_frames):gif.seek(i);total+=gif.info['duration']
 assert total==4000
print('PASS: 144x48 RGBA; six colors; binary alpha; GIF decodes, 4000ms; pivot(72,12).')

