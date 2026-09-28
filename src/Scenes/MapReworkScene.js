import PortArtPass from '../Systems/PortArtPass.js';
import PortMechanisms from '../Systems/PortMechanisms.js';
import CargoArtPass from '../Systems/CargoArtPass.js';
import ReworkArenaBuilder from "../Systems/ReworkArenaBuilder.js";
import PlayerController from "../Controllers/PlayerController.js";
import BossScene from "./BossScene.js";
import BossTraversalController from "../Systems/BossTraversalController.js";
import CargoEncounter from "../Systems/CargoEncounter.js";
import PortNetworkEncounter from "../Systems/PortNetworkEncounter.js";
import PortDestructionEncounter from "../Systems/PortDestructionEncounter.js";
import PortLearningEncounter from '../Systems/PortLearningEncounter.js';
import PortMinimap from "../Systems/PortMinimap.js";
import {COMBAT_ZOOM,centeredCombatView,bossInsideCombatView} from '../Systems/CombatView.js';

export default class MapReworkScene extends Phaser.Scene {
  constructor() { super("MapReworkScene"); }

  preload() {
    this.load.image('rework_arsenal','assets/images/rework/boss_arsenal_v1.png');
    this.load.image('rework_projectile_frames','assets/images/rework/missile_current_frames_v1.png');
    this.load.spritesheet('pathbreaker_energy','assets/images/rework/pathbreaker_energy_frames_v2.png',{frameWidth:96,frameHeight:96});
    this.load.spritesheet('purple_melee_original','assets/images/rework/purple_melee_original_pixels_v1.png',{frameWidth:128,frameHeight:128});
    this.load.spritesheet('green_melee_original','assets/images/rework/green_melee_original_pixels_v1.png',{frameWidth:128,frameHeight:128});
    this.load.spritesheet('blue_pathbreaker_original','assets/images/rework/blue_pathbreaker_drawn_frames_v5.png',{frameWidth:128,frameHeight:128});
    const selected = new URLSearchParams(window.location.search).get("map");
    this.reworkPhase = ['p0','p1','p2','p3','p4','p5','p6','p7'].includes(selected) ? selected.toUpperCase() : 'P7';
    if(this.reworkPhase==='P7'){CargoArtPass.preload(this);PortArtPass.preload(this);PortMechanisms.preload(this);}
    // Reload on restart so Tiled edits are visible without rebuilding JavaScript.
    this.cache.tilemap.remove("rework_map");
    this.load.tilemapTiledJSON("rework_map", this.reworkPhase === "P0"
      ? "assets/tilemaps/MorningstarPort_P0.json" : this.reworkPhase === "P1"
        ? "assets/tilemaps/MorningstarPort_P1.json" : this.reworkPhase === "P2"
          ? "assets/tilemaps/MorningstarPort_P2.json" : this.reworkPhase === 'P3' ? "assets/tilemaps/MorningstarPort_P3.json" : "assets/tilemaps/MorningstarPort_P4.json");
  }

