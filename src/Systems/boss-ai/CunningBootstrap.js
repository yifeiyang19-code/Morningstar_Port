import { installFullPortCunning } from './FullPortCunning.js';
import { installBattleText } from './BattleText.js';
export function installCunningGame(game,options={}){
  const attach=()=>{
    const scene=game.scene.getScene('FullPortScene');
    if(!scene?.ready||!scene.encounter)return;
    installFullPortCunning(scene,options);
    if(!scene.battleText) {
      scene.battleText=installBattleText(scene,{isHidden:()=>scene.inspection||scene.overviewOpen||scene.exporting});
      scene.events.once('shutdown',()=>{scene.battleText?.destroy();delete scene.battleText;});
    }
  };
  game.events.on('poststep',attach);
  game.events.once('destroy',()=>game.events.off('poststep',attach));
  return ()=>game.events.off('poststep',attach);
}
