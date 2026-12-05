// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, sector map, paused and mission over.
//
// ?seed=N fixes the star pattern, the asteroids and the flare schedule. ?shot=cover|scan|
// danger|complete (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ANOMALY, EVENT_FLARE, EVENT_HIT, EVENT_OVER, EVENT_SCAN } from './world.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { HUD_BUTTONS, createRenderer, SCREEN_MAP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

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
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.waypointEstimate());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let scanTick = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  /** Convert a pointer position to world coordinates through the camera. */
  function pointerToWorld(clientX, clientY) {
    const logical = renderer.toLogical(clientX, clientY);
    const camX = Math.min(WORLD.width - VIEW.width, Math.max(0, world.state.ship.x - VIEW.width / 2));
    const camY = Math.min(WORLD.height - VIEW.height, Math.max(0, world.state.ship.y - VIEW.height / 2));
    return { x: logical.x + camX, y: logical.y + camY, logical };
  }

  function setWaypointFromClick(clientX, clientY) {
    const point = pointerToWorld(clientX, clientY);
    // Snap to the nearest body within 120 world units, else drop a free waypoint.
    let target = null;
    let targetDist = 120;
    const bodies = [...world.state.sites, { x: 210, y: 700, name: 'Pelabuhan' }];
    for (const body of bodies) {
      const d = Math.hypot(point.x - body.x, point.y - body.y);
      if (d < targetDist) {
        targetDist = d;
        target = body;
      }
    }
    if (target) {
      world.state.waypoint = { x: target.x, y: target.y, label: target.name };
      announce(`Waypoint: ${target.name}.`);
    } else {
      world.state.waypoint = { x: point.x, y: point.y, label: 'Waypoint' };
    }
  }

  function hudButtonAt(clientX, clientY) {
    const logical = renderer.toLogical(clientX, clientY);
    for (const button of HUD_BUTTONS) {
      if (logical.x >= button.x && logical.x <= button.x + button.w && logical.y >= button.y && logical.y <= button.y + button.h) {
        return button.id;
      }
    }
    return null;
  }

  let scanButtonUntil = 0;

  const input = createInput(
    canvas,
    (clientX, clientY) => {
      if (screen === SCREEN_PLAY) setWaypointFromClick(clientX, clientY);
      else if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    },
    (clientX, clientY) => {
      const hit = hudButtonAt(clientX, clientY);
      if (!hit) return false;
      if (screen !== SCREEN_PLAY) return true;
      if (hit === 'pause') {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (hit === 'map') {
        screen = SCREEN_MAP;
        announce('Sector map.');
      } else if (hit === 'scan') {
        // Hold the beam for a second, as if the scan key were held down.
        scanButtonUntil = performance.now() + 1000;
      }
      return true;
    },
  );

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey the six sites, then return to Pelabuhan.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (world.state.over === 'win') audio.fanfare();
    announce(world.state.over === 'win'
      ? `Mission complete. Score ${world.state.score}.`
      : `Expedition over. Score ${world.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_MAP && screen === SCREEN_PLAY) {
      screen = SCREEN_MAP;
      announce('Sector map.');
    } else if (actions & (ACTION_MAP | ACTION_CONFIRM) && screen === SCREEN_MAP) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_TITLE) startGame();
  }

  function control() {
    return {
      turn: input.turn(),
      thrust: input.thrusting(),
      retro: input.braking(),
      scan: input.scanning() || performance.now() < scanButtonUntil,
    };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, retro: false, scan: false }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, control(), false);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      audio.thud();
      announce(`Hull ${Math.round(world.state.ship.hull)}%.`);
    }
    if (events & EVENT_SCAN) {
      audio.discovery();
      announce('Discovery logged.');
    }
    if (events & EVENT_ANOMALY) audio.discovery();
    if (events & EVENT_FLARE) audio.alarm();
    const target = world.state.sites.find((s) => !s.scanned && s.progress > 0.05);
    if (target) {
      scanTick -= STEP;
      if (scanTick <= 0) {
        audio.tick();
        scanTick = 0.25;
      }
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
    renderer.draw(world.state, screen, best, world.waypointEstimate());
  }

  // Leaving the tab pauses a running game rather than letting the mission clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // R restarts from the over screen.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && screen === SCREEN_OVER) startGame();
  });

  announce('Astra Surveyor. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
