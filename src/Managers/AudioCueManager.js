import UnifiedAudioSystem from '../Systems/audio/UnifiedAudioSystem.js';
const DISABLED_PLAYER_CUES = Object.freeze(new Set());

const DEFAULT_DIRECT_CUES = Object.freeze({
  uiConfirm: { key: 'cc0_ui_confirm', bus: 'ui', clockDomain: 'ui', volume: 0.32, cooldownMs: 100 },
  abilityFail: { key: 'cc0_ui_error', bus: 'ui', clockDomain: 'ui', volume: 0.38, cooldownMs: 180 },
  playerDash: { key: "player_dash_clean", volume: 0.55, cooldownMs: 80, clockDomain: "world" },
  playerBlink: { key: "player_blink_clean", volume: 0.50, cooldownMs: 80, clockDomain: "world" },
  playerHurt: { key: "player_hurt_clean", volume: 0.65, cooldownMs: 150, clockDomain: "world" },
  annihilationSlashAftershock: { key: "tumie_aftershock_clean", volume: 0.52, cooldownMs: 180 },
  annihilationSlashCharge: { key: "tumie_execution_charge_clean", volume: 0.58, cooldownMs: 700 },
  annihilationSlashHit: { key: "tumie_cut_impact_clean", volume: 0.70, cooldownMs: 220 },
  annihilationSlashWarning: { key: "tumie_servo_warning_clean", volume: 0.62, cooldownMs: 780 },
  bossDamage: { key: "turret_deploy_clean", volume: 0.14, cooldownMs: 260 },
  bossDeathFinal: { key: "boss_core_shutdown_clean", volume: 0.78, cooldownMs: 1500 },
  bossDeathPulse: {
    keys: [
      "boss_death_pulse_1_clean",
      "boss_death_pulse_2_clean",
      "boss_death_pulse_3_clean",
      "boss_death_pulse_4_clean"
    ],
    volume: 0.62,
    cooldownMs: 520,
    sequence: true
  },
  bossDeathPulse1: { key: "boss_death_pulse_1_clean", volume: 0.56, cooldownMs: 520 },
  bossDeathPulse2: { key: "boss_death_pulse_2_clean", volume: 0.60, cooldownMs: 520 },
  bossDeathPulse3: { key: "boss_death_pulse_3_clean", volume: 0.64, cooldownMs: 520 },
  bossDeathPulse4: { key: "boss_death_pulse_4_clean", volume: 0.68, cooldownMs: 520 },
  bossIntroPowerup: { key: "boss_intro_reactor_wake_clean", volume: 0.66, cooldownMs: 1800 },
  bossLandingImpact: { key: "boss_landing_impact_clean", volume: 0.86, cooldownMs: 1200 },
  bossMachineBedPhase1: { key: "boss_machine_bed_phase_1_clean", volume: 0.15, cooldownMs: 300, loop: true },
  bossMachineBedPhase2: { key: "boss_machine_bed_phase_2_clean", volume: 0.19, cooldownMs: 300, loop: true },
  bossMachineBedPhase3: { key: "boss_machine_bed_phase_3_clean", volume: 0.25, cooldownMs: 300, loop: true },
  bossPhaseTransition: { key: "boss_phase_overload_clean", volume: 0.72, cooldownMs: 1100 },
  bossVoiceGlitch: { key: "boss_phase_overload_clean", volume: 0.18, cooldownMs: 1400 },
  bulletVolley: { key: "turret_shot_clean", volume: 0.25, cooldownMs: 160 },
  destructionBlastCharge: { key: "destruction_charge_clean", volume: 0.60, cooldownMs: 650 },
  destructionBlastFire: { key: "destruction_fire_clean", volume: 0.76, cooldownMs: 450 },
  droneBombExplode: { key: "drone_bomb_explosion_clean", volume: 0.58, cooldownMs: 130 },
  droneBombFall: { key: "drone_bomb_fall_clean", volume: 0.30, cooldownMs: 120 },
  droneLocking: { key: "drone_locking_beep_clean", volume: 0.48, cooldownMs: 145 },
  droneSweepWarning: { key: "drone_locking_beep_clean", volume: 0.46, cooldownMs: 900 },
  gravityFieldCollapse: { key: "gravity_collapse_clean", volume: 0.66, cooldownMs: 1200 },
  gravityFieldStart: { key: "gravity_start_clean", volume: 0.62, cooldownMs: 1000 },
  gravityFieldLoop: { key: "gravity_loop_clean", volume: 0.22, cooldownMs: 1000 },
  laserCharge: { key: "laser_charge_clean", volume: 0.62, cooldownMs: 520 },
  laserFire: { key: "laser_fire_clean", volume: 0.74, cooldownMs: 340 },
  menacingAdvanceCharge: { key: "menacing_charge_clean", volume: 0.60, cooldownMs: 800 },
  menacingAdvanceDash: { key: "menacing_dash_clean", volume: 0.72, cooldownMs: 420 },
  phaseTitle: { key: "boss_phase_overload_clean", volume: 0.30, cooldownMs: 1000 },
  rayWarningLineLock: { key: "laser_charge_clean", volume: 0.28, cooldownMs: 520 },
  treeBreak: { key: "tree_barrier_break_clean", volume: 0.58, cooldownMs: 260 },
  playerJump: { key: "player_dash_clean", volume: 0.18, cooldownMs: 120 },
  playerDoubleJump: { key: "player_blink_clean", volume: 0.16, cooldownMs: 140 },
  playerLand: { key: "tree_barrier_break_clean", volume: 0.12, cooldownMs: 140 },
  treeCast: { key: "tree_barrier_raise_clean", volume: 0.54, cooldownMs: 300 },
  treeGrow: { key: "tree_barrier_raise_clean", volume: 0.38, cooldownMs: 380 },
  treeHit: { key: "tree_barrier_break_clean", volume: 0.22, cooldownMs: 150 },
  turretDestroy: { key: "drone_bomb_explosion_clean", volume: 0.36, cooldownMs: 220 },
  turretShot: { key: "turret_shot_clean", volume: 0.25, cooldownMs: 75 },
  turretSpawn: { key: "turret_deploy_clean", volume: 0.50, cooldownMs: 300 },
  uiWarning: { key: "laser_charge_clean", volume: 0.20, cooldownMs: 300 }
});

