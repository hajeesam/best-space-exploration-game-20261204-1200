// The game's rules and state, with no drawing and no browser in it: the survey ship (thrust,
// drift and light gravity), the six survey sites, the asteroid field, solar flares and the
// radiation zone, fuel / hull / credits, the discovery log, the Atlas and the score. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound.
import {
  ANOMALY, ASTEROID_FIELD, FLARE, FUEL, HULL, MISSION_TIME, SCAN, SCORE, SHIP,
  SITES, STAR, STATION, WORLD,
} from './config.js';
import { stepScan } from './scan.js';

export const EVENT_HIT = 1;
export const EVENT_SCAN = 2;
export const EVENT_OVER = 4;
export const EVENT_FLARE = 8;
export const EVENT_ANOMALY = 16;
export const EVENT_DOCK = 32;

const TWO_PI = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}

/** Append a line to the discovery log, newest last, keeping the last forty. */
export function logDiscovery(state, text, kind) {
  state.log.push({ t: state.elapsed, text, kind: kind || 'info' });
  if (state.log.length > 40) state.log.shift();
}

/** Mission clock as T+MM:SS. */
export function clockText(elapsed) {
  const total = Math.max(0, Math.floor(elapsed));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${m}:${s}`;
}

/** Countdown clock as MM:SS. */
export function countdownText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function createWorld(random) {
  const ship = {
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: FUEL.start, hull: HULL.max,
    invulnerable: 0, thrusting: false, braking: false, scooping: false,
  };
  const sites = SITES.map((s) => ({ ...s, scanned: false, progress: 0 }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID_FIELD.count; i += 1) {
    asteroids.push({ x: 0, y: 0, vx: 0, vy: 0, r: 10, rot: 0, spin: 0 });
  }
  const anomalies = [];
  for (let i = 0; i < ANOMALY.count; i += 1) {
    anomalies.push({ active: false, x: 0, y: 0, scanned: false, progress: 0, id: i });
  }
  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 0.6 + random() * 1.7, phase: random() * TWO_PI });
  }
  const nebulae = [];
  for (let i = 0; i < 8; i += 1) {
    nebulae.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 260 + random() * 320, hue: random() });
  }
  const state = {
    ship, sites, asteroids, anomalies, stars, nebulae,
    elapsed: 0, timeLeft: MISSION_TIME, credits: 0, cargo: [],
    log: [], flare: { mode: 'none', timer: 0, nextAt: FLARE.firstAt },
    anomalyNext: ANOMALY.firstAt, anomalySpawned: 0,
    waypoint: null, docked: false, over: null, score: 0, earned: 0,
    damageTaken: false, scannerMk2: false, flareFlash: 0, inRadiation: false,
  };

  function reset() {
    ship.x = STATION.x + 70;
    ship.y = STATION.y + 30;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = FUEL.start;
    ship.hull = HULL.max;
    ship.invulnerable = 0;
    ship.thrusting = false;
    ship.braking = false;
    ship.scooping = false;
    for (const site of sites) {
      site.scanned = false;
      site.progress = 0;
    }
    for (const rock of asteroids) {
      const a = random() * TWO_PI;
      const d = Math.sqrt(random()) * (ASTEROID_FIELD.radius - 30);
      rock.x = ASTEROID_FIELD.x + Math.cos(a) * d;
      rock.y = ASTEROID_FIELD.y + Math.sin(a) * d;
      const va = random() * TWO_PI;
      const vs = 6 + random() * 14;
      rock.vx = Math.cos(va) * vs;
      rock.vy = Math.sin(va) * vs;
      rock.r = 9 + random() * 13;
      rock.rot = random() * TWO_PI;
      rock.spin = (random() - 0.5) * 0.6;
    }
    for (const anomaly of anomalies) {
      anomaly.active = false;
      anomaly.scanned = false;
      anomaly.progress = 0;
    }
    state.elapsed = 0;
    state.timeLeft = MISSION_TIME;
    state.credits = 0;
    state.cargo = [];
    state.log = [];
    state.flare.mode = 'none';
    state.flare.timer = 0;
    state.flare.nextAt = FLARE.firstAt;
    state.anomalyNext = ANOMALY.firstAt;
    state.anomalySpawned = 0;
    state.waypoint = null;
    state.docked = false;
    state.over = null;
    state.score = 0;
    state.earned = 0;
    state.damageTaken = false;
    state.scannerMk2 = false;
    state.flareFlash = 0;
    state.inRadiation = false;
    logDiscovery(state, 'KSS Cakrawala berangkat dari Pelabuhan.', 'info');
    logDiscovery(state, 'Tujuan: pindai 6 situs, lalu kembali ke Stasiun.', 'goal');
  }

  function surveyedCount() {
    let n = 0;
    for (const site of sites) if (site.scanned) n += 1;
    return n;
  }

  function surveyPercent() {
    return Math.round((surveyedCount() / sites.length) * 100);
  }

  function damageHull(amount) {
    ship.hull = Math.max(0, ship.hull - amount);
    state.damageTaken = true;
  }

  function finishScore() {
    let score = surveyedCount() * SCORE.perSite + state.earned;
    score += Math.round(ship.fuel) * SCORE.fuelBonus;
    score += Math.round(Math.max(0, state.timeLeft)) * SCORE.timeBonus;
    if (!state.damageTaken) score += SCORE.noDamageBonus;
    return score;
  }

  function endMission(kind) {
    if (state.over) return EVENT_OVER;
    state.over = kind;
    state.score = finishScore();
    return EVENT_OVER;
  }

  function spawnAnomaly() {
    const slot = anomalies[state.anomalySpawned];
    if (!slot) return;
    // Somewhere off the beaten path, never inside the star's radiation ring.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 20; tries += 1) {
      x = 260 + random() * (WORLD.width - 520);
      y = 180 + random() * (WORLD.height - 360);
      if (dist(x, y, STAR.x, STAR.y) > STAR.radiation + 120) break;
    }
    slot.x = x;
    slot.y = y;
    slot.active = true;
    state.anomalySpawned += 1;
    state.anomalyNext = state.anomalySpawned === 1 ? ANOMALY.secondAt : Infinity;
    logDiscovery(state, 'Anomali: sinyal berulang terdeteksi di sektor ini.', 'warn');
  }

  function dockAtStation() {
    let sold = 0;
    for (const item of state.cargo) sold += item.value;
    if (sold > 0) {
      state.credits += sold;
      state.earned += sold;
      logDiscovery(state, `Pelabuhan: temuan dijual +${sold} Cr.`, 'sale');
      state.cargo = [];
    }
    const missing = FUEL.capacity - ship.fuel;
    if (missing > 0.5) {
      const affordable = Math.min(missing, state.credits / FUEL.stationPrice);
      if (affordable > 0.5) {
        const cost = Math.ceil(affordable * FUEL.stationPrice);
        state.credits -= cost;
        ship.fuel = Math.min(FUEL.capacity, ship.fuel + affordable);
        logDiscovery(state, `Pelabuhan: isi fuel ${Math.round(affordable)} unit (-${cost} Cr).`, 'sale');
      }
    }
    state.docked = true;
    if (surveyedCount() === sites.length && ship.fuel >= 1) {
      logDiscovery(state, 'Atlas 100% — KSS Cakrawala kembali ke Pelabuhan. Misi selesai!', 'win');
      return endMission('win');
    }
    if (surveyedCount() === sites.length) {
      logDiscovery(state, 'Atlas 100% — fuel habis, misi tidak bisa diselesaikan.', 'warn');
    }
    return EVENT_DOCK;
  }

  function stepShip(dt, control) {
    if (control.turn !== 0) ship.angle += control.turn * SHIP.turnRate * dt;
    ship.thrusting = false;
    ship.braking = false;
    if (control.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
      ship.fuel = Math.max(0, ship.fuel - FUEL.thrustBurn * dt);
      ship.thrusting = true;
    }
    if (control.retro && ship.fuel > 0) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 1) {
        ship.vx -= (ship.vx / speed) * SHIP.retro * dt;
        ship.vy -= (ship.vy / speed) * SHIP.retro * dt;
        ship.fuel = Math.max(0, ship.fuel - FUEL.retroBurn * dt);
        ship.braking = true;
      }
    }
    // Light gravity from the star and the gas giant: felt when passing close.
    const pull = (bx, by, strength, reach) => {
      const d = dist(ship.x, ship.y, bx, by);
      if (d < reach && d > 40) {
        const a = Math.min(60, strength / d);
        ship.vx += ((bx - ship.x) / d) * a * dt;
        ship.vy += ((by - ship.y) / d) * a * dt;
      }
    };
    pull(STAR.x, STAR.y, 12000, 560);
    pull(1520, 360, 8000, 380);
    const damp = Math.exp(-SHIP.drag * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > WORLD.width - 20) { ship.x = WORLD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > WORLD.height - 20) { ship.y = WORLD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.4; }
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  }

  function stepFlare(dt) {
    const flare = state.flare;
    if (flare.mode === 'none') {
      if (state.elapsed >= flare.nextAt) {
        flare.mode = 'warn';
        flare.timer = FLARE.warnSeconds;
        logDiscovery(state, 'PERINGATAN: flare matahari — menjauh dari Nusa-9!', 'warn');
        return EVENT_FLARE;
      }
      return 0;
    }
    flare.timer -= dt;
    if (flare.mode === 'warn' && flare.timer <= 0) {
      flare.mode = 'active';
      flare.timer = FLARE.activeSeconds;
      state.flareFlash = 1;
      const d = dist(ship.x, ship.y, STAR.x, STAR.y);
      if (d < FLARE.danger) {
        damageHull(HULL.flareHit);
        for (const site of sites) site.progress *= 0.5;
        logDiscovery(state, `Flare menghantam kapal! Hull -${HULL.flareHit}.`, 'bad');
        return EVENT_FLARE | EVENT_HIT;
      }
      logDiscovery(state, 'Flare matahari menyapu sektor — kapal aman.', 'info');
      return EVENT_FLARE;
    }
    if (flare.mode === 'active' && flare.timer <= 0) {
      flare.mode = 'none';
      flare.nextAt = state.elapsed + FLARE.gapMin + random() * (FLARE.gapMax - FLARE.gapMin);
    }
    return 0;
  }

  function stepHazards(dt) {
    let events = 0;
    // Radiation ring around the star: log once per entry, not every half second.
    const inRadiation = dist(ship.x, ship.y, STAR.x, STAR.y) < STAR.radiation;
    if (inRadiation) {
      damageHull(HULL.radiationPerSecond * dt);
      if (!state.inRadiation) logDiscovery(state, 'Zona radiasi — hull terkikis!', 'bad');
    }
    state.inRadiation = inRadiation;
    // Asteroids drift and wrap inside their field.
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.spin * dt;
      const d = dist(rock.x, rock.y, ASTEROID_FIELD.x, ASTEROID_FIELD.y);
      if (d > ASTEROID_FIELD.radius) {
        const a = angleTo(rock.x, rock.y, ASTEROID_FIELD.x, ASTEROID_FIELD.y);
        rock.vx = Math.cos(a) * 12;
        rock.vy = Math.sin(a) * 12;
      }
      if (ship.invulnerable === 0 && dist(ship.x, ship.y, rock.x, rock.y) < SHIP.radius + rock.r) {
        damageHull(HULL.asteroidHit);
        ship.invulnerable = SHIP.invulnerable;
        const a = angleTo(rock.x, rock.y, ship.x, ship.y);
        rock.vx = Math.cos(a) * 40;
        rock.vy = Math.sin(a) * 40;
        ship.vx += Math.cos(a) * 60;
        ship.vy += Math.sin(a) * 60;
        logDiscovery(state, `Tabrakan asteroid! Hull -${HULL.asteroidHit}.`, 'bad');
        events |= EVENT_HIT;
      }
    }
    if (state.flareFlash > 0) state.flareFlash = Math.max(0, state.flareFlash - dt * 1.5);
    return events;
  }

  function stepStation(dt) {
    const d = dist(ship.x, ship.y, STATION.x, STATION.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    const wasDocked = state.docked;
    state.docked = d < STATION.dock && speed < 80;
    if (state.docked && !wasDocked) return dockAtStation();
    return 0;
  }

  function stepScoop(dt) {
    // Slow free refuel while holding near Tethra's helium clouds.
    const tethra = sites[2];
    const speed = Math.hypot(ship.vx, ship.vy);
    ship.scooping = false;
    if (dist(ship.x, ship.y, tethra.x, tethra.y) < tethra.radius + 60 && speed < 60 && ship.fuel < FUEL.capacity) {
      ship.fuel = Math.min(FUEL.capacity, ship.fuel + FUEL.scoopRate * dt);
      ship.scooping = true;
    }
  }

  /**
   * One fixed step. `control` is { turn, thrust, retro, scan }. With `harmless` set (the
   * title screen's backdrop) the ship drifts and the clock runs, but nothing can end the run.
   */
  function step(dt, control, harmless) {
    let events = 0;
    if (state.over) return 0;
    state.elapsed += dt;
    if (!harmless) state.timeLeft = Math.max(0, MISSION_TIME - state.elapsed);
    stepShip(dt, control);
    if (harmless) return 0;
    stepScoop(dt);
    events |= stepFlare(dt);
    events |= stepHazards(dt);
    events |= stepScan(state, dt, control.scan, harmless);
    events |= stepStation(dt);
    if (state.anomalySpawned < ANOMALY.count && state.elapsed >= state.anomalyNext) spawnAnomaly();
    if (state.over === null) {
      if (ship.hull <= 0) {
        logDiscovery(state, 'Hull hancur — KSS Cakrawala hilang di sektor Nusa-9.', 'bad');
        events |= endMission('hull');
      } else if (state.timeLeft <= 0) {
        logDiscovery(state, 'Waktu misi habis — ekspedisi berakhir.', 'warn');
        events |= endMission('time');
      }
    }
    return events;
  }

  /** Rough cost of flying to the waypoint: seconds and fuel, at cruise speed. */
  function waypointEstimate() {
    if (!state.waypoint) return null;
    const d = dist(ship.x, ship.y, state.waypoint.x, state.waypoint.y);
    const seconds = d / 190;
    return { seconds, fuel: seconds * FUEL.thrustBurn * 0.7 };
  }

  reset();
  return {
    state, reset, step, surveyedCount, surveyPercent, logDiscovery, angleTo, angleDiff,
    waypointEstimate,
  };
}
