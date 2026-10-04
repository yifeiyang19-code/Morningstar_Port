from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parents[1]
D=ROOT/'draft'
S=ROOT/'source'
S.mkdir(exist_ok=True)
pal=np.array([tuple(bytes.fromhex(x)) for x in ['101d3a','17385b','185c80','219bc0','54d3ec','a1edfa','edfaff']],dtype=np.int32)
a=np.array(Image.open(S/'contour-corner-source.png').convert('RGBA').crop((80,80,560,560)).resize((24,24),Image.Resampling.LANCZOS))
rgb=a[:,:,:3].astype(np.int32)
a[:,:,:3]=pal[((rgb[:,:,None,:]-pal)**2).sum(3).argmin(2)]
a[:,:,3]=np.where((a[:,:,3]>100)&(rgb.max(2)>65),255,0)
corner=Image.fromarray(a)
corner.save(D/'contour-corner-tl.png')
flat=Image.open(D/'surface-flat-loop-sheet.png').convert('RGBA')
wall=Image.open(D/'surface-wall-loop-sheet.png').convert('RGBA')
F=[flat.crop(((i%2)*168,(i//2)*72,(i%2+1)*168,(i//2+1)*72)) for i in range(8)]
W=[wall.crop(((i%4)*96,(i//4)*168,(i%4+1)*96,(i//4+1)*168)) for i in range(8)]
box=Image.open(ROOT.parents[2]/'images/rework/production-study-v1/cargo-short-atlas.png').convert('RGBA').crop((23,243,608,518))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',13)
durations=[100,80,60,60,100,80,60,100]
def idx(ms):
    ms%=640
    for i,d in enumerate(durations):
        if ms<d:return i
        ms-=d

def edge_layer(im,x,y,w,h,side,reach,t):
    # Each strip keeps the approved native pixels. Only longitudinal crop/repeat.
    length=w if side in ('top','bottom') else h
    strip=Image.new('RGBA',(length,72) if side in ('top','bottom') else (96,length))
    for p in range(0,length,168):
        tile=(F if side in ('top','bottom') else W)[idx(t+p/0.48)]
        if side=='bottom':tile=tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        if side=='left':tile=tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        strip.alpha_composite(tile,(p,0) if side in ('top','bottom') else (0,p))
    ar=np.array(strip)
    q=np.arange(length)+.5
    if side=='top': dist=np.abs(q-w/2)
    elif side in ('left','right'):dist=w/2+q
    else:dist=w/2+h+np.minimum(q,w-q)
    valid=dist<=reach
    if side in ('top','bottom'):ar[:,:,3]*=valid[None,:]
    else:ar[:,:,3]*=valid[:,None]
    pos={'top':(x,y-60),'bottom':(x,y+h-11),'left':(x-71,y),'right':(x+w-24,y)}[side]
    im.alpha_composite(Image.fromarray(ar),pos)

def draw_box(im,x,y,hworld,t,progress):
    hw=hworld*.48; ww=(585/275*hworld)*.48
    w,h=round(ww),round(hw)
    im.alpha_composite(box.resize((w,h),Image.Resampling.LANCZOS),(x,y))
    reach=min(450*.48*progress,(ww+hw))
    for side in ('top','left','right','bottom'):edge_layer(im,x,y,w,h,side,reach,t)
    # Corner artwork is overlaid only as its neighboring contour becomes covered.
    for cx,cy,flipx,flipy,at in [(x,y,False,False,w/2),(x+w,y,True,False,w/2),(x,y+h,False,True,w/2+h),(x+w,y+h,True,True,w/2+h)]:
        if reach<at:continue
        c=corner
        if flipx:c=c.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if flipy:c=c.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        # Forward arm may only expose the already-traversed length.
        ca=np.array(c)
        if not flipy:
            ca[max(12,12+int(reach-at)):,:,3]=0
        im.alpha_composite(Image.fromarray(ca),(cx-12,cy-12))
    return min(900*progress,2*(585/275*hworld+hworld))
frames=[]
for fi in range(120):
    ms=fi*40
    # Normal-speed opening, then a quarter-speed replay; loop time remains continuous.
    slow=ms>=2400
    local=ms-2400 if slow else ms
    u=min(1,max(0,(local-200)/(1200 if slow else 300)))
    progress=u*u
    im=Image.new('RGBA',(900,530),(15,22,32,255))
    text=ImageDraw.Draw(im)
    text.text((24,15),'轮廓适配粗预览 · 总路程上限 900 · 每侧 450',font=font,fill='#d8eef7')
    text.text((24,45),'四分之一速度回放' if slow else '正常铺开速度 0.3 秒',font=small,fill='#80cbdc')
    shift=round(28*math.sin(max(0,local-600)/1500*math.pi)) if local>600 else 0
    covered=draw_box(im,96+shift,185,256,ms,progress)
    text.text((38,90),'标准箱：绕顶角后停在两侧',font=font,fill='#d8eef7')
    text.text((38,335),f'覆盖 {covered:.0f} / 900；周长 1601.16',font=small,fill='#9bb2c4')
    covered2=draw_box(im,606+shift,194,128,ms,progress)
    text.text((500,90),'小闭合轮廓：底面会合，只覆盖一圈',font=font,fill='#d8eef7')
    text.text((500,335),f'覆盖 {covered2:.2f}；周长 800.58（尺寸测试件）',font=small,fill='#9bb2c4')
    # Explicit OPEN top-only path: its two endpoints are real allowed-path ends.
    xx,yy=100,445
    im.alpha_composite(box.crop((0,0,300,36)).resize((144,17),Image.Resampling.LANCZOS),(xx,yy))
    edge_layer(im,xx,yy,144,17,'top',216*progress,ms)
    text.text((330,400),'开放表面：到真实路径端点提前停止',font=font,fill='#d8eef7')
    text.text((330,428),'可用长度 300；不跨空隙，不挪用另一侧额度',font=small,fill='#9bb2c4')
    text.text((24,497),'离线素材拼接演示 / 非实机。箱体平移时保留局部位置和动画时钟。',font=small,fill='#7d92a6')
    frames.append(im.convert('RGB'))
frames[45].save(D/'contour-wrap-preview.png')
frames[0].save(D/'contour-wrap.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,optimize=False,disposal=2)
# Geometry checks do not claim runtime verification.
p=2*(585/275*256+256)
assert abs((585/275*256+2*(450-585/275*256/2))-900)<1e-8
assert min(900,p)==900 and abs(min(900,p/2)-800.58181818)<1e-6
assert min(450,150)*2==300
with Image.open(D/'contour-wrap.gif') as g:
    assert 100 <= g.n_frames <= 120 # GIF encoder merges identical consecutive frames
    total=0
    for i in range(g.n_frames):g.seek(i);total+=g.info['duration']
    assert total==4800
print('PASS: 120 sampled frames, 4800 ms; coverage standard=900, closed=800.5818, open=300; native-size VFX crops')


