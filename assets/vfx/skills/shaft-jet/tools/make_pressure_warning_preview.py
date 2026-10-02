from pathlib import Path
import json, math, shutil
import numpy as np
from PIL import Image, ImageOps, ImageChops

ROOT=Path(__file__).resolve().parents[1]
if (ROOT / 'manifest.json').exists():
    raise RuntimeError('Approved pressure telegraph is locked; submit a new preview task before regenerating art.')
D=ROOT/'draft'; S=ROOT/'source'
# Bitmap reference edits, native crops, exact repeated pixels and compositing only.
# Art shapes are never drawn by this tool.
HOT=Path('C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-2768d5ab-74b8-4fe6-b84a-ebae76b7a2fc.png')
WAVE=Path('C:/Users/yifei/.codex/generated_images/01a0ee8e-57d9-7e71-82bf-cc1a779318bb/exec-b204bc21-072c-41db-82b4-e35396d26bab.png')
for src,name in [(HOT,'pressure-base-hot-generated.png'),(WAVE,'pressure-base-ripple-generated.png')]:
    shutil.copy2(src,S/name)
HEAT=np.array([(255,244,224),(255,220,137),(255,180,74),(255,121,46),(255,76,32),(230,60,26)],dtype=np.uint8)
Image.fromarray(HEAT.reshape(1,-1,3)).save(ROOT/'palettes/pressure-heat.png')
WEST=np.array(Image.open(ROOT/'palettes/west.png').convert('RGB')).reshape(-1,3)
DANGER=np.array(Image.open(ROOT/'palettes/warning.png').convert('RGB')).reshape(-1,3)
STEAM=np.array(Image.open(ROOT/'palettes/steam.png').convert('RGB')).reshape(-1,3)

def snap(im,palette,binary=False):
    a=np.array(im.convert('RGBA'))
    rgb=a[:,:,:3].astype(np.int32)
    dist=((rgb[:,:,None,:]-palette.astype(np.int32)[None,None,:,:])**2).sum(-1)
    a[:,:,:3]=palette[np.argmin(dist,axis=-1)]
    if binary: a[:,:,3]=np.where(a[:,:,3]>=128,255,0)
    else: a[:,:,3]=np.where(a[:,:,3]<48,0,np.where(a[:,:,3]<144,64,192))
    a[a[:,:,3]==0,:3]=0
    return Image.fromarray(a)

def opacity(im,k):
    im=im.copy(); im.putalpha(im.getchannel('A').point(lambda a:round(a*k))); return im

def tint(im,palette):
    out=snap(im,palette); out.putalpha(im.getchannel('A')); return out

def atlas(frames,path):
    w,h=frames[0].size; out=Image.new('RGBA',(w*len(frames),h))
    for i,f in enumerate(frames):out.alpha_composite(f,(i*w,0))
    out.save(path)

