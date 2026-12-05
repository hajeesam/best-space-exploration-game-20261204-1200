// The screenshot scenes behind ?shot=cover|scan|danger|complete. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (point
// the nose at the target, burn while aligned, brake to stop inside scan range, hold the beam
// until the site lands), so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, angleDiff, logDiscovery } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const LIMIT_SECONDS = 600;
const STATION = { x: 210, y: 700, name: 'Pelabuhan' };
const STAR = { x: 1280, y: 700 };
const ROUTE_HOME = { x: 500, y: 1150 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Velocity controller: aim for a speed toward `target` proportional to the distance, so the
 * ship arrives and stops instead of overshooting. `cruise` caps the speed (low for holding
 * still over a scan site). Turns the nose toward the needed acceleration and burns while
 * aligned; rocks and the star push the desired velocity away from them.
 */
function flyControl(state, target, avoidRocks, cruise) {
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const d = Math.hypot(dx, dy);
  const maxSpeed = cruise || 230;
  let wantVx = 0;
  let wantVy = 0;
  if (d > 5) {
    const speed = Math.min(maxSpeed, d * 0.55);
    wantVx = (dx / d) * speed;
    wantVy = (dy / d) * speed;
  } else {
    wantVx = -ship.vx;
    wantVy = -ship.vy;
  }
  if (avoidRocks) {
    for (const rock of state.asteroids) {
      const rd = dist(ship.x, ship.y, rock.x, rock.y);
      if (rd < 110) {
        const push = (110 - rd) * 2.2;
        wantVx += ((ship.x - rock.x) / Math.max(1, rd)) * push;
        wantVy += ((ship.y - rock.y) / Math.max(1, rd)) * push;
      }
    }
  }
  const starD = dist(ship.x, ship.y, STAR.x, STAR.y);
  if (starD < 380) {
    const push = (380 - starD) * 1.2;
    wantVx += ((ship.x - STAR.x) / Math.max(1, starD)) * push;
    wantVy += ((ship.y - STAR.y) / Math.max(1, starD)) * push;
  }
  const accX = wantVx - ship.vx;
  const accY = wantVy - ship.vy;
  const accMag = Math.hypot(accX, accY);
  const desired = Math.atan2(accY, accX);
  const diff = angleDiff(ship.angle, desired);
  const turn = diff > 0.08 ? 1 : diff < -0.08 ? -1 : 0;
  const thrust = accMag > 18 && Math.abs(diff) < 0.7;
  const retro = accMag > 60 && Math.abs(diff) > 2.2;
  return { turn, thrust, retro, scan: false };
}

/**
 * Fly the route, scanning each site, scooping at Tethra when asked. `stopAt` names a site id
 * to stop scanning part-way through (for the scan scene); `stopProgress` is the fraction.
 * Returns the last site scanned, or null.
 */
function runRoute(world, siteIds, options) {
  const state = world.state;
  const opts = options || {};
  let lastScanned = null;
  const legs = siteIds.map((id) => state.sites.find((s) => s.id === id));
  for (const site of legs) {
    // Fly in until slow and inside scan range.
    for (let i = 0; i < 60 * 60; i += 1) {
      const d = dist(state.ship.x, state.ship.y, site.x, site.y);
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      if (d < site.radius + 45 && speed < 40) break;
      if (world.step(STEP, flyControl(state, site, opts.avoidRocks !== false), false) & EVENT_OVER) return lastScanned;
    }
    // Hold station over the site and keep the beam on until it lands (or the requested
    // fraction, for a still).
    for (let i = 0; i < 60 * 15; i += 1) {
      const control = flyControl(state, site, true, 50);
      control.scan = true;
      if (world.step(STEP, control, false) & EVENT_OVER) return lastScanned;
      if (site.scanned) {
        lastScanned = site;
        break;
      }
      if (opts.stopAt === site.id && site.progress >= (opts.stopProgress || 0.78)) return lastScanned;
    }
    if (opts.scoop && site.id === 'tethra') {
      // Hold in the helium clouds until the tanks are nearly full.
      for (let i = 0; i < 60 * 40; i += 1) {
        if (state.ship.fuel >= 95) break;
        const control = flyControl(state, site, true, 40);
        if (world.step(STEP, control, false) & EVENT_OVER) return lastScanned;
      }
    }
  }
  return lastScanned;
}

function flyTo(world, target, seconds, avoidRocks) {
  const state = world.state;
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.step(STEP, flyControl(state, target, avoidRocks !== false), false) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (cover, scan, danger or complete; any other name is cover)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'scan') {
    runRoute(world, ['vireo', 'kharis'], { stopAt: 'kharis', stopProgress: 0.78 });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'danger') {
    runRoute(world, ['vireo', 'kharis', 'tethra', 'mira2', 'ostro', 'drift'], { avoidRocks: false });
    // A flare warning, raised by the real flare clock, for the red banner.
    state.flare.mode = 'warn';
    state.flare.timer = 4;
    logDiscovery(state, 'PERINGATAN: flare matahari — menjauh dari Nusa-9!', 'warn');
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'complete') {
    runRoute(world, ['vireo', 'kharis', 'tethra', 'mira2', 'ostro', 'drift'], { scoop: true });
    flyTo(world, ROUTE_HOME, 30, true);
    // Fly home to Pelabuhan and let the dock catch the ship.
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, flyControl(state, STATION, true), false) & EVENT_OVER) break;
      if (state.over) break;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  // Cover: two sites mapped, mid-flight toward Tethra with a waypoint drawn.
  runRoute(world, ['vireo', 'kharis'], {});
  state.waypoint = { x: 1520, y: 360, label: 'Tethra' };
  flyTo(world, { x: 1520, y: 360 }, 2.5, true);
  return { screen: SCREEN_PLAY, best: 0 };
}
