/** Right-tower recommendations accepted for implementation on 2026-10-01.
 * Geometry and EMP target effects belong to the runtime, not this pure model.
 */
export const TOWER_TUNING = Object.freeze({
    chargeIntervalMs: 12000, // Recommended interval.
    chargeBatchSize: 2,
    chargeDurationMs: 4000, // Recommended time to fill.
    chargeHoldMs: 3000, // Recommended pickup window once full.
    chargeDecayMs: 800, // Recommended fast discharge, also after a pickup.
    capacity: 6,
    windupMs: 500,
    chargeCooldownMs: 60000, // Recommended charging freeze after EMP.
    speedMin: 60, // Recommended world units/s.
    speedMax: 220,
    jumpHeightMultiplier: 2.40, // 2026-10-03 target: boosted first jump + ordinary second clears 800.
    jumpVelocityMultiplier: Math.sqrt(2.40),
    initialDirectionClearanceFraction: 0.25, // Prefer alternating starts with a usable runway.
    dropThroughMs: 900, // Match the existing S drop-through window.
    footTolerance: 8, // World-unit tolerance for actual platform contact.
    waveCount: 3, // Recommended full-map EMP values.
    waveSpeed: 2800,
    waveIntervalMs: 300,
    bossStunMs: 4000,
    bossBerserkStunMs: 2000,
    minimapInterferenceMs: 8000,
    screenInterferenceMs: 1500,
    consolePowerOffMs: 10000,
    origin: Object.freeze({ x: 30912, y: 128 }), // Map-owned final point pending.
});

const EPSILON = 1e-7;

/** All durations use world milliseconds. The caller pauses with advance(0),
 * or by not advancing. emit(name, payload, eventWorldMs) has no UI clock;
 * the scene adapter supplies uiMs and translates the model's clock origin.
 */
export default class TowerChargeState {
    constructor(platformIds, { emit = () => {}, tuning = {} } = {}) {
        if (!Array.isArray(platformIds) || new Set(platformIds).size !== platformIds.length)
            throw new TypeError('platformIds must be an array of unique IDs');
        if (typeof emit !== 'function') throw new TypeError('emit must be a function');
        this.tuning = { ...TOWER_TUNING, ...tuning,
            origin: { ...TOWER_TUNING.origin, ...tuning.origin } };
        // Height and launch speed must stay consistent when tuning the boost.
        this.tuning.jumpVelocityMultiplier = Math.sqrt(this.tuning.jumpHeightMultiplier);
        for (const key of ['chargeIntervalMs', 'chargeDurationMs', 'chargeHoldMs', 'chargeDecayMs', 'capacity', 'chargeBatchSize',
            'windupMs', 'chargeCooldownMs', 'speedMin', 'speedMax', 'jumpHeightMultiplier']) {
            if (!Number.isFinite(this.tuning[key]) || this.tuning[key] <= 0)
                throw new TypeError(`${key} must be positive and finite`);
        }
        for (const key of ['capacity', 'chargeBatchSize']) {
            if (!Number.isInteger(this.tuning[key])) throw new TypeError(`${key} must be an integer`);
        }
        if (this.tuning.speedMax < this.tuning.speedMin)
            throw new TypeError('speedMax must be at least speedMin');
        this.emit = emit;
        this.clock = 0;
        this.cycleId = 1;
        this.progress = 0;
        this.readyAt = null;
        this.cooldownUntil = 0;
        this.nextChargeAt = this.tuning.chargeIntervalMs;
        this.cursor = 0;
        this.platforms = new Map(platformIds.map(id => [id, {
            id, state: 'uncharged', charge: 0, chargeElapsed: 0,
            chargedElapsed: 0, decayElapsed: 0, chargeSerial: 0,
            contributed: false, boostAvailable: false,
        }]));
    }

    get speed() {
        const t = this.tuning;
        return t.speedMin + (t.speedMax - t.speedMin) * this.progress / t.capacity;
    }

    platformEvent(platform, from) {
        this.emit('tower-platform-state', {
            cycleId: this.cycleId, platformId: platform.id, from, to: platform.state,
            charge: platform.charge, contributed: platform.contributed,
            boostAvailable: platform.boostAvailable,
        }, this.clock);
    }

    progressEvent(previous) {
        this.emit('tower-emp-progress', {
            cycleId: this.cycleId, previous, progress: this.progress,
            capacity: this.tuning.capacity, speed: this.speed,
        }, this.clock);
    }

    /** Consume this full charge once. The caller stores the player's single
     * jump pickup; this platform no longer grants jumps during its discharge.
     */
    touch(platformId) {
        const platform = this.platforms.get(platformId);
        if (!platform || platform.state !== 'charged' || platform.contributed
            || this.progress >= this.tuning.capacity) return false;
        platform.contributed = true;
        platform.boostAvailable = false;
        platform.state = 'decaying';
        platform.decayElapsed = 0;
        const previous = this.progress++;
        this.platformEvent(platform, 'charged');
        this.progressEvent(previous);
        if (this.progress === this.tuning.capacity) {
            this.readyAt = this.clock + this.tuning.windupMs;
            this.emit('tower-emp-windup', {
                castId: `tower-emp-${this.cycleId}`, ...this.tuning.origin,
                warningMs: this.tuning.windupMs, waveCount: this.tuning.waveCount,
            }, this.clock);
        }
        return true;
    }

