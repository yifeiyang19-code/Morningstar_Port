import {EngineHeatStudy,heatTuning} from './engine-heat-model.js';
export function initEngineStudy({manifest,textures,partDraw,active}){
 const $=id=>document.getElementById(id),canvas=$('engine-canvas'),c=canvas.getContext('2d'),buffer=document.createElement('canvas');buffer.width=1600;buffer.height=1040;const b=buffer.getContext('2d'),heat=new EngineHeatStudy();
 let last=0,clock=0,paused=false,inside=true,split=false;const units=[{name:'玩家',character:true,hp:100,color:'#d8e8ed',x:415,y:910},{name:'Boss',character:true,hp:100,color:'#cf9acb',x:1160,y:700},{name:'无人机',character:false,hp:100,color:'#dfb873',x:1010,y:785}];
 $('engine-start').onclick=()=>heat.press('start');$('engine-safety').onclick=()=>heat.press('safety');
 $('engine-reset').onclick=()=>{heat.reset();units.forEach(u=>u.hp=100);paused=false;$('engine-pause').textContent='暂停观察';};
 $('engine-pause').onclick=()=>{paused=!paused;$('engine-pause').textContent=paused?'继续演示':'暂停观察';};
 $('engine-units').onclick=()=>{inside=!inside;$('engine-units').textContent=inside?'把测试单位移出热区':'把测试单位放回热区';};
 $('engine-split').onclick=()=>{split=!split;$('engine-split').textContent=split?'恢复主机拼合':'拆开主机部件';};
 const label=(ctx,s,x,y,color='#b1c5ce',size=20)=>{ctx.fillStyle=color;ctx.font=`${size}px "Microsoft YaHei",sans-serif`;ctx.fillText(s,x,y);};
 function scene(){
  b.fillStyle='#0b1c29';b.fillRect(0,0,1600,1040);b.fillStyle='#16303f';b.fillRect(250,145,1100,785);
  for(let x=260;x<1350;x+=180){b.strokeStyle='#294453';b.lineWidth=3;b.strokeRect(x,160,150,750);}b.strokeStyle='#57717c';b.lineWidth=9;b.strokeRect(250,145,1100,785);
  partDraw(b,'truss',285,180,1.38);partDraw(b,'column',272,520,.88);partDraw(b,'column',1130,520,.88);
  partDraw(b,'enginePipes',365,636,.5);partDraw(b,'engineFoundation',506,768+(split?55:0),1.07);
  partDraw(b,'engineBody',550-(split?90:0),603,.70);
  partDraw(b,'column',664,510,.25);partDraw(b,'column',846,510,.25);
  const center=[780,428-(split?60:0)],stator=manifest.parts.engineStator;partDraw(b,'engineStator',center[0]-stator.pivot[0]*.65,center[1]-stator.pivot[1]*.65,.65);
  const rotor=manifest.parts.engineRing;b.save();b.translate(center[0]+(split?250:0),center[1]);b.rotate(heat.ringAngle);partDraw(b,'engineRing',-rotor.pivot[0]*.55,-rotor.pivot[1]*.55,.55);b.restore();
  partDraw(b,'engineGauge',984,459,.37);b.save();b.translate(984+161*.37,459+163*.37);b.rotate((-2.35+heat.temperature*4.7));b.strokeStyle=heat.dangerous?'#b93d2c':'#293f49';b.lineWidth=4;b.beginPath();b.moveTo(0,0);b.lineTo(0,-43);b.stroke();b.restore();
  partDraw(b,heat.startPressed?'engineStartDown':'engineStartUp',365,827,.15);partDraw(b,heat.safetyPressed?'engineSafetyDown':'engineSafetyUp',1090,808,.15);
  label(b,'启动',376,910,heat.startPressed?'#91f4a5':'#96b8b2',17);label(b,'保险',1107,910,heat.safetyPressed?'#ffca73':'#a89a7b',17);
  b.fillStyle='#7896a2';b.fillRect(60,930,1480,7);label(b,'主机舱热区',280,125,'#aec6d0',22);label(b,'舱外',1420,910,'#78929f',17);
  for(const [i,u] of units.entries()){const x=inside?u.x:1465,y=inside?u.y:590+i*140;b.globalAlpha=u.hp>0?1:.3;b.fillStyle=u.color;b.beginPath();b.arc(x,y-30,u.character?10:14,0,Math.PI*2);b.fill();b.strokeStyle=u.color;b.lineWidth=6;b.beginPath();if(u.character){b.moveTo(x,y-17);b.lineTo(x,y+5);b.moveTo(x-12,y+20);b.lineTo(x,y+5);b.lineTo(x+12,y+20);}else{b.moveTo(x-25,y-30);b.lineTo(x+25,y-30);}b.stroke();label(b,u.name,x-25,y-66,u.color,17);b.globalAlpha=1;}
 }
 function frame(t){requestAnimationFrame(frame);const realDt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;if(!active())return;const dt=paused?0:realDt*Number($('engine-speed').value);clock+=dt;
  // Integrate exposure with small steps so threshold crossing cannot skip damage.
  for(let remain=dt;remain>0;){const h=Math.min(remain,.02);remain-=h;heat.update(h);for(const u of units){const e=heat.effects({inside,character:u.character});u.hp=Math.max(0,u.hp-e.damageRate*h);}if($('engine-peak-pause').checked&&heat.phase==='hot'){paused=true;$('engine-pause').textContent='继续演示';$('engine-peak-pause').checked=false;break;}}
  scene();c.drawImage(buffer,0,0);
  const zone=[254,149,1092,777],strength=Math.max(0,heat.temperature-.15)/.85;
  if($('heat-warp').checked&&strength>0){c.save();c.beginPath();c.rect(...zone);c.clip();for(let y=zone[1];y<zone[1]+zone[3];y+=3){const dx=strength*(Math.sin(y*.046+clock*4.2)*5+Math.sin(y*.012-clock*2)*3);c.drawImage(buffer,zone[0]+dx,y,zone[2],3,zone[0],y,zone[2],3);}c.restore();}
  c.fillStyle=`rgba(210,39,22,${heat.temperature*.30})`;c.fillRect(...zone);
  const names={idle:'冷却完毕 · 可启动',heating:'加热蓄压',hot:'高温持续',cooling:'泄压冷却'};
  label(c,'巨轮主机 · 双按钮启动与热区循环',45,44,'#d5e0e4',26);label(c,'转环独立旋转，固定机壳与管路保持不动',45,78,'#96afba',18);
  const effects=units.map(u=>{const e=heat.effects({inside,character:u.character});return `${u.name} ${Math.round(u.hp)} / 100${e.speed<1?' · 减速':''}${e.damageRate?' · 持续受热':''}`;});
  label(c,effects.join('       '),278,985,heat.dangerous&&inside?'#efb090':'#91b1bd',18);
  $('engine-state').textContent=`${names[heat.phase]} · 温度 ${Math.round(heat.temperature*100)}% · 转速 ${Math.round(heat.ringSpeed*60/(Math.PI*2))} RPM · ${heat.dangerous?'热区内减速与持续伤害':'未达到伤害阈值'}${paused?' · 已暂停':''}`;
  $('engine-start-label').textContent=heat.startPressed?'启动已按下':'按启动按钮';$('engine-safety-label').textContent=heat.safetyPressed?'保险已按下':'按保险按钮';for(const [id,part] of [['engine-start-sprite',heat.startPressed?'engineStartDown':'engineStartUp'],['engine-safety-sprite',heat.safetyPressed?'engineSafetyDown':'engineSafetyUp']]){const cx=$(id).getContext('2d'),r=manifest.parts[part].rect,sc=Math.min(150/r[2],100/r[3]);cx.clearRect(0,0,160,110);partDraw(cx,part,(160-r[2]*sc)/2,(110-r[3]*sc)/2,sc);}$('engine-start').disabled=heat.phase!=='idle'||heat.startPressed;$('engine-safety').disabled=heat.phase!=='idle'||heat.safetyPressed;
 }
 requestAnimationFrame(frame);
}
