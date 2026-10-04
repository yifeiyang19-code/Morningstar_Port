import {FLOORS} from './FullPortLayout.js';
import {WEST_VALVE_TUNING} from './FullPortWestValves.js';

// Rule fixtures only. map-art will replace this with layout.westValves after
// the west-underground greybox is approved; no regional geometry is changed.
export function westValveData(layout){
 if(layout.westValves)return layout.westValves;
 const valves=[
  {id:'west-branch-1',type:'branch',x:1900,y:FLOORS.B2-120,width:96,height:120,groupId:'west-vents-1'},
  {id:'west-branch-2',type:'branch',x:5900,y:FLOORS.B1-120,width:96,height:120,groupId:'west-vents-2'},
  {id:'west-branch-3',type:'branch',x:7500,y:FLOORS.B2-120,width:96,height:120,groupId:'west-vents-3'},
  {id:'west-main',type:'main',x:10000,y:FLOORS.B1-120,width:96,height:120}
 ];
 const groups=valves.filter(v=>v.type==='branch').map(v=>({id:v.groupId,vents:[360,540,720].map(dx=>({x:v.x+dx,y:v.y+v.height-500,width:180,height:500,mouthX:v.x+dx+90,mouthY:v.y+v.height-48,direction:1}))}));
 return {temporary:true,valves,groups};
}

// Temporary rule markers reuse the existing greybox texture and steam atlas.
// Approved valve and steam art is owned by map-art / the effects agents.
export class WestValvePreview {
 constructor(scene,data){
  this.s=scene;this.items=[];this.steam=[];
  if(!data.temporary)return;
  for(const v of data.valves){
   const sprite=scene.add.image(v.x,v.y,'cargo-greybox').setOrigin(0).setDisplaySize(v.width,v.height).setDepth(12);
   const label=scene.add.text(v.x,v.y-70,'',{fontSize:'24px',color:'#c2e8ee',backgroundColor:'#0c202bdd'}).setDepth(80);
   this.items.push({id:v.id,sprite,label});
  }
  for(const g of data.groups)for(const v of g.vents){
   const nozzle=scene.add.image(v.x+v.width/2,v.y+v.height,'fullport_steam_nozzle').setOrigin(.5,1).setScale(25/12).setDepth(11);
   const sprites=Array.from({length:5},(_,i)=>scene.add.sprite(v.x+v.width/2,v.y+v.height-50-i*100,'fullport_steam').setScale(25/12).setDepth(30).setVisible(false));
   this.steam.push({groupId:g.id,nozzle,sprites});
  }
 }
 update(){
  const core=this.s.westValves,now=this.s.clocks.worldNow;
  for(const q of this.items){const v=core.state(q.id);q.sprite.setTint(v.open?0x6ee7ce:0x637583);q.label.setText(`${q.id} [临时] ${v.steps}/${WEST_VALVE_TUNING.steps}${v.open?' OPEN':''}`);}
  const snapshot=core.snapshot();
  for(const q of this.steam){const g=snapshot.groups.find(g=>g.id===q.groupId),active=g?.active,fog=!!g&&now<g.fogUntil;
   for(const sprite of q.sprites)sprite.setVisible(!!active||fog).setAlpha(active?.8:.2*Math.max(0,((g?.fogUntil??0)-now)/WEST_VALVE_TUNING.fogMs)).setFrame(Math.floor(now/90)%Math.max(1,this.s.textures.get('fullport_steam').frameTotal-1)).setTint(0xaaffef);
  }
 }
}
