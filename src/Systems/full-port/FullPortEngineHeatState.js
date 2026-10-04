/** Pure formal v3 heat state; no scene, energy, physics or real clock. */
const IDS = ['P', 'S1', 'S2', 'S3', 'S4'];
const EPS_MS = 1e-7;
const clamp = n => Math.max(0, Math.min(1, n));
const clone = value => JSON.parse(JSON.stringify(value));
const freeze = value => { Object.freeze(value); for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child); return value; };
export const ENGINE_HEAT_TUNING = freeze({
    warningMs: 2000, heatingMs: 20000, holdingMs: 4000, coolingMs: 40000,
    threshold: .65, maxRingSpeed: Math.PI * 4, ringExponent: 1.2, maxLedgers: 64,
    zones: {
        P: { slowdown: .90, damageRate: 50, intervalMs: 1500, bonus: .02 },
        S1: { slowdown: .60 },
        S2: { slowdown: .40, upwardAcceleration: 120, intervalMs: 3000, bonus: .01 },
        S3: { slowdown: .20, intervalMs: 5000, bonus: .005 },
        S4: { slowdown: .05 }
    }
});
// Recommended timed interpolation of approved *static* HTML keyframes.
// The times, S2 spatial ramp, and cooling interpolation are NOT user-approved curves.
export const ENGINE_HEAT_RECOMMENDED_CURVES = freeze({
    rise: [
        [0, [0, 0, 0, 0, 0]], [.05, [.05, 0, 0, 0, 0]],
        [.20, [.20, .22, 0, 0, 0]], [.45, [.45, .72, .25, 0, 0]],
        [.70, [.70, 1, .72, .30, 0]], [1, [1, 1, 1, .80, .55]]
    ],
    cool: {
        P: [[0, 1], [.5, .5], [1, 0]], S1: [[0, 1], [.5, .35], [1, 0]],
        S2: [[0, 1], [.5, .1], [.65, 0], [1, 0]],
        S3: [[0, .80], [.35, 0], [1, 0]], S4: [[0, .55], [.25, 0], [1, 0]]
    }
});
const linear = (points, at) => {
    if (at <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) if (at <= points[i][0]) {
        const a = points[i - 1], b = points[i];
        if (at === b[0]) return b[1]; // Preserve exact authored zero endpoints.
        return a[1] + (b[1] - a[1]) * (at - a[0]) / (b[0] - a[0]);
    }
    return points.at(-1)[1];
};
const validBox = box => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
const bodyCopy = body => {
    if (!body || !Number.isFinite(body.x) || !Number.isFinite(body.y)) throw new TypeError('body x/y must be finite');
    const width = body.width ?? 0, height = body.height ?? 0;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) throw new TypeError('body size must be finite and nonnegative');
    return {x: body.x, y: body.y, width, height, enable: body.enable !== false};
};
const inside = (b, r) => b.enable && (b.width || b.height
    ? b.x + b.width > r[0] && b.x < r[0] + r[2] && b.y + b.height > r[1] && b.y < r[1] + r[3]
    : b.x >= r[0] && b.x < r[0] + r[2] && b.y >= r[1] && b.y < r[1] + r[3]);
const sortedCuts = values => [...values].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1e-8);
const addRoot = (cuts, a, b, fa, fb, target = 0) => {
    if (fa === fb) return;
    const fraction = (target - fa) / (fb - fa);
    if (fraction > 1e-12 && fraction < 1 - 1e-12) cuts.push(a + (b - a) * fraction);
};

