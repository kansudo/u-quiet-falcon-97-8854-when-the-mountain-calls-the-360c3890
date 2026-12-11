// Drawing only: the world's state in, pixels out. A fixed 1280x720 logical field scaled to
// the window. The map is a monospace ASCII grid on the left, all nine regions visible at
// once so the map reads at a glance; the right panel names the seed, the region (1 to 9),
// the quest, the clue and the gear. Cave floor stays dark unless the lantern is carried.

import {
  MAP_W, MAP_H, VIEW_W, VIEW_H, PALETTE, FONT,
  REGIONS, TERRAIN, GEAR, ENEMIES,
} from './config.js';
import { regionOf } from './mapgen.js';
import { questProgress } from './quest.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CELL_W = 16;
const CELL_H = 20;
const MAP_X = 8;
const MAP_Y = 44;
const PANEL_X = 888;
const PANEL_W = 384;

const MOUNTAIN = [
  '        /\\        ',
  '       /  \\       ',
  '      / /\\ \\      ',
  '     / /  \\ \\     ',
  '    / / /\\ \\ \\    ',
  '   /_/ /  \\ \\_\\   ',
  '  /   / /\\ \\   \\  ',
  ' /___/ /  \\ \\___\\ ',
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    view.x = (canvas.width - VIEW_W * view.scale) / 2;
    view.y = (canvas.height - VIEW_H * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawMap(state) {
    const p = state.player;
    const inDark = !state.gear.includes('lantern');
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const px = MAP_X + x * CELL_W;
        const py = MAP_Y + y * CELL_H;
        const tile = state.tiles[y][x];
        const def = TERRAIN[tile];
        const dark = def.dark && inDark;
        context.fillStyle = dark ? '#0a0c10' : '#141821';
        context.fillRect(px, py, CELL_W, CELL_H);
        // Region borders, faint, so the nine regions read at a glance.
        if (x % 18 === 0) {
          context.fillStyle = '#232b3d';
          context.fillRect(px, py, 1, CELL_H);
        }
        if (y % 10 === 0) {
          context.fillStyle = '#232b3d';
          context.fillRect(px, py, CELL_W, 1);
        }
        context.font = `16px ${FONT}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = dark ? '#232830' : def.color;
        context.fillText(dark ? '░' : def.glyph, px + CELL_W / 2, py + CELL_H / 2 + 1);
      }
    }
    // Items, quest target, hermit, enemies, player — each a glyph, each coloured.
    const drawGlyph = (x, y, glyph, color, bold = false) => {
      const px = MAP_X + x * CELL_W;
      const py = MAP_Y + y * CELL_H;
      context.font = `${bold ? 'bold ' : ''}16px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = color;
      context.fillText(glyph, px + CELL_W / 2, py + CELL_H / 2 + 1);
    };
    for (const item of state.items) {
      if (item.kind === 'gear') drawGlyph(item.x, item.y, GEAR[item.gear].glyph, GEAR[item.gear].color, true);
      else drawGlyph(item.x, item.y, '§', PALETTE.gold, true);
    }
    const qt = state.questTarget;
    if (qt) {
      if (qt.kind === 'relic' && !state.flags.relic) {
        // The relic hides in the dark cave: without a Lantern its glint is invisible.
        if (state.gear.includes('lantern')) drawGlyph(qt.x, qt.y, '♦', PALETTE.gold, true);
      }
      if (qt.kind === 'curse') {
        for (const stone of qt.stones) {
          if (!stone.broken) drawGlyph(stone.x, stone.y, '◊', PALETTE.purple, true);
        }
      }
    }
    drawGlyph(state.hermit.x, state.hermit.y, 'H', '#e8c98a', true);
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0) continue;
      drawGlyph(enemy.x, enemy.y, ENEMIES[enemy.kind].glyph, ENEMIES[enemy.kind].color, true);
    }
    // The adventurer, bright, on top.
    drawGlyph(p.x, p.y, '@', PALETTE.player, true);
    context.strokeStyle = PALETTE.player;
    context.lineWidth = 1;
    context.strokeRect(MAP_X + p.x * CELL_W + 0.5, MAP_Y + p.y * CELL_H + 0.5, CELL_W - 1, CELL_H - 1);
  }

  function drawTopBar(state) {
    text('WHEN THE MOUNTAIN CALLS', 8, 26, 20, PALETTE.title, 'left', true);
    const region = regionOf(state.player.x, state.player.y);
    text(`SEED ${state.seed}   REGION ${region}/9 — ${REGIONS[region - 1].name}   TURN ${state.turns}`, 1272, 26, 15, PALETTE.muted, 'right');
    if (state.phase === 'return') {
      text('▲ THE PASS HAS CHANGED ▲', 640, 26, 15, PALETTE.red, 'center', true);
    }
  }

  function drawLog(state) {
    text('— LOG —', 8, 658, 12, PALETTE.muted);
    state.log.slice(-3).forEach((line, i) => {
      text(line.slice(0, 110), 8, 676 + i * 16, 13, i === state.log.length - 1 ? PALETTE.text : PALETTE.muted);
    });
  }

  function drawPanel(state) {
    const x = PANEL_X;
    let y = 44;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL_W, 668);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, PANEL_W - 1, 667);
    y += 26;
    const section = (title) => {
      text(title, x + 16, y, 13, PALETTE.gold, 'left', true);
      y += 20;
    };
    const line = (value, color = PALETTE.text, size = 14) => {
      text(value, x + 16, y, size, color);
      y += 19;
    };
    const wrap = (value, color = PALETTE.text, size = 14, width = 46) => {
      const words = value.split(' ');
      let cur = '';
      for (const word of words) {
        if ((cur + ' ' + word).trim().length > width) {
          line(cur.trim(), color, size);
          cur = word;
        } else cur = `${cur} ${word}`;
      }
      if (cur.trim()) line(cur.trim(), color, size);
    };

    section('QUEST');
    wrap(state.quest.name, PALETTE.text, 15);
    wrap(questProgress(state.quest, state), PALETTE.muted, 13);
    y += 8;
    section('CLUE');
    if (state.clue) wrap(state.clue, PALETTE.green, 13);
    else if (state.flags.stonesRead > 0) wrap('Rumours only — find the hermit in Region 3 for the TRUE CLUE.', PALETTE.muted, 13);
    else wrap('No clue yet. Read a stone (§) or ask the hermit (H) in Region 3.', PALETTE.muted, 13);
    y += 8;
    section('GEAR');
    if (state.gear.length === 0) line('— empty hands —', PALETTE.muted);
    else for (const g of state.gear) line(`${GEAR[g].glyph}  ${GEAR[g].name} — ${GEAR[g].desc}`, PALETTE.text, 13);
    y += 8;
    section('HEALTH');
    const hp = state.player.hp;
    const bar = '█'.repeat(hp) + '░'.repeat(state.player.maxHp - hp);
    line(`${bar}  ${hp}/${state.player.maxHp}`, hp <= 3 ? PALETTE.red : PALETTE.green, 15);
    line(`Foes beaten: ${state.foesBeaten}   Regions seen: ${state.visited.size}/9`, PALETTE.muted, 13);
    y += 8;
    if (state.encounter) {
      const foe = ENEMIES[state.encounter.kind];
      section('ENCOUNTER — A REAL CHOICE');
      wrap(`${foe.name} (${foe.hp} HP) blocks you. ${foe.note}.`, PALETTE.red, 13);
      line('• FIGHT — step into it (bump)', PALETTE.text, 13);
      // LURE is only a live option with herbs in hand — a dead menu option is a tell
      // that the choice is staged, so dim it (and the Bell line) when unheld.
      const hasHerbs = state.gear.includes('herbs') && state.herbUses > 0;
      line(`• LURE — H, scatter herbs${hasHerbs ? '' : ' (no herbs held)'}`, hasHerbs ? PALETTE.text : PALETTE.muted, 13);
      line('• RETREAT — step away, it chases', PALETTE.text, 13);
      if (state.encounter.kind === 'beast') {
        const hasBell = state.gear.includes('bell');
        line(`• BELL — U, ring the Bell${hasBell ? '' : ' (no bell held)'}`, hasBell ? PALETTE.text : PALETTE.muted, 13);
      }
      y += 8;
    }
    section('KEYS');
    line('Move: arrows / WASD / JK', PALETTE.muted, 13);
    line('G take · T talk/read · B break curse', PALETTE.muted, 13);
    line('U ring bell · H herbs · X clear rubble', PALETTE.muted, 13);
    line('R rest (+2 HP) · . wait · P pause', PALETTE.muted, 13);
    y += 10;
    text('ASCII only — drawn in code, no external art.', x + 16, 692, 12, PALETTE.muted);
    text('Art: original ASCII, drawn in code.', x + 16, 708, 12, PALETTE.muted);
  }

  function drawTitle(state, best) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW_W, VIEW_H);
    context.font = `20px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    MOUNTAIN.forEach((row, i) => {
      context.fillStyle = i < 3 ? '#e8e4d8' : '#8b93a3';
      context.fillText(row, 320, 110 + i * 22);
    });
    text('WHEN THE MOUNTAIN CALLS', 640, 300, 44, PALETTE.title, 'center', true);
    text('— The ASCII Roguelike —', 640, 344, 20, PALETTE.muted, 'center');
    text('Nine seeded regions. One @ adventurer. One quest per seed.', 640, 384, 17, PALETTE.text, 'center');
    text(`SEED ${state.seed}   •   QUEST: ${state.quest.name}`, 640, 414, 17, PALETTE.gold, 'center', true);
    text(state.quest.goal, 640, 440, 15, PALETTE.muted, 'center');
    text('Move with arrows / WASD — bump a foe to fight, G to take gear, T to talk.', 640, 486, 15, PALETTE.text, 'center');
    text('Find gear to open the way. The pass changes on the way back. Death ends the run.', 640, 512, 15, PALETTE.text, 'center');
    text('Press ENTER or click to begin', 640, 566, 18, PALETTE.gold, 'center', true);
    if (best > 0) text(`Best run: ${best} turns survived`, 640, 596, 14, PALETTE.muted, 'center');
    text('ASCII only — drawn in code, no external art. An original roguelike.', 640, 690, 13, PALETTE.muted, 'center');
  }

  function drawEnd(state, won, best) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = 640;
    text(won ? '★ YOU CAME HOME ★' : '☠ THE MOUNTAIN KEEPS YOU ☠', cx, 170, 36, won ? PALETTE.gold : PALETTE.red, 'center', true);
    text(won ? 'Quest complete — and home alive.' : `Quest: ${questProgress(state.quest, state)}`, cx, 216, 18, PALETTE.text, 'center');
    const region = regionOf(state.player.x, state.player.y);
    const lines = [
      `SEED ${state.seed}   •   QUEST: ${state.quest.name}`,
      `Outcome: ${won ? questProgress(state.quest, state) : (state.outcome || 'You died on the mountain.')}`,
      `Turns: ${state.turns}   •   Foes beaten: ${state.foesBeaten}   •   Regions seen: ${state.visited.size}/9`,
      `Gear carried: ${state.gear.length === 0 ? 'none' : state.gear.map((g) => GEAR[g].name).join(', ')}`,
    ];
    // The end backdrop covers the panel, so the true clue (if found) is repeated here
    // rather than lost behind it.
    if (state.clue) lines.push(state.clue);
    if (!won) lines.push(`Died in Region ${region} — ${REGIONS[region - 1].name}`);
    lines.push(`Best run: ${Math.max(best, state.turns)} turns survived`);
    lines.forEach((value, i) => text(value, cx, 268 + i * 30, 16, i === 0 ? PALETTE.gold : PALETTE.text, 'center'));
    text('Press ENTER to climb again', cx, 470, 18, PALETTE.gold, 'center', true);
    text('ASCII only — drawn in code, no external art. An original roguelike.', cx, 690, 13, PALETTE.muted, 'center');
  }

  /** Paint one frame: the field, the panel and the log, or a title / end screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      drawMap(state);
      drawTopBar(state);
      drawPanel(state);
      drawLog(state);
      drawEnd(state, screen === SCREEN_WIN, best);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawMap(state);
      drawTopBar(state);
      drawPanel(state);
      drawLog(state);
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(0, 0, VIEW_W, VIEW_H);
      text('PAUSED', 640, 340, 40, PALETTE.text, 'center', true);
      text('Press P to resume', 640, 384, 17, PALETTE.gold, 'center');
      return;
    }
    drawMap(state);
    drawTopBar(state);
    drawPanel(state);
    drawLog(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
