# Handoff — pick up here next session

## State as of tonight
- **Pushed + deployed**: commit ccca010 on main — classroom, sandbox, sprites,
  reaction voices, gag prop map. Pipeline: GitHub Actions → GHCR → Watchtower
  (~couple of min) → https://ab12.ezypath.in
- **NOT yet committed**: the enrichment-pass mechanics — float/slip/musical
  physics + deepened GAG_EXTRAS + slip-gate fix + classroom balloon.
  All in working tree: physics.js, sandbox.js, playtime.js, classroom.js.

## Verified working tonight
- Banana slip: dragging a kid fast over a floor banana → faint+slide+stars ✓
  (implemented geometrically in syncAll — matter never collision-tests static
  fixture vs sleeping prop, don't re-litigate this)
- Bonk chain fainted state, prop dragging, drawing on board, classroom music
  (user confirmed), portrait contain-fit

## Interrupted mid-test — verify first next session
- Balloon float: page was at ?reader=toys:balloon:story&at=0.99 measuring prop
  heights over 1.5s. Check balloons rise and bob near stage top (~y 90), don't
  vanish off-screen, stay grabbable.
- Musical taps: abc:xylophone or toys:drum scene — tapping 🥁/🎸/🎵 should play
  climbing scaleNote.
- Whether dragging a kid bulldozes loose props (matter pair-filtering doubt:
  static fixture vs sleeping dynamic may not collide — if bulldozing is dead,
  wake props near held kids in the sync loop)

## Then remaining
1. Commit + push the enrichment mechanics once verified (same deploy pipeline)
2. User tests on phones (that was the point of deploying — touch testing)
3. Scene enrichment round 2 if wanted: per-scene prop POSITIONS matching the
   story (props left over from the gag rather than only raining fresh ones),
   more slip-type gags, water splash particles
4. Family records rsfx_* clips in Studio ("Reader — reactions & giggles")
5. Known cosmetic: chalk tray overlaps floor props slightly; props rain in
   front of the blackboard (fine, they're in the room)

## Key files
- src/modes/reader/sandbox.js — shared interaction engine (DON'T break: playtime+classroom both use it)
- src/modes/reader/playtime.js — GAG_EXTRAS map (all ~40 gags covered)
- src/modes/reader/physics.js — float support, support audit, rest param
- src/modes/reader/classroom.js — classroom mode
- Dev hooks: ?reader=<pack>:<word>:story&at=0.99, ?reader=classroom
