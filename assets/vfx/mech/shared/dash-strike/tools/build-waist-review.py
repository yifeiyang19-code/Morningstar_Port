"""Requested x6 waist closeup only; no new whole-body review board."""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image,ImageDraw,ImageFont
P=Path.cwd()/'assets/vfx/mech/shared/dash-strike'
repair=json.loads((P/'source/waist-repair.json').read_text(encoding='utf-8'))
records=json.loads((P/'source/keypose-rig.json').read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
names=['a0','dash','brake'];crop=(60,74,103,102);factor=6
board=Image.new('RGB',(1500,868),(231,235,239));d=ImageDraw.Draw(board)
font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
d.text((22,18),'蓝色机体 · 腰髋接合修补 ×6',font=font(27),fill=(27,44,59))
d.text((22,60),'方向已通过：A0 后移3px / B 前倾6° / D 后仰6°；只修接缝，炮口与喷口不变。',font=font(18),fill=(67,88,107))
cols=['已通过悬浮帧','修前','修后','修前 · 黑剪影','修后 · 黑剪影']
for c,lab in enumerate(cols):d.text((22+c*296,99),lab,font=font(19),fill=(40,61,78))
ref=Image.open(P/'blue-hover-reference.png').convert('RGBA');checks={}
for i,n in enumerate(names):
 before=Image.open(P/repair['beforeFiles'][n]).convert('RGBA');after=Image.open(P/f'blue-{n}.png').convert('RGBA')
 def silhouette(im):
  z=Image.new('RGBA',im.size);z.putalpha(im.getchannel('A'));return z
 imgs=[ref,before,after,silhouette(before),silhouette(after)]
 y=142+i*225
 for j,im in enumerate(imgs):
  x=22+j*296;d.rectangle((x-3,y-3,x+261,y+171),fill=(249,250,251),outline=(187,198,208),width=1)
  z=im.crop(crop).resize((258,168),Image.Resampling.NEAREST);board.paste(z,(x,y),z)
 d.text((22,y+180),{'a0':'A0 蓄力','dash':'B 悬浮冲刺','brake':'D 急停'}[n],font=font(18),fill=(35,60,79))
 old=np.array(before);new=np.array(after);delta=np.any(old!=new,axis=2)
 positions={(int(x),int(y)) for y,x in np.argwhere(delta)}
 expected={tuple(e['position']) for e in repair['edits'][n]}
 assert positions==expected
 for e in repair['edits'][n]:assert after.getpixel(tuple(e['position']))==tuple(e['rgba'])
 r=next(r for r in records if r['id']==n)
 assert r['spec']==repair['beforePoseRecords'][n]['spec']
 assert r['sockets']==repair['beforePoseRecords'][n]['sockets']
 assert r['barrelShift']==repair['beforePoseRecords'][n]['barrelShift']
 # The known central thigh negative shape is inherited anatomy, not the belt pinhole.
 dx,dy=r['spec']['legsShift'];original=np.array(ref)
 thigh=[(x,y) for y in range(86,95) for x in range(78,85) if original[y,x,3]==0]
 preserved=all(new[y+dy,x+dx,3]==0 for x,y in thigh if (x+dx,y+dy) not in expected and old[y+dy,x+dx,3]==0)
 assert preserved
 checks[n]={'changedPixels':len(positions),'onlyListedDarkRepairsAndStrayCleanup':True,'outsideRepairDifferencePixels':0,'upperTransformUnchanged':True,'socketsUnchanged':True,'horizontalBarrelTranslationUnchanged':True,'normalThighNegativeSpacePreserved':True,'beforeSha256':sha(P/repair['beforeFiles'][n]),'afterSha256':sha(P/f'blue-{n}.png')}
d.text((22,830),'每个原像素 = 6×6 图像像素。原图中双腿之间的正常间隙保留；腰带小孔和接合裂缝已补闭。',font=font(17),fill=(66,87,105))
board.save(P/'source/waist-closeup-review.png')
report={'date':'2026-10-03','status':'implemented-awaiting-review','review':'source/waist-closeup-review.png','cropSourceRect':list(crop),'sourcePixelScale':6,'reference':'blue-hover-reference.png','fullBodyBoardRegenerated':False,'frames':checks,'approvalScope':'Minimal accepted hover basis and horizontal barrel approved; waist closeup pending.'}
(P/'source/waist-repair-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
m=json.loads((P/'manifest.json').read_text(encoding='utf-8'));m['review']['waistRepair']='source/waist-repair.json';m['review']['waistChecks']='source/waist-repair-checks.json';m['review']['cropSourceRect']=list(crop)
(P/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('PASS waist only:', {n:checks[n]['changedPixels'] for n in names}, '/ unchanged poses, sockets and outside pixels / x6 before-after review.')