  create() {
    this.ready = false;
    this.portMechanisms=null;
    this.gameOver=false;
    this.controlsLocked=false;
    this.tweens.resumeAll();
    this.cameras.main.setBackgroundColor("#101c28");
    this.physics.world.gravity.y = this.registry.get("gameConfig")?.physics?.gravityY ?? 900;
    try {
      this.arena = new ReworkArenaBuilder(this).build();
    } catch (error) {
      this.add.text(32, 32, `MAP IMPORT FAILED\n${error.message}\nFix the Tiled JSON and refresh.`, {
        fontFamily: "monospace", fontSize: "24px", color: "#ff8585"
      });
      console.error(error);
      return;
    }
    const entry=new URLSearchParams(location.search).get('entry');
    if(this.reworkPhase==='P7'&&['dock','defense'].includes(entry)){
      this.playerSpawn=entry==='dock'?{x:6430,y:3072}:{x:8320,y:3072};
      this.bossSpawn=entry==='dock'?{x:7650,y:2800}:{x:9000,y:2470};
    }
    this.playerController = new PlayerController(this);
    this.player = this.playerController.create();
    // Reuse movement; combat and tree placement are outside the graybox scope.
    this.playerController.blessingTreeAbility.destroy();
    this.playerController.blessingTreeAbility = null;
    BossScene.prototype.createBoss.call(this);
    this.boss.clearTint();
    this.bossMetadata = this.boss.getData("spriteMetadata");
    this.boss.body.updateFromGameObject();
    // Markers specify feet, while sprite registration is metadata-driven.
    for (const [actor, spawn] of [[this.player, this.playerSpawn], [this.boss, this.bossSpawn]]) {
      if(this.reworkPhase==='P7'&&['dock','defense'].includes(entry))actor.x=spawn.x;
      actor.body.updateFromGameObject();
      actor.y += spawn.y - actor.body.bottom;
      actor.body.reset(actor.x, actor.y);
    }
    this.arena.addActorColliders();
    this.bossTraversal = ["P2","P3","P4","P5","P6","P7"].includes(this.reworkPhase) ? new BossTraversalController(this) : null;
    // Follow the collision body's center, not the sprite's foot registration.
    // Removing camera bounds keeps the player centered even at map edges.
    this.cameras.main.removeBounds().setZoom(COMBAT_ZOOM);
    this.cameras.main.startFollow(this.player.body.center, false, 1, 1);
    this.cameras.main.setFollowOffset(0,0);
    this.cameras.main.shake=()=>this.cameras.main;
    this.debugGraphics = this.add.graphics().setDepth(5000);
    this.hud = this.add.text(18, 16, "", {
      fontFamily: "monospace", fontSize: "17px", color: "#e0f1ff",
      backgroundColor: "#101c28ee", padding: { x: 12, y: 10 }
    }).setScrollFactor(0).setDepth(6000);
    this.input.keyboard.on("keydown-R", () => this.scene.restart());
    this.input.keyboard.on("keydown-ESC", () => this.scene.start("MenuScene"));
    this.overviewOpen = false;
    this.input.keyboard.on("keydown-M", () => this.toggleOverview());
    this.measurement = { peakRise: 0, takeoff: null, lastTravel: "none" };
    this.lastPosition = { x: this.player.x, y: this.player.y };
    this.travelStart = null;
    this.lastGroundBottom = this.player.body.bottom;
    this.wasGrounded = false;
    this.encounter=['P6','P7'].includes(this.reworkPhase)?new PortLearningEncounter(this):this.reworkPhase==='P5'?new PortDestructionEncounter(this):this.reworkPhase==='P4'?new PortNetworkEncounter(this):this.reworkPhase==="P3"?new CargoEncounter(this):null;
    // Keep combat cues at their previous screen size while expanding terrain view.
    const cueScale=.75/COMBAT_ZOOM;
    this.bossTraversal?.cue.setScale(cueScale);
    this.encounter?.pressure?.label.setScale(cueScale);
    this.encounter?.parryLabel.setScale(cueScale);
    if(this.encounter)this.debugGraphics.setVisible(false);
    this.cargoArt=this.reworkPhase==='P7'?new CargoArtPass(this):null;
    this.portArt=this.reworkPhase==='P7'?new PortArtPass(this):null;
    this.portMechanisms=this.reworkPhase==='P7'?new PortMechanisms(this):null;
    this.createOverview();
    this.minimap=new PortMinimap(this);
    // HUD stays at normal screen scale while the world camera zooms out.
    const uiRoots=[this.hud,this.overview,this.minimap.panel,this.encounter?.banner].filter(Boolean);
    const uiCamera=this.cameras.add(0,0,this.scale.width,this.scale.height).setName('rework-hud');
    this.cameras.main.ignore(uiRoots);
    const seen=new WeakSet();
    const routeCameras=()=>{for(const object of this.children.list){if(seen.has(object))continue;seen.add(object);if(!uiRoots.includes(object))uiCamera.ignore(object);}};
    routeCameras();this.events.on('postupdate',routeCameras);
    this.events.once('shutdown',()=>this.events.off('postupdate',routeCameras));
    this.ready = true;
  }

  canBossAttack() {
    if(this.overviewOpen)return false;
    const c=this.cameras.main,p=this.player.body.center,b=this.boss.body;
    // Follow is exact: derive this frame's view instead of pre-render's stale worldView.
    return bossInsideCombatView(b,centeredCombatView(p.x,p.y,c.width,c.height,c.zoom));
  }
  isSolidAtWorld(x, y) { return this.arena.isSolidAtWorld(x, y); }
  isBlockingSolidAtWorld(x, y) { return this.arena.isBlockingSolidAtWorld(x, y); }
  isPlayerAreaEmptyAt(...args) { return this.arena.isPlayerAreaEmptyAt(...args); }
  isPlayerInLadderZone(player) { return this.arena.isPlayerInLadderZone(player); }

