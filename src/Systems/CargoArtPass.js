// P7 visual sample. All collision and interaction state remains encounter-owned.
export default class CargoArtPass {
  static preload(scene){
    for(const name of ['cargo-backdrop','deck','platform','cargo-load','shelter-intact','shelter-damaged','shelter-rubble','store-shutter'])scene.load.image('p7-'+name,`assets/images/rework/p7/${name}.png`);
    scene.load.image('p7-console','assets/tiles/p6-input/cover_147.png');
  }
  constructor(scene){
    this.s=scene;this.e=scene.encounter;this.objects=[];
    this.image(1472,2048,'cargo-backdrop',-80);
    // Repaint only actual structural rectangles, including the existing maintenance deck.
    for(const [list,key] of [[scene.arena.solidRects,'deck'],[scene.arena.platformRects,'platform']]){
      for(const [x,y,w,h] of list){
        if(x>=3904||x+w<=1472||y<2048||y>=3328||list===scene.arena.solidRects&&y===this.e.shelter.y)continue;
        const left=Math.max(1472,x),width=Math.min(x+w,3904)-left;
        const fill=scene.add.rectangle(left,y,width,h,0x25283f).setOrigin(0).setDepth(-60);this.objects.push(fill);
        const strip=scene.add.tileSprite(left,y,width/2,Math.min(h,32)/2,'p7-'+key).setOrigin(0).setScale(2).setDepth(-59);this.objects.push(strip);
      }
    }
    this.roof=this.image(this.e.shelter.x,this.e.shelter.y,'shelter-intact',36);
    this.rubble=this.image(this.e.shelter.x,this.e.floor-32,'shelter-rubble',36).setVisible(false);
    this.load=this.image(this.e.crane.x,this.e.crateY,'cargo-load',36);
    this.console=this.image(this.e.console.x+8,this.e.console.y,'console',-20);
    this.cables=scene.add.graphics().setDepth(34);this.objects.push(this.cables);
    this.sign=scene.add.text(2170,2700,'CARGO 07\nE / HOIST CONTROL',{fontFamily:'monospace',fontSize:'18px',color:'#b9cbd1',backgroundColor:'#15202b',padding:{x:8,y:6}}).setDepth(-55);this.objects.push(this.sign);
    this.interactables=[
      {type:'p7_cargo',key:'store',name:'B-07 / maintenance store',x:1760,y:3008,width:40,height:64},
      {type:'p7_cargo',key:'monitor',name:'Hoist diagnostics',x:2140,y:3008,width:40,height:64},
      {type:'p7_cargo',key:'lights',name:'Cargo work lights',x:2720,y:3008,width:40,height:64}
    ];
    this.door={open:false,from:0,to:0,at:0,progress:0};this.kitUsed=false;this.lightsOn=true;this.monitorUntil=0;
    this.doorArt=scene.add.graphics().setDepth(-70);this.detailArt=scene.add.graphics().setDepth(-54);
    this.shutter=this.image(1600,2740,'store-shutter',-69);
    this.prompt=scene.add.text(0,0,'',{fontFamily:'monospace',fontSize:'17px',color:'#d6e8df',backgroundColor:'#0e1a26',padding:{x:8,y:5}}).setOrigin(.5,1).setDepth(110);
    this.readout=scene.add.text(2090,2860,'',{fontFamily:'monospace',fontSize:'16px',color:'#b5e9d5',backgroundColor:'#0c1724',padding:{x:10,y:8}}).setDepth(112).setVisible(false);
    this.objects.push(this.doorArt,this.detailArt,this.prompt,this.readout);
    this.previous=null;this.update();
    this.e.say('Cargo: E near store / diagnostics / lights. B-07 contains one repair kit.');
  }
  interact(node){
    if(this.e.result)return;
    if(node.key==='store'){
      if(Math.abs(this.door.progress-this.door.to)>.01){this.e.say('Shutter moving — wait for the motor to stop.');return;}
      if(this.door.open&&!this.kitUsed&&this.e.hp<6){
        const before=this.e.hp;this.e.hp=Math.min(6,this.e.hp+2);this.kitUsed=true;
        this.e.log('p7-kit-collected',{healed:this.e.hp-before,hp:this.e.hp});this.e.say('Maintenance kit used. This store is now empty.');this.e.sound('tree_barrier_raise_clean');return;
      }
      this.door.from=this.door.progress;this.door.open=!this.door.open;this.door.to=this.door.open?1:0;this.door.at=this.e.clock;
      this.e.log('p7-store-toggle',{open:this.door.open});this.e.sound('turret_deploy_clean');
      this.e.say(this.door.open?'B-07 opening. E collects the repair kit when injured (+2 health).':'B-07 closing. Unused kit remains stored.');
    }else if(node.key==='lights'){
      this.lightsOn=!this.lightsOn;this.e.log('p7-lights-toggle',{on:this.lightsOn});this.e.sound('turret_deploy_clean');
      this.e.say(this.lightsOn?'Work lights ON. Drop warning follows the hoist cycle.':'Work lights OFF. Combat and drop warnings remain visible.');
    }else{
      this.monitorUntil=this.monitorUntil>this.e.clock?0:this.e.clock+7000;
      this.e.log('p7-diagnostics',{visible:this.monitorUntil>this.e.clock});this.e.sound('turret_deploy_clean');
    }
  }
  drawInteractions(){
    const e=this.e,d=this.door,g=this.doorArt,f=this.detailArt;
    d.progress=d.from+(d.to-d.from)*Math.min(1,(e.clock-d.at)/900);
    g.clear();f.clear();
    // A background storage bay: no new passage or solid collider is implied.
    g.fillStyle(0x0d1722).fillRect(1600,2740,376,332);
    for(const y of [2820,2900,2980]){
      g.fillStyle(0x263b49).fillRect(1614,y,348,8);
      for(let x=1624;x<1940;x+=66){
        g.fillStyle(0x43515b).fillRect(x,y-30,44,28);g.fillStyle(0x7e8b8e).fillRect(x+4,y-28,34,3);
        g.fillStyle(0x172735).fillRect(x+16,y-35,13,5).fillRect(x+3,y-22,38,2);
        g.fillStyle(0xa0a798).fillRect(x+7,y-22,3,6).fillRect(x+33,y-22,3,6);
        g.fillStyle(0x87968b).fillRect(x+17,y-16,13,6);g.fillStyle(0x243a46).fillRect(x+19,y-14,9,2);
      }
    }
    if(!this.kitUsed){
      g.fillStyle(0x708e7d).fillRect(1780,3004,56,42);g.lineStyle(2,0xb1c8b5).strokeRect(1780,3004,56,42);
      g.fillStyle(0xd5e4ce).fillRect(1804,3012,8,25).fillRect(1796,3020,24,8);
      g.fillStyle(0x172735).fillRect(1798,2998,20,6);g.fillStyle(0xc6cdb6).fillRect(1784,3022,3,8).fillRect(1829,3022,3,8);
    }
    const height=332*(1-d.progress);
    const rolled=Math.floor(166*d.progress);
    this.shutter.setY(2740-rolled*2).setVisible(height>0).setCrop(0,rolled,188,Math.max(1,166-rolled));
    // Individual control boxes, cable glands, status lamps and switch handles.
    for(const n of this.interactables){
      const x=n.x,y=n.y;
      f.fillStyle(0x101a25).fillRect(x-3,y-3,n.width+6,n.height+6);
      f.fillStyle(0x526373).fillRect(x,y,n.width,n.height);f.fillStyle(0x86989e).fillRect(x,y,n.width,3);
      f.fillStyle(0x122631).fillRect(x+5,y+8,30,22);
      const on=n.key==='lights'?this.lightsOn:n.key==='store'?d.open:true;
      f.fillStyle(on?0x83cfae:0xab8660).fillRect(x+9,y+12,7,4);
      f.fillStyle(0x547e86).fillRect(x+9,y+20,22,2);
      f.fillStyle(0x142534).fillRect(x+14,y+36,12,16);
      f.fillStyle(0xc3bba2).fillRect(x+17,y+(on?35:43),6,10);
      for(const dx of [3,34])for(const dy of [4,57])f.fillStyle(0xb0b7ad).fillRect(x+dx,y+dy,2,2);
      f.fillStyle(0x334957).fillRect(x+16,y+64,8,10);
    }
    // Work lamps are independent of combat warnings; beam brightness is deliberately subdued.
    for(const x of [2370,2790]){
      f.fillStyle(0x172633).fillRect(x-22,2680,44,14);
      f.fillStyle(this.lightsOn?0xe3c99a:0x58636b).fillRect(x-17,2689,34,4);
      if(this.lightsOn){f.fillStyle(0xd2bc87,.065).fillTriangle(x-14,2696,x-126,3072,x+126,3072);f.fillTriangle(x+14,2696,x-14,2696,x+126,3072);}
    }
    const moving=['armed','falling'].includes(e.craneState);
    const pulse=moving&&(Math.floor(e.clock/180)%2===0);
    for(const x of [e.crane.x-14,e.crane.x+e.crane.width+8]){
      f.fillStyle(0x182633).fillRect(x,e.floor-12,6,12);
      f.fillStyle(pulse?0xffbd69:0x856348).fillRect(x,e.floor-12,6,4);
    }
    const near=e.interaction(),node=near?.type==='p7_cargo'?near:null;
    this.prompt.setVisible(!!node&&!e.result);
    if(node){
      const label=node.key==='lights'?`E / WORK LIGHTS ${this.lightsOn?'OFF':'ON'}`:node.key==='monitor'?'E / HOIST DIAGNOSTICS':d.progress!==d.to?'SHUTTER MOVING':d.open&&!this.kitUsed&&e.hp<6?'E / REPAIR +2 HP':`E / ${d.open?'CLOSE':'OPEN'} B-07${this.kitUsed?' / EMPTY':''}`;
      this.prompt.setPosition(node.x+20,node.y-14).setText(label);
    }
    this.readout.setVisible(this.monitorUntil>e.clock&&!e.result&&Math.hypot(this.s.player.body.center.x-2160,this.s.player.body.bottom-3072)<360);
    if(this.readout.visible)this.readout.setText(`HOIST 07 / LIVE\nLOAD: ${e.craneState.toUpperCase()}\nSHELTER: ${e.node('shelter').state.toUpperCase()}\nSTORE: ${this.kitUsed?'EMPTY':'1 REPAIR KIT'}\nE at hoist: ${e.craneState==='landed'?'RETRIEVE':'DROP'}`);
  }
  image(x,y,name,depth){const image=this.s.add.image(x,y,'p7-'+name).setOrigin(0).setScale(2).setDepth(depth);this.objects.push(image);return image;}
  update(){
    const e=this.e,state=e.node('shelter').state;
    if(state!==this.previous){
      this.roof.setVisible(state!=='destroyed');this.rubble.setVisible(state==='destroyed');
      if(state!=='destroyed')this.roof.setTexture('p7-shelter-'+state);
      this.previous=state;
    }
    this.load.y=e.crateY;
    this.console.setTint(e.craneState==='ready'?0xffffff:0x8b9dba);
    const g=this.cables,c=e.crane;g.clear();
    for(const dx of [48,112]){
      g.fillStyle(0x101725).fillRect(c.x+dx-2,2440,6,Math.max(0,e.crateY-2440));
      g.fillStyle(0x8598a8).fillRect(c.x+dx,2440,2,Math.max(0,e.crateY-2440));
    }
    const active=['armed','falling'].includes(e.craneState);
    g.fillStyle(active?0xffb85e:0x64d6b3).fillRect(e.console.x+10,e.console.y+6,8,4);
    this.drawInteractions();
    this.s.hud.setText(this.s.hud.text.replace('ADAPTATION / P6','CARGO ART / P7'));
  }
}
