"""Eight-frame pixel effects: traveling arc, injection channel, ground burst."""
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[2]
colors=['#142753','#205ab5','#29aee8','#70f4f1','#e1ffff']
sheet=Image.new('RGBA',(768,288))
def bolt(d,points,width=7):
 for color,w in zip(colors,[width,width-2,max(1,width-4),2,1]):d.line(points,fill=color,width=max(1,w))
for row in range(3):
 for f in range(8):
  im=Image.new('RGBA',(48,48));d=ImageDraw.Draw(im);p=f%4
  if row==0:
   # Three grounded roots converge into a moving, forward-weighted discharge.
   bolt(d,[(3,36),(11,32+p),(16,35),(23,24+p),(30,31),(34,23),(41,33),(45,36)],9)
   bolt(d,[(11,36),(16,27),(21,30),(27,17+p),(30,28),(36,32)],7)
   bolt(d,[(22,35),(29,34),(35,29+p),(40,35)],5)
   d.rectangle((28+p,28,32+p,33),fill=colors[4]);d.rectangle((7+f*3%32,39,12+f*3%32,40),fill=colors[2])
   for x,y in [(9,23+p),(38,18+p),(19,15+p)]:d.rectangle((x,y,x+1,y+2),fill=colors[3])
  elif row==1:
   bolt(d,[(24,0),(22+p,8),(27,14),(19+p,23),(27,31),(22+p,39),(24,47)],7)
   bolt(d,[(23,13),(16,20+p),(19,27),(14+p,32)],3)
   bolt(d,[(25,29),(32,34),(29+p,41)],3)
   d.rectangle((22,2+f*5,26,6+f*5),fill=colors[4])
  else:
   r=8+f*2
   bolt(d,[(24-r,36),(17,33),(24,35),(31,32),(24+r,36)],7)
   for i in range(5):
    x=8+i*8;y=34-((i*5+f*3)%13)
    bolt(d,[(24,36),(x,31),(x-2+(f%2)*4,y)],5 if i%2 else 3)
   d.rectangle((21,31,27,37),fill=colors[4])
  sheet.alpha_composite(im.resize((96,96),Image.Resampling.NEAREST),(f*96,row*96))
out=ROOT/'assets/images/rework/pathbreaker_energy_frames_v2.png';sheet.save(out);print(out)
