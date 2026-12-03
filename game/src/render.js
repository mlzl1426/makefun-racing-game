// Drawing: the projected road, roadside furniture, both car shapes, the HUD
// (position, lap, speed, times, boost, minimap), the menu and the results.
// Everything is vector shapes on one canvas — no image files at all.

import { CARS, PALETTE, RACE, ROAD, TRACKS, formatTime, ordinal } from './config.js';
import { findSegment, project, segmentIndexAt } from './track.js';

const W = 1280, H = 720;
const SEG = ROAD.segmentLength;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}

function text(ctx, str, x, y, size, color = PALETTE.ink, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---------------------------------------------------------------- sky & land

function drawSky(ctx, race) {
  const def = race.track.def;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, def.sky[0]);
  grad.addColorStop(0.45, def.sky[1]);
  grad.addColorStop(0.78, def.sky[2]);
  grad.addColorStop(1, def.sky[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun or moon, drifting slowly against the road's turns.
  const sunX = W * 0.72 - race.skyOffset * 60;
  const sunY = H * 0.3;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, def.theme === 'harbor' ? 'rgba(220,235,255,0.9)' : 'rgba(255,214,120,0.95)');
  glow.addColorStop(0.25, 'rgba(255,180,90,0.35)');
  glow.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = def.theme === 'harbor' ? '#eaf3ff' : '#ffe9a8';
  ctx.beginPath(); ctx.arc(sunX, sunY, def.theme === 'harbor' ? 26 : 34, 0, Math.PI * 2); ctx.fill();

  if (def.theme === 'harbor') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 173 + 41) % W + W) % W;
      const sy = (i * 97 + 13) % 190;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // Two silhouette ridges scrolling at different rates sell the speed.
  drawRidge(ctx, race.hillOffset, H * 0.52, 46, def.theme === 'harbor' ? '#0a1428' : '#33193f', 0.9);
  drawRidge(ctx, race.skyOffset, H * 0.57, 30, def.theme === 'harbor' ? '#0e1d38' : '#241332', 0.6);
}

function drawRidge(ctx, offset, baseY, amp, color, seedScale) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY + amp);
  const shift = offset * W * 2;
  for (let x = 0; x <= W; x += 16) {
    const t = (x + shift) * 0.004 * seedScale;
    const y = baseY + Math.sin(t * 3.1) * amp * 0.5 + Math.sin(t * 7.7 + 1.3) * amp * 0.3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, baseY + amp + 40);
  ctx.lineTo(0, baseY + amp + 40);
  ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------- roadside

