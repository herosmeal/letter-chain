// All drawing, on one canvas scaled to a fixed 1280x720 logical field. Five screens: title
// (with the rules and controls on it), play, paused, round-end and game-over. hitAreas() names
// the clickable rectangles of a screen so the loop can resolve pointer clicks.
import { FIELD, MAX_WORD, PALETTE, RACK_SIZE, ROUND } from './config.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_ROUND_END = 3;
export const SCREEN_OVER = 4;

const W = FIELD.width;
const H = FIELD.height;

const RACK = { y: 596, size: 56, gap: 12 };
const BUTTONS = {
  submit: { x: 880, y: 500, w: 150, h: 56 },
  clear: { x: 1046, y: 500, w: 110, h: 56 },
};

function rackX(index) {
  const total = RACK_SIZE * RACK.size + (RACK_SIZE - 1) * RACK.gap;
  return (W - total) / 2 + index * (RACK.size + RACK.gap);
}

function roundRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color, weight, align) {
  ctx.fillStyle = color;
  ctx.font = `${weight ?? 600} ${size}px ${FONT}`;
  ctx.textAlign = align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function backdrop(ctx, state) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, W, H);
  // Faint drifting letters behind everything, seeded by the clock so the title feels alive.
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 120px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const letters = 'CHAINWORD';
  for (let index = 0; index < letters.length; index += 1) {
    const x = 60 + index * 130;
    const y = 120 + Math.sin(state.elapsed * 0.7 + index * 1.3) * 26;
    ctx.fillText(letters[index], x, y);
  }
  ctx.restore();
}

function timerBar(ctx, state) {
  const x = 40;
  const y = 66;
  const w = W - 80;
  const h = 14;
  const fraction = Math.max(0, state.timeLeft / ROUND.seconds);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.barLow : PALETTE.bar;
  if (fraction > 0) {
    roundRect(ctx, x, y, Math.max(14, w * fraction), h, 7);
    ctx.fill();
  }
  const seconds = Math.ceil(state.timeLeft);
  text(ctx, `${seconds}s`, W - 40, 44, 30, state.timeLeft <= 10 ? PALETTE.barLow : PALETTE.ink, 800, 'right');
}

function chainRow(ctx, state) {
  const shown = state.chain.slice(-7);
  const chips = shown.map((word) => word.toUpperCase());
  ctx.font = `700 26px ${FONT}`;
  const widths = chips.map((word) => ctx.measureText(word).width + 28);
  const arrow = 30;
  const total = widths.reduce((sum, w) => sum + w, 0) + arrow * (chips.length - 1);
  let x = (W - total) / 2;
  const y = 250;
  for (let index = 0; index < chips.length; index += 1) {
    const w = widths[index];
    const isLast = index === chips.length - 1;
    ctx.fillStyle = index === 0 ? PALETTE.tileHot : PALETTE.tile;
    roundRect(ctx, x, y - 24, w, 48, 10);
    ctx.fill();
    text(ctx, chips[index], x + w / 2, y, 26, index === 0 ? PALETTE.accentInk : PALETTE.ink, 700);
    x += w;
    if (!isLast) {
      text(ctx, '›', x + arrow / 2, y, 30, PALETTE.chain, 800);
      x += arrow;
    }
  }
}

function requiredTile(ctx, state) {
  const x = W / 2 - 44;
  const y = 300;
  const pulse = 1 + 0.05 * Math.sin(state.elapsed * 4);
  const size = 88 * pulse;
  ctx.save();
  ctx.translate(W / 2, y + 44);
  ctx.scale(pulse, pulse);
  ctx.translate(-W / 2, -(y + 44));
  ctx.fillStyle = PALETTE.tileHot;
  roundRect(ctx, x, y, 88, 88, 14);
  ctx.fill();
  text(ctx, state.required.toUpperCase(), W / 2, y + 46, 56, PALETTE.accentInk, 800);
  ctx.restore();
  text(ctx, 'your word must START with this letter', W / 2, y + 116, 18, PALETTE.muted, 600);
}

function typedLine(ctx, state) {
  const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 60) * 10 * state.shake : 0;
  const y = 470;
  const shown = state.typed.toUpperCase() || 'TYPE A WORD…';
  text(ctx, shown, W / 2 + shakeX, y, 44, state.typed ? PALETTE.ink : PALETTE.muted, 800);
  ctx.strokeStyle = state.shake > 0 ? PALETTE.bad : PALETTE.tileEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, y + 34);
  ctx.lineTo(W / 2 + 260, y + 34);
  ctx.stroke();
  if (state.message) {
    text(ctx, state.message, W / 2, y + 66, 22, state.messageKind === 'good' ? PALETTE.good : PALETTE.bad, 700);
  }
}

