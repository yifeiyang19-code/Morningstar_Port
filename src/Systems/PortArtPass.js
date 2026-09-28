// P7 full-port presentation. Geometry and combat remain owned by the encounter.
export default class PortArtPass {
  static preload(s){for(let row=0;row<2;row++)for(let col=0;col<3;col++)s.load.image(`p7-port-${col}-${row}`,`assets/images/rework/p7/port/port-${col}-${row}.png`);}
  constructor(s){
    this.s=s;this.e=s.encounter;this.objects=[];
    for(let row=0;row<2;row++)for(let col=0;col<3;col++)this.objects.push(s.add.image(col*4096,row*2240,`p7-port-${col}-${row}`).setOrigin(0).setScale(2).setDepth(-95));
    this.devices=s.add.graphics().setDepth(-20);this.back=s.add.graphics().setDepth(-48);this.ladderArt=s.add.graphics().setDepth(-51);
    this.objects.push(this.devices,this.back,this.ladderArt);
    this.prompt=s.add.text(0,0,'',{fontFamily:'monospace',fontSize:'17px',color:'#d2e7dc',backgroundColor:'#101e2b',padding:{x:8,y:5}}).setOrigin(.5,1).setDepth(114);
    this.readout=s.add.text(0,0,'',{fontFamily:'monospace',fontSize:'16px',color:'#baded5',backgroundColor:'#101e2b',padding:{x:10,y:8}}).setOrigin(.5,1).setDepth(113).setVisible(false);
    this.objects.push(this.prompt,this.readout);this.readoutUntil=0;this.activePanel=null;
    this.beacons={entry:true,east:true};this.dockLamps=true;this.pumpRun=true;
    this.interactables=[
      {key:'dock',name:'Dock floodlights',x:6760,y:3008,width:48,height:64},
      {key:'pump',name:'Coolant circulation',x:5620,y:3648,width:48,height:64},
      {key:'defense',name:'Battery diagnostics',x:10040,y:3008,width:48,height:64},
      {key:'entry',name:'Entry navigation beacon',x:600,y:704,width:48,height:64},
      {key:'east',name:'East navigation beacon',x:11080,y:704,width:48,height:64}
    ].map(n=>({...n,type:'p7_port'}));
    // Place the pump console on an existing reachable service floor.
    Object.assign(this.interactables.find(n=>n.key==='pump'),{x:4960,y:3488});
    const g=this.ladderArt;
    for(const o of s.arena.readObjectLayer('LADDERS')){
      const x=o.x+o.width/2;g.fillStyle(0x779ba3).fillRect(x-22,o.y,4,o.height).fillRect(x+18,o.y,4,o.height);
      for(let y=o.y;y<o.y+o.height;y+=28)g.fillRect(x-22,y,44,4);
      g.fillStyle(0xc2bc90).fillRect(x-28,o.y,56,4);
    }
    this.update();
    this.e.say('P7 / Full port: E at local controls. M shows towers, bridge, Dock, Defense and Underport.');
  }
  interact(n){
    if(this.e.result)return;
    if(n.key==='dock')this.dockLamps=!this.dockLamps;
    else if(n.key==='pump')this.pumpRun=!this.pumpRun;
    else if(n.key==='entry'||n.key==='east')this.beacons[n.key]=!this.beacons[n.key];
    this.activePanel=n;this.readoutUntil=this.e.clock+6500;
    this.e.log('p7-port-control',{control:n.key,value:n.key==='dock'?this.dockLamps:n.key==='pump'?this.pumpRun:this.beacons[n.key]??'diagnostics'});
    this.e.sound('turret_deploy_clean');
    const text=n.key==='dock'?`Dock floodlights ${this.dockLamps?'ON':'OFF'}. Lift power remains on the main bus.`:n.key==='pump'?`Coolant circulation ${this.pumpRun?'RUNNING':'STOPPED'}. Service flow indicators follow the pump.`:n.key==='defense'?'Battery diagnostics: aim and fire at the gun console.':`${n.key.toUpperCase()} beacon ${this.beacons[n.key]?'ON':'OFF'}. Bridge winches use the separate maintenance console.`;
    this.e.say(text);
  }
  box(g,x,y,w,h,on=true){
    g.fillStyle(0x10202d).fillRect(x-3,y-3,w+6,h+6);g.fillStyle(0x405867).fillRect(x,y,w,h);
    g.fillStyle(0x91a2a2).fillRect(x,y,w,3);g.fillStyle(0x142d38).fillRect(x+6,y+9,w-12,24);
    g.fillStyle(on?0x8bcaae:0x8b7764).fillRect(x+10,y+14,10,4);
    g.fillStyle(0x5c8490).fillRect(x+10,y+24,w-20,3);g.fillStyle(0xc0b89a).fillRect(x+w/2-3,y+h-21,6,12);
    for(const dx of [3,w-6])for(const dy of [4,h-7])g.fillStyle(0xadb5aa).fillRect(x+dx,y+dy,3,3);
  }
  update(){
    const e=this.e,g=this.devices,b=this.back,t=e.clock;g.clear();b.clear();
    const powered=e.power==='utility',l=e.lift;
    // Lift rails and hoist are behind actors, deck lip is at the actual support plane.
    for(const x of [l.x+8,l.x+l.width-12]){
      b.fillStyle(0x182c39).fillRect(x,l.top-100,10,l.bottom-l.top+100);b.fillStyle(0x81969b).fillRect(x+3,l.top-100,3,l.bottom-l.top+100);
      b.fillStyle(0x263c4a).fillRect(x,l.top-80,8,Math.max(0,l.y-l.top+80));
    }
    g.fillStyle(0x142736).fillRect(l.x,l.y,l.width,l.height);g.fillStyle(0x9cb4b7).fillRect(l.x,l.y,l.width,4);
    g.fillStyle(0x476579).fillRect(l.x+4,l.y+5,l.width-8,l.height-10);
    for(let x=l.x+12;x<l.x+l.width-12;x+=24)g.fillStyle(0xb1a16e).fillRect(x,l.y+9,12,4);
    for(const x of [l.x+8,l.x+l.width-16])g.fillStyle(powered?0x7fd5b8:0x795e49).fillRect(x,l.y-6,8,6);
    // Service door: states derive from both its live collider and destruction node.
    const door=e.gate,destroyed=e.node('door').hp===0,damaged=e.node('door').hp===1;
    b.fillStyle(0x152835).fillRect(door.x-8,door.y-10,door.width+16,door.height+10);
    b.fillStyle(0x667e86).fillRect(door.x-8,door.y-10,6,door.height+10).fillRect(door.x+door.width+2,door.y-10,6,door.height+10);
    if(e.gateClosed&&!destroyed){
      g.fillStyle(damaged?0x68594f:0x485d68).fillRect(door.x,door.y,door.width,door.height);
      for(let y=door.y+12;y<door.y+door.height;y+=30){g.fillStyle(0x1b3340).fillRect(door.x+6,y,door.width-12,4);g.fillStyle(0x9da594).fillRect(door.x+8,y+5,4,4);}
      if(damaged)g.lineStyle(4,0x182632).lineBetween(door.x+10,door.y+30,door.x+42,door.y+132).lineBetween(door.x+42,door.y+132,door.x+18,door.y+218);
    }else if(destroyed){for(let i=0;i<4;i++)g.fillStyle(0x59636c).fillRect(door.x+i*16,door.y+door.height-4-i%2*4,12,4);}
    else b.fillStyle(0x6fb8a4).fillRect(door.x+10,door.y-6,door.width-20,4);
    for(const n of e.nodes){
      if(n.type==='p4_bridge_segment'){
        if(e.bridgeOpen&&!n.disabled){
          g.fillStyle(0x263e50).fillRect(n.x,n.y,n.width,n.height);g.fillStyle(0xa6bdb4).fillRect(n.x,n.y,n.width,4);
          for(let x=n.x+8;x<n.x+n.width;x+=22)g.fillStyle(0x728d92).fillRect(x,n.y+10,12,4);
          if(n.id===e.node('bridge').id&&e.node('bridge').hp===1)g.lineStyle(3,0xc78960).lineBetween(n.x+60,n.y+2,n.x+90,n.y+20);
        }else{
          b.fillStyle(0x4b606c).fillRect(n.x,n.y,10,18).fillRect(n.x+n.width-10,n.y,10,18);
          if(n.disabled)b.lineStyle(3,0x796655).lineBetween(n.x+5,n.y+18,n.x+14,n.y+46);
        }
      }else if(['p4_power','p4_bridge_control','p4_lift_call','p4_gate_control'].includes(n.type))this.box(g,n.x,n.y,n.width,n.height,n.type==='p4_power'||powered);
    }
    for(const gun of e.turrets){
      const x=gun.x+32,y=gun.y-44,hp=gun===e.turrets[0]?e.node('battery').hp:2;
      g.fillStyle(0x1a2b38).fillRect(x-46,y+34,92,70);g.fillStyle(0x526470).fillRect(x-36,y+42,72,62);
      for(const dx of [-28,22])g.fillStyle(0xaaa98f).fillRect(x+dx,y+49,6,8);
      if(gun.disabled){
        g.fillStyle(0x3c4954).fillPoints([{x:x-50,y:y+45},{x:x-26,y:y+14},{x:x+22,y:y+27},{x:x+45,y:y+58}],true);
        g.lineStyle(5,0x9d7c60).lineBetween(x-23,y+17,x+20,y+29);continue;
      }
      const transform=(u,v)=>({x:x+Math.cos(gun.angle)*u-Math.sin(gun.angle)*v,y:y+Math.sin(gun.angle)*u+Math.cos(gun.angle)*v});
      g.fillStyle(0x132534).fillCircle(x,y,44);g.fillStyle(hp===1?0x786052:0x5c6c73).fillCircle(x,y,37);
      g.fillStyle(0x1c303e).fillPoints([transform(-28,-20),transform(93,-14),transform(93,14),transform(-28,20)],true);
      g.fillStyle(0x82959b).fillPoints([transform(-23,-14),transform(82,-10),transform(82,-5),transform(-23,-8)],true);
      g.fillStyle(0x526b78).fillPoints([transform(-23,-6),transform(76,-4),transform(76,8),transform(-23,14)],true);
      for(const u of [30,56,78]){const a=transform(u,-16),c=transform(u,16);g.lineStyle(5,0xb0a689).lineBetween(a.x,a.y,c.x,c.y);}
      g.fillStyle(0x223846).fillCircle(x,y,17);g.fillStyle(e.power==='defense'?0x9ee1c7:0x70665a).fillCircle(x,y,5);
      if(gun.state==='charging'){const a=transform(93,0);g.fillStyle(0xffce8d,.5+Math.sin(t*.02)*.25).fillCircle(a.x,a.y,9);}
      if(hp===1)g.lineStyle(3,0xcc9265).lineBetween(x-23,y-20,x-5,y-6).lineBetween(x-5,y-6,x-15,y+10);
    }
    for(const n of this.interactables)this.box(g,n.x,n.y,n.width,n.height,n.key==='pump'?this.pumpRun:n.key==='dock'?this.dockLamps:this.beacons[n.key]??true);
    // Dock floodlight heads, and an observable circulation flow on the service conduit.
    for(const x of [6530,7240]){
      b.fillStyle(0x263f4e).fillRect(x,2720,6,352).fillRect(x-18,2718,42,14);
      b.fillStyle(this.dockLamps?0xdbce9c:0x485661).fillRect(x-14,2727,34,4);
      if(this.dockLamps)b.fillStyle(0xb4d3c0,.06).fillTriangle(x,2733,x-120,3070,x+120,3070);
    }
    b.fillStyle(0x18333d).fillRect(4760,3582,620,16);b.fillStyle(0x547f80).fillRect(4760,3584,620,3);
    if(this.pumpRun)for(let i=0;i<5;i++){const x=4760+(t*.08+i*124)%606;b.fillStyle(0x99c6b0,.65).fillRect(x,3588,12,4);}
    for(const [key,x] of [['entry',650],['east',11130]]){
      b.fillStyle(0x334c5a).fillRect(x,588,8,180);b.fillStyle(0x718991).fillRect(x-12,584,32,20);
      const on=this.beacons[key];b.fillStyle(on?0xb3e0b6:0x46565e,on?.55+.35*Math.sin(t*.002):1).fillRect(x-8,588,24,10);
    }
    const n=e.interaction(),local=n?.type==='p7_port';this.prompt.setVisible(local&&!e.result);
    if(local)this.prompt.setPosition(n.x+n.width/2,n.y-15).setText('E / '+n.name.toUpperCase());
    const p=this.s.player.body,active=this.activePanel;
    this.readout.setVisible(!!active&&t<this.readoutUntil&&!e.result&&Math.hypot(p.center.x-active.x,p.bottom-active.y-active.height)<360);
    if(this.readout.visible){
      const text=active.key==='defense'?e.turrets.map((gun,i)=>`BATTERY ${i?'B':'A'}: ${gun.disabled?'DESTROYED':e.power==='defense'?gun.state.toUpperCase():'OFFLINE'}`).join('\n'):`${active.name.toUpperCase()}\n${active.key==='pump'?(this.pumpRun?'FLOW ONLINE':'FLOW STOPPED'):active.key==='dock'?(this.dockLamps?'LIGHTS ON':'LIGHTS OFF'):(this.beacons[active.key]?'BEACON ON':'BEACON OFF')}`;
      const live=active.key==='defense'&&this.s.portMechanisms?this.s.portMechanisms.turrets.map(t=>`BATTERY ${t.id}: ${t.model.state.toUpperCase()} / ${t.model.remaining} SHOTS`).join('\n'):text;
      this.readout.setPosition(active.x+24,active.y-58).setText(live+'\nBUS: '+e.power.toUpperCase());
    }
    this.s.hud.setText(this.s.hud.text.replace('CARGO ART / P7','MORNINGSTAR PORT / P7'));
  }
}
