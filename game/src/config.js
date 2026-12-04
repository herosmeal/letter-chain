// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one round, and rounds in one game. */
export const ROUND = { seconds: 90, count: 3 };

/** Seconds lost on a rejected word. */
export const PENALTY_SECONDS = 3;

/** Longest word a player may type. */
export const MAX_WORD = 12;

/** Letters shown on the rack at once. */
export const RACK_SIZE = 10;

/** Scoring: a word earns length points plus rarity points, times the chain combo. */
export const SCORE = {
  perLetter: 10,
  rarityPerPoint: 2,
  /** Combo multiplier grows 0.1 per chained word, up to this cap. */
  comboStep: 0.1,
  comboCap: 2.0,
};

/** Letter rarity values (Scrabble-like): common letters are cheap, rare ones pay. */
export const LETTER_VALUE = {
  a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3,
  n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10,
};

export const PALETTE = {
  backdrop: '#101827',
  panel: '#1b2740',
  panelEdge: '#31456b',
  ink: '#eef2f8',
  muted: '#93a1b8',
  accent: '#f2c94c',
  accentInk: '#241a00',
  good: '#4ade80',
  bad: '#f87171',
  tile: '#24344f',
  tileEdge: '#3d547e',
  tileHot: '#f2c94c',
  chain: '#7dd3fc',
  bar: '#38bdf8',
  barLow: '#f87171',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total is kept between visits (this browser only). */
export const BEST_KEY = 'letter-chain.best';
