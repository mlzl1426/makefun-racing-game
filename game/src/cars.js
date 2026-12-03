// APEX LANTERN GP — the eight cars: you plus 7 rival AI.
// Each rival has its own colour, silhouette trim, pace and nerve, so the
// field stays close but never identical. Rubber-banding is gentle and
// capped: a clean lap still beats a sloppy one.
'use strict';

const RIVALS = [
  { name: 'YOU',        color: '#ffd23f', trim: '#ff8c1a', pace: 1.00, nerve: 0.80, player: true },
  { name: 'MIRA',       color: '#ff5d8f', trim: '#ffd1e0', pace: 0.995, nerve: 0.92 },
  { name: 'KENJI',      color: '#4cc9f0', trim: '#e0fbff', pace: 0.990, nerve: 0.85 },
  { name: 'SOL',        color: '#f4845f', trim: '#ffe3d3', pace: 0.985, nerve: 0.78 },
  { name: 'NOVA',       color: '#9b5de5', trim: '#e7d4ff', pace: 0.980, nerve: 0.88 },
  { name: 'BRUNO',      color: '#06d6a0', trim: '#d8fff3', pace: 0.975, nerve: 0.72 },
  { name: 'PETRA',      color: '#ef476f', trim: '#ffd6e0', pace: 0.970, nerve: 0.83 },
  { name: 'OMAR',       color: '#8ac926', trim: '#f0ffd6', pace: 0.965, nerve: 0.76 }
];

function makeCar(def, gridSlot, roadHalf) {
  return {
    def, name: def.name, player: !!def.player,
    dist: -gridSlot * 34,                 // arc distance along the loop
    lat: (gridSlot % 2 === 0 ? -1 : 1) * roadHalf * 0.42,
    speed: 0, lap: 0, finished: false, finishTime: 0,
    drift: 0, boost: 0, boostMeter: 0, steerVis: 0,
    aiLat: 0, aiSeed: gridSlot * 1.618 + 0.7,
    lapStart: 0, bestLap: Infinity, lastLap: 0,
    x: 0, y: 0, ang: 0, offroad: false, sparkT: 0
  };
}

// Target speed for an AI car: pace scaled by corner severity ahead,
// nudged by a slow sine "line choice" so rivals weave believably.
function aiDrive(car, circuit, raceTime, leaderDist) {
  const ahead = trackPoint(circuit.line, car.dist + 90 + car.speed * 0.35, 0);
  const bend = Math.abs(ahead.curve);
  const cornerCap = 320 - Math.min(150, bend * 260) * (1.15 - car.def.nerve * 0.3);
  // gentle rubber-band: trailing cars gain up to +4%, leaders shed 2%
  const gap = leaderDist - car.dist;
  const band = 1 + Math.max(-0.02, Math.min(0.04, gap * 0.00004));
  const target = Math.min(320 * car.def.pace * band, cornerCap);
  car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), 140 * 0.016);
  const weave = Math.sin(raceTime * 0.35 + car.aiSeed * 3.1) * circuit.def.roadHalf * 0.55;
  const racingLine = -Math.sign(ahead.curve || 0.001) * circuit.def.roadHalf * 0.35;
  car.aiLat += ((weave * 0.4 + racingLine) - car.aiLat) * 0.02;
  car.lat += (car.aiLat - car.lat) * 0.045;
  car.drift = bend > 0.3 && car.speed > 200 ? Math.min(1, car.drift + 0.05) : Math.max(0, car.drift - 0.06);
  if (car.drift > 0.6) car.boostMeter = Math.min(100, car.boostMeter + 0.8);
  if (car.boostMeter > 85 && bend < 0.1) { car.boost = 1.2; car.boostMeter = 0; }
}

// Draw one car: rounded body, canopy, spoiler, headlight cones at night,
// drift flame + tyre smoke handled by the particle system in race.js.
function drawCar(ctx, car, scale) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.ang + car.steerVis * 0.22 + car.drift * car.steerVis * 0.35);
  ctx.scale(scale, scale);
  const w = 15, h = 30;
  // headlight glow
  const g = ctx.createRadialGradient(0, -h, 2, 0, -h - 26, 46);
  g.addColorStop(0, 'rgba(255,240,190,0.35)'); g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g; ctx.fillRect(-34, -h - 70, 68, 74);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 4, w * 0.75, h * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  // body
  ctx.fillStyle = car.def.color;
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 5); ctx.fill();
  ctx.fillStyle = car.def.trim;
  ctx.fillRect(-w / 2, -h / 2 + 3, w, 4);            // nose stripe
  ctx.fillRect(-w / 2 - 2, h / 2 - 6, w + 4, 4);     // spoiler
  ctx.fillStyle = '#101828';
  ctx.beginPath(); ctx.roundRect(-w / 2 + 3, -6, w - 6, 13, 3); ctx.fill(); // canopy
  // wheels
  ctx.fillStyle = '#0a0a0f';
  [[-w / 2 - 2, -h / 2 + 4], [w / 2 - 2, -h / 2 + 4], [-w / 2 - 2, h / 2 - 9], [w / 2 - 2, h / 2 - 9]]
    .forEach(([wx, wy]) => ctx.fillRect(wx, wy, 4, 7));
  // boost flame
  if (car.boost > 0) {
    const fl = 12 + Math.random() * 10;
    const fg = ctx.createLinearGradient(0, h / 2, 0, h / 2 + fl + 14);
    fg.addColorStop(0, '#fff6c9'); fg.addColorStop(0.4, '#ffb347'); fg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-4, h / 2); ctx.lineTo(0, h / 2 + fl + 14); ctx.lineTo(4, h / 2); ctx.fill();
  }
  ctx.restore();
  if (car.player) { // marker so the eye finds you instantly
    ctx.save(); ctx.translate(car.x, car.y - 34 * scale);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(0, 2); ctx.fill();
    ctx.restore();
  }
}
