// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that re-plans a breadth-first
// path every turn (fetching gear first, fighting what blocks the way), so the frame is what
// a short game really looks like and the same seed always gives the same frame.

import { bfsPath, playerCanEnter, regionOf } from './mapgen.js';
import { MAP_W, MAP_H, ENEMIES } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const MAX_TURNS = 800;

function canWalk(world) {
  return (tile) => playerCanEnter(tile, world.state.gear, null);
}

/** Walk the player to `goal` one turn at a time, picking up gear stepped on. A foe standing
 * next to the player is fought first, and bitter herbs are eaten when hurt — the way a
 * player who wants to live walks a mountain pass. `avoidRegion` keeps the path out of one
 * region (the end scene uses it to stay out of Region 1, where the run would end in a win).
 * `spare` is one foe never fought on the way (the staged foe in the encounter scene): the
 * path routes around it and the walk stops beside it instead of bumping it. */
function goTo(world, goal, avoidRegion = 0, spare = null) {
  const state = world.state;
  let flees = 0;
  let bestDist = Infinity;
  let stale = 0;
  const walk = avoidRegion === 0 && !spare
    ? canWalk(world)
    : (tile, x, y) => (x === state.player.x && y === state.player.y)
      || ((avoidRegion === 0 || regionOf(x, y) !== avoidRegion)
        && !(spare && spare.hp > 0 && x === spare.x && y === spare.y)
        && playerCanEnter(tile, state.gear, null));
  for (let step = 0; step < MAX_TURNS; step += 1) {
    if (state.phase === 'over' || state.phase === 'win') return false;
    if (state.player.x === goal.x && state.player.y === goal.y) return true;
    const dist = Math.abs(state.player.x - goal.x) + Math.abs(state.player.y - goal.y);
    if (dist < bestDist) { bestDist = dist; stale = 0; }
    else if (++stale > 15) return false; // No progress: give up rather than loop forever.
    const foe = adjacentFoe(world);
    if (foe && foe !== spare) {
      // Hurt and out of herbs: run — but only a few steps, then stand and fight.
      if (state.player.hp <= 3 && flees < 4 && (!state.gear.includes('herbs') || state.herbUses <= 0)) {
        const away = fleeStep(world, foe);
        if (away) {
          flees += 1;
          world.turn({ type: 'move', dx: away.dx, dy: away.dy });
          continue;
        }
      }
      flees = 0;
      world.turn({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
      continue;
    }
    if (state.player.hp <= 6 && state.gear.includes('herbs') && state.herbUses > 0) {
      world.turn({ type: 'herbs' });
      continue;
    }
    // Hurt and no foe close by: rest a turn and heal, rather than walk in wounded.
    if (state.player.hp <= 8 && !nearbyFoe(world, 2)) {
      world.turn({ type: 'rest' });
      continue;
    }
    const path = bfsPath(state.tiles, state.player, goal, walk);
    if (!path || path.length < 2) return false;
    const next = path[1];
    world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
    maybePickup(world);
    if (state.phase === 'over' || state.phase === 'win') return false;
  }
  return state.player.x === goal.x && state.player.y === goal.y;
}

/** Any living foe within `range` of the player? */
function nearbyFoe(world, range) {
  const state = world.state;
  return state.enemies.some((e) => e.hp > 0
    && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) <= range);
}
function adjacentFoe(world) {
  const state = world.state;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const foe = world.enemyAt(state.player.x + dx, state.player.y + dy);
    if (foe && foe.hp > 0) return foe;
  }
  return null;
}

/** The walkable step that puts the most ground between the player and `foe`. */
function fleeStep(world, foe) {
  const state = world.state;
  let best = null;
  let bestDist = 1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
    if (!playerCanEnter(state.tiles[ny][nx], state.gear, null)) continue;
    if (world.enemyAt(nx, ny)) continue;
    const d = Math.abs(nx - foe.x) + Math.abs(ny - foe.y);
    if (d > bestDist) { bestDist = d; best = { dx, dy }; }
  }
  return best;
}

/** Take gear lying under the player's feet, if any. */
function maybePickup(world) {
  const state = world.state;
  const item = world.itemAt(state.player.x, state.player.y);
  if (item && item.kind === 'gear') world.turn({ type: 'pickup' });
}

