import {sheetKey} from './VfxAssetPackage.js';

const SCALE=25/12, WIDTH=24, HEIGHT=12;
export const PHANTOM_WARNING_TEXTURE=sheetKey('common.targeting','range-strip');

// Reuse the approved common targeting artwork, already loaded by FullPortScene.
// Repeat at its native scale; crop only the final tile, never stretch a line.
export default class PhantomWarningLine {
 constructor(scene,sx,ex,y){
  this.objects=[];const left=Math.min(sx,ex),length=Math.abs(ex-sx);
  for(let offset=0;offset<length;offset+=WIDTH*SCALE){
   const shown=Math.min(WIDTH,(length-offset)/SCALE);
   const sprite=scene.add.sprite(left+offset,y,PHANTOM_WARNING_TEXTURE,0)
    .setOrigin(0,.5).setScale(SCALE).setDepth(710).setCrop(0,0,shown,HEIGHT);
   this.objects.push(sprite);scene.uiCamera?.ignore(sprite);
  }
 }
 update(age,duration){
  const progress=Math.max(0,Math.min(1,age/duration)),frame=Math.floor(age/100)%4;
  for(const sprite of this.objects)sprite.setFrame(frame).setAlpha(.55+.4*progress);
 }
 destroy(){for(const sprite of this.objects)if(sprite.active)sprite.destroy();}
}
