// APEX LANTERN GP — HUD and screens: position tower, lap & speed readouts,
// drift-boost meter, live minimap, countdown, results + championship table.
'use strict';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,10,28,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawHUD(ctx, race, W, H) {
  const player = race.cars[0];
  const order = racePositions(race);
  const myPos = order.findIndex(c => c.player) + 1;
  const lapsTotal = race.circuit.def.laps;

  // top-left: position tower
  panel(ctx, 16, 16, 196, 34 + 8 * 21);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('POSITION  ' + myPos + ' / 8', 28, 40);
  ctx.font = '13px system-ui, sans-serif';
  order.forEach((c, i) => {
    const y = 62 + i * 21;
    ctx.fillStyle = c.def.color; ctx.fillRect(28, y - 9, 12, 12);
    ctx.fillStyle = c.player ? '#ffd23f' : '#e8ecff';
    ctx.fillText((i + 1) + '  ' + c.name, 48, y + 2);
    ctx.fillStyle = '#9fb3ff';
    ctx.fillText(c.finished ? 'FIN' : 'L' + Math.min(c.lap + 1, lapsTotal), 172, y + 2);
  });

  // top-centre: lap + race clock
  panel(ctx, W / 2 - 150, 16, 300, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('LAP ' + Math.min(player.lap + 1, lapsTotal) + ' / ' + lapsTotal, W / 2, 48);
  ctx.font = '14px system-ui, sans-serif'; ctx.fillStyle = '#9fb3ff';
  ctx.fillText('TIME ' + fmtTime(race.time) + '   BEST ' + fmtTime(player.bestLap), W / 2, 70);
  ctx.textAlign = 'left';

  // top-right: circuit name
  panel(ctx, W - 300, 16, 284, 62);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(race.circuit.def.name.toUpperCase(), W - 282, 44);
  ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#ffb347';
  ctx.fillText('APEX LANTERN GP · NIGHT RACE', W - 282, 66);

  // bottom-left: speed + drift boost meter
  panel(ctx, 16, H - 118, 300, 102);
  const kmh = Math.round(player.speed * 0.62);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(kmh, 30, H - 62);
  ctx.font = '14px system-ui, sans-serif'; ctx.fillStyle = '#9fb3ff';
  ctx.fillText('km/h', 118, H - 62);
  ctx.fillStyle = player.drift > 0.45 ? '#ff8c42' : '#5a6b9e';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(player.drift > 0.45 ? 'DRIFTING!' : 'DRIFT', 196, H - 62);
  // meter
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(30, H - 48, 268, 14);
  const mw = 268 * player.boostMeter / 100;
  const mg = ctx.createLinearGradient(30, 0, 298, 0);
  mg.addColorStop(0, '#ffb347'); mg.addColorStop(1, '#ff5d3f');
  ctx.fillStyle = mg; ctx.fillRect(30, H - 48, mw, 14);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(player.boostMeter >= 30 ? 'BOOST READY — SPACE' : 'DRIFT TO CHARGE BOOST', 30, H - 24);

  drawMinimap(ctx, race, W - 216, H - 216, 200);
  drawRaceMessage(ctx, race, W, H);
}

function drawMinimap(ctx, race, x, y, size) {
  panel(ctx, x - 8, y - 8, size + 16, size + 16);
  const pts = race.circuit.line.pts;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  pts.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
  const s = size / Math.max(maxX - minX, maxY - minY);
  const mx = px => x + (px - minX) * s + (size - (maxX - minX) * s) / 2;
  const my = py => y + (py - minY) * s + (size - (maxY - minY) * s) / 2;
  ctx.strokeStyle = '#e8ecff'; ctx.lineWidth = 4; ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(mx(p.x), my(p.y)) : ctx.lineTo(mx(p.x), my(p.y)));
  ctx.closePath(); ctx.stroke();
  const sp = trackPoint(race.circuit.line, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(mx(sp.x) - 4, my(sp.y) - 2, 8, 4);
  race.cars.forEach(c => {
    ctx.fillStyle = c.def.color;
    ctx.beginPath(); ctx.arc(mx(c.x), my(c.y), c.player ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    if (c.player) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.stroke(); }
  });
  ctx.fillStyle = '#9fb3ff'; ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('TRACK MAP', x, y + size + 2);
}

function drawRaceMessage(ctx, race, W, H) {
  ctx.textAlign = 'center';
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countT);
    ctx.fillStyle = 'rgba(8,10,28,0.55)'; ctx.fillRect(0, 120, W, 150);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.fillText(n > 0 ? String(n) : 'GO!', W / 2, 228);
    ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(race.circuit.def.name.toUpperCase() + ' — ' + race.circuit.def.laps + ' LAPS · 8 CARS', W / 2, 262);
  } else if (race.msgT > 0 && race.msg) {
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 8;
    ctx.strokeText(race.msg, W / 2, 190);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(race.msg, W / 2, 190);
  }
  ctx.textAlign = 'left';
}

