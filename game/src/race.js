// The race itself: grid, countdown, three laps against seven rivals, drift
// boost, collisions, lap timing and the final classification. Pure state and
// stepping — the renderer only reads what this module computes.

import { RACE, RIVALS, ROAD } from './config.js';
import { buildTrack, curveAhead, findSegment, overlap, seededRandom, segmentIndexAt } from './track.js';

export const PHASE = { MENU: 'menu', COUNTDOWN: 'countdown', RACING: 'racing', FINISHED: 'finished' };

const SEG = ROAD.segmentLength;
const MAX_SPEED = SEG * 60; // world units per second at full tilt
const CENTRIFUGAL = 0.31;

function increase(start, increment, max) {
  let result = start + increment;
  while (result >= max) result -= max;
  while (result < 0) result += max;
  return result;
}

function accelerate(v, accel, dt) { return v + accel * dt; }

export function createRace(trackDef, carDef, seed = 7) {
  const track = buildTrack(trackDef, seed);
  const rand = seededRandom(seed * 31 + 5);
  const cameraDepth = 1 / Math.tan((ROAD.fieldOfView / 2) * Math.PI / 180);
  const playerZ = ROAD.cameraHeight * cameraDepth;

  const player = {
    isPlayer: true, name: 'YOU', car: carDef,
    x: 0, z: 0, speed: 0, steer: 0, driftAngle: 0, drifting: false,
    boost: 0, boosting: 0, offroad: false, scrape: 0, bounce: 0,
    lap: 1, total: 0, finished: false, finishTime: 0,
    lapStart: 0, lapTimes: [], bestLap: Infinity, position: RACE.fieldSize,
  };

  const rivals = RIVALS.map((def, i) => ({
    isPlayer: false, name: def.name, body: def.body, accent: def.accent,
    skill: def.skill, seedPhase: rand() * Math.PI * 2,
    x: 0, z: 0, speed: 0, lap: 1, total: 0, finished: false, finishTime: 0,
    laneTarget: 0, wobble: rand() * 10,
  }));

  const race = {
    track, car: carDef, player, rivals,
    cameraDepth, playerZ,
    phase: PHASE.COUNTDOWN,
    countdown: RACE.countdownSeconds,
    countdownBeep: 4,
    time: 0,
    position: 0, // camera z
    skyOffset: 0, hillOffset: 0,
    message: '', messageTime: 0,
    events: [],
    classification: [],
    maxSpeed: MAX_SPEED * carDef.topSpeed,
  };

  // Grid: two columns behind the line, the player at the back — a race to win.
  // Lap 0 means "not yet across the line": the first crossing starts lap 1.
  const grid = [...rivals, player];
  grid.forEach((car, i) => {
    const row = Math.floor(i / 2);
    car.x = i % 2 === 0 ? -0.45 : 0.45;
    car.z = track.trackLength - (row + 1) * SEG * 4.0 - (car.isPlayer ? SEG * 0.9 : 0);
    car.total = car.z - track.trackLength; // negative until the line is crossed
    car.lap = 0;
  });
  race.position = increase(player.z, -playerZ, track.trackLength);
  return race;
}

function carTotal(car, trackLength) {
  // Distance travelled from the start line: lap 0 is the run-up from the grid,
  // a finished car has covered every lap plus its roll-out past the line.
  return (car.finished ? RACE.laps : car.lap - 1) * trackLength + car.z;
}

function updatePositions(race) {
  const all = [race.player, ...race.rivals];
  for (const car of all) car.total = carTotal(car, race.track.trackLength);
  const sorted = [...all].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  sorted.forEach((car, i) => { car.position = i + 1; });
  race.classification = sorted;
}

