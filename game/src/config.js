// Every tuning number and colour for ASTRA SURVEYOR, in one place. The world is a single
// star sector 2560x1440 units; the renderer shows a 1280x720 viewport that follows the ship,
// so no rule below depends on the screen size.

export const WORLD = { width: 2560, height: 1440 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission countdown, in seconds: the expedition ends when it reaches zero. */
export const MISSION_TIME = 360;

export const SHIP = {
  radius: 14,
  accel: 150,
  retro: 110,
  turnRate: 3.4,
  maxSpeed: 280,
  drag: 0.1,
  invulnerable: 1.5,
};

export const FUEL = {
  capacity: 100,
  start: 100,
  thrustBurn: 2.0,
  retroBurn: 1.2,
  scanBurn: 0.5,
  scoopRate: 7,
  /** Credits per unit of fuel bought at the home station. */
  stationPrice: 0.4,
};

export const HULL = { max: 100, asteroidHit: 12, flareHit: 15, radiationPerSecond: 2 };

export const SCAN = {
  /** Extra range beyond a body's radius inside which a scan can run. */
  rangePad: 80,
  /** Seconds a site scan takes while the ship holds still enough inside range. */
  duration: 2.5,
  anomalyDuration: 1.5,
  /** Ship speed above which a scan cannot progress. */
  maxSpeed: 70,
};

/** One survey site per body. `value` is what the finding sells for at the home station. */
export const SITES = [
  {
    id: 'vireo', name: 'Vireo', kind: 'planet', x: 560, y: 420, radius: 55,
    color: '#5fbf6a', dark: '#2f7a3d', detail: 'green',
    site: 'Hutan Sporeling', find: 'Bio-sample', value: 40,
    blurb: 'Spore forest breathing under a green sky.',
  },
  {
    id: 'kharis', name: 'Kharis', kind: 'planet', x: 920, y: 300, radius: 62,
    color: '#d9a05b', dark: '#8a5a28', detail: 'desert',
    site: 'Reruntuhan Kuno', find: 'Artefak', value: 90,
    blurb: 'Ancient ruins half-buried in red sand.',
  },
  {
    id: 'tethra', name: 'Tethra', kind: 'giant', x: 1520, y: 360, radius: 96,
    color: '#c9a86a', dark: '#7a5c2e', detail: 'rings',
    site: 'Awan Helium-3', find: 'Helium-3', value: 50,
    blurb: 'Helium-3 clouds above the ringed giant.',
  },
  {
    id: 'mira2', name: 'Mira-2', kind: 'moon', x: 1920, y: 880, radius: 46,
    color: '#a8d8ea', dark: '#5b8ba3', detail: 'ice',
    site: 'Danau Bawah Es', find: 'Es Purba', value: 60,
    blurb: 'A lake locked under ancient ice.',
  },
  {
    id: 'ostro', name: 'Ostro', kind: 'planet', x: 2260, y: 430, radius: 62,
    color: '#c94b2e', dark: '#6e1f10', detail: 'volcanic',
    site: 'Aliran Lava', find: 'Kristal Termal', value: 120,
    blurb: 'Thermal crystals growing in the lava flow.',
  },
  {
    id: 'drift', name: 'The Drift', kind: 'wreck', x: 2320, y: 1150, radius: 40,
    color: '#9aa5b1', dark: '#4d565e', detail: 'wreck',
    site: 'Bangkai Kapal Kuno', find: 'Scanner Mk-II', value: 80,
    blurb: 'A dead survey ship, its scanner still warm.',
  },
];

export const STAR = { name: 'Nusa-9', x: 1280, y: 700, radius: 95, radiation: 300 };

export const STATION = { name: 'Pelabuhan', x: 210, y: 700, radius: 34, dock: 95 };

/** The drifting asteroid field around The Drift. */
export const ASTEROID_FIELD = { x: 2320, y: 1150, radius: 330, count: 26 };

export const FLARE = {
  firstAt: 70,
  gapMin: 55,
  gapMax: 105,
  warnSeconds: 5,
  activeSeconds: 8,
  /** Distance from the star inside which a flare strike hurts. */
  danger: 750,
};

export const ANOMALY = {
  count: 2,
  firstAt: 80,
  secondAt: 200,
  bonus: 60,
};

export const SCORE = { perSite: 100, noDamageBonus: 150, fuelBonus: 2, timeBonus: 1 };

export const RANKS = [
  { min: 2000, name: 'Master Cartographer' },
  { min: 1200, name: 'Senior Surveyor' },
  { min: 600, name: 'Surveyor' },
  { min: 0, name: 'Cadet' },
];

export const PALETTE = {
  backdrop: '#05070f',
  deep: '#0a0f1e',
  panel: 'rgba(10, 16, 32, 0.94)',
  panelEdge: '#2a3a5f',
  text: '#eef3ff',
  muted: '#93a3c4',
  dim: '#5f6f8f',
  gold: '#f2c94c',
  green: '#5fbf6a',
  red: '#ff5a4e',
  cyan: '#4fc3f7',
  fuel: '#ffb347',
  hull: '#4fc3f7',
  credit: '#f2c94c',
  waypoint: '#7ee787',
  scanRing: '#4fc3f7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'astra-surveyor.best';
