# Repair material candidates

2026-10-04: 002-start-next-batch permits production only. Status: implemented-awaiting-review. Formal integration, runtime preview permission and dynamic visual approval are all false.

Three shared dock/bridge sheets,24 frames: welding-sparks24x24/pivot12,24 (8x30ms); construction-dust192x96/pivot96,80 (8x60ms); completion-flash48x48/pivot24,24 (8x30ms). Exact25/12; stretch:none. Welding provides burst and loop; dust/completion are non-looping, holdLast:false. Particle emitters0, recommended peak3 sprites for one active site; this is a visual budget, not gameplay.

Welding/dust retain every approved rail RGBA frame unchanged, with4x2 repacking. Completion combines four exact quarter-turn copies of original spark bitmaps around a fixed center and maps gold to existing approved flash white. No lines/shapes were drawn. Source files and derivation hashes are retained; source/** uses LFS. Runtime PNG/palettes use ordinary Git. Upstream approved files are untouched.

Core events own repair start/done/interrupted/idle and terrain-changed; all sampling uses world time. Read repairSquad.snapshot for working/waiting/paused/progress, without a second timer. Only actual done triggers completion. Retry/shutdown clears owned VFX. Actual contact points, normals and depth are missing: event bounds is not a weld socket. No collision, damage, terrain restoration or crew actor is introduced. No audio delivered.

Local artifacts/1010/repair contains the PNG static/Rec.709 gray, normal GIF and0.25 GIF, and3x nearest-neighbor inspection closeup. They are offline material composites. Static shows three effects side by side, not a real gameplay instant. The1800ms illustration does not replace actual work duration. Steel is copied reference art, not delivered repair geometry. No runtime evidence or user acceptance is claimed.

Bundled Python runs tools/build_candidates.py. Writes only this package and local repair previews. Normal/quarter share decoded RGB frames and exact4x durations. Files over50MB must be reported before submission. Do not load source/tools/palettes at runtime. Visual review and exact placement remain required.
