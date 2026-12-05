// Scanning: hold near a site (or an anomaly) and press scan, and the survey beam works
// through its progress while the ship stays slow and inside range. A finished site lands its
// finding in the cargo hold, raises the Atlas, and writes the discovery into the log. The
// Drift's wreck hands over the Scanner Mk-II, which makes every later scan faster and longer
// ranged — a discovery that changes the next leg of the route.
import { ANOMALY, FUEL, SCAN } from './config.js';
import { EVENT_ANOMALY, EVENT_SCAN, logDiscovery } from './world.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function scanRange(site, scannerMk2) {
  return site.radius + SCAN.rangePad * (scannerMk2 ? 1.5 : 1);
}

/** The nearest scannable thing in range, or null: a site first, then an active anomaly. */
export function scanTarget(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SCAN.maxSpeed) return null;
  for (const site of state.sites) {
    if (!site.scanned && dist(ship.x, ship.y, site.x, site.y) < scanRange(site, state.scannerMk2)) {
      return { kind: 'site', body: site };
    }
  }
  for (const anomaly of state.anomalies) {
    if (anomaly.active && !anomaly.scanned && dist(ship.x, ship.y, anomaly.x, anomaly.y) < 120) {
      return { kind: 'anomaly', body: anomaly };
    }
  }
  return null;
}

/**
 * Advance one fixed step of scanning. `wantScan` is the scan key held down. Returns event
 * flags; the world owns the clock and the hull, this owns only the beam.
 */
export function stepScan(state, dt, wantScan, harmless) {
  const ship = state.ship;
  const target = scanTarget(state);
  let events = 0;
  if (!target || !wantScan) {
    // The beam cools off when it is not held on a target.
    for (const site of state.sites) {
      if (!site.scanned && site.progress > 0) site.progress = Math.max(0, site.progress - dt * 0.15);
    }
    return 0;
  }
  const duration = target.kind === 'anomaly'
    ? SCAN.anomalyDuration
    : SCAN.duration * (state.scannerMk2 ? 0.6 : 1);
  const body = target.body;
  body.progress += dt / duration;
  ship.fuel = Math.max(0, ship.fuel - FUEL.scanBurn * dt);
  if (body.progress >= 1) {
    body.progress = 1;
    if (target.kind === 'site') {
      body.scanned = true;
      state.cargo.push({ find: body.find, value: body.value, site: body.name });
      logDiscovery(state, `${body.name}: ${body.site} — ${body.find} (+${body.value} Cr)`, 'find');
      if (body.id === 'drift') {
        state.scannerMk2 = true;
        logDiscovery(state, 'Scanner Mk-II terpasang — jangkauan & kecepatan scan naik.', 'find');
      }
      events |= EVENT_SCAN;
    } else {
      body.scanned = true;
      body.active = false;
      state.credits += ANOMALY.bonus;
      state.earned += ANOMALY.bonus;
      logDiscovery(state, `Anomali terpecahkan: sinyal kuno (+${ANOMALY.bonus} Cr).`, 'find');
      events |= EVENT_ANOMALY;
    }
  }
  return events;
}
