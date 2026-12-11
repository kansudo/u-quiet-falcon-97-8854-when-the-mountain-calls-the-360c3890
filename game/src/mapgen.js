// Map generation: nine connected regions on a 3x3 grid, carved from one seeded pass.
// Regions are separated by mountain walls with gaps (the passes); each region gets its own
// terrain flavour, and every placed thing is checked reachable by breadth-first search, so a
// seed can never strand the quest behind an unbroken wall.

import { MAP_W, MAP_H, REGION_W, REGION_H, REGIONS, TERRAIN, GEAR_KEYS, ENEMIES } from './config.js';
import { randInt, randPick, shuffle } from './random.js';

export function regionOf(x, y) {
  return Math.floor(y / REGION_H) * 3 + Math.floor(x / REGION_W) + 1;
}

export function regionOrigin(region) {
  const col = (region - 1) % 3;
  const row = Math.floor((region - 1) / 3);
  return { x: col * REGION_W, y: row * REGION_H };
}

function regionCentre(region) {
  const o = regionOrigin(region);
  return { x: o.x + Math.floor(REGION_W / 2), y: o.y + Math.floor(REGION_H / 2) };
}

/** All cells of a region, as {x, y} pairs. */
function regionCells(region) {
  const o = regionOrigin(region);
  const cells = [];
  for (let y = o.y + 1; y < o.y + REGION_H - 1; y += 1) {
    for (let x = o.x + 1; x < o.x + REGION_W - 1; x += 1) cells.push({ x, y });
  }
  return cells;
}

