// APEX LANTERN GP — entry point: input, fixed-step loop, screen flow.
// Screenshot staging: ?shot=cover|grid|night|results&seed=N builds a
// deterministic mid-race scene so the dossier shots are reproducible.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const input = { up: false, down: false, left: false, right: false, boost: false };
let screen = 'menu';            // menu | race
let selected = 0;
let champ = RIVALS.map(() => 0);
let race = null;
let tNow = 0;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'boost'
};
window.addEventListener('keydown', e => {
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (screen === 'menu') {
    if (e.code === 'ArrowLeft') selected = (selected + 2) % 3;
    if (e.code === 'ArrowRight') selected = (selected + 1) % 3;
    if (e.code === 'Enter') startRace(selected);
  } else if (race && race.phase === 'results') {
    if (e.code === 'Enter') { selected = (selected + 1) % 3; startRace(selected); }
    if (e.code === 'KeyR') startRace(selected);
  }
});
window.addEventListener('keyup', e => { if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false; });

function startRace(idx) {
  race = newRace(idx, champ);
  screen = 'race';
}

// --- deterministic screenshot staging -------------------------------------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function stageShot(kind, seed) {
  const rnd = mulberry(seed);
  if (kind === 'menu') { screen = 'menu'; selected = 1; champ = [40, 58, 33, 25, 43, 18, 51, 22]; return; }
  const circuitIdx = kind === 'night' ? 2 : 0;
  race = newRace(circuitIdx, [40, 58, 33, 25, 43, 18, 51, 22]);
  screen = 'race';
  const total = race.circuit.line.total;
  if (kind === 'grid') {
    race.phase = 'countdown'; race.countT = 2.4;
    race.cars.forEach(c => placeCar(c, race.circuit));
    race.camX = race.cars[0].x; race.camY = race.cars[0].y;
    return;
  }
  // mid-race scenes: pack the field around the player on lap 2
  race.phase = 'race'; race.time = 96.4;
  const base = total * (kind === 'night' ? 0.62 : 0.30);
  race.cars.forEach((c, i) => {
    c.lap = 1;
    c.dist = base + (i - 3) * 46 + rnd() * 18;
    c.lat = (rnd() - 0.5) * race.circuit.def.roadHalf * 1.1;
    c.speed = 240 + rnd() * 70;
    c.bestLap = 48 + rnd() * 6; c.lastLap = c.bestLap + rnd() * 2;
    placeCar(c, race.circuit);
  });
  const p = race.cars[0];
  p.dist = base + 118; p.lat = -race.circuit.def.roadHalf * 0.3; p.speed = 288;
  p.drift = 0.85; p.steerVis = 0.9; p.boostMeter = 72; p.boost = kind === 'cover' ? 0.8 : 0;
  placeCar(p, race.circuit);
  race.cars[1].drift = 0.7; race.cars[2].boost = 0.6;
  // pre-fill particles so drift smoke and boost flame read in a still
  for (let i = 0; i < 26; i++) {
    const src = race.cars[i % 4];
    race.particles.push({ x: src.x + (rnd() - 0.5) * 40, y: src.y + (rnd() - 0.5) * 40, vx: 0, vy: 0, life: 0.4 + rnd() * 0.4, kind: i % 3 === 0 ? 'flame' : 'smoke' });
  }
  race.camX = p.x; race.camY = p.y;
  race.msg = kind === 'cover' ? 'LAP 2' : ''; race.msgT = kind === 'cover' ? 1.2 : 0;
  if (kind === 'results') {
    race.cars.forEach(c => { c.finished = true; });
    race.phase = 'race'; finishRace(race);
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot, parseInt(params.get('seed') || '7', 10));

// --- main loop -------------------------------------------------------------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tNow += dt;
  if (screen === 'race' && race && !shot) {
    acc += dt;
    while (acc > 1 / 60) { tickRace(race, input, 1 / 60); acc -= 1 / 60; }
    champ = race.champ;
  }
  if (screen === 'menu') drawMenu(ctx, W, H, selected, champ, tNow);
  else if (race) {
    drawWorld(ctx, race, W, H, tNow);
    drawHUD(ctx, race, W, H);
    if (race.phase === 'results') drawResults(ctx, race, W, H);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
