import AudioReviewPanel from '../Systems/audio/AudioReviewPanel.js';
import AudioCueManager from '../Managers/AudioCueManager.js';
import SkillAudioAdapter from '../Systems/audio/SkillAudioAdapter.js';
import PortAudioDirector from '../Systems/audio/PortAudioDirector.js';
import MagneticEffects from '../Systems/vfx/MagneticEffects.js';
import MagneticPresentation from '../Systems/vfx/MagneticPresentation.js';
import BossVfx from '../Systems/vfx/BossVfx.js';
import ShaftJetWarningEffects from '../Systems/vfx/ShaftJetWarningEffects.js';
import ShaftJetSteamPresentation from '../Systems/vfx/ShaftJetSteamPresentation.js';
import SpeedEventPresentation from '../Systems/vfx/SpeedEventPresentation.js';
import AnchorPresentation from '../Systems/vfx/AnchorPresentation.js';
import AnchorSkillEffects from '../Systems/vfx/AnchorSkillEffects.js';
import MissileTargetWindow from '../Systems/vfx/MissileTargetWindow.js';
import FullPortArena from '../Systems/full-port/FullPortArena.js';
import FullPortArt from '../Systems/full-port/FullPortArt.js';
import CargoCraneC2Art from '../Systems/full-port/CargoCraneC2Art.js';
import FullPortEncounter from '../Systems/full-port/FullPortEncounter.js';
import FullPortPursuit from '../Systems/full-port/FullPortPursuit.js';
import FullPortFacilities from '../Systems/full-port/FullPortFacilities.js';
import FullPortConsole from '../Systems/full-port/FullPortConsole.js';
import FullPortTowerCharge,{towerPlatformColor} from '../Systems/full-port/FullPortTowerCharge.js';
import FullPortPlayerTurret from '../Systems/full-port/FullPortPlayerTurret.js';
import captureFullPort from '../Systems/full-port/FullPortCapture.js';
import RampTraversal from '../Systems/full-port/RampTraversal.js';
import FullPortWalkReview from '../Systems/full-port/FullPortWalkReview.js';
import {CARGO_WEST_SLICE} from '../Systems/full-port/CargoWestSlice.js';
import PlayerController from '../Controllers/PlayerController.js';
import BossScene from './BossScene.js';
import {COMBAT_ZOOM,centeredCombatView,bossInsideCombatView} from '../Systems/CombatView.js';
import {REGIONS,WORLD} from '../Systems/full-port/FullPortLayout.js';
import {portScreenLayout} from '../Systems/ScreenLayout.js';
import AnchorGuardBreakVfx from '../Systems/vfx/AnchorGuardBreakVfx.js';
import AnchorWarningPresentation from '../Systems/vfx/AnchorWarningPresentation.js';
import ScavengerPresentation from '../Systems/vfx/ScavengerPresentation.js';
import FullPortTime from '../Systems/full-port/FullPortTime.js';
import FullPortConsoleRules from '../Systems/full-port/FullPortConsoleRules.js';
import FullPortConsoleEffects from '../Systems/full-port/FullPortConsoleEffects.js';
import FullPortRepairSquad from '../Systems/full-port/FullPortRepairSquad.js';
import FullPortBridgeRepair from '../Systems/full-port/FullPortBridgeRepair.js';
import FullPortDockRepair from '../Systems/full-port/FullPortDockRepair.js';
import FullPortWestValves from '../Systems/full-port/FullPortWestValves.js';
import {westValveData,WestValvePreview} from '../Systems/full-port/WestValveData.js';

