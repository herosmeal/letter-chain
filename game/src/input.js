// Keyboard and pointer input. Typed letters are queued as text (the loop takes them once, so
// a keypress between two frames is never lost); one-shot presses (submit, pause, confirm) are
// queued as bit flags and taken once. Pointer clicks are queued as logical coordinates, so the
// caller can hit-test its own buttons and rack tiles.
export const ACTION_SUBMIT = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_CLEAR = 8;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let letters = '';
  let actions = 0;
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Backspace') {
      if (!event.repeat) letters += '\b';
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_SUBMIT | ACTION_CONFIRM;
    } else if (event.code === 'Space') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyC' && event.ctrlKey) {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else if (/^Key[A-Z]$/.test(event.code)) {
      if (!event.repeat) letters += event.code.slice(3).toLowerCase();
    } else {
      return;
    }
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup; letters are one-shot, so there
  // is nothing held to clear, but clicks keep working after a blur.
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  });

  return {
    /** Letters typed since the last call ('\b' is one backspace). */
    takeLetters() {
      const taken = letters;
      letters = '';
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Clicks since the last call, in CSS pixels relative to the canvas. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
