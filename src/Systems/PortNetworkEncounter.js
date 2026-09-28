import CargoEncounter from './CargoEncounter.js';
import ReworkBossPressure from './ReworkBossPressure.js';

const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
const rect=o=>({x:o.x,y:o.y,width:o.width,height:o.height});
const property=(o,key,fallback)=>o.properties?.find(p=>p.name===key)?.value??fallback;

export default class PortNetworkEncounter extends CargoEncounter {
  constructor(scene) {
    super(scene);
    this.hp=6;this.bossHp=12;this.power='utility';this.remotePower=false;
    this.nodes=scene.arena.readObjectLayer('DYNAMIC').filter(o=>o.type.startsWith('p4_'));
    this.lift={...this.nodes.find(o=>o.type==='p4_lift'),target:4320};
    this.lift.top=property(this.lift,'top',3040);this.lift.bottom=this.lift.y;
    this.lift.target=this.lift.y;this.lift.speed=property(this.lift,'speed',180);
    this.lift.collision=this.addGeometry(this.lift,true);
    this.gate=this.nodes.find(o=>o.type==='p4_gate');this.gateClosed=false;
    this.bridgeOpen=false;this.bridgeGeometry=[];this.cargoGeometry=null;
    this.turrets=this.nodes.filter(o=>o.type==='p4_turret').map(o=>({...o,angle:Math.PI,state:'ready',at:0}));
    this.shots=[];this.networkGraphics=scene.add.graphics().setDepth(40);
    this.labels=this.nodes.filter(o=>!['p4_bridge_segment','p4_gate'].includes(o.type)).map(o=>({node:o,text:scene.add.text(o.x,o.y-52,'',{fontFamily:'monospace',fontSize:'17px',color:'#b8eff0',backgroundColor:'#101c28dd',padding:{x:4,y:3}}).setDepth(100)}));
    this.keyG=scene.input.keyboard.addKey('G');
    this.pressure=new ReworkBossPressure(this);
    this.message='Cargo: E drops / retrieves a solid crate. Underport routes power to lifts or guns.';this.messageUntil=9000;
    this.refreshGeometry();
  }

