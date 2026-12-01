// Keyboard + mouse input. Held keys steer; one-shot presses (gather is held,
// attack/eat/build/pause/confirm are presses) are queued as flags and taken
// once by the loop, so a press between frames is never lost or counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ATTACK = 4;
export const ACTION_EAT = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_BUILD_BENCH = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const GATHER = new Set(['KeyE']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let gather = false;
  let actions = 0;
  // Pointer position in logical 1280x720 coordinates, for click-to-gather/attack.
  let pointer = { x: 640, y: 360, down: false };
  let clicked = false;

  function releaseAll() {
    up = down = left = right = gather = false;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (GATHER.has(event.code)) gather = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_BUILD_FIRE;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_BUILD_WALL;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_BUILD_BENCH;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (GATHER.has(event.code)) gather = false;
  });
  window.addEventListener('blur', releaseAll);

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer = {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
      down: pointer.down,
    };
  }
  canvas.addEventListener('pointermove', trackPointer);
  canvas.addEventListener('pointerdown', (event) => {
    trackPointer(event);
    pointer.down = true;
    clicked = true;
    actions |= ACTION_CONFIRM; // click also starts / restarts from a menu screen
  });
  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    /** Movement vector from held keys, each component -1..1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    gatherHeld() {
      return gather;
    },
    pointer() {
      return { x: pointer.x, y: pointer.y };
    },
    /** True once after a click (consumed by the loop). */
    takeClick() {
      const c = clicked;
      clicked = false;
      return c;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
