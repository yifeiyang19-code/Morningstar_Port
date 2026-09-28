import PortNetworkEncounter from './PortNetworkEncounter.js';

const overlaps=(a,b)=>a.x<b.right&&a.x+a.width>b.left&&a.y<b.bottom&&a.y+a.height>b.top;

export default class PortDestructionEncounter extends PortNetworkEncounter {
  constructor(scene){
    super(scene);
    this.demolition=null;this.nextDemolition=4500;
    const span=this.nodes.find(n=>n.type==='p4_bridge_segment');
    this.breakables=[
      {key:'shelter',name:'Cargo shelter',...this.shelter},
      {key:'door',name:'Service door',...this.gate},
      {key:'bridge',name:'Service span 1',...span},
      {key:'battery',name:'Battery A',...this.turrets[0]}
    ].map(n=>({...n,hp:2,state:'intact'}));
    this.destructionGraphics=scene.add.graphics().setDepth(55);
    this.destructionLabels=this.breakables.map(n=>scene.add.text(n.x,n.y-85,'',{fontFamily:'monospace',fontSize:'16px',color:'#e7c88a',backgroundColor:'#10202a'}).setDepth(110));
    this.say('P5: structures take two breach hits. Battery B and the cargo winch remain reusable.');
  }
  node(key){return this.breakables.find(n=>n.key===key);}
  startAttack(kind){
    if(kind==='breach'){if(this.clock>=this.nextDemolition)this.startDemolition('shelter');else super.startAttack('pulse');}
    else super.startAttack(kind);
  }
  startDemolition(key){
    if(!this.canBossAttack())return false;
    const node=this.node(key);
    if(!node||node.hp===0||this.result||this.demolition||this.clock<this.stunUntil)return false;
    this.pressure.cancel('structural breach');this.action=null;
    this.demolition={node,at:this.clock,committed:false,resolved:false};
    this.scene.boss.setVelocity(0,0).setFlipX(node.x<this.scene.boss.body.center.x).play('boss_attack_anim',true);
    this.log('structure-warning',{target:key,warning:1500,commit:900});
    this.say(`BREACH: ${node.name} — ${node.hp===2?'damage incoming':'COLLAPSE incoming'}. Leave the orange area!`);
    this.sound('destruction_charge_clean');return true;
  }
  cancelDemolition(reason){
    if(this.demolition)this.log('structure-cancelled',{target:this.demolition.node.key,reason});
    this.demolition=null;this.nextDemolition=this.clock+9000;
  }
  damageBoss(amount,source){this.cancelDemolition('environment hit');super.damageBoss(amount,source);}
  finish(result){this.cancelDemolition('encounter ended');super.finish(result);}
  damageStructure(key){
    const n=this.node(key);if(!n||n.hp===0)return false;
    n.hp--;n.state=n.hp?'damaged':'destroyed';
    if(!n.hp){
      if(key==='shelter'){
        this.shelterAlive=false;this.roofBody.destroy();
        this.scene.arena.solidRects=this.scene.arena.solidRects.filter(r=>r!==this.roofRect);
      }
      if(key==='door'){this.removeGeometry(this.gateGeometry);this.gateGeometry=null;this.gateClosed=false;}
      if(key==='bridge'){
        this.nodes.find(o=>o.id===n.id).disabled=true;
        const geo=this.bridgeGeometry.find(g=>g.values[0]===n.x&&g.values[1]===n.y);
        this.removeGeometry(geo);this.bridgeGeometry=this.bridgeGeometry.filter(g=>g!==geo);
      }
      if(key==='battery'){this.turrets[0].disabled=true;this.turrets[0].state='destroyed';}
      this.refreshGeometry();this.sound('tree_barrier_break_clean');
    }
    this.log('structure-hit',{target:key,state:n.state,hp:n.hp});
    this.say(`${n.name}: ${n.state.toUpperCase()}. Cargo winch and Battery B remain available.`);
    return true;
  }
  updateBoss(delta){
    if(!this.canBossAttack()){
      if(this.demolition)this.cancelDemolition('boss outside combat view');
      super.updateBoss(delta);return;
    }
    if(this.demolition){
      const a=this.demolition,age=this.clock-a.at,n=a.node;
      this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText(a.resolved?'RECOVERING':'STRUCTURAL BREACH');
      if(age>=900&&!a.committed){a.committed=true;this.log('structure-committed',{target:n.key});}
      if(age>=1500&&!a.resolved){
        a.resolved=true;this.damageStructure(n.key);this.sound('destruction_fire_clean');this.scene.cameras.main.shake(130,.004);
        this.impactEffect(n.x+n.width/2,n.y+n.height/2);
        const zone={x:n.x-32,y:n.y-24,width:n.width+64,height:n.key==='shelter'?this.floor-n.y+24:n.height+48};
        if(overlaps(zone,this.scene.player.body))this.hurt('Structural breach');
      }
      if(this.demolition&&age>=2100){this.demolition=null;this.nextDemolition=this.clock+9000;this.nextAttack=this.clock+1300;this.scene.boss.play('blue_idle_anim',true);}
      return;
    }
    if(this.clock>=this.nextDemolition&&this.clock>=this.nextAttack&&this.clock>=this.stunUntil&&!this.action&&!this.pressure.action&&!this.pressure.arsenal.action){
      const n=this.selectDemolition();
      if(n&&this.startDemolition(n.key))return;
    }
    super.updateBoss(delta);
  }
  selectDemolition(){
    const p=this.scene.player.body,b=this.scene.boss.body;
    return this.breakables.find(n=>n.hp>0&&(n.key!=='door'||this.gateClosed)&&(n.key!=='bridge'||this.bridgeOpen)&&Math.hypot(b.center.x-n.x-n.width/2,b.center.y-n.y-n.height/2)<700&&Math.hypot(p.center.x-n.x-n.width/2,p.center.y-n.y-n.height/2)<480);
  }
  toggleGate(){if(this.node('door').hp===0){this.say('Service door destroyed — passage permanently open.');return;}super.toggleGate();}
  toggleBridge(){
    const nodes=this.nodes;
    if(this.node('bridge').hp===0)this.nodes=nodes.filter(n=>n.id!==this.node('bridge').id);
    try{super.toggleBridge();}finally{this.nodes=nodes;}
  }
  armTurret(t){if(t.disabled){this.say('Battery A destroyed. Battery B and the cargo winch remain available.');return;}super.armTurret(t);}
  updateTurrets(dt){const turrets=this.turrets;this.turrets=turrets.filter(t=>!t.disabled);try{super.updateTurrets(dt);}finally{this.turrets=turrets;}}
  drawNetwork(){
    super.drawNetwork();if(!this.breakables)return;
    const g=this.destructionGraphics;g.clear();
    this.breakables.forEach((n,i)=>{
      const color=n.hp===2?0x83c2ba:n.hp===1?0xffb75b:0x8d7970;
      this.destructionLabels[i].setText(`${n.name} / ${n.state.toUpperCase()}`);
      if(this.scene.reworkPhase==='P7'&&n.key==='battery')this.destructionLabels[i].setPosition(n.x-68,n.y-210);
      if(this.scene.reworkPhase!=='P7'){
      if(n.hp>0){g.lineStyle(n.hp===1?4:2,color,.9).strokeRect(n.x,n.y,n.width,n.height);
        if(n.hp===1)g.lineStyle(3,0xffbd70).beginPath().moveTo(n.x+n.width*.3,n.y).lineTo(n.x+n.width*.45,n.y+n.height*.5).lineTo(n.x+n.width*.35,n.y+n.height).strokePath();
      }else{
        if(n.key==='battery')g.fillStyle(0x28303b).fillRect(n.x-10,n.y-78,n.width+65,n.height+78);
        for(let j=0;j<5;j++){if(n.key==='bridge'&&j>0&&j<4)continue;g.fillStyle(color,.7).fillRect(n.x+j*n.width/5,n.key==='shelter'?this.floor-4:n.y+n.height-4,12+j%2*8,4);}
      }
      }
      if(this.demolition?.node===n&&!this.demolition.resolved){
        g.fillStyle(this.demolition.committed?0xff574c:0xffb54c,.16).fillRect(n.x-32,n.y-24,n.width+64,n.key==='shelter'?this.floor-n.y+24:n.height+48);
        g.lineStyle(4,0xffa45e).strokeRect(n.x-32,n.y-24,n.width+64,n.key==='shelter'?this.floor-n.y+24:n.height+48);
        g.fillStyle(0xffdc9c).fillRect(n.x,n.y-12,n.width*Math.min(1,(this.clock-this.demolition.at)/1500),6);
      }
    });
    this.scene.hud.setText(this.scene.hud.text.replace('PORT NETWORK / P4','DESTRUCTION / P5'));
  }
}
