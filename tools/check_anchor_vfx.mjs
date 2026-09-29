import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import AnchorPresentation,{chainNodes,CHAIN_SOURCE_LENGTH,CHAIN_LENGTH} from '../src/Systems/vfx/AnchorPresentation.js';
import { grip,REACH } from '../src/Systems/vfx/AnchorGeometry.js';
const objects=[];
function sprite(){const o={active:true,visible:true,destroy(){this.active=false;},setVisible(v){this.visible=v;return this;}};for(const fn of ['setScale','setOrigin','setDepth','setAlpha','setFlipX','setFrame','setTexture'])o[fn]=function(...v){this[fn.slice(3)]=v;return this;};o.setPosition=function(x,y){this.x=x;this.y=y;return this;};objects.push(o);return o;}
const events=new EventEmitter(),boss=sprite();const s={events,encounter:{clock:0},boss,add:{sprite},uiCamera:{ignore(){}},overviewOpen:false};
const view=new AnchorPresentation(s);
assert.equal(CHAIN_SOURCE_LENGTH,288);assert.equal(CHAIN_LENGTH,1200);
for(const facing of [-1,1])for(let degrees=-90;degrees<=90;degrees+=5){
 const aim=degrees*Math.PI/180,origin=grip(4000,5750,facing,aim);s.encounter.clock=0;
 events.emit('anchor-windup',{castId:1,...origin,facing,aimAngle:aim,radius:REACH,warningMs:1600});
 assert.deepEqual(view.cast.foot,{x:4000,y:5750});
 s.encounter.clock=1600;events.emit('anchor-release',{castId:1,aimAngle:aim,endX:origin.x+facing*Math.cos(aim)*REACH,endY:origin.y+Math.sin(aim)*REACH});
 s.encounter.clock=1780;view.update();assert.equal(view.cast.actor.Texture[1],(degrees+90)/5);
 const nodes=view.cast.nodes;assert.deepEqual(nodes,chainNodes(origin,aim,facing));
 for(let i=1;i<nodes.length;i++)assert.ok(Math.abs(Math.hypot(nodes[i].x-nodes[i-1].x,nodes[i].y-nodes[i-1].y)-100)<1e-8);
 const eye={...view.cast.eye};s.encounter.clock=1970;view.update();assert.deepEqual(view.cast.eye,eye);
 const before=JSON.stringify(view.cast.nodes);s.overviewOpen=true;view.update();assert.equal(JSON.stringify(view.cast.nodes),before);s.overviewOpen=false;
 events.emit('anchor-end',{castId:1,reason:'cancel'});assert.equal(view.cast,null);assert.equal(objects.filter(o=>o.active&&o!==boss).length,0);assert.equal(boss.visible,true);
}
assert.equal(view.metrics.endpointMismatch,0);
s.encounter.clock=0;events.emit('anchor-windup',{castId:2,...grip(0,0,1,0),facing:1,aimAngle:0,warningMs:1000});events.emit('shutdown');
assert.equal(view.cast,null);assert.equal(objects.filter(o=>o.active&&o!==boss).length,0);assert.equal(events.listenerCount('anchor-windup'),0);
console.log('PASS: 74 poses/facings; shared grip; 12 x 24 source length; frozen endpoint; overview freeze; end/shutdown cleanup. Browser M/R checks remain separate.');
