"""Articulate original blue mech pixels; preserve source files and palette."""
from pathlib import Path
import json, hashlib
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[2]
path=ROOT/'assets/images/boss/blue_idle.png'
src=Image.open(path).convert('RGBA').crop((0,0,96,96))
mask=Image.new('L',(96,96));ImageDraw.Draw(mask).polygon([(40,46),(43,46),(43,43),(64,43),(64,46),(71,46),(71,55),(66,55),(66,59),(64,59),(64,61),(40,61)],fill=255)
arm=Image.new('RGBA',(96,96));arm.paste(src,(0,0),mask)
body=src.copy();body.paste((0,0,0,0),(0,0),mask)
reconstructed=body.copy();reconstructed.alpha_composite(arm);assert reconstructed.tobytes()==src.tobytes()
repair=Image.new('RGBA',(96,96));ImageDraw.Draw(repair).polygon([(39,47),(44,47),(44,56),(39,56)],fill=src.getpixel((39,50)))
repair.paste((0,0,0,0),(0,0),Image.eval(mask,lambda v:255-v));body.alpha_composite(repair)
# The torso, shoulder and legs stay fixed; only the external weapon/forearm articulates.
poses=[(0,0),(0,5),(0,12),(-30,12),(-60,12),(-68,12),(-66,12),(-68,12),(-35,12),(0,6),(0,0)]
sheet=Image.new('RGBA',(128*len(poses),128));frames=[];armClearance=[]
for i,(angle,extension) in enumerate(poses):
 canvas=Image.new('RGBA',(128,128))
 if i in (0,10):canvas.alpha_composite(src,(16,16))
 else:
  canvas.alpha_composite(body,(16,16))
  # Extend a short connector using original joint pixels; the arm stays attached.
  joint=src.crop((41,47,42,57))
  for x in range(extension):canvas.alpha_composite(joint,(56+x,63))
  layer=Image.new('RGBA',(128,128));layer.alpha_composite(arm,(16,16));layer=layer.rotate(angle,resample=Image.Resampling.NEAREST,center=(56,67));canvas.alpha_composite(layer,(extension,0));armClearance.append(112-layer.getbbox()[3]);assert armClearance[-1]>=12, 'Forearm must remain visibly above the sole/ground line'
 assert canvas.getbbox()[3]<=112, 'Machine pixels must never cross the original sole/ground line'
 sheet.alpha_composite(canvas,(i*128,0));frames.append(canvas)
palette={c for c in src.get_flattened_data() if c[3]}
assert all(c in palette for f in frames for c in f.get_flattened_data() if c[3])
assert frames[0].crop((16,16,112,112)).tobytes()==src.tobytes()
out=ROOT/'assets/images/rework/blue_pathbreaker_original_pixels_v3.png';sheet.save(out)
(ROOT/'docs/map-rework/Blue-pathbreaker-pixel-results.json').write_text(json.dumps({'source':str(path.relative_to(ROOT)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'frames':len(poses),'frameSize':128,'poses':poses,'poseColumns':['armAngleDegrees','forwardExtensionPixels'],'minimumArmGroundClearancePixels':min(armClearance),'maxOpaqueBottom':max(f.getbbox()[3] for f in frames),'groundY':112,'torsoAndLegsFixed':True,'originalPaletteOnly':True,'neutralIdentical':True,'output':str(out.relative_to(ROOT))},indent=2),encoding='utf-8')
board=Image.new('RGB',(768,512),(27,37,47))
for k,i in enumerate([0,2,4,5,8,10]):
 f=frames[i].resize((256,256),Image.Resampling.NEAREST);board.paste(f,(k%3*256,k//3*256),f)
board.save(ROOT/'docs/map-rework/Blue-pathbreaker-poses.png')
print(out)
