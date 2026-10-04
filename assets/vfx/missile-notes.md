# Missile VFX — fan revision, awaiting visual acceptance

API: `scene.vfx.play(name, params)`; names: `missile.charge`, `missile.launch`, `missile.flight`, `missile.impact`, `missile.cancel`.

The FullPortArsenal hooks only forward cast identity, visual pose and projectile position; collision, steering, damage and terrain destruction remain in the skill code. Main was synchronized on 2026-09-29, including its 25/6 Boss size. Effects target the confirmed 400-world-unit Boss, with a measured 645.8-world-unit peak explosion silhouette.

## Sources
| Output | Classification | Source |
| --- | --- | --- |
| explosion, core, charge, muzzle | 改造 | Existing `assets/images/effects/Explosion_0..9.png`; fixed crop, offline downsample, locked palette, re-timing |
| fireball | 已购 / 改造 | CraftPix Bombs and Explosions Asset Pack, `3 Effects/4 High/2.png`; palette conversion |
| dust | 已购 / 改造 | CraftPix Smoke Effects, `PNG/Circle_smoke`; eight selected frames, locked smoke palette |
| smoke | 已购 / 改造 | Existing CraftPix Basement `4 Animated objects/Smoke.png`; prepared fallback, not emitted by this first slice |
| missile-0..3 | 改造 | Existing `missile_current_frames_v1.png`, first row, four temporal frames; offline pixel reduction, 72 direction frames |
| debris | 改造 | Blue Boss attack source metal pixels; this is effect debris, not a new mech pose |
| white | 新做 | One-pixel overlay texture; warning beam / one-render white flash |
| Boss action | 直接用 | Existing boss_attack_anim; new hatch / launcher action is NOT delivered |
| charge / release sounds | 直接用 | destruction_charge_clean / destruction_fire_clean |
| impact / decay sounds | 直接用 | drone_bomb_explosion_clean / tumie_aftershock_clean |
| timing, layered compositing, particle motion | 新做 | BossVfx.js |

Public product pages (no private download keys):
- https://free-game-assets.itch.io/bombs-and-explosions-pixel-art-set
- https://free-game-assets.itch.io/smoke-effects-pixel-art

Owned source PNGs used for reproducibility are under `source/`. Purchase links are intentionally not stored. Build with Python + Pillow: `tools/vfx/build_assets.py`.

## Current gaps / integration requests
- Original mech animation retained; launcher/hatch rig and 3–4 key poses still required before in-between frames (AGENTS 2.5).
- Core agent must expose impact reason (terrain / player / parry / range) and surface identity/normal for ground scorch attachment and local material shake. Current flight hook only receives done/position/range; no invented terrain scorch or impact damage.
- Readability pass recorded below. Explosion opacity was strengthened on 2026-09-29 (see below); impact strength still needs user visual judgment.
- No final sound mixing / low-frequency analysis yet. No claim of vfx-plan 1.1–1.8 completion.
- The first recording predates a punctuation encoding fix in the skill banner. Gameplay and effects are otherwise the same.
- User visual acceptance, synchronization with main, acceptance.cjs, fast-forward merge and push are pending.

## Readability / distance capture (2026-09-28)
- Overlapping impact sprites share summed alpha 0.78; smoke shares 0.32. Sprites whose bounds intersect the player use 0.32 / 0.15 respectively. White cores last 83.3 ms (two 24 fps frames), with the existing one-render screen flash retained. Bounds are conservative, so separated transparent parts can also dim.
- Trails emit by distance (270 world units, up to eight samples per missile), replacing the early time-limited trail. All sixteen far-travel impacts fit the 300-object cast budget.
- Actual FullPortScene on port 8004, Cargo start, 1920x1080 / zoom 0.48. Used the existing left/right input toggles to move continuously; no forced skill or in-combat teleport. Natural cast arsenal-missiles-1 started at 24.20 seconds. Start separation 741.95, maximum separation 1261.67, maximum observed missile travel 1131.85 world units. All 16 rounds exploded; peak 95 visual objects; 3 shared white-flash/hitstop accents.
- Evidence: [normal recording](../../artifacts/vfx/missile-distance-live.webm), [0.25x recording](../../artifacts/vfx/missile-distance-slow-025.mp4), [flight](../../artifacts/vfx/missile-distance-flight.png), [first impact/white flash](../../artifacts/vfx/missile-distance-impact.png), [overlap at 2.9s](../../artifacts/vfx/missile-distance-overlap.png), [same-frame grayscale](../../artifacts/vfx/missile-distance-overlap-gray.png), [read-only capture measurements](../../artifacts/vfx/missile-distance-data.json). The input event list contains keyboard events only; this run used the existing on-screen movement controls, so position samples document the movement.
- Original recording is about 5.13s, slow recording about 20.5s with time-stretched game audio. No generated images substitute for gameplay evidence; no new art source was added in this pass.
- Checks: check_boss_vfx.mjs (including overlap, player, smoke, core lifetime, full-range allocation); check_full_port_arsenal.mjs; check_full_port_skills.mjs. Both videos fully decoded without reported errors. These checks are not user acceptance.

