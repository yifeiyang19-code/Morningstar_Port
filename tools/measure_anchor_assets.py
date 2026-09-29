"""Task 1 only: extract pinned branch assets and measure occupied pixel boundaries.
Does not modify runtime assets, gameplay, or the source worktree.
Run before node tools/measure_anchor_radius.cjs (preview server 8004).
"""
import hashlib, io, json, math, pathlib, subprocess
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[1]
TMP=ROOT/'tmp/anchor-radius'
COMMIT='09f29c8'
BASE='assets/vfx/mech/blue/'
def blob(relative):
    return subprocess.check_output(['git','show',COMMIT+':'+BASE+relative],cwd=ROOT)
for package,files in {
    'anchor-overhead-strike':['manifest.json','directional-release.png','chain-segment-directions.png','source/directional-aim.json','approved-directions.json'],
    'anchor-materialization':['manifest.json','anchor-physical-directions.png'],
}.items():
    for file in files:
        target=TMP/package/file
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(blob(package+'/'+file))
m=json.loads(blob('anchor-overhead-strike/manifest.json'))
a=json.loads(blob('anchor-materialization/manifest.json'))
aim=json.loads(blob('anchor-overhead-strike/source/directional-aim.json'))
approved=json.loads(blob('anchor-overhead-strike/approved-directions.json'))
assert hashlib.sha256(blob('anchor-overhead-strike/directional-release.png')).hexdigest()==approved['sha256']['directional-release.png']
grips=m['frameData']['directional-release']
assert len(grips)==37
for f,d in zip(grips,aim['releaseFrames']):
    assert [f['sockets']['grip']['x'],f['sockets']['grip']['y']]==d['grip']
im=Image.open(io.BytesIO(blob('anchor-materialization/anchor-physical-directions.png'))).convert('RGBA')
SCALE=25/12
LENGTH=288*25/6
records=[]
for i in range(72):
    frame=im.crop(((i%12)*144,(i//12)*144,(i%12+1)*144,(i//12+1)*144))
    points=[]
    for y in range(144):
        for x in range(144):
            if frame.getpixel((x,y))[3]:
                points.extend([(x-72,y-72),(x+1-72,y-72),(x-72,y+1-72),(x+1-72,y+1-72)])
    angle=math.radians(i*5)
    ux,uy=math.cos(angle),math.sin(angle)
    distance=lambda p,l:math.hypot(l*ux+p[0]*SCALE,l*uy+p[1]*SCALE)
    far=max(points,key=lambda p:distance(p,LENGTH))
    records.append({'frame':i,'angleDegrees':i*5,'anchorEyeRadius':max(math.hypot(x,y)*SCALE for x,y in points),
        'reach':distance(far,LENGTH),'farPixelOffset':far,'originalPreviewReach':max(distance(p,600) for p in points)})
radius=max(r['anchorEyeRadius'] for r in records)
d={'sourceCommit':COMMIT,'chainSourceLength':288,'chainScale':25/6,'chainWorldLength':LENGTH,
   'anchorScale':SCALE,'anchorEyePivot':[72,72],'mechPivot':[96,128],
   'anchorEyeRadiusMax':radius,'maximumReach':max(r['reach'] for r in records),'minReach':min(r['reach'] for r in records),
   'continuousAngleConservativeRadius':math.ceil(LENGTH+radius),
   'originalPreviewChainWorld':600,'originalPreviewRecommendedRadius':math.ceil(600+radius),
   'unitDiscrepancy':'Approved preview uses 288 canvas pixels = 600 world; current task explicitly asks 288 source pixels *25/6 =1200 world. Measurement follows current task; this doubles the approved preview chain length.',
   'frames':records,'grips':grips}
(TMP/'measurement.json').write_text(json.dumps(d,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:v for k,v in d.items() if k not in ['frames','grips']},indent=2))
