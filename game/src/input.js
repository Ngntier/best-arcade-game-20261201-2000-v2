// Keyboard and pointer input. One-shot presses (flip, start or restart, pause) are
// queued as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. The flip is applied by the loop at the start
// of the next step, which is the same frame the press lands in.

export const ACTION_FLIP = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;

const FLIP = new Set(['Space', 'ArrowUp', 'KeyW']);
const CONFIRM = new Set(['Space', 'Enter', 'KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let actions = 0;

  function press(flag, event) {
    if (!event.repeat) actions |= flag;
    event.preventDefault();
  }

  window.addEventListener('keydown', (event) => {
    // A key can raise two flags at once: Space both flips and confirms, so it
    // starts the game from a panel and flips during play.
    if (FLIP.has(event.code)) press(ACTION_FLIP, event);
    if (CONFIRM.has(event.code)) press(ACTION_CONFIRM, event);
    if (PAUSE.has(event.code)) press(ACTION_PAUSE, event);
  });
  // A click or tap anywhere flips, and also starts or restarts from a panel screen.
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_FLIP | ACTION_CONFIRM;
    event.preventDefault();
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
