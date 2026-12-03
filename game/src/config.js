// Apex Lantern GP tuning: the three circuits, the three cars, the rival field.
// Everything the race and the renderer need to agree on lives here, so a track
// or a car can be retuned in one place.

export const VIEW = { width: 1280, height: 720 };
export const ROAD = {
  segmentLength: 200,
  rumbleLength: 3,
  roadWidth: 2100,
  lanes: 3,
  cameraHeight: 1150,
  drawDistance: 190,
  fogDensity: 4.6,
  fieldOfView: 102,
};
export const RACE = { laps: 3, fieldSize: 8, countdownSeconds: 3.6 };

// A circuit is a list of [enter, hold, leave, curve, rise] sections, the
// classic buildRoad recipe: ease into a bend, hold it, ease out.
export const TRACKS = [
  {
    id: 'lantern-coast',
    name: 'Lantern Coast',
    tagline: 'Fast sweepers under a paper-lantern dusk',
    theme: 'coast',
    sky: ['#2b1b4d', '#7a2e63', '#e8703a', '#f7b733'],
    ground: ['#173d2c', '#1d4a34'],
    roadside: 'lantern',
    sections: [
      [30, 30, 30, 0, 0], [40, 40, 40, 2, 6], [30, 30, 30, -3, -4],
      [50, 40, 50, 4, 10], [25, 25, 25, 0, 0], [35, 35, 35, -5, 14],
      [40, 30, 40, 3, -10], [30, 30, 30, -2, 4], [45, 45, 45, 5, 16],
      [25, 25, 25, 0, -6], [35, 30, 35, -4, 8], [40, 40, 40, 2, -12],
    ],
  },
  {
    id: 'ember-canyon',
    name: 'Ember Canyon',
    tagline: 'Hairpins and blind crests in red rock',
    theme: 'canyon',
    sky: ['#1d1033', '#5b2144', '#c24b2e', '#f2a541'],
    ground: ['#4a2418', '#572c1d'],
    roadside: 'cactus',
    sections: [
      [25, 25, 25, 0, 0], [30, 30, 30, 5, 18], [25, 25, 25, -6, -14],
      [35, 35, 35, 3, 8], [20, 20, 20, 0, 22], [30, 30, 30, -4, -20],
      [40, 30, 40, 6, 6], [25, 25, 25, -3, -8], [30, 30, 30, 2, 16],
      [35, 35, 35, -5, -10], [25, 25, 25, 4, 4], [30, 30, 30, -2, -16],
    ],
  },
  {
    id: 'neon-harbor',
    name: 'Neon Harbor',
    tagline: 'Wet streets, tight chicanes, city glow',
    theme: 'harbor',
    sky: ['#050914', '#0d1b3e', '#173a6b', '#2a6f97'],
    ground: ['#101826', '#16202f'],
    roadside: 'sign',
    sections: [
      [25, 25, 25, 0, 0], [25, 20, 25, 3, 2], [20, 15, 20, -4, 0],
      [25, 20, 25, 4, 3], [20, 15, 20, -3, 0], [30, 25, 30, 5, 4],
      [20, 20, 20, 0, 0], [25, 20, 25, -5, 2], [20, 15, 20, 3, 0],
      [30, 25, 30, -2, 5], [25, 20, 25, 4, -3], [25, 25, 25, -3, 0],
    ],
  },
];

export const CARS = [
  {
    id: 'kestrel', name: 'Kestrel GT', note: 'Balanced — honest everywhere',
    body: '#e8442e', accent: '#ffd23f', topSpeed: 1.0, accel: 1.0, grip: 1.0,
  },
  {
    id: 'vandal', name: 'Vandal V8', note: 'Fastest flat-out, loose in the bends',
    body: '#2e9be8', accent: '#e8f6ff', topSpeed: 1.07, accel: 1.08, grip: 0.82,
  },
  {
    id: 'mantis', name: 'Mantis S', note: 'Grips like glue, drifts for days',
    body: '#37c978', accent: '#0d2b1a', topSpeed: 0.95, accel: 0.96, grip: 1.22,
  },
];

export const RIVALS = [
  { name: 'MIRA', body: '#f2f2f2', accent: '#e8442e', skill: 0.986 },
  { name: 'JUN', body: '#ffd23f', accent: '#22223b', skill: 0.978 },
  { name: 'PETRA', body: '#9b5de5', accent: '#f1fa8c', skill: 0.972 },
  { name: 'OKO', body: '#00bbf9', accent: '#003049', skill: 0.966 },
  { name: 'SABLE', body: '#3a3a4a', accent: '#f15bb5', skill: 0.96 },
  { name: 'RUI', body: '#fee440', accent: '#9b2226', skill: 0.954 },
  { name: 'TAMSIN', body: '#06d6a0', accent: '#073b4c', skill: 0.948 },
];

export const PALETTE = {
  roadLight: '#4b4f57', roadDark: '#454a52',
  rumbleLight: '#e8e8e8', rumbleDark: '#c73e2e',
  lane: '#f4f4f4',
  ink: '#ffffff', inkDim: 'rgba(255,255,255,0.72)',
  panel: 'rgba(8,10,24,0.62)', panelEdge: 'rgba(255,255,255,0.25)',
  gold: '#ffd23f', boost: '#37e0c8',
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
