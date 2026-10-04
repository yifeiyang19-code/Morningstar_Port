/**
 * Preparation for the 2026-10-04 shaft-column delivery; not connected to a scene.
 *
 * Every pivot/join is an explicitly delivered SOURCE-pixel point, measured
 * from its frame's top-left. Head pivot registers at (column.x, frontY);
 * root pivot registers at (column.x, bottomY), the event's starting slab top.
 * Only the newly authorized body may stretch vertically. One texture period
 * spans the FINAL body height; the real front and camera only reveal/crop it.
 * Pass authoritative world-clock milliseconds, unchanged while M is paused.
 */
export const SHAFT_JET_COLUMN_SCALE = 25 / 12;
const mod = (value, period) => ((value % period) + period) % period;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const number = (value, label) => {
  if (!finite(value)) throw new TypeError('ShaftJetColumnGeometry: finite ' + label + ' required');
  return value;
};
const dimension = (value, label) => {
  if (!Number.isInteger(value) || value <= 0) throw new TypeError('ShaftJetColumnGeometry: positive integer ' + label + ' required');
  return value;
};
const point = (value, width, height, label) => {
  if (!value || !finite(value.x) || !finite(value.y) || value.x < 0 || value.x > width || value.y < 0 || value.y > height)
    throw new TypeError('ShaftJetColumnGeometry: explicit in-frame ' + label + ' required');
  return { x: value.x, y: value.y };
};
function nativePart(part, label) {
  if (!part || part.stretch !== 'none') throw new TypeError('ShaftJetColumnGeometry: ' + label + ' must remain native');
  const frameWidth = dimension(part.frameWidth, label + '.frameWidth');
  const frameHeight = dimension(part.frameHeight, label + '.frameHeight');
  return { frameWidth, frameHeight, stretch: 'none',
    pivot: point(part.pivot, frameWidth, frameHeight, label + '.pivot'),
    join: point(part.join, frameWidth, frameHeight, label + '.join') };
}

/**
 * Minimal adapter contract, supplied separately from the historical manifest:
 * { authorizedForCoreIntegration: true,
 *   body: { id, frameWidth, frameHeight, stretch: 'vertical-column',
 *           scroll: { unit: 'cycles-per-second' | 'source-px-per-second', speed } },
 *   head: { frameWidth, frameHeight, stretch: 'none', pivot: {x,y}, join: {x,y} },
 *   root: { frameWidth, frameHeight, stretch: 'none', pivot: {x,y}, join: {x,y} } }
 *
 * This checks declared permission; the caller must also verify that declaration
 * belongs to the approved new delivery. Existing stretch:none assets never pass.
 * Returns a detached normalized object and never changes delivered data.
 */
export function validateShaftJetColumnContract(input) {
  if (!input || input.authorizedForCoreIntegration !== true)
    throw new TypeError('ShaftJetColumnGeometry: explicit core-integration authorization required');
  const body = input.body;
  if (!body || body.stretch !== 'vertical-column')
    throw new TypeError('ShaftJetColumnGeometry: explicitly authorized vertical-column body required');
  if (typeof body.id !== 'string' || !/^[a-z0-9][a-z0-9.-]*$/.test(body.id))
    throw new TypeError('ShaftJetColumnGeometry: explicit body.id required');
  const frameWidth = dimension(body.frameWidth, 'body.frameWidth');
  const frameHeight = dimension(body.frameHeight, 'body.frameHeight');
  if (!body.scroll || !['cycles-per-second', 'source-px-per-second'].includes(body.scroll.unit))
    throw new TypeError('ShaftJetColumnGeometry: explicit scroll unit required');
  const speed = number(body.scroll.speed, 'body.scroll.speed');
  const head = nativePart(input.head, 'head'), root = nativePart(input.root, 'root');
  if (Math.abs((head.join.x - head.pivot.x) - (root.join.x - root.pivot.x)) > 1e-9)
    throw new TypeError('ShaftJetColumnGeometry: head/root joins must share a vertical centerline');
  return { authorizedForCoreIntegration: true,
    body: { id: body.id, frameWidth, frameHeight, stretch: 'vertical-column', scroll: { unit: body.scroll.unit, speed } },
    head, root };
}