export default class FullPortEngineHeatState {
    constructor({version, zones = [], coolingMs = ENGINE_HEAT_TUNING.coolingMs} = {}) {
        if (!Number.isFinite(coolingMs) || coolingMs < 40000) throw new TypeError('coolingMs must be at least 40000 world ms');
        this.coolingMs = coolingMs;
        this.zones = IDS.map(id => zones.find(zone => zone?.id === id));
        this.enabled = version === 3 && zones.length === IDS.length && new Set(zones.map(zone => zone?.id)).size === IDS.length &&
            this.zones.every(zone => zone && Array.isArray(zone.boxes) && zone.boxes.length && zone.boxes.every(validBox)) &&
            this.zones.find(zone => zone.id === 'S2').boxes.length === 1;
        this.zones = this.enabled ? clone(this.zones) : [];
        this.worldMs = 0; this.startedAt = null; this.cycleId = 0; this.cycles = 0;
        this.startPressed = false; this.safetyPressed = false; this.ringAngle = 0;
        this.ledgers = new Map(); this.events = [];
    }
    get durationMs() { return 26000 + this.coolingMs; }
    get elapsedMs() { return this.startedAt === null ? 0 : this.worldMs - this.startedAt; }
    phaseAt(at) {
        // Completion is committed by update only after the real all-zero gate.
        if (this.startedAt === null || at < this.startedAt) return 'idle';
        const age = at - this.startedAt;
        return age < 2000 ? 'warning' : age < 22000 ? 'heating' : age < 26000 ? 'hot' : 'cooling';
    }
    get phase() { return this.phaseAt(this.worldMs); }
    get timer() { return this.elapsedMs / 1000; } // Legacy display-only seconds; update() uses ms.
    get temperature() { return this.zoneTemperature('P'); }
    get dangerous() { return this.temperature >= ENGINE_HEAT_TUNING.threshold; }
    get ringSpeed() { return ENGINE_HEAT_TUNING.maxRingSpeed * this.temperature ** ENGINE_HEAT_TUNING.ringExponent; }
    zonePhase(id, at = this.worldMs) {
        const phase = this.phaseAt(at), q = this.zoneTemperature(id, at);
        if (phase === 'warning') return 'warning';
        if (!q) return 'cold';
        if (phase === 'cooling') return 'cooling';
        return phase === 'hot' || this.zoneTemperature(id, at + 1) <= q ? 'hot' : 'heating';
    }
    emit(kind, fields, at = this.worldMs) { this.events.push({kind, cycleId: this.cycleId, worldMs: at, ...fields}); }
    drainEvents() { const events = this.events; this.events = []; return events.sort((a, b) => a.worldMs - b.worldMs); }
    press(kind, {controlId = kind} = {}) {
        let reason = !this.enabled ? 'v3-data-required' : !['start', 'safety'].includes(kind) ? 'invalid-control'
            : this.phase !== 'idle' || this.startedAt !== null ? 'busy'
            : kind === 'safety' && !this.startPressed ? 'start-required'
            : kind === 'start' && this.startPressed ? 'already-pressed' : null;
        const accepted = !reason;
        if (accepted && kind === 'start') this.startPressed = true;
        if (accepted && kind === 'safety') {
            this.safetyPressed = true; this.startedAt = this.worldMs; this.cycleId++;
            for (const ledger of this.ledgers.values()) { ledger.remainderMs = 0; ledger.zoneId = null; }
        }
        this.emit('engine-start-attempt', {controlId, control: kind, accepted, reason});
        if (accepted && kind === 'safety') this.emit('engine-heat-phase', {phase: 'warning'});
        return accepted;
    }
    zoneTemperature(id, at = this.worldMs) {
        if (!IDS.includes(id) || !this.enabled) return 0;
        const phase = this.phaseAt(at), age = this.startedAt === null ? 0 : at - this.startedAt;
        if (phase === 'idle' || phase === 'warning') return 0;
        if (phase === 'cooling') return clamp(linear(ENGINE_HEAT_RECOMMENDED_CURVES.cool[id], (age - 26000) / this.coolingMs));
        return clamp(linear(ENGINE_HEAT_RECOMMENDED_CURVES.rise.map(row => [row[0], row[1][IDS.indexOf(id)]]), clamp((age - 2000) / 20000)));
    }
    rawTemperature(zone, body, at) {
        const q = this.zoneTemperature(zone.id, at);
        if (zone.id !== 'S2' || !['heating', 'hot'].includes(this.phaseAt(at))) return q;
        // No inferred floor bands: continuous bottom-up ramp inside the supplied box.
        const r = zone.boxes[0], heightFraction = clamp((r[1] + r[3] - body.y - body.height / 2) / r[3]);
        return 2 * q - heightFraction;
    }
    sample(body, {atMs = this.worldMs, airborne = false, character = true} = {}) {
        if (!Number.isFinite(atMs)) throw new TypeError('sample time must be finite');
        const b = bodyCopy(body), phase = this.phaseAt(atMs);
        let winner = null;
        for (const zone of this.zones) {
            if (!zone.boxes.some(r => inside(b, r))) continue;
            const temperature = clamp(this.rawTemperature(zone, b, atMs)), rule = ENGINE_HEAT_TUNING.zones[zone.id];
            const slowdown = rule.slowdown * temperature;
            if (!winner || slowdown > winner.slowdown) winner = {zoneId: zone.id, temperature, slowdown, rule};
        }
        const q = winner?.temperature ?? 0, rule = winner?.rule ?? {}, hot = q >= ENGINE_HEAT_TUNING.threshold;
        return {
            inside: !!winner, active: q > 0, zoneId: winner?.zoneId ?? null, temperature: q, phase,
            slowdown: character ? winner?.slowdown ?? 0 : 0, speed: character ? 1 - (winner?.slowdown ?? 0) : 1,
            damageRate: hot ? rule.damageRate ?? 0 : 0,
            upwardAcceleration: character && airborne && q > 0 ? rule.upwardAcceleration ?? 0 : 0,
            drainIntervalMs: hot ? rule.intervalMs ?? 0 : 0, drainRateBonus: hot ? rule.bonus ?? 0 : 0
        };
    }
    ledger(id) {
        if (!this.ledgers.has(id)) this.ledgers.set(id, {id, zoneId: null, remainderMs: 0, totalBonus: 0});
        return this.ledgers.get(id);
    }
    forget(id) { return this.ledgers.delete(id); }
    exposure(id, sample, ms, at) {
        const ledger = this.ledger(id); ledger.zoneId = sample.zoneId;
        if (!sample.active || !sample.drainIntervalMs && !['S1', 'S4'].includes(sample.zoneId)) { ledger.remainderMs = 0; return; }
        if (!sample.drainIntervalMs) return; // Warm S1/S4 pause the *same* remainder.
        const interval = sample.drainIntervalMs;
        const settle = eventAt => {
            ledger.remainderMs = Math.max(0, ledger.remainderMs - interval);
            ledger.totalBonus += sample.drainRateBonus;
            this.emit('engine-boss-dissipation', {objectId: id, zoneId: sample.zoneId, intervalMs: interval,
                addedRate: sample.drainRateBonus, totalRate: ledger.totalBonus, remainderMs: ledger.remainderMs}, eventAt);
        };
        while (ledger.remainderMs + EPS_MS >= interval) settle(at); // Immediately on entering a shorter zone.
        let remaining = ms, cursor = at;
        while (remaining > 0) {
            const step = Math.min(remaining, interval - ledger.remainderMs);
            ledger.remainderMs += step; cursor += step; remaining = Math.max(0, remaining - step);
            if (ledger.remainderMs + EPS_MS >= interval) settle(cursor);
        }
    }
    temporalCuts(from, to) {
        const cuts = [from, to]; if (this.startedAt === null) return cuts;
        const relative = [0, 2000, 22000, 26000, this.durationMs,
            ...ENGINE_HEAT_RECOMMENDED_CURVES.rise.map(row => 2000 + row[0] * 20000),
            ...Object.values(ENGINE_HEAT_RECOMMENDED_CURVES.cool).flatMap(rows => rows.map(row => 26000 + row[0] * this.coolingMs))];
        for (const age of relative) { const at = this.startedAt + age; if (at > from && at < to) cuts.push(at); }
        return sortedCuts(cuts);
    }
    trackCuts(track, from, to) {
        let cuts = this.temporalCuts(from, to), at = time => this.bodyAt(track, (time - from) / (to - from));
        for (const zone of this.zones) for (const r of zone.boxes) {
            for (const [a, b, edges] of [
                [track.from.x, track.to.x, [r[0], r[0] + r[2]]],
                [track.from.x + track.from.width, track.to.x + track.to.width, [r[0], r[0] + r[2]]],
                [track.from.y, track.to.y, [r[1], r[1] + r[3]]],
                [track.from.y + track.from.height, track.to.y + track.to.height, [r[1], r[1] + r[3]]],
                [track.from.y + track.from.height / 2, track.to.y + track.to.height / 2, [r[1], r[1] + r[3]]]
            ]) for (const edge of edges) addRoot(cuts, from, to, a, b, edge);
        }
        cuts = sortedCuts(cuts);
        const heatCuts = [...cuts];
        for (let i = 1; i < cuts.length; i++) for (const zone of this.zones) {
            const a = cuts[i - 1], b = cuts[i];
            const qa = this.rawTemperature(zone, at(a), a), qb = this.rawTemperature(zone, at(b), b);
            for (const threshold of [0, ENGINE_HEAT_TUNING.threshold, 1]) addRoot(heatCuts, a, b, qa, qb, threshold);
        }
        cuts = sortedCuts(heatCuts);
        const winnerCuts = [...cuts];
        for (let i = 1; i < cuts.length; i++) {
            const a = cuts[i - 1], b = cuts[i], middle = at((a + b) / 2);
            const candidates = this.zones.filter(zone => zone.boxes.some(r => inside(middle, r)));
            for (let j = 0; j < candidates.length; j++) for (let k = j + 1; k < candidates.length; k++) {
                const strength = (zone, time) => clamp(this.rawTemperature(zone, at(time), time)) * ENGINE_HEAT_TUNING.zones[zone.id].slowdown;
                addRoot(winnerCuts, a, b, strength(candidates[j], a) - strength(candidates[k], a), strength(candidates[j], b) - strength(candidates[k], b));
            }
        }
        return sortedCuts(winnerCuts);
    }
    bodyAt(track, fraction) {
        const body = {enable: track.to.enable};
        for (const key of ['x', 'y', 'width', 'height']) body[key] = track.from[key] + (track.to[key] - track.from[key]) * fraction;
        return body;
    }
    update(worldDeltaMs, {tracks = [], paused = false} = {}) {
        if (!Number.isFinite(worldDeltaMs) || worldDeltaMs < 0) throw new TypeError('world delta must be finite and nonnegative');
        if (!Array.isArray(tracks)) throw new TypeError('tracks must be an array');
        const seen = new Set();
        const rows = tracks.map(track => {
            if (!track || typeof track.id !== 'string' || !track.id || seen.has(track.id)) throw new TypeError('track ids must be unique nonempty strings');
            seen.add(track.id); return {...track, from: bodyCopy(track.from ?? track.to), to: bodyCopy(track.to ?? track.from)};
        });
        if (new Set([...this.ledgers.keys(), ...seen]).size > ENGINE_HEAT_TUNING.maxLedgers) throw new RangeError('heat ledger capacity exceeded; forget removed objects');
        if (paused || !this.enabled) return this.drainEvents();
        const from = this.worldMs, to = from + worldDeltaMs;
        for (const track of rows) {
            if (!worldDeltaMs) { this.exposure(track.id, this.sample(track.to, {atMs: from}), 0, from); continue; }
            const cuts = this.trackCuts(track, from, to);
            for (let i = 1; i < cuts.length; i++) {
                const a = cuts[i - 1], b = cuts[i], middle = (a + b) / 2;
                this.exposure(track.id, this.sample(this.bodyAt(track, (middle - from) / worldDeltaMs), {atMs: middle}), b - a, a);
            }
            // Exact final position also resolves exits/threshold falls on this tick.
            this.exposure(track.id, this.sample(track.to, {atMs: to}), 0, to);
        }
        // Ring integration is exact on each piecewise-linear P temperature span.
        const cuts = this.temporalCuts(from, to), power = ENGINE_HEAT_TUNING.ringExponent;
        for (let i = 1; i < cuts.length; i++) {
            const a = cuts[i - 1], b = cuts[i], qa = this.zoneTemperature('P', a), qb = this.zoneTemperature('P', b);
            const integral = Math.abs(qb - qa) < 1e-12 ? qa ** power : (qb ** (power + 1) - qa ** (power + 1)) / ((qb - qa) * (power + 1));
            this.ringAngle = (this.ringAngle + ENGINE_HEAT_TUNING.maxRingSpeed * integral * (b - a) / 1000) % (Math.PI * 2);
        }
        if (this.startedAt !== null) {
            for (const [age, phase] of [[2000, 'heating'], [22000, 'hot'], [26000, 'cooling']]) {
                const at = this.startedAt + age; if (at > from && at <= to) this.emit('engine-heat-phase', {phase}, at);
            }
            const end = this.startedAt + this.durationMs;
            const coolingProgress = (to - this.startedAt - 26000) / this.coolingMs;
            if (end > from && end <= to && coolingProgress >= 1 && IDS.every(id => linear(ENGINE_HEAT_RECOMMENDED_CURVES.cool[id], coolingProgress) === 0)) {
                for (const ledger of this.ledgers.values()) { ledger.remainderMs = 0; ledger.zoneId = null; }
                this.emit('engine-heat-end', {reason: 'complete'}, end); this.emit('engine-heat-phase', {phase: 'idle'}, end);
                this.cycles++; this.startedAt = null; this.startPressed = false; this.safetyPressed = false;
            }
        }
        this.worldMs = to; return this.drainEvents();
    }
    snapshot() {
        return {enabled: this.enabled, worldMs: this.worldMs, cycleId: this.cycleId, cycles: this.cycles,
            phase: this.phase, elapsedMs: this.elapsedMs, remainingMs: this.startedAt === null ? 0 : Math.max(0, this.durationMs - this.elapsedMs),
            startPressed: this.startPressed, safetyPressed: this.safetyPressed, temperature: this.temperature,
            ringAngle: this.ringAngle, ringSpeed: this.ringSpeed,
            zones: this.zones.map(zone => ({...clone(zone), temperature: this.zoneTemperature(zone.id), phase: this.zonePhase(zone.id),
                ...(zone.id === 'S2' && ['heating', 'hot'].includes(this.phase) ? {frontY: zone.boxes[0][1] + zone.boxes[0][3] * (1 - clamp(2 * this.zoneTemperature('S2')))} : {})})),
            ledgers: [...this.ledgers.values()].sort((a, b) => a.id.localeCompare(b.id)).map(row => ({...row}))};
    }
}
