"""Connected head/body bitmap composite; rejected originals retained, approved warning unchanged."""
from pathlib import Path
import ast, hashlib, json, math
import numpy as np
from PIL import Image, ImageOps, ImageChops

ROOT=Path(__file__).resolve().parents[1]
D=ROOT/'draft'
# Reuse approved warning composition functions only. Do not execute its old
# generator, image writes or metadata writes; approved art stays byte-identical.
source=ast.parse((ROOT/'tools/make_pressure_warning_preview.py').read_text(encoding='utf-8'))
functions=[n for n in source.body if isinstance(n,ast.FunctionDef) and n.name in {'snap','opacity','tint','paste_clipped','tiled','compose'}]

def load_frames(path,w,h,n,cols=None):
    im=Image.open(path).convert('RGBA'); cols=cols or n
    rows=math.ceil(n/cols); assert im.size==(w*cols,h*rows),(path,im.size)
    return [im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h)) for i in range(n)]

HEAT=np.array(Image.open(ROOT/'palettes/pressure-heat.png').convert('RGB')).reshape(-1,3)
WEST=np.array(Image.open(ROOT/'palettes/west.png').convert('RGB')).reshape(-1,3)
DANGER=np.array(Image.open(ROOT/'palettes/warning.png').convert('RGB')).reshape(-1,3)
STEAM=np.array(Image.open(ROOT/'palettes/steam.png').convert('RGB')).reshape(-1,3)
bg=Image.open(D/'existing-scene-background.png').convert('RGBA')
base_frames=load_frames(ROOT/'pressure-base-grate.png',96,24,4)
ripple_frames=load_frames(ROOT/'pressure-base-ripple.png',144,48,6)
edge=Image.open(ROOT/'pressure-graphic-edge-left.png').convert('RGBA')
dash=Image.open(ROOT/'pressure-graphic-edge-dashed.png').convert('RGBA')
arrow=Image.open(ROOT/'pressure-graphic-arrow-up.png').convert('RGBA')
corner=Image.open(ROOT/'pressure-graphic-corner-top-left.png').convert('RGBA')
line=Image.open(ROOT/'pressure-front-line.png').convert('RGBA')
cloud=load_frames(ROOT/'pressure-steam-front.png',96,36,6)
leak=load_frames(ROOT/'pressure-steam-leak.png',144,48,6)
fragment=load_frames(ROOT/'pressure-steam-fragments.png',48,96,6)
W_MS=1800; FINAL_MS=200; FLOORS=[565,221]
COLUMNS=[{'centerX':758,'bottomY':925,'height':360,'width':86},{'centerX':960,'bottomY':925,'height':540,'width':86},{'centerX':1162,'bottomY':925,'height':720,'width':86}]
exec(compile(ast.Module(body=functions,type_ignores=[]),'approved-pressure-composition','exec'))
head=load_frames(D/'eruption-connected-head.png',144,144,8,4)
body=load_frames(D/'eruption-connected-body.png',96,144,8,4)
core=load_frames(D/'eruption-connected-core.png',96,144,8,4)
allowed=set(map(tuple,STEAM))
for name,frames in [('head',head),('body',body),('core',core)]:
    for i,f in enumerate(frames):
        a=np.array(f); assert set(map(tuple,a[a[:,:,3]>0,:3]))<=allowed,(name,i)
        assert set(np.unique(a[:,:,3]))<={0,64,128,192,255},(name,i)
        assert f.getchannel('A').getbbox(),(name,i)
        if name!='head': assert np.array_equal(a[0],a[-1]),(name,i,'vertical seam')

# The head and body are cut from the same authored continuous master frame.
# Keep the fixed original source cut; no per-frame minimum-distance seam search.
joins=[144]*8
for i in range(8):
    merged=Image.alpha_composite(body[i],core[i])
    h=np.array(head[i])[143,24:120].astype(np.int16)
    b=np.array(merged)[0].astype(np.int16)
    assert np.abs(h-b).mean()<30,(i,'head/body source adjacency')

FRAME_MS=80; RISE_MS=90; HOLD_MS=1280