## Fan / warning revision (2026-09-29, 已实现待验收)
The user rejected the straight-looking salvo and explicitly authorized this agent to change this skill’s actual trajectories. The previous overlap recordings remain historical evidence, not an accepted version.

- Launch 16 missiles across eight interleaved directions spanning 130 degrees. Aim inclination is limited to ±20 degrees, keeping every initial direction in the facing half-plane even for vertical targets. Three launch heights use the current body size.
- Missiles boost straight outward for 120 world units, then guide at no more than 180 degrees/second (previous prototype: 90). Within 500 units they lock only once within 15 degrees of the target bearing. Damage 60, per-cast cap 480, speed 920, range 2200, 80ms emission cadence, terrain collision and parry behavior retained.
- A full 1400ms windup precedes the first missile. Existing pixel missile frames, tinted orange-red, preview the eight launch directions; an orange-red countdown above Boss states the impending dispersed homing salvo. No straight laser warning remains in the VFX presentation. No new raster artwork, purchases, or generated art were used.
- Source classifications: direction previews = 改造 (runtime tint of existing four-frame pixel missile atlases); countdown = 新做 (text UI); charge / muzzle / flight / impacts retain the sources listed above.
- Final live capture: Cargo start, normal left/right movement toggles and jump controls, natural skill selection, no forced attack or combat teleport. 1920x1080, combat zoom 0.48, enlarged Boss. 16 shots / 16 impacts, peak 97 visual objects, 3 shared accents; separation grew from 246.47 to 1158.18, longest observed flight 1293.91 world units.
- Evidence: [normal](../../artifacts/vfx/missile-fan-live.webm), [0.25x](../../artifacts/vfx/missile-fan-slow-025.mp4), [warning](../../artifacts/vfx/missile-fan-warning.png), [fan flight](../../artifacts/vfx/missile-fan-flight.png), [warning grayscale](../../artifacts/vfx/missile-fan-warning-gray.png), [flight grayscale](../../artifacts/vfx/missile-fan-flight-gray.png), [trajectory samples and held controls](../../artifacts/vfx/missile-fan-data.json). Both videos fully decoded without errors.
- Checks cover the entire warning before emission, eight initial angles / both facings, targets above and below, outward boost before steering, close-target guidance before locking, terrain blocking, damage caps, parry, offscreen retirement, warning lifecycle and existing VFX budgets. FullPortSkills regression also passed.
- Documentation handoff: design-spec 4.1 should specify the user-requested forward fan followed by homing and clear prelaunch warning. This agent did not rewrite design-spec / AGENTS / implementation-gaps; their only changes came from merging main. Numeric trajectory settings remain prototype values, not user-approved standards.
- Remaining full-skill gaps still apply: original gun/attack animation has no new launcher/hatch rig; scorch/local surface reaction needs impact reason and surface data. This revision is not user-approved, merged to main, or pushed.

## Explosion opacity revision (2026-09-29, 已实现待验收)
- Increased base explosion alpha from 0.68 to 0.95 and fireball alpha from 0.55 to 0.90. Summed overlapping impact-layer budgets increased from 0.78 to 1.80, and from 0.32 to 1.25 near the player. These are summed budgets, not individual sprite opacity; each sprite remains at or below 1. Smoke, short white core, flash timing and trajectories are unchanged.
- Practical check: normal left/right movement in FullPortScene, port 8004, camera 0.48; naturally triggered 16 missiles / 16 impacts, peak 90 objects. Screenshot extracted at 3.4 seconds of the actual recording. No new art sources.
- Evidence: [impact](../../artifacts/vfx/missile-opacity-impact.png), [grayscale](../../artifacts/vfx/missile-opacity-impact-gray.png), [actual recording](../../artifacts/vfx/missile-opacity-live.webm), [capture data](../../artifacts/vfx/missile-opacity-data.json).
- check_boss_vfx.mjs passed, including retained overlap limits and a minimum player-area body-opacity assertion. Awaiting visual acceptance; not merged or pushed.
