// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. Screens: title, play,
// paused, game over, win.
//
// ?seed=N fixes the island layout. ?shot=day|night|build|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_WIN } from './world.js';
import {
  ACTION_ATTACK, ACTION_BUILD_BENCH, ACTION_BUILD_FIRE, ACTION_BUILD_WALL,
  ACTION_CONFIRM, ACTION_EAT, ACTION_PAUSE, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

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
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.darkness());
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
  // The world step's input, rebuilt every frame from keyboard + mouse.
  const stepInput = { mx: 0, my: 0, gather: false, attack: false, eat: false, build: null, selectBuild: null };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood, stone and berries before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `You survived! Score ${world.state.score}.` : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  // Mouse click during play: gather the resource under the cursor when close
  // enough, otherwise swing the axe toward the click.
  function handleClick() {
    if (screen !== SCREEN_PLAY) return;
    const pt = input.pointer();
    const camX = Math.min(Math.max(world.state.player.x - 640, 0), 2560 - 1280);
    const camY = Math.min(Math.max(world.state.player.y - 360, 0), 1600 - 720);
    const wx = pt.x + camX;
    const wy = pt.y + camY;
    const res = world.nearestResource(wx, wy, 40);
    const p = world.state.player;
    if (res && Math.hypot(p.x - res.x, p.y - res.y) < 130) {
      stepInput.gather = true; // one frame of gathering; holding E is the steady way
      return;
    }
    const dx = wx - p.x;
    const dy = wy - p.y;
    const len = Math.hypot(dx, dy) || 1;
    p.faceX = dx / len;
    p.faceY = dy / len;
    stepInput.attack = true;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (input.takeClick()) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else handleClick();
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_ATTACK) stepInput.attack = true;
      if (actions & ACTION_EAT) stepInput.eat = true;
      if (actions & ACTION_BUILD_FIRE) { stepInput.build = 'campfire'; stepInput.selectBuild = 'campfire'; }
      if (actions & ACTION_BUILD_WALL) { stepInput.build = 'wall'; stepInput.selectBuild = 'wall'; }
      if (actions & ACTION_BUILD_BENCH) { stepInput.build = 'workbench'; stepInput.selectBuild = 'workbench'; }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // A living backdrop behind the title: the island idles in the morning.
      world.step(STEP, { mx: 0, my: 0, gather: false, attack: false, eat: false, build: null, selectBuild: null });
      return;
    }
    const mv = input.move();
    stepInput.mx = mv.x;
    stepInput.my = mv.y;
    stepInput.gather = stepInput.gather || input.gatherHeld();
    const events = world.step(STEP, stepInput);
    stepInput.attack = false;
    stepInput.eat = false;
    stepInput.build = null;
    stepInput.selectBuild = null;
    stepInput.gather = false;
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_HIT) announce(`A wolf bit you! Health ${Math.ceil(world.state.player.hp)}.`);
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
    renderer.draw(world.state, screen, best, world.darkness());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Isle. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