def eruption(age,cols=COLUMNS,overlay_only=False):
    out=Image.new('RGBA',bg.size)
    progress=1-(1-min(1,max(0,age)/RISE_MS))**3
    for idx,c in enumerate(cols):
        cx,bottom,height=c['centerX'],c['bottomY'],c['height']
        top=bottom-height; front=bottom-round(height*progress)
        f=(int(max(0,age)/FRAME_MS)+idx*2)%8
        head_y=front-16; seam_y=head_y+joins[f]
        # Head and body use adjacent rows of one authored master, with one alpha rule.
        for y in range(seam_y,bottom,144):
            hh=min(144,bottom-y)
            if hh>0:
                out.alpha_composite(opacity(body[f].crop((0,0,96,hh)),.88),(cx-48,y))
                out.alpha_composite(opacity(core[f].crop((0,0,96,hh)),.88),(cx-48,y))
        box=(cx-72,front,144,max(0,bottom-front))
        paste_clipped(out,opacity(head[f].crop((0,0,144,joins[f])),.88),cx-72,head_y,box)
        # Existing approved grate supplies the origin; no burst/cover-flight is
        # fabricated in this slice. Those will receive their own later preview.
        out.alpha_composite(base_frames[3],(cx-48,bottom-8))
    if overlay_only:return out
    return Image.alpha_composite(bg,out).convert('RGB')

# Separate normal and quarter-speed GIF for each requested item.
# Lead/reset gaps are inspection intervals, not skill phases or damage windows.
loop_phases=[('blank',None,400)]+[('erupt',RISE_MS+i*FRAME_MS,FRAME_MS) for i in range(16)]+[('blank',None,600)]
front_phases=[('blank',None,400)]+[('warning',i*80,80) for i in range(22)]+[('warning',1760,40)]+[('erupt',age,ms) for age,ms in [(0,20),(20,20),(40,20),(60,30)]]+[('erupt',RISE_MS+i*FRAME_MS,FRAME_MS) for i in range(16)]+[('blank',None,600)]

lockpaths=list(ROOT.glob('pressure-*.png'))+list(D.glob('pressure-*.png'))+list(D.glob('pressure-*.gif'))
locked={p:hashlib.sha256(p.read_bytes()).hexdigest() for p in lockpaths}