function drawLantern(ctx, x, y, s, warm) {
  ctx.strokeStyle = '#2a1c14';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.5); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y - s * 1.62, 1, x, y - s * 1.62, s * 0.85);
  glow.addColorStop(0, warm ? 'rgba(255,190,80,0.75)' : 'rgba(255,120,90,0.7)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 0.9, y - s * 2.5, s * 1.8, s * 1.8);
  ctx.fillStyle = warm ? '#ffb84d' : '#ff7a5c';
  ctx.beginPath(); ctx.ellipse(x, y - s * 1.62, s * 0.2, s * 0.27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  ctx.beginPath(); ctx.ellipse(x, y - s * 1.62, s * 0.09, s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
}

function drawCactus(ctx, x, y, s) {
  ctx.fillStyle = '#2e7d4f';
  const w = s * 0.16;
  roundRect(ctx, x - w / 2, y - s * 1.3, w, s * 1.3, w / 2); ctx.fill();
  roundRect(ctx, x - w * 1.7, y - s * 0.95, w * 0.8, s * 0.5, w * 0.4); ctx.fill();
  roundRect(ctx, x + w * 0.9, y - s * 1.1, w * 0.8, s * 0.62, w * 0.4); ctx.fill();
  ctx.fillStyle = '#ff7a5c';
  ctx.beginPath(); ctx.arc(x, y - s * 1.34, s * 0.05, 0, Math.PI * 2); ctx.fill();
}

function drawSign(ctx, x, y, s, index) {
  const hues = ['#37e0c8', '#f15bb5', '#ffd23f', '#00bbf9'];
  const c = hues[index % hues.length];
  ctx.fillStyle = '#131c2e';
  ctx.fillRect(x - s * 0.05, y - s * 1.7, s * 0.1, s * 1.7);
  ctx.fillStyle = '#0b1220';
  roundRect(ctx, x - s * 0.55, y - s * 2.1, s * 1.1, s * 0.5, s * 0.06); ctx.fill();
  ctx.strokeStyle = c; ctx.lineWidth = Math.max(1, s * 0.035);
  roundRect(ctx, x - s * 0.55, y - s * 2.1, s * 1.1, s * 0.5, s * 0.06); ctx.stroke();
  ctx.fillStyle = c;
  const words = ['GP', 'BAR', 'RAMEN', 'HOTEL', '24H'];
  ctx.font = `800 ${Math.max(6, s * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(words[index % words.length], x, y - s * 1.78);
}

function drawBillboard(ctx, x, y, s, index) {
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(x - s * 0.06, y - s * 1.1, s * 0.12, s * 1.1);
  ctx.fillStyle = '#f4f1de';
  roundRect(ctx, x - s * 0.95, y - s * 2.0, s * 1.9, s * 0.95, s * 0.05); ctx.fill();
  ctx.strokeStyle = '#c73e2e'; ctx.lineWidth = Math.max(1, s * 0.04);
  roundRect(ctx, x - s * 0.95, y - s * 2.0, s * 1.9, s * 0.95, s * 0.05); ctx.stroke();
  ctx.fillStyle = '#22223b';
  ctx.font = `900 ${Math.max(6, s * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const lines = ['APEX', 'LANTERN', 'GP →'];
  ctx.fillText(lines[index % lines.length], x, y - s * 1.42);
}

function drawRoadside(ctx, sprite, x, y, scaleW, index) {
  const s = Math.max(2, scaleW * 0.16 * sprite.scale);
  if (sprite.kind === 'lantern') drawLantern(ctx, x, y, s, index % 2 === 0);
  else if (sprite.kind === 'cactus') drawCactus(ctx, x, y, s);
  else if (sprite.kind === 'sign') drawSign(ctx, x, y, s, index);
  else if (sprite.kind === 'billboard') drawBillboard(ctx, x, y, s, index);
  else {
    ctx.fillStyle = '#5a4a42';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.5, y); ctx.lineTo(x - s * 0.15, y - s * 0.42);
    ctx.lineTo(x + s * 0.3, y - s * 0.3); ctx.lineTo(x + s * 0.55, y);
    ctx.closePath(); ctx.fill();
  }
}

// ---------------------------------------------------------------- cars

export function drawCarRear(ctx, cx, cy, w, body, accent, opts = {}) {
  const h = w * 0.52;
  const tilt = opts.tilt || 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.06, w * 0.54, h * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels
  ctx.fillStyle = '#14141c';
  const ww = w * 0.16, wh = h * 0.34;
  roundRect(ctx, -w * 0.52, -wh * 0.75, ww, wh, ww * 0.3); ctx.fill();
  roundRect(ctx, w * 0.52 - ww, -wh * 0.75, ww, wh, ww * 0.3); ctx.fill();
  // Body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.12);
  ctx.quadraticCurveTo(-w * 0.52, -h * 0.52, -w * 0.34, -h * 0.58);
  ctx.lineTo(-w * 0.26, -h * 0.86);
  ctx.quadraticCurveTo(0, -h * 1.02, w * 0.26, -h * 0.86);
  ctx.lineTo(w * 0.34, -h * 0.58);
  ctx.quadraticCurveTo(w * 0.52, -h * 0.52, w * 0.5, -h * 0.12);
  ctx.quadraticCurveTo(0, h * 0.02, -w * 0.5, -h * 0.12);
  ctx.fill();
  // Cabin glass
  ctx.fillStyle = '#18263f';
  ctx.beginPath();
  ctx.moveTo(-w * 0.24, -h * 0.6);
  ctx.lineTo(-w * 0.18, -h * 0.84);
  ctx.quadraticCurveTo(0, -h * 0.94, w * 0.18, -h * 0.84);
  ctx.lineTo(w * 0.24, -h * 0.6);
  ctx.closePath(); ctx.fill();
  // Racing stripe + number roundel
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.045, -h * 0.58, w * 0.09, h * 0.42);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, -h * 0.3, w * 0.085, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22223b';
  ctx.font = `900 ${Math.max(7, w * 0.1)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(opts.number ?? 7), 0, -h * 0.26);
  // Spoiler
  ctx.fillStyle = '#1c1c26';
  ctx.fillRect(-w * 0.3, -h * 0.98, w * 0.06, h * 0.2);
  ctx.fillRect(w * 0.24, -h * 0.98, w * 0.06, h * 0.2);
  roundRect(ctx, -w * 0.42, -h * 1.08, w * 0.84, h * 0.09, h * 0.04); ctx.fill();
  // Tail lights — bright under braking
  const brake = opts.braking;
  ctx.fillStyle = brake ? '#ff2e2e' : '#a31621';
  if (brake) { ctx.shadowColor = '#ff2e2e'; ctx.shadowBlur = w * 0.08; }
  roundRect(ctx, -w * 0.44, -h * 0.34, w * 0.2, h * 0.09, h * 0.04); ctx.fill();
  roundRect(ctx, w * 0.24, -h * 0.34, w * 0.2, h * 0.09, h * 0.04); ctx.fill();
  ctx.shadowBlur = 0;
  // Exhaust flame while boosting
  if (opts.boosting) {
    ctx.fillStyle = 'rgba(80,200,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.06, -h * 0.08); ctx.lineTo(0, h * 0.34); ctx.lineTo(w * 0.06, -h * 0.08);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the road

function renderSegment(ctx, x1, y1, w1, x2, y2, w2, band, isStart, isFinish, ground) {
  const r1 = w1 / 7, r2 = w2 / 7;
  const l1 = w1 / 40, l2 = w2 / 40;
  ctx.fillStyle = band ? ground[1] : ground[0];
  ctx.fillRect(0, y2, W, y1 - y2);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, band ? PALETTE.rumbleLight : PALETTE.rumbleDark);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, band ? PALETTE.rumbleLight : PALETTE.rumbleDark);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, band ? PALETTE.roadLight : PALETTE.roadDark);
  if (isStart || isFinish) {
    // The chequered line: it is where laps are counted, so make it unmissable.
    const cols = 8;
    for (let c = 0; c < cols; c++) {
      const t0 = c / cols, t1 = (c + 1) / cols;
      const ax = x1 - w1 + 2 * w1 * t0, bx = x1 - w1 + 2 * w1 * t1;
      const cx = x2 - w2 + 2 * w2 * t0, dx = x2 - w2 + 2 * w2 * t1;
      polygon(ctx, ax, y1, bx, y1, dx, y2, cx, y2, (c + (band ? 1 : 0)) % 2 ? '#f8f8f8' : '#16161f');
    }
    return;
  }
  if (band) {
    const lanes = ROAD.lanes;
    for (let lane = 1; lane < lanes; lane++) {
      const lx1 = x1 - w1 + (2 * w1 * lane) / lanes;
      const lx2 = x2 - w2 + (2 * w2 * lane) / lanes;
      polygon(ctx, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, PALETTE.lane);
    }
  }
}

function renderRoad(ctx, race) {
  const track = race.track;
  const baseSegment = findSegment(track, race.position);
  const basePercent = (race.position % SEG) / SEG;
  const playerSegment = findSegment(track, race.position + race.playerZ);
  const playerPercent = ((race.position + race.playerZ) % SEG) / SEG;
  const playerY = playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  let maxY = H;
  let x = 0, dx = -(baseSegment.curve * basePercent);
  const startIndex = baseSegment.index;

  for (let n = 0; n < ROAD.drawDistance; n++) {
    const seg = track.segments[(startIndex + n) % track.segmentCount];
    seg.looped = seg.index < startIndex;
    seg.fog = Math.exp(-ROAD.fogDensity * n / ROAD.drawDistance);
    seg.clip = maxY;
    const camZ = race.position - (seg.looped ? track.trackLength : 0);
    project(seg.p1, race.player.x * ROAD.roadWidth - x, playerY + ROAD.cameraHeight, camZ, race.cameraDepth, W, H, ROAD.roadWidth);
    project(seg.p2, race.player.x * ROAD.roadWidth - x - dx, playerY + ROAD.cameraHeight, camZ, race.cameraDepth, W, H, ROAD.roadWidth);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= race.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    const isLine = seg.index === 0 || seg.index === 1;
    renderSegment(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.colorBand === 0, isLine, isLine, track.def.ground);
    maxY = seg.p1.screen.y;
  }

  // Back to front: furniture, then rivals, each clipped by the hills.
  for (let n = ROAD.drawDistance - 1; n > 0; n--) {
    const seg = track.segments[(startIndex + n) % track.segmentCount];
    for (const sprite of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const sx = seg.p1.screen.x + scale * sprite.offset * ROAD.roadWidth * W / 2;
      const sy = seg.p1.screen.y;
      if (sy > seg.clip + 4) continue;
      drawRoadside(ctx, sprite, sx, sy, seg.p1.screen.w, seg.index);
    }
    for (const rival of seg.cars) {
      if (rival.total < race.player.total - SEG * 1.2) continue; // behind the camera
      const scale = seg.p1.screen.scale;
      const percent = ((rival.z % SEG) + SEG) % SEG / SEG;
      const sx = seg.p1.screen.x + scale * rival.x * ROAD.roadWidth * W / 2;
      const sy = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * percent;
      if (sy > seg.clip + 6 || sy > H - 70) continue;
      const carW = Math.min(215, Math.max(6, seg.p1.screen.w * 0.34));
      drawCarRear(ctx, sx, sy, carW, rival.body, rival.accent, { number: race.rivals.indexOf(rival) + 2 });
      if (race.phase === 'racing' && carW > 46 && carW < 175 && sx > 80 && sx < W - 80) text(ctx, rival.name, sx, sy - carW * 0.72, Math.max(11, carW * 0.14), PALETTE.inkDim, 'center', 700);
    }
  }
  return { playerSegment, playerPercent };
}

// ---------------------------------------------------------------- HUD

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const pts = race.track.mapPoints;
  const pad = 14;
  const px = (p) => x + pad + p.x * (w - pad * 2);
  const py = (p) => y + pad + p.y * (h - pad * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  // Start line tick
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(px(pts[0]), py(pts[0]), 4, 0, Math.PI * 2); ctx.fill();
  for (const rival of race.rivals) {
    const p = pts[segmentIndexAt(race.track, rival.z)];
    ctx.fillStyle = rival.body;
    ctx.beginPath(); ctx.arc(px(p), py(p), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  const pp = pts[segmentIndexAt(race.track, race.player.z)];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px(pp), py(pp), 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8442e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px(pp), py(pp), 5.5, 0, Math.PI * 2); ctx.stroke();
}

function drawHud(ctx, race, muted, showResults = false) {
  const p = race.player;
  // Position — the biggest number on screen, top centre.
  if (!showResults) {
    panel(ctx, W / 2 - 92, 14, 184, 86);
    text(ctx, `${ordinal(p.position)}`, W / 2, 72, 52, PALETTE.gold, 'center', 900);
    text(ctx, `of ${RACE.fieldSize}  ·  ${race.track.def.name.toUpperCase()}`, W / 2, 94, 13, PALETTE.inkDim, 'center', 700);
  }

  // Lap and times, top left.
  panel(ctx, 14, 14, 252, 104);
  text(ctx, `LAP ${Math.max(1, p.lap)}/${RACE.laps}`, 28, 52, 32, PALETTE.ink, 'left', 900);
  text(ctx, `TIME ${formatTime(race.time)}`, 28, 80, 17, PALETTE.inkDim, 'left', 700);
  text(ctx, `BEST ${formatTime(p.bestLap)}`, 28, 104, 17, PALETTE.inkDim, 'left', 700);

  // Speed, top right — a big readout plus a rev bar.
  const kmh = Math.round(p.speed / race.maxSpeed * 268);
  panel(ctx, W - 266, 14, 252, 104);
  text(ctx, `${kmh}`, W - 110, 66, 46, PALETTE.ink, 'right', 900);
  text(ctx, 'km/h', W - 96, 66, 16, PALETTE.inkDim, 'left', 700);
  const ratio = Math.min(1, p.speed / race.maxSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, W - 246, 84, 212, 12, 6); ctx.fill();
  ctx.fillStyle = ratio > 0.85 ? '#ff5c3a' : PALETTE.gold;
  roundRect(ctx, W - 246, 84, 212 * ratio, 12, 6); ctx.fill();
  text(ctx, p.drifting ? 'DRIFTING!' : p.boosting > 0 ? 'BOOST!' : p.offroad ? 'OFF ROAD' : race.car.name.toUpperCase(), W - 246, 114, 13, p.drifting || p.boosting > 0 ? PALETTE.boost : PALETTE.inkDim, 'left', 800);

  // Boost meter, bottom left.
  panel(ctx, 14, H - 76, 252, 62);
  text(ctx, 'BOOST  (drift to charge)', 28, H - 50, 13, PALETTE.inkDim, 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 28, H - 42, 224, 14, 7); ctx.fill();
  ctx.fillStyle = PALETTE.boost;
  roundRect(ctx, 28, H - 42, 224 * p.boost, 14, 7); ctx.fill();

  drawMinimap(ctx, race, W - 196, H - 196, 182, 182);

  // Live gap to the car ahead keeps the chase readable.
  const ahead = race.classification[p.position - 2];
  if (ahead && !p.finished && p.speed > race.maxSpeed * 0.08) {
    const gapSec = Math.max(0, (ahead.total - p.total) / Math.max(1, p.speed));
    text(ctx, `▲ ${ahead.name}  +${gapSec.toFixed(1)}s`, W / 2, 128, 16, PALETTE.inkDim, 'center', 700);
  }

  if (race.messageTime > 0 && race.message && !showResults) {
    const scale = race.messageTime > 1.6 ? 1 : 0.7 + race.messageTime * 0.2;
    text(ctx, race.message, W / 2, H * 0.38, 64 * scale, PALETTE.gold, 'center', 900);
  }
  text(ctx, muted ? 'M: sound off' : 'P pause · R restart · M mute', W / 2, H - 10, 12, 'rgba(255,255,255,0.5)', 'center', 600);
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  const label = race.countdown <= 0.4 ? 'GO!' : String(Math.min(3, n));
  ctx.fillStyle = 'rgba(5,8,20,0.35)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, race.track.def.name.toUpperCase(), W / 2, H * 0.3, 40, PALETTE.ink, 'center', 900);
  text(ctx, `${RACE.laps} laps · ${RACE.fieldSize} cars · you start last`, W / 2, H * 0.3 + 34, 19, PALETTE.inkDim, 'center', 700);
  text(ctx, label, W / 2, H * 0.58, 150, label === 'GO!' ? PALETTE.boost : PALETTE.gold, 'center', 900);
  text(ctx, 'W accelerate · S brake · A/D steer · SPACE drift', W / 2, H * 0.72, 20, PALETTE.ink, 'center', 700);
}

// ---------------------------------------------------------------- overlays

export function drawMenu(ctx, menu, frame) {
  // A slow pan over the chosen circuit's colours behind the menu.
  const def = TRACKS[menu.track];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, def.sky[0]); grad.addColorStop(0.55, def.sky[1]); grad.addColorStop(1, def.sky[2]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = def.ground[0];
  ctx.beginPath(); ctx.moveTo(0, H * 0.72);
  for (let x = 0; x <= W; x += 32) ctx.lineTo(x, H * 0.72 + Math.sin((x + frame * 2) * 0.004) * 18);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  // A ribbon of road sweeping through the menu.
  ctx.strokeStyle = '#454a52'; ctx.lineWidth = 64; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-40, H * 0.94);
  ctx.bezierCurveTo(W * 0.3, H * 0.72, W * 0.55, H * 1.02, W * 0.8, H * 0.78);
  ctx.bezierCurveTo(W * 0.95, H * 0.66, W + 40, H * 0.8, W + 40, H * 0.8);
  ctx.stroke();
  ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = 4; ctx.setLineDash([26, 22]);
  ctx.beginPath();
  ctx.moveTo(-40, H * 0.94);
  ctx.bezierCurveTo(W * 0.3, H * 0.72, W * 0.55, H * 1.02, W * 0.8, H * 0.78);
  ctx.stroke(); ctx.setLineDash([]);

  text(ctx, 'APEX LANTERN GP', W / 2, 118, 72, '#ffffff', 'center', 900);
  text(ctx, 'Three laps. Eight cars. One chequered flag.', W / 2, 152, 21, PALETTE.gold, 'center', 700);

  // Circuit cards
  TRACKS.forEach((t, i) => {
    const x = 90 + i * 380, y = 190, w = 340, h = 196;
    const chosen = menu.track === i;
    ctx.fillStyle = chosen ? 'rgba(255,210,63,0.16)' : 'rgba(8,10,24,0.55)';
    roundRect(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = chosen ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = chosen ? 3 : 1.5;
    roundRect(ctx, x, y, w, h, 14); ctx.stroke();
    // Mini outline of the real circuit shape.
    const pts = menu.maps[i];
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, k) => {
      const px = x + 24 + p.x * (w - 48), py = y + 16 + p.y * 96;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
    text(ctx, `${i + 1}  ${t.name}`, x + 20, y + 146, 22, PALETTE.ink, 'left', 900);
    text(ctx, t.tagline, x + 20, y + 172, 14, PALETTE.inkDim, 'left', 600);
  });

  // Car choice
  const car = CARS[menu.car];
  panel(ctx, W / 2 - 330, 420, 660, 150);
  drawCarRear(ctx, W / 2 - 210, 545, 170, car.body, car.accent, { number: 7 });
  text(ctx, car.name, W / 2 - 90, 478, 28, PALETTE.ink, 'left', 900);
  text(ctx, car.note, W / 2 - 90, 504, 15, PALETTE.inkDim, 'left', 600);
  const bars = [['SPEED', car.topSpeed], ['ACCEL', car.accel], ['GRIP', car.grip]];
  bars.forEach(([label, v], i) => {
    const y = 522 + i * 16;
    text(ctx, label, W / 2 - 90, y + 4, 12, PALETTE.inkDim, 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, W / 2 - 20, y - 6, 180, 9, 4); ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, W / 2 - 20, y - 6, 180 * Math.min(1, v / 1.25), 9, 4); ctx.fill();
  });
  text(ctx, '◀ ▶ choose car', W / 2 + 180, 478, 14, PALETTE.inkDim, 'center', 700);

  const pulse = 0.75 + Math.sin(frame * 0.08) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER  —  START RACE', W / 2, 640, 30, PALETTE.gold, 'center', 900);
  ctx.globalAlpha = 1;
  text(ctx, 'Keys 1-3 pick a circuit · click works too · drift with SPACE to charge boost', W / 2, 674, 15, PALETTE.inkDim, 'center', 600);
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(5,8,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  const p = race.player;
  text(ctx, p.position === 1 ? '🏆 VICTORY!' : `FINISHED ${ordinal(p.position).toUpperCase()}`, W / 2, 120, 56, PALETTE.gold, 'center', 900);
  text(ctx, `${race.track.def.name} · your time ${formatTime(p.finishTime)} · best lap ${formatTime(p.bestLap)}`, W / 2, 156, 19, PALETTE.inkDim, 'center', 700);
  panel(ctx, W / 2 - 300, 182, 600, 352);
  race.classification.forEach((car, i) => {
    const y = 226 + i * 38;
    const isYou = car.isPlayer;
    if (isYou) {
      ctx.fillStyle = 'rgba(255,210,63,0.18)';
      roundRect(ctx, W / 2 - 282, y - 26, 564, 34, 8); ctx.fill();
    }
    text(ctx, `${i + 1}`, W / 2 - 250, y, 20, PALETTE.ink, 'center', 900);
    ctx.fillStyle = car.isPlayer ? race.car.body : car.body;
    roundRect(ctx, W / 2 - 218, y - 16, 34, 16, 4); ctx.fill();
    text(ctx, isYou ? 'YOU' : car.name, W / 2 - 168, y, 19, isYou ? PALETTE.gold : PALETTE.ink, 'left', 800);
    const timeLabel = car.finished ? formatTime(car.finishTime) : 'racing…';
    text(ctx, timeLabel, W / 2 + 250, y, 19, PALETTE.inkDim, 'right', 700);
  });
  text(ctx, 'ENTER — race again      M — back to menu', W / 2, 592, 20, PALETTE.ink, 'center', 800);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(5,8,20,0.5)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H * 0.44, 54, PALETTE.ink, 'center', 900);
  text(ctx, 'P resume · R restart · M menu', W / 2, H * 0.44 + 42, 19, PALETTE.inkDim, 'center', 700);
}

// ---------------------------------------------------------------- frame

export function renderFrame(ctx, race, opts = {}) {
  const p = race.player;
  drawSky(ctx, race);
  renderRoad(ctx, race);

  // The player's car, big at the bottom of the frame, leaning with the wheel.
  const speedRatio = p.speed / race.maxSpeed;
  const bounce = p.bounce > 0 ? Math.sin(race.time * 40) * 4 * p.bounce : Math.sin(race.time * 9) * speedRatio * 1.6;
  const carX = W / 2 + p.driftAngle * 60;
  const carY = H - 26 + bounce;
  const carW = 300;
  if (p.drifting) {
    // Tyre smoke curls off the rear wheels while the drift lasts.
    ctx.fillStyle = 'rgba(230,230,240,0.35)';
    for (let i = 0; i < 5; i++) {
      const sx = carX + (i - 2) * 46 + p.driftAngle * -90;
      ctx.beginPath(); ctx.arc(sx, carY - 8 - i * 3, 16 + i * 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (p.scrape > 0.2) {
    ctx.fillStyle = 'rgba(255,190,60,0.9)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + race.time * 7;
      ctx.fillRect(carX + Math.cos(a) * 120, carY - 30 + Math.sin(a) * 16, 5, 5);
    }
  }
  drawCarRear(ctx, carX, carY, carW, race.car.body, race.car.accent, {
    number: 7, tilt: p.driftAngle * 0.32, braking: opts.braking, boosting: p.boosting > 0,
  });

  // Speed lines at the frame edges when the world is really moving.
  if (speedRatio > 0.72) {
    ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.72) * 1.1})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = ((i * 113 + race.time * 900) % H);
      const len = 40 + speedRatio * 70;
      ctx.beginPath(); ctx.moveTo(6, y); ctx.lineTo(6 + len, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 6, y + 40); ctx.lineTo(W - 6 - len, y + 40); ctx.stroke();
    }
  }

  drawHud(ctx, race, opts.muted, opts.showResults);
  if (race.phase === 'countdown') drawCountdown(ctx, race);
  if (race.phase === 'finished' && opts.showResults) drawResults(ctx, race);
  if (opts.paused) drawPause(ctx);
}