export default class FullPortScene extends Phaser.Scene {
 constructor(){super('FullPortScene');}
 preload(){
   if(new URLSearchParams(location.search).get('speedPreview')==='1')SpeedEventPresentation.preload(this);
   MagneticEffects.preload(this);
   MissileTargetWindow.preload(this);
   AnchorGuardBreakVfx.preload(this);
   AnchorWarningPresentation.preload(this);
   AnchorPresentation.preload(this);
   AnchorSkillEffects.preload(this);
   ScavengerPresentation.preload(this);
   ShaftJetWarningEffects.preload(this);
   if(new URLSearchParams(location.search).get('shaftSteamPreview')==='1')ShaftJetSteamPresentation.preload(this);
   FullPortPlayerTurret.preload(this);
   FullPortArt.preload(this);
   if(new URLSearchParams(location.search).get('missileVfxPreview')==='1')BossVfx.preload(this);
   this.load.spritesheet('fullport_steam','assets/images/rework/full-port/steam-smoke.png',{frameWidth:48,frameHeight:48});
   this.load.image('fullport_steam_nozzle','assets/images/rework/full-port/steam-nozzle.png');
   this.load.image('rework_arsenal','assets/images/rework/boss_arsenal_v1.png');this.load.image('rework_projectile_frames','assets/images/rework/missile_current_frames_v1.png');
   this.load.spritesheet('pathbreaker_energy','assets/images/rework/pathbreaker_energy_frames_v2.png',{frameWidth:96,frameHeight:96});
   for(const [key,file] of [['purple_melee_original','purple_melee_original_pixels_v1'],['green_melee_original','green_melee_original_pixels_v1'],['blue_pathbreaker_original','blue_pathbreaker_drawn_frames_v5']])this.load.spritesheet(key,`assets/images/rework/${file}.png`,{frameWidth:128,frameHeight:128});
 }
 create(){
   this.ready=false;this.gameOver=false;this.controlsLocked=false;this.overviewOpen=false;this.inspection=true;this.facilities=null;this.consolePanel=null;this.stableMovementBody=true;this.playerLiftInvulnerable=false;this.tweens.resumeAll();this.physics.world.gravity.y=900;
   this.terrainRevision=0;this.repairSquad=null;this.bridgeRepair=null;this.dockRepair=null;this.clocks=new FullPortTime(this);
   this.audioCues=new AudioCueManager(this).start();this.sfx=this.audioCues;this.skillAudio=new SkillAudioAdapter(this).start();this.audioDirector=new PortAudioDirector(this);
   this.arena=new FullPortArena(this).build();this.layout=this.arena.data;
   this.playerController=new PlayerController(this);this.player=this.playerController.create();this.playerController.blessingTreeAbility.destroy();this.playerController.blessingTreeAbility=null;
   BossScene.prototype.createBoss.call(this);this.boss.setScale(25/6).clearTint();this.bossMetadata=this.boss.getData('spriteMetadata');this.bossMetadata.options.applyHitbox=false;this.bossMetadata.options.applyRegistration=false;
   this.place(this.player,2150,6272);this.place(this.boss,3900,this.layout.cargoMass.front.find(b=>3900>=b.x&&3900<=b.x+b.w&&b.bearing==='G').y);
   this.physics.add.collider(this.player,this.solidBodies);this.physics.add.collider(this.player,this.platformBodies,null,this.arena.processOneWayPlatform,this.arena);
   this.bossTraversal=new FullPortPursuit(this);this.encounter=new FullPortEncounter(this);
   this.anchorGuardBreakVfx=new AnchorGuardBreakVfx(this);
   this.anchorWarningPresentation=new AnchorWarningPresentation(this);
   this.magneticPresentation=new MagneticPresentation(this,new MagneticEffects(this));
   this.anchorPresentation=new AnchorPresentation(this,new AnchorSkillEffects(this));
   this.art=new FullPortArt(this,this.layout);this.player.setDepth(20);this.crateSprites=[];this.createCrates();this.facilities=new FullPortFacilities(this);
   this.ramps=new RampTraversal(this);
   this.towerCharge=new FullPortTowerCharge(this);
   this.consoleRules=new FullPortConsoleRules(this);
   this.consoleEffects=new FullPortConsoleEffects(this,this.consoleRules);
   this.repairSquad=new FullPortRepairSquad(this);this.bridgeRepair=new FullPortBridgeRepair(this);this.dockRepair=new FullPortDockRepair(this);
   const valveData=westValveData(this.layout);this.westValves=new FullPortWestValves(this,valveData);this.westValvePreview=new WestValvePreview(this,valveData);
   if(this.art.reviewGrey)for(const o of this.children.list)if(o.type==='Text'||o.texture?.key?.startsWith('port-part-')||o.texture?.key?.startsWith('lift-'))o.setVisible(false);
   this.hud=this.add.text(18,18,'',{fontFamily:'Microsoft YaHei,sans-serif',fontSize:'17px',color:'#d6e7ec',backgroundColor:'#0b2230e8',padding:{x:12,y:10}}).setScrollFactor(0).setDepth(8000);
   this.cameras.main.removeBounds().setZoom(COMBAT_ZOOM).startFollow(this.player.body.center,false,1,1);this.cameras.main.shake=()=>this.cameras.main;
   this.art.makeOverview(true);this.createOverview();this.createPanel();if(new URLSearchParams(location.search).get('audioReview')==='1')this.audioReview=new AudioReviewPanel(this);
   if(new URLSearchParams(location.search).get('missileVfxPreview')==='1')this.vfx=new BossVfx(this);
   this.shaftJetWarningVfx=new ShaftJetWarningEffects(this);
   if(new URLSearchParams(location.search).get('shaftSteamPreview')==='1')this.shaftJetPresentation=new ShaftJetSteamPresentation(this);
   if(new URLSearchParams(location.search).get('speedPreview')==='1')this.speedPreviewPresentation=new SpeedEventPresentation(this,{range:1800});
   this.walkReview=new FullPortWalkReview(this);
   this.scavengerPresentation=new ScavengerPresentation(this);
   this.onMapKey=()=>{if(!this.consoleRules?.isOpen)this.toggleOverview();};
   this.onRestartKey=()=>{if(!this.exporting)this.scene.restart();};
   this.onEscapeKey=()=>{if(this.exporting)return;if(this.consoleRules?.isOpen){this.consoleRules.close('manual');return;}this.overviewOpen?this.toggleOverview():this.scene.start('MenuScene');};
   this.input.keyboard.on('keydown-M',this.onMapKey);this.input.keyboard.on('keydown-R',this.onRestartKey);this.input.keyboard.on('keydown-ESC',this.onEscapeKey);
   const uiRoots=this.uiRoots=[this.hud,this.overview,this.miniMap,this.miniMarker,this.encounter.banner,this.encounter.energyView.root];this.uiCamera=this.cameras.add(0,0,this.scale.width,this.scale.height);this.cameras.main.ignore(uiRoots);const seen=new WeakSet();
   this.routeCameras=()=>{for(const o of this.children.list){if(seen.has(o))continue;seen.add(o);if(!uiRoots.includes(o))this.uiCamera.ignore(o);}};this.routeCameras();this.events.on('postupdate',this.routeCameras);
   this.consolePanel=new FullPortConsole(this,{provider:this.consoleRules});
   this.events.once('shutdown',()=>{this.consolePanel?.destroy();this.consolePanel=null;this.skillAudio?.destroy();this.audioCues?.stop();this.panel?.remove();this.events.off('postupdate',this.routeCameras);this.input.keyboard.off('keydown-M',this.onMapKey);this.input.keyboard.off('keydown-R',this.onRestartKey);this.input.keyboard.off('keydown-ESC',this.onEscapeKey);});
   this.ready=true;this.art.update(0);this.gotoRegion(new URLSearchParams(location.search).get('area')||'west');
 }
 place(actor,x,feet){
   if(actor===this.player)this.playerController?.movement?.cancelJumpBurst();
   const b=actor.body;actor.x=x;b.updateFromGameObject();actor.x+=x-b.center.x;actor.y+=feet-b.bottom;
   b.reset(actor.x,actor.y);b.updateFromGameObject();b.prev.copy(b.position);b.prevFrame.copy(b.position);b.autoFrame.copy(b.position);actor.setVelocity(0,0);
   if(actor===this.player)this.ramps?.reset();
 }
 createCrates(){
   this.art.parts.sprite('boxDamaged',0,0,1).destroy();
   if(!this.textures.exists('cargo-greybox')){const t=this.textures.createCanvas('cargo-greybox',1,1);t.context.fillStyle='#ffffff';t.context.fillRect(0,0,1,1);t.refresh();}
   for(const b of this.layout.crates)this.addCargo(b.x,b.y,b.h,b.color,b);
 }
 addCargo(x,y,h,color,spec={}){
   const b={x,y,h,w:585/275*h,color,id:'drop-'+this.crateSprites.length,...spec};const key=['boxBlue','boxRed','boxYellow'][b.color%3],sprite=(b.craneMaterial?this.facilities.cranes.find(c=>c.id===b.craneMaterial)?.presentation?.loadSprite(b.x,b.y,b.w,b.h):null)??CargoCraneC2Art.crate(this,b)??this.art.cargoEastGap?.crate(b)??this.art.cargoEast?.crate(b)??this.art.cargoUpper?.crate(b)??this.art.cargoSlice?.crate(b)??(b.graybox?this.add.image(b.x,b.y,'cargo-greybox').setOrigin(0).setDisplaySize(b.w,b.h).setTint([0xa28d67,0x947660,0xb0a17a][b.color%3]).setDepth(-12):this.art.parts.sprite(key,b.x,b.y,b.h/275,-12).setTint(0x89939c));
     const obj=this.arena.createStaticRect('cargo '+b.id,b.x,b.y,b.w,b.h,this.solidBodies,{kind:'solid'});const values=[b.x,b.y,b.w,b.h];this.arena.solidRects.push(values);this.crateSprites.push({...b,sprite,obj,values,hp:3});
   this.arena.sync();
 }
 createOverview(){
   const {width,height,center,mini,overview:map}=this.screenLayout=portScreenLayout(this.scale.width,this.scale.height);
   this.overview=this.add.container(0,0).setScrollFactor(0).setDepth(9000).setVisible(false);
   this.overview.add(this.add.rectangle(center.x,center.y,width,height,0x071722,.99));this.overview.add(this.add.image(center.x,center.y,this.art.overviewTexture).setDisplaySize(map.width,map.height));
   this.overview.add(this.add.text(28,36,'MORNINGSTAR PORT  /  新版完整地图',{fontSize:'26px',color:'#b7e2ec'}));
   this.overview.add(this.add.text(28,78,'32768 × 8192 · 顶层断桥 / 左右巨塔 / 货物迷宫 / 巨轮船坞 / 三炮楼 / 东西地下',{fontSize:'16px',color:'#8fb0be'}));
   this.overview.add(this.add.text(28,height-90,'M 返回角色视野 · 下方区域按钮用于巡览定位，不能作为全图通行验证',{fontSize:'17px',color:'#a9c5ce'}));
   this.overviewMarker=this.add.circle(0,0,5,0xdafaff);this.overview.add(this.overviewMarker);
   this.miniMap=this.add.image(mini.x,mini.y,this.art.overviewTexture).setOrigin(0).setDisplaySize(mini.width,mini.height).setScrollFactor(0).setDepth(8100).setAlpha(.85);
   this.miniMarker=this.add.graphics().setScrollFactor(0).setDepth(8101);
 }
 toggleOverview(){if(this.exporting||this.consoleRules?.isOpen)return;this.overviewOpen=!this.overviewOpen;this.overview.visible=this.overviewOpen;this.audioSystem?.setPaused(this.overviewOpen);this.miniMap.visible=this.miniMarker.visible=!this.overviewOpen;if(this.overviewOpen){this.physics.world.pause();this.tweens.pauseAll();this.boss.anims.pause();const p=this.player.body.center,m=this.screenLayout.overview;this.overviewMarker.setPosition(m.x+p.x/WORLD.width*m.width,m.y+p.y/WORLD.height*m.height);}else{this.physics.world.resume();this.tweens.resumeAll();this.boss.anims.resume();}}
 gotoRegion(id){const r=REGIONS.find(r=>r.id===id)||REGIONS[0];if(!this.inspection)return;if(this.consoleRules?.isOpen)this.consoleRules.close('manual');if(this.overviewOpen)this.toggleOverview();this.clearHeldKeys();this.playerController.directionalDash.interrupt();this.playerController.blinkAbility.interrupt();this.playerController.movement.stopClimbing?.(true);this.player.body.allowGravity=true;this.onStair=false;this.place(this.player,...r.entry);this.art.nextChunks=0;this.currentArea=r.name;}
 clearHeldKeys(){for(const key of ['A','D','W','S','E']){const k=this.input.keyboard.addKey(key);k.isDown=false;k.isUp=true;}this.panel?.querySelectorAll('[aria-pressed]').forEach(b=>{b.setAttribute('aria-pressed','false');b.textContent=b.textContent.replace(/^停止/,'');});this.controlsLocked=false;}
 createPanel(){
   const p=document.createElement('aside');this.panel=p;p.style.cssText='position:fixed;z-index:9000;left:8px;bottom:8px;box-sizing:border-box;width:max-content;max-width:min(1040px,calc(100vw - 16px));max-height:42vh;overflow:auto;background:#091e2ded;color:#b8d3da;padding:9px;font:13px sans-serif;border:1px solid #395763';
   p.innerHTML='<b>完整地图巡览</b> <button data-map>查看全图</button> <button data-combat>进入战斗</button><div data-areas></div><div data-move></div><output aria-label="全图状态" style="display:block;white-space:pre-line"></output>';
   const capture=document.createElement('button');capture.textContent='导出实机完整图';capture.onclick=()=>captureFullPort(this);p.querySelector('[data-map]').after(capture);
   const fixed=document.createElement('button');fixed.textContent='导出八个固定机位';fixed.onclick=()=>captureFullPort(this,{fixedViews:true});capture.after(fixed);
   const sample=document.createElement('button');sample.textContent='导出 Cargo—左塔首层一屏';sample.onclick=()=>captureFullPort(this,CARGO_WEST_SLICE);capture.after(sample);
   for(const r of REGIONS){const b=document.createElement('button');b.textContent=r.name;b.onclick=()=>this.gotoRegion(r.id);p.querySelector('[data-areas]').append(b);}
   const anchors=document.createElement('div');p.append(anchors);
   for(const [label,x,y] of [['主机舱',17190,6432],['保险按钮',19500,6432],['左塔中庭',1632,6272],['G 电梯',1030,6272],['炮台 A',23236,2816],['主干阀（临时）',this.westValves.valves.get('west-main')?.x??10000,this.westValves.valves.get('west-main')?.y+120||7040],['右塔电梯',32200,6272],['吊爪 C1',6420,4130],['吊爪 C2',10170,3200],['C3 桥边（仅局部起点）',12990,480],['东箱山底（仅局部起点）',8590,6272]]){const b=document.createElement('button');b.textContent='巡览：'+label;b.onclick=()=>{if(!this.inspection)return;if(this.overviewOpen)this.toggleOverview();this.clearHeldKeys();this.playerController.directionalDash.interrupt();this.playerController.blinkAbility.interrupt();this.player.body.allowGravity=true;const c=label.startsWith('吊爪 ')?this.facilities.cranes.find(c=>c.id===label.slice(3)):null;const pt=c?.motion?c.motion.point(40+c.loadW/2,c.standY):[c?c.x+272:x,c?c.cy+20:y];this.place(this.player,...pt);this.art.nextChunks=0;this.currentArea=label;};anchors.append(b);}
   for(const [label,key] of [['左行','A'],['右行','D'],['下穿斜坡','S'],['互动','E']]){const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed','false');b.onclick=()=>{const held=b.getAttribute('aria-pressed')!=='true',k=this.input.keyboard.addKey(key);k.isDown=held;k.isUp=!held;b.setAttribute('aria-pressed',String(held));b.textContent=held?'停止'+label:label;if(key==='E'&&held)this.encounter.dropCargo();};p.querySelector('[data-move]').append(b);}
   p.querySelector('[data-map]').onclick=()=>this.toggleOverview();p.querySelector('[data-combat]').onclick=e=>{this.inspection=!this.inspection;e.target.textContent=this.inspection?'进入战斗':'返回巡览';if(this.inspection)this.encounter.pressure.cancel('inspection');};
   if(this.encounter.traceCombat){
     const details=document.createElement('details'),summary=document.createElement('summary'),output=document.createElement('pre');
     summary.textContent='战斗记录（只读）';output.setAttribute('aria-label','战斗记录');output.style.cssText='max-height:160px;overflow:auto;font-size:11px';
     details.append(summary,output);p.append(details);this.encounter.combatOutput=output;
     const cameraStatus=document.createElement('output');cameraStatus.setAttribute('aria-label','镜头状态');cameraStatus.style.display='block';details.append(cameraStatus);
     const inspectCamera=()=>{if(this.exporting)return;const c=this.cameras.main,v=c.worldView,b=this.player.body.center;const state={canvas:[this.scale.width,this.scale.height],zoom:c.zoom,world:[v.width,v.height],playerScreen:[(b.x-v.x)*c.zoom,(b.y-v.y)*c.zoom],bossInView:this.canBossAttack(),overview:this.overviewOpen};cameraStatus.dataset.camera=JSON.stringify(state);cameraStatus.textContent=`画布 ${state.canvas.join(' × ')} · 世界视野 ${state.world.map(Math.round).join(' × ')} · 玩家中心 ${state.playerScreen.map(Math.round).join(', ')} · Boss ${state.bossInView?'完整入镜':'未完整入镜'}`;};
     this.game.events.on('postrender',inspectCamera);this.events.once('shutdown',()=>this.game.events.off('postrender',inspectCamera));
     const jump=document.createElement('button');jump.textContent='跳跃（空格）';jump.onclick=()=>this.playerController.inputBuffer.push('jump',{},140);p.querySelector('[data-move]').append(jump);
     for(const [key,label] of [['W','电梯上行（W）'],['S','电梯下行（S）']]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>this.playerController.inputBuffer.push('dash:'+key,{},140);p.querySelector('[data-move]').append(b);}
   }
   document.body.append(p);
 }
 canBossAttack(){const c=this.cameras.main;return !this.overviewOpen&&bossInsideCombatView(this.boss.body,centeredCombatView(this.player.body.center.x,this.player.body.center.y,c.width,c.height,c.zoom/(this.zoomPunchScale||1)));}
 zoomPunch(amount=.02,ms=150){this.punch={at:this.encounter.clock,amount,ms};}
 updateZoomPunch(){const p=this.punch;if(!p)return;const t=(this.encounter.clock-p.at)/p.ms,k=t>=1||t<0?0:1-t;this.zoomPunchScale=1+p.amount*k;this.cameras.main.setZoom(COMBAT_ZOOM*this.zoomPunchScale);if(!k)this.punch=null;}
 isSolidAtWorld(x,y){return !!this.westLiftShaftGuard?.blocksPoint(x,y)||this.arena.allRects.some(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h);}
 localCurrentTerrain(x,y){return this.arena.allRects.filter(([a,b,w,h])=>a<x+1500&&a+w>x-1500&&b<y+1500&&b+h>y-1500).map(([a,b,w,h])=>{const l=Math.max(a,x-1500),t=Math.max(b,y-1500);return [l,t,Math.min(a+w,x+1500)-l,Math.min(b+h,y+1500)-t];});}
 isBlockingSolidAtWorld(...args){return this.arena.isBlockingSolidAtWorld(...args);}
 isPlayerAreaEmptyAt(...args){return this.arena.isPlayerAreaEmptyAt(...args);}
 isPlayerInLadderZone(){return false;}
 updateStairs(){
   // RampTraversal resolves ordinary A/D movement during the physics step.
 }
 update(time,delta){
   this.consoleRules?.update();
   if(!this.ready)return;this.consolePanel?.updateUI(this.clocks.uiNow,this.clocks.uiDelta);if(this.overviewOpen||this.exporting||this.clocks.worldPaused)return;this.walkReview?.update();
   const worldDelta=this.clocks.worldDelta;
   this.consoleEffects?.update();
   this.playerController.update(this.clocks.worldNow,worldDelta);this.encounter.update(worldDelta);this.updateZoomPunch();this.westValves.update();this.westValvePreview.update();this.facilities?.update(worldDelta);this.towerCharge.update();this.art.update(this.clocks.worldNow);this.repairSquad.update();
   const p=this.player.body,region=REGIONS.find(r=>p.center.x>=r.bounds[0]&&p.center.x<=r.bounds[0]+r.bounds[2]&&p.center.y>=r.bounds[1]&&p.center.y<=r.bounds[1]+r.bounds[3]);
   const tower=this.towerCharge.snapshot();
   this.hud.setText([`MORNINGSTAR PORT · ${region?.name||'港口'} · ${this.inspection?'巡览 / Boss 待机':'战斗'}`,`生命 ${Math.ceil(this.encounter.hp)}/${this.encounter.maxHp}${this.encounter.statuses?.regenBlocked?' · 恢复被禁用':''}`,'A/D 移动 · 空格二段跳 · 双击方向 Dash · Q 闪现','A/D 自然上下坡 · S 下穿 · E 互动 · F 格挡 · M 全图 · R 重试',this.encounter.clock<this.encounter.messageUntil?this.encounter.message:this.facilities?.prompt||'',...(tower.boostPending?['强化跳跃：就绪（1次）']:[])]);
   this.panel.querySelector('output').textContent=`玩家 ${Math.round(p.center.x)}, ${Math.round(p.bottom)} · ${this.currentArea||region?.name||''} · 货箱 ${this.crateSprites.filter(b=>b.hp>0).length} · 风机 ${this.art.fans.length}\n${this.facilities?.status||'新版全图结构 / 设施接入中'}\n右塔 EMP ${tower.progress}/${tower.capacity} · 平台 ${Math.round(tower.speed)}/s · 强化跳跃 ${tower.boostPending?'就绪（1次）':'无'} · ${tower.platforms.map(q=>q.key+':'+({uncharged:'未充能',charging:'充能中',charged:'满能',decaying:'衰退'}[q.phase])+(q.contributed?'✓':'')).join(' / ')}`;
   const m=this.screenLayout.mini,k=m.width/WORLD.width,v=centeredCombatView(p.center.x,p.center.y,this.scale.width,this.scale.height,this.cameras.main.zoom);
   const x=Math.max(0,v.x),y=Math.max(0,v.y),right=Math.min(WORLD.width,v.x+v.width),bottom=Math.min(WORLD.height,v.y+v.height);
   this.miniMarker.clear().lineStyle(1,0x99dadd).strokeRect(m.x+x*k,m.y+y*k,Math.max(0,right-x)*k,Math.max(0,bottom-y)*k).fillStyle(0xffffff).fillCircle(m.x+p.center.x*k,m.y+p.center.y*k,3);
   for(const q of tower.platforms)this.miniMarker.fillStyle(towerPlatformColor(q.phase,q.charge)).fillRect(m.x+q.x*k,m.y+q.y*k,q.width*k,Math.max(1,q.height*k));
 }
}
