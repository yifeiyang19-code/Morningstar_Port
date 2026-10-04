from pathlib import Path
import argparse, json, hashlib, shutil
import numpy as np
from PIL import Image

PKG=Path(__file__).resolve().parents[1]
SOURCE=PKG/'source/propulsion'
DRAFT=PKG/'draft/propulsion'
for p in [SOURCE,DRAFT]:p.mkdir(parents=True,exist_ok=True)
PALETTEFILE=PKG/'palettes/blue-energy.png'
pa=np.asarray(Image.open(PALETTEFILE).convert('RGBA'))
PALETTE=np.unique(pa[pa[:,:,3]>0,:3],axis=0)
ALPHA=np.array([0,64,128,192,255],np.int16)
REFS=[PKG/'layers/blue-trail-light.png',PKG/'source/blue-idle-original.png']
CONFIG={
 'charge':{'cell':(144,96),'pivot':(120,48),'length':112,'summary':'蓝白工业像素推进器蓄力：右侧喷口、向左短压缩锥喷焰；参考既有蓝拖尾与原蓝机体，真透明，不绘制机体或喷口硬件。'},
 'dash':{'cell':(384,120),'pivot':(360,60),'length':344,'summary':'蓝白工业像素推进器冲刺：右侧喷口、向左长细尖气流；白芯、收束蓝外焰、少量后向碎光；参考既有蓝拖尾与原蓝机体，真透明，不绘制机体。'}}
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def rgb_quant(rgb):
 u,inv=np.unique(rgb.reshape(-1,3),axis=0,return_inverse=True)
 d=((u[:,None,:].astype(np.int32)-PALETTE[None,:,:].astype(np.int32))**2).sum(2)
 return PALETTE[d.argmin(1)][inv].reshape(rgb.shape)
def rect(box):return {'x':int(box[0]),'y':int(box[1]),'width':int(box[2]-box[0]),'height':int(box[3]-box[1])}
def export(state,generated=None):
 conf=CONFIG[state];src=SOURCE/f'thruster-{state}-generated.png'
 if generated:
  generated=Path(generated).resolve()
  if generated!=src.resolve():shutil.copyfile(generated,src)
 if not src.exists():raise FileNotFoundError(src)
 raw=Image.open(src).convert('RGBA');a=np.asarray(raw);mask=a[:,:,3]>32
 if not mask.any():raise ValueError('Empty source effect')
 yy,xx=np.nonzero(mask);box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));crop=raw.crop(box);c=np.asarray(crop)
 # The artist-authored aperture is the rightmost plume section. No additional painted pixels.
 ys,xs=np.nonzero((c[:,:,3]>=192)&(np.indices(c.shape[:2])[1]>=int(crop.width*.95)))
 ey=float(np.median(ys)) if len(ys) else (crop.height-1)/2
 ex=crop.width-1;px,py=conf['pivot'];cw,ch=conf['cell']
 k=min(conf['length']/max(1,ex),(py-8)/max(1,ey),(ch-py-8)/max(1,crop.height-1-ey))
 size=(max(1,round(crop.width*k)),max(1,round(crop.height*k)))
 small=crop.resize(size,Image.Resampling.LANCZOS);q=np.array(small)
 q[:,:,:3]=rgb_quant(q[:,:,:3]);q[:,:,3]=ALPHA[np.abs(q[:,:,3].astype(np.int16)[:,:,None]-ALPHA).argmin(2)];q[q[:,:,3]==0]=0
 scaled_ex=size[0]-1;scaled_ey=min(size[1]-1,round(ey*k));placement=(px-scaled_ex,py-scaled_ey)
 if placement[0]<0 or placement[1]<0 or placement[0]+size[0]>cw or placement[1]+size[1]>ch:raise ValueError('Uniform source placement would clip authored flame')
 out=Image.new('RGBA',(cw,ch));out.alpha_composite(Image.fromarray(q,'RGBA'),placement)
 dest=DRAFT/f'thruster-{state}.png';out.save(dest)
 oa=np.asarray(out);colours={tuple(x[:3]) for x in oa.reshape(-1,4) if x[3]>0};allowed={tuple(x) for x in PALETTE};alphas=set(np.unique(oa[:,:,3]).tolist())
 meta={'id':f'thruster-{state}','packageId':'skills.scare','date':'2026-10-03','scope':'static-propulsion-candidate','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'socketsPending':True,'classification':'new','frameCount':1,'file':str(dest.relative_to(PKG)).replace('\\','/'),'frameWidth':cw,'frameHeight':ch,'pivot':{'x':px,'y':py},'emissionAnchor':{'x':px,'y':py},'bounds':rect(out.getbbox()),'scale':{'numerator':25,'denominator':12},'alphaMode':'blended','blendMode':'normal','direction':'mech-right / exhaust-left; can mirror as a bitmap','alphaLevels':ALPHA.tolist(),'palette':'palettes/blue-energy.png','stretch':'none','socketNote':'Texture emission anchor only; no mech pose socket confirmed, do not infer exact attachment coordinates. Parent handles formal camera composition and any color variants.','source':{'file':str(src.relative_to(PKG)).replace('\\','/'),'sha256':sha(src),'rawSize':list(raw.size),'sourceBounds':rect(box),'sourceEmissionAnchor':{'x':box[0]+ex,'y':box[1]+ey},'tool':'built-in imagegen reference edit','promptSummary':conf['summary'],'references':[{'file':str(r.relative_to(PKG)).replace('\\','/'),'sha256':sha(r)} for r in REFS]},'offlineCleanup':{'uniformScale':k,'nativeResizedSize':list(size),'placement':{'x':placement[0],'y':placement[1]},'sourceAnchorMappedToFixedPivot':True,'newShapesOrLinesDrawn':False},'validation':{'palettePixelsOutside':len(colours-allowed),'alphaOutsidePolicy':sorted(alphas-set(ALPHA.tolist())),'actualAlphaLevels':sorted(alphas),'allCornersTransparent':all(oa[y,x,3]==0 for x,y in [(0,0),(cw-1,0),(0,ch-1),(cw-1,ch-1)]),'nativeFrameMaximum2048':max(cw,ch)<=2048,'sourceAspectRatioPreserved':True,'mechOrExistingVfxEdited':False}}
 (DRAFT/f'thruster-{state}.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({'state':state,'file':str(dest),'bounds':meta['bounds'],'pivot':meta['pivot'],'source':str(src),'rawSize':list(raw.size),'validation':meta['validation']},ensure_ascii=False))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--charge');ap.add_argument('--dash');args=ap.parse_args()
 for state in CONFIG:export(state,getattr(args,state))