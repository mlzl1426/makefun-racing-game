// Apex Lantern GP — boot, the fixed-step loop, menu flow, and the screenshot
// scenes. The race rules live in race.js, the drawing in render.js; this file
// only wires input to state and state to the canvas.

import { CARS, TRACKS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { PHASE, autopilotInput, createRace, stepRace } from './race.js';
import { buildTrack } from './track.js';
import { drawMenu, renderFrame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);

const menu = {
  track: 0,
  car: 0,
  maps: TRACKS.map((t) => buildTrack(t, seed).mapPoints),
};

let race = null;
let paused = false;
let frame = 0;
let resultsAt = 0;

function announce(msg) { statusEl.textContent = msg; }

function startRace() {
  race = createRace(TRACKS[menu.track], CARS[menu.car], seed);
  paused = false;
  resultsAt = 0;
  announce(`Race started on ${TRACKS[menu.track].name}. You start last of eight.`);
}

function backToMenu() {
  race = null;
  paused = false;
  announce('Apex Lantern GP menu. Choose a circuit and a car, then press Enter.');
}

// ---------------------------------------------------------------- shots
// ?shot=grid|race|drift|finish stages a deterministic scene: the autopilot
// drives the real race forward a fixed number of steps, then the frame holds
// still so the screenshot is the game exactly as it plays.

function stageShot(name) {
  menu.track = name === 'drift' ? 1 : name === 'finish' ? 2 : 0;
  menu.car = name === 'drift' ? 2 : 0;
  startRace();
  const idle = { steerAxis: 0, up: false, down: false, drift: false };
  const run = (seconds, drive) => {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i++) stepRace(race, drive ? autopilotInput(race, name === 'drift' ? 'drift' : 'race') : idle, STEP);
  };
  if (name === 'grid') {
    run(2.2, false); // mid-countdown, grid set, lights about to go
    race.countdown = 1.0;
    race.countdownBeep = 1;
  } else if (name === 'drift') {
    run(40, true);
    // Stage the slide on the road itself: centred, sideways, boost charging.
    race.player.x = -0.15;
    race.player.drifting = true;
    race.player.driftAngle = 0.48;
    race.player.boost = 0.62;
    race.player.scrape = 0;
    race.message = 'DRIFT!';
    race.messageTime = 2;
  } else if (name === 'finish') {
    let guard = 0;
    while (race.phase !== PHASE.FINISHED && guard < 60 * 600) {
      stepRace(race, autopilotInput(race, 'race'), STEP);
      guard++;
    }
    run(0.4, false);
  } else {
    run(38, true);
    race.message = race.player.lap >= 2 ? '' : 'LAP 2';
    race.messageTime = race.player.lap >= 2 ? 0 : 1.5;
  }
  return race;
}

// ---------------------------------------------------------------- loop

let last = performance.now();
let accumulator = 0;

function handleMenuKeys(pressed) {
  for (const code of pressed) {
    if (code === 'Digit1') menu.track = 0;
    else if (code === 'Digit2') menu.track = 1;
    else if (code === 'Digit3') menu.track = 2;
    else if (code === 'ArrowLeft' || code === 'KeyA') menu.car = (menu.car + CARS.length - 1) % CARS.length;
    else if (code === 'ArrowRight' || code === 'KeyD') menu.car = (menu.car + 1) % CARS.length;
    else if (code === 'Enter' || code === 'Space') { audio.unlock(); startRace(); }
  }
  const click = input.takeClick();
  if (click) {
    audio.unlock();
    TRACKS.forEach((t, i) => {
      const x = 90 + i * 380;
      if (click.x >= x && click.x <= x + 340 && click.y >= 190 && click.y <= 386) menu.track = i;
    });
    if (click.y >= 420 && click.y <= 570) {
      if (click.x < 640) menu.car = (menu.car + CARS.length - 1) % CARS.length;
      else menu.car = (menu.car + 1) % CARS.length;
    }
    if (click.y >= 600) startRace();
  }
}

function handleRaceKeys(pressed) {
  for (const code of pressed) {
    if (code === 'KeyP' || code === 'Escape') paused = !paused;
    else if (code === 'KeyM') {
      if (race.phase === PHASE.FINISHED) backToMenu();
      else audio.toggleMute();
    } else if (code === 'KeyR') startRace();
    else if (code === 'Enter' && race.phase === PHASE.FINISHED) startRace();
  }
  const click = input.takeClick();
  if (click) audio.unlock();
}

function frameLoop(now) {
  requestAnimationFrame(frameLoop);
  frame++;
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;

  if (!race) {
    handleMenuKeys(input.takePressed());
    drawMenu(ctx, menu, frame);
    return;
  }

  handleRaceKeys(input.takePressed());

  if (shot) {
    renderFrame(ctx, race, { muted: true, showResults: race.phase === PHASE.FINISHED, braking: false });
    return;
  }

  if (!paused) {
    accumulator += elapsed;
    const touch = input.touchSteer();
    const drive = touch && !input.state.up && !input.state.left && !input.state.right
      ? { steerAxis: touch.steer, up: touch.throttle, down: false, drift: false }
      : {
        steerAxis: input.state.steerAxis, up: input.state.up,
        down: input.state.down, drift: input.state.drift,
      };
    while (accumulator >= STEP) {
      stepRace(race, drive, STEP);
      accumulator -= STEP;
      for (const ev of race.events) {
        if (ev === 'count') audio.countdown(false);
        else if (ev === 'go') audio.countdown(true);
        else if (ev === 'lap') { audio.lap(); announce(`Lap ${race.player.lap} of 3, position ${race.player.position}.`); }
        else if (ev === 'scrape') audio.scrape();
        else if (ev === 'finish') { audio.finish(); announce(`Finished ${race.player.position} of 8.`); }
      }
    }
    if (race.phase === PHASE.FINISHED && !resultsAt) resultsAt = now;
  }

  audio.engine(race.player.speed / race.maxSpeed, race.player.drifting, race.phase === PHASE.RACING && !paused);
  renderFrame(ctx, race, {
    muted: audio.muted,
    paused,
    braking: input.state.down,
    showResults: race.phase === PHASE.FINISHED && now - resultsAt > 900,
  });
}

if (shot) stageShot(shot);
requestAnimationFrame(frameLoop);