export default class AudioCueManager {
  constructor(scene) {
    this.scene = scene;
    this.audioConfig = scene.registry.get('gameConfig')?.audio || {};
    this.system = scene.audioSystem && !scene.audioSystem.destroyed ? scene.audioSystem : new UnifiedAudioSystem(scene);
    scene.audioSystem = this.system;
    this.cues = this.audioConfig.cues || {};
    this.directCues = { ...DEFAULT_DIRECT_CUES, ...(this.audioConfig.directCues || {}) };
    this.activeLoops = new Map(); this.sequenceCounters = new Map();
    this.listener = payload => this.playFrameCue(payload);
    this.started = false;
  }
  get enabled() { return this.system.enabled; }
  get masterVolume() { return this.system.masterVolume; }
  set masterVolume(value) { this.system.setMasterVolume(value); }
  start() {
    if (!this.started) this.scene.events.on('sprite-frame-sound', this.listener);
    this.started = true; return this;
  }
  stop() {
    this.scene.events.off('sprite-frame-sound', this.listener);
    this.started = false; this.activeLoops.clear(); this.sequenceCounters.clear(); this.system.destroy();
  }
  play(cueName, options = {}) {
    if (!cueName || DISABLED_PLAYER_CUES.has(cueName)) return null;
    const cue = this.directCues[cueName] || this.cues[cueName];
    if (!cue) return null;
    return this.playKey(this.resolveCueKey(cue, cueName, options), { ...cue, bus: cue.bus || (/^ui|abilityFail|phaseTitle|bossVoiceGlitch/.test(cueName) ? 'ui' : undefined), ...options, cooldownName: options.cooldownName || cueName });
  }
  resolveCueKey(cue, cueName = 'cue', options = {}) {
    if (cue.key) return cue.key;
    const keys = cue.keys || cue.keyList; if (!keys?.length) return null;
    if (Number.isInteger(options.index)) return keys[Math.max(0, Math.min(keys.length - 1, options.index))];
    if (cue.sequence) { const n = this.sequenceCounters.get(cueName) || 0; this.sequenceCounters.set(cueName, n + 1); return keys[n % keys.length]; }
    return keys[Math.floor(Math.random() * keys.length)];
  }
  playKey(key, options = {}) { return this.system.playKey(key, options); }
  startLoop(cueName, options = {}) {
    if (this.activeLoops.has(cueName)) return this.activeLoops.get(cueName);
    const sound = this.play(cueName, { ...options, loop: true, maxConcurrent: 1 });
    if (sound) { this.activeLoops.set(cueName, sound); sound.once?.('destroy', () => this.activeLoops.delete(cueName)); }
    return sound;
  }
  stopLoop(cueName, fadeMs = 0) {
    const sound = this.activeLoops.get(cueName); if (!sound) return;
    this.activeLoops.delete(cueName); this.system.fadeAndStop(sound, fadeMs);
  }
  playFrameCue(payload = {}) {
    if (!payload.sound) return;
    this.play(payload.sound, { ...payload, position: payload.position || (payload.sprite ? () => ({ x: payload.sprite.x, y: payload.sprite.y }) : null),
      cooldownName: `${payload.spriteKey || 'sprite'}:${payload.sequenceKey || 'sequence'}:${payload.sound}` });
  }
}
