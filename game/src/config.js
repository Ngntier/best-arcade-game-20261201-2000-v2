// FLIPLINE tuning: every number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. The runner rides the floor or the ceiling of a tunnel
// and flips gravity to cross gaps and dodge spikes.

export const FIELD = { width: 1280, height: 720, ceilingY: 96, floorY: 624 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The runner's fixed screen x; the world scrolls past it. */
export const RUNNER_X = 220;

export const RUNNER = {
  radius: 20,
  /** Pixels per second squared pulling the runner toward its gravity side. */
  gravity: 2600,
  /** Speed given to the runner the instant it flips. */
  flipKick: 420,
  /** Seconds of mercy after a lost life, during which spikes and gaps cannot kill. */
  invulnerable: 2,
};

export const LIVES = 3;

/** One wave lasts this many seconds; speed and hazard density grow with the wave. */
export const WAVE = { seconds: 18, max: 10 };

export const SPEED = {
  base: 330,
  perWave: 38,
  max: 680,
};

/** A chunk is one generated slice of tunnel, laid end to end as the runner advances. */
export const CHUNK = 600;
/** World x of the first hazard: the opening stretch is always safe ground. */
export const SAFE_LEAD = 700;

export const ORB = {
  radius: 13,
  points: 10,
  riskPoints: 50,
};

/** Flipping within this many pixels of a spike earns a near-miss bonus. */
export const NEAR_MISS = { pixels: 110, points: 25 };

/** One distance point per this many pixels travelled. */
export const DISTANCE_POINTS_PER_PX = 1 / 60;

/** How many world features can exist at once; the pools are allocated once, at boot. */
export const POOL_FEATURES = 96;
export const POOL_PARTICLES = 160;

export const PALETTE = {
  backdrop: '#070a18',
  sky: '#0d1230',
  tunnel: '#131a3d',
  wall: '#232c5e',
  wallEdge: '#4d5fd6',
  floorLine: '#3d4fb8',
  runner: '#ffb02e',
  runnerCore: '#fff3c4',
  trail: '#ff7a1a',
  spike: '#ff2e63',
  spikeEdge: '#ff8fb0',
  orb: '#ffd94d',
  riskOrb: '#ff4dd2',
  text: '#f2f4ff',
  muted: '#9aa3d1',
  danger: '#ff5c5c',
  panel: '#141a38',
  panelEdge: '#3d4fb8',
  good: '#4dff88',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'flipline.best';
