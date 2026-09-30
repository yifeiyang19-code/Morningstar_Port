import VfxAssetPackage, { packageKey, validatePackage } from './VfxAssetPackage.js';
import manifest from '../../../assets/vfx/skills/rail-tether/manifest.json' with { type: 'json' };
import delivery from '../../../assets/vfx/skills/rail-tether/integration.json' with { type: 'json' };
const ID='skill.rail-tether', FIELD='magnetic-field';

/** Select only the explicitly approved ripple. Other material drafts stay unloaded. */
export function selectApprovedMagneticAssets(m,d) {
 if(m?.packageId!==ID||m.status!=='user-approved'||m.authorizedForCoreIntegration!==true||
    m.authorization!=='已授权交给核心接入'||d?.status!=='user-approved'||
    d.authorization!=='已授权交给核心接入'||!Array.isArray(d.scope)||!d.scope.includes(FIELD))
  throw new Error('Magnetic ripple is not authorized for core integration');
 const sheet=m.sheets?.find(s=>s.id===FIELD),animation=m.animations?.find(a=>a.id===FIELD&&a.sheet===FIELD);
 if(!sheet||!animation)throw new Error('Approved magnetic ripple is missing');
 return validatePackage({...m,sheets:[sheet],animations:[animation],frameData:{[FIELD]:m.frameData[FIELD]},audio:[]});
}
const selected=selectApprovedMagneticAssets(manifest,delivery);

/** First approved material only; gameplay and per-crate motion remain in the skill core. */
export default class MagneticEffects {
 static preload(s) {
  s.cache.json.add(packageKey(ID),selected);
  VfxAssetPackage.preload(s,ID,'assets/vfx/skills/rail-tether');
 }
 constructor(s){this.s=s;this.assets=new VfxAssetPackage(s,ID);this.fields=new Map();this.dead=false;}
 play(type,p,c) {
  if(this.dead)return;
  if(type==='end'){this.remove(this.fields.get(c.id));return;}
  if(type!=='gather'||this.fields.has(c.id))return;
  // Event boss is the physics centre. Attach artwork to the actual sprite centre.
  const centre=this.s.boss?.getCenter?.();
  if(!Number.isFinite(centre?.x)||!Number.isFinite(centre?.y))return;
  const sprite=this.assets.create(FIELD,centre.x,centre.y,(this.s.boss.depth??30)-1);
  const entry={sprite,at:this.s.encounter.clock,context:c};
  c.objects.push(sprite);this.fields.set(c.id,entry);this.assets.sample(sprite,FIELD,0);
 }
 update(c,now) {
  const entry=this.fields.get(c.id);if(!entry?.sprite?.active)return;
  const centre=this.s.boss?.getCenter?.();
  if(Number.isFinite(centre?.x)&&Number.isFinite(centre?.y))entry.sprite.setPosition(centre.x,centre.y);
  const sample=this.assets.sample(entry.sprite,FIELD,now-entry.at);
  if(sample.ended)this.remove(entry);
 }
 hasActive(c){return !!this.fields.get(c.id)?.sprite?.active;}
 remove(entry) {
  if(!entry?.sprite)return;
  const sprite=entry.sprite;if(sprite.active!==false)sprite.destroy();
  const i=entry.context.objects.indexOf(sprite);if(i>=0)entry.context.objects.splice(i,1);
  entry.sprite=null;
 }
 clear(c){this.remove(this.fields.get(c.id));this.fields.delete(c.id);}
 destroy(){if(this.dead)return;for(const entry of this.fields.values())this.remove(entry);this.fields.clear();this.dead=true;}
}
