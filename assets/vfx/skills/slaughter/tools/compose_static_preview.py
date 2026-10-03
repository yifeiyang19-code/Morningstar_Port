from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source'
PROJECT=R.parents[3]
base=S/'phantom-flight-live-reference.png'
back=Image.open(base).convert('RGBA');assert back.size==(1920,1080)
layer=Image.new('RGBA',back.size)
meta=json.loads((D/'support-static-assets.json').read_text(encoding='utf-8'))
byid={s['id']:s for s in meta['sheets']}
placed=[]
def put(name,x,y,alpha=1):
 im=Image.open(D/(name+'.png')).convert('RGBA')
 if alpha!=1:
  a=np.array(im);a[:,:,3]=np.round(a[:,:,3]*alpha).astype(np.uint8);im=Image.fromarray(a)
 pivot=byid[name]['pivot'];layer.alpha_composite(im,(x-pivot['x'],y-pivot['y']))
 placed.append({'id':name,'pivotCanvas':[x,y],'opacity':alpha})
# Original source silhouettes are reused without recolouring or generated anatomy.
for color,x,opacity in [('purple',594,64),('green',740,96)]:
 src=PROJECT/('assets/images/rework/'+color+'_melee_original_pixels_v1.png')
 im=Image.open(src).convert('RGBA').crop((5*128,0,6*128,128)).resize((256,256),Image.Resampling.NEAREST)
 a=np.array(im);a[:,:,3]=(a[:,:,3].astype(np.uint16)*opacity//255).astype(np.uint8);a[a[:,:,3]==0]=0
 ghost=Image.fromarray(a);ghost.save(D/('ghost-'+color+'-static.png'))
 layer.alpha_composite(ghost,(x-128,556-224))
 placed.append({'id':'ghost-'+color,'pivotCanvas':[x,556],'sourceFrame':5,'pivot':[128,224],'opacity':opacity/255,'source':str(src),'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'sourceClassification':'direct-use','frameCount':1})
put('speed-lines-green',398,472,.65)
put('speed-lines-purple',934,473,.85)
put('ground-dust',941,557)
put('ground-rain',938,557)
# Contact samples on the real cargo silhouette and player parry point.
put('terrain-cut-purple',1796,489)
put('terrain-sparks',1796,489)
put('hit-slash-green',1836,525)
put('parry-sparks',972,529,.8)
result=Image.alpha_composite(back,layer).convert('RGB');result.save(D/'phantom-static-composite.png')
Image.fromarray(np.round(np.array(result).astype(float)@np.array([.2126,.7152,.0722])).astype(np.uint8)).save(D/'phantom-static-gray.png')
layer.save(D/'phantom-static-overlay.png')
(D/'phantom-static-preview.json').write_text(json.dumps({'date':'2026-10-03','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'canvas':[1920,1080],'zoom':.48,'scale':{'numerator':25,'denominator':12},'base':str(base),'baseSha256':hashlib.sha256(base.read_bytes()).hexdigest(),'kind':'Supplementary-effect static material composite on untouched historical actual-game screenshot. Shows multiple phases together; not a new integrated runtime screenshot.','files':['draft/phantom-static-composite.png','draft/phantom-static-gray.png'],'placements':placed,'sourceSummary':{'directUse':'Two one-frame ghosts derived from existing original mechs at integer2 canvas size','new':'Ten one-frame reference-edited supplementary textures; palette variants included'},'missing':['User static visual confirmation','Animation frames','Formal manifest and runtime integration authorization']},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('phantom-static-composite.png 1920x1080; all original artwork untouched')
