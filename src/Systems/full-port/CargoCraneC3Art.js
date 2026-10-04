// C3 approved node slice: raster parts only, no collision or crane mechanism.
export const CARGO_C3_ART_SCOPE={x:9000,y:240,w:4000,h:2250};
const S=25/12;
export default class CargoCraneC3Art{
 static preload(s){
  s.load.json('cargo-c3-manifest','assets/images/rework/cargo-c3-final/manifest.json');
  s.load.json('cargo-c3-impact-manifest','assets/images/regions/cargo/c3-impact/manifest.json');
  s.load.image('cargo-c3-impact','assets/images/regions/cargo/c3-impact/web-scrape.png');
  for(const n of ['shore-beam','mast-upper','warehouse'])s.load.image('cargo-c3-'+n,`assets/images/rework/cargo-c3-final/${n}.png`);
 }
 constructor(s){
  this.s=s;this.items=[];
  const manifest=s.cache.json.get('cargo-c3-manifest');
  for(const m of manifest.modules){
   const o=s.add.image(...m.anchor,'cargo-c3-'+m.name).setOrigin(0).setScale(S).setDepth(m.depth);
   this.items.push(o);
  }
  // Shallow abrasion on the web only; original beam, ribs and geometry remain intact.
  const impact=s.cache.json.get('cargo-c3-impact-manifest');
  this.impact=s.add.image(impact.worldRect[0],impact.worldRect[1],'cargo-c3-impact')
   .setOrigin(0).setScale(S).setDepth(impact.depth);
  this.items.push(this.impact);
  s.events.once('shutdown',()=>this.items.forEach(o=>o.destroy()));
 }
 exclude(c,view){
  const r=CARGO_C3_ART_SCOPE;
  c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);c.rect(r.x,r.y,r.w,r.h);c.clip('evenodd');
 }
 replaces(o){return o.tag==='CP'||o.name==='Cargo quiet backdrop'||o.name==='Cargo distant silhouette';}
}
