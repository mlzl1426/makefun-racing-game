// Circuit geometry: builds the segment list the renderer projects, and the
// flat map outline the minimap draws. A segment carries its curve, its height
// at both ends, and the roadside furniture planted beside it.

import { ROAD } from './config.js';

const SEG = ROAD.segmentLength;

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

export function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * SEG }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    fog: 0,
    clip: 0,
    looped: false,
    colorBand: Math.floor(n / ROAD.rumbleLength) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, rise) {
  const startY = lastY(segments);
  const endY = startY + rise * SEG;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

// Deterministic furniture: the same seed plants the same lanterns every run,
// so screenshots are reproducible and the roadside never changes mid-race.
export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function plantRoadside(segments, theme, seed) {
  const rand = seededRandom(seed);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 4 === 0) seg.sprites.push({ kind: theme, side: -1, offset: -2.4 - rand() * 2.2, scale: 0.9 + rand() * 0.5 });
    if (i % 4 === 2) seg.sprites.push({ kind: theme, side: 1, offset: 2.4 + rand() * 2.2, scale: 0.9 + rand() * 0.5 });
    if (i % 11 === 5) seg.sprites.push({ kind: 'rock', side: rand() < 0.5 ? -1 : 1, offset: (3.6 + rand() * 3) * (rand() < 0.5 ? -1 : 1), scale: 0.7 + rand() * 0.9 });
    if (i % 17 === 9) seg.sprites.push({ kind: 'billboard', side: i % 34 === 9 ? -1 : 1, offset: i % 34 === 9 ? -3.4 : 3.4, scale: 1 });
  }
}

// The flat outline: walk the segments, turning the heading by each curve, so
// the minimap shows the circuit's real shape — hairpins read as hairpins.
function buildMapPoints(segments) {
  const points = [];
  let x = 0, y = 0, heading = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.0062;
    x += Math.sin(heading) * 1;
    y -= Math.cos(heading) * 1;
    points.push({ x, y });
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
  return points.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
}

export function buildTrack(trackDef, seed = 7) {
  const segments = [];
  for (const [enter, hold, leave, curve, rise] of trackDef.sections) {
    addRoad(segments, enter, hold, leave, curve, rise);
  }
  // Close the loop: a gentle run back to the start height.
  const drop = -lastY(segments) / SEG;
  addRoad(segments, 20, 20, 20, 0, drop);
  plantRoadside(segments, trackDef.roadside, seed);
  const trackLength = segments.length * SEG;
  return {
    def: trackDef,
    segments,
    trackLength,
    segmentCount: segments.length,
    mapPoints: buildMapPoints(segments),
  };
}

export function findSegment(track, z) {
  const idx = Math.floor(z / SEG) % track.segmentCount;
  return track.segments[(idx + track.segmentCount) % track.segmentCount];
}

export function segmentIndexAt(track, z) {
  const idx = Math.floor(z / SEG) % track.segmentCount;
  return (idx + track.segmentCount) % track.segmentCount;
}

// How sharp the road gets over the next stretch — rivals brake for this, and
// the autopilot steers by it.
export function curveAhead(track, z, lookaheadSegments) {
  let worst = 0, sum = 0;
  const start = segmentIndexAt(track, z);
  for (let i = 0; i < lookaheadSegments; i++) {
    const c = track.segments[(start + i) % track.segmentCount].curve;
    sum += c;
    if (Math.abs(c) > Math.abs(worst)) worst = c;
  }
  return { worst, mean: sum / lookaheadSegments };
}

export function project(point, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
  const dz = point.world.z - cameraZ;
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = point.world.y - cameraY;
  point.camera.z = dz;
  point.screen.scale = cameraDepth / Math.max(1, dz);
  point.screen.x = Math.round(width / 2 + point.screen.scale * point.camera.x * width / 2);
  point.screen.y = Math.round(height / 2 - point.screen.scale * point.camera.y * height / 2);
  point.screen.w = Math.round(point.screen.scale * roadWidth * width / 2);
}

export function overlap(x1, w1, x2, w2, percent = 1) {
  const half = percent / 2;
  const min1 = x1 - w1 * half, max1 = x1 + w1 * half;
  const min2 = x2 - w2 * half, max2 = x2 + w2 * half;
  return !(max1 < min2 || min1 > max2);
}
