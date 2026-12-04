// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot that types
// real chain words from the word list, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { ROUND, STEP } from './config.js';
import { WORDS_BY_FIRST } from './words.js';
import { createRandom } from './random.js';
import { EVENT_GAME_OVER, EVENT_ROUND_END } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 25;
const END_LIMIT_SECONDS = 600;

/** The autopilot's word in progress, one letter typed per step. */
function createPilot(world, random) {
  let word = '';
  let typed = 0;
  let pause = 0;

  function choose() {
    const state = world.state;
    const followers = (WORDS_BY_FIRST.get(state.required) ?? []).filter((candidate) => !state.used.has(candidate));
    if (followers.length === 0) return null;
    return followers[Math.floor(random() * followers.length)];
  }

  return {
    step() {
      const state = world.state;
      if (pause > 0) {
        pause -= 1;
        return;
      }
      if (word === '') {
        word = choose();
        typed = 0;
        if (word === null) return;
      }
      if (typed < word.length) {
        world.typeLetter(word[typed]);
        typed += 1;
      } else {
        world.submitWord();
        word = '';
        pause = 30;
      }
    },
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world, seed) {
  world.resetGame();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const pilot = createPilot(world, createRandom((seed ?? 1) + 7));
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    pilot.step();
    const events = world.step(STEP, true);
    if (name === 'play') continue;
    if (events & EVENT_ROUND_END) return { screen: SCREEN_ROUND_END, best: world.state.totalScore };
    if (events & EVENT_GAME_OVER) return { screen: SCREEN_OVER, best: world.state.totalScore };
  }
  return { screen: SCREEN_PLAY, best: world.state.totalScore };
}
