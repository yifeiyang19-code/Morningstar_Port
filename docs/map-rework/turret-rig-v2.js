import {FireControlStudy,defenseTuning,approachAngle,rayBox} from './defense-fire-control-model.js';
import {recoilAt} from './turret-rig-v1.js';
export const mount={center:800,pivotY:450,armScale:.27,ringLocal:[1335,144],saddleX:130,roof:[580,650,440,42],gunScale:.72};
export function pivotFor(direction){return [mount.center+direction*(mount.ringLocal[0]-mount.saddleX)*mount.armScale,mount.pivotY];}
export function gunPointV2(x,y,angle,direction){const p=pivotFor(direction),a=-angle*Math.PI/180,s=mount.gunScale;return [p[0]+direction*s*(x*Math.cos(a)-y*Math.sin(a)),p[1]+s*(x*Math.sin(a)+y*Math.cos(a))];}
export function initTurretStudy({manifest,textures,partDraw,active}){
 const $=id=>document.getElementById(id),c=$('turret-canvas').getContext('2d'),model=new FireControlStudy();
 let angle=-60,direction=1,auto=false,exploded=false,shotAt=-Infinity,held=false,last=0,clock=0,locked=null,beams=[],player=[1430,910],inRange=false,message='断电炮台可被 Boss 强制启动。';
 const boss=[1450,270],wall=[1360,730,48,200];
 const status={off:'断电',linking:'Boss 引导 · 暴露',hijacked:'红色 · 被劫持',friendly:'蓝色 · 己方反击','friendly-idle':'本地供电 · 己方待机'};
 function setPlayer(place){inRange=place==='console';player=place==='ground'?[1430,910]:place==='lower'?[1470,745]:place==='console'?[950,610]:[1200,910];$('target-place').value=place;}
 function manual(){if(model.owner||model.state==='linking')model.reset();locked=null;}
 $('aim').min=-85;$('aim').max=65;$('aim').value=angle;
 $('aim').oninput=()=>{manual();angle=Number($('aim').value);auto=false;$('auto-aim').textContent='自动俯仰';};
 $('turn').onclick=()=>{manual();direction*=-1;$('turn').textContent=direction===1?'转向左侧':'转向右侧';};
 $('auto-aim').onclick=()=>{manual();auto=!auto;$('auto-aim').textContent=auto?'停止俯仰':'自动俯仰';};
 $('recoil').onclick=()=>{held=false;shotAt=clock;$('hold-recoil').textContent='保持后坐位置';};
 $('hold-recoil').onclick=()=>{held=!held;$('hold-recoil').textContent=held?'释放后坐':'保持后坐位置';};
 $('turret-explode').onclick=()=>{exploded=!exploded;$('turret-explode').textContent=exploded?'恢复炮塔拼合':'拆开炮塔部件';};
 $('target-place').onchange=()=>setPlayer($('target-place').value);
 $('hijack-start').onclick=()=>{if(model.hijack()){auto=false;exploded=false;direction=1;$('turn').textContent='转向左侧';message='Boss 正在外部注能：不要求玩家先完成 B1 供电。';}};
 $('counter-start').onclick=()=>{message=model.startCounter(inRange)?'反劫持中：离开控制台范围会中断。':'先到控制台，且炮台必须正在被劫持。';};
 $('power-reset').onclick=()=>{model.reset($('native-power').checked);beams=[];locked=null;held=false;message='已恢复所选供电状态。';};
 $('check-normal').onclick=()=>previewShot(false);$('check-laser').onclick=()=>previewShot(true);
 function previewShot(laser){manual();direction=1;angle=-60;shotAt=clock;beams.push({origin:gunPointV2(501,-21.45,angle,direction),angle,direction,laser,owner:'boss',life:1.4});message=laser?'穿墙激光对照：穿过下方挡板，不破坏它。':'普通炮火对照：在下方挡板或地面停止。';}
 function source(r,x,y,s){c.drawImage(textures.turret,...r,x,y,r[2]*s,r[3]*s);}
 function line(a,b,color,width=2,dash=[]){c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();c.setLineDash([]);}
 function label(s,x,y,color='#95b6c6',size=19){c.fillStyle=color;c.font=`${size}px "Microsoft YaHei",sans-serif`;c.fillText(s,x,y);}
 function marker(p,color){c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(...p,12,0,Math.PI*2);c.stroke();line([p[0]-19,p[1]],[p[0]+19,p[1]],color);line([p[0],p[1]-19],[p[0],p[1]+19],color);}
 function actor(p,color,name){c.fillStyle=color;c.beginPath();c.arc(p[0],p[1]-28,9,0,Math.PI*2);c.fill();line([p[0],p[1]-18],[p[0],p[1]+6],color,6);line([p[0],p[1]+6],[p[0]-12,p[1]+20],color,5);line([p[0],p[1]+6],[p[0]+12,p[1]+20],color,5);label(name,p[0]+17,p[1]-16,color,16);}
 function shotLine(shot,warning=false){const a=-shot.angle*Math.PI/180,u=[shot.direction*Math.cos(a),Math.sin(a)];let dist=2200;if(!shot.laser)for(const box of [mount.roof,[625,692,350,238],wall,[0,930,1600,30]]){const t=rayBox(shot.origin,u,box,dist);if(t!==null)dist=Math.min(dist,t);}else{const t=rayBox(shot.origin,u,[0,1020,1600,40],dist);if(t!==null)dist=t;}const end=[shot.origin[0]+u[0]*dist,shot.origin[1]+u[1]*dist];const col=shot.laser?'#e687ff':shot.owner==='player'?'#74e6e0':'#ffbe69';line(shot.origin,end,col,warning?2:shot.laser?9:5,warning?[10,8]:[]);if(!warning&&shot.laser)line(shot.origin,end,'#fff4ff',2);if(!warning&&!shot.laser)marker(end,'#ffc775');}
 function frame(t){requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;if(!active())return;clock+=dt;
  const p=pivotFor(direction);let target=model.owner==='player'?boss:player;const desired=Math.atan2(p[1]-target[1],direction*(target[0]-p[0]))*180/Math.PI,clamped=Math.max(-85,Math.min(65,desired));
  if(auto)angle=-10+75*Math.sin(clock*.45);else if(model.owner&&model.phase==='tracking')angle=approachAngle(angle,clamped,dt);
  model.update(dt,{aligned:Math.abs(angle-desired)<2,inRange});
  for(const event of model.events.splice(0)){if(event.type==='lock')locked={origin:gunPointV2(501,-21.45,angle,direction),angle,direction,laser:event.laser,owner:model.owner};if(event.type==='shot'){beams.push({...locked,life:event.laser?.4:.35});shotAt=clock;message=`第 ${event.index} 发：${event.laser?'穿墙激光':'普通炮火'}，目标${event.owner==='player'?' Boss':'玩家'}。`;locked=null;}if(event.type==='countered'){locked=null;message='反劫持成功：保留剩余弹次，缓慢转向 Boss。';}}
  beams=beams.filter(b=>(b.life-=dt)>0);const recoil=held?1:recoilAt(clock-shotAt),travel=36*recoil;
  c.fillStyle='#091d2a';c.fillRect(0,0,1600,1040);for(let y=130;y<1000;y+=100)line([40,y],[1560,y],'#163240',1);
  label('外伸炮架 · 低层射界与火控劫持',44,47,'#d4e0e4',25);label('角度 / 转速 / 六发弹次为试调参数；位置按钮用于对照，不是角色跑动。',44,80,'#89a9b9',17);
  c.fillStyle='#152e3d';c.fillRect(625,692,350,238);partDraw(c,'column',613,689,.55);partDraw(c,'column',926,689,.55);partDraw(c,'beam',580,650,440/737);line([0,930],[1600,930],'#769aaa',7);line([1390,765],[1575,765],'#769aaa',5);
  c.fillStyle='#29475a';c.fillRect(...wall);line([1360,730],[1408,730],'#99bdc9',5);label('实体挡板',1340,970);label('G / 地面',60,965);label('炮台平台',690,725);label('控制台',875,634,'#a9c5c6',16);
  c.fillStyle=model.owner==='boss'?'#e57686':model.owner==='player'?'#6ed8de':'#657581';c.fillRect(903,615,20,25);
  // Turntable and raised column remain on the roof; the gun pivot is outside its edge.
  partDraw(c,'column',751,458,.34);partDraw(c,'outriggerBase',622,559,.45);
  c.save();c.translate(mount.center,mount.pivotY);c.scale(direction,1);partDraw(c,'outriggerArm',-130*.27,-144*.27,.27);c.restore();
  c.save();c.translate(...p);c.scale(direction*mount.gunScale,mount.gunScale);c.rotate(-angle*Math.PI/180);
  partDraw(c,'turretBarrel',184-travel+(exploded?95:0),-21.45-81*.53,.53);
  source([787,204,62,107],280-travel,-3+(exploded?80:0),.67);source([33,989,400,114],12,44+(exploded?80:0),.45);source([433,989,237,114],192-travel,44+(exploded?80:0),.45);
  partDraw(c,'turretReceiver',-167*.55-(exploded?100:0),-140*.55,.55);c.restore();
  const cover=manifest.parts.outriggerCover;partDraw(c,'outriggerCover',p[0]-cover.pivot[0]*.20-(exploded?140:0),p[1]-cover.pivot[1]*.20+(exploded?100:0),.20);
  const muzzle=gunPointV2(501-travel,-21.45,angle,direction);
  if($('pivot-marks').checked){marker(p,'#e3c68a');marker(muzzle,'#84d7e6');line([1020,425],[1020,900],'#7e929e',1,[6,9]);label('平台边缘',1030,897,'#728f9c',16);}
  actor(player,'#c9dce6','玩家');actor(boss,'#d196c5','Boss');if(model.state==='linking'||model.owner==='boss'){line(boss,p,'#eb6489',3,[9+Math.sin(clock*19)*4,7]);label(model.state==='linking'?'引导期间暴露':'干扰链路',1310,220,'#ea9aaf',18);}
  if(model.phase==='warning'&&locked)shotLine(locked,true);for(const shot of beams)shotLine(shot);
  if(model.countering){c.fillStyle='#284956';c.fillRect(885,580,100,9);c.fillStyle='#7af0e3';c.fillRect(885,580,100*model.counter/defenseTuning.counterSeconds,9);}
  $('aim').value=angle;$('aim-value').value=angle.toFixed(0)+'°';$('turret-state').textContent=`${status[model.state]} · ${angle<0?'俯角':'仰角'} ${Math.abs(angle).toFixed(0)}° · 剩余 ${model.remaining} 发 · ${model.phase==='warning'?(locked?.laser?'紫色预警：穿墙激光':'橙色预警：普通炮火'):model.phase==='tracking'?'缓慢追瞄':''}`;
  $('hijack-message').textContent=message;$('counter-start').disabled=model.owner!=='boss'||!inRange||model.countering;$('hijack-start').disabled=!!model.owner||model.state==='linking';
 }
 requestAnimationFrame(frame);
}
