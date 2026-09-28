/** Pure player health accounting for the full-port encounter.
 * Collision, Parry, Dash/elevator immunity and DOT's 250 ms cadence belong to
 * the caller. Do not call take for those immune hits. `now` is scene time in ms.
 */
export default class FullPortDamage {
    constructor() {
        this.maxHp = 2000;
        this.hp = this.maxHp;
        this.invulnerableUntil = -Infinity;
        this.casts = new Map();
    }

    take({ amount, castId, cap = 600, dot = false }, now) {
        if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(now)) {
            throw new TypeError('Damage amount and scene time must be finite; damage must be nonnegative');
        }
        if (!Number.isFinite(cap) || cap < 0) throw new TypeError('Cast cap must be finite and nonnegative');
        if (this.hp <= 0 || amount === 0 || (!dot && now < this.invulnerableUntil)) return 0;
        let cast;
        if (castId !== undefined && castId !== null) {
            cast = this.casts.get(castId);
            if (!cast) {
                // Never evict a live cast: delayed projectiles still share its cap.
                // Caller must clearCast once every projectile and hazard has expired.
                if (this.casts.size >= 1024) throw new Error('Active cast limit reached: clear finished casts');
                cast = { total: 0, cap: Math.min(600, cap) };
                this.casts.set(castId, cast);
            }
            cast.cap = Math.min(cast.cap, cap);
        }
        const applied = Math.min(this.hp, amount, cast ? Math.max(0, cast.cap - cast.total) : Infinity);
        this.hp -= applied;
        if (cast) cast.total += applied;
        if (!dot && applied >= 150) this.invulnerableUntil = now + 600;
        return applied;
    }

    update(deltaMs) {
        if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new TypeError('Delta must be finite and nonnegative');
        if (this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + deltaMs / 1000);
    }

    clearCast(castId) {
        this.casts.delete(castId);
    }
}
