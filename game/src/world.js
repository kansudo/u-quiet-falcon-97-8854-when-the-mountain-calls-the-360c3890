// The turn engine: one keyboard turn at a time. The player moves, bumps to fight, picks up
// gear, talks, rests; then every enemy takes its turn. No drawing and no browser in here —
// render.js paints whatever this state holds, and shots.js drives it without a keyboard.

import {
  MAP_W, MAP_H, REGION_W, PLAYER_MAX_HP, PLAYER_BASE_DMG, ENEMIES, GEAR, TERRAIN,
} from './config.js';
import { generateMap, regionOf, bfsPath, playerCanEnter } from './mapgen.js';
import { questForSeed, trueClue, rumoursFor, questDone } from './quest.js';
import { createRandom, randInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_QUEST = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_RETURN = 64;

export function createWorld(seed) {
  let random = createRandom(seed);
  const quest = questForSeed(random);
  const map = generateMap(random, quest);
  const rumours = rumoursFor(random, quest);

  const state = {
    seed,
    quest,
    tiles: map.tiles,
    player: { x: map.start.x, y: map.start.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
    enemies: map.enemies,
    items: map.items,
    hermit: map.hermit,
    questTarget: map.questTarget,
    rumours,
    gear: [],
    herbUses: 0,
    flags: { relic: false, curseBroken: 0, beastDriven: false, talked: false, stonesRead: 0 },
    phase: 'play', // play | return | over | win
    outcome: null,
    deathCause: null,
    turns: 0,
    foesBeaten: 0,
    visited: new Set([1]),
    log: [`Seed ${seed} — ${quest.name}.`],
    clue: null,
    encounter: null, // enemy adjacent right now, for the choice panel
    returnNote: false,
    storm: false,
  };

  function say(text) {
    state.log.push(text);
    if (state.log.length > 5) state.log.shift();
  }

  function enemyAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) ?? null;
  }

  function itemAt(x, y) {
    return state.items.find((i) => i.x === x && i.y === y) ?? null;
  }

  function damageOf() {
    return PLAYER_BASE_DMG + (state.gear.includes('blade') ? 1 : 0);
  }

  /** The player attacks the enemy: damage, counter-attack, and what happened. */
  function fight(enemy) {
    const dmg = damageOf();
    enemy.hp -= dmg;
    let events = EVENT_HIT;
    say(`You strike the ${ENEMIES[enemy.kind].name} for ${dmg}.`);
    if (enemy.hp <= 0) {
      state.foesBeaten += 1;
      events |= EVENT_KILL;
      say(`The ${ENEMIES[enemy.kind].name} falls.`);
      if (enemy.kind === 'beast') {
        state.flags.beastDriven = true;
        events |= EVENT_QUEST;
        say('The Beast is driven from the shrine!');
        events |= checkReturn(events);
      }
      return events;
    }
    // The foe answers on its own turn (enemiesAct), not here: one hit per round each way.
    return events;
  }

  /** Quest objective just completed: the pass changes behind the player. */
  function checkReturn(events) {
    if (state.phase !== 'play') return events;
    if (!questDone(state.quest, state)) return events;
    state.phase = 'return';
    state.storm = true;
    state.returnNote = true;
    say('THE PASS HAS CHANGED — rockfall blocks the old trail!');
    mutatePass();
    return events | EVENT_RETURN;
  }

  /** The return journey: rockfalls block the real pass gaps the player came through,
   * a new shortcut opens in a wall, and fresh foes crowd the trail home — all of it
   * visible on the map, not just in a log line. */
  function mutatePass() {
    const r = state.tiles;
    // Real gaps: every 'path' tile on the two vertical pass borders the return route
    // must cross. Block all but one per border, and open a fresh shortcut first so
    // the way home is never sealed.
    for (const bx of [REGION_W, REGION_W * 2]) {
      const gaps = [];
      for (let y = 1; y < MAP_H - 1; y += 1) {
        if (r[y][bx] === 'path') gaps.push({ x: bx, y });
      }
      // A new shortcut opens in this border, near the player so it sits on the way
      // home: a wall cell with walkable ground both sides, scanning out from the player.
      // It opens as stairs (>) so the way home reads on the map — a fresh 'path' comma
      // would be invisible against the floor.
      let shortcut = null;
      for (let d = 0; d < MAP_H && !shortcut; d += 1) {
        for (const y of [state.player.y + d, state.player.y - d]) {
          if (y >= 1 && y < MAP_H - 1 && r[y][bx] === 'wall'
            && TERRAIN[r[y][bx - 1]].walk && TERRAIN[r[y][bx + 1]].walk) {
            shortcut = { x: bx, y };
            break;
          }
        }
      }
      if (shortcut) r[shortcut.y][shortcut.x] = 'stairs';
      for (let i = 0; i < gaps.length - 1; i += 1) r[gaps[i].y][gaps[i].x] = 'rubble';
    }
    // Fresh foes crowd the trail home, close enough to see from the player.
    const near = [
      { kind: 'wolf', dx: 2, dy: 1 }, { kind: 'bandit', dx: -2, dy: -1 },
    ];
    for (const spawn of near) {
      const cell = findSpawnCell(state.player.x + spawn.dx, state.player.y + spawn.dy);
      if (cell) {
        state.enemies.push({ kind: spawn.kind, x: cell.x, y: cell.y, hp: ENEMIES[spawn.kind].hp, maxHp: ENEMIES[spawn.kind].hp, sx: cell.x, sy: cell.y });
      }
    }
  }

  /** Nearest walkable, unoccupied cell to (x, y) for a spawned foe. */
  function findSpawnCell(x, y) {
    for (let r = 0; r <= 3; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const nx = Math.max(1, Math.min(MAP_W - 2, x + dx));
          const ny = Math.max(1, Math.min(MAP_H - 2, y + dy));
          if (canEnemyEnter(nx, ny)) return { x: nx, y: ny };
        }
      }
    }
    return null;
  }

  /** Enemies take their turn: chase, guard, wander; attack when adjacent. A lured foe
   * walks away from the player for a few turns and does not attack. */
  function enemiesAct() {
    const p = state.player;
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0) continue;
      const def = ENEMIES[enemy.kind];
      if (enemy.lured > 0) {
        enemy.lured -= 1;
        const step = stepAway(enemy, p);
        if (step) { enemy.x = step.x; enemy.y = step.y; }
        continue;
      }
      const dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
      if (dist === 1) {
        p.hp -= def.dmg;
        say(`The ${def.name} hits you for ${def.dmg}.`);
        if (p.hp <= 0) {
          state.deathCause = `Slain by a ${def.name} in Region ${regionOf(p.x, p.y)}.`;
          return EVENT_OVER;
        }
        continue;
      }
      let step = null;
      const fromHome = Math.abs(enemy.x - (enemy.sx ?? enemy.x)) + Math.abs(enemy.y - (enemy.sy ?? enemy.y));
      if (fromHome > 7) {
        // Leashed: a foe that chased too far from its den turns back home.
        step = stepToward(enemy, { x: enemy.sx ?? enemy.x, y: enemy.sy ?? enemy.y });
      } else if (dist <= def.chase && def.move !== 'wander') {
        step = stepToward(enemy, p);
      } else if (def.move === 'wander' && random() < 0.5) {
        step = stepRandom(enemy);
      } else if (def.move === 'guard' && dist <= def.chase) {
        step = stepToward(enemy, p);
      }
      if (step) {
        enemy.x = step.x;
        enemy.y = step.y;
      }
    }
    return EVENT_NONE;
  }

  /** One step away from the target, into the farthest walkable neighbour. */
  function stepAway(enemy, target) {
    let best = null;
    let bestDist = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (!canEnemyEnter(nx, ny)) continue;
      const d = Math.abs(nx - target.x) + Math.abs(ny - target.y);
      if (d > bestDist) { bestDist = d; best = { x: nx, y: ny }; }
    }
    return best;
  }

  /** A walkable cell for a lured foe: a few steps away from the player, near the foe —
   * the foe wanders off to eat, it does not vanish across the room. */
  function lureCell(foe) {
    const p = state.player;
    let best = null;
    let bestDist = 3;
    for (let dy = -3; dy <= 3; dy += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        const x = foe.x + dx;
        const y = foe.y + dy;
        const d = Math.abs(x - p.x) + Math.abs(y - p.y);
        if (d < 4 || !canEnemyEnter(x, y)) continue;
        if (d > bestDist) { bestDist = d; best = { x, y }; }
      }
    }
    return best;
  }

  function stepToward(enemy, target) {
    const options = [];
    const dx = Math.sign(target.x - enemy.x);
    const dy = Math.sign(target.y - enemy.y);
    if (dx !== 0) options.push({ x: enemy.x + dx, y: enemy.y });
    if (dy !== 0) options.push({ x: enemy.x, y: enemy.y + dy });
    for (const opt of options) {
      if (canEnemyEnter(opt.x, opt.y)) return opt;
    }
    return null;
  }

  function stepRandom(enemy) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const dir = dirs[randInt(random, 4)];
    const nx = enemy.x + dir[0];
    const ny = enemy.y + dir[1];
    return canEnemyEnter(nx, ny) ? { x: nx, y: ny } : null;
  }

  function canEnemyEnter(x, y) {
    if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
    if (!TERRAIN[state.tiles[y][x]].walk) return false;
    if (enemyAt(x, y)) return false;
    if (state.player.x === x && state.player.y === y) return false;
    return true;
  }

  /** One player turn: move (dx, dy) or a named action. Returns event flags. */
  function turn(action) {
    if (state.phase === 'over' || state.phase === 'win') return EVENT_NONE;
    const p = state.player;
    let events = EVENT_NONE;
    let acted = true;

    if (action.type === 'move') {
      const nx = p.x + action.dx;
      const ny = p.y + action.dy;
      const foe = enemyAt(nx, ny);
      if (foe) {
        // fight() never ends the run (the foe answers on its own turn), so no
        // EVENT_OVER check belongs here.
        events |= fight(foe);
      } else if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H && playerCanEnter(state.tiles[ny][nx], state.gear, random)) {
        const tile = state.tiles[ny][nx];
        if (TERRAIN[tile].slippery && !state.gear.includes('crampons') && random() < 0.5) {
          say('You slip on the ice and lose your footing!');
        } else {
          p.x = nx;
          p.y = ny;
          const region = regionOf(nx, ny);
          if (!state.visited.has(region)) {
            state.visited.add(region);
            say(`Region ${region} — ${regionName(region)}.`);
          }
          if (TERRAIN[tile].cursed && !state.gear.includes('ward')) {
            p.hp -= 2;
            say('The cursed ground burns — 2 HP! (A Ward Charm would shield you.)');
            if (p.hp <= 0) {
              state.deathCause = 'The curse of the old shrine took you.';
              return finishDeath(EVENT_OVER);
            }
          }
        }
      } else if (state.tiles[ny] && state.tiles[ny][nx] === 'chasm') {
        say('A chasm yawns ahead — you need a Rope to cross.');
      } else {
        say('Blocked.');
        acted = false;
      }
    } else if (action.type === 'wait') {
      // Stand still: enemies close in. Nothing else happens.
    } else if (action.type === 'rest') {
      if (p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        say('You catch your breath. +2 HP.');
      } else {
        say('You are already hale.');
      }
    } else if (action.type === 'pickup') {
      const item = itemAt(p.x, p.y);
      if (item && item.kind === 'gear') {
        state.gear.push(item.gear);
        if (item.gear === 'herbs') state.herbUses = 3;
        state.items = state.items.filter((i) => i !== item);
        say(`Picked up: ${GEAR[item.gear].name} — ${GEAR[item.gear].desc}.`);
        events |= EVENT_PICKUP;
      } else if (state.questTarget && state.questTarget.kind === 'relic' && p.x === state.questTarget.x && p.y === state.questTarget.y) {
        if (!state.gear.includes('lantern')) {
          say('Too dark to see the relic — you need a Lantern.');
          acted = false;
        } else {
          state.flags.relic = true;
          say('You lift the Sun Relic from the dark! Now get home.');
          events |= EVENT_QUEST;
          events |= checkReturn(events);
        }
      } else {
        say('Nothing to take here.');
        acted = false;
      }
    } else if (action.type === 'talk') {
      const nearHermit = Math.abs(p.x - state.hermit.x) + Math.abs(p.y - state.hermit.y) <= 1;
      if (nearHermit) {
        state.clue = trueClue(state.quest);
        state.flags.talked = true;
        say(`The hermit speaks: "${state.clue}"`);
      } else {
        const stone = state.items.find((i) => i.kind === 'stone' && Math.abs(p.x - i.x) + Math.abs(p.y - i.y) <= 1);
        if (stone) {
          const rumour = state.rumours[state.flags.stonesRead % state.rumours.length];
          state.flags.stonesRead += 1;
          say(`RUMOUR carved on the stone: "${rumour.text}"`);
        } else {
          say('No one to talk to here.');
          acted = false;
        }
      }
    } else if (action.type === 'break') {
      const stone = state.questTarget && state.questTarget.kind === 'curse'
        ? state.questTarget.stones.find((s) => !s.broken && Math.abs(p.x - s.x) + Math.abs(p.y - s.y) <= 1)
        : null;
      if (!stone) {
        say('No curse-stone within reach.');
        acted = false;
      } else if (!state.gear.includes('ward')) {
        say('The stone sears your hands — you need the Ward Charm.');
        p.hp -= 1;
        if (p.hp <= 0) {
          state.deathCause = 'The curse-stone burned you out.';
          return finishDeath(EVENT_OVER);
        }
      } else {
        stone.broken = true;
        state.flags.curseBroken += 1;
        say(`The curse-stone shatters! (${state.flags.curseBroken}/3)`);
        events |= EVENT_QUEST;
        events |= checkReturn(events);
      }
    } else if (action.type === 'bell') {
      const beast = state.enemies.find((e) => e.kind === 'beast' && e.hp > 0 && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 2);
      if (!state.gear.includes('bell')) {
        say('You have no Bell.');
        acted = false;
      } else if (!beast) {
        say('You ring the Bell. Nothing answers — the Beast is not near.');
        acted = false;
      } else {
        beast.hp = 0;
        state.flags.beastDriven = true;
        state.foesBeaten += 1;
        say('The Bell rings clear over the summit — the Beast flees down the pass!');
        events |= EVENT_QUEST;
        events |= checkReturn(events);
      }
    } else if (action.type === 'herbs') {
      if (!state.gear.includes('herbs') || state.herbUses <= 0) {
        say('No herbs left.');
        acted = false;
      } else {
        const foe = state.enemies.find((e) => e.hp > 0 && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 2);
        if (foe) {
          // Lure: the foe eats and wanders off — it moves away, it does not die.
          // (Herbs never kill: a herb-lured Beast stays completable by the Bell.)
          const away = lureCell(foe);
          if (away) {
            foe.x = away.x;
            foe.y = away.y;
            foe.sx = away.x;
            foe.sy = away.y;
            foe.lured = 3;
            state.herbUses -= 1;
            say(`You scatter herbs — the ${ENEMIES[foe.kind].name} eats and wanders off.`);
          } else {
            say('No room for the foe to wander off — you hold the herbs.');
            acted = false;
          }
        } else if (p.hp < p.maxHp) {
          state.herbUses -= 1;
          p.hp = Math.min(p.maxHp, p.hp + 3);
          say('You chew the bitter herbs. +3 HP.');
        } else {
          say('No foe near, and you are hale.');
          acted = false;
        }
      }
    } else if (action.type === 'clear') {
      const rubble = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }))
        .find((c) => state.tiles[c.y] && state.tiles[c.y][c.x] === 'rubble');
      if (!state.gear.includes('pickaxe')) {
        say('You need a Pickaxe to clear rubble.');
        acted = false;
      } else if (!rubble) {
        say('No rubble within reach.');
        acted = false;
      } else {
        state.tiles[rubble.y][rubble.x] = 'floor';
        say('You clear the rockfall with the Pickaxe.');
      }
    }

    if (!acted) return EVENT_NONE;
    state.turns += 1;

    // Snow slows the unprepared: foes get a second step.
    const onSnow = TERRAIN[state.tiles[p.y][p.x]].slow && !state.gear.includes('snowshoes');

    // Win: back at the trailhead after the quest is done.
    if (state.phase === 'return' && regionOf(p.x, p.y) === 1) {
      state.phase = 'win';
      state.outcome = `Quest complete — ${state.quest.name} — and home alive.`;
      return events | EVENT_WIN;
    }

    const foeEvents = enemiesAct();
    events |= foeEvents;
    if (foeEvents & EVENT_OVER) return finishDeath(events);
    if (onSnow) {
      const second = enemiesAct();
      events |= second;
      if (second & EVENT_OVER) return finishDeath(events);
    }

    // What is the player facing right now? (the choice panel)
    state.encounter = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const foe = enemyAt(p.x + dx, p.y + dy);
      if (foe) { state.encounter = foe; break; }
    }
    return events;
  }

  function regionName(region) {
    return ['Foxtail Meadow', 'Broken Stair', "Hermit's Shelf", 'Wolfwood', 'The Dark Hollow',
      'Cursed Shrine', 'Icefall Steps', 'Snowfield', 'The Summit Shrine'][region - 1];
  }

  function finishDeath(events) {
    state.phase = 'over';
    if (!state.deathCause) state.deathCause = 'You died on the mountain.';
    state.outcome = state.deathCause;
    say(state.deathCause);
    return events | EVENT_OVER;
  }

  function reset() {
    const fresh = createWorld(seed);
    Object.keys(fresh.state).forEach((k) => { state[k] = fresh.state[k]; });
    // The fresh world's map was generated from a fresh RNG starting at the seed;
    // restart this world's RNG at the seed too, so a reset run replays identically.
    random = createRandom(seed);
  }

  return { state, turn, reset, say, enemyAt, itemAt, regionOf };
}
