import { notifyBossAttack } from './full-port/RepairAttackGeometry.js';
import {FireControlStudy,rayBox} from './port-mechanisms/FireControl.js';
import {EngineHeatStudy} from './port-mechanisms/EngineHeat.js';
import {mechanismLayout as layout,aimAt,gunPoint,gunPivot,inBox,intersects} from './port-mechanisms/Layout.js';
import PartsRenderer from './port-mechanisms/PartsRenderer.js';

const box=b=>[b.x,b.y,b.width,b.height];
const states={off:'断电','friendly-idle':'已供电',linking:'外部注能 · BOSS 暴露',hijacked:'被劫持',friendly:'己方火控'};
const phases={idle:'可启动',heating:'加热蓄压',hot:'高温',cooling:'泄压冷却'};

export default class PortMechanisms {
  static preload(s){PartsRenderer.preload(s);}
  constructor(s){
    this.s=s;this.e=s.encounter;this.renderer=new PartsRenderer(s);this.heat=new EngineHeatStudy();
    this.interactables=[];this.shots=[];this.beams=[];this.turrets=[];this.nextHijack=4500;this.nextPaint=0;this.exposure=new Map();this.units=new Set();
    this.fx=s.add.graphics().setDepth(58);this.structure=s.add.graphics().setDepth(-45);
    this.replaceLegacyGuns();this.createTowers();this.createEngine();
    this.e.refreshGeometry();
    this.registerUnit({actor:s.player,character:true,damage:()=>this.e.hurt('主机舱高温'),rate:.35});
    this.registerUnit({actor:s.boss,character:true,rate:.55,damage:amount=>{
      // Heat drains health without repeatedly restarting the old stagger animation.
      this.e.bossHp=Math.max(0,this.e.bossHp-amount);this.e.hits++;
      this.e.log('engine-heat-hit',{bossHp:this.e.bossHp,amount});
      if(this.e.bossHp<=0)this.e.finish('victory');
    }});
    this.createReviewControls();
    this.renderer.engine(this.engineCanvas,this.heat,0);
    this.turrets.forEach(t=>this.renderer.turret(t.canvas,t,0));
    s.events.once('shutdown',()=>{this.panel?.remove();this.units.clear();this.exposure.clear();this.s.playerThermalSlow=1;});
    this.e.say('新设施已接入：Dock 双按钮热机；Defense 三座炮台。E 操作，持续按住 E 反劫持。');
  }
  registerUnit(unit){this.units.add(unit);return ()=>{this.units.delete(unit);this.exposure.delete(unit);};}
  replaceLegacyGuns(){
    const e=this.e,s=this.s;
    e.nodes=e.nodes.filter(n=>n.type!=='p4_turret');e.turrets=[];e.shots=[];
    e.labels=e.labels.filter(l=>{if(l.node.type==='p4_turret'){l.text.destroy();return false;}return true;});
    const index=e.breakables.findIndex(n=>n.key==='battery');
    if(index>=0){e.breakables.splice(index,1);e.destructionLabels[index].destroy();e.destructionLabels.splice(index,1);}
    // Replace only obsolete mounts and the pedestal occupying the new machine room.
    const removeNames=/^Battery (plinth|mount)|^Defense maintenance deck$|^Dock loading pedestal$/;
    const removed=s.arena.readObjectLayer('COLLISION_SOLID').concat(s.arena.readObjectLayer('COLLISION_ONEWAY')).filter(o=>removeNames.test(o.name)&&(o.name!=='Dock loading pedestal'||o.x>6000));
    for(const o of removed){
      for(const key of ['solidRects','platformRects'])s.arena[key]=s.arena[key].filter(r=>!(r[0]===o.x&&r[1]===o.y&&r[2]===o.width&&r[3]===o.height));
      for(const group of [s.solidBodies,s.platformBodies])for(const child of [...group.getChildren()]){
        const b=child.body;if(b&&b.x===o.x&&b.y===o.y&&b.width===o.width&&b.height===o.height)child.destroy();
      }
    }
  }
  label(x,y,text,size=25){return this.s.add.text(x,y,text,{fontFamily:'Microsoft YaHei, sans-serif',fontSize:`${size}px`,color:'#c4dce6',backgroundColor:'#0c202bdd',padding:{x:8,y:5}}).setDepth(90);}
  platform(x,y,w,name){
    this.e.addGeometry({x,y,width:w,height:20,name},true);
    for(let dx=0;dx<w;dx+=368.5){const sprite=this.renderer.sprite('beam',x+dx,y,.5,-14);if(w-dx<368.5)sprite.setCrop(0,0,(w-dx)*2,this.renderer.parts.beam.rect[3]);}
  }
  createTowers(){
    const g=this.structure;
    // Two open service decks link all three towers. No enclosed, inaccessible bases.
    for(const y of [2592,2848])this.platform(8100,y,2456,'Battery service bridge');
    for(const spec of layout.towers){
      const t={...spec,angle:0,dir:-1,shotAt:-Infinity,powerUntil:0,model:new FireControlStudy(),locked:null};
      const top=t.roof,ground=layout.ground;
      g.fillStyle(0x102632).fillRect(t.x-185,top+20,370,ground-top-20);
      for(let y=top+45;y<ground-100;y+=145){g.lineStyle(5,0x244353).strokeRect(t.x-155,y,310,115);g.lineBetween(t.x-155,y,t.x+155,y+115);}
      for(const dx of [-177,151])for(let y=top+15;y<ground;y+=190)this.renderer.sprite('column',t.x+dx,y,.34,-37);
      this.platform(t.x-132,top,264,`Battery ${t.id} roof`);
      // Climbable stair bays remain open at ground and both bridge landings.
      for(let y=ground;y>top;y-=224){
        const rise=Math.min(224,y-top),sc=rise/642;
        this.renderer.sprite('stairFlight',t.x-155,y-rise,sc,-30);
        this.platform(t.x-165,y-rise,330,`Battery ${t.id} landing`);
      }
      this.s.arena.createZone(`Battery ${t.id} stairs`,t.x-165,top-95,330,ground-top+100);
      const node={id:t.id,type:'port_mechanism',kind:'turret',name:`炮台 ${t.id} 控制台`,x:t.x-60,y:top-70,width:90,height:70,turret:t};
      this.interactables.push(node);t.console=node;
      t.label=this.label(t.x-155,top-290,'',22);
      t.canvas=this.renderer.canvas(`live-turret-${t.id}`,1600,900,t.x-800*layout.gunScale,top-650*layout.gunScale,layout.gunScale,-12);
      this.turrets.push(t);
      this.label(t.x-110,ground-70,`${t.id}  /  W 上楼 · S 下楼`,20);
    }
  }
  createEngine(){
    const e=layout.engine;
    const oldLamp=this.s.portArt?.interactables.find(n=>n.key==='dock');
    if(oldLamp)oldLamp.x=7380;
    this.engineCanvas=this.renderer.canvas('live-port-engine',1600,1040,e.x,e.y,e.scale,-25);
    this.engineLabel=this.label(e.x+250*e.scale,e.y+85*e.scale,'',27);
    for(const [kind,x,y] of [['start',365,827],['safety',1090,808]]){
      const node={type:'port_mechanism',kind,name:kind==='start'?'发动机启动按钮':'发动机保险按钮',x:e.x+x*e.scale,y:e.y+y*e.scale,width:70,height:layout.ground-(e.y+y*e.scale)};
      node.label=this.label(node.x-25,layout.ground-135,'',23);this.interactables.push(node);
    }
  }
  interact(node){
    if(this.e.result)return;
    if(node.kind==='turret'){
      const t=node.turret,m=t.model;
      if(m.owner==='boss'){m.startCounter(true);this.e.say('持续按住 E 两秒反劫持；松开或离开控制台会中断。');}
      else if(m.nativePower&&!m.owner){t.external=false;if(!Number.isFinite(t.powerUntil))t.powerUntil=this.e.clock+14000;m.owner='player';m.state='friendly';m.phase='tracking';m.remaining=6;m.fired=0;this.e.log('turret-player-start',{id:t.id});}
      else this.e.say(m.state==='linking'?'干扰注能中，等待火控接通后可反劫持。':'炮台断电：可接地下供电，或等待 Boss 注能后反劫持。');
    }else if(this.heat.press(node.kind)){
      this.e.log('engine-button',{button:node.kind});this.e.sound('turret_deploy_clean');
      this.e.say(this.heat.phase==='heating'?'双按钮已闭合：主机升温，达到 65% 后舱内危险。':'按钮已按下；还需要另一个按钮。');
    }else this.e.say('主机正在工作或冷却，完全冷却后才能重新启动。');
  }
  supplyOne(){
    const candidates=this.turrets.filter(t=>!t.model.nativePower),pool=candidates.length?candidates:this.turrets;
    const t=pool[Math.floor(Math.random()*pool.length)];t.powerUntil=Infinity;t.model.nativePower=true;
    if(!t.model.owner&&t.model.state!=='linking')t.model.state='friendly-idle';
    this.e.log('turret-powered',{id:t.id,seconds:14});this.e.say(`地下供电：炮台 ${t.id} 已充能。到控制台按 E 使用，启动后供电 14 秒。`);
  }
  cancelLink(reason){
    for(const t of this.turrets)if(t.model.state==='linking'){t.model.finish();t.locked=null;this.e.log('hijack-cancelled',{id:t.id,reason});}
  }
  updateBoss(){
    const e=this.e,s=this.s,eligible=inBox(s.player.body.center,this.defenseRegion||layout.region)&&e.canBossAttack()&&e.clock>=e.stunUntil;
    const linking=this.turrets.find(t=>t.model.state==='linking');
    if(linking){
      if(!eligible){this.cancelLink('player left Defense / boss not visible / stagger');return false;}
      s.boss.setVelocity(0,0);s.bossTraversal.cue.setText('火控劫持 · 注能中');return true;
    }
    if(!eligible||e.clock<this.nextHijack||e.clock<e.nextAttack||e.action||e.demolition||e.pressure.action||e.pressure.arsenal.action)return false;
    const t=this.turrets.filter(t=>!t.model.owner).sort((a,b)=>Math.abs(a.x-s.player.x)-Math.abs(b.x-s.player.x))[0];
    if(!t)return false;
    t.external=true;t.model.hijack();this.nextHijack=e.clock+18000;e.nextAttack=e.clock+2800;
    s.boss.setVelocity(0,0).play('boss_attack_anim',true);s.bossTraversal.fx.clear();
    e.log('hijack-start',{id:t.id,offGrid:!t.model.nativePower});e.say(`Boss 正在强制启动炮台 ${t.id}：引导时本体暴露。`);return true;
  }
  lock(t,laser,owner){
    const a=-t.angle*Math.PI/180;
    return {origin:gunPoint(t,t.angle,t.dir),unit:[t.dir*Math.cos(a),Math.sin(a)],laser,owner,id:t.id};
  }
  trace(shot,range=2600){
    let distance=range;
    if(!shot.laser)for(const r of this.s.arena.allRects){const d=rayBox(shot.origin,shot.unit,r,distance);if(d!==null)distance=Math.min(distance,d);}
    return distance;
  }
  targetHit(shot,max){
    const actor=shot.owner==='boss'?this.s.player:this.s.boss,d=rayBox(shot.origin,shot.unit,box(actor.body),max);
    if(d===null)return null;
    if(shot.owner==='boss'){if(!this.s.playerController.blinkAbility.isBlinking)this.e.hurt(shot.laser?'炮台穿墙激光':'炮台炮弹');}
    else this.e.damageBoss(shot.laser?1.5:1,'turret-hit',{facility:shot.id});
    return d;
  }
  fire(t,event){
    const shot={...(t.locked||this.lock(t,event.laser,event.owner)),owner:event.owner,life:event.laser?.38:.12,travel:0,repairCastId:`turret-${t.id}-${this.e.clock}-${event.index}`};
    t.locked=null;t.shotAt=this.e.clock/1000;
    if(shot.laser){shot.distance=this.trace(shot);if(shot.owner==='boss')notifyBossAttack(this.s,{source:'boss',castId:shot.repairCastId,attackId:'turret-laser',geometry:{type:'line',x1:shot.origin[0],y1:shot.origin[1],x2:shot.origin[0]+shot.unit[0]*shot.distance,y2:shot.origin[1]+shot.unit[1]*shot.distance,radius:0}});this.targetHit(shot,shot.distance);this.beams.push(shot);}
    else this.shots.push(shot);
    this.e.sound('destruction_fire_clean');this.e.log('fire-control-shot',{id:t.id,owner:shot.owner,laser:shot.laser,index:event.index});
  }
  updateTurrets(dt){
    const activeRegion=inBox(this.s.player.body.center,this.defenseRegion||layout.region)&&(this.e.canBossSustainFire?.()??this.e.canBossAttack());
    for(const t of this.turrets){
      const m=t.model;
      if(this.playerTurret?.owns(t))continue;
      if(m.nativePower&&this.e.clock>=t.powerUntil){m.nativePower=false;if(m.owner==='player'&&!t.external)m.finish();if(!m.owner&&m.state!=='linking')m.state='off';}
      // External energy survives counter-hijack even if local supply was absent.
      let aligned=false;
      if(m.owner&&m.phase==='tracking'){
        const target=(m.owner==='boss'?this.s.player:this.s.boss).body.center;
        const aim=aimAt(t,t.angle,t.dir,target,dt);t.angle=aim.angle;t.dir=aim.dir;aligned=aim.aligned;
      }
      const inRange=this.e.nearby(t.console)&&this.e.keyE.isDown;
      const before=m.state;m.update(dt,{aligned,inRange,activeRegion});
      if(before!==m.state)this.e.log('fire-control-state',{id:t.id,state:m.state});
      for(const event of m.events.splice(0)){
        if(event.type==='lock')t.locked=this.lock(t,event.laser,m.owner);
        if(event.type==='shot')this.fire(t,event);
        if(event.type==='countered'){t.locked=null;this.e.log('turret-countered',{id:t.id,remaining:m.remaining});if(this.playerTurret)this.playerTurret.adopt(t);else this.e.say(`炮台 ${t.id} 已反劫持：剩余 ${m.remaining} 发转向 Boss。`);}
      }
      if(m.phase!=='warning')t.locked=null;
      t.label.setText(`${t.id}  ${states[m.state]}${m.owner?` · ${m.remaining} 发`:''}\n${m.countering?`反劫持 ${Math.round(m.counter/2*100)}%`:m.owner==='boss'?'按住 E 反劫持':m.nativePower?'E 启动':'可被外部注能'}`);
    }
    for(const shot of this.shots){
      const distance=Math.min(1600*dt,2600-shot.travel),wall=this.trace(shot,distance),hit=this.targetHit(shot,wall);
      if(distance>0&&shot.owner==='boss')notifyBossAttack(this.s,{source:'boss',castId:shot.repairCastId,attackId:'turret-shell',geometry:{type:'line',x1:shot.origin[0],y1:shot.origin[1],x2:shot.origin[0]+shot.unit[0]*Math.min(wall,hit??distance),y2:shot.origin[1]+shot.unit[1]*Math.min(wall,hit??distance),radius:0,occlusion:{origin:[...shot.origin],rows:'all'}}});
      if(hit!==null||wall<distance||shot.travel+distance>=2600){shot.done=true;this.beams.push({...shot,distance:hit??wall,life:.12});if(wall<distance)this.e.log('fire-control-shell-blocked',{id:shot.id});}
      else {shot.origin=[shot.origin[0]+shot.unit[0]*distance,shot.origin[1]+shot.unit[1]*distance];shot.travel+=distance;}
    }
    this.shots=this.shots.filter(o=>!o.done);this.beams=this.beams.filter(b=>(b.life-=dt)>0);
  }
  updateHeat(dt){
    const before=this.heat.phase;this.heat.update(dt);
    if(before!==this.heat.phase)this.e.log('engine-phase',{phase:this.heat.phase});
    const r=layout.engine.heat,zone={x:r[0],y:r[1],width:r[2],height:r[3]};
    for(const u of this.units){
      if(!u.actor?.active||!u.actor.body){this.units.delete(u);continue;}
      const inside=intersects(u.actor.body,zone),effect=this.heat.effects({inside,character:u.character});
      if(effect.speed<1){u.actor.body.velocity.x*=effect.speed;if(u.actor===this.s.boss)u.actor.body.velocity.y*=effect.speed;}
      if(u.actor===this.s.player)this.s.playerThermalSlow=effect.speed;
      if(effect.damageRate){
        const accumulated=(this.exposure.get(u)||0)+dt*(u.rate??1);
        if(accumulated>=1){u.damage(Math.floor(accumulated));this.exposure.set(u,accumulated%1);}
        else this.exposure.set(u,accumulated);
      }else this.exposure.set(u,0);
      if(this.e.result)break;
    }
    this.engineLabel.setText(`主机舱 / ${phases[this.heat.phase]}  ${Math.round(this.heat.temperature*100)}%\n${Math.round(this.heat.ringSpeed*60/(2*Math.PI))} RPM · ${this.heat.dangerous?'舱内减速 / 持续伤害':'双按钮启动 · 冷却后复用'}`);
    for(const n of this.interactables.filter(n=>n.kind!=='turret'))n.label.setText(`${n.kind==='start'?'启动':'保险'} ${this.heat[n.kind+'Pressed']?'已按下':'E 按下'}`);
  }
  draw(){
    const g=this.fx;g.clear();
    for(const t of this.turrets){
      const m=t.model,p=gunPivot(t,t.dir),color=m.owner==='boss'||m.state==='linking'?0xff5879:m.owner==='player'?0x68eeef:0x798896;
      g.fillStyle(color).fillRect(t.console.x,t.console.y+18,36,48);g.fillStyle(0xe3faff).fillRect(t.console.x+6,t.console.y+23,24,6);
      if(m.state==='linking'||m.owner==='boss'){
        const b=this.s.boss.body.center;g.lineStyle(3,color,.65).lineBetween(b.x,b.y,p[0],p[1]);
        for(let i=0;i<6;i++){const f=(i/6+this.e.clock/1800)%1;g.fillCircle(b.x+(p[0]-b.x)*f,b.y+(p[1]-b.y)*f,5);}
      }
      if(m.countering){g.fillStyle(0x152f3a).fillRect(t.x-64,t.roof-95,128,9);g.fillStyle(0x69fff0).fillRect(t.x-64,t.roof-95,128*m.counter/2,9);}
      if(t.locked)this.drawRay(g,t.locked,this.trace(t.locked),t.locked.laser?0xd77aff:0xffb650,2,.65);
    }
    for(const b of this.beams){this.drawRay(g,b,b.distance,b.laser?0xd483ff:0xffe2a2,b.laser?12:5,1);if(b.laser)this.drawRay(g,b,b.distance,0xffeeff,3,1);}
    for(const shot of this.shots)this.drawRay(g,shot,28,shot.owner==='player'?0x7df3f4:0xffc174,7,1);
    if(this.heat.dangerous){const r=layout.engine.heat;g.lineStyle(4,0xff8755,.6).strokeRect(...r);}
    if(this.e.clock>=this.nextPaint){
      this.nextPaint=this.e.clock+50;
      const view=this.s.cameras.main.worldView;
      for(const t of this.turrets)if(t.x>view.x-700&&t.x<view.right+700)this.renderer.turret(t.canvas,t,this.e.clock/1000);
      const r=layout.engine.heat;if(view.x<r[0]+r[2]+200&&view.right>r[0]-200)this.renderer.engine(this.engineCanvas,this.heat,this.e.clock/1000);
    }
    this.s.hud.setText(this.s.hud.text.replace('E interact | mouse aim gun | G remote power | M map | R retry','E 操作 / 按住反劫持 | W/S 楼梯 | M 地图 | R 重试').replace('ADAPTATION / P6','PORT / LIVE MECHANISMS').replace(/GUNS [A-Z]+/,'BATTERIES 3'));
    this.updateReviewStatus();
  }
  drawRay(g,shot,distance,color,width,alpha){const [x,y]=shot.origin,[dx,dy]=shot.unit;g.lineStyle(width,color,alpha).lineBetween(x,y,x+dx*distance,y+dy*distance);}
  update(delta){if(this.e.result){this.shots=[];this.beams=[];for(const t of this.turrets)t.locked=null;this.draw();return;}const dt=Math.min(delta,50)/1000;this.updateTurrets(dt);if(!this.e.result)this.updateHeat(dt);this.draw();}
  createReviewControls(){
    if(new URLSearchParams(location.search).get('review')!=='mechanisms')return;
    const panel=document.createElement('aside');this.panel=panel;panel.style.cssText='position:fixed;z-index:9000;bottom:8px;left:8px;background:#102531ef;color:#bde1e7;padding:10px;font:13px sans-serif;max-width:660px';
    panel.innerHTML='<b>设施实机检查</b> <a style="color:#8de1dd" href="?scene=rework&map=p7&review=mechanisms&entry=dock">Dock 入口</a> · <a style="color:#8de1dd" href="?scene=rework&map=p7&review=mechanisms&entry=defense">Defense 入口</a> · <a style="color:#8de1dd" href="?scene=rework&map=p7">正常出生点</a><br><label><input type="checkbox" checked> 检查时 Boss 待机（取消即恢复战斗）</label><div class="keys"></div><output style="display:block;white-space:pre-line" aria-label="实机状态"></output>';
    this.reviewHoldBoss=true;
    panel.querySelector('input').onchange=ev=>{this.reviewHoldBoss=ev.target.checked;if(this.reviewHoldBoss){this.e.pressure.cancel('inspection pause');this.e.action=null;this.cancelLink('inspection pause');}};
    const keys=panel.querySelector('.keys');
    for(const [name,key] of [['左行','A'],['右行','D'],['上楼','W'],['下楼','S'],['持续互动','E']]){
      const button=document.createElement('button');button.textContent=name;button.setAttribute('aria-pressed','false');button.style.margin='5px 3px 5px 0';
      button.onclick=()=>{const down=button.getAttribute('aria-pressed')!=='true';this.s.input.keyboard.addKey(key).isDown=down;this.s.input.keyboard.addKey(key).isUp=!down;
        if(key==='E'&&down)this.e.dropCargo();button.setAttribute('aria-pressed',String(down));button.textContent=down?`停止${name}`:name;};keys.append(button);
    }
    for(const [name,key,ms] of [['右移一步','D',600],['左移一步','A',600],['上行一层','W',400],['下行一层','S',400]]){
      const button=document.createElement('button');button.textContent=name;button.onclick=()=>{const k=this.s.input.keyboard.addKey(key);k.isDown=true;k.isUp=false;this.s.time.delayedCall(ms,()=>{k.isDown=false;k.isUp=true;});};keys.append(button);
    }
    const pause=document.createElement('button');pause.textContent='暂停';pause.onclick=()=>{this.s.toggleOverview();pause.textContent=this.s.overviewOpen?'继续':'暂停';};keys.append(pause);
    document.body.append(panel);
  }
  updateReviewStatus(){
    if(!this.panel)return;
    const e=this.e,p=this.s.player.body;
    this.panel.querySelector('output').textContent=`玩家 ${p.center.x.toFixed(0)}, ${p.bottom.toFixed(0)} | HP ${e.hp} | Boss ${e.bossHp.toFixed(1)} | ${e.result||'进行中'}\n主机 ${phases[this.heat.phase]} ${Math.round(this.heat.temperature*100)}% · 启动 ${this.heat.startPressed?'DOWN':'UP'} / 保险 ${this.heat.safetyPressed?'DOWN':'UP'} · 减速 ${this.s.playerThermalSlow??1}\n${this.turrets.map(t=>`${t.id} ${states[t.model.state]} ${t.model.remaining} 发 ${t.angle.toFixed(0)}°`).join(' | ')}\n${e.audit.slice(-3).map(a=>a.kind+(a.id?` ${a.id}`:'')+(a.owner?` ${a.owner}`:'')).join(' · ')}`;
  }
}