  createOverview() {
    const w = this.scale.width;
    const h = this.scale.height;
    this.overview = this.add.container(0, 0).setScrollFactor(0).setDepth(9000).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0x080f17, 1).fillRect(0, 0, w, h);
    const scale = Math.min((w - 64) / this.map.widthInPixels, (h - 200) / this.map.heightInPixels);
    const ox = (w - this.map.widthInPixels * scale) / 2;
    const oy = 126;
    this.overviewTransform = { scale, ox, oy };
    for (const o of this.arena.readObjectLayer("REFERENCE")) {
      g.fillStyle(0x253b49, 0.65).fillRect(ox+o.x*scale,oy+o.y*scale,o.width*scale,o.height*scale);
    }
    for (const o of this.arena.readObjectLayer("DYNAMIC")) {
      g.lineStyle(1,0xb890b8,0.9).strokeRect(ox+o.x*scale,oy+o.y*scale,o.width*scale,o.height*scale);
    }
    const draw = (rects, color) => {
      g.fillStyle(color);
      for (const [x,y,rw,rh] of rects) g.fillRect(ox+x*scale, oy+y*scale, rw*scale, Math.max(2,rh*scale));
    };
    draw(this.arena.solidRects, 0x7e97a6);
    draw(this.arena.platformRects, 0xe3bd72);
    draw(this.arena.readObjectLayer("LADDERS").map(o => [o.x+o.width/2,o.y,16,o.height]),0x528c99);
    this.overview.add(g);
    const text = (x,y,value,size=16,color="#dbeaf5") => this.overview.add(this.add.text(x,y,value,{fontFamily:"monospace",fontSize:`${size}px`,color}));
    text(32,24,`MORNINGSTAR PORT / ${this.reworkPhase} ${this.reworkPhase==="P7"?"PORT NETWORK":"MACRO GRAYBOX"}`,26);
    text(32,64,`${this.map.widthInPixels} x ${this.map.heightInPixels} px | M return | R reload | gameplay paused`);
    for (const o of this.arena.readObjectLayer("REGIONS")) {
      const x = ox+o.x*scale;
      const y = oy+o.y*scale;
      text(x+4,y+4,o.name,12);
    }
    text(32,h-98,"GRAY solid structures   GOLD one-way decks   BLUE temporary player ladders",16);
    text(32,h-66,['P4','P5','P6','P7'].includes(this.reworkPhase) ? `${this.reworkPhase} / Cargo cover + drop | Dock lift | Underport power | Defense guns | Tower + bridge controls` : this.reworkPhase === "P3" ? "P3 Cargo encounter active / other facilities reserved" : this.bossTraversal ? "P2 thruster pursuit / orange = Boss / facilities inactive" : "Facilities are reserved footprints. Boss traversal is pending P2.",16,"#c6a9c9");
    if(['P4','P5','P6','P7'].includes(this.reworkPhase)){
      const facilities=this.arena.readObjectLayer('DYNAMIC').filter(o=>['p4_power','p4_turret','p4_bridge_control','p4_lift'].includes(o.type)&&!(this.portMechanisms&&o.type==='p4_turret'));
      facilities.push(...(this.portMechanisms?.interactables||[]));
      for(const o of facilities){
        this.overview.add(this.add.circle(ox+(o.x+o.width/2)*scale,oy+o.y*scale,4,o.type==='p4_power'?0xffce73:0x70efce));
        text(ox+o.x*scale-15,oy+o.y*scale-(o.type==='p4_power'?34:18),o.type==='p4_power'?'POWER':o.kind==='turret'?`GUN ${o.id}`:o.type==='port_mechanism'?'ENGINE':o.type==='p4_turret'?'GUN':o.type==='p4_lift'?'LIFT':'BRIDGE',11,'#b7ffe5');
      }
      this.overviewDynamic=this.add.graphics();this.overview.add(this.overviewDynamic);
      this.overviewNetworkStatus=this.add.text(32,h-40,'',{fontFamily:'monospace',fontSize:'14px',color:'#b7ffe5'});this.overview.add(this.overviewNetworkStatus);
    }
    this.overviewPlayer = this.add.circle(0,0,5,0x66f5ff);
    this.overview.add(this.overviewPlayer);
    this.overviewBoss = this.add.circle(0,0,6,0xff9870);
    this.overview.add(this.overviewBoss);
  }

  toggleOverview() {
    this.overviewOpen = !this.overviewOpen;
    this.overview.setVisible(this.overviewOpen);
    this.minimap?.panel.setVisible(!this.overviewOpen);
    if (this.overviewOpen) {
      const { scale, ox, oy } = this.overviewTransform;
      if(['P4','P5','P6','P7'].includes(this.reworkPhase)){
        const e=this.encounter,g=this.overviewDynamic;g.clear();g.fillStyle(0x70efce);
        for(const geo of [e.lift.collision,e.cargoGeometry,e.gateClosed?e.gateGeometry:null,...e.bridgeGeometry].filter(Boolean)){
          const [x,y,w,h]=geo.values;g.fillRect(ox+x*scale,oy+y*scale,Math.max(3,w*scale),Math.max(3,h*scale));
        }
        this.overviewNetworkStatus.setText(`LIVE: ${e.power.toUpperCase()} power | cargo ${e.craneState} | door ${e.gateClosed?'CLOSED':'OPEN'} | bridge ${e.bridgeOpen?'EXTENDED':'GAPS'}`);
      }
      this.overviewPlayer.setPosition(ox+this.player.x*scale, oy+this.player.y*scale);
      this.overviewBoss.setPosition(ox+this.boss.body.center.x*scale, oy+this.boss.body.center.y*scale);
      this.physics.world.pause();
      this.tweens.pauseAll();
      this.overviewStartedAt=this.time.now;
      this.pausedAnimations=this.children.list.filter(o=>o.anims?.isPlaying&&!o.anims.isPaused);
      this.pausedAnimations.forEach(o=>o.anims.pause());
    } else {
      this.physics.world.resume();
      this.tweens.resumeAll();
      this.pausedAnimations?.forEach(o=>{if(o.active)o.anims.resume();});
      const fsm=this.playerController.animationStateMachine;
      if(fsm.actionLockedUntil>this.overviewStartedAt)fsm.actionLockedUntil+=this.time.now-this.overviewStartedAt;
    }
  }

  update(time, delta) {
    if (!this.ready) return;
    if (this.overviewOpen) return;
    const wasClimbing = this.playerIsClimbing;
    this.playerController.update(time, delta);
    const body = this.player.body;
    // Leaving a graybox ladder must not convert its 560px/s climb speed into
    // a free upward launch. Explicit ladder jumps retain their normal impulse.
    if (wasClimbing && !this.playerIsClimbing && !this.inputState?.jumpPressed && body.velocity.y < 0) {
      body.setVelocityY(0);
    }
    const bossBody = this.boss.body;
    if(this.encounter)this.encounter.update(delta);
    else this.bossTraversal?.update(delta);
    this.cargoArt?.update();
    this.portArt?.update();
    this.portMechanisms?.update(delta);
    this.minimap.update(time);
    const grounded = body.blocked.down || body.touching.down;
    const action = this.playerController.directionalDash.isDashing ? "dash"
      : this.playerController.blinkAbility.isBlinking ? "blink" : "move";
    if (this.wasGrounded && !grounded) this.measurement.takeoff = this.lastGroundBottom;
    if (this.measurement.takeoff !== null) {
      this.measurement.peakRise = Math.max(this.measurement.peakRise, this.measurement.takeoff - body.bottom);
    }
    if (grounded) {
      this.measurement.takeoff = null;
      this.lastGroundBottom = body.bottom;
    }
    if (action !== "move" && !this.travelStart) {
      this.travelStart = { ...this.lastPosition, action };
    }
    if (action === "move" && this.travelStart) {
      const start = this.travelStart;
      this.measurement.lastTravel = `${start.action}: dx ${(this.player.x - start.x).toFixed(1)}, dy ${(this.player.y - start.y).toFixed(1)}`;
      this.travelStart = null;
    }
    this.lastPosition = { x: this.player.x, y: this.player.y };
    this.wasGrounded = grounded;
    this.debugGraphics.clear();
    for (const [b, color] of [[body, 0x65efff], [bossBody, 0xff937c]]) {
      this.debugGraphics.lineStyle(2, color).strokeRect(b.x, b.y, b.width, b.height);
    }
    const view = this.cameras.main.worldView;
    if(this.encounter)return;
    this.hud.setText([
      `MAP REWORK / ${this.reworkPhase}  |  ${this.map.widthInPixels} x ${this.map.heightInPixels} | M overview`,
      "A D move  |  SPACE jump x2  |  double-tap A D W S dash",
      "Q blink | W/S temporary ladders | R reset | ESC menu",
      `Player ${body.width.toFixed(1)} x ${body.height.toFixed(1)}  Boss ${bossBody.width.toFixed(1)} x ${bossBody.height.toFixed(1)}`,
      `xy ${body.x.toFixed(1)}, ${body.y.toFixed(1)}  v ${body.velocity.x.toFixed(1)}, ${body.velocity.y.toFixed(1)}  ${action}`,
      `Peak rise ${this.measurement.peakRise.toFixed(1)} px (all moves)  |  ${this.measurement.lastTravel}`,
      `View ${view.width.toFixed(0)} x ${view.height.toFixed(0)}  |  gravity ${this.physics.world.gravity.y}`,
      this.bossTraversal ? `Boss ${this.bossTraversal.mode} | limit 220 px/s | NO DAMAGE / traversal prototype`
        : "Boss = existing-size stationary gauge. Cross-level pursuit NOT implemented."
    ]);
  }
}




