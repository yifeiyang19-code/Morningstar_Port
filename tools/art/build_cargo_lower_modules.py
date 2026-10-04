"""Offline image cropping/repetition only: no procedural painted lines or shapes."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageEnhance
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets/images/rework/cargo-lower-final';OUT.mkdir(parents=True,exist_ok=True)
PAL=Image.new('P',(1,1));PAL.putpalette(np.array(Image.open(ROOT/'assets/palettes/cargo-concept.png').convert('RGB')).reshape(-1,3)[:256].reshape(-1).tolist())
records=[]
def save(name,im,source,states='intact'):
 im=im.convert('RGBA');alpha=im.getchannel('A');rgb=im.convert('RGB').quantize(palette=PAL,dither=Image.Dither.NONE).convert('RGBA');rgb.putalpha(alpha);rgb.save(OUT/(name+'.png'))
 records.append(dict(name=name,file=name+'.png',pixels=list(im.size),source=source,method='existing image crop / uniform offline downscale / repeat; no line drawing',states=states))
def crop(file,box):return Image.open(ROOT/file).convert('RGBA').crop(box)
kit='assets/images/rework/full-port/west-cargo-kit-v2.png'
concept='docs/map-rework/cargo-whole/art-direction/Cargo-lower-material-concept.png'
atlas=Image.open(ROOT/'assets/images/rework/production-study-v1/cargo-short-atlas.png').convert('RGBA')
parts=json.loads((ROOT/'assets/images/rework/production-study-v1/parts.json').read_text())['parts']
for color,name in [('blue','boxBlue'),('red','boxRed'),('yellow','boxYellow'),('damaged','boxDamaged')]:
 x,y,w,h=parts[name]['rect'];im=atlas.crop((x,y,x+w,y+h));bbox=im.getchannel('A').point(lambda x:255 if x>64 else 0).getbbox();im=im.crop(bbox)
 im=im.resize((round(im.width*123/im.height),123),Image.Resampling.LANCZOS)
 # Same pixel pitch and same corner dimensions across every size assembled at runtime.
 if color=='yellow':im=ImageEnhance.Brightness(im).enhance(.82)
 if color=='red':im=ImageEnhance.Brightness(im).enhance(1.1)
 if color=='blue':im=ImageEnhance.Brightness(im).enhance(1.0)
 save('crate-'+color,im,'production cargo atlas: '+name,'damaged' if color=='damaged' else 'intact')
# Crops from the approved camera concept retain its fabrication scale.
save('beam',crop(concept,(606,616,832,650)),concept+' beam web and lip')
save('joint',crop(concept,(538,617,584,650)),concept+' beam/column joint')
save('wall',crop(concept,(180,565,300,671)),concept+' quiet wall panel')
save('post',crop(kit,(846,668,957,943)).resize((31,77),Image.Resampling.LANCZOS),kit+' shaft, uniformly reduced')
save('foot',crop(kit,(789,943,1019,979)).resize((42,7),Image.Resampling.LANCZOS),kit+' foot, uniformly reduced')
save('lamp',crop('assets/images/rework/full-port/interior-kit-v1.png',(1286,565,1390,668)).resize((30,30),Image.Resampling.LANCZOS),'interior-kit-v1 lamp')
halo=Image.open(r'C:/Users/yifei/.codex/generated_images/01a0db44-7c4c-7113-b5f0-7fcfba408cdf/exec-84358485-8618-47d8-8328-6d905401e862.png').convert('RGBA').resize((128,128),Image.Resampling.LANCZOS)
save('halo',halo,'imagegen: round amber transparent halo derived from approved concept')
(OUT/'manifest.json').write_text(json.dumps(dict(status='implemented pending live visual review',approvedDirection='2026-09-29 Cargo lower material concept',pixelScale='25/12',scope=[3232,4096,4000,2250],modules=records),ensure_ascii=False,indent=2),encoding='utf-8')
print('Saved',len(records),'image modules to',OUT)
