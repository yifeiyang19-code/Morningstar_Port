from PIL import Image
from pathlib import Path
import numpy as np,json,wave
root=Path(__file__).resolve().parents[1]
orange=np.array([[55,17,15],[126,35,18],[225,55,21],[255,75,34],[255,151,54],[255,231,160]],dtype=np.uint8)
def clean(im):
 a=np.array(im.convert('RGBA'));rgb=a[:,:,:3].astype(float);index=((rgb[:,:,None,:]-orange[None,None,:,:])**2).sum(3).argmin(2);a[:,:,:3]=orange[index];a[:,:,3]=np.where(a[:,:,3]>=100,255,0);return Image.fromarray(a)
sheets=[];anims=[];data={}
def save(id,frames,pivot,layer='warning',blend='normal',stretch='none',loop=True,durations=None,alpha='binary'):
 w,h=frames[0].size;sheet=Image.new('RGBA',(w*len(frames),h));meta=[]
 for i,f in enumerate(frames):
  sheet.paste(f,(i*w,0));b=f.getbbox();meta.append({'frame':i,'bounds':{'x':b[0],'y':b[1],'width':b[2]-b[0],'height':b[3]-b[1]},'sockets':{},'contacts':[]})
 sheet.save(root/(id+'.png'));sheets.append(dict(id=id,file=id+'.png',frameWidth=w,frameHeight=h,columns=len(frames),rows=1,frameCount=len(frames),margin=0,spacing=0,scale={'numerator':25,'denominator':12},pivot={'x':pivot[0],'y':pivot[1]},mirrorX=False,alphaMode=alpha,blendMode=blend,layerRole=layer,stretch=stretch,palette='palettes/targeting.png'))
 anims.append(dict(id=id,sheet=id,frames=list(range(len(frames))),durationsMs=durations or [100]*len(frames),loop=loop,holdLast=not loop,markers=[]));data[id]=meta
r=Image.open(root/'source/reticle.png').convert('RGBA');ret=[clean(r.crop((i*543,90,(i+1)*543,633)).resize((144,144),Image.Resampling.NEAREST)) for i in range(4)];save('reticle',ret,(72,72))
count=[]
for size in [120,96,72,48]:
 im=Image.new('RGBA',(144,144));im.paste(ret[0].resize((size,size),Image.Resampling.NEAREST),((144-size)//2,)*2);count.append(im)
save('countdown',count,(72,72),loop=False)
b=Image.open(root/'source/beam.png').convert('RGBA');beams=[]
for cx in [213,450,696,942]:beams.append(clean(b.crop((cx-68,0,cx+68,1360)).resize((24,240),Image.Resampling.NEAREST)))
save('beam',beams,(12,240))
# Repeat short strips sampled from the warning beam; no newly drawn line artwork.
strips=[f.crop((6,108,18,132)).transpose(Image.Transpose.ROTATE_90) for f in beams];save('range-strip',strips,(0,6))
src=Image.open(root/'source/shadow.png').convert('RGBA').crop((40,545,1210,810)).resize((240,60),Image.Resampling.NEAREST);a=np.array(src);alpha=a[:,:,3].astype(float);alpha[alpha<28]=0;alpha=np.minimum(255,np.round(alpha/220*8)/8*255).astype('uint8');a[:,:,:3]=[19,37,61];a[:,:,3]=alpha;shade=Image.fromarray(a);save('shadow',[shade],(120,30),'shadow','multiply','x',alpha='blended')
# Extend the existing shadow's center scanline; this is a texture-derived soft-edge dimming band.
strip=shade.crop((0,29,240,30)).resize((240,24),Image.Resampling.NEAREST);save('space-dim',[strip],(120,24),'shadow','multiply','xy',alpha='blended')
colors=np.concatenate([orange,np.array([[19,37,61]],dtype=np.uint8)]);Image.fromarray(colors[None,:,:]).save(root/'palettes/targeting.png')
manifest=dict(schemaVersion=1,packageId='common.targeting',kind='common',status='user-approved',sheets=sheets,animations=anims,frameData=data,audio=[],sources=[dict(files=[s['file'] for s in sheets],classification='modified',origin='Existing blast.png, purple_warning.png and owned CraftPix smoke reference; built-in imagegen reference edits',license='project-reference plus generated derivative',changes='Equal-cell extraction; nearest grid reduction; locked palette; alpha cleanup; derived range strip, offline countdown sizes, shadow center-row dim band')],approvals=[dict(date='2026-09-29',scope='清道夫寻找/锁定首个实机切片：橙红扫描束、空心准星、范围提示、四档倒计时及当前冷蓝阴影/空间遮暗；不含整招、斜坡/移动箱实机覆盖或主观音效听感',status='user-approved')])
audio_source=root.parents[2]/'audio/drone_locking_beep_clean.wav'
with wave.open(str(audio_source),'rb') as wav:
 rate=wav.getframerate();channels=wav.getnchannels();raw=np.frombuffer(wav.readframes(wav.getnframes()),dtype='<i2').reshape(-1,channels).astype(float)
energy=np.max(np.abs(raw),axis=1);active=np.flatnonzero(energy>energy.max()*.08);start=int(active[0]) if len(active) else 0
clip=raw[start:start+int(rate*.08)].copy();fade=min(int(rate*.008),len(clip)//2);clip[:fade]*=np.linspace(0,1,fade)[:,None];clip[-fade:]*=np.linspace(1,0,fade)[:,None]
with wave.open(str(root/'target-tick.wav'),'wb') as wav:
 wav.setnchannels(channels);wav.setsampwidth(2);wav.setframerate(rate);wav.writeframes(np.clip(clip,-32768,32767).astype('<i2').tobytes())
manifest['audio']=[dict(id='tick',file='target-tick.wav',loop=False,gain=.14)]
manifest['sources'].append(dict(files=['target-tick.wav'],classification='modified',origin='assets/audio/drone_locking_beep_clean.wav',license='existing-project-asset',changes='80ms active excerpt with 8ms fades; no overlapping long beeps'))
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('wrote',len(sheets),'sheets;',sum(s['frameCount'] for s in sheets),'frames')
