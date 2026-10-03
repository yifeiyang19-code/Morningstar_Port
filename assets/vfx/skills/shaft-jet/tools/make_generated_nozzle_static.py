from pathlib import Path
import argparse, json, shutil, hashlib
import numpy as np
from PIL import Image
PKG=Path(__file__).resolve().parents[1]
SOURCE=PKG/'source/generated-nozzle-source.png'
OUT=PKG/'draft/generated-nozzle-static.png'
REFS=[PKG/'pressure-base-grate.png',PKG/'draft/steam-root-static.png']
ALPHA=np.array([0,64,128,192,255],np.int16)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def read_palette(file):
 a=np.asarray(Image.open(file).convert('RGBA'));return np.unique(a[a[:,:,3]>0,:3],axis=0)
WEST=read_palette(PKG/'palettes/west.png');HEAT=read_palette(PKG/'palettes/steam-neutral-heat.png')
COLD=np.array([(0,1,4),(15,25,31),(31,41,44),(32,56,72),(48,63,67),(68,92,108),(96,103,104),(144,151,151)],np.uint8)
RED=np.array([(90,34,23),(106,47,34),(124,60,46),(146,71,51)],np.uint8)
HOT=np.concatenate([HEAT,RED],axis=0)
if not {tuple(x) for x in COLD}|{tuple(x) for x in RED} <= {tuple(x) for x in WEST}:raise ValueError('Chosen metal colours must exist in locked west palette')
def quant_rgb(rgb,palette):
 u,inv=np.unique(rgb.reshape(-1,3),axis=0,return_inverse=True);d=((u[:,None,:].astype(np.int32)-palette[None,:,:].astype(np.int32))**2).sum(2)
 return palette[d.argmin(1)][inv].reshape(rgb.shape)