function nativePlacement(part, x, y) {
  const scale = SHAFT_JET_COLUMN_SCALE;
  return { x, y, scaleX: scale, scaleY: scale, pivot: { ...part.pivot },
    join: { x: x + (part.join.x - part.pivot.x) * scale, y: y + (part.join.y - part.pivot.y) * scale } };
}
function clipBounds(body, revealTop, viewport) {
  let left = body.left, right = body.right, top = Math.max(body.top, revealTop), bottom = body.bottom;
  if (viewport !== undefined && viewport !== null) {
    for (const key of ['left', 'right', 'top', 'bottom']) number(viewport[key], 'viewport.' + key);
    if (viewport.left > viewport.right || viewport.top > viewport.bottom)
      throw new TypeError('ShaftJetColumnGeometry: ordered viewport bounds required');
    left = Math.max(left, viewport.left); right = Math.min(right, viewport.right);
    top = Math.max(top, viewport.top); bottom = Math.min(bottom, viewport.bottom);
  }
  if (body.height <= 0 || right <= left || bottom <= top) return null;
  return { left, right, top, bottom, width: right - left, height: bottom - top,
    // These fractions refer to the full final rectangle, never to the crop.
    uStart: (left - body.left) / body.width, uEnd: (right - body.left) / body.width,
    vStart: (top - body.top) / body.height, vEnd: (bottom - body.top) / body.height };
}

/**
 * column contains finite x/topY/bottomY/frontY. World Y points down.
 * A too-short/zero-height column has no body; native root/head remain registered.
 * No guessed front, floor search, duration, damage, collision or display objects.
 */
export function shaftJetColumnLayout(column, input, viewport) {
  const contract = validateShaftJetColumnContract(input);
  if (!column) throw new TypeError('ShaftJetColumnGeometry: column required');
  for (const key of ['x', 'topY', 'bottomY', 'frontY']) number(column[key], 'column.' + key);
  if (column.topY > column.bottomY) throw new TypeError('ShaftJetColumnGeometry: topY must not exceed bottomY');
  const frontY = Math.max(column.topY, Math.min(column.bottomY, column.frontY));
  const head = nativePlacement(contract.head, column.x, frontY);
  const targetHead = nativePlacement(contract.head, column.x, column.topY);
  const root = nativePlacement(contract.root, column.x, column.bottomY);
  const width = contract.body.frameWidth * SHAFT_JET_COLUMN_SCALE;
  const height = Math.max(0, root.join.y - targetHead.join.y), x = root.join.x;
  const body = { id: contract.body.id, x, top: targetHead.join.y,
    bottom: targetHead.join.y + height, left: x - width / 2, right: x + width / 2,
    width, height, frameWidth: contract.body.frameWidth, frameHeight: contract.body.frameHeight,
    scaleX: SHAFT_JET_COLUMN_SCALE, scaleY: height / contract.body.frameHeight,
    stretch: 'vertical-column' };
  return { frontY, head, root, targetHead, body, visible: clipBounds(body, head.join.y, viewport) };
}

/** Normalized positive phase samples explicit world times, including negative cycles. */
export function shaftJetColumnScrollPhase(input, worldMs, releasedWorldMs) {
  const { body } = validateShaftJetColumnContract(input);
  number(worldMs, 'worldMs'); number(releasedWorldMs, 'releasedWorldMs');
  const cyclesPerSecond = body.scroll.unit === 'cycles-per-second'
    ? body.scroll.speed : body.scroll.speed / body.frameHeight;
  return mod((worldMs - releasedWorldMs) * cyclesPerSecond / 1000, 1);
}

/**
 * A fixed world Y keeps the same UV during reveal and camera movement.
 * unwrappedV permits a renderer to wrap a cropped interval crossing the seam.
 * sourceY is continuous source-pixel space; use nearest sampling when rendering.
 */
export function shaftJetColumnUV(layout, input, worldY, worldMs, releasedWorldMs) {
  const { body: source } = validateShaftJetColumnContract(input);
  number(worldY, 'worldY');
  if (!layout?.body) throw new TypeError('ShaftJetColumnGeometry: full layout required');
  const body = layout.body;
  for (const key of ['top', 'height', 'frameHeight']) number(body[key], 'layout.body.' + key);
  if (body.height < 0 || body.frameHeight !== source.frameHeight || body.id !== source.id)
    throw new TypeError('ShaftJetColumnGeometry: layout must belong to the delivered body');
  const phase = shaftJetColumnScrollPhase(input, worldMs, releasedWorldMs);
  if (body.height === 0) return null;
  const normalizedY = (worldY - body.top) / body.height, unwrappedV = normalizedY + phase;
  const v = mod(unwrappedV, 1);
  return { normalizedY, phase, unwrappedV, v, sourceY: v * source.frameHeight };
}