function rack(ctx, state) {
  text(ctx, 'CLICK A TILE TO TYPE IT — OR JUST USE YOUR KEYBOARD', W / 2, RACK.y - 26, 15, PALETTE.muted, 600);
  for (let index = 0; index < RACK_SIZE; index += 1) {
    const x = rackX(index);
    const isRequired = state.rack[index] === state.required;
    ctx.fillStyle = isRequired ? PALETTE.tileHot : PALETTE.tile;
    roundRect(ctx, x, RACK.y, RACK.size, RACK.size, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.tileEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, state.rack[index].toUpperCase(), x + RACK.size / 2, RACK.y + RACK.size / 2 + 1, 30, isRequired ? PALETTE.accentInk : PALETTE.ink, 800);
  }
  text(ctx, 'The gold tile is the letter your next word must start with.', W / 2, RACK.y + RACK.size + 26, 15, PALETTE.muted, 600);
}

function playButtons(ctx) {
  for (const [id, rect] of Object.entries(BUTTONS)) {
    ctx.fillStyle = id === 'submit' ? PALETTE.accent : PALETTE.panel;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, id === 'submit' ? 'SUBMIT ↵' : 'CLEAR', rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 22, id === 'submit' ? PALETTE.accentInk : PALETTE.ink, 800);
  }
}

function drawTitle(ctx, state, best) {
  text(ctx, 'LETTER CHAIN', W / 2, 96, 84, PALETTE.accent, 800);
  text(ctx, 'the word-chain game — every word starts where the last one ended', W / 2, 148, 22, PALETTE.ink, 600);
  const panel = { x: 190, y: 188, w: 900, h: 360 };
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', W / 2, panel.y + 34, 24, PALETTE.chain, 800);
  const rules = [
    '1 · A start word is dealt. Your word must begin with its LAST letter.',
    '2 · Chain on: APPLE → ELEPHANT → TIGER → RAIN … every link counts.',
    '3 · Longer words and rare letters (J Q X Z) score more; each link in a',
    '     row raises your combo multiplier, up to ×2.0.',
    '4 · Type with the keyboard or click the letter rack. ↵ submits.',
    '5 · Wrong word, wrong letter or a repeat: shake, −3 seconds, no points.',
    '6 · 90 seconds a round, 3 rounds a game. Beat the clock, grow the chain!',
  ];
  rules.forEach((line, index) => {
    text(ctx, line, W / 2, panel.y + 76 + index * 34, 20, PALETTE.ink, 500);
  });
  text(ctx, 'KEYS:  A–Z type  ·  ↵ submit  ·  ⌫ delete  ·  P pause  ·  click tiles & buttons', W / 2, panel.y + 76 + 7 * 34 + 16, 17, PALETTE.muted, 600);
  const blink = 0.6 + 0.4 * Math.sin(state.elapsed * 3);
  ctx.globalAlpha = blink;
  text(ctx, 'PRESS ENTER OR CLICK TO START', W / 2, 580, 28, PALETTE.good, 800);
  ctx.globalAlpha = 1;
  if (best > 0) text(ctx, `BEST TOTAL  ${best}`, W / 2, 632, 20, PALETTE.muted, 700);
}

function scoreRow(ctx, label, value, y, size) {
  text(ctx, label, 380, y, size ?? 24, PALETTE.muted, 600, 'left');
  text(ctx, value, 900, y, size ?? 24, PALETTE.ink, 800, 'right');
}

