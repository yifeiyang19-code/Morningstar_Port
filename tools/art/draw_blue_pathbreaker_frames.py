"""Explicit per-frame pixel contours. No sprite rotation, stretch, or tween baking.

The original stationary body is retained. Each moving-arm cel has separately
authored outlines, armor planes, collar and emitter coordinates in source pixels.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import json
ROOT=Path(__file__).resolve().parents[2]
src=Image.open(ROOT/'assets/images/boss/blue_idle.png').convert('RGBA').crop((0,0,96,96))
palette={'ink':(0,0,0,255),'blue':(34,42,92,255),'mid':(86,106,137,255),'light':(139,171,191,255),'shadow':(56,0,44,255),'cyan':(91,236,241,255),'steel':(55,68,110,255),'bright':(204,226,225,255),'accent':(61,171,234,255)}
# Each row: silhouette, lit upper plane, shaded underside, metal collar,
# collar highlight, emitter opening. All coordinates are drawn separately.
CELS=[
 None,
 [[(40,46),(48,46),(50,44),(66,44),(66,47),(75,47),(75,55),(70,55),(70,60),(51,60),(48,56),(40,56)],[(41,48),(52,48),(53,46),(65,46),(65,51),(51,51),(48,50),(41,50)],[(49,53),(65,53),(65,59),(53,59),(49,56)],[(63,45),(68,45),(68,59),(63,59)],[(63,46),(65,46),(65,56),(63,56)],[(70,49),(73,49),(73,52),(70,52)]],
 [[(40,46),(52,46),(55,44),(74,44),(74,47),(82,47),(82,55),(77,55),(77,60),(56,60),(52,56),(40,56)],[(41,48),(55,48),(56,46),(72,46),(72,51),(55,51),(51,50),(41,50)],[(53,53),(72,53),(72,59),(57,59),(53,56)],[(70,45),(75,45),(75,59),(70,59)],[(70,46),(72,46),(72,56),(70,56)],[(77,49),(80,49),(80,52),(77,52)]],
 [[(40,46),(51,46),(56,47),(61,46),(76,54),(74,58),(79,61),(75,67),(70,65),(67,68),(53,58),(50,55),(40,56)],[(41,48),(51,48),(56,50),(60,48),(73,55),(70,58),(57,52),(52,51),(41,50)],[(54,54),(69,61),(67,65),(55,57)],[(68,53),(73,55),(68,65),(64,62)],[(68,54),(70,55),(66,62),(65,61)],[(73,60),(76,62),(74,64),(71,62)]],
 [[(40,46),(50,46),(56,49),(61,49),(71,65),(68,68),(71,74),(65,78),(62,74),(58,75),(50,59),(49,55),(40,56)],[(41,48),(49,48),(55,52),(59,51),(68,65),(64,67),(55,55),(50,52),(41,50)],[(52,57),(61,69),(58,72),(51,60)],[(61,63),(68,65),(63,74),(57,70)],[(61,64),(64,65),(60,71),(58,70)],[(65,70),(68,74),(65,75),(63,72)]],
 [[(40,46),(49,46),(55,49),(60,51),(66,70),(63,72),(65,78),(58,82),(56,77),(52,77),(47,60),(48,55),(40,56)],[(41,48),(48,48),(54,52),(58,53),(63,68),(59,70),(53,56),(49,52),(41,50)],[(49,58),(56,72),(53,74),(48,61)],[(57,67),(63,69),(60,77),(53,75)],[(57,68),(60,69),(57,75),(55,74)],[(59,75),(62,78),(59,80),(57,76)]],
 [[(40,46),(49,46),(55,49),(60,50),(67,69),(64,72),(66,77),(59,81),(56,77),(52,76),(47,60),(48,55),(40,56)],[(41,48),(48,48),(54,52),(58,52),(64,68),(60,70),(53,56),(49,52),(41,50)],[(49,58),(57,72),(53,73),(48,61)],[(57,67),(64,68),(61,76),(54,74)],[(57,68),(61,69),(58,74),(55,73)],[(60,74),(63,77),(60,79),(58,76)]],
 [[(40,46),(49,46),(55,50),(59,51),(65,71),(62,73),(64,79),(57,82),(55,77),(51,77),(47,60),(48,55),(40,56)],[(41,48),(48,48),(54,53),(57,53),(62,69),(58,71),(52,56),(49,52),(41,50)],[(49,59),(55,73),(52,74),(48,61)],[(56,68),(62,70),(59,77),(52,75)],[(56,69),(59,70),(56,75),(54,74)],[(58,76),(61,79),(58,80),(56,77)]],
 [[(40,46),(51,46),(55,48),(61,47),(74,57),(71,61),(75,65),(70,71),(66,68),(62,70),(51,59),(49,55),(40,56)],[(41,48),(50,48),(55,51),(60,49),(71,57),(68,60),(55,54),(50,51),(41,50)],[(52,56),(65,64),(62,67),(53,59)],[(64,56),(70,59),(65,67),(60,64)],[(64,57),(67,59),(63,64),(61,63)],[(69,63),(72,66),(69,68),(66,65)]],
 [[(40,46),(48,46),(52,45),(68,45),(68,48),(76,49),(75,57),(69,56),(68,61),(52,60),(48,56),(40,56)],[(41,48),(51,49),(53,47),(66,47),(66,52),(52,51),(48,50),(41,50)],[(50,54),(66,54),(66,59),(53,58),(50,56)],[(63,46),(68,46),(67,60),(62,59)],[(63,47),(65,47),(64,57),(63,57)],[(71,50),(74,51),(73,54),(70,53)]],
 None
]
tips=[(68,51),(72,51),(79,51),(74,63),(66,74),(60,79),(61,78),(59,79),(70,67),(72,53),(68,51)]
# Explicit joint seams and small armor insets keep the original segmented machine language.
SEAMS=[None,[(51,47),(51,58)],[(55,47),(55,58)],[(57,50),(54,57)],[(56,53),(51,58)],[(54,54),(49,58)],[(54,54),(49,58)],[(53,55),(49,59)],[(56,52),(52,58)],[(52,48),(51,58)],None]
INSETS=[None,[(54,48),(58,48),(58,50),(54,50)],[(58,48),(62,48),(62,50),(58,50)],[(61,51),(65,53),(64,55),(60,53)],[(58,56),(61,60),(59,61),(56,57)],[(56,58),(58,63),(56,64),(54,59)],[(56,58),(59,62),(57,64),(54,59)],[(55,59),(57,64),(55,65),(53,60)],[(60,54),(63,57),(61,59),(58,56)],[(55,49),(59,49),(59,51),(55,51)],None]
body=src.copy();mask=Image.new('L',(96,96));ImageDraw.Draw(mask).polygon([(40,46),(43,46),(43,43),(64,43),(64,46),(71,46),(71,55),(66,55),(66,59),(64,59),(64,61),(40,61)],fill=255);body.paste((0,0,0,0),(0,0),mask)
sheet=Image.new('RGBA',(1408,128));frames=[];clearances=[]
for i,cel in enumerate(CELS):
 image=src.copy() if cel is None else body.copy()
 if cel:
  arm=Image.new('RGBA',(48,48));d=ImageDraw.Draw(arm)
  cluster=lambda points:[(x//2,y//2) for x,y in points]
  d.polygon(cluster(cel[0]),fill=palette['blue'],outline=palette['ink'])
  for polygon,color in zip(cel[1:],['mid','shadow','mid','light','accent']):d.polygon(cluster(polygon),fill=palette[color])
  d.line(cluster(SEAMS[i]),fill=palette['ink'],width=2)
  d.line(cluster(SEAMS[i]),fill=palette['mid'],width=1)
  d.polygon(cluster(INSETS[i]),fill=palette['accent'])
  # A compact dark aperture inside each separately drawn emitter.
  tx,ty=tips[i];d.point((tx//2,(ty-1)//2),fill=palette['blue'])
  arm=arm.resize((96,96),Image.Resampling.NEAREST)
  image.alpha_composite(arm);clearances.append(96-arm.getbbox()[3])
 assert image.getbbox()[3]<=96
 frame=Image.new('RGBA',(128,128));frame.alpha_composite(image,(16,16));sheet.alpha_composite(frame,(i*128,0));frames.append(frame)
originalColors={c for c in src.get_flattened_data() if c[3]}
assert all(c in originalColors for f in frames for c in f.get_flattened_data() if c[3])
assert min(clearances)>=12
output=ROOT/'assets/images/rework/blue_pathbreaker_drawn_frames_v5.png';sheet.save(output)
report={'method':'Individually authored pixel contours; no rotations, scaling, repeated connector strips or interpolated poses','pixelClusterSize':2,'frameCount':11,'frameSize':128,'tips':tips,'originalPaletteOnly':True,'stationaryBodyOriginal':True,'minimumArmGroundClearancePixels':min(clearances),'output':str(output.relative_to(ROOT))}
(ROOT/'docs/map-rework/Blue-pathbreaker-drawn-frames.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
board=Image.new('RGB',(1024,768),(27,37,47));d=ImageDraw.Draw(board)
for i,f in enumerate(frames):
 x=i%4*256;y=i//4*256;f=f.resize((256,256),Image.Resampling.NEAREST);board.paste(f,(x,y),f);d.text((x+12,y+10),str(i),fill='white')
board.save(ROOT/'docs/map-rework/Blue-pathbreaker-drawn-preview.png')
print(output)
