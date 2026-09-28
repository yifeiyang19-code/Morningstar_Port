"""User-authorized original-pixel articulation; no generated robot pixels.

Nearest-neighbor rigid rotations preserve source palette. Only newly uncovered
torso/joint seams are patched with sampled original colors. Source files untouched.
"""
from pathlib import Path
import hashlib, json, math
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/images/rework'
SIZE, PAD = 128, 16

SPECS = {
 'purple': {
  'arm': [(17,57),(30,57),(31,56),(44,56),(47,55),(50,57),(76,57),(78,61),(75,65),(64,65),(61,69),(48,69),(44,67),(40,69),(39,73),(18,74),(17,70),(19,66),(16,64),(16,60)],
  'front': [(17,74),(32,72),(35,77),(30,83),(21,96),(12,96),(14,88)],
  'back': [(34,70),(43,69),(51,74),(54,79),(51,96),(44,96),(42,84),(42,78)],
  'pivots': {'arm':(33,56),'front':(30,74),'back':(38,72)},
  'patches': [([(26,55),(36,55),(40,70),(33,76),(26,72)],(35,68)), ([(29,70),(42,70),(44,77),(28,78)],(35,68))],
  # arm angle, front leg, back leg, torso offset x/y
  'poses': [(0,0,0,0,0),(16,4,-4,-1,1),(32,8,-7,-2,2),(10,-8,9,0,1),(-18,-14,14,2,0),(-32,-11,11,3,1),(-10,-5,5,1,1),(0,0,0,0,0)]
 },
 'green': {
  'arm': [(5,57),(10,56),(11,52),(31,52),(31,48),(40,48),(43,51),(52,48),(64,48),(66,51),(68,50),(73,52),(79,53),(81,56),(80,59),(74,59),(73,62),(67,64),(66,67),(39,67),(37,65),(33,66),(15,66),(12,68),(6,68),(5,65)],
  'front': [(17,67),(29,66),(31,70),(27,73),(25,79),(24,85),(21,96),(9,96),(11,85),(13,79),(13,73)],
  'back': [(31,67),(43,67),(45,73),(44,77),(48,82),(53,96),(33,96),(31,90),(32,83),(28,77),(28,73)],
  'pivots': {'arm':(18,54),'front':(26,68),'back':(35,68)},
  'patches': [([(17,52),(40,52),(42,65),(35,72),(20,70)],(34,73)), ([(23,66),(42,66),(43,73),(24,74)],(34,73))],
  'poses': [(0,0,0,0,0),(6,3,-3,-1,1),(12,6,-6,-2,2),(3,-4,6,0,1),(-5,-8,9,2,0),(-9,-6,7,3,1),(-3,-3,3,1,1),(0,0,0,0,0)]
 }
}

def mask_polygon(points):
 m=Image.new('L',(96,96));ImageDraw.Draw(m).polygon(points,fill=255);return m

def build(name,spec):
 path=ROOT/f'assets/images/brothers/{name}_idle.png'
 src=Image.open(path).convert('RGBA').crop((0,0,96,96))
 # Assign each source pixel exactly once; arms are above the legs.
 owners=Image.new('L',(96,96));layers={};masks={}
 for part in ['arm','front','back']:
  mask=mask_polygon(spec[part]);md=ImageDraw.Draw(mask)
  # Include the whole barrel silhouette and foot edges: polygon-only cuts leave
  # isolated outline pixels behind when the limb moves.
  if part=='arm':md.rectangle((43 if name=='green' else 45,48 if name=='green' else 55,95,68 if name=='green' else 73),fill=255)
  if part=='front':md.rectangle((0,73 if name=='purple' else 69,33 if name=='purple' else 29,95),fill=255)
  if part=='back':md.rectangle((34 if name=='purple' else 30,73 if name=='purple' else 69,95,95),fill=255)
  px=mask.load();used=owners.load()
  for y in range(96):
   for x in range(96):
    if used[x,y]:px[x,y]=0
    elif px[x,y]:used[x,y]=255
  layer=Image.new('RGBA',(96,96));layer.paste(src,(0,0),mask)
  layers[part]=layer;masks[part]=mask
 body=src.copy();body.paste((0,0,0,0),(0,0),owners)
 reconstructed=body.copy()
 for part in ['back','front','arm']:reconstructed.alpha_composite(layers[part])
 assert reconstructed.tobytes()==src.tobytes(), 'Partition must retain every original pixel exactly once'
 patched=body.copy();draw=ImageDraw.Draw(patched)
 # Fill only the vacated region, never paint over visible original body pixels.
 repair=Image.new('RGBA',(96,96));rd=ImageDraw.Draw(repair)
 for polygon,sample in spec['patches']:rd.polygon(polygon,fill=src.getpixel(sample))
 repair.paste((0,0,0,0),(0,0),Image.eval(owners,lambda v:255-v))
 patched.alpha_composite(repair)
 frames=[]
 for index,(arm,front,back,dx,dy) in enumerate(spec['poses']):
  canvas=Image.new('RGBA',(SIZE,SIZE))
  if index in (0,7):canvas.alpha_composite(src,(PAD,PAD))
  else:
   # Stationary body scale, articulated original legs, original weapon arm last.
   for part,angle in [('back',back),('body',0),('front',front),('arm',arm)]:
    layer=Image.new('RGBA',(SIZE,SIZE));layer.alpha_composite(patched if part=='body' else layers[part],(PAD,PAD))
    if part!='body':
     pivot=spec['pivots'][part]
     layer=layer.rotate(angle,resample=Image.Resampling.NEAREST,center=(pivot[0]+PAD,pivot[1]+PAD))
    canvas.alpha_composite(layer,(dx,dy))
  frames.append(canvas)
 sheet=Image.new('RGBA',(SIZE*len(frames),SIZE))
 for i,frame in enumerate(frames):sheet.alpha_composite(frame,(i*SIZE,0))
 output=OUT/f'{name}_melee_original_pixels_v1.png';sheet.save(output)
 # Neutral registration is byte-identical, and articulation cannot invent colors.
 assert frames[0].crop((PAD,PAD,PAD+96,PAD+96)).tobytes()==src.tobytes()
 palette={c for c in src.get_flattened_data() if c[3]}
 assert all(c in palette for frame in frames for c in frame.get_flattened_data() if c[3])
 assert all(frame.getbbox()[0]>0 and frame.getbbox()[1]>0 and frame.getbbox()[2]<SIZE and frame.getbbox()[3]<SIZE for frame in frames)
 return {'source':str(path.relative_to(ROOT)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'output':str(output.relative_to(ROOT)),'frameSize':SIZE,'frames':8,'neutralPixelIdentical':True,'paletteSubsetOfOriginal':True,'patches':spec['patches'],'pivots':spec['pivots'],'poses':spec['poses']}

if __name__=='__main__':
 OUT.mkdir(parents=True,exist_ok=True)
 report={name:build(name,spec) for name,spec in SPECS.items()}
 (ROOT/'docs/map-rework/Brothers-pixel-rig-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
 print(json.dumps(report,indent=2))