  updateBoss(delta) {
    if(!this.pressure.update(delta))super.updateBoss(delta);
  }
  damageBoss(amount,source) {
    this.pressure.cancel('environment hit');
    super.damageBoss(amount,source);
  }
  finish(result) {
    this.pressure?.cancel('encounter ended');
    super.finish(result);
  }
  addGeometry(o,oneWay=false) {
    const s=this.scene,values=[o.x,o.y,o.width,o.height];
    const list=oneWay?s.arena.platformRects:s.arena.solidRects;list.push(values);
    const body=s.arena.createStaticRect(o.name||'network geometry',...values,oneWay?s.platformBodies:s.solidBodies,{kind:oneWay?'platform':'solid',oneWay});
    s.arena.allRects=[...s.arena.solidRects,...s.arena.platformRects];
    return {values,body,oneWay};
  }
  removeGeometry(geometry) {
    if(!geometry)return;
    const s=this.scene,key=geometry.oneWay?'platformRects':'solidRects';
    s.arena[key]=s.arena[key].filter(r=>r!==geometry.values);geometry.body.destroy();this.refreshGeometry();
  }
  occupied(o) {return [this.scene.player.body,this.scene.boss.body].some(b=>overlap(o,b));}
  nearby(o,radius=150) {
    const p=this.scene.player.body;
    return Math.hypot(p.center.x-(o.x+o.width/2),p.bottom-(o.y+o.height))<radius;
  }
  interaction() {
    const candidates=this.nodes.filter(o=>['p4_power','p4_gate_control','p4_lift_call','p4_bridge_control','p4_turret'].includes(o.type));
    candidates.push({...this.console,type:'cargo',name:'Cargo crane'});
    candidates.push({...this.lift,y:this.lift.y-64,height:64,type:'lift_ride',name:'Dock lift'});
    candidates.push(...(this.scene.cargoArt?.interactables||[]));
    candidates.push(...(this.scene.portArt?.interactables||[]));
    candidates.push(...(this.scene.portMechanisms?.interactables||[]));
    const p=this.scene.player.body;
    return candidates.filter(o=>this.nearby(o,o.type==='cargo'?260:150)).sort((a,b)=>
      Math.hypot(p.center.x-a.x-a.width/2,p.bottom-a.y-a.height)-Math.hypot(p.center.x-b.x-b.width/2,p.bottom-b.y-b.height))[0];
  }
  // The base encounter routes E through this method; choose the nearest real console.
  dropCargo() {
    const node=this.interaction();
    if(!node){this.say('Approach a labeled console. M shows the port network.');return;}
    switch(node.type) {
      case 'port_mechanism': this.scene.portMechanisms.interact(node);return;
      case 'p7_cargo': this.scene.cargoArt.interact(node);return;
      case 'p7_port': this.scene.portArt.interact(node);return;
      case 'p4_power': this.switchPower();return;
      case 'p4_turret': this.armTurret(this.turrets.find(t=>t.id===node.id));return;
      case 'p4_gate_control': this.toggleGate();return;
      case 'p4_bridge_control': this.toggleBridge();return;
      case 'p4_lift_call': this.callLift(property(node,'target',this.lift.top));return;
      case 'lift_ride': this.callLift(this.lift.target===this.lift.top?this.lift.bottom:this.lift.top);return;
      default:
        if(this.craneState==='landed'){
          this.removeGeometry(this.cargoGeometry);this.cargoGeometry=null;this.craneState='reload';this.craneAt=this.clock;
          this.log('cargo-retrieve');this.say('Winch lifting. The cargo cover and platform are removed.');
        }else super.dropCargo();
    }
  }
  switchPower() {
    this.power=this.power==='utility'?'defense':'utility';this.remotePower=true;
    if(this.power==='defense'&&this.gateClosed){this.removeGeometry(this.gateGeometry);this.gateClosed=false;}
    if(this.power==='utility')for(const turret of this.turrets)if(turret.state==='charging'){turret.state='ready';this.log('turret-cancelled',{id:turret.id});}
    this.log('power-routed',{power:this.power});
    this.say(this.power==='defense'?'DEFENSE powered: guns online, lift stopped, service door fails open.':'UTILITY powered: lift and bridge controls online, guns offline.');
    this.sound('turret_deploy_clean');
    if(this.power==='defense')this.scene.portMechanisms?.supplyOne();
  }
  toggleGate() {
    if(this.power!=='utility'){this.say('Service door stays open without utility power.');return;}
    if(this.gateClosed){this.removeGeometry(this.gateGeometry);this.gateClosed=false;}
    else {
      if(this.occupied(this.gate)){this.say('Door obstructed — clear the opening first.');return;}
      this.gateGeometry=this.addGeometry(this.gate);this.gateClosed=true;this.refreshGeometry();
    }
    this.log('gate-changed',{closed:this.gateClosed});this.say(this.gateClosed?'Door closed. The upper service route remains open.':'Service door open.');
  }
  toggleBridge() {
    if(this.power!=='utility'){this.say('Bridge winches need UTILITY power. G switches the unlocked remote bus.');return;}
    const segments=this.nodes.filter(o=>o.type==='p4_bridge_segment');
    if(this.bridgeOpen){
      if(segments.some(o=>this.occupied({...o,y:o.y-190,height:214}))){this.say('Service span occupied — retraction blocked.');return;}
      for(const geo of this.bridgeGeometry)this.removeGeometry(geo);this.bridgeGeometry=[];
    }else this.bridgeGeometry=segments.map(o=>this.addGeometry(o,true));
    this.bridgeOpen=!this.bridgeOpen;this.refreshGeometry();
    this.log('bridge-changed',{extended:this.bridgeOpen});this.say(this.bridgeOpen?'Bridge service spans extended. Both towers now share a continuous maintenance route.':'Bridge spans retracted. Original jump routes remain.');
  }
  callLift(target) {
    if(this.power!=='utility'){this.say('Lift has no power. Use the blue service ladder or restore UTILITY.');return;}
    this.lift.target=target;this.log('lift-called',{target});this.say('Dock lift moving. E aboard reverses its destination.');
  }
  updateLift(dt) {
    const l=this.lift;if(this.power!=='utility'||l.y===l.target)return;
    const dy=Phaser.Math.Clamp(l.target-l.y,-l.speed*dt,l.speed*dt);
    const riders=[this.scene.player,this.scene.boss].filter(actor=>{
      const b=actor.body;return b.right>l.x&&b.left<l.x+l.width&&Math.abs(b.bottom-l.y)<10&&b.velocity.y>=-8;
    });
    // Stop before carrying a rider into a roof or another solid structure.
    for(const actor of riders){const b=actor.body,next={x:b.x,y:b.y+dy,width:b.width,height:b.height};
      if(this.scene.arena.solidRects.some(([x,y,width,height])=>overlap(next,{x,y,width,height})))return;
    }
    l.y+=dy;l.collision.values[1]=l.y;
    l.collision.body.y=l.y+l.height/2;l.collision.body.body.updateFromGameObject();
    l.collision.body.cullBounds.y=l.y;
    for(const actor of riders){actor.y+=dy;actor.body.updateFromGameObject();actor.body.velocity.y=0;}
    if(l.y===l.target)this.log('lift-arrived',{y:l.y});
  }
  updateCrane(dt) {
    const c=this.crane;
    if(this.craneState==='armed'&&this.clock-this.craneAt>=600){this.craneState='falling';this.crateV=0;this.log('cargo-drop');}
    if(this.craneState==='falling'){
      const previous=this.crateY;this.crateV+=1300*dt;this.crateY=Math.min(this.floor-c.height,this.crateY+this.crateV*dt);
      const swept={x:c.x,y:previous,width:c.width,height:this.crateY-previous+c.height};
      if(!this.crateHit&&overlap(swept,this.scene.boss.body)){this.crateHit=true;this.damageBoss(1,'cargo-hit');this.say('Cargo hit. Leave it down as cover, or E at the console to retrieve.');}
      if(overlap(swept,this.scene.player.body))this.hurt('Cargo');
      if(this.crateY>=this.floor-c.height){this.craneState='landed';this.log('cargo-land',{hit:this.crateHit});this.say('Cargo down. Clear its footprint to make a solid platform; E retrieves it.');}
    }
    if(this.craneState==='landed'&&!this.cargoGeometry){
      const o={name:'Cargo cover',x:c.x,y:this.crateY,width:c.width,height:c.height};
      if(!this.occupied(o)){this.cargoGeometry=this.addGeometry(o);this.refreshGeometry();this.log('cargo-solid');}
    }
    if(this.craneState==='reload'){
      this.crateY=Phaser.Math.Linear(this.floor-c.height,c.y,Math.min(1,(this.clock-this.craneAt)/4000));
      if(this.clock-this.craneAt>=4000){this.craneState='ready';this.crateY=c.y;this.log('crane-ready');}
    }
  }
  armTurret(t) {
    if(this.power!=='defense'){this.say(this.remotePower?'Gun offline. G routes power to DEFENSE.':'Gun offline. First route DEFENSE at the Underport breaker.');return;}
    if(t.state!=='ready'){this.say('Gun charging or cooling — keep the locked firing lane clear.');return;}
    t.state='charging';t.at=this.clock;this.log('turret-armed',{id:t.id,angle:t.angle});
    this.say('Aim locked. Shot in 0.9s — lure the guardian across the amber line.');this.sound('destruction_charge_clean');
  }
  updateTurrets(dt) {
    for(const t of this.turrets){
      if(t.state==='ready'&&this.nearby(t)){
        const pointer=this.scene.input.activePointer.positionToCamera(this.scene.cameras.main);
        t.angle=Math.atan2(pointer.y-(t.y-44),pointer.x-(t.x+32));
      }
      if(t.state==='charging'&&this.clock-t.at>=property(t,'charge',900)){
        t.state='cooldown';t.at=this.clock;
        this.shots.push({facility:t.id,x:t.x+32,y:t.y-44,dx:Math.cos(t.angle),dy:Math.sin(t.angle),travel:0,range:property(t,'range',2000),damage:property(t,'damage',3)});
        this.log('turret-fired',{id:t.id});this.sound('destruction_fire_clean');
      }
      if(t.state==='cooldown'&&this.clock-t.at>=property(t,'cooldown',6000))t.state='ready';
    }
    for(const shot of this.shots){
      // Small swept steps stop a fast shell at the first wall or actor, never through it.
      const distance=1100*dt,steps=Math.ceil(distance/6);
      for(let i=0;i<steps&&!shot.done;i++){
        shot.x+=shot.dx*distance/steps;shot.y+=shot.dy*distance/steps;shot.travel+=distance/steps;
        const box={x:shot.x-6,y:shot.y-6,width:12,height:12};
        if(this.scene.arena.solidRects.some(([x,y,width,height])=>overlap(box,{x,y,width,height}))){shot.done=true;this.log('shell-blocked');}
        else if(overlap(box,this.scene.boss.body)){shot.done=true;this.damageBoss(shot.damage,'turret-hit',{facility:shot.facility});this.say('BATTERY HIT — guardian staggered.');}
        else if(overlap(box,this.scene.player.body)){shot.done=true;this.hurt('Battery shell');}
        else if(shot.travel>=shot.range){shot.done=true;this.log('shell-missed');}
      }
    }
    this.shots=this.shots.filter(s=>!s.done);
  }
  update(delta) {
    super.update(delta);
    if(this.result)return;
    const dt=Math.min(delta,50)/1000;
    const node=this.interaction();
    if(Phaser.Input.Keyboard.JustDown(this.keyG)){
      if(this.remotePower&&node&&['p4_turret','p4_bridge_control','p4_power','p4_lift_call','lift_ride'].includes(node.type))this.switchPower();
      else this.say('Remote routing unlocks at the Underport breaker; use G beside a linked console.');
    }
    this.updateLift(dt);this.updateTurrets(dt);this.drawNetwork();
  }
  draw() {
    super.draw();
    if(this.nodes)this.drawNetwork();
  }
  drawNetwork() {
    const g=this.networkGraphics,l=this.lift;g.clear();
    if(this.scene.reworkPhase!=='P7'){
    g.lineStyle(3,this.power==='utility'?0x72e6c4:0x526879).lineBetween(l.x,l.top,l.x,l.bottom).lineBetween(l.x+l.width,l.top,l.x+l.width,l.bottom);
    g.fillStyle(this.power==='utility'?0x65cdb4:0x526879).fillRect(l.x,l.y,l.width,l.height);
    g.lineStyle(3,0xe0fff5).lineBetween(l.x,l.y,l.x+l.width,l.y);
    const door=this.gate;g.lineStyle(3,0xe7b573).strokeRect(door.x,door.y,door.width,door.height);
    if(this.gateClosed)g.fillStyle(0x826149).fillRect(door.x,door.y,door.width,door.height);
    for(const o of this.nodes){
      if(o.type==='p4_bridge_segment'){
        if(this.bridgeOpen&&!o.disabled)g.fillStyle(0x65cdb4).fillRect(o.x,o.y,o.width,o.height);
        else if(!o.disabled)g.lineStyle(2,0x526879,0.5).strokeRect(o.x,o.y,o.width,o.height);
      }else if(['p4_power','p4_bridge_control','p4_lift_call','p4_gate_control'].includes(o.type)){
        g.fillStyle(o.type==='p4_power'?(this.power==='defense'?0xffce73:0x65cdb4):0x65cdb4).fillRect(o.x,o.y,o.width,o.height);
      }
    }
    }
    for(const t of this.turrets){
      if(t.disabled)continue;
      const x=t.x+32,y=t.y-44,ready=this.power==='defense';
      if(this.scene.reworkPhase!=='P7'){
        g.fillStyle(ready?0xc9aa63:0x586774).fillCircle(x,y,32);
        g.lineStyle(15,ready?0xffd27d:0x7a8d99).lineBetween(x,y,x+Math.cos(t.angle)*76,y+Math.sin(t.angle)*76);
      }
      if(t.state==='charging'||this.nearby(t)){
        const range=property(t,'range',2000);
        g.lineStyle(t.state==='charging'?4:2,ready?0xffc878:0x7a8d99,0.7).lineBetween(x,y,x+Math.cos(t.angle)*range,y+Math.sin(t.angle)*range);
      }
    }
    for(const shot of this.shots){g.lineStyle(7,0xfff1b5).lineBetween(shot.x-shot.dx*32,shot.y-shot.dy*32,shot.x,shot.y);}
    for(const {node,text} of this.labels){
      let state='E interact';
      if(node.type==='p4_power')state=`E route: ${this.power.toUpperCase()}`;
      if(node.type==='p4_turret'){const t=this.turrets.find(t=>t.id===node.id);state=t.disabled?'DESTROYED / use Battery B':this.power==='defense'?`E fire / ${t.state} / mouse aim`:'OFFLINE / needs DEFENSE';if(this.scene.reworkPhase==='P7')text.setPosition(node.x-68,node.y-154);}
      if(node.type==='p4_bridge_control')state=`E ${this.bridgeOpen?'retract':'extend'} service spans`;
      if(node.type==='p4_lift_call')state=this.power==='utility'?'E call lift':'OFFLINE / use ladder';
      if(node.type==='p4_lift'){text.setPosition(l.x,l.y-50);state=this.power==='utility'?'E aboard: reverse':'STOPPED / ladder available';}
      text.setText(`${node.name}\n${state}`);
    }
    const node=this.interaction();
    this.scene.hud.setText([
      `PORT NETWORK / P4   HEALTH ${this.hp}/6   GUARDIAN ${this.bossHp}/12`,
      'A/D move | SPACE jump x2 | double-tap dash | Q blink | F parry',
      'E interact | mouse aim gun | G remote power | M map | R retry',
      `POWER ${this.power.toUpperCase()} | LIFT ${this.power==='utility'?'ONLINE':'STOPPED'} | GUNS ${this.power==='defense'?'ONLINE':'OFFLINE'} | BRIDGE ${this.bridgeOpen?'EXTENDED':'GAPS'}`,
      node?`NEAR: ${node.name}`:'Cargo: drop / cover. Dock: lift. Underport: power. Defense: aim / fire.',
      this.clock<this.messageUntil?this.message:'M: find the Underport breaker and both tower maintenance consoles.'
    ]);
    if(this.result==='victory')this.banner.setText('GUARDIAN DISABLED\nPort network encounter complete — R to replay');
  }
}
