// Starlight Kart Racer — tuning and race setup. All original.
export const CONFIG = {
  laps: 3,
  roadHalfWidth: 46,
  offroadMaxSpeed: 120,   // px/s on grass
  maxSpeed: 330,          // px/s on road
  accel: 260,
  brake: 420,
  drag: 0.55,             // per second, natural slowdown
  steerRate: 3.1,         // rad/s at full lock, scaled by speed
  kartRadius: 15,
  boostSpeed: 470,
  boostTime: 1.25,
  starTime: 3.0,
  spinTime: 1.0,
  itemRespawn: 5.0,
  countdownMs: 3000,
};

// Control points of the closed loop (1280x720 world). A gentle outer loop
// with one inner pinch — no self-intersections, road width 92px.
export const CONTROL_POINTS = [
  [240, 170], [520, 130], [840, 140], [1050, 240], [1080, 430],
  [940, 580], [640, 520], [360, 600], [180, 470], [160, 300],
];

export const RACERS = [
  { name: 'RUBY',  color: '#ff5252', dark: '#b71c1c', isPlayer: true,  skill: 1.0 },
  { name: 'AZURE', color: '#42a5f5', dark: '#0d47a1', isPlayer: false, skill: 0.92 },
  { name: 'JADE',  color: '#66bb6a', dark: '#1b5e20', isPlayer: false, skill: 0.88 },
  { name: 'AMBER', color: '#ffb300', dark: '#e65100', isPlayer: false, skill: 0.85 },
];

// Sample indices (of the precomputed spline) where ? boxes sit.
export const ITEM_BOX_SAMPLES = [110, 260, 420, 560, 700, 850, 950];