def encode(name,phases):
    images=[]; durations=[]
    for kind,age,ms in phases:
        images.append(compose(None) if kind=='blank' else compose(age) if kind=='warning' else eruption(age))
        durations.append(ms)
    assert min(durations)>10, 'Browser GIF delay clamp: all frames must exceed10ms'
    contact=Image.new('RGB',(640,360*5))
    indices=[0,len(images)//4,len(images)//2,3*len(images)//4,len(images)-2]
    for row,i in enumerate(indices):contact.paste(images[i].resize((640,360),Image.Resampling.NEAREST),(0,row*360))
    qpal=contact.quantize(colors=236,method=Image.Quantize.MEDIANCUT)
    reserved=np.concatenate([HEAT,DANGER,STEAM[:6]]).ravel().astype(int).tolist()
    pim=Image.new('P',(1,1));pim.putpalette(qpal.getpalette()[:236*3]+reserved)
    q=[im.quantize(palette=pim,dither=Image.Dither.NONE) for im in images]
    info={}
    for suffix,factor in [('',1),('-quarter-speed',4)]:
        path=D/(name+suffix+'.gif')
        q[0].save(path,save_all=True,append_images=q[1:],duration=[d*factor for d in durations],loop=0,disposal=1,optimize=False)
        gif=Image.open(path); assert gif.size==(1920,1080) and gif.n_frames==len(images)
        for i in range(gif.n_frames):
            gif.seek(i);assert gif.info['duration']==durations[i]*factor
            assert ImageChops.difference(gif.convert('RGB'),q[i].convert('RGB')).getbbox() is None
        info[path.name]={'frames':gif.n_frames,'durationMs':sum(durations)*factor,'bytes':path.stat().st_size}
        assert path.stat().st_size<=50_000_000,'GIF over50MB; tell user before commit'
    return info

files={**encode('eruption-connected-loop',loop_phases),**encode('eruption-connected-rise',front_phases)}
still=eruption(RISE_MS+240)
still.save(D/'eruption-connected-preview.png')
rgb=np.array(still).astype(float)
Image.fromarray(np.round(rgb@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(D/'eruption-connected-gray.png')
eruption(30).save(D/'eruption-connected-rising-preview.png')
four=COLUMNS+[{'centerX':1364,'bottomY':925,'height':720,'width':86}]
coverage=[]
for age in [30,90,330,650]:
    a=np.array(eruption(age,four,True))[:,:,3]/255
    values=[]
    for c in four:
        x,y=c['centerX']-43,c['bottomY']-c['height'];region=a[y:c['bottomY'],x:x+86]
        values.append({'centerX':c['centerX'],'meanAlpha':round(float(region.mean()),4),'opaqueFraction':round(float((region>=.95).mean()),4)})
    coverage.append({'ageMs':age,'columns':values})
assert all(hashlib.sha256(p.read_bytes()).hexdigest()==sha for p,sha in locked.items())
meta={'date':'2026-10-02','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,
'scope':'Revision for rejected disconnected head/body: unified authored source, fixed crop join, continuous core/shoulders; eruption previews only; no engine/gameplay/main changes. Approved pressure assets unchanged.',
'formalCamera':{'canvas':[1920,1080],'zoom':.48},'scale':{'numerator':25,'denominator':12},'columns':COLUMNS,
'previewTiming':{'warningMs':W_MS,'riseMs':RISE_MS,'riseCurve':'ease-out cubic, previously confirmed core visual fixture only','holdMs':HOLD_MS,'frameMs':FRAME_MS,'inspectionGapsMs':[400,600]},
'actualGameplayTiming':'Actual v2 frontY currently supplied by skill core at3000world/s. This composite90ms fixture does not replace actual frontY or change damage, warning, hold or recovery.',
'background':'Unedited native1920x1080 PTS3.015s frame of user-confirmed shaft-jet-demo.webm; this is a material composite, not new runtime acceptance.',
'parts':[{'id':'eruption-body','file':'draft/eruption-connected-body.png','nativeFrame':[96,144],'frames':8,'pivot':{'x':48,'y':72},'source':'modified','stretch':'none'},
{'id':'eruption-core','file':'draft/eruption-connected-core.png','nativeFrame':[96,144],'frames':8,'pivot':{'x':48,'y':72},'source':'modified','stretch':'none','notes':'Extracted core pixels from unified reference-edited master, mutually exclusive with body; same alpha as head and body'},
{'id':'eruption-head','file':'draft/eruption-connected-head.png','nativeFrame':[144,144],'frames':8,'pivot':{'x':72,'y':16},'source':'modified','stretch':'none'}],
'joinRows':joins,'headBodyMaterial':'One continuous reference-edited source per phase, fixed source cut144, shared alpha/normal blend. No independently shifted neck or row-search. Head pivot72,16.',
'verticalRepeat':'All body/core source first and last rows equal per frame; repeat same phase, crop final native segment. No scaling width/height.',
'visualOpacity':{'body':.88,'core':.88,'head':.88},'fourColumnCoverage':coverage,'particleEmitters':0,'files':files,
'checks':['PNG grid/alpha/palette/nonempty and fixed pivots','body/core per-frame vertical seams equal','approved warning PNG/GIF hashes unchanged','all GIF frames decoded and durations verified','normal/slow exact4x timing and samepixels','1920x1080 formal canvas'],
'missing':['User visual approval for eruption body/core/head','Formal packaging and core integration authorization for these new textures','Runtime player-operation acceptance','Burst, grate cover motion, lateral spill, top cloud, shock ring, decay and player state effects']}
for part in meta['parts']:
    w,h=part['nativeFrame'];im=Image.open(ROOT/part['file']).convert('RGBA');cols=im.width//w
    part['columns']=cols;part['rows']=im.height//h;part['durationsMs']=[FRAME_MS]*8
    part['origin']='source/eruption-connected-generated.png; draft/eruption-head.png; draft/eruption-body.png; draft/eruption-core.png'
    part['frameData']=[]
    for i in range(8):
        f=im.crop(((i%cols)*w,(i//cols)*h,(i%cols+1)*w,(i//cols+1)*h));b=f.getchannel('A').getbbox()
        sockets={'bodyJoin':{'x':72,'y':joins[i]}} if part['id']=='eruption-head' else {'flowCenter':{'x':48,'y':72}}
        part['frameData'].append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':sockets,'contacts':[]})
meta['gifTiming']={'riseFrameMs':[20,20,20,30],'minFrameMs':20,'quarterSpeedMultiplier':4,'browserDelayClampAvoided':True}
meta['objectBudget']={'maxPreviewHeightCanvasPx':720,'nativeBodySegmentsPerColumnMax':5,'bodyAndCoreLayers':2,'headAndGratePerColumn':2,'fourColumnDrawBlocksMax':48,'particleEmitters':0}
(D/'eruption-connected-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':meta['status'],'joinRows':joins,'files':files,'approvedWarningUnchanged':True},ensure_ascii=True))
