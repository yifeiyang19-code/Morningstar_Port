from pathlib import Path
from PIL import Image
import numpy as np, wave
R=Path('.');O=R/'assets/vfx/anchor-guard-break'
palette=np.array([[17,30,51],[36,65,94],[61,113,151],[111,181,203],[184,233,241],[244,255,255]],dtype=np.int32)
im=Image.open(O/'source/shield-generated.png').convert('RGBA');sheet=Image.new('RGBA',(432,72))
for i in range(6):
 # Fixed 362 square cells; no per-frame fitting, which would cancel the outward motion.
 c=im.crop((i*362,181,(i+1)*362,543)).resize((72,72),Image.Resampling.LANCZOS);a=np.array(c);rgb=a[:,:,:3].astype(np.int32);idx=((rgb[:,:,None,:]-palette)**2).sum(axis=3).argmin(axis=2);a[:,:,:3]=palette[idx];a[:,:,3]=np.where(a[:,:,3]>=110,255,0);a[a[:,:,3]==0]=0;c=Image.fromarray(a);sheet.alpha_composite(c,(i*72,0))
sheet.save(O/'shield-break.png')
# Independent copies: consuming module never loads missile/scavenger VFX folders.
dust=Image.open(O/'source/dust-original.png').convert('RGBA');out=Image.new('RGBA',(64*8,64))
for i in range(8):
 c=dust.crop((128*i,0,128*(i+1),128)).resize((64,64),Image.Resampling.NEAREST);out.alpha_composite(c,(64*i,0))
out.save(O/'dust.png')
# Existing barrier fracture sample, trimmed with a clean tail; no new synthesized/purchased audio.
with wave.open(str(R/'assets/audio/tree_barrier_break_clean.wav'),'rb') as w:
 channels=w.getnchannels();rate=w.getframerate();width=w.getsampwidth();raw=w.readframes(w.getnframes())
assert width==2
samples=np.frombuffer(raw,dtype='<i2').reshape(-1,channels).astype(float);samples=samples[:int(rate*.85)];fade=min(len(samples),int(rate*.06));samples[-fade:]*=np.linspace(1,0,fade)[:,None];peak=max(1,np.abs(samples).max());samples*=min(1,27000/peak)
with wave.open(str(O/'metal-break.wav'),'wb') as w:w.setnchannels(channels);w.setsampwidth(2);w.setframerate(rate);w.writeframes(samples.astype('<i2').tobytes())
assert sheet.size==(432,72)
assert all(sheet.crop((i*72,0,(i+1)*72,72)).getbbox() for i in range(6))
print('PASS: six fixed-grid 72px cels, six-color palette, separate 64px dust atlas, independent audio',len(samples)/rate)