function drawMenu(ctx, W, H, selected, champ, tNow) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a1230'); sky.addColorStop(1, '#241448');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // lantern garland across the top
  for (let i = 0; i < 22; i++) {
    const x = 40 + i * (W - 80) / 21, y = 46 + Math.sin(i * 0.7 + tNow) * 6;
    const col = LANTERN_COLORS[i % LANTERN_COLORS.length];
    const g = ctx.createRadialGradient(x, y, 1, x, y, 30);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.globalAlpha = 0.6; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(x, y, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('APEX LANTERN GP', W / 2, 150);
  ctx.fillStyle = '#e8ecff'; ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('3 lantern-lit circuits · 7 rival AI · drift boost · minimap · championship', W / 2, 188);
  ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#9fb3ff';
  ctx.fillText('Arrows / WASD drive · SPACE boost · drift corners to charge boost · ENTER race', W / 2, 216);

  CIRCUITS.forEach((c, i) => {
    const x = 90 + i * 380, y = 270, w = 340, h = 300;
    panel(ctx, x, y, w, h);
    if (i === selected) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke(); }
    // mini circuit outline
    const line = buildCenterline(c.points, 10);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    line.pts.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    const s = 190 / Math.max(maxX - minX, maxY - minY);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 5; ctx.beginPath();
    line.pts.forEach((p, j) => {
      const px = x + w / 2 + (p.x - (minX + maxX) / 2) * s, py = y + 105 + (p.y - (minY + maxY) / 2) * s;
      j === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(c.name, x + w / 2, y + 238);
    ctx.font = '14px system-ui, sans-serif'; ctx.fillStyle = '#9fb3ff';
    ctx.fillText(c.laps + ' laps · 8 cars · boost pads', x + w / 2, y + 262);
    ctx.fillText(c.blurb, x + w / 2, y + 284);
  });

  // championship strip
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 17px system-ui, sans-serif';
  const table = RIVALS.map((r, i) => ({ name: r.name, pts: champ[i], color: r.color })).sort((a, b) => b.pts - a.pts);
  ctx.fillText('CHAMPIONSHIP:  ' + table.map(t => t.name + ' ' + t.pts).join('   ·   '), W / 2, 650);
  ctx.fillStyle = '#e8ecff'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('← → choose circuit · ENTER start race', W / 2, 692);
  ctx.textAlign = 'left';
}

function drawResults(ctx, race, W, H) {
  ctx.fillStyle = 'rgba(6,8,24,0.78)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 330, 90, 660, 600);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('RACE RESULT', W / 2, 152);
  ctx.fillStyle = '#9fb3ff'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(race.circuit.def.name + ' · ' + race.circuit.def.laps + ' laps', W / 2, 180);
  ctx.textAlign = 'left';
  race.results.forEach((r, i) => {
    const y = 222 + i * 38;
    if (r.player) { ctx.fillStyle = 'rgba(255,210,63,0.16)'; ctx.fillRect(W / 2 - 300, y - 24, 600, 34); }
    ctx.fillStyle = r.color; ctx.fillRect(W / 2 - 288, y - 14, 16, 16);
    ctx.fillStyle = r.player ? '#ffd23f' : '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(r.pos + '.  ' + r.name, W / 2 - 258, y);
    ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#9fb3ff';
    ctx.fillText('best ' + fmtTime(r.bestLap), W / 2 + 60, y);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('+' + r.points + ' pts', W / 2 + 200, y);
  });
  const champTable = RIVALS.map((r, i) => ({ name: r.name, pts: race.champ[i], color: r.color })).sort((a, b) => b.pts - a.pts);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('CHAMPIONSHIP STANDINGS', W / 2, 560);
  ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#e8ecff';
  ctx.fillText(champTable.map((t, i) => (i + 1) + ' ' + t.name + ' ' + t.pts).join('    '), W / 2, 592);
  ctx.fillStyle = '#9fb3ff'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('ENTER next circuit · R race again', W / 2, 640);
  ctx.textAlign = 'left';
}
