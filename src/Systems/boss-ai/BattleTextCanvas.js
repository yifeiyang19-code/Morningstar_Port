const installed = new WeakMap();
const FLOWS = ['boss', 'assist'];
const COLORS = Object.freeze({boss: '#e4c9ef', assist: '#b9eeed'});
const BACKGROUNDS = Object.freeze({boss: 'rgba(28,19,35,0.93)', assist: 'rgba(16,34,37,0.93)'});

/** Canvas-space boxes: the middle 40% and upper play area stay clear. */
export function battleTextCanvasLayout(width, height) {
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) throw new TypeError('Battle text canvas requires positive canvas dimensions.');
  const fontSize = Math.max(12, Math.min(20, width / 96));
  const panelWidth = Math.floor(width * 0.28);
  const paddingX = Math.ceil(fontSize * 0.85), paddingY = Math.ceil(fontSize * 0.65);
  return {width, height, fontSize, panelWidth, paddingX, paddingY, wrapWidth: Math.max(1, panelWidth - paddingX * 2),
    boss: {x: Math.round(width * 0.02), y: Math.round(height * 0.92)},
    assist: {x: Math.round(width * 0.98), y: Math.round(height * 0.92)}};
}

/**
 * Render the existing queue in the real game canvas so native captures include text.
 * This renderer never ticks the queue, chooses lines, or owns a second subtitle clock.
 */
