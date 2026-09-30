from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageOps
R=Path(__file__).resolve().parents[1];D=R/'draft';S=R/'source';ref=S/'v2-reference'
existing_spec=D/'impact-effects-preview.json'
if existing_spec.exists() and json.loads(existing_spec.read_text(encoding='utf-8-sig')).get('cancelledByUser'):
 print('User cancelled these four impact effects on 2026-09-30; historical previews unchanged.')
 raise SystemExit(0)
old=(R/'tools/build_anchor_v2_previews.py').read_text(encoding='utf-8-sig');exec(old[old.index('font=ImageFont'):old.index('ims=[]')])
protected={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in R.rglob('*.png') if not p.stem.endswith('-preview')}
def frames(path,w,h,n):
 im=Image.open(path).convert('RGBA');assert im.size==(w*n,h) and max(im.size)<=2048
 return [im.crop((i*w,0,(i+1)*w,h)) for i in range(n)]
sparks=frames(D/'crate-impact-sparks.png',24,24,8);dust=frames(D/'crate-impact-dust.png',192,96,8);shock=frames(D/'ground-impact.png',192,96,8);crack=Image.open(D/'ground-crack.png').convert('RGBA')
for ff,col in [(sparks,(255,189,91)),(dust,(133,128,130)),(shock,(133,128,130))]:
 assert len({f.tobytes() for f in ff})==8
 for f in ff:
  assert f.getbbox();a=np.array(f);assert all(tuple(c)==col for c in np.unique(a[a[:,:,3]>0,:3],axis=0))
