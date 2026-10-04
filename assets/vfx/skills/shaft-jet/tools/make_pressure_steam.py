from pathlib import Path
import shutil
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
if (ROOT / 'manifest.json').exists():
    raise RuntimeError('Approved pressure telegraph is locked; submit a new preview task before regenerating art.')
GEN = Path('C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f/exec-17a28317-09be-4de6-9011-249973eb8485.png')
SMOKE = Path('C:/Morningstar_Port/assets/images/rework/full-port/steam-smoke.png')
SPARK = Path('C:/Morningstar_Port/assets/vfx/mech/blue/anchor-overhead-strike/friction-sparks.png')
PALETTE = [(41,65,77),(76,104,117),(123,160,168),(185,216,218),(226,243,239),(250,253,241),(244,215,152)]

def quantize_pixels(im, mode):
    out=Image.new('RGBA',im.size)
    values=[]
    for r,g,b,a in im.convert('RGBA').getdata():
        if a < (160 if mode=='front' else 32):
            values.append((0,0,0,0)); continue
        if mode.startswith('fragments'):
            # Preserve authored spark positions; alternate cool white / hot yellow-white.
            index=4 if mode=='fragments-cool' else 6
            alpha=128 if a<160 else 192
        else:
            index=min(range(6),key=lambda i:sum((PALETTE[i][j]-[r,g,b][j])**2 for j in range(3)))
            alpha=[64,64,128,128,192,192][index]
            if mode=='leak':alpha=min(alpha,128)
        values.append((*PALETTE[index],alpha))
    out.putdata(values)
    return out

def rotate_pixel(im, angle):
    # Pixel-preserving offline rotation: nearest upsample, rotate, nearest reduction.
    # No new lines/shapes are drawn; every nonzero pixel comes from the source sprite.
    big=im.resize((im.width*8,im.height*8),Image.Resampling.NEAREST)
    turned=big.rotate(angle,resample=Image.Resampling.NEAREST,expand=True)
    return turned.resize((round(turned.width/8),round(turned.height/8)),Image.Resampling.NEAREST)

def combine_native(canvas, sprite, x, y):
    canvas.alpha_composite(sprite,(x,y))

def sheet(frames,path):
    w,h=frames[0].size
    atlas=Image.new('RGBA',(w*len(frames),h))
    for n,im in enumerate(frames):atlas.alpha_composite(im,(w*n,0))
    atlas.save(path)
    colours={p[:3] for p in atlas.getdata() if p[3]}
    alphas=sorted({p[3] for p in atlas.getdata()})
    assert colours.issubset(set(PALETTE))
    assert set(alphas).issubset({0,64,128,192,255})
    assert all(f.getbbox() for f in frames)
    print(path.name, {'size':(w,h),'frames':len(frames),'alpha':alphas,'inkPixels':[sum(p[3]>0 for p in f.getdata()) for f in frames]})

for name in ('draft','source','palettes'):(ROOT/name).mkdir(parents=True,exist_ok=True)
for original, name in [(GEN,'pressure-steam-front-source.png'),(SMOKE,'pressure-steam-leak-reference.png'),(SPARK,'pressure-steam-fragments-reference.png')]:
    target=ROOT/'source'/name
    if not target.exists():shutil.copy2(original,target)

# Six equal generated cells share one crop and one scale: no per-frame recentering.
raw=Image.open(ROOT/'source/pressure-steam-front-source.png').convert('RGBA')
assert raw.size==(1536,1024)
source_frames=[raw.crop((512*(i%3),512*(i//3),512*(i%3+1),512*(i//3+1))) for i in range(6)]
boxes=[f.getchannel('A').point(lambda a:255 if a>=160 else 0).getbbox() for f in source_frames]
shared=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
sw,sh=shared[2]-shared[0],shared[3]-shared[1]
factor=min(62/sw,28/sh)
size=(round(sw*factor),round(sh*factor))
front=[]
for f in source_frames:
    sprite=quantize_pixels(f.crop(shared).resize(size,Image.Resampling.NEAREST),'front')
    frame=Image.new('RGBA',(96,36))
    combine_native(frame,sprite,48-size[0]//2,30-size[1])
    front.append(frame)
sheet(front,ROOT/'draft/pressure-steam-front.png')

# Thin leakage: complete purchased frames, uniformly reduced and rotated.
smoke=Image.open(ROOT/'source/pressure-steam-leak-reference.png').convert('RGBA')
leak=[]
for i in range(6):
    original=smoke.crop((48*i,0,48*(i+1),48))
    tiny=original.resize((18,18),Image.Resampling.NEAREST)
    left=quantize_pixels(rotate_pixel(tiny,55),'leak')
    right=ImageOps.mirror(left)
    frame=Image.new('RGBA',(144,48))
    combine_native(frame,left,24-left.width+4,36-left.height)
    combine_native(frame,right,116,36-right.height)
    assert not frame.crop((36,0,108,48)).getbbox()
    leak.append(frame)
sheet(leak,ROOT/'draft/pressure-steam-leak.png')

# Sparse moving fragments reuse three whole native authored friction-spark frames.
# Their positions translate upward between phases, while the source sprites are never painted.
sparks=Image.open(ROOT/'source/pressure-steam-fragments-reference.png').convert('RGBA')
fragments=[]
for i in range(6):
    frame=Image.new('RGBA',(48,96))
    for j in range(3):
        src=sparks.crop((24*((i+j*2)%8),0,24*((i+j*2)%8+1),24))
        src=src.transpose(Image.Transpose.ROTATE_90)
        src=quantize_pixels(src,'fragments-cool' if (i+j)%2 else 'fragments-warm')
        x=[2,21,10][j]
        y=(72-j*25-i*11)%96-12
        combine_native(frame,src,x,y)
    fragments.append(frame)
sheet(fragments,ROOT/'draft/pressure-steam-fragments.png')

palette=Image.new('RGB',(len(PALETTE),1)); palette.putdata(PALETTE); palette.save(ROOT/'palettes/steam.png')
print('sharedFrontCrop',shared,'nativeCloudSize',size)
