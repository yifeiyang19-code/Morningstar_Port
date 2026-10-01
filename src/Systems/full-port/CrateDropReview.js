// Only the player is positioned for these local fixtures; crates, shelves and gravity are untouched.
export default class CrateDropReview{
 constructor(r){this.r=r;this.s=r.s;this.active=null;
  for(const [kind,label]of [['stack','把上层箱推下箱堆'],['shelf','把箱子推下平台']]){
   const b=document.createElement('button');b.textContent=`实测落箱：${label}（局部起点）`;b.onclick=()=>this.start(kind,label);r.box.append(b);
  }
 }
 start(kind,label){this.r.stop();const s=this.s;if(!s.inspection||s.overviewOpen)return;
  const def=kind==='stack'?{x:4576,y:5920,baseX:4470,baseY:6096,edge:4470,land:6272}:{x:4600,y:5200,edge:4350,land:5760};
  const b=s.crateSprites.find(b=>b.hp>0&&Math.abs(b.x-def.x)<1&&Math.abs(b.y-def.y)<1);
  if(!b){this.r.out.textContent='测试箱已移动，请重新载入后重试。';return;}
  const base=kind==='stack'?s.crateSprites.find(c=>c.x===def.baseX&&c.y===def.baseY):null;
  s.clearHeldKeys();s.place(s.player,b.x+b.w+s.player.body.width/2+2,b.y+b.h);
  this.active={kind,label,def,b,base,baseStart:base&&[base.x,base.y],at:s.time.now,falling:false,overlap:false,samples:[],landAt:null};this.r.hold(-1);
 }
 update(){const a=this.active;if(!a)return;const s=this.s,b=a.b,t=(s.time.now-a.at)/1000,p=s.player.body;
  if(b.y>a.def.y+.1)a.falling=true;
  if(a.falling)this.r.hold(0);
  const collide=s.arena.allRects.some(r=>r!==b.values&&b.x<r[0]+r[2]-.05&&b.x+b.w>r[0]+.05&&b.y<r[1]+r[3]-.05&&b.y+b.h>r[1]+.05);a.overlap ||= collide;
  a.samples.push({t,box:[b.x,b.y,b.w,b.h],vy:b.vy||0,player:[p.center.x,p.bottom],input:{A:s.keyA.isDown,D:s.keyD.isDown},base:a.base&&[a.base.x,a.base.y]});
  this.r.out.textContent=`${a.label} · ${a.falling?'自然下落':'按住 A 推动'} · 箱脚 ${Math.round(b.y+b.h)} / ${a.def.land}`;
  const landed=a.falling&&Math.abs(b.y+b.h-a.def.land)<.01&&b.vy===0;if(landed&&a.landAt===null)a.landAt=t;
  if(t<15&&!(a.landAt!==null&&t-a.landAt>.5))return;
  const baseUnchanged=!a.base||a.base.x===a.baseStart[0]&&a.base.y===a.baseStart[1];
  const pass=landed&&baseUnchanged&&!a.overlap&&b.x+b.w<=a.def.edge+.01;
  this.r.stop();this.r.download(`Cargo-drop-${a.kind}.json`,JSON.stringify({pass,source:'player-only local start; held A; unmodified existing crate and actual gravity',baseUnchanged,overlap:a.overlap,landed,def:a.def,samples:a.samples}),'application/json');
  this.r.out.textContent=`${a.label} ${pass?'通过':'未通过'}：${landed?'落地稳定':'未正确落地'} · ${baseUnchanged?'下箱未移动':'下箱被带动'} · ${a.overlap?'有穿透':'无穿透'}`;
 }
}