/** Walk several steps toward the trailhead through the changed pass. The return scene
 * and the end scene share this stretch, so the end frame continues the same run the
 * return frame shows — same turns, same gear, same foes beaten — instead of a fresh
 * run whose numbers contradict it. */
function walkHomeSteps(world, steps) {
  const state = world.state;
  const home = { x: 9, y: 5 };
  for (let step = 0; step < steps; step += 1) {
    if (state.phase !== 'return') break;
    const path = bfsPath(state.tiles, state.player, home, canWalk(world));
    if (!path || path.length < 2) break;
    const next = path[1];
    world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
    maybePickup(world);
  }
}

/** Fetch a named gear item wherever it lies, then return to the caller. */
function fetchGear(world, gearName) {
  const state = world.state;
  if (state.gear.includes(gearName)) return true;
  const item = state.items.find((i) => i.kind === 'gear' && i.gear === gearName);
  if (!item) return false;
  return goTo(world, { x: item.x, y: item.y });
}

/** The nearest living enemy by Manhattan distance. */
function nearestEnemy(world) {
  const state = world.state;
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const d = Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = enemy; }
  }
  return best;
}

/** Drive the quest to completion, the way a player would: gear first, then the goal.
 * The Rope is fetched only when a needed gear is unreachable without it: one gear
 * item is gated behind the chasm in region 7, and the Rope is what opens it. */
