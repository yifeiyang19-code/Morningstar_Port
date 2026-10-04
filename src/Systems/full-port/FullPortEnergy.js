/** Pure encounter clock. Energy is normalized to max=1; all times are ms.
 * The caller pauses by not ticking (map, inspection, defeat, scene shutdown).
 * Engine exposure cadence and collision deduplication belong to the caller.
 */
export default class FullPortEnergy {
    constructor({ primaryMs = 720000 } = {}) {
        if (!Number.isFinite(primaryMs) || primaryMs <= 0) throw new TypeError('primaryMs must be positive and finite');
        this.primaryMs = primaryMs;
        this.max = 1;
        this.remaining = this.max;
        this.environmentHits = 0;
        this.heatDrainBonus = 0;
        this.turretHits = 0;
        this.phase = 'primary';
        this.phaseElapsed = 0;
        this.elapsed = 0;
        this.transitionMs = 3000;
        this.berserkMs = 60000;
        this.scanMs = 7000;
        this.retreatMs = 8000;
        this.events = [];
    }

    get drainMultiplier() { return 1 + this.environmentHits * 0.025 + this.heatDrainBonus; }
    get drainPerMs() { return this.max / this.primaryMs * this.drainMultiplier; }
    get primaryRemainingMs() { return this.remaining / this.drainPerMs; }
    get emergencyRemaining() {
        if (this.phase === 'primary' || this.phase === 'transition') return this.berserkMs;
        return this.phase === 'berserk' ? Math.max(0, this.berserkMs - this.phaseElapsed) : 0;
    }
    get canAttack() { return this.phase === 'primary' || this.phase === 'berserk'; }
    get routeInteractionsLocked() { return this.phase === 'berserk'; }

    environmentHit() {
        if (this.phase !== 'primary') return false;
        this.environmentHits++;
        return true;
    }

    // Confirmed P/S2/S3 heat bonuses add against the original primary rate.
    // They are not environment hits, instant damage, interrupts or learning.
    addHeatDrainBonus(amount) {
        if (!Number.isFinite(amount) || amount <= 0) throw new TypeError('heat rate bonus must be positive and finite');
        if (this.phase !== 'primary') return false;
        this.heatDrainBonus += amount;
        return true;
    }

    turretHit(multiplier = 1) {
        if (!Number.isFinite(multiplier) || multiplier <= 0) throw new TypeError('turret multiplier must be positive and finite');
        if (this.phase !== 'primary') return 0;
        this.turretHits++;
        const removed = Math.min(this.remaining, this.max * 0.0003 * multiplier);
        this.remaining = Math.max(0, this.remaining - removed);
        if (this.remaining === 0) this.enter('transition', 'turret');
        return removed;
    }

    consumePrimaryFraction(fraction, reason = 'environment') {
        if (!Number.isFinite(fraction) || fraction <= 0 || fraction > 1) throw new TypeError('primary fraction must be in (0, 1]');
        if (this.phase !== 'primary') return 0;
        const removed = Math.min(this.remaining, this.max * fraction);
        this.remaining = Math.max(0, this.remaining - removed);
        if (this.remaining === 0) this.enter('transition', reason);
        return removed;
    }

    enter(phase, reason = 'elapsed') {
        const from = this.phase;
        this.phase = phase;
        this.phaseElapsed = 0;
        this.events.push({ from, to: phase, reason, elapsed: this.elapsed });
    }

    /** Returns and consumes transitions, including any queued by turretHit(). */
    drainEvents() { return this.events.splice(0); }

    /** Consume all elapsed time, carrying overshoot across phase boundaries. */
    update(ms) {
        if (!Number.isFinite(ms) || ms < 0) throw new TypeError('Energy delta must be finite and nonnegative');
        let left = ms;
        while (left > 0 && this.phase !== 'victory') {
            const phase = this.phase;
            const untilEnd = phase === 'primary' ? this.primaryRemainingMs
                : this[`${phase}Ms`] - this.phaseElapsed;
            const spent = Math.min(left, Math.max(0, untilEnd));
            this.elapsed += spent;
            this.phaseElapsed += spent;
            left -= spent;
            if (phase === 'primary') this.remaining = Math.max(0, this.remaining - spent * this.drainPerMs);
            // A tiny tolerance only compensates accumulated fractional frame error.
            if (untilEnd - spent <= 1e-7) {
                if (phase === 'primary') this.remaining = 0;
                const next = { primary: 'transition', transition: 'berserk', berserk: 'scan', scan: 'retreat', retreat: 'victory' }[phase];
                this.enter(next);
            }
        }
        return this.drainEvents();
    }
}
