// One-screen raster background sample; existing structures and physics stay unchanged.
export const CARGO_WALL_SAMPLE_SCOPE={x:7232,y:2560,w:4000,h:2250};
const KEY='cargo-wall-sample',S=25/12;
export default class CargoWallSampleArt{
 static preload(s){s.load.image(KEY,'assets/images/rework/cargo-wall-sample/wall-screen.png');}
 constructor(s){
  const r=CARGO_WALL_SAMPLE_SCOPE;
  this.image=s.add.image(r.x,r.y,KEY).setOrigin(0).setScale(S).setDepth(-70);
  s.events.once('shutdown',()=>this.image.destroy());
 }
}