function stepRival(race, rival, dt) {
  const track = race.track;
  const seg = findSegment(track, rival.z);
  const ahead = curveAhead(track, rival.z + SEG * 6, 22);
  const topSpeed = MAX_SPEED * rival.skill;
  // Brake for what is coming: sharp bends cap the target speed hard.
  const bendCap = topSpeed * Math.max(0.55, 1 - Math.abs(ahead.worst) * 0.055);
  let target = Math.min(topSpeed, bendCap);
  // Gentle rubber band keeps the field honest without faking a photo-finish.
  const gap = race.player.total - rival.total;
  if (gap > SEG * 50) target *= 1.05;
  else if (gap < -SEG * 50) target *= 0.98;

  if (rival.speed < target) rival.speed = Math.min(target, accelerate(rival.speed, MAX_SPEED * 0.4, dt));
  else rival.speed = Math.max(target, accelerate(rival.speed, -MAX_SPEED * 0.55, dt));

  // Racing line: lean into the bend, wander a little, dodge slower traffic.
  rival.wobble += dt;
  let lane = -ahead.mean * 0.11 + Math.sin(rival.wobble * 0.7 + rival.seedPhase) * 0.22;
  const near = findSegment(track, rival.z + SEG * 3);
  for (const other of near.cars) {
    if (other === rival) continue;
    if (Math.abs(other.x - rival.x) < 0.5) lane = rival.x + (rival.x <= other.x ? -0.55 : 0.55);
  }
  if (Math.abs(race.player.x - rival.x) < 0.45 && Math.abs(race.player.total - rival.total) < SEG * 3) {
    lane = rival.x + (rival.x <= race.player.x ? -0.5 : 0.5);
  }
  rival.laneTarget = Math.max(-0.82, Math.min(0.82, lane));
  const steerRate = 1.6 * dt * (0.4 + rival.speed / MAX_SPEED);
  rival.x += Math.max(-steerRate, Math.min(steerRate, (rival.laneTarget - rival.x) * dt * 2.2));
  rival.x -= seg.curve * CENTRIFUGAL * (rival.speed / MAX_SPEED) * dt * 0.55;
  rival.x = Math.max(-1.15, Math.min(1.15, rival.x));

  const prevZ = rival.z;
  rival.z = increase(rival.z, rival.speed * dt, track.trackLength);
  if (prevZ > rival.z && !rival.finished) {
    if (rival.lap === 0) rival.lap = 1;
    else {
      rival.lap += 1;
      if (rival.lap > RACE.laps) {
        rival.finished = true;
        rival.finishTime = race.time;
        rival.lap = RACE.laps;
      }
    }
  }
}

function stepPlayer(race, input, dt) {
  const p = race.player;
  const track = race.track;
  const seg = findSegment(track, p.z);
  const speedRatio = p.speed / race.maxSpeed;
  const dx = dt * 2.1 * (0.35 + speedRatio) * race.car.grip;

  const startX = p.x;
  const steerInput = input.steerAxis;
  p.steer += ((steerInput || 0) - p.steer) * Math.min(1, dt * 10);

  const wantDrift = input.drift && Math.abs(steerInput) > 0 && speedRatio > 0.42 && !p.offroad;
  if (wantDrift) {
    p.drifting = true;
    p.driftAngle += ((steerInput * 0.55) - p.driftAngle) * Math.min(1, dt * 6);
    p.boost = Math.min(1, p.boost + dt * 0.38);
    p.x += steerInput * dx * 1.5;
    p.speed = accelerate(p.speed, -MAX_SPEED * 0.06, dt);
  } else {
    if (p.drifting && p.boost > 0.25) {
      p.boosting = 0.6 + p.boost * 1.4;
      race.events.push('boost');
    }
    p.drifting = false;
    p.driftAngle += (p.steer * 0.16 - p.driftAngle) * Math.min(1, dt * 8);
    p.x += steerInput * dx;
  }
  p.x -= seg.curve * CENTRIFUGAL * speedRatio * dt * (p.drifting ? 0.45 : 1);

  const topNow = race.maxSpeed * (p.boosting > 0 ? 1.16 : 1);
  if (p.boosting > 0) {
    p.boosting -= dt;
    p.boost = Math.max(0, p.boost - dt * 0.5);
    p.speed = accelerate(p.speed, MAX_SPEED * 0.5 * race.car.accel, dt);
  } else if (input.up) {
    p.speed = accelerate(p.speed, MAX_SPEED * 0.42 * race.car.accel, dt);
  } else if (input.down) {
    p.speed = accelerate(p.speed, -MAX_SPEED * 0.85, dt);
  } else {
    p.speed = accelerate(p.speed, -MAX_SPEED * 0.1, dt);
  }

  p.offroad = Math.abs(p.x) > 1;
  if (p.offroad) {
    if (p.speed > MAX_SPEED * 0.28) p.speed = accelerate(p.speed, -MAX_SPEED * 0.7, dt);
    p.bounce = Math.min(1, p.bounce + dt * 6);
  } else {
    p.bounce = Math.max(0, p.bounce - dt * 6);
  }
  p.speed = Math.max(0, Math.min(topNow, p.speed));
  p.x = Math.max(-2.4, Math.min(2.4, p.x));

  // Traffic: clipping a rival scrubs speed and shoves both cars apart.
  p.scrape = Math.max(0, p.scrape - dt * 3);
  const playerSeg = findSegment(track, p.z + race.playerZ * 0.4);
  for (const other of playerSeg.cars) {
    if (p.speed > other.speed && overlap(p.x, 0.42, other.x, 0.42, 0.85)) {
      p.speed = other.speed * 0.82;
      p.x += p.x <= other.x ? -0.12 : 0.12;
      other.x += other.x <= p.x ? -0.06 : 0.06;
      p.scrape = 1;
      race.events.push('scrape');
    }
  }
  if (Math.abs(p.x - startX) > 0 && p.offroad && speedRatio > 0.5) p.scrape = Math.max(p.scrape, 0.4);

  const prevZ = p.z;
  p.z = increase(p.z, p.speed * dt, track.trackLength);
  if (prevZ > p.z && race.phase === PHASE.RACING && !p.finished) {
    if (p.lap === 0) {
      p.lap = 1;
      p.lapStart = race.time;
      return;
    }
    const lapTime = race.time - p.lapStart;
    if (lapTime > 5) {
      p.lapTimes.push(lapTime);
      p.bestLap = Math.min(p.bestLap, lapTime);
    }
    p.lapStart = race.time;
    p.lap += 1;
    if (p.lap > RACE.laps) {
      p.finished = true;
      p.finishTime = race.time;
      p.lap = RACE.laps;
      race.phase = PHASE.FINISHED;
      race.message = 'FINISH!';
      race.messageTime = 3;
      race.events.push('finish');
    } else {
      race.message = p.lap === RACE.laps ? 'FINAL LAP' : `LAP ${p.lap}`;
      race.messageTime = 2.2;
      race.events.push('lap');
    }
  }
}

