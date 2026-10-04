import assert from 'node:assert/strict';
import {refreshRepairTerrain} from '../src/Systems/full-port/FullPortRepairTerrain.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
// The production helper drives these contexts. Marks record actual render calls
// into each texture; tests do not duplicate its chunk-selection/render logic.
function context(name){
 const result={name,marks:[],operations:[],depth:0,globalAlpha:1,globalCompositeOperation:'source-over'};
 for(const method of ['setTransform','translate','beginPath','rect','clip','fillRect','scale','drawImage','rotate'])result[method]=(...args)=>result.operations.push({method,args});
 result.save=()=>{result.depth++;result.operations.push({method:'save'});};
 result.restore=()=>{result.depth--;result.operations.push({method:'restore'});};
 result.clearRect=(...args)=>{result.marks=[];result.operations.push({method:'clearRect',args});};
 result.mark=layer=>result.marks.push(layer);return result;
}
function fixture(){
 const textures=new Map(),renders=[],removes=[],destroyed=[];
 const texture=name=>{const c=context(name),t={context:c,refreshes:0,refresh(){this.refreshes++;},getSourceImage:()=>({width:2560,height:640})};textures.set(name,t);return t;};
 const sprite=(name,x,y)=>({active:true,x,y,destroy(){this.active=false;destroyed.push(name);}});
 const backTexture=texture('full-art-0-0-back'),frontTexture=texture('full-art-0-0-front'),farTexture=texture('full-art-2-0-front'),overviewTexture=texture('full-port-overview');
 backTexture.context.mark('old-back');frontTexture.context.mark('old-front');farTexture.context.mark('unchanged-far');
 const backSprite=sprite('back',0,0),frontSprite=sprite('front',0,0),farSprite=sprite('far',4096,0);
 const chunks=new Map([
  ['full-art-0-0-back',{key:'full-art-0-0-back',sprite:backSprite}],
  ['full-art-0-0-front',{key:'full-art-0-0-front',sprite:frontSprite}],
  ['full-art-2-0-front',{key:'full-art-2-0-front',sprite:farSprite}]
 ]);
 const s={textures:{exists:key=>textures.has(key),get:key=>textures.get(key),remove:key=>{removes.push(key);textures.delete(key);}},layout:{width:32768},
  children:{list:[]},dockRuntime:{},miniMap:{texture:overviewTexture},overview:{list:[{type:'Image',texture:overviewTexture}]}};
 const art={chunks,chunkSize:2048,overviewTexture:'full-port-overview',overviewRendering:false,d:{crates:[]},
  bounds:o=>({x:o.x,y:o.y,w:o.w,h:o.h}),
  render(c,view,layer){renders.push({context:c.name,layer,view:{...view},overview:this.overviewRendering});c.mark(layer);},
  part(c){c.mark('crate');}};
 const target={id:'target',initial:{x:50,y:50,w:20,h:20},repaired:{x:50,y:50,w:40,h:20}},image={kind:'deck'};
 const originals={entries:[...chunks.values()],textures:[...textures.values()],sprites:[backSprite,frontSprite,farSprite],overviewConsumers:[s.miniMap.texture,s.overview.list[0].texture]};
 return {s,art,target,image,textures,renders,removes,destroyed,originals,backTexture,frontTexture,farTexture,overviewTexture,backSprite,frontSprite,farSprite};
}

check('default dock refresh repaints only front chunk using actual front layer',()=>{
 const f=fixture(),result=refreshRepairTerrain(f.s,f.art,f.target,f.image);
 assert.deepEqual(f.frontTexture.context.marks,['front']);assert.deepEqual(f.backTexture.context.marks,['old-back']);assert.deepEqual(f.farTexture.context.marks,['unchanged-far']);
 assert.equal(f.frontTexture.refreshes,1);assert.equal(f.backTexture.refreshes,0);assert.equal(f.farTexture.refreshes,0);
 assert.deepEqual(f.renders.filter(r=>r.context!=='full-port-overview').map(r=>({context:r.context,layer:r.layer})),[{context:'full-art-0-0-front',layer:'front'}]);
 assert.equal(result.frontChunks,1);assert(f.frontTexture.context.operations.some(op=>op.method==='clearRect'));
});
check('bridge refresh paints back as back and front as front, never duplicating front into back',()=>{
 const f=fixture(),result=refreshRepairTerrain(f.s,f.art,f.target,f.image,{layers:['back','front']});
 assert.deepEqual(f.backTexture.context.marks,['back']);assert.deepEqual(f.frontTexture.context.marks,['front']);assert.deepEqual(f.farTexture.context.marks,['unchanged-far']);
 assert.equal(f.backTexture.refreshes,1);assert.equal(f.frontTexture.refreshes,1);assert.equal(f.farTexture.refreshes,0);assert.equal(result.frontChunks,2);
 assert.deepEqual(f.renders.filter(r=>r.context!=='full-port-overview').map(r=>r.layer),['back','front']);
});
check('repair preserves existing chunk entries, sprites, textures and overview consumers',()=>{
 const f=fixture(),result=refreshRepairTerrain(f.s,f.art,f.target,f.image,{layers:['back','front']});
 assert.deepEqual([...f.art.chunks.values()],f.originals.entries);assert.deepEqual([...f.textures.values()],f.originals.textures);
 assert.equal(f.s.miniMap.texture,f.originals.overviewConsumers[0]);assert.equal(f.s.overview.list[0].texture,f.originals.overviewConsumers[1]);
 assert.equal(f.removes.length,0);assert.equal(f.destroyed.length,0);assert(f.originals.sprites.every(sprite=>sprite.active));
 for(const field of ['chunkEntriesStable','chunkSpritesStable','chunkTexturesStable','overviewTextureStable','overviewConsumersStable','overviewUpdated'])assert.equal(result[field],true,field);
 assert.equal(result.chunkCountBefore,result.chunkCountAfter);assert.equal(result.chunkCountAfter,3);assert.equal(f.s.dockRuntime.lastRepairRender,result);
});
check('overview repaints both layers in established order and restores renderer state',()=>{
 const f=fixture();f.art.overviewRendering='previous-value';refreshRepairTerrain(f.s,f.art,f.target,f.image);
 assert.deepEqual(f.overviewTexture.context.marks,['back','front']);assert.deepEqual(f.renders.filter(r=>r.context==='full-port-overview').map(r=>r.layer),['back','front']);
 assert(f.renders.filter(r=>r.context==='full-port-overview').every(r=>r.overview===true));assert.equal(f.art.overviewRendering,'previous-value');assert.equal(f.overviewTexture.refreshes,1);
 assert.equal(f.overviewTexture.context.depth,0);assert.equal(f.frontTexture.context.depth,0);assert(f.overviewTexture.context.operations.some(op=>op.method==='clip'));
});
check('missing overview does not destroy or repaint unrelated consumers/chunks',()=>{
 const f=fixture();f.textures.delete('full-port-overview');const result=refreshRepairTerrain(f.s,f.art,f.target,f.image);
 assert.equal(result.overviewUpdated,false);assert.equal(f.s.miniMap.texture,f.overviewTexture);assert.deepEqual(f.backTexture.context.marks,['old-back']);assert.deepEqual(f.farTexture.context.marks,['unchanged-far']);assert.equal(f.removes.length,0);assert.equal(f.destroyed.length,0);
});
console.log(`PASS ${passed} repair terrain checks`);
