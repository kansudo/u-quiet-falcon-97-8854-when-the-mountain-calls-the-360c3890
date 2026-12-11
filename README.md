# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/kansudo/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/kansudo/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original ASCII roguelike for the [When the Mountain Calls: The ASCII Roguelike](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) bounty on make.fun.

One `@` adventurer crosses a seeded mountain pass of nine connected regions, one keyboard
turn at a time. Each seed sets a single quest — recover the Sun Relic from the Dark Hollow,
break the three curse-stones, or drive the Beast from the Summit Shrine. A true clue (ask the
hermit in Region 3) points the way; the gear you find opens it — a Lantern for the dark, a
Rope for the chasm, Crampons for the ice, a Bell for the Beast. Finish the quest and the pass
changes behind you: rockfall blocks the old trail, fresh foes crowd in, and you must walk
home through it. Death ends the run, and the run reports its outcome.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with `node serve.ts` and open
http://localhost:8080). No network requests, no build step — static files only.

- Move: arrows / WASD / JK. Bump a foe to fight it.
- `G` take gear (and the relic) · `T` talk to the hermit / read a carved stone
- `B` break a curse-stone (Ward Charm) · `U` ring the Bell (near the Beast)
- `H` scatter herbs — lure a foe away, or heal 3 · `X` clear rubble (Pickaxe)
- `R` rest (+2 HP) · `.` wait a turn · `P` pause

## Contents

- `9` seeded regions, `3` quest kinds, `9` gear items, `9` enemy kinds — all generated
  procedurally from the seed (`?seed=N`), so every mountain is a different one.
- `game/src/` — one file per job: `config` (tables), `random` (seeded RNG), `mapgen`
  (nine connected regions), `quest` (quest + true clue + rumours), `world` (turn engine,
  combat, the changed pass), `render` (ASCII canvas + panels), `input`, `shots`
  (screenshot scenes), `main` (boot + loop).
- `screenshots/` — four real renders of the game's own code: title, an ordinary
  encounter with a real choice, the changed pass on the way back, and the run's end.
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the vendored make.fun library.

ASCII only — drawn in code, no external art. An original roguelike.
