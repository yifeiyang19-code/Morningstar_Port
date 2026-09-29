import ArenaBuilder from '../ArenaBuilder.js';
import {buildFullPort,WORLD} from './FullPortLayout.js';

export default class FullPortArena extends ArenaBuilder {
 constructor(s){super(s);this.data=buildFullPort();this.bindings=new Map();}
 createTiledMapOrAdapter(){
   this.solidRects=this.data.solids.map(r=>[r.x,r.y,r.w,r.h]);this.platformRects=this.data.platforms.filter(r=>!r.requiresB).map(r=>[r.x,r.y,r.w,r.h]);this.allRects=[...this.solidRects,...this.platformRects];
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
 open(r){const obj=this.bindings.get(r.id);if(obj)obj.destroy();this.bindings.delete(r.id);this.solidRects=this.solidRects.filter(a=>!(a[0]===r.x&&a[1]===r.y&&a[2]===r.w&&a[3]===r.h));this.data.art=this.data.art.filter(o=>o.id!==r.id);this.scene.art?.invalidate();this.sync();}
 unlockReturn(){
   if(this.scene.encounter?.energy?.routeInteractionsLocked)return;
   if(this.scene.facilities)this.scene.facilities.returnUnlocked=true;
   this.open(this.data.gate);
   for(const r of this.data.platforms.filter(r=>r.requiresB))if(!this.bindings.has(r.id)){this.platformRects.push([r.x,r.y,r.w,r.h]);this.bindings.set(r.id,this.createStaticRect(r.name,r.x,r.y,r.w,r.h,this.scene.platformBodies,{kind:'platform',oneWay:true}));}
   this.sync();
 }
 sync(){this.allRects=[...this.solidRects,...this.platformRects];}
 setGateOpen(r,open){const obj=this.bindings.get(r.id);if(!obj||obj.body.enable===!open)return;obj.body.enable=!open;this.solidRects=this.solidRects.filter(a=>!(a[0]===r.x&&a[1]===r.y&&a[2]===r.w&&a[3]===r.h));if(!open)this.solidRects.push([r.x,r.y,r.w,r.h]);this.sync();}
 processOneWayPlatform(actor,platform){
   if(actor===this.scene.boss)return false;
   return super.processOneWayPlatform(actor,platform);
 }
 nearStair(b){return this.data.stairs.some(r=>!r.requiresB||this.scene.facilities?.returnUnlocked?b.center.x>Math.min(r.x1,r.x2)-70&&b.center.x<Math.max(r.x1,r.x2)+70&&Math.abs(b.bottom-(r.y1+(r.y2-r.y1)*(b.center.x-r.x1)/(r.x2-r.x1)))<110:false);}
}
