// Boot and the one loop: input is read every frame, the world advances one turn per key
// press (this is a turn-based roguelike — no real-time steps), and the renderer paints what
// is there. The game moves between title, play, paused, game over and victory screens.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY } from './config.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_TAKE, ACTION_TALK, ACTION_BREAK,
  ACTION_BELL, ACTION_HERBS, ACTION_CLEAR, ACTION_REST, ACTION_WAIT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

// A hook for local testing and for the screenshot scenes to inspect the run.
window.__game = world;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let lastMoveAt = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${seed}. ${world.state.quest.name}.`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(won ? 'You came home. Quest complete.' : `${world.state.outcome} Run over.`);
  }

  /** One key press is one turn: move, act, then the world answers. */
  function doTurn(action) {
    const events = world.turn(action);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function handleActions() {
    const actions = input.takeActions();
    const [dx, dy] = input.direction();
    const now = performance.now();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    // Held movement repeats at a gentle pace so holding a key walks the pass.
    if ((dx !== 0 || dy !== 0) && now - lastMoveAt > 140) {
      lastMoveAt = now;
      doTurn({ type: 'move', dx, dy });
      return;
    }
    if (actions & ACTION_TAKE) doTurn({ type: 'pickup' });
    else if (actions & ACTION_TALK) doTurn({ type: 'talk' });
    else if (actions & ACTION_BREAK) doTurn({ type: 'break' });
    else if (actions & ACTION_BELL) doTurn({ type: 'bell' });
    else if (actions & ACTION_HERBS) doTurn({ type: 'herbs' });
    else if (actions & ACTION_CLEAR) doTurn({ type: 'clear' });
    else if (actions & ACTION_REST) doTurn({ type: 'rest' });
    else if (actions & ACTION_WAIT) doTurn({ type: 'wait' });
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