cold=Image.open(D/'warning-source.png').convert('RGBA')
raw=Image.open(HOT).convert('RGBA'); mask=raw.getchannel('A').point(lambda a:255 if a>=128 else 0)
small=ImageOps.contain(raw.crop(mask.getbbox()),(92,20),Image.Resampling.LANCZOS)
hot=Image.new('RGBA',(96,24)); hot.alpha_composite(snap(small,np.concatenate([WEST,HEAT]),True),((96-small.width)//2,(24-small.height)//2))
# Light only occupies the authored grate slots/rim, not the whole column.
heat=np.array(hot); rgb=heat[:,:,:3].astype(np.int32)
warm=(rgb[:,:,0]>150)&(rgb[:,:,0]>rgb[:,:,2]+20)&(rgb[:,:,1]>75)
heat[:,:,3]=np.where(warm,255,0); heat[~warm,:3]=0
hotlight=Image.fromarray(heat)
base_frames=[]
for pal in [HEAT[3:],HEAT[2:4],HEAT[1:3],HEAT[:2]]:
    f=cold.copy(); light=snap(hotlight,pal,True); f.alpha_composite(light); base_frames.append(f)
atlas(base_frames,D/'pressure-base-grate.png')

wave=Image.open(WAVE).convert('RGBA'); cw,ch=wave.width//3,wave.height//2
ripple_frames=[]
# Shared cell crop and common uniform scale preserve expansion and fixed centres.
for i in range(6):
    cell=wave.crop(((i%3)*cw,(i//3)*ch+72,(i%3+1)*cw,(i//3)*ch+304))
    cell=cell.resize((140,round(232*140/cw)),Image.Resampling.LANCZOS)
    a=np.array(snap(cell,HEAT)); lum=a[:,:,:3].astype(np.float32)@np.array([.2126,.7152,.0722])
    a[:,:,3]=np.where(lum>214,a[:,:,3],np.where(lum>130,np.minimum(a[:,:,3],64),0))
    a[a[:,:,3]==0,:3]=0
    f=Image.new('RGBA',(144,48)); f.alpha_composite(Image.fromarray(a),(2,(48-cell.height)//2)); ripple_frames.append(f)
atlas(ripple_frames,D/'pressure-base-ripple.png')

# Bright horizontal pressure front comes from the existing authored rim bitmap.
line=Image.open(D/'warning-cap.png').convert('RGBA').crop((0,2,96,4))
line=snap(line,HEAT[:1],True); line.save(D/'pressure-front-line.png')

def frames(name,w,h,count):
    im=Image.open(D/name).convert('RGBA'); assert im.size==(w*count,h)
    return [im.crop((i*w,0,(i+1)*w,h)) for i in range(count)]
edge=Image.open(D/'pressure-graphic-edge-left.png').convert('RGBA')
dash=Image.open(D/'pressure-graphic-edge-dashed.png').convert('RGBA')
arrow=Image.open(D/'pressure-graphic-arrow-up.png').convert('RGBA')
corner=Image.open(D/'pressure-graphic-corner-top-left.png').convert('RGBA')
cloud=frames('pressure-steam-front.png',96,36,6)
leak=frames('pressure-steam-leak.png',144,48,6)
fragment=frames('pressure-steam-fragments.png',48,96,6)
bg=Image.open(D/'existing-scene-background.png').convert('RGBA'); assert bg.size==(1920,1080)
W_MS=1800; FINAL_MS=200
COLUMNS=[{'centerX':758,'bottomY':925,'height':360,'width':96}, {'centerX':960,'bottomY':925,'height':540,'width':96}, {'centerX':1162,'bottomY':925,'height':720,'width':96}]
FLOORS=[565,221]

def paste_clipped(dst,src,x,y,box):
    bx,by,bw,bh=box
    left,top=max(x,bx),max(y,by); right,bottom=min(x+src.width,bx+bw),min(y+src.height,by+bh)
    if right>left and bottom>top: dst.alpha_composite(src.crop((left-x,top-y,right-x,bottom-y)),(left,top))

def tiled(tile,w,h):
    out=Image.new('RGBA',(w,h))
    for y in range(0,h,tile.height):
        for x in range(0,w,tile.width):out.alpha_composite(tile.crop((0,0,min(tile.width,w-x),min(tile.height,h-y))),(x,y))
    return out

def compose(age=None,columns=COLUMNS,return_overlay=False):
    overlay=Image.new('RGBA',bg.size)
    active=age is not None; age=0 if age is None else age
    p=min(1,age/max(1,W_MS-FINAL_MS)) if active else 0
    late=active and age>=W_MS-FINAL_MS
    last=(age-(W_MS-FINAL_MS))/FINAL_MS if late else 0
    flash=late and last<.4
    inset=round(4*math.sin(math.pi*last)) if late else 0
    heat_index=min(3,int(p*4))
    t=age/1000; scroll=round(32*t+160*t**3/(3*(W_MS/1000)**2))%120
    for index,c in enumerate(columns):
        cx,bottom,height,width=c['centerX'],c['bottomY'],c['height'],c['width']
        top=bottom-height; front=bottom-round(height*p); left=cx-width//2
        # Per-column ambient grate plus phase heat, with a shared fixed socket.
        overlay.alpha_composite(base_frames[heat_index],(cx-48,bottom-8))
        if not active: continue
        ri=(int(age/(90-30*p))+index)%6
        overlay.alpha_composite(opacity(ripple_frames[ri],.28+.20*(heat_index/3)),(cx-72,bottom-24))
        # Unreached range: faint dashed native texture, no interior fill.
        if front>top:
            for xx,tile in [(left,dash),(left+width-dash.width,ImageOps.mirror(dash))]:
                overlay.alpha_composite(opacity(tiled(tile,tile.width,front-top),.32),(xx,top))
        # Fixed top corners show the exact ceiling from warning entry onward.
        cc=tint(corner,HEAT[:1]) if flash else corner
        overlay.alpha_composite(opacity(cc,.70 if flash else .58),(left+inset,top))
        overlay.alpha_composite(opacity(ImageOps.mirror(cc),.70 if flash else .58),(left+width-24-inset,top))
        # Reached range: only two inward-dithered light edges; middle is empty.
        for yy in range(front,bottom,96):
            hh=min(96,bottom-yy)
            distance=bottom-(yy+hh/2)
            pal=HEAT[:1] if flash else (HEAT[:3] if distance<96 else (HEAT[2:4] if distance<192 else DANGER[[0,1,3]]))
            et=tint(edge.crop((0,0,edge.width,hh)),pal)
            strength=.62 if flash else .46
            overlay.alpha_composite(opacity(et,strength),(left+inset,yy))
            overlay.alpha_composite(opacity(ImageOps.mirror(et),strength),(left+width-edge.width-inset,yy))
        box=(left+12,front,width-24,bottom-front)
        # Primary native arrows retain120px pitch; additional interleaved arrows
        # fade in in discrete levels, doubling density without stretching/jumps.
        density=min(3,max(0,int((p-.36)*6)))
        for lane,start in [(0,0),(1,60)]:
            if lane==1 and density==0:continue
            k=.38 if lane==0 else [.0,.12,.22,.32][density]
            for y in range(bottom-start-scroll+120,top-96,-120):
                pal=HEAT[:1] if flash else (HEAT[1:4] if bottom-y<160 else DANGER[[0,1]])
                aa=opacity(tint(arrow,pal),(.64 if flash else k))
                paste_clipped(overlay,aa,cx-24,y-24,box)
        # At most six native fragments patches, denser near the base.
        patch_distances=[12,66,120,max(180,round(height*.36)),round(height*.58),round(height*.78)]
        for j,dist in enumerate(patch_distances):
            fy=bottom-dist-48; fx=cx-24+[-12,12,0][j%3]
            ff=opacity(fragment[(int(age/60)+j)%6], [.64,.50,.42,.28,.20,.16][j])
            paste_clipped(overlay,ff,fx,fy,box)
        # Each real floor intersection is decorative only; no collision change.
        for fy in FLOORS:
            if top<=fy<bottom:
                passed=front<=fy
                shake=([0,1,0,-1,0,0][int(age/60)%6] if passed else 0)
                overlay.alpha_composite(base_frames[min(heat_index,1) if passed else 0],(cx-48+shake,fy-8))
                if passed:
                    overlay.alpha_composite(opacity(leak[(int(age/80)+index)%6],.55+.10*heat_index),(cx-72,fy-36))
        # Small cloud follows the front; the thin hot horizontal rim stays above it.
        overlay.alpha_composite(opacity(cloud[(int(age/80)+index)%6],.60),(cx-48,front-30))
        overlay.alpha_composite(opacity(tiled(line,width-2*inset,line.height),.78 if flash else .70),(left+inset,front))
    if return_overlay:return overlay
    return Image.alpha_composite(bg,overlay).convert('RGB')

phases=[(None,400)]+[(i*40,40) for i in range(45)]+[(None,600)]
images=[compose(age) for age,d in phases]; durations=[d for age,d in phases]
compose(1120).save(D/'pressure-warning-preview.png')
compose(1640).save(D/'pressure-warning-flash-preview.png')
preview=np.array(compose(1120)).astype(float)
Image.fromarray(np.round(preview@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(D/'pressure-warning-gray.png')
# Same global palette; GIF stores only changed rectangles, retaining native pixels.
contact=Image.new('RGB',(640,360*5))
for row,idx in enumerate([0,10,23,38,42]):contact.paste(images[idx].resize((640,360),Image.Resampling.NEAREST),(0,row*360))
qp=contact.quantize(colors=242,method=Image.Quantize.MEDIANCUT)
reserved=np.concatenate([HEAT,DANGER],axis=0).ravel().astype(int).tolist()
pal=qp.getpalette()[:242*3]+reserved
pim=Image.new('P',(1,1));pim.putpalette(pal)
q=[im.quantize(palette=pim,dither=Image.Dither.NONE) for im in images]
for name,factor in [('pressure-warning.gif',1),('pressure-warning-quarter-speed.gif',4)]:
    q[0].save(D/name,save_all=True,append_images=q[1:],duration=[d*factor for d in durations],loop=0,disposal=1,optimize=False)
    decoded=Image.open(D/name);assert decoded.size==(1920,1080) and decoded.n_frames==len(phases)
    for i in range(decoded.n_frames):
        decoded.seek(i);assert decoded.info['duration']==durations[i]*factor
        assert ImageChops.difference(decoded.convert('RGB'),q[i].convert('RGB')).getbbox() is None
    assert (D/name).stat().st_size<50_000_000,name

# Quantify full-load coverage on the same formal camera without an added gameplay test.
four=[dict(c) for c in COLUMNS]+[{'centerX':1364,'bottomY':925,'height':720,'width':96}]
coverage=[]
for age in [400,800,1200,1640,1720]:
    ov=np.array(compose(age,four,True)); vals=[]
    for c in four:
        x,y=c['centerX']-36,c['bottomY']-c['height']
        a=ov[y:c['bottomY'],x:x+72,3]/255
        vals.append({'centerX':c['centerX'],'meanInteriorAlpha':round(float(a.mean()),4),'interiorCoveredFraction':round(float((a>0).mean()),4)})
    coverage.append({'ageMs':age,'columns':vals})
parts=[
('pressure-base-grate',96,24,4,[48,8],'new'),('pressure-base-ripple',144,48,6,[72,24],'new'),('pressure-front-line',96,2,1,[48,0],'modified'),
('pressure-graphic-edge-left',12,96,1,[0,96],'new'),('pressure-graphic-arrow-up',48,48,1,[24,24],'new'),('pressure-graphic-edge-dashed',6,96,1,[0,96],'modified'),('pressure-graphic-corner-top-left',24,24,1,[0,0],'modified'),
('pressure-steam-front',96,36,6,[48,30],'new'),('pressure-steam-leak',144,48,6,[72,36],'modified'),('pressure-steam-fragments',48,96,6,[24,96],'modified')]
allowed=set(map(tuple,np.concatenate([WEST,HEAT,DANGER,STEAM])))
for n,w,h,count,pivot,kind in parts:
    im=Image.open(D/(n+'.png')).convert('RGBA');assert im.size==(w*count,h)
    a=np.array(im);assert set(map(tuple,a[a[:,:,3]>0,:3]))<=allowed,n
    for i in range(count):assert im.crop((w*i,0,w*(i+1),h)).getbbox(),(n,i)
report={'date':'2026-10-02','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,
'scope':'Replacement telegraph texture preview only, no engine/skill/main changes', 'formalCamera':{'canvas':[1920,1080],'zoom':.48},'scale':{'numerator':25,'denominator':12},
'background':'Unedited actual PTS3.015s frame of user-confirmed old shaft-jet-demo.webm, formal FullPortScene fixture. This is a material composite, not new runtime acceptance.',
'columns':COLUMNS,'previewWarningMs':W_MS,'timingContract':'External actual warningMs; front reaches top linearly over warningMs-200, then final200ms white cue and <=4 canvas px inward edge offset, no added warning duration or gameplay delay',
'finalCue':{'startMs':1600,'durationMs':200,'whiteFlashMs':80,'maxInwardOffsetCanvasPx':4,'noFilledWhiteRectangle':True},
'arrowMotion':'32 to192canvas px/s continuous upward drift; native120px pitch plus gradual interleaved60px-pitch density; no texture stretch',
'parts':[{'id':n,'file':'draft/'+n+'.png','nativeFrame':[w,h],'frames':count,'pivot':{'x':pivot[0],'y':pivot[1]},'source':kind,'stretch':'none'} for n,w,h,count,pivot,kind in parts],
'brightnessContract':'No column fill. Sparse three-tier dither edges, unfilled dashed lines and corner markers; yellow-white at base, discrete warm bands to orange-red upward. Max4columns share intensity settings.',
'fourColumnCoverage':coverage,'fragmentBudget':{'patchesPerColumnMax':6,'originalClustersPerPatchMax':3,'fourColumnClustersMax':72,'particleEmitters':0},
'frames':len(phases),'normalDurationMs':sum(durations),'slowDurationMs':4*sum(durations),'inspectionGapsMs':[400,600],
'checks':['all PNG frames nonempty, fixed pivots and palette-valid','No solid orange/white interior fill','No art primitives drawn in code','same decoded GIF pixels, exact4x duration','formal1920x1080 canvas','native segments repeat/crop to arbitrary height','final200ms cue inside existing warning duration'],
'missing':['user visual approval','formal manifest and authorized handoff','runtime integration and real player-operation acceptance','other eruption/burn/status texture previews']}
(D/'pressure-warning-preview.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'frames':len(phases),'durationMs':sum(durations),'gifBytes':{n:(D/n).stat().st_size for n in ['pressure-warning.gif','pressure-warning-quarter-speed.gif']},'fourColumnCoverage':coverage},ensure_ascii=False))