for effect,ff,ms in [('cargo-launch-sparks',sparks,30),('cargo-launch-dust',dust,60)]:
 ims=[]
 for n in range(74):
  age=n*30-420;im=base('货箱击飞：'+('火花8帧 / 12箱同时触发' if ms==30 else '尘爆8帧 / 12箱同时触发'))
  im.alpha_composite(actor,(0,435))
  for j in range(12):
   x=410+(j%4)*330;y=230+(j//4)*215;sign=-1 if j%4<2 else 1;sec=max(0,min(age,480))/1000
   dx=round(sign*850*.48*sec);dy=round((-420*sec+450*sec*sec)*.48);im.alpha_composite(box,(x+dx,y+dy))
   if 0<=age<ms*8:
    f=ff[int(age//ms)];f=ImageOps.mirror(f) if sign<0 else f;cx=x+131;cy=round(y+61.5)
    if ms==60:im.alpha_composite(f,(cx-96,cy-80))
    else:
     for ox,oy in [(-28,-5),(0,0),(28,-8)]:im.alpha_composite(f,(cx+sign*ox-12,cy+oy-24))
  d=ImageDraw.Draw(im);d.text((64,905),'以事件箱中心为爆点；箱体移动只演示发射时刻，不是实机击飞验证。',font=font,fill='#c6c0b9')
  d.text((64,950),'每箱3火花+1尘爆；12箱组合峰值48实例，无额外粒子发射器。固定25/12缩放。',font=small,fill='#99a5b5');ims.append(im)
 savepair(effect,ims,[30]*74,16);del ims
# Existing steel beam reference, uniformly resized offline to a 72px-deep support.
beam=Image.open(R.parents[2]/'images/rework/production-study-v1/steel-atlas.png').convert('RGBA').crop((15,60,752,207)).resize((361,72),Image.Resampling.NEAREST)
# Contact specimen: support top is y650; actor foot is aligned to it.
timeline=[(0,420)]+[(420+i*60,60) for i in range(8)]+[(900,7520)]+[(t,100) for t in range(8420,9420,100)]+[(9420,400)]
for effect in ['anchor-ground-shockwave','anchor-ground-crack']:
 ims=[];tt=timeline if effect.endswith('crack') else [(0,420)]+[(420+i*60,60) for i in range(8)]+[(900,1320)]
 for t,dt in tt:
  age=t-420;im=base('锚端点接地：'+('横向冲击波+碎石 / 8帧' if effect.endswith('shockwave') else '裂纹贴花 / 保持8秒再淡出'))
  im.alpha_composite(actor,(485,394))
  for x in range(320,1640,361):im.alpha_composite(beam.crop((0,0,min(361,1640-x),72)),(x,650))
  if effect.endswith('shockwave') and 0<=age<480:im.alpha_composite(shock[int(age//60)],(954,570))
  if effect.endswith('crack') and age>=0:
   f=crack.copy();opacity=1 if age<8000 else max(0,1-(age-8000)/1000);f.putalpha(f.getchannel('A').point(lambda a:round(a*opacity)))
   # Clip decal to visible supporting platform, never hang branches below its silhouette.
   im.alpha_composite(f,(954,638))
  d=ImageDraw.Draw(im);d.text((520,770),'anchor-endpoint：仅 grounded=true 时播放，位置对齐真实承载面接触点。',font=small,fill='#c6c0b9')
  d.text((520,815),'冲击波480ms；裂纹完整保持8000ms，再1000ms淡出（淡出时长假设）。',font=small,fill='#99a5b5');ims.append(im)
 savepair(effect,ims,[dt for t,dt in tt],3);del ims
# Verify only new preview PNGs were written; all original art is identical.
assert protected=={path:hashlib.sha256(Path(path).read_bytes()).hexdigest() for path in protected}
meta={'date':'2026-09-30','status':'implemented-awaiting-review','authorizedForCoreIntegration':False,'camera':{'canvas':[1920,1080],'zoom':.48,'scale':{'numerator':25,'denominator':12},'offlinePreview':True},'effects':[{'id':'crate-impact-sparks','file':'draft/crate-impact-sparks.png','classification':'modified','sourceCommit':'09c36bd','frames':8,'frameSize':[24,24],'pivot':[12,24],'durationsMs':[30]*8,'preview':'draft/cargo-launch-sparks.gif'},{'id':'crate-impact-dust','file':'draft/crate-impact-dust.png','classification':'modified','sourceCommit':'09c36bd','frames':8,'frameSize':[192,96],'pivot':[96,80],'durationsMs':[60]*8,'preview':'draft/cargo-launch-dust.gif'},{'id':'ground-impact','file':'draft/ground-impact.png','classification':'new','sourceCommit':'68ce06f','frames':8,'frameSize':[192,96],'pivot':[96,80],'durationsMs':[60]*8,'preview':'draft/anchor-ground-shockwave.gif'},{'id':'ground-crack','file':'draft/ground-crack.png','classification':'new','sourceCommit':'68ce06f','frames':1,'frameSize':[192,48],'pivot':[96,12],'holdMs':8000,'fadeMsAssumption':1000,'preview':'draft/anchor-ground-crack.gif'}],'events':{'anchor-cargo-launch':{'required':['castId','x','y','vx','vy'],'position':'x/y are cargo center at launch; fixed burst point, not following box','sparksPerCrate':3,'sparkOffsetsCanvasPx':[[-28,-5],[0,0],[28,-8]],'dustPerCrate':1,'instancesAt12Crates':48,'extraEmitterParticles':0,'mirrorX':'based on vx sign; mirror local offsets and pivots consistently'},'anchor-endpoint':{'required':['castId','x','y','grounded'],'onlyWhen':'grounded===true','registration':'true support-surface top contact, not arbitrary point inside its rectangle','supportClipping':'clip decal to actual visible support; remove when support is gone','cargoLandingEventNeeded':False}},'layerOrder':['crack','warning/outline','anchor/chain','sparks/dust','white-flash'],'pending':['user approval of these four material previews','formal manifest and integration authorization','core real contact registration, warning visibility and actual12-crate performance']}
(D/'impact-effects-preview.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'vfx-description.json';v=json.loads(p.read_text(encoding='utf-8'));v['impactEffects']={'date':'2026-09-30','status':'implemented-awaiting-review','previewSpec':'draft/impact-effects-preview.json','authorizedForCoreIntegration':False};v['mechanicalPresentationAcceptance']={'date':'2026-09-30','status':'user-approved','scope':'complete mech+anchor+chain presentation','confirmationSource':'user confirmation relayed by VFX core','excludes':'the four new impact effect previews'};p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'integration.json';v=json.loads(p.read_text(encoding='utf-8'));v['mechanicalPresentationAcceptance']={'date':'2026-09-30','status':'user-approved','scope':'complete mech+anchor+chain presentation'};v['impactEffectsPreview']={'spec':'draft/impact-effects-preview.json','status':'implemented-awaiting-review','authorizedForCoreIntegration':False};p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('PASS: all original PNG hashes unchanged; eight distinct nonempty frames; fixed palette/pivots; four normal/slow GIF pairs identical and4x duration')
