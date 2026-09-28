// Source-pixel attachment marks; values are local to each cropped part.
export const turretRig = Object.freeze({
  receiver: { pivot: [167, 140], scale: .55, socket: [537, 101] },
  barrel: { scale: .53, axis: 81, socketX: 184, axisY: -21.45, travel: 36 },
  shield: { pivot: [164, 143], scale: .50 },
  support: { source: [703,112,252,262], pivot: [116,80], scale: .50 },
  base: { scale: .7, y: 90 },
  limits: [-8,55]
});
export function recoilAt(seconds) {
  if(seconds<0 || seconds>=1.2)return 0;
  if(seconds<.10)return seconds/.10;
  return Math.pow(1-(seconds-.10)/1.10,2);
}
export function gunPoint(x,y,angle,direction,pivot=[700,505]) {
  const a=-angle*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  return [pivot[0]+direction*(x*co-y*si),pivot[1]+x*si+y*co];
}
export function initTurretStudy({manifest,textures,partDraw,active}) {
 const $=id=>document.getElementById(id),canvas=$('turret-canvas'),c=canvas.getContext('2d');
 let direction=1,angle=18,auto=false,exploded=false,shotAt=-Infinity,held=false;
 const pivot=[700,505];
 $('aim').oninput=()=>{angle=Number($('aim').value);auto=false;$('auto-aim').textContent='自动俯仰';};
 $('turn').onclick=()=>{direction*=-1;$('turn').textContent=direction===1?'转向左侧':'转向右侧';};
 $('auto-aim').onclick=()=>{auto=!auto;$('auto-aim').textContent=auto?'停止俯仰':'自动俯仰';};
 $('recoil').onclick=()=>{held=false;shotAt=performance.now();$('hold-recoil').textContent='保持后坐位置';};
 $('hold-recoil').onclick=()=>{held=!held;$('hold-recoil').textContent=held?'释放后坐':'保持后坐位置';};
 $('turret-explode').onclick=()=>{exploded=!exploded;$('turret-explode').textContent=exploded?'恢复炮塔拼合':'拆开炮塔部件';};
 function source(r,x,y,s){c.drawImage(textures.turret,...r,x,y,r[2]*s,r[3]*s);}
 function cross(x,y,color){c.strokeStyle=color;c.lineWidth=1.5;c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.moveTo(x-16,y);c.lineTo(x+16,y);c.moveTo(x,y-16);c.lineTo(x,y+16);c.stroke();}
 function frame(t){requestAnimationFrame(frame);if(!active())return;
  if(auto){angle=23.5+31.5*Math.sin(t/1700);$('aim').value=angle;}
  const recoil=held?1:recoilAt((t-shotAt)/1000),travel=turretRig.barrel.travel*recoil;
  c.clearRect(0,0,1400,760);const g=c.createLinearGradient(0,0,0,760);g.addColorStop(0,'#123447');g.addColorStop(1,'#091722');c.fillStyle=g;c.fillRect(0,0,1400,760);
  c.strokeStyle='#234351';c.lineWidth=1;for(let y=105;y<740;y+=100){c.beginPath();c.moveTo(45,y);c.lineTo(1355,y);c.stroke();}
  c.fillStyle='#c8dadd';c.font='22px "Microsoft YaHei", sans-serif';c.fillText('独立部件 · 俯仰与后坐试装',46,50);c.font='16px sans-serif';c.fillStyle='#7e9eae';c.fillText('底座保持固定；炮身绕耳轴俯仰，炮管沿自身方向后坐',46,82);
  c.fillStyle='#172d3b';c.fillRect(440,689,520,38);c.fillStyle='#7d9fae';c.fillRect(440,688,520,4);
  // Fixed bearing housing is never mirrored or pitched.
  partDraw(c,'turretBase',pivot[0]-213.5,pivot[1]+90+(exploded?45:0),.7);
  c.save();c.translate(...pivot);c.scale(direction,1);
  // One cheek in side elevation, cropped away from the atlas's other cheek.
  source(turretRig.support.source,-58, -40,.5);
  c.save();c.rotate(-angle*Math.PI/180);
  const b=turretRig.barrel;
  partDraw(c,'turretBarrel',b.socketX-travel+(exploded?105:0),b.axisY-b.axis*b.scale,b.scale);
  // The rod eye attaches to a steel lug under the recoiling barrel sleeve.
  source([787,204,62,107],280-travel,-3+(exploded?80:0),.67);
  // Separate cylinder and rod cutouts; rod slides under the barrel sleeve.
  source([33,989,400,114],12,44+(exploded?80:0),.45);
  source([433,989,237,114],192-travel,44+(exploded?80:0),.45);
  const r=turretRig.receiver;partDraw(c,'turretReceiver',-r.pivot[0]*r.scale-(exploded?100:0),-r.pivot[1]*r.scale,r.scale);
  c.restore();
  // Fixed bearing shield conceals the moving gun's trunnion joint.
  const s=turretRig.shield;partDraw(c,'turretShield',-s.pivot[0]*s.scale-(exploded?160:0),-s.pivot[1]*s.scale+(exploded?90:0),s.scale);
  c.restore();
  const muzzle=gunPoint(b.socketX+598*b.scale-travel,b.axisY,angle,direction,pivot);
  if($('pivot-marks').checked){cross(...pivot,'#f1c879');cross(...muzzle,'#96d1e0');c.strokeStyle='#f1c879';c.setLineDash([6,7]);c.beginPath();c.moveTo(...pivot);c.lineTo(...muzzle);c.stroke();c.setLineDash([]);c.fillStyle='#f1c879';c.fillText('俯仰耳轴',pivot[0]+21,pivot[1]+30);c.fillStyle='#96d1e0';c.fillText('炮口',muzzle[0]+12,muzzle[1]-15);}
  $('aim-value').value=angle.toFixed(0)+'°';$('turret-state').textContent=`朝${direction===1?'右':'左'} · 仰角 ${angle.toFixed(0)}° · 后坐 ${Math.round(recoil*100)}% · ${exploded?'分件展开':'拼合'}`;
 }
 requestAnimationFrame(frame);
}
