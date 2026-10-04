import ArenaBuilder from '../ArenaBuilder.js';
import {buildFullPort,WORLD} from './FullPortLayout.js';

export default class FullPortArena extends ArenaBuilder {
 constructor(s){super(s);this.data=buildFullPort();this.bindings=new Map();this.rectBindings=new Map();}
 createTiledMapOrAdapter(){
   const row=r=>{const a=[r.x,r.y,r.w,r.h];this.rectBindings.set(r.id,a);return a;};
   this.solidRects=this.data.solids.map(row);this.platformRects=this.data.platforms.filter(r=>!r.requiresB).map(row);this.allRects=[...this.solidRects,...this.platformRects];
   return {widthInPixels:WORLD.width,heightInPixels:WORLD.height,tileWidth:32,tileHeight:32,width:1024,height:256,getObjectLayer:()=>({objects:[]})};
 }
 createParallaxBackground(){}
 createStaticArenaLayer(){return this.scene.add.graphics().setVisible(false);}
 createLadderZones(){}
 readSpawn(name){return name==='PlayerSpawn'?{x:2150,y:6272,isPoint:true}:{x:3900,y:6030,isPoint:true};}
 readObjectLayer(name){if(name==='REGIONS')return this.data.regions.map(r=>({name:r.name,x:r.bounds[0],y:r.bounds[1],width:r.bounds[2],height:r.bounds[3]}));return [];}
 createStaticCollisionBodies(){
   for(const [rows,group,oneWay] of [[this.data.solids,this.scene.solidBodies,false],[this.data.platforms.filter(r=>!r.requiresB),this.scene.platformBodies,true]])for(const r of rows){
     const obj=this.createStaticRect(r.name,r.x,r.y,r.w,r.h,group,{kind:oneWay?'platform':'solid',oneWay});this.bindings.set(r.id,obj);
   }
 }
 open(r){
   const obj=this.bindings.get(r.id);if(obj)obj.destroy();this.bindings.delete(r.id);
   const row=this.rectBindings.get(r.id);this.rectBindings.delete(r.id);
   // Remove the same surface from physics, art and navigation. Identity preserves
   // a lift or temporary skill surface even if its bounds happen to coincide.
   this.solidRects=this.solidRects.filter(a=>a!==row);this.platformRects=this.platformRects.filter(a=>a!==row);
   this.data.art=this.data.art.filter(o=>o.id!==r.id&&!(r.breakable&&o.kind==='trussRun'&&o.x===r.x&&o.y===r.y+86));
   this.scene.art?.invalidate();this.sync();
 }
 unlockReturn(){
   if(this.scene.encounter?.energy?.routeInteractionsLocked)return;
   if(this.scene.facilities)this.scene.facilities.returnUnlocked=true;
   this.open(this.data.gate);
   for(const r of this.data.platforms.filter(r=>r.requiresB))if(!this.bindings.has(r.id)){const row=[r.x,r.y,r.w,r.h];this.platformRects.push(row);this.rectBindings.set(r.id,row);this.bindings.set(r.id,this.createStaticRect(r.name,r.x,r.y,r.w,r.h,this.scene.platformBodies,{kind:'platform',oneWay:true}));}
   this.sync();
 }
 sync(){this.allRects=[...this.solidRects,...this.platformRects];}
 setGateOpen(r,open){const obj=this.bindings.get(r.id);if(!obj||obj.body.enable===!open)return;obj.body.enable=!open;const row=this.rectBindings.get(r.id);this.solidRects=this.solidRects.filter(a=>a!==row);if(!open&&row)this.solidRects.push(row);this.sync();}
 isBlockingSolidAtWorld(x,y){return !!this.scene.westLiftShaftGuard?.blocksPoint(x,y)||super.isBlockingSolidAtWorld(x,y);}
 isPlayerAreaEmptyAt(x,y,radiusX=18,radiusY=34){return !this.scene.westLiftShaftGuard?.blocksArea(x,y,radiusX,radiusY)&&super.isPlayerAreaEmptyAt(x,y,radiusX,radiusY);}
 processOneWayPlatform(actor,platform){
   if(actor===this.scene.boss)return false;
   if(this.scene.towerCharge?.ignoresPlatform(platform))return false;
   return super.processOneWayPlatform(actor,platform);
 }
 nearStair(b){return this.data.stairs.some(r=>!r.requiresB||this.scene.facilities?.returnUnlocked?b.center.x>Math.min(r.x1,r.x2)-70&&b.center.x<Math.max(r.x1,r.x2)+70&&Math.abs(b.bottom-(r.y1+(r.y2-r.y1)*(b.center.x-r.x1)/(r.x2-r.x1)))<110:false);}
}
