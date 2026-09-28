"""Convert existing lift atlas pixels to the actual 0.48 camera grid.

Only crops, uniform resampling and repeated metal panels; no drawn artwork.
The source atlas is preserved. Physical car widths remain 300/440/480.
"""
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/images/rework/full-port/lift-doors'
OUT.mkdir(parents=True, exist_ok=True)
source = Image.open(ROOT / 'assets/images/rework/production-study-v1/elevator-atlas.png').convert('RGBA')
# Fully metal parts only: source edge antialias is not a translucent window.
metal = source.crop((976, 42, 1030, 365)).convert('RGB')
palette = source.crop((155, 45, 695, 370)).convert('RGB').quantize(colors=96)
palette.save(OUT / 'palette.png')
(ROOT / 'assets/palettes').mkdir(exist_ok=True)
palette.save(ROOT / 'assets/palettes/lift-steel.png')
records = {}
for world_width in (300, 440, 480):
    width = round(world_width * .48)
    ratio = width / 591
    height = round(369 * ratio)
    cabin = source.crop((132, 11, 723, 380)).resize((width, height), Image.Resampling.LANCZOS)
    # Source front jambs and threshold define one aperture, shared by door travel.
    left, right = round(62 * ratio), round(526 * ratio)
    top, floor = round(55 * ratio), round(337 * ratio)
    aperture_width, aperture_height = right-left, floor-top
    def quantized(im):
        alpha = im.getchannel('A')
        result = im.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE).convert('RGBA')
        result.putalpha(alpha)
        return result
    quantized(cabin).save(OUT / f'{world_width}-cabin.png')
    frame = cabin.copy()
    frame.paste((0, 0, 0, 0), (left, top, right, floor))
    quantized(frame).save(OUT / f'{world_width}-frame.png')
    leaf_width = (aperture_width + 1)//2 + 1  # one pixel overlaps at the seam
    for side, crop in [('left',(948,42,1101,365)),('right',(1167,42,1319,365))]:
        raw = source.crop(crop).convert('RGB')
        scale = aperture_height/raw.height
        leaf = raw.resize((round(raw.width*scale),aperture_height),Image.Resampling.LANCZOS)
        edge = max(2,round(13*scale))
        panel = metal.resize((max(1,round(metal.width*scale)),aperture_height),Image.Resampling.LANCZOS)
        # Preserve both steel stiles; extend only by repeating the existing plate.
        door = Image.new('RGB',(leaf_width,aperture_height))
        for x in range(edge,leaf_width-edge,panel.width): door.paste(panel,(x,0))
        door.paste(leaf.crop((0,0,edge,aperture_height)),(0,0))
        door.paste(leaf.crop((leaf.width-edge,0,leaf.width,aperture_height)),(leaf_width-edge,0))
        quantized(door.convert('RGBA')).save(OUT/f'{world_width}-{side}.png')
    records[str(world_width)]={'width':width,'height':height,'left':left,'right':right,'top':top,'floor':floor,'leafWidth':leaf_width}
(OUT/'geometry.json').write_text(json.dumps(records,indent=2)+'\n')
print(json.dumps(records))
