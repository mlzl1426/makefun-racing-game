// APEX LANTERN GP — the three lantern-lit circuits.
// Each circuit is a closed loop of control points smoothed into a dense
// centerline. Cars race along the centerline with a lateral offset, so a
// lap is "distance along the loop" and corners are where curvature bites.
'use strict';

const CIRCUITS = [
  {
    id: 'harbor', name: 'Lantern Harbor Loop', laps: 3, roadHalf: 46,
    sky: ['#0a1230', '#1c2a5e'], ground: '#14204a', accent: '#ffb347',
    blurb: 'Gentle harbor bends, long lantern straight',
    points: [[0,-520],[330,-470],[520,-260],[470,-40],[560,180],[360,380],[120,470],[-160,430],[-430,300],[-520,60],[-420,-220],[-240,-430]]
  },
  {
    id: 'pagoda', name: 'Pagoda Hairpins', laps: 3, roadHalf: 42,
    sky: ['#160b2e', '#3a1650'], ground: '#221040', accent: '#ff7ab6',
    blurb: 'Tight hairpins — brake early, drift out',
    points: [[0,-560],[260,-520],[430,-360],[300,-210],[470,-90],[430,140],[220,200],[300,400],[60,520],[-220,470],[-330,280],[-180,150],[-400,40],[-460,-190],[-300,-400]]
  },
  {
    id: 'festival', name: 'Festival Grand Ring', laps: 4, roadHalf: 50,
    sky: ['#04182a', '#0d3a4a'], ground: '#0a2a38', accent: '#7ef0c9',
    blurb: 'Fast ring, boost pads on every exit',
    points: [[0,-600],[380,-540],[640,-320],[700,-40],[560,260],[640,480],[320,640],[-40,600],[-380,660],[-640,460],[-700,120],[-580,-240],[-340,-520]]
  }
];

// Catmull-Rom sampling of a closed loop -> dense centerline with tangents.
function buildCenterline(points, samplesPerSeg) {
  const pts = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      pts.push({ x, y });
    }
  }
  // cumulative length + tangent + curvature per sample
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total; total += a.seg;
    a.ang = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 3 + pts.length) % pts.length], next = pts[(i + 3) % pts.length];
    let d = next.ang - prev.ang;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    pts[i].curve = d; // signed bend over a short window
  }
  return { pts, total };
}

// Point + heading at arc-distance d (wraps), with lateral offset lat.
function trackPoint(line, d, lat) {
  const total = line.total;
  let dd = ((d % total) + total) % total;
  const pts = line.pts;
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (pts[mid].dist + pts[mid].seg < dd) lo = mid + 1; else hi = mid; }
  const p = pts[lo];
  const f = p.seg > 0 ? (dd - p.dist) / p.seg : 0;
  const q = pts[(lo + 1) % pts.length];
  const x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
  const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
  return { x: x + nx * lat, y: y + ny * lat, ang: p.ang, curve: p.curve, idx: lo };
}

// Lantern strings: pairs of glowing lanterns strung across the road edge
// every few samples, plus boost pads at corner exits.
function buildDecor(line, roadHalf) {
  const lanterns = [], pads = [];
  const pts = line.pts;
  for (let i = 0; i < pts.length; i += 6) {
    const p = pts[i];
    const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
    lanterns.push({ x: p.x + nx * (roadHalf + 16), y: p.y + ny * (roadHalf + 16), side: 1, hue: i % 18 });
    lanterns.push({ x: p.x - nx * (roadHalf + 16), y: p.y - ny * (roadHalf + 16), side: -1, hue: (i + 9) % 18 });
  }
  for (let i = 8; i < pts.length; i += 1) {
    const before = Math.abs(pts[i - 6].curve), after = Math.abs(pts[i].curve);
    if (before > 0.22 && after < 0.08) pads.push({ dist: pts[i].dist, lat: (i % 3 - 1) * roadHalf * 0.45 });
  }
  return { lanterns, pads: pads.slice(0, 8) };
}

function loadCircuit(c) {
  const line = buildCenterline(c.points, 14);
  const decor = buildDecor(line, c.roadHalf);
  return { def: c, line, lanterns: decor.lanterns, pads: decor.pads };
}
