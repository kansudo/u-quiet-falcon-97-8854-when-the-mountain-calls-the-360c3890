// Keyboard and pointer input. Held keys give a move direction; one-shot presses (take,
// talk, bell, herbs, rest, pause, confirm) are queued as actions and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_TAKE = 4;
export const ACTION_TALK = 8;
export const ACTION_BREAK = 16;
export const ACTION_BELL = 32;
export const ACTION_HERBS = 64;
export const ACTION_CLEAR = 128;
export const ACTION_REST = 256;
export const ACTION_WAIT = 512;

const DIRS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
};
// H and L stay free: H scatters herbs, L is unused, so no key does two jobs.
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let held = [0, 0];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (DIRS[event.code]) {
      held = DIRS[event.code];
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyG') {
      if (!event.repeat) actions |= ACTION_TAKE;
    } else if (event.code === 'KeyT') {
      if (!event.repeat) actions |= ACTION_TALK;
    } else if (event.code === 'KeyB') {
      if (!event.repeat) actions |= ACTION_BREAK;
    } else if (event.code === 'KeyU') {
      if (!event.repeat) actions |= ACTION_BELL;
    } else if (event.code === 'KeyH') {
      if (!event.repeat) actions |= ACTION_HERBS;
    } else if (event.code === 'KeyX') {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_REST;
    } else if (event.code === 'Period') {
      if (!event.repeat) actions |= ACTION_WAIT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (DIRS[event.code] && held[0] === DIRS[event.code][0] && held[1] === DIRS[event.code][1]) held = [0, 0];
  });
  window.addEventListener('blur', () => { held = [0, 0]; });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  return {
    /** Held move direction, [dx, dy] or [0, 0]. */
    direction() { return held; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
