// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 viewport
// follows the ship across the 2560x1440 sector and is scaled to fit the window, the margin
// filled with the backdrop colour. Planets, the star, the ship and the asteroids are all drawn
// from code — circles, gradients and paths, no image files. The HUD keeps every number big and
// high-contrast so the frame still reads when it is shrunk to a contact sheet.
import {
  ASTEROID_FIELD, FONT, PALETTE, RANKS, SCAN, STAR, STATION, VIEW, WORLD,
} from './config.js';
import { clockText, countdownText } from './world.js';
import { scanTarget } from './scan.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TWO_PI = Math.PI * 2;

/** HUD buttons, in logical coordinates; main.js hit-tests pointer clicks against these. */
export const HUD_BUTTONS = [
  { id: 'scan', label: 'SCAN', x: 1006, y: 12, w: 82, h: 40 },
  { id: 'map', label: 'PETA', x: 1096, y: 12, w: 72, h: 40 },
  { id: 'pause', label: 'JEDA', x: 1176, y: 12, w: 72, h: 40 },
];

function rankFor(score) {
  for (const rank of RANKS) if (score >= rank.min) return rank.name;
  return 'Cadet';
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  /** Canvas CSS pixels to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function textPlain(value, x, y, size, color, align, baseline) {
    if (!fonts.has(-size)) fonts.set(-size, `${size}px ${FONT}`);
    context.font = fonts.get(-size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, TWO_PI);
    context.fill();
  }

  function ring(x, y, r, color, width) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.arc(x, y, r, 0, TWO_PI);
    context.stroke();
  }

  function updateCamera(state) {
    cam.x = Math.min(WORLD.width - VIEW.width, Math.max(0, state.ship.x - VIEW.width / 2));
    cam.y = Math.min(WORLD.height - VIEW.height, Math.max(0, state.ship.y - VIEW.height / 2));
  }

  function drawNebulae(state) {
    for (const neb of state.nebulae) {
      const hue = neb.hue < 0.33 ? '80, 60, 160' : neb.hue < 0.66 ? '40, 90, 140' : '140, 60, 90';
      const grad = context.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
      grad.addColorStop(0, `rgba(${hue}, 0.20)`);
      grad.addColorStop(1, `rgba(${hue}, 0)`);
      context.fillStyle = grad;
      context.beginPath();
      context.arc(neb.x, neb.y, neb.r, 0, TWO_PI);
      context.fill();
    }
  }

  function drawStars(state) {
    for (const star of state.stars) {
      const tw = 0.55 + 0.45 * Math.sin(state.elapsed * 1.5 + star.phase);
      context.globalAlpha = tw;
      circle(star.x, star.y, star.r, '#dfe8ff');
    }
    context.globalAlpha = 1;
  }

  function drawStarBody() {
    const grad = context.createRadialGradient(STAR.x, STAR.y, STAR.radius * 0.2, STAR.x, STAR.y, STAR.radius * 3.2);
    grad.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
    grad.addColorStop(0.35, 'rgba(255, 140, 40, 0.18)');
    grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
    context.fillStyle = grad;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius * 3.2, 0, TWO_PI);
    context.fill();
    const core = context.createRadialGradient(STAR.x - 18, STAR.y - 18, 8, STAR.x, STAR.y, STAR.radius);
    core.addColorStop(0, '#fff3c4');
    core.addColorStop(0.55, '#ffb347');
    core.addColorStop(1, '#ff7a1a');
    context.fillStyle = core;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, TWO_PI);
    context.fill();
    // Radiation ring: dashed, faint red.
    context.save();
    context.setLineDash([14, 18]);
    ring(STAR.x, STAR.y, STAR.radiation, 'rgba(255, 90, 78, 0.35)', 2);
    context.restore();
    textPlain('NUSA-9', STAR.x, STAR.y - STAR.radiation - 10, 18, PALETTE.muted, 'center');
    textPlain('ZONA RADIASI', STAR.x, STAR.y + STAR.radiation + 22, 14, 'rgba(255, 90, 78, 0.8)', 'center');
  }

  function drawPlanet(site, state) {
    const { x, y, radius: r } = site;
    // Atmosphere glow.
    const glow = context.createRadialGradient(x, y, r * 0.8, x, y, r * 1.35);
    glow.addColorStop(0, site.color + '44');
    glow.addColorStop(1, site.color + '00');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, r * 1.35, 0, TWO_PI);
    context.fill();
    const body = context.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    body.addColorStop(0, site.color);
    body.addColorStop(1, site.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(x, y, r, 0, TWO_PI);
    context.fill();
    if (site.detail === 'rings') {
      // Bands across the giant.
      context.save();
      context.beginPath();
      context.arc(x, y, r, 0, TWO_PI);
      context.clip();
      context.fillStyle = 'rgba(255, 240, 200, 0.25)';
      for (let i = -2; i <= 2; i += 1) context.fillRect(x - r, y + i * r * 0.36 - 5, r * 2, 10);
      context.fillStyle = 'rgba(90, 60, 20, 0.3)';
      for (let i = -1; i <= 2; i += 1) context.fillRect(x - r, y + i * r * 0.36 + 8, r * 2, 7);
      context.restore();
      // Ring, drawn as a tilted ellipse.
      context.save();
      context.translate(x, y);
      context.rotate(-0.35);
      context.strokeStyle = 'rgba(230, 210, 160, 0.75)';
      context.lineWidth = 10;
      context.beginPath();
      context.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, TWO_PI);
      context.stroke();
      context.strokeStyle = 'rgba(200, 170, 110, 0.5)';
      context.lineWidth = 4;
      context.beginPath();
      context.ellipse(0, 0, r * 1.95, r * 0.52, 0, 0, TWO_PI);
      context.stroke();
      context.restore();
    } else if (site.detail === 'volcanic') {
      context.strokeStyle = 'rgba(255, 120, 40, 0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x - r * 0.6, y - r * 0.2);
      context.lineTo(x - r * 0.1, y + r * 0.1);
      context.lineTo(x + r * 0.3, y - r * 0.35);
      context.moveTo(x - r * 0.2, y + r * 0.5);
      context.lineTo(x + r * 0.5, y + r * 0.35);
      context.stroke();
      circle(x + r * 0.35, y - r * 0.45, 7, 'rgba(255, 170, 60, 0.9)');
      circle(x - r * 0.4, y + r * 0.35, 5, 'rgba(255, 120, 40, 0.8)');
    } else if (site.detail === 'ice') {
      context.fillStyle = 'rgba(255, 255, 255, 0.75)';
      context.beginPath();
      context.ellipse(x, y - r * 0.62, r * 0.55, r * 0.22, 0, 0, TWO_PI);
      context.fill();
      context.strokeStyle = 'rgba(120, 180, 220, 0.7)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x - r * 0.7, y + r * 0.1);
      context.lineTo(x - r * 0.1, y + r * 0.3);
      context.lineTo(x + r * 0.5, y - r * 0.1);
      context.stroke();
    } else if (site.detail === 'wreck') {
      // A dead ship: broken hull plates.
      context.fillStyle = '#7d8894';
      context.fillRect(x - 34, y - 10, 68, 20);
      context.fillStyle = '#4d565e';
      context.fillRect(x - 12, y - 22, 24, 12);
      context.fillStyle = '#2c333a';
      context.fillRect(x + 8, y - 6, 14, 12);
      const blink = Math.sin(state.elapsed * 3) > 0;
      circle(x - 26, y - 14, 3, blink ? '#ff5a4e' : '#5a2a26');
    } else {
      // Green / desert: darker patches and craters.
      context.fillStyle = site.dark;
      context.globalAlpha = 0.55;
      circle(x - r * 0.3, y + r * 0.2, r * 0.28, site.dark);
      circle(x + r * 0.35, y - r * 0.3, r * 0.2, site.dark);
      circle(x + r * 0.1, y + r * 0.45, r * 0.16, site.dark);
      context.globalAlpha = 1;
    }
    // Scan ring while a scan runs on this body.
    if (!site.scanned && site.progress > 0) {
      const pulse = 1 + 0.06 * Math.sin(state.elapsed * 6);
      ring(x, y, (r + 26) * pulse, PALETTE.scanRing, 3);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, y, r + 14, -Math.PI / 2, -Math.PI / 2 + TWO_PI * site.progress);
      context.stroke();
    }
    // Label + site state — hidden only while a scan is actually running on this body;
    // the beam labels it instead.
    if (site.scanned || site.progress <= 0) {
      const labelY = y - r - 14;
      text(site.name, x, labelY, 20, PALETTE.text, 'center');
      if (site.scanned) {
        textPlain('✓ TERPETAKAN', x, labelY + 20, 14, PALETTE.green, 'center');
      } else {
        textPlain(site.site, x, labelY + 20, 14, PALETTE.muted, 'center');
      }
    }
  }

  function drawStation(state) {
    const { x, y } = STATION;
    const spin = state.elapsed * 0.25;
    ring(x, y, STATION.radius, '#c8d4ea', 5);
    context.save();
    context.translate(x, y);
    context.rotate(spin);
    for (let i = 0; i < 4; i += 1) {
      context.rotate(Math.PI / 2);
      context.fillStyle = '#8fa3c4';
      context.fillRect(-3, -STATION.radius, 6, STATION.radius * 2);
    }
    context.restore();
    circle(x, y, 12, '#e8eefc');
    circle(x, y, 6, '#4fc3f7');
    const blink = Math.sin(state.elapsed * 4) > 0;
    circle(x + STATION.radius, y, 3, blink ? '#7ee787' : '#2a3a2a');
    circle(x - STATION.radius, y, 3, blink ? '#2a3a2a' : '#7ee787');
    text('PELABUHAN', x, y - STATION.radius - 16, 20, PALETTE.text, 'center');
    textPlain('Stasiun Induk', x, y + STATION.radius + 20, 14, PALETTE.muted, 'center');
    if (state.docked) textPlain('BERLABUH', x, y + STATION.radius + 40, 15, PALETTE.green, 'center');
  }

  function drawAnomalies(state) {
    for (const anomaly of state.anomalies) {
      if (!anomaly.active) continue;
      const pulse = 1 + 0.12 * Math.sin(state.elapsed * 5);
      ring(anomaly.x, anomaly.y, 26 * pulse, PALETTE.gold, 2);
      text('?', anomaly.x, anomaly.y + 9, 26, PALETTE.gold, 'center');
      textPlain('ANOMALI', anomaly.x, anomaly.y - 34, 14, PALETTE.gold, 'center');
      if (anomaly.progress > 0) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 5;
        context.beginPath();
        context.arc(anomaly.x, anomaly.y, 34, -Math.PI / 2, -Math.PI / 2 + TWO_PI * anomaly.progress);
        context.stroke();
      }
    }
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.rot);
      context.fillStyle = '#6d7683';
      context.beginPath();
      const points = 7;
      for (let i = 0; i < points; i += 1) {
        const a = (i / points) * TWO_PI;
        const rr = rock.r * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.r));
        if (i === 0) context.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else context.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255, 255, 255, 0.12)';
      context.beginPath();
      context.arc(-rock.r * 0.25, -rock.r * 0.3, rock.r * 0.3, 0, TWO_PI);
      context.fill();
      context.restore();
    }
    // Field edge, faint.
    context.save();
    context.setLineDash([8, 14]);
    ring(ASTEROID_FIELD.x, ASTEROID_FIELD.y, ASTEROID_FIELD.radius, 'rgba(147, 163, 196, 0.3)', 2);
    context.restore();
    textPlain('THE DRIFT — LADANG ASTEROID', ASTEROID_FIELD.x, ASTEROID_FIELD.y - ASTEROID_FIELD.radius - 12, 16, PALETTE.muted, 'center');
  }

  function drawShip(state) {
    const ship = state.ship;
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 18 + Math.random() * 10;
      const grad = context.createLinearGradient(-14, 0, -14 - flick - 14, 0);
      grad.addColorStop(0, 'rgba(255, 200, 80, 0.95)');
      grad.addColorStop(1, 'rgba(255, 90, 40, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(-12, -5);
      context.lineTo(-14 - flick - 10, 0);
      context.lineTo(-12, 5);
      context.closePath();
      context.fill();
    }
    // Swept-wing survey hull with a scanner antenna.
    context.fillStyle = '#e8eefc';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-10, -8);
    context.lineTo(-16, -20);
    context.lineTo(-8, -6);
    context.lineTo(-14, 0);
    context.lineTo(-8, 6);
    context.lineTo(-16, 20);
    context.lineTo(-10, 8);
    context.closePath();
    context.fill();
    context.fillStyle = '#4fc3f7';
    context.beginPath();
    context.arc(4, 0, 4, 0, TWO_PI);
    context.fill();
    context.strokeStyle = '#e8eefc';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -24);
    context.stroke();
    circle(0, -26, 3, PALETTE.gold);
    context.restore();
    if (ship.scooping) {
      context.save();
      context.setLineDash([6, 8]);
      context.strokeStyle = 'rgba(79, 195, 247, 0.7)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(1520, 360);
      context.stroke();
      context.restore();
      textPlain('SCOOP He-3…', ship.x, ship.y - 30, 15, PALETTE.cyan, 'center');
    }
  }

  function drawWaypoint(state, estimate) {
    const wp = state.waypoint;
    if (!wp) return;
    context.save();
    context.setLineDash([10, 10]);
    context.strokeStyle = PALETTE.waypoint;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(state.ship.x, state.ship.y);
    context.lineTo(wp.x, wp.y);
    context.stroke();
    context.restore();
    ring(wp.x, wp.y, 12, PALETTE.waypoint, 2);
    circle(wp.x, wp.y, 3, PALETTE.waypoint);
    text(wp.label, wp.x, wp.y - 20, 18, PALETTE.waypoint, 'center');
    if (estimate) {
      textPlain(
        `ETA ${Math.round(estimate.seconds)} dtk · ~${Math.round(estimate.fuel)} fuel`,
        wp.x, wp.y + 30, 14, PALETTE.waypoint, 'center',
      );
    }
  }

  function drawScanBeam(state) {
    const target = scanTarget(state);
    if (!target) return;
    const body = target.body;
    const label = target.kind === 'anomaly'
      ? `MEMINDAI ANOMALI… ${Math.round(body.progress * 100)}%`
      : `MEMINDAI ${body.name.toUpperCase()}… ${Math.round(body.progress * 100)}%`;
    text(label, body.x, body.y - body.radius - 46, 22, PALETTE.cyan, 'center');
    if (target.kind === 'site') {
      textPlain(body.site, body.x, body.y - body.radius - 26, 15, PALETTE.muted, 'center');
    }
  }

  function bar(x, y, w, h, frac, color, bg) {
    context.fillStyle = bg || 'rgba(255, 255, 255, 0.15)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  }

  function drawHud(state, estimate) {
    const ship = state.ship;
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, VIEW.width, 64);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 64, VIEW.width, 2);
    // Fuel.
    text('FUEL', 16, 30, 20, PALETTE.muted, 'left');
    const fuelLow = ship.fuel < 20 && Math.sin(state.elapsed * 6) > 0;
    bar(70, 16, 170, 16, ship.fuel / 100, fuelLow ? PALETTE.red : PALETTE.fuel);
    text(`${Math.round(ship.fuel)}`, 248, 31, 22, fuelLow ? PALETTE.red : PALETTE.text, 'left');
    // Hull.
    text('HULL', 300, 30, 20, PALETTE.muted, 'left');
    bar(356, 16, 130, 16, ship.hull / 100, ship.hull < 30 ? PALETTE.red : PALETTE.hull);
    text(`${Math.round(ship.hull)}%`, 494, 31, 22, PALETTE.text, 'left');
    // Credits + cargo, right of centre, clear of the centred survey readout.
    text(`Cr ${state.credits}`, 800, 31, 24, PALETTE.credit, 'left');
    const names = state.cargo.map((c) => c.find);
    const cargoText = names.length === 0
      ? 'Muatan: —'
      : `Muatan: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`;
    textPlain(cargoText, 800, 52, 13, PALETTE.muted, 'left');
    // Survey + clock, centred.
    const surveyed = state.sites.filter((s) => s.scanned).length;
    text(`SURVEY ${Math.round((surveyed / state.sites.length) * 100)}%`, 640, 30, 26, PALETTE.green, 'center');
    text(`WAKTU ${countdownText(state.timeLeft)}`, 640, 54, 18, state.timeLeft < 60 ? PALETTE.red : PALETTE.muted, 'center');
    // Buttons.
    for (const button of HUD_BUTTONS) {
      context.fillStyle = 'rgba(255, 255, 255, 0.08)';
      context.fillRect(button.x, button.y, button.w, button.h);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      context.strokeRect(button.x, button.y, button.w, button.h);
      textPlain(button.label, button.x + button.w / 2, button.y + 26, 16, PALETTE.text, 'center');
    }
    // Flare warning banner.
    if (state.flare.mode === 'warn') {
      const blink = Math.sin(state.elapsed * 8) > 0;
      context.fillStyle = blink ? 'rgba(255, 60, 40, 0.9)' : 'rgba(160, 20, 10, 0.9)';
      context.fillRect(VIEW.width / 2 - 260, 76, 520, 44);
      text(`⚠ FLARE MATAHARI ${Math.ceil(state.flare.timer)} dtk — MENJAUH!`, VIEW.width / 2, 106, 24, '#ffffff', 'center');
    } else if (state.flare.mode === 'active') {
      context.fillStyle = 'rgba(255, 60, 40, 0.55)';
      context.fillRect(VIEW.width / 2 - 200, 76, 400, 36);
      text('FLARE AKTIF — RADIASI TINGGI', VIEW.width / 2, 100, 20, '#ffffff', 'center');
    }
    if (state.flareFlash > 0) {
      context.fillStyle = `rgba(255, 80, 40, ${state.flareFlash * 0.25})`;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    drawDiscoveryLog(state);
    drawMinimap(state);
    void estimate;
  }

  function objectiveText(state) {
    const next = state.sites.find((s) => !s.scanned);
    if (!next) return 'Tujuan: kembali ke Pelabuhan (Atlas 100%)';
    return `Tujuan: pindai ${next.name} — ${next.site}`;
  }

  function drawDiscoveryLog(state) {
    const x = 1000;
    const y = 132;
    const w = 264;
    const entries = state.log.slice(-6);
    const h = 34 + entries.length * 24 + 30;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, w, h);
    text('LOG PENEMUAN', x + 12, y + 24, 17, PALETTE.gold, 'left');
    context.textBaseline = 'top';
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const color = entry.kind === 'bad' ? PALETTE.red : entry.kind === 'find' ? PALETTE.green : entry.kind === 'warn' ? PALETTE.gold : PALETTE.text;
      const line = `${clockText(entry.t)} ${entry.text}`;
      const clipped = line.length > 34 ? `${line.slice(0, 33)}…` : line;
      textPlain(clipped, x + 12, y + 34 + i * 24, 14, color, 'left', 'top');
    }
    context.textBaseline = 'alphabetic';
    const last = entries[entries.length - 1];
    const goalY = y + h - 10;
    context.fillStyle = 'rgba(126, 231, 135, 0.12)';
    context.fillRect(x, goalY - 18, w, 22);
    textPlain(objectiveText(state), x + 12, goalY, 13, PALETTE.waypoint, 'left');
    void last;
  }

  function drawMinimap(state) {
    const x = 16;
    const y = VIEW.height - 140;
    const w = 220;
    const h = 124;
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, w, h);
    textPlain('PETA SEKTOR NUSA-9', x + 8, y + 16, 12, PALETTE.muted, 'left');
    circle(x + STAR.x * sx, y + STAR.y * sy, 5, '#ffb347');
    for (const site of state.sites) {
      circle(x + site.x * sx, y + site.y * sy, site.scanned ? 3 : 4, site.scanned ? PALETTE.green : site.color);
    }
    for (const anomaly of state.anomalies) {
      if (anomaly.active) textPlain('?', x + anomaly.x * sx - 3, y + anomaly.y * sy + 4, 12, PALETTE.gold, 'left');
    }
    context.strokeStyle = '#c8d4ea';
    context.lineWidth = 1;
    context.strokeRect(x + STATION.x * sx - 4, y + STATION.y * sy - 4, 8, 8);
    if (state.waypoint) {
      context.strokeStyle = PALETTE.waypoint;
      context.beginPath();
      context.moveTo(x + state.ship.x * sx, y + state.ship.y * sy);
      context.lineTo(x + state.waypoint.x * sx, y + state.waypoint.y * sy);
      context.stroke();
      circle(x + state.waypoint.x * sx, y + state.waypoint.y * sy, 3, PALETTE.waypoint);
    }
    // Ship marker: white triangle, pulsing.
    const px = x + state.ship.x * sx;
    const py = y + state.ship.y * sy;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(px, py - 6);
    context.lineTo(px - 5, py + 5);
    context.lineTo(px + 5, py + 5);
    context.closePath();
    context.fill();
    // Camera frame.
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.strokeRect(x + cam.x * sx, y + cam.y * sy, VIEW.width * sx, VIEW.height * sy);
  }

  function drawField(state, estimate) {
    context.fillStyle = PALETTE.deep;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    drawNebulae(state);
    drawStars(state);
    drawStarBody();
    drawAsteroids(state);
    for (const site of state.sites) drawPlanet(site, state);
    drawStation(state);
    drawAnomalies(state);
    drawWaypoint(state, estimate);
    drawScanBeam(state);
    drawShip(state);
  }

  function drawPanel(title, lines, prompt, accent) {
    const lineH = 32;
    const height = 150 + lines.length * lineH + 64;
    const width = 680;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, VIEW.width / 2, y + 74, 46, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      textPlain(lines[i], VIEW.width / 2, y + 128 + i * lineH, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    drawPanel(
      'ASTRA SURVEYOR',
      [
        'Pilot KSS Cakrawala — petakan sektor Nusa-9 sebelum waktu habis.',
        'W / ↑ dorong · A D putar · S rem · Spasi pindai · klik planet = waypoint',
        'M peta sektor · P jeda · isi fuel di Tethra (scoop) atau Pelabuhan.',
        best > 0 ? `Skor terbaik: ${best}` : 'Ekspedisi pertama: 6 situs menunggu.',
      ],
      'Tekan Spasi / klik untuk meluncur',
    );
  }

  function drawMap(state) {
    // Whole sector, scaled to fit, with labels and distances.
    const scale = Math.min((VIEW.width - 40) / WORLD.width, (VIEW.height - 120) / WORLD.height);
    const ox = (VIEW.width - WORLD.width * scale) / 2;
    const oy = 70 + (VIEW.height - 120 - WORLD.height * scale) / 2;
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PETA SEKTOR — NUSA-9', VIEW.width / 2, 44, 30, PALETTE.text, 'center');
    context.save();
    context.translate(ox, oy);
    context.scale(scale, scale);
    drawNebulae(state);
    drawStars(state);
    drawStarBody();
    for (const site of state.sites) {
      circle(site.x, site.y, site.radius, site.color);
      text(site.name, site.x, site.y - site.radius - 12, 34, PALETTE.text, 'center');
      textPlain(site.scanned ? '✓ TERPETAKAN' : site.site, site.x, site.y + site.radius + 30, 26, site.scanned ? PALETTE.green : PALETTE.muted, 'center');
    }
    drawStation(state);
    drawAnomalies(state);
    // Ship marker.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(state.ship.x, state.ship.y, 26, 0, TWO_PI);
    context.fill();
    context.fillStyle = '#05070f';
    text('KSS', state.ship.x, state.ship.y + 10, 24, '#05070f', 'center');
    if (state.waypoint) {
      context.save();
      context.setLineDash([16, 16]);
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(state.waypoint.x, state.waypoint.y);
      context.stroke();
      context.restore();
    }
    context.restore();
    textPlain('M / klik untuk kembali · klik planet = waypoint', VIEW.width / 2, VIEW.height - 24, 16, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    const win = state.over === 'win';
    const surveyed = state.sites.filter((s) => s.scanned).length;
    const found = state.sites.filter((s) => s.scanned).map((s) => s.find);
    const foundLine = found.length === 0 ? 'Temuan: —' : `Temuan: ${found.slice(0, 3).join(', ')}`;
    const foundLine2 = found.length > 3 ? found.slice(3).join(', ') : '';
    const title = win ? 'MISI SELESAI — ATLAS 100%' : 'EKSPEDISI BERAKHIR';
    const lines = [
      win ? `Peringkat: ${rankFor(state.score)}` : `Atlas: ${Math.round((surveyed / state.sites.length) * 100)}% — ${surveyed} dari 6 situs terpindai`,
      `Skor: ${state.score}   ·   Terbaik: ${Math.max(best, state.score)}`,
      `Kredit: ${state.credits} Cr   ·   Hull: ${Math.round(state.ship.hull)}%   ·   Fuel: ${Math.round(state.ship.fuel)}`,
      `Waktu: ${clockText(state.elapsed)}`,
      foundLine,
    ];
    if (foundLine2) lines.push(foundLine2);
    if (!win) lines.push(state.over === 'hull' ? 'Kapal hancur — hull mencapai 0.' : 'Waktu misi habis.');
    drawPanel(title, lines, 'Tekan R / Spasi untuk ekspedisi baru', win ? PALETTE.green : PALETTE.red);
  }

  /** Paint one frame: the field (camera-following), then the HUD or a panel for the screen. */
  function draw(state, screen, best, estimate) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    updateCamera(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - cam.x * view.scale, view.y - cam.y * view.scale);
    drawField(state, estimate);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(state, estimate);
      drawTitle(state, best);
      return;
    }
    if (screen === SCREEN_MAP) {
      drawMap(state);
      return;
    }
    drawHud(state, estimate);
    if (screen === SCREEN_PAUSED) {
      drawPanel('JEDA', ['Kapal melayang, bintang menunggu.', 'Waktu misi berhenti saat jeda.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