export function stepRace(race, input, dt) {
  race.events.length = 0;
  const track = race.track;

  // Refresh segment car lists for collision checks.
  for (const seg of track.segments) seg.cars.length = 0;
  for (const rival of race.rivals) findSegment(track, rival.z).cars.push(rival);

  if (race.phase === PHASE.COUNTDOWN) {
    race.countdown -= dt;
    const beep = Math.ceil(race.countdown);
    if (beep !== race.countdownBeep && beep >= 0) {
      race.countdownBeep = beep;
      race.events.push(beep === 0 ? 'go' : 'count');
    }
    if (race.countdown <= 0) {
      race.phase = PHASE.RACING;
      race.player.lapStart = 0;
      race.message = 'GO!';
      race.messageTime = 1.2;
    }
    race.position = increase(race.player.z, -race.playerZ, track.trackLength);
    updatePositions(race);
    return;
  }

  race.time += dt;
  if (race.messageTime > 0) race.messageTime -= dt;

  for (const rival of race.rivals) if (!rival.finished || rival.speed > 0) stepRival(race, rival, dt);
  if (race.phase === PHASE.RACING) stepPlayer(race, input, dt);
  else {
    // Finished: roll to a stop under autopilot so the scene stays alive.
    const p = race.player;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 0.25 * dt);
    p.z = increase(p.z, p.speed * dt, track.trackLength);
    p.drifting = false;
  }

  race.position = increase(race.player.z, -race.playerZ, track.trackLength);
  const seg = findSegment(track, race.position);
  race.skyOffset = increase(race.skyOffset, 0.001 * seg.curve * (race.player.speed / MAX_SPEED) * dt * 60, 1);
  race.hillOffset = increase(race.hillOffset, 0.002 * seg.curve * (race.player.speed / MAX_SPEED) * dt * 60, 1);
  updatePositions(race);
}

// The screenshot autopilot: full throttle, steer for the racing line, brake
// early for hairpins, drift the long bends. Deterministic for a given seed.
export function autopilotInput(race, style = 'race') {
  const p = race.player;
  const ahead = curveAhead(race.track, p.z + SEG * 4, 26);
  const speedRatio = p.speed / race.maxSpeed;
  let target = Math.max(-0.75, Math.min(0.75, -ahead.mean * 0.13));
  // Overtake: if a rival sits on the line just ahead, swing around them.
  for (const rival of race.rivals) {
    const gap = rival.total - p.total;
    if (gap > 0 && gap < SEG * 9 && Math.abs(rival.x - target) < 0.45) {
      target = rival.x + (target <= rival.x ? -0.62 : 0.62);
    }
  }
  target = Math.max(-0.85, Math.min(0.85, target));
  const steerAxis = p.x < target - 0.06 ? 1 : p.x > target + 0.06 ? -1 : 0;
  const sharp = Math.abs(ahead.worst) > 3.4;
  const brake = sharp && speedRatio > 0.62;
  const drift = style === 'drift' && Math.abs(ahead.mean) > 1.6 && speedRatio > 0.5 && steerAxis !== 0;
  return {
    steerAxis,
    up: !brake, down: brake, drift,
  };
}

export function segmentIndexOf(race, car) {
  return segmentIndexAt(race.track, car.z);
}
