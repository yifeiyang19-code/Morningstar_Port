"""C2: reuse approved image parts at fixed pixel scale; no generated lines."""
from pathlib import Path
from PIL import Image
import json
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets/images/rework/cargo-c2-final';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets/images/rework/cargo-c1-final'
colors=list(Image.open(ROOT/'assets/palettes/cargo-concept.png').convert('RGB').get_flattened_data())
pal=Image.new('P',(1,1));pal.putpalette([v for color in colors[:256] for v in color])
def save(im,name):
    alpha=im.getchannel('A');im=im.convert('RGB').quantize(palette=pal,dither=Image.Dither.NONE).convert('RGBA');im.putalpha(alpha);im.save(OUT/(name+'.png'))
beam=Image.open(SRC/'gantry-beam.png').convert('RGBA')
beam=beam.resize((round(beam.width*54/beam.height),54),Image.Resampling.NEAREST)
# Short dedicated girder: keep end plates, crop central panel length, never stretch width.
out=Image.new('RGBA',(703,54));cap=60
out.paste(beam.crop((0,0,cap,54)),(0,0))
out.paste(beam.crop((cap,0,cap+703-2*cap,54)),(cap,0))
out.paste(beam.crop((beam.width-cap,0,beam.width,54)),(703-cap,0));save(out,'gantry-beam')
hoist=Image.open(SRC/'hoist.png').convert('RGBA');save(hoist.resize((150,round(hoist.height*150/hoist.width)),Image.Resampling.NEAREST),'hoist')
manifest={'status':'已实现待验收','approval':'2026-09-29 C2 concept and lower-left rework','pixelScale':'25/12','scope':[9100,2280,4000,2250],'newModules':[{'name':'gantry-beam','pixels':[703,54],'source':'../cargo-c1-final/gantry-beam.png','method':'uniform downsize then shorten dedicated centre web, preserving end plates','states':['intact']},{'name':'hoist','pixels':list(Image.open(OUT/'hoist.png').size),'source':'../cargo-c1-final/hoist.png','method':'uniform pixel downsize','states':['intact']}],'reuse':{'cargo-c1-final':['post','spreader','jaw-left','jaw-right','rope','load','wall'],'cargo-lower-final':['crate-blue','crate-red','crate-yellow','crate-damaged','lamp','halo']},'movingParts':['spreader','jaw-left','jaw-right','rope','load'],'states':{'clamp':['closed','opening','open with separate hinges'],'load':['suspended','falling','landed'],'damage':'Existing crate damage sprite; no new crane destruction mechanic'}}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('C2 dedicated beam and hoist created')
