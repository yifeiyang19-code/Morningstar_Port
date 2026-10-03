// Local fixtures select an existing rack; every jump and horizontal move uses normal input.
export default class CargoCollisionReview {
 constructor(r){this.r=r;this.s=r.s;this.active=null;
  for(const [mode,label] of [['underside','平台底部阻挡'],['top','平台顶部站立'],['edge','绕实体边缘攀登']]){
   const b=document.createElement('button');b.textContent=`实测 Cargo：${label}（局部起点）`;b.onclick=()=>this.start(mode,label);r.box.append(b);
  }
 }
 start(mode,label){const s=this.s;this.r.stop();if(!s.inspection||s.overviewOpen)return;
  const beam=s.layout.cargoMass.beams.find(b=>b.tag==='R3');
  const x=mode==='edge'?5900:5600,feet=mode==='top'?beam.y:5376;
  s.clearHeldKeys();s.place(s.player,x,feet);
  this.active={mode,label,beam,at:s.time.now,first:false,second:false,samples:[],contacts:0,breach:false,entered:false};
 }
 update(){const a=this.active;if(!a)return;const s=this.s,p=s.player.body,t=s.time.now-a.at,b=a.beam,ground=p.blocked.down||p.touching.down;
  if(a.mode==='top'){s.keyS.isDown=t>300&&t<1100;s.keyS.isUp=!s.keyS.isDown;if(Math.abs(p.bottom-b.y)>1)a.breach=true;}
  else{
   if(!a.first&&ground&&t>150){s.playerController.inputBuffer.push('jump',{},140);a.first=s.time.now;}
   if(a.first&&!a.second&&s.time.now-a.first>=500){s.playerController.inputBuffer.push('jump',{},140);a.second=true;}
   if(a.mode==='underside'){
    if(p.blocked.up||p.touching.up)a.contacts++;
    if(p.y<b.y+b.h-.5)a.breach=true;
   }else{
    // Remain in the open shaft until feet clear the real upper face, then move left onto it.
    if(p.bottom<=b.y-4)a.entered=true;
    this.r.hold(a.entered&&p.center.x>5725?-1:0);
    const overlap=p.right>b.x&&p.left<b.x+b.w;
    if(overlap&&p.y<b.y+b.h-.5&&p.bottom>b.y+.5)a.breach=true;
   }
  }
  a.samples.push({t,x:p.center.x,top:p.y,feet:p.bottom,vy:p.velocity.y,ceiling:!!(p.blocked.up||p.touching.up),grounded:!!ground});
  this.r.out.textContent=`${a.label}：${Math.round(p.center.x)},${Math.round(p.bottom)} · ${a.contacts} 次底部接触`;
  if(t<2600)return;
  const pass=!a.breach&&(a.mode==='underside'?a.contacts>0&&Math.abs(p.bottom-5376)<1:a.mode==='top'?Math.abs(p.bottom-b.y)<1:a.entered&&ground&&Math.abs(p.bottom-b.y)<1&&p.right<b.x+b.w);
  this.r.stop();this.r.download(`Cargo-collision-${a.mode}.json`,JSON.stringify({pass,source:'existing rack fixture start, normal A/D and Space input; not full-map traversal',beam:b,breach:a.breach,contacts:a.contacts,samples:a.samples}),'application/json');
  this.r.out.textContent=`${a.label} ${pass?'通过':'未通过'}：${a.breach?'出现穿透':'未穿透'}，结束脚底 ${Math.round(p.bottom)}`;
 }
}
