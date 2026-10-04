import BossBgmManager from '../BossBgmManager.js';
import ConsoleAudioAdapter from './ConsoleAudioAdapter.js';
import BattleTextAudioAdapter from './BattleTextAudioAdapter.js';
import RegionAmbience from './RegionAmbience.js';
import { REGIONS } from '../full-port/FullPortLayout.js';

export default class PortAudioDirector {
  constructor(scene) {
    this.scene = scene; this.bgm = scene.bgm = new BossBgmManager(scene);
    this.ambience = scene.regionAmbience = new RegionAmbience(scene);
    this.consoleAudio = scene.consoleAudio = new ConsoleAudioAdapter(scene, {
      cues: scene.registry?.get?.('gameConfig')?.audio?.consoleCues || {}
    });
    this.battleTextAudio = scene.battleTextAudio = new BattleTextAudioAdapter(scene, {
      cues: scene.registry?.get?.('gameConfig')?.audio?.battleTextCues || {}
    });
    this.lastPhase = null; this.lastEnding = null;
    this.panel = null;
    this.panelClick = event => {
      const button = event.target?.closest?.('button[data-combat]');
      if (button && this.panel?.contains(button)) this.scene.audioCues?.play('uiConfirm');
    };
    this.listener = () => this.update();
    scene.events.on('update', this.listener);
    scene.events.once('shutdown', () => this.destroy());
  }
  update() {
    const s = this.scene, e = s.encounter;
    if (s.panel && s.panel !== this.panel) {
      this.panel?.removeEventListener('click', this.panelClick);
      this.panel = s.panel; this.panel.addEventListener('click', this.panelClick);
    }
    if (!s.ready || s.overviewOpen || s.exporting || !e) return;
    const p = s.player.body.center;
    const region = REGIONS.find(r => p.x >= r.bounds[0] && p.x <= r.bounds[0] + r.bounds[2] && p.y >= r.bounds[1] && p.y <= r.bounds[1] + r.bounds[3]);
    this.ambience.setRegion(region?.id || 'west');
    if (s.inspection) { if (this.bgm.started) this.bgm.stop(); this.lastPhase = null; return; }
    if (e.result === 'defeat') { if (this.lastEnding !== 'defeat') this.bgm.fadeOut(700); this.lastEnding = 'defeat'; return; }
    const stage = e.energy.phase;
    if (['scan', 'retreat', 'victory'].includes(stage)) {
      const ending = stage === 'victory' ? 'victory' : 'evacuation';
      if (this.lastEnding !== ending) this.bgm.setEnding(ending);
      this.lastEnding = ending; return;
    }
    const phase = stage === 'berserk' ? 4 : e.energy.remaining > 2 / 3 ? 1 : e.energy.remaining > 1 / 3 ? 2 : 3;
    if (!this.bgm.started) this.bgm.setPhase(phase);
    this.bgm.start();
    if (phase !== this.lastPhase) { this.bgm.setPhase(phase); this.lastPhase = phase; }
  }
  destroy() { this.scene.events.off('update', this.listener); this.panel?.removeEventListener('click', this.panelClick); this.panel = null; this.consoleAudio.destroy(); this.battleTextAudio.destroy(); this.bgm.destroy(); this.ambience.destroy(); }
}