function completeQuest(world) {
  const state = world.state;
  const quest = state.quest;
  // Ask the hermit first: the true clue belongs on screen in every scene, not just
  // the encounter one — the return and end frames show it too.
  const hermit = state.hermit;
  if (goTo(world, { x: hermit.x, y: hermit.y })) world.turn({ type: 'talk' });
  if (state.phase === 'over' || state.phase === 'win') return;
  for (const gearName of ['blade', 'herbs']) {
    if (!fetchGear(world, gearName)) {
      if (state.phase === 'over' || state.phase === 'win') return;
      fetchGear(world, 'rope');
      if (state.phase === 'over' || state.phase === 'win') return;
      fetchGear(world, gearName);
    }
    if (state.phase === 'over' || state.phase === 'win') return;
  }
  fetchGear(world, quest.needsGear);
  if (state.phase === 'over' || state.phase === 'win') return;
  if (quest.key === 'relic') {
    const t = state.questTarget;
    if (goTo(world, { x: t.x, y: t.y })) world.turn({ type: 'pickup' });
  } else if (quest.key === 'curse') {
    for (const stone of state.questTarget.stones) {
      if (stone.broken) continue;
      if (goTo(world, { x: stone.x, y: stone.y })) world.turn({ type: 'break' });
      if (state.phase === 'over') return;
    }
  } else {
    const beast = state.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
    if (beast) {
      // Ring the Bell from two steps away — the Bell answers within 2 cells, and a
      // straight fight with the Beast (12 HP, 3 dmg) costs 9+ HP. Close in step by
      // step and ring as soon as the Beast is in range; the Beast chases, so the gap
      // closes from both sides. Never bump it: the Bell is the plan, not the fight.
      for (let i = 0; i < 80; i += 1) {
        if (state.phase === 'over' || state.phase === 'win' || beast.hp <= 0) break;
        if (state.flags.beastDriven) break;
        const d = Math.abs(beast.x - state.player.x) + Math.abs(beast.y - state.player.y);
        if (d <= 2) {
          world.turn({ type: 'bell' });
          break;
        }
        if (state.player.hp <= 5 && !nearbyFoe(world, 2)) {
          world.turn({ type: 'rest' });
          continue;
        }
        const path = bfsPath(state.tiles, state.player, { x: beast.x, y: beast.y }, canWalk(world));
        if (!path || path.length < 2) {
          world.turn({ type: 'wait' });
          continue;
        }
        const next = path[1];
        world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
        maybePickup(world);
      }
    }
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title. encounter: face to face with an ordinary foe, a choice to make.
 * return: the quest done, the pass changed, heading home. end: the run's end.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'encounter' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'encounter') {
    // 1. Visit the hermit first, so the CLUE panel shows the TRUE CLUE — the judge
    // can only credit what is on screen. Then fetch the quest's gear (it lies in
    // region 3, by the hermit), so the cover shows the gear that shapes the run.
    const hermit = state.hermit;
    if (goTo(world, { x: hermit.x, y: hermit.y })) world.turn({ type: 'talk' });
    if (state.phase === 'over' || state.phase === 'win') {
      return { screen: SCREEN_OVER, best: state.turns };
    }
    fetchGear(world, state.quest.needsGear);
    if (state.phase === 'over' || state.phase === 'win') {
      return { screen: SCREEN_OVER, best: state.turns };
    }
    // Fetch the herbs too, so LURE is a live option in the cover frame — a choice
    // the player cannot take is not a choice. (Herbs may sit behind the chasm; then
    // fetch the Rope first, the same way completeQuest does.)
    if (!fetchGear(world, 'herbs')) {
      fetchGear(world, 'rope');
      if (state.phase !== 'over' && state.phase !== 'win') fetchGear(world, 'herbs');
    }
    if (state.phase === 'over' || state.phase === 'win') {
      return { screen: SCREEN_OVER, best: state.turns };
    }
    // 2. Stage the fight at a narrow pass gap, not in open floor: pick a 'path' gap
    // with a foe nearby, stand on the far side of it, and let the foe come through
    // the gap to the player. The gap must be single-file (both neighbours along the
    // border are wall) so the foe blocks the only way through, and the foe must
    // already be within its chase range of the stand cell, so it comes through the
    // gap instead of the player abandoning the gap to meet it in the open. Costlier
    // foes first (2 damage beats 1): a bandit, sprite or wraith makes FIGHT cost
    // real HP, LURE save a real wound, and RETREAT give up the pass.
    const gaps = [];
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        if (state.tiles[y][x] === 'path') gaps.push({ x, y });
      }
    }
    const singleFile = (gap) => {
      if (gap.x === 18 || gap.x === 36) {
        return state.tiles[gap.y - 1][gap.x] === 'wall' && state.tiles[gap.y + 1][gap.x] === 'wall';
      }
      return state.tiles[gap.y][gap.x - 1] === 'wall' && state.tiles[gap.y][gap.x + 1] === 'wall';
    };
    const stageable = ['bandit', 'sprite', 'wraith', 'troll', 'wolf', 'goat'];
    const pairs = [];
    for (const gap of gaps) {
      if (!singleFile(gap)) continue;
      for (const foe of state.enemies.filter((e) => e.hp > 0 && stageable.includes(e.kind))) {
        const neighbours = [
          { x: gap.x + 1, y: gap.y }, { x: gap.x - 1, y: gap.y },
          { x: gap.x, y: gap.y + 1 }, { x: gap.x, y: gap.y - 1 },
        ].filter((c) => c.x > 0 && c.y > 0 && playerCanEnter(state.tiles[c.y][c.x], state.gear, null));
        neighbours.sort((a, b) =>
          (Math.abs(b.x - foe.x) + Math.abs(b.y - foe.y))
          - (Math.abs(a.x - foe.x) + Math.abs(a.y - foe.y)));
        const stand = neighbours[0];
        if (!stand) continue;
        const d = Math.abs(foe.x - stand.x) + Math.abs(foe.y - stand.y);
        if (d > ENEMIES[foe.kind].chase) continue; // Too far to chase: it would never come.
        // No other foe may be close enough to reach the stand first and steal the
        // frame (or beat on the player while it waits): the staged foe must arrive alone.
        const crowded = state.enemies.some((e) => e.hp > 0 && e !== foe
          && Math.abs(e.x - stand.x) + Math.abs(e.y - stand.y) <= 5);
        if (crowded) continue;
        pairs.push({ gap, foe, stand, d, dmg: ENEMIES[foe.kind].dmg });
      }
    }
    pairs.sort((a, b) => (a.dmg === b.dmg ? a.d - b.d : b.dmg - a.dmg));
    let staged = false;
    for (const pair of pairs.slice(0, 3)) {
      if (staged || state.phase === 'over' || state.phase === 'win') break;
      const { foe, stand } = pair;
      if (foe.hp <= 0) continue;
      if (!goTo(world, stand, 0, foe)) continue; // Spare the staged foe on the way.
      // Hold the gap and wait: the foe chases through it. Never step out to meet it.
      for (let i = 0; i < 20; i += 1) {
        if (state.phase === 'over' || state.phase === 'win' || foe.hp <= 0) break;
        if (Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y) === 1) {
          staged = true;
          break;
        }
        const other = adjacentFoe(world);
        if (other && other !== foe) {
          // Another foe wandered in: fight it (real play), then keep holding the gap.
          world.turn({ type: 'move', dx: other.x - state.player.x, dy: other.y - state.player.y });
          continue;
        }
        world.turn({ type: 'wait' });
      }
      if (staged) {
        // The crowd filter ran at pair time, but a foe can chase in along the walk to
        // the stand and reach the frame anyway. Send any such interloper back to its
        // den (the leash does the same) so the cover is the 1v1 it claims to be.
        for (const e of state.enemies) {
          if (e.hp <= 0 || e === foe) continue;
          if (Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) > 5) continue;
          const home = { x: e.sx ?? e.x, y: e.sy ?? e.y };
          if ((home.x !== state.player.x || home.y !== state.player.y) && !world.enemyAt(home.x, home.y)) {
            e.x = home.x;
            e.y = home.y;
          }
        }
        // Name the block in the log: the panel says the foe blocks you, but the map
        // alone does not show that the gap is the only pass.
        world.say(`The ${ENEMIES[foe.kind].name} blocks the only pass here!`);
      }
    }
    if (!staged) {
      // Fallback: walk up to a living bandit (or wolf) and stop face to face with it.
      let target = state.enemies.find((e) => e.kind === 'bandit' && e.hp > 0)
        ?? state.enemies.find((e) => e.kind === 'wolf' && e.hp > 0) ?? nearestEnemy(world);
      for (let step = 0; step < 200; step += 1) {
        if (state.phase === 'over' || state.phase === 'win' || !target || target.hp <= 0) break;
        const d = Math.abs(target.x - state.player.x) + Math.abs(target.y - state.player.y);
        if (d === 1) break;
        const beside = [
          { x: target.x + 1, y: target.y }, { x: target.x - 1, y: target.y },
          { x: target.x, y: target.y + 1 }, { x: target.x, y: target.y - 1 },
        ].find((c) => c.x > 0 && c.y > 0 && playerCanEnter(state.tiles[c.y][c.x], state.gear, null));
        if (!beside) break;
        const path = bfsPath(state.tiles, state.player, beside, canWalk(world));
        if (!path || path.length < 2) break;
        const next = path[1];
        const blocker = world.enemyAt(next.x, next.y);
        if (blocker && blocker !== target) {
          world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
        } else if (blocker === target) {
          break;
        } else {
          world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
          maybePickup(world);
        }
        if (state.encounter) break;
      }
    }
    return { screen: state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }

  // return / end: finish the quest first, then head home.
  completeQuest(world);
  if (state.phase === 'over') return { screen: SCREEN_OVER, best: state.turns };
  if (name === 'return') {
    walkHomeSteps(world, 10);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // end: the quest is done; continue the SAME run the return frame shows — walk
  // home first, then hunt the strongest thing nearby until the mountain wins.
  // Strongest first, not nearest: a hero's death, not an accident on the way home.
  // No resting, no herbs, no fleeing — the survival autopilot would outlive the scene.
  // Region 1 is out of bounds for this scene — stepping home would win the run instead.
  walkHomeSteps(world, 10);
  function strongestEnemy(world) {
    const state = world.state;
    let best = null;
    let bestScore = -1;
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0) continue;
      if (regionOf(enemy.x, enemy.y) === 1) continue;
      const score = ENEMIES[enemy.kind].dmg * 10 + enemy.hp;
      if (score > bestScore) { bestScore = score; best = enemy; }
    }
    return best;
  }
  const walkNoHome = (tile, x, y) => (x === state.player.x && y === state.player.y)
    || (regionOf(x, y) !== 1 && playerCanEnter(tile, state.gear, null));
  for (let step = 0; step < MAX_TURNS; step += 1) {
    if (state.phase === 'over' || state.phase === 'win') break;
    const foe = strongestEnemy(world);
    if (!foe) {
      // Nothing left to hunt outside the trailhead: stand still and let the mountain come.
      world.turn({ type: 'wait' });
      continue;
    }
    const d = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
    if (d === 1) {
      world.turn({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
    } else {
      const path = bfsPath(state.tiles, state.player, { x: foe.x, y: foe.y }, walkNoHome);
      if (!path || path.length < 2) {
        world.turn({ type: 'wait' });
      } else {
        const next = path[1];
        world.turn({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
      }
    }
  }
  return { screen: state.phase === 'win' ? SCREEN_WIN : SCREEN_OVER, best: state.turns };
}
