"""East gap: copy existing pixel modules, repair edge holes, unbake wall only."""
from pathlib import Path
from PIL import Image
import numpy as np, json, hashlib
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets/images/rework/cargo-east-gap-final';OUT.mkdir(parents=True,exist_ok=True)
CONCEPT=ROOT/'docs/map-rework/cargo-whole/east-gap-concept/Cargo-east-gap-material-concept.png'
PAL=set(Image.open(ROOT/'assets/palettes/cargo-concept.png').convert('RGB').get_flattened_data())
S=25/12;records=[]

def tile(im,x,y,w,h):
    a=np.asarray(im)
    yy=np.arange(h)%a.shape[0];xx=np.arange(w)%a.shape[1]
    return Image.fromarray(a[yy[:,None],xx[None,:]])

def frame(im,w,h,b=13):
    iw,ih=im.size;out=Image.new('RGBA',(w,h));xs=[0,b,iw-b];ys=[0,b,ih-b];sw=[b,iw-2*b,b];sh=[b,ih-2*b,b];dx=[0,b,w-b];dy=[0,b,h-b];dw=[b,w-2*b,b];dh=[b,h-2*b,b]
    for row in range(3):
        for col in range(3):
            src=im.crop((xs[col],ys[row],xs[col]+sw[col],ys[row]+sh[row]))
            out.paste(tile(src,0,0,dw[col],dh[row]),(dx[col],dy[row]))
    return out

def seal_edges(im):
    a=np.array(im);original=a.copy();h,w=a.shape[:2];filled=0
    for rows,source in [([0,1],range(2,min(13,h))),([h-2,h-1],range(h-3,max(-1,h-14),-1))]:
        for y in rows:
            for x in range(w):
                if a[y,x,3]>=255:continue
                good=[sy for sy in source if original[sy,x,3]>=255]
                if good:a[y,x]=original[good[0],x]
                else:
                    band=np.array(list(source));candidates=np.argwhere(original[band,:,3]>=255)
                    index=np.argmin(abs(candidates[:,1]-x));sy=band[candidates[index,0]];sx=candidates[index,1];a[y,x]=original[sy,sx]
                filled+=1
    assert np.all(a[:2,:,3]==255) and np.all(a[-2:,:,3]==255)
    assert np.array_equal(a[2:-2],original[2:-2])
    return Image.fromarray(a,'RGBA'),filled

for tag,color,w,h,world in [('F10','blue',261,123,[7250,3840,544,256]),('F51','yellow',123,123,[7370,3584,256,256]),('F52','yellow',246,123,[7900,3840,512,256]),('F53','red',123,84,[8040,3664,256,176])]:
    for state in ['intact','damaged']:
        src=ROOT/('assets/images/rework/cargo-lower-final/crate-'+(color if state=='intact' else 'damaged')+'.png')
        im=Image.open(src).convert('RGBA');out,filled=seal_edges(frame(im,w,h));name='crate-'+tag+('' if state=='intact' else '-damaged');out.save(OUT/(name+'.png'))
        a=np.array(out);assert {tuple(c) for c in a[:,:,:3].reshape(-1,3)}<=PAL
        records.append(dict(name=name,file=name+'.png',pixels=[w,h],worldGeometry=world,color=color,source=str(src.relative_to(ROOT)).replace('\\','/'),classification='existing approved raster adaptation',method='offline fixed-corner frame crop/repeat, no resize; top/bottom two rows alpha holes copy adjacent original opaque frame pixels',filledEdgePixels=filled,states=[state],movingParts=['whole loose crate'],sourceSha256=hashlib.sha256(src.read_bytes()).hexdigest()))
concept=np.array(Image.open(CONCEPT).convert('RGBA'))
wall=concept[379:737,0:897].copy();before=wall.copy();mask=np.zeros(wall.shape[:2],dtype=bool)
# Front crate envelopes and their 1-2 pixel edge shadows; no platform included.
footprints=[[5,613,272,737],[65,491,189,615],[319,613,569,737],[388,529,512,614]]
for x0,y0,x1,y1 in footprints:mask[max(0,y0-379):min(358,y1-379),x0:x1]=True
# Match each hidden column to an unobstructed original background column by
# its still-visible upper segment. Copy same-Y pixels; horizontal wall bands
# stay in place and the existing vertical frame/rib phase continues behind loads.
donor_x=np.arange(570,897)
reference=concept[430:491,donor_x,:3].astype(np.float32)
column_map={}
for x in np.flatnonzero(mask.any(axis=0)):
    target=concept[430:491,x,:3].astype(np.float32)
    score=np.mean((reference-target[:,None,:])**2,axis=(0,2))
    column_map[int(x)]=int(donor_x[int(np.argmin(score))])
for y,x in np.argwhere(mask):wall[y,x]=concept[y+379,column_map[int(x)]]
# Clean only the formerly hidden patch boundary. Blend copied material toward
# the nearest original visible wall pixel, then snap to the same locked palette.
# This is bitmap seam cleanup, not painted lines; visible pixels remain untouched.
palette=np.array(sorted(PAL),dtype=np.float32)
patched=wall.copy();new_rgb={}
for y,x in np.argwhere(mask):
    neighbours=[]
    for dy,dx in [(-1,0),(1,0),(0,-1),(0,1)]:
        for distance in range(1,9):
            ny,nx=y+dy*distance,x+dx*distance
            if not (0<=ny<mask.shape[0] and 0<=nx<mask.shape[1]):break
            if not mask[ny,nx]:
                neighbours.append((distance,ny,nx));break
    if not neighbours:continue
    distance,ny,nx=min(neighbours)
    weight=(9-distance)/9*.88
    color=tuple(np.rint(patched[y,x,:3]*(1-weight)+before[ny,nx,:3]*weight).astype(np.uint8))
    if color not in new_rgb:
        delta=np.sum((palette-np.array(color,dtype=np.float32))**2,axis=1)
        new_rgb[color]=palette[np.argmin(delta)].astype(np.uint8)
    wall[y,x,:3]=new_rgb[color]
assert np.array_equal(wall[~mask],before[~mask])
assert {tuple(c) for c in wall[:,:,:3].reshape(-1,3)}<=PAL
Image.fromarray(wall,'RGBA').save(OUT/'wall.png')
records.append(dict(name='wall',file='wall.png',pixels=[897,358],anchor=[7232,2560+379*S],source=str(CONCEPT.relative_to(ROOT)).replace('\\','/'),crop=[0,379,897,737],classification='approved AI concept raster adaptation',method='retain all visible wall pixels; only four foreground crate/shadow masks clone same-Y clear wall columns x570..896, matched by the original visible upper frame/rib phase; only hidden boundary colors blend to adjacent original wall and snap to the locked palette; no painting/resize/new generation',removedCrateFootprints=footprints,states=['intact'],movingParts=[],visiblePixelsUnchanged=True))
manifest=dict(status='已实现待验收',approval='2026-09-30 Cargo upper east gap concept',scope=[7232,3350,1868,746],pixelScale='25/12',palette='assets/palettes/cargo-concept.png',modules=records,states=dict(crate=['intact','damaged','destroyed via existing runtime removal'],wall=['intact']),movingParts=['F10','F51','F52','F53'],geometryChanged=False,checks=dict(paletteValid=True,topBottomRowsSealed=True,allAssetsIndependent=True,noStretching=True,noBakedCratesInWall=True,visibleWallPixelsUnchanged=True))
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('Saved 8 independent crate rasters + wall-only; palette/solid two-row top/bottom contacts/unchanged visible wall validated.')
