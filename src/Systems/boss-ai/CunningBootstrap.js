import { installFullPortCunning } from './FullPortCunning.js';
import { installBattleText } from './BattleText.js';
import { installBattleTextTriggers } from './BattleTextTriggers.js';
import { installBattleTextCanvas } from './BattleTextCanvas.js';
import PloyScheduler from './PloyScheduler.js';
import NativeBlinkBaitAdapter from './NativeBlinkBaitAdapter.js';
import {getOwnedCunningPreviewControls} from './CunningPreviewControls.js';

const games = new WeakMap(), retiredScenes = new WeakMap();
const objectIdentity = value => value !== null && ['object','function'].includes(typeof value);
export function installCunningGame(game,options={}){
  if(games.has(game))return games.get(game);
  const scenes=new Map();let stopped=false,attaching=false;
  const dispose=record=>{
    const scene=record.scene;
    const controls=getOwnedCunningPreviewControls(scene);
    if(controls?.e===record.encounter)controls.destroy();
    for(const [key,property] of [['cunning','cunning'],['text','battleText'],['canvas','battleTextCanvas'],['triggers','battleTextTriggers']]){
      const owned=record[key];owned?.destroy?.();
      if(owned&&scene[property]===owned)delete scene[property];
      record[key]=null;
    }
    record.encounter=null;
  };
  const watch=scene=>{
    if(scenes.has(scene))return scenes.get(scene);
    const retired=retiredScenes.get(scene)??new WeakSet();retiredScenes.set(scene,retired);
    const record={scene,retired,encounter:null,cunning:null,text:null,canvas:null,triggers:null};
    const retire=()=>{
      if(objectIdentity(record.encounter))record.retired.add(record.encounter);
      if(objectIdentity(scene.encounter))record.retired.add(scene.encounter);
      dispose(record);
    };
    record.shutdown=retire;
    record.destroy=()=>{retire();scene.events.off('shutdown',record.shutdown);scene.events.off('destroy',record.destroy);scenes.delete(scene);};
    // Install before child listeners so a shutdown closes the attachment window first.
    scene.events.on('shutdown',record.shutdown);scene.events.on('destroy',record.destroy);
    scenes.set(scene,record);return record;
  };
  const attach=()=>{
    if(stopped||attaching)return;
    attaching=true;
    try{
      const scene=game.scene.getScene('FullPortScene');
      if(!scene?.events)return;
      const record=watch(scene),encounter=scene.encounter;
      if(!scene.ready||!objectIdentity(encounter)||record.retired.has(encounter)||scene.sys?.isActive?.()===false)return;
      if(record.encounter&&record.encounter!==encounter){record.retired.add(record.encounter);dispose(record);}
      record.encounter=encounter;
      // Existing instances belong to their installer. Never adopt them for cleanup.
      if(record.cunning&&scene.cunning!==record.cunning){record.cunning.destroy();record.cunning=null;}
      if(!scene.cunning)record.cunning=installFullPortCunning(scene,{adapterClass:NativeBlinkBaitAdapter,controllerClass:PloyScheduler,...options});
      else if(scene.cunning.e!==encounter)return;
      if(stopped||record.retired.has(encounter)||scene.encounter!==encounter){dispose(record);return;}
      if(!scene.battleText){
        record.text=scene.battleText=installBattleText(scene,{language:options.language??'zh',getLanguage:options.getLanguage,getUiNow:options.getUiNow,renderPanels:false,isHidden:()=>scene.inspection||scene.overviewOpen||scene.exporting});
      }
      if(!scene.battleTextCanvas&&scene.add?.container&&scene.cameras?.add){
        record.canvas=scene.battleTextCanvas=installBattleTextCanvas(scene,{queue:scene.battleText.queue,isHidden:()=>scene.inspection||scene.overviewOpen||scene.exporting});
      }
      if(!scene.battleTextTriggers){
        record.triggers=scene.battleTextTriggers=installBattleTextTriggers(scene,{coreAdapter:options.coreAdapter});
      }
    }finally{attaching=false;}
  };
  const stop=()=>{
    if(stopped)return;stopped=true;
    game.events.off('poststep',attach);game.events.off('destroy',stop);
    for(const record of scenes.values()){
      dispose(record);record.scene.events.off('shutdown',record.shutdown);record.scene.events.off('destroy',record.destroy);
    }
    scenes.clear();if(games.get(game)===stop)games.delete(game);
  };
  games.set(game,stop);game.events.on('poststep',attach);game.events.once('destroy',stop);
  return stop;
}
