// Keyboard and pointer input. Held keys steer and burn the engine; one-shot presses (scan,
// start, pause, map) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice. Clicking space sets a waypoint; clicking a
// HUD button runs that button instead.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MAP = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const RETRO = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const SCAN = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MAP = new Set(['KeyM']);

export function createInput(target, onWaypoint, onHudButton) {
  let left = false;
  let right = false;
  let thrust = false;
  let retro = false;
  let scanHeld = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (RETRO.has(event.code)) retro = true;
    else if (SCAN.has(event.code)) {
      scanHeld = true;
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MAP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MAP;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (RETRO.has(event.code)) retro = false;
    else if (SCAN.has(event.code)) scanHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    retro = false;
    scanHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (onHudButton && onHudButton(x, y)) return;
    if (onWaypoint) onWaypoint(x, y);
    else actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    thrusting() {
      return thrust;
    },
    braking() {
      return retro;
    },
    scanning() {
      return scanHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
