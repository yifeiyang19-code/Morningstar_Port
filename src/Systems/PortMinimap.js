// Screen-space navigation aid, drawn from live collision geometry rather than a map image.
export default class PortMinimap {
  constructor(scene) {
    this.scene=scene;this.width=300;this.height=178;this.nextDraw=0;
    this.panel=scene.add.container(0,18).setScrollFactor(0).setDepth(6500);
    this.graphics=scene.add.graphics();
    const style={fontFamily:'monospace',fontSize:'12px',color:'#cde4eb'};
    this.title=scene.add.text(12,9,'PORT',style);
    this.hint=scene.add.text(this.width-12,9,'M: FULL MAP',{...style,color:'#8dabb8'}).setOrigin(1,0);
    this.legend=scene.add.text(12,145,'YOU   BOSS   FACILITY',style);
    this.status=scene.add.text(12,161,'',{...style,fontSize:'11px',color:'#90b7c4'});
    this.panel.add([this.graphics,this.title,this.hint,this.legend,this.status]);
    this.update(0);
  }

  update(time) {
    const s=this.scene;
    this.panel.setVisible(!s.overviewOpen);
    if(s.overviewOpen||time<this.nextDraw)return;
    this.nextDraw=time+80;
    this.panel.setX(s.scale.width-this.width-18);
    const g=this.graphics,w=s.map.widthInPixels,h=s.map.heightInPixels;
    const scale=Math.min((this.width-24)/w,104/h);
    const ox=(this.width-w*scale)/2,oy=31+(104-h*scale)/2;
    this.transform={scale,ox,oy};
    g.clear();g.fillStyle(0x08141e,0.94).fillRoundedRect(0,0,this.width,this.height,7);
    g.lineStyle(1,0x496471,0.9).strokeRoundedRect(0,0,this.width,this.height,7);
    g.fillStyle(0x132c32,0.8).fillRect(ox,oy+h*scale*0.7,w*scale,h*scale*0.3);
    for(const [rects,color] of [[s.arena.solidRects,0x718896],[s.arena.platformRects,0xb79e63]]){
      g.fillStyle(color);
      for(const [x,y,rw,rh] of rects)g.fillRect(ox+x*scale,oy+y*scale,Math.max(1,rw*scale),Math.max(1,rh*scale));
    }
    // Camera footprint remains bounded by the playable world.
    const view=s.cameras.main.worldView;
    const x=Math.max(0,view.x),y=Math.max(0,view.y),right=Math.min(w,view.right),bottom=Math.min(h,view.bottom);
    g.fillStyle(0x9edaff,0.1).fillRect(ox+x*scale,oy+y*scale,Math.max(0,right-x)*scale,Math.max(0,bottom-y)*scale);
    g.lineStyle(1,0x9edaff,0.6).strokeRect(ox+x*scale,oy+y*scale,Math.max(0,right-x)*scale,Math.max(0,bottom-y)*scale);
    const e=s.encounter;
    const nodes=e?.nodes?.filter(o=>['p4_power','p4_turret','p4_bridge_control'].includes(o.type))||[];
    const facilities=[...nodes];
    if(s.portMechanisms)facilities.push(...s.portMechanisms.interactables);
    if(e?.crane)facilities.push({...e.crane,y:e.crateY,type:'cargo'});
    if(e?.lift)facilities.push({...e.lift,type:'lift'});
    for(const o of facilities){
      const online=o.type==='p4_turret'?e.power==='defense':o.type==='lift'||o.type==='p4_bridge_control'?e.power==='utility':true;
      const color=o.turret?(o.turret.model.owner==='boss'?0xff5879:o.turret.model.owner==='player'||o.turret.model.nativePower?0x70dfb6:0x64727d):o.type==='p4_power'?0xffd078:online?0x70dfb6:0x64727d;
      const px=ox+(o.x+o.width/2)*scale,py=oy+(o.y+o.height/2)*scale;
      g.fillStyle(color).fillRect(px-2,py-2,4,4);
    }
    const mark=(actor,color,radius)=>{
      const b=actor.body,px=ox+b.center.x*scale,py=oy+b.center.y*scale;
      g.fillStyle(0x08141e).fillCircle(px,py,radius+1.5);
      g.fillStyle(color).fillCircle(px,py,radius);
      return {x:px,y:py};
    };
    this.bossMarker=mark(s.boss,0xff876e,3.5);
    this.playerMarker=mark(s.player,0x6df5ff,3);
    g.lineStyle(1,0xffffff).strokeCircle(this.playerMarker.x,this.playerMarker.y,4.5);
    g.fillStyle(0x6df5ff).fillRect(12,139,20,2);
    g.fillStyle(0xff876e).fillRect(54,139,27,2);
    g.fillStyle(0x70dfb6).fillRect(104,139,56,2);
    const p=s.player.body.center;
    const region=s.arena.readObjectLayer('REGIONS').find(o=>p.x>=o.x&&p.x<=o.x+o.width&&p.y>=o.y&&p.y<=o.y+o.height);
    this.title.setText(region?.name||'PORT');
    this.status.setText(e?.power?`POWER ${e.power.toUpperCase()}  |  gray = offline`:'Live positions / outlined area = camera');
  }
}
