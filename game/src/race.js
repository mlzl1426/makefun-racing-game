// APEX LANTERN GP — race state machine: menu -> countdown -> race ->
// results -> championship table. Owns physics ticks, collisions,
// particles, lap timing and the championship points.
'use strict';

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];
const MAX_SPEED = 330;

function newRace(circuitIdx, champ) {
  const circuit = loadCircuit(CIRCUITS[circuitIdx]);
  const cars = RIVALS.map((d, i) => makeCar(d, i, circuit.def.roadHalf));
  cars.forEach(c => placeCar(c, circuit));
  return {
    circuit, circuitIdx, cars, champ: champ || RIVALS.map(() => 0),
    phase: 'countdown', countT: 3.2, time: 0, particles: [],
    camX: cars[0].x, camY: cars[0].y, shake: 0, msg: '', msgT: 0,
    results: null, padHit: new Set()
  };
}

function placeCar(car, circuit) {
  const p = trackPoint(circuit.line, car.dist, car.lat);
  car.x = p.x; car.y = p.y; car.ang = p.ang + Math.PI / 2;
  car.curveHere = p.curve;
}

function racePositions(race) {
  return [...race.cars].sort((a, b) =>
    (b.lap * race.circuit.line.total + b.dist) - (a.lap * race.circuit.line.total + a.dist));
}

function playerDrive(car, input, dt) {
  const roadHalf = 999; // clamp handled in tick
  const accel = input.up ? 210 : 0;
  const brake = input.down ? 300 : 0;
  car.speed += (accel - brake) * dt;
  car.speed -= car.speed * 0.35 * dt;                       // drag
  if (car.boost > 0) { car.speed += 260 * dt; car.boost -= dt; }
  car.speed = Math.max(0, Math.min(MAX_SPEED + (car.boost > 0 ? 90 : 0), car.speed));
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  car.steerVis += (steer - car.steerVis) * Math.min(1, dt * 10);
  const latSpeed = 150 * Math.min(1, car.speed / 160);
  car.lat += steer * latSpeed * dt;
  // drifting: hard steer at speed charges the boost meter
  const drifting = Math.abs(steer) > 0 && car.speed > 215;
  car.drift = drifting ? Math.min(1, car.drift + dt * 2.2) : Math.max(0, car.drift - dt * 2.6);
  if (car.drift > 0.45) car.boostMeter = Math.min(100, car.boostMeter + dt * 46);
  if (input.boost && car.boostMeter >= 30 && car.boost <= 0) {
    car.boost = 0.4 + car.boostMeter / 70; car.boostMeter = 0;
  }
}

function tickRace(race, input, dt) {
  const { circuit, cars } = race;
  const total = circuit.line.total;
  if (race.phase === 'countdown') {
    race.countT -= dt;
    if (race.countT <= 0) { race.phase = 'race'; race.msg = 'GO!'; race.msgT = 1.1; cars.forEach(c => c.lapStart = 0); }
    return;
  }
  if (race.phase !== 'race') return;
  race.time += dt;
  const order = racePositions(race);
  const leaderDist = order[0].lap * total + order[0].dist;
  for (const car of cars) {
    if (car.finished) { car.speed *= 0.99; }
    else if (car.player) playerDrive(car, input, dt);
    else aiDrive(car, circuit, race.time, leaderDist - car.lap * total);
    // offroad: beyond the tarmac the car bogs down
    car.offroad = Math.abs(car.lat) > circuit.def.roadHalf;
    if (car.offroad) car.speed -= car.speed * 1.6 * dt;
    car.lat = Math.max(-circuit.def.roadHalf - 26, Math.min(circuit.def.roadHalf + 26, car.lat));
    car.dist += car.speed * dt;
    if (car.dist >= total) {
      car.dist -= total; car.lap += 1;
      const lapTime = race.time - car.lapStart; car.lapStart = race.time;
      car.lastLap = lapTime; if (lapTime < car.bestLap) car.bestLap = lapTime;
      if (car.player) { race.msg = car.lap >= circuit.def.laps ? '' : 'LAP ' + (car.lap + 1); race.msgT = 1.4; }
      if (car.lap >= circuit.def.laps && !car.finished) { car.finished = true; car.finishTime = race.time; }
    }
    // boost pads
    circuit.pads.forEach((pad, pi) => {
      const key = car.name + ':' + car.lap + ':' + pi;
      if (!race.padHit.has(key) && Math.abs(car.dist - pad.dist) < 14 && Math.abs(car.lat - pad.lat) < 20) {
        race.padHit.add(key); car.boost = Math.max(car.boost, 0.9);
        if (car.player) { race.msg = 'BOOST PAD!'; race.msgT = 0.9; }
      }
    });
    placeCar(car, circuit);
    spawnParticles(race, car, dt);
  }
  collideCars(race);
  race.msgT = Math.max(0, race.msgT - dt);
  if (cars[0].finished && !race.results) finishRace(race);
}

function collideCars(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dd = Math.abs(a.dist - b.dist), dl = Math.abs(a.lat - b.lat);
    if (dd < 26 && dl < 15 && a.lap === b.lap) {
      const push = (15 - dl) * 0.5 * Math.sign(a.lat - b.lat || 1);
      a.lat += push; b.lat -= push;
      const slow = Math.min(a.speed, b.speed);
      if (a.speed > slow) a.speed = slow + (a.speed - slow) * 0.4;
      if (b.speed > slow) b.speed = slow + (b.speed - slow) * 0.4;
      if (a.player || b.player) race.shake = Math.max(race.shake, 0.25);
    }
  }
}

function spawnParticles(race, car, dt) {
  if (car.drift > 0.3 && car.speed > 120) {
    race.particles.push({ x: car.x, y: car.y, vx: -Math.cos(car.ang) * 30 + (Math.random() - 0.5) * 40, vy: -Math.sin(car.ang) * 30 + (Math.random() - 0.5) * 40, life: 0.7, kind: 'smoke' });
  }
  if (car.offroad && car.speed > 60) {
    race.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.5, kind: 'dust' });
  }
  if (car.boost > 0) {
    race.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.35, kind: 'flame' });
  }
  race.particles = race.particles.filter(p => (p.life -= dt) > 0);
  race.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; });
}

function finishRace(race) {
  const order = racePositions(race);
  race.results = order.map((car, i) => {
    const idx = RIVALS.findIndex(r => r.name === car.name);
    race.champ[idx] += POINTS[i];
    return { name: car.name, color: car.def.color, pos: i + 1, points: POINTS[i], bestLap: car.bestLap, player: car.player };
  });
  race.phase = 'results';
}

function fmtTime(t) {
  if (!isFinite(t) || t <= 0) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
