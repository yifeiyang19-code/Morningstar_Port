import { installFullPortCunning } from './FullPortCunning.js';
import { installBattleText } from './BattleText.js';
import { installBattleTextTriggers } from './BattleTextTriggers.js';
import { installBattleTextCanvas } from './BattleTextCanvas.js';
import PloyScheduler from './PloyScheduler.js';
import NativeBlinkBaitAdapter from './NativeBlinkBaitAdapter.js';
export function installCunningGame(game,options={}){
  const attach=()=>{
    const scene=game.scene.getScene('FullPortScene');
    if(!scene?.ready||!scene.encounter)return;
    installFullPortCunning(scene,{adapterClass:NativeBlinkBaitAdapter,controllerClass:PloyScheduler,...options});
    if(!scene.battleText) {
      scene.battleText=installBattleText(scene,{language:options.language??'zh',getLanguage:options.getLanguage,getUiNow:options.getUiNow,renderPanels:false,isHidden:()=>scene.inspection||scene.overviewOpen||scene.exporting});
      scene.events.once('shutdown',()=>{scene.battleText?.destroy();delete scene.battleText;});
    }
    if(!scene.battleTextCanvas&&scene.add?.container&&scene.cameras?.add) {
      scene.battleTextCanvas=installBattleTextCanvas(scene,{queue:scene.battleText.queue,isHidden:()=>scene.inspection||scene.overviewOpen||scene.exporting});
      scene.events.once('shutdown',()=>{scene.battleTextCanvas?.destroy();delete scene.battleTextCanvas;});
    }
    if(!scene.battleTextTriggers) {
      scene.battleTextTriggers=installBattleTextTriggers(scene,{coreAdapter:options.coreAdapter});
      scene.events.once('shutdown',()=>{scene.battleTextTriggers?.destroy();delete scene.battleTextTriggers;});
    }
  };
  game.events.on('poststep',attach);
  game.events.once('destroy',()=>game.events.off('poststep',attach));
  return ()=>game.events.off('poststep',attach);
}
