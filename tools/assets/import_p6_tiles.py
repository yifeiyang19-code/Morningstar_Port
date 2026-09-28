"""Inventory supplied PNGs and prepare a lossless Tiled image collection.
Archive utility scripts are inventoried as data; never executed or installed.
"""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image,ImageDraw
from io import BytesIO
from collections import Counter
import hashlib,json,re,xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[2]
SOURCE=Path('C:/tile_generator/input_tiles.zip')
OUT=ROOT/'assets/tiles/p6-input';OUT.mkdir(parents=True,exist_ok=True)
DOC=ROOT/'docs/map-rework';items=[];other=[]
with ZipFile(SOURCE) as archive:
 files=sorted((i for i in archive.infolist() if not i.is_dir()),key=lambda i:([int(x) if x.isdigit() else x for x in re.split(r'(\d+)',i.filename)]))
 for entry in files:
  if not entry.filename.lower().endswith('.png'):
   other.append({'name':entry.filename,'bytes':entry.file_size});continue
  name=Path(entry.filename).name
  if name in [i['name'] for i in items]:raise ValueError('Duplicate output basename: '+name)
  content=archive.read(entry);im=Image.open(BytesIO(content)).convert('RGBA');im.load()
  target=OUT/name
  if target.exists() and target.read_bytes()!=content:raise ValueError('Do not overwrite differing imported tile: '+name)
  target.write_bytes(content)
  items.append({'id':len(items),'name':name,'width':im.width,'height':im.height,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest(),'pixelHash':hashlib.sha256(im.tobytes()).hexdigest(),'alpha':im.getextrema()[3][0]<255})
summary={'archive':str(SOURCE),'archiveSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'pngCount':len(items),'uniqueFiles':len(set(i['sha256'] for i in items)),'uniquePixelImages':len(set((i['width'],i['height'],i['pixelHash']) for i in items)),'sizes':dict(Counter(f"{i['width']}x{i['height']}" for i in items)),'notImported':other,'tiles':items}
(OUT/'manifest.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
tileset=ET.Element('tileset',version='1.10',tiledversion='1.11.0',name='Morningstar P6 supplied tiles',tilewidth=str(max(i['width'] for i in items)),tileheight=str(max(i['height'] for i in items)),tilecount=str(len(items)),columns='0')
ET.SubElement(tileset,'grid',orientation='orthogonal',width='32',height='32')
for item in items:
 tile=ET.SubElement(tileset,'tile',id=str(item['id']));ET.SubElement(tile,'image',width=str(item['width']),height=str(item['height']),source=item['name'])
ET.indent(tileset);ET.ElementTree(tileset).write(OUT/'Morningstar_P6_Input.tsx',encoding='utf-8',xml_declaration=True)
for page,start in enumerate(range(0,len(items),96),1):
 board=Image.new('RGB',(1024,960),(24,34,44));draw=ImageDraw.Draw(board)
 for offset,item in enumerate(items[start:start+96]):
  x=offset%8*128;y=offset//8*80;im=Image.open(OUT/item['name']).convert('RGBA');scale=min(2,64/im.height,112/im.width)
  thumb=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.NEAREST)
  board.paste(thumb,(x+8,y+2),thumb);draw.text((x+5,y+65),item['name'],fill=(210,224,233))
 board.save(DOC/f'P6-tiles-contact-{page}.png')
print(json.dumps({k:v for k,v in summary.items() if k!='tiles'},ensure_ascii=False,indent=2))