    startBatch() {
        const platforms = [...this.platforms.values()];
        if (!platforms.length) return;
        let selected = 0;
        let lastIndex = this.cursor;
        for (let scanned = 0; scanned < platforms.length; scanned++) {
            const index = (this.cursor + scanned) % platforms.length;
            const platform = platforms[index];
            if (platform.state !== 'uncharged') continue;
            platform.state = 'charging';
            platform.chargeElapsed = 0;
            platform.chargedElapsed = 0;
            platform.decayElapsed = 0;
            platform.charge = 0;
            platform.contributed = false;
            platform.boostAvailable = false;
            this.platformEvent(platform, 'uncharged');
            selected++;
            lastIndex = index;
            if (selected === this.tuning.chargeBatchSize) {
                this.cursor = (index + 1) % platforms.length;
                return;
            }
        }
        // A short final batch rotates rather than favouring its first member.
        if (selected) this.cursor = (lastIndex + 1) % platforms.length;
    }

    fire() {
        const castId = `tower-emp-${this.cycleId}`;
        const previous = this.progress;
        const changed = [];
        this.cycleId++;
        this.progress = 0;
        this.readyAt = null;
        this.cooldownUntil = this.clock + this.tuning.chargeCooldownMs;
        this.nextChargeAt += this.tuning.chargeCooldownMs;
        for (const platform of this.platforms.values()) {
            if (platform.state !== 'charged' && platform.state !== 'decaying') continue;
            const from = platform.state;
            this.clear(platform);
            changed.push({ platform, from });
        }
        // Subscribers see an already-reset tower when the wave is launched.
        this.emit('tower-emp-fired', {
            castId, ...this.tuning.origin, waveCount: this.tuning.waveCount,
            waveSpeed: this.tuning.waveSpeed, waveIntervalMs: this.tuning.waveIntervalMs,
        }, this.clock);
        for (const { platform, from } of changed) this.platformEvent(platform, from);
        this.progressEvent(previous);
    }

    clear(platform) {
        platform.state = 'uncharged';
        platform.charge = 0;
        platform.chargeElapsed = 0;
        platform.chargedElapsed = 0;
        platform.decayElapsed = 0;
        platform.contributed = false;
        platform.boostAvailable = false;
    }

    /** Process exact scheduled boundaries, including large-delta overshoot.
     * A cooldown freezes charging, full-charge and discharge ages, as well as
     * time until the next selection. No real-time reads belong in this model.
     */
    advance(worldMs) {
        if (!Number.isFinite(worldMs) || worldMs < 0)
            throw new TypeError('Tower delta must be finite and nonnegative');
        const target = this.clock + worldMs;
        while (this.clock < target) {
            if (this.clock < this.cooldownUntil) {
                this.clock = Math.min(target, this.cooldownUntil);
                continue;
            }
            let next = Math.min(target, this.nextChargeAt, this.readyAt ?? Infinity);
            for (const platform of this.platforms.values()) {
                if (platform.state === 'charging')
                    next = Math.min(next, this.clock + this.tuning.chargeDurationMs - platform.chargeElapsed);
                else if (platform.state === 'charged')
                    next = Math.min(next, this.clock + this.tuning.chargeHoldMs - platform.chargedElapsed);
                else if (platform.state === 'decaying')
                    next = Math.min(next, this.clock + this.tuning.chargeDecayMs - platform.decayElapsed);
            }
            const spent = Math.max(0, next - this.clock);
            this.clock = next;
            for (const platform of this.platforms.values()) {
                if (platform.state === 'charging') {
                    platform.chargeElapsed = Math.min(this.tuning.chargeDurationMs, platform.chargeElapsed + spent);
                    platform.charge = platform.chargeElapsed / this.tuning.chargeDurationMs;
                    if (this.tuning.chargeDurationMs - platform.chargeElapsed <= EPSILON) {
                        platform.chargeElapsed = this.tuning.chargeDurationMs;
                        platform.charge = 1;
                        platform.state = 'charged';
                        platform.chargedElapsed = 0;
                        platform.chargeSerial++;
                        platform.boostAvailable = true;
                        this.platformEvent(platform, 'charging');
                    }
                } else if (platform.state === 'charged') {
                    platform.chargedElapsed = Math.min(this.tuning.chargeHoldMs, platform.chargedElapsed + spent);
                    if (this.tuning.chargeHoldMs - platform.chargedElapsed <= EPSILON) {
                        platform.state = 'decaying';
                        platform.decayElapsed = 0;
                        platform.boostAvailable = false;
                        this.platformEvent(platform, 'charged');
                    }
                } else if (platform.state === 'decaying') {
                    platform.decayElapsed = Math.min(this.tuning.chargeDecayMs, platform.decayElapsed + spent);
                    platform.charge = 1 - platform.decayElapsed / this.tuning.chargeDecayMs;
                    if (this.tuning.chargeDecayMs - platform.decayElapsed <= EPSILON) {
                        this.clear(platform);
                        this.platformEvent(platform, 'decaying');
                    }
                }
            }
            if (this.readyAt !== null && this.clock + EPSILON >= this.readyAt) this.fire();
            if (this.clock >= this.cooldownUntil && this.clock + EPSILON >= this.nextChargeAt) {
                this.nextChargeAt += this.tuning.chargeIntervalMs;
                this.startBatch();
            }
        }
        return this;
    }
}
