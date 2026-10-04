from pathlib import Path
import json
import shutil
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GENERATED = Path('C:/Users/yifei/.codex/generated_images/01a0fe12-6b9d-7a62-b6d6-91959be6d61f/exec-6b7d7aba-77f4-4cd3-8203-095cf6a0da4f.png')
REFERENCES = [(GENERATED, 'steam-floor-generated.png'),
 (ROOT/'pressure-base-grate.png', 'steam-floor-grate-reference.png'),
 (Path('C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/boss-vfx/assets/vfx/common/steam/steam-smoke.png'), 'steam-floor-smoke-reference.png')]
for original, name in REFERENCES:
    target = ROOT/'source'/name
    if not target.exists(): shutil.copy2(original, target)

NEUTRAL = list(Image.open(ROOT/'palettes/steam-neutral-heat.png').convert('RGB').getdata())
STEAM = NEUTRAL[:9]
HEAT = NEUTRAL[9:13]
WEST = list(Image.open(ROOT/'palettes/west.png').convert('RGB').getdata())
PALETTE = STEAM + HEAT + WEST
swatch = Image.new('RGB',(len(PALETTE),1))
swatch.putdata(PALETTE)
swatch.save(ROOT/'source/steam-floor-palette.png')

raw = Image.open(ROOT/'source/steam-floor-generated.png').convert('RGBA')
assert raw.size == (1916,821), raw.size
# One uniform offline reduction is shared by both complete authored halves.
# Rigid outward translation widens the originally generated central opening
# to the existing86px jet envelope without stretching or inventing art pixels.
reduced = raw.resize((280,120), Image.Resampling.NEAREST)
left = reduced.crop((0,0,140,120))
right = reduced.crop((140,0,280,120))
placed = Image.new('RGBA',(336,144))
placed.paste(left,(1,1))
placed.paste(right,(195,1))
a = np.array(placed)
rgb = a[:,:,:3].astype(np.int32)
r,g,b = rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
visible = a[:,:,3] >= 160
# Metal is blue/chromatic and dark. Steam is neutral-to-warm, not cyan.
steam_mask = visible & ((b-r)<25) & (r >= 70) & (r <= g+36)
heat_mask = visible & (r > g+36) & (r > b+42)
metal_mask = visible & ~steam_mask & ~heat_mask
out = np.zeros_like(a)

def map_bank(mask, bank, alpha_levels):
    if not mask.any():return
    candidates=np.array(bank,dtype=np.int32)
    index=((rgb[mask,None,:]-candidates[None,:,:])**2).sum(axis=2).argmin(axis=1)
    out[mask,:3]=candidates[index].astype(np.uint8)
    out[mask,3]=np.array(alpha_levels,dtype=np.uint8)[index]

map_bank(steam_mask,STEAM,[64,64,64,128,128,128,192,192,192])
map_bank(heat_mask,HEAT,[192,192,192,192])
map_bank(metal_mask,WEST,[255]*len(WEST))
image = Image.fromarray(out,'RGBA')
path = ROOT/'draft/steam-floor-static.png'
image.save(path)
allowed = set(PALETTE)
colours = {tuple(p[:3]) for p in out.reshape(-1,4) if p[3]}
assert colours <= allowed
assert set(np.unique(out[:,:,3])) <= {0,64,128,192,255}
assert not out[72,125:210,3].any(), 'Floor crossing must leave the existing86px center envelope open'
assert not out[:,145:191,3].any(), 'Continuous central core passage must remain transparent'
print(json.dumps({'output':str(path),'size':image.size,'frameCount':1,'pivot':[168,72],
 'bounds':image.getbbox(),'alpha':sorted(map(int,np.unique(out[:,:,3]))),'colourCount':len(colours),
 'palette':'source/steam-floor-palette.png','centralClearAtFloor':[125,210],
 'continuousCorePassage':[145,191],'sourceSize':raw.size,'uniformReduction':[280,120],
 'halfTranslations':{'left':[1,1],'right':[195,1]},
 'nativeFloorY':72,'steamPixels':int(steam_mask.sum()),'heatPixels':int(heat_mask.sum()),
 'metalPixels':int(metal_mask.sum()),'authorisation':'static draft only, not approved for integration'},ensure_ascii=False))
