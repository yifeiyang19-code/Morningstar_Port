import FullPortConsoleSkyEffects from './FullPortConsoleSkyEffects.js';
import FullPortConsolePowerEffects from './FullPortConsolePowerEffects.js';
import FullPortConsoleEnvironmentEffects from './FullPortConsoleEnvironmentEffects.js';
import FullPortConsoleDecoy from './FullPortConsoleDecoy.js';
import FullPortConsoleSurfaces from './FullPortConsoleSurfaces.js';

/** One registration/update owner; UI never creates world devices or clocks. */
export default class FullPortConsoleEffects {
 constructor(scene,rules){
  this.s=scene;this.destroyed=false;
  this.sky=new FullPortConsoleSkyEffects(scene,rules).register();
  this.power=new FullPortConsolePowerEffects(scene,rules).register();
  this.environment=new FullPortConsoleEnvironmentEffects(scene,rules).register();
  this.decoy=new FullPortConsoleDecoy(scene,rules);scene.consoleDecoy=this.decoy;
  this.surfaces=new FullPortConsoleSurfaces(scene);
  this.onShutdown=()=>this.destroy();scene.events.once('shutdown',this.onShutdown);
 }
 orbitalHazards(){return this.sky.orbitalHazards();}
 platformSurfaces(){return this.sky.platformSurfaces();}
 temperatureAt(body){return this.environment.temperatureAt(body);}
 update(){
  if(this.destroyed)return;
  this.sky.update();this.power.update();this.environment.update();this.decoy.update();
  this.surfaces.sync(this.platformSurfaces());
 }
 snapshot(){return {orbital:this.orbitalHazards(),platforms:this.platformSurfaces(),...this.environment.snapshot(),decoy:this.decoy.snapshot()};}
 destroy(){
  if(this.destroyed)return;this.destroyed=true;
  this.sky.destroy();this.power.destroy();this.environment.destroy();this.decoy.destroy();this.surfaces.destroy();
  if(this.s.consoleDecoy===this.decoy)this.s.consoleDecoy=null;
  this.s.events.off('shutdown',this.onShutdown);
 }
}
