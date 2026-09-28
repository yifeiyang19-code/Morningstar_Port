import BootScene from "./Scenes/BootScene.js?v=full-port-1";
import MenuScene from "./Scenes/MenuScene.js";
import BossScene from "./Scenes/BossScene.js";
import TrainingScene from "./Scenes/TrainingScene.js";
import MapReworkScene from "./Scenes/MapReworkScene.js";
import FullPortScene from "./Scenes/FullPortScene.js";
import {GAME_WIDTH,GAME_HEIGHT} from './Systems/ScreenLayout.js';

const config = {
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: "game-container",
  backgroundColor: "#000000",
  pixelArt: true,
  roundPixels: true,

  physics: {
    default: "arcade",
    arcade: {
      gravity: { y: 900 },
      debug: false
    }
  },

  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },

  scene: [
    BootScene,
    MenuScene,
    BossScene,
    TrainingScene,
    MapReworkScene,
    FullPortScene
  ]
};

new Phaser.Game(config);
