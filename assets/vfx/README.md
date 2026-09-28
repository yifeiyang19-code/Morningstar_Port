# Missile VFX — first slice, awaiting visual acceptance

API: `scene.vfx.play(name, params)`; names: `missile.charge`, `missile.launch`, `missile.flight`, `missile.impact`, `missile.cancel`.

The FullPortArsenal hooks only forward cast identity, visual pose and projectile position; collision, steering, damage and terrain destruction remain in the skill code. Current main still renders the old Boss size. Effects target the confirmed 400-world-unit Boss, with a measured 645.8-world-unit peak explosion silhouette.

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
- Large overlapping explosions need less white coverage; long-distance missile flight needs another real-player capture. First recording is a short-distance natural salvo, no forced skill or teleport.
- No final sound mixing / low-frequency analysis yet. No claim of vfx-plan 1.1–1.8 completion.
- The first recording predates a punctuation encoding fix in the skill banner. Gameplay and effects are otherwise the same.
- User visual acceptance, synchronization with main, acceptance.cjs, fast-forward merge and push are pending.
