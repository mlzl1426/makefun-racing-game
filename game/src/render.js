// APEX LANTERN GP — world rendering: night sky glow, lantern strings,
// tarmac with kerbs and a chequered start line, boost pads, particles.
'use strict';

function drawWorld(ctx, race, W, H, tNow) {
  const { circuit } = race;
  const def = circuit.def;
  const player = race.cars[0];
  // camera eases after the player, slight look-ahead
  const lookX = Math.cos(player.ang - Math.PI / 2) * player.speed * 0.22;
  const lookY = Math.sin(player.ang - Math.PI / 2) * player.speed * 0.22;
  race.camX += (player.x + lookX - race.camX) * 0.08;
  race.camY += (player.y + lookY - race.camY) * 0.08;
  race.shake = Math.max(0, race.shake - 0.016);
  const shX = race.shake ? (Math.random() - 0.5) * 8 * race.shake * 4 : 0;
  const shY = race.shake ? (Math.random() - 0.5) * 8 * race.shake * 4 : 0;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, def.sky[0]); sky.addColorStop(1, def.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(W / 2 - race.camX + shX, H / 2 - race.camY + shY);

  // ground disc under the whole circuit
  ctx.fillStyle = def.ground;
  ctx.beginPath(); ctx.ellipse(0, 0, 980, 900, 0, 0, Math.PI * 2); ctx.fill();
  // scattered festival dots on the grass
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996, r = 120 + (i * 53) % 820;
    ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.92, 3 + (i % 4), 0, Math.PI * 2); ctx.fill();
  }

  const pts = circuit.line.pts;
  const pathOf = (latOff) => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
      const x = p.x + nx * latOff, y = p.y + ny * latOff;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  // kerbs (red/white) under the tarmac edge
  ctx.lineWidth = def.roadHalf * 2 + 14; ctx.strokeStyle = '#e63946'; pathOf(0); ctx.stroke();
  ctx.lineWidth = def.roadHalf * 2 + 14; ctx.strokeStyle = '#f1faee';
  ctx.setLineDash([26, 26]); pathOf(0); ctx.stroke(); ctx.setLineDash([]);
  // tarmac
  ctx.lineWidth = def.roadHalf * 2; ctx.strokeStyle = '#2b2d42'; pathOf(0); ctx.stroke();
  ctx.lineWidth = def.roadHalf * 2 - 10; ctx.strokeStyle = '#34364f'; pathOf(0); ctx.stroke();
  // centre dashes
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.setLineDash([18, 22]); pathOf(0); ctx.stroke(); ctx.setLineDash([]);

  drawStartLine(ctx, circuit);
  drawBoostPads(ctx, circuit, tNow);
  drawLanterns(ctx, circuit, tNow);

  // particles under cars
  for (const p of race.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 1.6);
    ctx.fillStyle = p.kind === 'flame' ? '#ffb347' : p.kind === 'smoke' ? '#cfd8dc' : '#c9a86a';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 'smoke' ? 7 : 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // cars, player last so it reads on top
  const sorted = [...race.cars].sort((a, b) => (a.player ? 1 : 0) - (b.player ? 1 : 0));
  sorted.forEach(c => drawCar(ctx, c, 1.15));
  ctx.restore();
}

function drawStartLine(ctx, circuit) {
  const p = trackPoint(circuit.line, 0, 0);
  const half = circuit.def.roadHalf;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
  const cell = 9;
  for (let r = 0; r < 2; r++) for (let c = 0; c < Math.floor(half * 2 / cell); c++) {
    ctx.fillStyle = (r + c) % 2 ? '#f8f9fa' : '#111';
    ctx.fillRect(-half + c * cell, -cell + r * cell, cell, cell);
  }
  ctx.restore();
}

function drawBoostPads(ctx, circuit, tNow) {
  for (const pad of circuit.pads) {
    const p = trackPoint(circuit.line, pad.dist, pad.lat);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang + Math.PI / 2);
    const pulse = 0.75 + 0.25 * Math.sin(tNow * 6);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#00f5d4';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-13, 12 - i * 11); ctx.lineTo(0, 2 - i * 11); ctx.lineTo(13, 12 - i * 11);
      ctx.lineTo(13, 17 - i * 11); ctx.lineTo(0, 7 - i * 11); ctx.lineTo(-13, 17 - i * 11);
      ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

const LANTERN_COLORS = ['#ffb347', '#ff5d8f', '#ffe66d', '#7ef0c9', '#4cc9f0', '#ff8c42'];
function drawLanterns(ctx, circuit, tNow) {
  for (const L of circuit.lanterns) {
    const col = LANTERN_COLORS[L.hue % LANTERN_COLORS.length];
    const flick = 0.85 + 0.15 * Math.sin(tNow * 3 + L.x * 0.05);
    const g = ctx.createRadialGradient(L.x, L.y, 1, L.x, L.y, 26 * flick);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.globalAlpha = 0.55; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(L.x, L.y, 26 * flick, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(L.x, L.y, 5.5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(L.x - 3, L.y - 9, 6, 2.5); ctx.fillRect(L.x - 3, L.y + 6.5, 6, 2.5);
  }
}