function drawRoundEnd(ctx, state) {
  const last = state.rounds[state.rounds.length - 1];
  text(ctx, `ROUND ${last.round} COMPLETE`, W / 2, 110, 52, PALETTE.accent, 800);
  text(ctx, 'the clock hit zero — here is how the round went', W / 2, 158, 20, PALETTE.muted, 600);
  const panel = { x: 340, y: 200, w: 600, h: 322 };
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  let y = panel.y + 52;
  scoreRow(ctx, 'Round score', String(last.score), y, 28);
  y += 52;
  scoreRow(ctx, 'Words chained', String(last.words), y);
  y += 44;
  scoreRow(ctx, 'Best word', last.best ? `${last.best.toUpperCase()}  (+${last.bestPoints})` : '—', y);
  y += 44;
  scoreRow(ctx, 'Best combo', `×${last.bestCombo.toFixed(1)}`, y);
  y += 44;
  scoreRow(ctx, 'Time penalties', String(last.penalties), y);
  y += 52;
  scoreRow(ctx, 'Total so far', String(state.totalScore), y, 28);
  const blink = 0.6 + 0.4 * Math.sin(state.elapsed * 3);
  ctx.globalAlpha = blink;
  text(ctx, `PRESS ENTER OR CLICK FOR ROUND ${state.round}`, W / 2, 580, 28, PALETTE.good, 800);
  ctx.globalAlpha = 1;
}

function drawOver(ctx, state, best) {
  text(ctx, 'GAME OVER', W / 2, 96, 64, PALETTE.accent, 800);
  text(ctx, `TOTAL SCORE  ${state.totalScore}`, W / 2, 160, 32, PALETTE.ink, 800);
  if (state.totalScore >= best && state.totalScore > 0) {
    text(ctx, '★ NEW BEST TOTAL ★', W / 2, 200, 22, PALETTE.good, 800);
  }
  const panel = { x: 340, y: 232, w: 600, h: 268 };
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  let y = panel.y + 44;
  state.rounds.forEach((round) => {
    scoreRow(ctx, `Round ${round.round}`, `${round.score}  ·  ${round.words} words`, y, 22);
    y += 42;
  });
  y += 8;
  scoreRow(ctx, 'Words in all', String(state.totalWords), y, 22);
  y += 42;
  scoreRow(ctx, 'Best word', state.bestWord ? `${state.bestWord.toUpperCase()}  (+${state.bestWordPoints})` : '—', y, 22);
  y += 42;
  scoreRow(ctx, 'Best total', String(best), y, 22);
  const blink = 0.6 + 0.4 * Math.sin(state.elapsed * 3);
  ctx.globalAlpha = blink;
  text(ctx, 'PRESS ENTER OR CLICK TO PLAY AGAIN', W / 2, 580, 28, PALETTE.good, 800);
  ctx.globalAlpha = 1;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
  }
  resize();
  window.addEventListener('resize', resize);

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const scale = Math.min(canvas.width / W, canvas.height / H);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
    backdrop(ctx, state);
    if (screen === SCREEN_TITLE) {
      drawTitle(ctx, state, best);
      return;
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      text(ctx, `ROUND ${state.round} / ${ROUND.count}`, 40, 44, 26, PALETTE.ink, 800, 'left');
      text(ctx, `SCORE  ${state.score}`, 330, 44, 26, PALETTE.accent, 800, 'left');
      text(ctx, `COMBO  ×${state.lastCombo.toFixed(1)}`, 560, 44, 22, PALETTE.chain, 700, 'left');
      text(ctx, `TOTAL  ${state.totalScore + state.score}`, 820, 44, 22, PALETTE.muted, 700, 'left');
      timerBar(ctx, state);
      text(ctx, `CHAIN  ${state.chain.length} WORDS`, W / 2, 200, 20, PALETTE.muted, 700);
      chainRow(ctx, state);
      requiredTile(ctx, state);
      typedLine(ctx, state);
      playButtons(ctx);
      rack(ctx, state);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(16, 24, 39, 0.78)';
        ctx.fillRect(0, 0, W, H);
        text(ctx, 'PAUSED', W / 2, 320, 64, PALETTE.ink, 800);
        text(ctx, 'Press P or click to keep playing', W / 2, 380, 22, PALETTE.muted, 600);
      }
      return;
    }
    if (screen === SCREEN_ROUND_END) {
      drawRoundEnd(ctx, state);
      return;
    }
    drawOver(ctx, state, best);
  }

  return { draw };
}

/** Clickable rectangles for a screen, in logical coordinates. `id` is 'rack-N' for a tile. */
export function hitAreas(screen, state) {
  if (screen === SCREEN_PLAY) {
    const areas = [
      { id: 'submit', ...BUTTONS.submit },
      { id: 'clear', ...BUTTONS.clear },
    ];
    for (let index = 0; index < RACK_SIZE; index += 1) {
      areas.push({ id: `rack-${index}`, x: rackX(index), y: RACK.y, w: RACK.size, h: RACK.size });
    }
    return areas;
  }
  return [];
}