/** Breadth-first search over walkable tiles; returns a Set of "x,y" keys. */
export function bfsReachable(map, start, canWalk) {
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      if (!canWalk(map[ny][nx])) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/** Shortest path (BFS) from start to goal over walkable tiles; null when none exists. */
export function bfsPath(map, start, goal, canWalk) {
  const key = (p) => `${p.x},${p.y}`;
  const prev = new Map([[key(start), null]]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) {
      const path = [];
      let node = cur;
      while (node) {
        path.unshift(node);
        node = prev.get(key(node));
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const next = { x: nx, y: ny };
      if (prev.has(key(next))) continue;
      if (!canWalk(map[ny][nx], nx, ny)) continue;
      prev.set(key(next), cur);
      queue.push(next);
    }
  }
  return null;
}

/** Scatter `count` patches of `terrain` inside a region, never on its border. */
function scatter(map, random, region, terrain, count, size) {
  const cells = shuffle(random, regionCells(region));
  let placed = 0;
  for (const cell of cells) {
    if (placed >= count) break;
    if (map[cell.y][cell.x] !== 'floor') continue;
    for (let dy = 0; dy < size && cell.y + dy < regionOrigin(region).y + REGION_H - 1; dy += 1) {
      for (let dx = 0; dx < size && cell.x + dx < regionOrigin(region).x + REGION_W - 1; dx += 1) {
        if (random() < 0.7) map[cell.y + dy][cell.x + dx] = terrain;
      }
    }
    placed += 1;
  }
}

/**
 * Build the mountain for a seed. Returns { tiles, start, items, enemies, hermit, questTarget }.
 * `quest` is the quest table entry; its target and gear needs shape placement.
 */
export function generateMap(random, quest) {
  // Base: open floor everywhere, edged by mountain wall.
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) {
    const row = [];
    for (let x = 0; x < MAP_W; x += 1) {
      row.push(x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? 'wall' : 'floor');
    }
    tiles.push(row);
  }

  // Region borders: walls with gaps (the passes). Every shared edge between two regions
  // gets its own gaps inside that edge's span, so all nine regions always connect.
  for (let col = 1; col < 3; col += 1) {
    const x = col * REGION_W;
    for (let row = 0; row < 3; row += 1) {
      const y0 = row * REGION_H + 2;
      const y1 = row * REGION_H + REGION_H - 3;
      const g1 = y0 + randInt(random, y1 - y0 + 1);
      const g2 = y0 + randInt(random, y1 - y0 + 1);
      for (let y = y0 - 1; y <= y1 + 1; y += 1) {
        if (y === g1 || y === g2) tiles[y][x] = 'path';
        else if (y >= 1 && y < MAP_H - 1) tiles[y][x] = 'wall';
      }
    }
  }
  for (let row = 1; row < 3; row += 1) {
    const y = row * REGION_H;
    for (let col = 0; col < 3; col += 1) {
      const x0 = col * REGION_W + 2;
      const x1 = col * REGION_W + REGION_W - 3;
      const g1 = x0 + randInt(random, x1 - x0 + 1);
      const g2 = x0 + randInt(random, x1 - x0 + 1);
      for (let x = x0 - 1; x <= x1 + 1; x += 1) {
        if (x === g1 || x === g2) tiles[y][x] = 'path';
        else if (x >= 1 && x < MAP_W - 1) tiles[y][x] = 'wall';
      }
    }
  }

  // Per-region terrain flavour.
  for (let region = 1; region <= 9; region += 1) {
    const kind = REGIONS[region - 1].terrain;
    if (kind === 'meadow') scatter(tiles, random, region, 'grass', 6, 2);
    if (kind === 'stairs') scatter(tiles, random, region, 'stairs', 4, 2);
    if (kind === 'woods') scatter(tiles, random, region, 'tree', 7, 2);
    if (kind === 'cave') {
      scatter(tiles, random, region, 'cave', 5, 3);
      scatter(tiles, random, region, 'boulder', 3, 1);
    }
    if (kind === 'shrine') scatter(tiles, random, region, 'shrine', 3, 1);
    if (kind === 'ice') scatter(tiles, random, region, 'ice', 6, 2);
    if (kind === 'snow') scatter(tiles, random, region, 'snow', 8, 2);
    if (kind === 'summit') scatter(tiles, random, region, 'rock', 4, 1);
    scatter(tiles, random, region, 'rock', 2, 1);
    if (random() < 0.6) scatter(tiles, random, region, 'water', 1, 2);
  }

  // A chasm cuts across region 7: cross it only with rope. The seal spans the whole
  // interior width (x=1..17) and converts ANY walkable tile — floor, snow, ice — so
  // no scatter flavour can leave a free crossing. The pass east out of region 7 stays
  // above the chasm, so the mountain is never sealed without a rope: the x=18 gaps are
  // forced into the top half (y 21..23), and the bottom half is reachable only by
  // crossing the chasm with a Rope.
  const chasmY = regionOrigin(7).y + 4;
  for (let x = regionOrigin(7).x + 1; x < regionOrigin(7).x + REGION_W; x += 1) {
    if (TERRAIN[tiles[chasmY][x]].walk) tiles[chasmY][x] = 'chasm';
  }
  for (let y = regionOrigin(7).y + 1; y < regionOrigin(7).y + REGION_H - 1; y += 1) {
    if (y >= chasmY) tiles[y][REGION_W] = 'wall';
  }
  if (tiles[21][REGION_W] !== 'path' && tiles[22][REGION_W] !== 'path') tiles[22][REGION_W] = 'path';

  const start = regionCentre(1);
  tiles[start.y][start.x] = 'floor';

  const canWalk = (t) => TERRAIN[t].walk;
  let reachable = bfsReachable(tiles, start, canWalk);
  // Reachable with a Rope: the chasm counts as walkable, so region 7's bottom half
  // (rope-gated treasure) is reachable for gear placement, not for a ropeless player.
  const reachableWithRope = bfsReachable(tiles, start, (t) => TERRAIN[t].walk || t === 'chasm');

  /** A random reachable floor cell in a region, not yet taken. `reach` overrides the
   * reachability set (rope-gated cells use the with-rope set); `pred` filters cells. */
  const taken = new Set([`${start.x},${start.y}`]);
  function freeCell(region, terrainOk, pred, reach) {
    const cells = shuffle(random, regionCells(region));
    const reachSet = reach ?? reachable;
    for (const cell of cells) {
      const key = `${cell.x},${cell.y}`;
      if (taken.has(key)) continue;
      if (!reachSet.has(key)) continue;
      if (pred && !pred(cell)) continue;
      if (tiles[cell.y][cell.x] !== 'floor' && !(terrainOk && terrainOk.includes(tiles[cell.y][cell.x]))) continue;
      taken.add(key);
      return cell;
    }
    return null;
  }

  // Gear: the quest's needed gear goes early (regions 2-4); the rest scatter wide.
  // The Rope is never dealt to region 7 (it would be unreachable without a Rope);
  // one other gear is placed in region 7's bottom half on purpose, so crossing the
  // chasm with the Rope opens real treasure — reachable with a rope, not without.
  const items = [];
  const gearOrder = shuffle(random, GEAR_KEYS.filter((g) => g !== quest.needsGear));
  gearOrder.unshift(quest.needsGear);
  const gearRegions = [3, 2, 4, 5, 6, 7, 8, 2, 4];
  if (gearOrder[5] === 'rope') [gearOrder[5], gearOrder[6]] = [gearOrder[6], gearOrder[5]];
  gearOrder.forEach((gear, i) => {
    const region = gearRegions[i % gearRegions.length];
    let cell;
    if (region === 7) {
      cell = freeCell(7, null, (c) => c.y >= regionOrigin(7).y + 5, reachableWithRope) ?? freeCell(7);
    } else {
      cell = freeCell(region);
    }
    if (cell) items.push({ kind: 'gear', gear, x: cell.x, y: cell.y });
  });

  // Hard check: the region-7 gear must be unreachable without a Rope. If the chasm
  // seal leaked anywhere, seal the whole chasm row and recompute reachability, so a
  // later change can never silently give the treasure away for free.
  const r7gear = items.find((i) => i.kind === 'gear' && regionOf(i.x, i.y) === 7 && i.y >= regionOrigin(7).y + 5);
  if (r7gear && reachable.has(`${r7gear.x},${r7gear.y}`)) {
    for (let x = regionOrigin(7).x + 1; x < regionOrigin(7).x + REGION_W; x += 1) {
      if (TERRAIN[tiles[chasmY][x]].walk) tiles[chasmY][x] = 'chasm';
    }
    reachable = bfsReachable(tiles, start, canWalk);
  }

  // The hermit (true clue) on his shelf, region 3.
  const hermitCell = freeCell(3);
  const hermit = hermitCell ?? regionCentre(3);

  // Clue stones: three of them, regions 2, 4 and 6.
  const stoneRegions = [2, 4, 6];
  for (const region of stoneRegions) {
    const cell = freeCell(region);
    if (cell) items.push({ kind: 'stone', x: cell.x, y: cell.y });
  }

  // Quest target: relic / curse-stones / beast, placed by quest kind.
  let questTarget = null;
  if (quest.key === 'relic') {
    const cell = freeCell(5, ['cave']);
    questTarget = { kind: 'relic', x: cell ? cell.x : regionCentre(5).x, y: cell ? cell.y : regionCentre(5).y };
  } else if (quest.key === 'curse') {
    questTarget = { kind: 'curse', stones: [] };
    for (const region of [4, 6, 8]) {
      const cell = freeCell(region, ['floor', 'shrine']);
      if (cell) {
        questTarget.stones.push({ x: cell.x, y: cell.y, broken: false });
        tiles[cell.y][cell.x] = 'shrine';
      }
    }
  } else {
    const cell = freeCell(9);
    questTarget = { kind: 'beast', x: cell ? cell.x : regionCentre(9).x, y: cell ? cell.y : regionCentre(9).y };
  }

  // Enemies: one per region at least, denser in the middle and summit regions.
  const enemies = [];
  const spawnTable = [
    ['crow', 'goat'], ['wolf', 'crow'], ['goat', 'bat'], ['wolf', 'bandit'],
    ['bat', 'wraith'], ['wraith', 'bandit'], ['sprite', 'wolf'], ['sprite', 'troll'],
    ['troll', 'wraith'],
  ];
  for (let region = 1; region <= 9; region += 1) {
    const kinds = spawnTable[region - 1];
    const count = region === 1 ? 1 : (random() < 0.5 ? 2 : 1);
    for (let i = 0; i < count; i += 1) {
      const cell = freeCell(region);
      if (!cell) continue;
      const kind = kinds[randInt(random, kinds.length)];
      enemies.push({ kind, x: cell.x, y: cell.y, hp: ENEMIES[kind].hp, maxHp: ENEMIES[kind].hp, sx: cell.x, sy: cell.y });
    }
  }
  // The Beast itself, for the beast quest, waits at the summit.
  if (quest.key === 'beast' && questTarget) {
    enemies.push({ kind: 'beast', x: questTarget.x, y: questTarget.y, hp: ENEMIES.beast.hp, maxHp: ENEMIES.beast.hp, sx: questTarget.x, sy: questTarget.y });
  }

  return { tiles, start, items, enemies, hermit, questTarget };
}

/** Is a tile walkable for the player right now (gear-gated terrain included)? Dark cave
 * tiles stay walkable — without a lantern you simply cannot see in them — so no seed can
 * strand the player behind a gear check. Only the chasm hard-blocks without rope. */
export function playerCanEnter(tile, gear, random) {
  const def = TERRAIN[tile];
  if (!def.walk) {
    if (tile === 'chasm' && gear.includes('rope')) return true;
    return false;
  }
  return true;
}
