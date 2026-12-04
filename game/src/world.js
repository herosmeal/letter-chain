// The game's rules and state, with no drawing and no browser in it: rounds, the 90-second
// clock, the word chain, scoring, the letter rack and validation. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { FIELD, LETTER_VALUE, MAX_WORD, PENALTY_SECONDS, RACK_SIZE, ROUND, SCORE, STEP } from './config.js';
import { WORDS, WORDS_BY_FIRST, WORD_SET } from './words.js';
import { pick } from './random.js';

export const EVENT_ACCEPT = 1;
export const EVENT_REJECT = 2;
export const EVENT_ROUND_END = 4;
export const EVENT_GAME_OVER = 8;
export const EVENT_TICK = 16;
export const EVENT_DEAD_END = 32;

/** What a rejected word was wrong about, for the feedback line. */
export const REJECT_REASON = {
  TOO_SHORT: 'too short — 3 letters or more',
  WRONG_START: 'must start with the glowing letter',
  NOT_A_WORD: 'not in the word list',
  ALREADY_USED: 'already used in this round',
};

const RACK_LETTERS = 'abcdefghijklmnopqrstuvwxyz';

function scoreWord(word, chainLength) {
  let rarity = 0;
  for (let index = 0; index < word.length; index += 1) rarity += LETTER_VALUE[word[index]] ?? 1;
  const combo = Math.min(SCORE.comboCap, 1 + SCORE.comboStep * (chainLength - 1));
  return {
    points: Math.round((word.length * SCORE.perLetter + rarity * SCORE.rarityPerPoint) * combo),
    combo,
    rarity,
  };
}

export function createWorld(random) {
  const state = {
    round: 1,
    timeLeft: ROUND.seconds,
    score: 0,
    totalScore: 0,
    chain: [],
    used: new Set(),
    typed: '',
    rack: [],
    required: '',
    startWord: '',
    message: '',
    messageKind: '',
    shake: 0,
    lastGain: 0,
    lastCombo: 1,
    roundWords: 0,
    roundBest: '',
    roundBestPoints: 0,
    roundBestCombo: 1,
    penalties: 0,
    rounds: [],
    bestWord: '',
    bestWordPoints: 0,
    totalWords: 0,
    deadEnds: 0,
    elapsed: 0,
  };

  function dealRack() {
    state.rack = [];
    for (let index = 0; index < RACK_SIZE; index += 1) {
      state.rack.push(RACK_LETTERS[Math.floor(random() * RACK_LETTERS.length)]);
    }
    // The rack always holds the letter the chain needs next, so clicking can always spell on.
    state.rack[Math.floor(random() * RACK_SIZE)] = state.required;
  }

  function dealStartWord() {
    const word = pick(random, WORDS);
    state.startWord = word;
    state.chain = [word];
    state.used = new Set([word]);
    state.required = word[word.length - 1];
    state.typed = '';
    dealRack();
  }

  function resetRound() {
    state.timeLeft = ROUND.seconds;
    state.score = 0;
    state.roundWords = 0;
    state.roundBest = '';
    state.roundBestPoints = 0;
    state.roundBestCombo = 1;
    state.penalties = 0;
    state.message = '';
    state.messageKind = '';
    state.shake = 0;
    state.lastGain = 0;
    dealStartWord();
  }

  function resetGame() {
    state.round = 1;
    state.totalScore = 0;
    state.rounds = [];
    state.bestWord = '';
    state.bestWordPoints = 0;
    state.totalWords = 0;
    state.deadEnds = 0;
    resetRound();
  }

  function reject(reason) {
    state.message = reason;
    state.messageKind = 'bad';
    state.shake = 0.45;
    state.timeLeft = Math.max(0, state.timeLeft - PENALTY_SECONDS);
    state.penalties += 1;
    state.typed = '';
    return EVENT_REJECT;
  }

  /** Try to play the typed word. Returns event flags. */
  function submitWord() {
    const word = state.typed.trim().toLowerCase();
    if (word.length < 3) return reject(REJECT_REASON.TOO_SHORT);
    if (word[0] !== state.required) return reject(REJECT_REASON.WRONG_START);
    if (!WORD_SET.has(word)) return reject(REJECT_REASON.NOT_A_WORD);
    if (state.used.has(word)) return reject(REJECT_REASON.ALREADY_USED);
    const chainLength = state.chain.length;
    const scored = scoreWord(word, chainLength);
    state.chain.push(word);
    state.used.add(word);
    state.score += scored.points;
    state.totalWords += 1;
    state.roundWords += 1;
    state.lastGain = scored.points;
    state.lastCombo = scored.combo;
    if (scored.points > state.roundBestPoints) {
      state.roundBest = word;
      state.roundBestPoints = scored.points;
      state.roundBestCombo = scored.combo;
    }
    if (scored.points > state.bestWordPoints) {
      state.bestWord = word;
      state.bestWordPoints = scored.points;
    }
    state.message = `+${scored.points}  ·  ${word.toUpperCase()}  ·  combo x${scored.combo.toFixed(1)}`;
    state.messageKind = 'good';
    state.required = word[word.length - 1];
    state.typed = '';
    dealRack();
    // Dead end: no unused word starts with the letter the chain now needs. Deal a fresh
    // start word instead of stranding the player; the combo restarts with it.
    const followers = WORDS_BY_FIRST.get(state.required) ?? [];
    if (!followers.some((candidate) => !state.used.has(candidate))) {
      state.deadEnds += 1;
      dealStartWord();
      state.message = `Dead end on “${state.required.toUpperCase()}” — fresh start word!`;
      state.messageKind = 'good';
      return EVENT_ACCEPT | EVENT_DEAD_END;
    }
    return EVENT_ACCEPT;
  }

  function endRound() {
    state.rounds.push({
      round: state.round,
      score: state.score,
      words: state.roundWords,
      best: state.roundBest,
      bestPoints: state.roundBestPoints,
      bestCombo: state.roundBestCombo,
      penalties: state.penalties,
    });
    state.totalScore += state.score;
    if (state.round >= ROUND.count) return EVENT_GAME_OVER;
    state.round += 1;
    resetRound();
    return EVENT_ROUND_END;
  }

  /**
   * One fixed step. With `running` false (the title screen's backdrop) only the clock for
   * animations advances; the round timer does not run.
   */
  function step(dt, running = true) {
    let events = 0;
    state.elapsed += dt;
    if (!running) {
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
      return 0;
    }
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    const whole = Math.ceil(state.timeLeft);
    if (whole !== step.lastWhole) {
      step.lastWhole = whole;
      if (whole <= 5 && whole > 0) events |= EVENT_TICK;
    }
    // Epsilon: repeated 1/60 subtractions leave a tiny positive residue instead of
    // exactly zero, so the round would never end without this.
    if (state.timeLeft <= 1e-6) {
      state.timeLeft = 0;
      events |= endRound();
    }
    return events;
  }
  step.lastWhole = ROUND.seconds;

  /** A letter typed or clicked: append it to the current word (up to MAX_WORD). */
  function typeLetter(letter) {
    if (state.typed.length >= MAX_WORD) return;
    state.typed += letter;
    state.message = '';
  }

  function backspace() {
    state.typed = state.typed.slice(0, -1);
  }

  function clearTyped() {
    state.typed = '';
    state.message = '';
  }

  resetGame();
  return { state, resetGame, resetRound, submitWord, typeLetter, backspace, clearTyped, step, scoreWord };
}
