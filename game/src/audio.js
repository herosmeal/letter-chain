// Synthesized sounds only (WebAudio, no audio files): a pleasant chime for an accepted word,
// a low buzz for a rejected one, a tick in the last seconds, and a short fanfare at the end
// of a round. The context is created on the first user gesture, so it never blocks the page.
export function createAudio() {
  let context = null;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = false;
      }
    }
    if (context && context.state === 'suspended') void context.resume();
    return context || null;
  }

  function tone(frequency, startAt, duration, type, gainValue) {
    const ctx = ensure();
    if (ctx === null) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startAt);
    gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startAt + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(ctx.currentTime + startAt);
    oscillator.stop(ctx.currentTime + startAt + duration + 0.05);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },
    /** Accepted word: two rising notes, higher as the combo grows. */
    accept(combo) {
      const base = 523 * (1 + 0.06 * Math.min(combo, 10));
      tone(base, 0, 0.12, 'sine', 0.18);
      tone(base * 1.5, 0.09, 0.18, 'sine', 0.18);
    },
    /** Rejected word: a short low buzz. */
    reject() {
      tone(140, 0, 0.18, 'sawtooth', 0.1);
      tone(110, 0.05, 0.18, 'sawtooth', 0.08);
    },
    /** Last-seconds tick. */
    tick() {
      tone(880, 0, 0.05, 'square', 0.05);
    },
    /** Round over: a three-note fanfare. */
    fanfare() {
      tone(523, 0, 0.16, 'triangle', 0.2);
      tone(659, 0.14, 0.16, 'triangle', 0.2);
      tone(784, 0.28, 0.3, 'triangle', 0.22);
    },
  };
}