def rect(box):return {'x':int(box[0]),'y':int(box[1]),'width':int(box[2]-box[0]),'height':int(box[3]-box[1])}
def make(generated=None):
 if (PKG/'draft/generated-nozzle-preview.json').exists() and json.loads((PKG/'draft/generated-nozzle-preview.json').read_text(encoding='utf-8')).get('status')=='user-approved':
  raise SystemExit('Approved nozzle pixels are locked; prepare a separate candidate.')
 if generated:
  p=Path(generated).resolve()
  if p!=SOURCE.resolve():shutil.copyfile(p,SOURCE)
 before={str(f.relative_to(PKG)):sha(f) for f in REFS}
 raw=Image.open(SOURCE).convert('RGBA');a=np.asarray(raw);r,g,b=[a[:,:,i].astype(int) for i in range(3)]
 # Find the authored hottest horizontal opening, excluding lifted cold metal lips.
 hot=(a[:,:,3]>128)&(r>=225)&(g>=190)&(b>=100)&(r-b>=10)
 peak=int(np.argmax(hot.sum(1)));band=hot[max(0,peak-20):min(raw.height,peak+21)]
 cols=np.flatnonzero(band.sum(0)>=5)
 if len(cols)<2:raise ValueError('Cannot locate authored hot floor opening')
 left,right=int(cols[0]),int(cols[-1]+1);opening=right-left;anchor=((left+right)/2,peak);k=86/opening
 size=(round(raw.width*k),round(raw.height*k));native=raw.resize(size,Image.Resampling.LANCZOS);q=np.array(native);rgb=q[:,:,:3]
 warm=(rgb[:,:,0].astype(int)>rgb[:,:,2].astype(int)+12)&(rgb[:,:,0].astype(int)>=rgb[:,:,1].astype(int))
 metal=quant_rgb(rgb,COLD);heat=quant_rgb(rgb,HOT);metal[warm]=heat[warm]
 lum=rgb.dot(np.array([.2126,.7152,.0722]));whitehot=warm&(lum>=240)&(q[:,:,3]>128)
 metal[whitehot]=np.array([255,255,245],np.uint8)
 q[:,:,:3]=metal;q[:,:,3]=ALPHA[np.abs(q[:,:,3].astype(np.int16)[:,:,None]-ALPHA).argmin(2)];q[q[:,:,3]==0]=0
 offset=(round(48-anchor[0]*k),round(32-anchor[1]*k));out=Image.new('RGBA',(96,48));out.alpha_composite(Image.fromarray(q,'RGBA'),offset);out.save(OUT)
 oa=np.asarray(out);colors={tuple(x[:3]) for x in oa.reshape(-1,4) if x[3]};allowed={tuple(x) for x in WEST}|{tuple(x) for x in HEAT};alphas=set(np.unique(oa[:,:,3]).tolist())
 mappedleft=round(left*k)+offset[0];mappedright=round(right*k)+offset[0]
 if mappedright-mappedleft!=86:raise ValueError('Native net opening width must be exactly 86')
 meta={'id':'generated-nozzle-static','packageId':'skills.shaft-jet','date':'2026-10-03','scope':'temporary-generated-floor-nozzle-static-candidate','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'classification':'new','frameCount':1,'candidateState':'eruption-white-hot','file':'draft/generated-nozzle-static.png','frameWidth':96,'frameHeight':48,'pivot':{'x':48,'y':32},'floorTopAnchor':{'x':48,'y':32},'bounds':rect(out.getbbox()),'scale':{'numerator':25,'denominator':12},'alphaMode':'blended','blendMode':'normal','stretch':'none','opening':{'leftCanvas':mappedleft,'rightCanvasExclusive':mappedright,'netCanvasWidth':86,'nominalWorldWidth':180,'visualWorldWidth':86*25/12,'rounding':'180 world × 0.48 = 86.4, native opening rounded to86. Gameplay range is unchanged.'},'requestedLifecycle':{'start':'Only at each column starting floor; generated temporary torn/melted floor opening, never a permanent map installation','warning':'red-hot grate-like strip slits','eruption':'brightest yellow-white mouth, parent combines with approved root vapor','cooldown':'darken for1–2s then disappear','implementedHere':'One static white-hot candidate only; no animation/gameplay timers or lifetime logic'},'contentPolicy':{'steamColumnIncluded':False,'permanentInstallationFrameIncluded':False,'nozzleHardwareIncluded':False,'mechIncluded':False,'codeDrawnArtShapes':False,'coolFloorLipPixels':'west subset','heatPixels':'steam-neutral-heat plus deep red west subset'},'source':{'file':'source/generated-nozzle-source.png','rawSize':list(raw.size),'sha256':sha(SOURCE),'tool':'built-in imagegen reference edit','classification':'new','promptSummary':'参考现有压力格栅与已通过根部热芯，改为被压力顶裂/熔开的临时楼板破口：红热条缝、黄白最亮中心与少量翘起熔边；无蒸汽柱、永久安装框、紫光或水花。','references':[{'file':str(f.relative_to(PKG)).replace('\\','/'),'sha256':before[str(f.relative_to(PKG))]} for f in REFS]},'offlineCleanup':{'uniformScale':k,'uniformScaleFraction':{'numerator':86,'denominator':opening},'resizedSourceSize':list(size),'sourceOpening':{'left':left,'rightExclusive':right,'bandPeakY':peak},'sourceFloorAnchor':{'x':anchor[0],'y':anchor[1]},'nativePlacement':{'x':offset[0],'y':offset[1]},'outerSourceRimCroppedToCell':True,'note':'Uniform source scaling calibrates the hot opening to86px; source metal/cracks beyond the96px cell are cropped, never axis-stretched or newly drawn.'},'paletteFiles':['palettes/west.png','palettes/steam-neutral-heat.png'],'alphaLevels':ALPHA.tolist(),'validation':{'netOpening86':mappedright-mappedleft==86,'palettePixelsOutside':len(colors-allowed),'alphaOutsidePolicy':sorted(alphas-set(ALPHA.tolist())),'actualColorCount':len(colors),'actualAlphaLevels':sorted(alphas),'referenceHashUnchanged':all(sha(f)==before[str(f.relative_to(PKG))] for f in REFS),'runtimeMax2048':True,'rootVaporCompositePending':True}}
 (PKG/'draft/generated-nozzle-static.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({'file':str(OUT),'bounds':meta['bounds'],'pivot':meta['pivot'],'opening':meta['opening'],'validation':meta['validation']},ensure_ascii=False))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--generated');args=parser.parse_args();make(args.generated)