export function installBattleTextCanvas(scene, options = {}) {
  if (installed.has(scene)) return installed.get(scene);
  if (!scene?.add?.container || !scene?.add?.text || !scene?.cameras?.add) throw new TypeError('Battle text canvas requires a ready Phaser scene.');
  const events = options.events ?? scene.events, lifecycle = scene.events;
  const dimensions = () => ({width: scene.scale?.width ?? scene.game?.canvas?.width ?? scene.cameras.main.width,
    height: scene.scale?.height ?? scene.game?.canvas?.height ?? scene.cameras.main.height});
  let size = dimensions(), layout = battleTextCanvasLayout(size.width, size.height);
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(9200);
  const camera = scene.cameras.add(0, 0, size.width, size.height, false, 'boss-ai-battle-text');
  camera.setBackgroundColor('rgba(0,0,0,0)').setZoom(1).setScroll(0, 0);
  camera.inputEnabled = false;
  camera.roundPixels = true;
  const cameraId = camera.id;
  const panes = {}, active = {boss: null, assist: null}, bound = [];
  const routed = new WeakSet(), contributed = new Set();
  let destroyed = false;
  for (const flow of FLOWS) {
    const boss = flow === 'boss';
    const text = scene.add.text(0, 0, '', {fontFamily: boss ? 'Consolas, Microsoft YaHei, monospace' : 'Microsoft YaHei, sans-serif',
      fontSize: layout.fontSize + 'px', fontStyle: boss ? 'bold' : 'normal', color: COLORS[flow], backgroundColor: BACKGROUNDS[flow],
      lineSpacing: Math.round(layout.fontSize * 0.4), wordWrap: {width: layout.wrapWidth, useAdvancedWrap: true},
      padding: {x: layout.paddingX, y: layout.paddingY}});
    text.setOrigin(boss ? 0 : 1, 1).setScrollFactor(0).setVisible(false);
    root.add(text);
    panes[flow] = text;
  }
  const queueSnapshot = () => {
    const queue = options.queue ?? scene.battleText?.queue;
    return queue?.snapshot?.() ?? (queue?.active ? queue : null);
  };
  const apply = item => {
    if (destroyed || !item || !FLOWS.includes(item.flow) || typeof item.text !== 'string') return;
    active[item.flow] = {...item};
    // Phaser Text treats strings literally; no HTML or generated screenshot is used.
    panes[item.flow].setText(item.text).setVisible(true);
  };
  const hide = item => {
    if (destroyed || !item || !FLOWS.includes(item.flow)) return;
    const previous = active[item.flow];
    if (previous && item.id && previous.id !== item.id) return;
    if (previous && Number.isFinite(item.shownAt) && previous.shownAt !== item.shownAt) return;
    active[item.flow] = null;
    panes[item.flow].setText('').setVisible(false);
  };
  const clear = () => {
    for (const flow of FLOWS) {
      active[flow] = null;
      panes[flow].setText('').setVisible(false);
    }
  };
  const routeExternal = object => {
    if (!object || object === root || object.parentContainer === root) return;
    // Groups may gain members after installation. Layers are filtered as display objects.
    if (object.isParent && object.getChildren) {
      for (const child of object.getChildren()) routeExternal(child);
      return;
    }
    if (routed.has(object)) return;
    routed.add(object);
    if (!(object.cameraFilter & cameraId)) contributed.add(object);
    camera.ignore(object);
  };
  const routeCameras = () => {
    if (destroyed) return;
    for (const other of scene.cameras.cameras ?? [scene.cameras.main, scene.uiCamera]) if (other && other !== camera) other.ignore(root);
    for (const object of scene.children?.list ?? []) routeExternal(object);
  };
  const position = () => {
    size = dimensions();
    if (layout.width !== size.width || layout.height !== size.height) {
      layout = battleTextCanvasLayout(size.width, size.height);
      camera.setViewport(0, 0, size.width, size.height);
    }
    for (const flow of FLOWS) {
      const text = panes[flow], point = layout[flow];
      text.setPosition(point.x, point.y);
      // Fixed width and wrapping use canvas units, never the world camera zoom.
      if (text.__battleTextLayoutWidth !== layout.width) {
        text.setStyle({fontSize: layout.fontSize + 'px', lineSpacing: Math.round(layout.fontSize * 0.4),
          wordWrap: {width: layout.wrapWidth, useAdvancedWrap: true}, padding: {x: layout.paddingX, y: layout.paddingY}});
        text.setFixedSize(layout.panelWidth, 0);
        text.__battleTextLayoutWidth = layout.width;
      }
    }
  };
  const bind = (emitter, type, fn) => {
    if (!emitter?.on) return;
    emitter.on(type, fn);
    bound.push([emitter, type, fn]);
  };
  const api = {
    root, camera, panes,
    update() {
      if (destroyed) return api.snapshot();
      const state = queueSnapshot();
      if (state?.active) for (const flow of FLOWS) {
        const item = state.active[flow];
        if (!item) { if (active[flow]) hide({flow}); }
        else if (!active[flow] || active[flow].id !== item.id || active[flow].text !== item.text || active[flow].shownAt !== item.shownAt) apply({...item, flow});
      }
      position();
      const hidden = options.isHidden ? !!options.isHidden() : !!(scene.inspection || scene.overviewOpen || scene.exporting);
      root.setVisible(!hidden);
      routeCameras();
      return api.snapshot();
    },
    reset: clear,
    snapshot() {
      return {destroyed, visible: root.visible, cameraId, canvas: {width: layout.width, height: layout.height},
        panes: Object.fromEntries(FLOWS.map(flow => [flow, {visible: panes[flow].visible, text: panes[flow].text,
          id: active[flow]?.id ?? null, x: panes[flow].x, y: panes[flow].y, width: layout.panelWidth}]))};
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const [emitter, type, fn] of bound) emitter.off?.(type, fn);
      bound.length = 0;
      // CameraManager.remove does not clear object cameraFilter bits. Clear only ours.
      for (const object of contributed) if (typeof object.cameraFilter === 'number') object.cameraFilter &= ~cameraId;
      contributed.clear();
      root.destroy();
      if (scene.cameras.cameras?.includes(camera)) scene.cameras.remove(camera, true);
      if (installed.get(scene) === api) installed.delete(scene);
    }
  };
  installed.set(scene, api);
  bind(events, 'battle-text-shown', apply);
  bind(events, 'battle-text-hidden', hide);
  bind(events, 'battle-retry', clear);
  bind(events, 'boss-ai-reset', clear);
  if (options.autoUpdate !== false) bind(lifecycle, 'postupdate', () => api.update());
  bind(lifecycle, 'shutdown', api.destroy);
  bind(lifecycle, 'destroy', api.destroy);
  api.update();
  return api;
}
