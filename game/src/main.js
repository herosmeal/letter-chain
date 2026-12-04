// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, round-end and game over.
//
// ?seed=N fixes the dealing. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ACCEPT, EVENT_GAME_OVER, EVENT_REJECT, EVENT_ROUND_END, EVENT_TICK } from './world.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_PAUSE, ACTION_SUBMIT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, hitAreas, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, seed);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each word.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.resetGame();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Round 1 of 3. Your first word must start with ${world.state.required.toUpperCase()}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.totalScore > best) {
      best = world.state.totalScore;
      saveBest(best);
    }
    announce(`Game over. Total score ${world.state.totalScore}. Best ${best}.`);
  }

  /** Resolve a click (CSS pixels) to a logical position and act on what it hit. */
  function handleClick(click) {
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const x = (click.x - (rect.width - FIELD.width * scale) / 2) / scale;
    const y = (click.y - (rect.height - FIELD.height * scale) / 2) / scale;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_ROUND_END) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) startGame();
      else {
        screen = SCREEN_PLAY;
        announce(`Round ${world.state.round}. Your word must start with ${world.state.required.toUpperCase()}.`);
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    for (const area of hitAreas(screen, world.state)) {
      if (x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h) {
        if (area.id === 'submit') submitTyped();
        else if (area.id === 'clear') world.clearTyped();
        else if (area.id.startsWith('rack-')) {
          const index = Number.parseInt(area.id.slice(5), 10);
          world.typeLetter(world.state.rack[index]);
        }
        return;
      }
    }
  }

  function submitTyped() {
    const events = world.submitWord();
    if (events & EVENT_ACCEPT) {
      audio.accept(world.state.lastCombo);
      announce(world.state.message);
    } else if (events & EVENT_REJECT) {
      audio.reject();
      announce(`Rejected. ${world.state.message}. Minus 3 seconds.`);
    }
  }

  function handleActions() {
    for (const click of input.takeClicks()) handleClick(click);
    const letters = input.takeLetters();
    if (letters && screen === SCREEN_PLAY) {
      audio.unlock();
      for (const letter of letters) {
        if (letter === '\b') world.backspace();
        else world.typeLetter(letter);
      }
    }
    const actions = input.takeActions();
    // Enter sets both CONFIRM and SUBMIT: a press that starts (or resumes) the game must not
    // also submit an empty word in the same frame and cost a penalty.
    let justStarted = false;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      justStarted = true;
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_ROUND_END) {
      screen = SCREEN_PLAY;
      justStarted = true;
      announce(`Round ${world.state.round}. Your word must start with ${world.state.required.toUpperCase()}.`);
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      justStarted = true;
      announce('Playing.');
    }
    if (actions & ACTION_SUBMIT && screen === SCREEN_PLAY && !justStarted) submitTyped();
    if (actions & ACTION_CLEAR && screen === SCREEN_PLAY) world.clearTyped();
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, false);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, true);
    if (events & EVENT_TICK) audio.tick();
    if (events & EVENT_ROUND_END) {
      audio.fanfare();
      screen = SCREEN_ROUND_END;
      announce(`Round over. Score ${world.state.rounds[world.state.rounds.length - 1].score}. Total ${world.state.totalScore}.`);
    } else if (events & EVENT_GAME_OVER) {
      audio.fanfare();
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Debug handle for automated checks (screenshots, play-through tests): read-only view of
  // the world and the current screen. It changes nothing about the game.
  window.__letterChain = { world, screen: () => screen };

  announce('Letter Chain. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
