// Canvas globe for Global Thermonuclear War. Knows how to draw a world, sites, arcs and
// strikes, and how to report taps. Knows nothing about the rules of the game.
//
// Coordinates: every site is { lat, lon } in degrees. Points on the sphere are unit vectors.
// The camera sits CAM_D earth radii from the centre, so the limb is where z = 1 / CAM_D.

import { useEffect, useRef } from "react";
import { GEO_US, GEO_USSR, GEO_OTHER } from "./geo.js";

const RAD = Math.PI / 180;
const CAM_D = 3.4;
const HORIZON = 1 / CAM_D;
const LIMB = Math.sqrt(CAM_D * CAM_D - 1);
const EARTH_KM = 6371;
const FONT = "'Courier New', monospace";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapLon = d => ((d + 540) % 360 + 360) % 360 - 180;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const PALETTE = {
  hot: "#00ff41", red: "#ff3030", amber: "#ffaa00", ink: "#000900", pale: "#d8ffe0",
  us: "#00ff41", ru: "#ff66aa",
  silo: "#ff8c00", siloDim: "#5a3000",
  bomber: "#ffdd00", bomberDim: "#5a4a00",
};

// Unit silhouettes on a ±11 grid, nose up. The panel's glyphs use the same ones.
const PLANE_HALF = [[0, -10.5], [1.2, -8.5], [1.4, -3.4], [3.7, -1.7], [3.7, -3.4], [4.9, -3.4], [4.9, -0.8],
  [6.9, 0.7], [6.9, -1], [8, -1], [8, 1.5], [10.8, 3.6], [10.8, 5], [1.4, 1.9], [1, 6.6], [4.2, 8.9], [4.2, 10.2], [0, 9.1]];
export const UNIT_SHAPES = {
  silo: [[0, -8], [7, 5], [-7, 5]],
  sub: [[-11, 0], [-7, -3.5], [-2.5, -3.5], [-2.5, -6.5], [2.5, -6.5], [2.5, -3.5], [7, -3.5], [11, 0], [7, 3.5], [-7, 3.5]],
  bomber: [...PLANE_HALF, ...PLANE_HALF.slice(1, -1).reverse().map(([x, y]) => [-x, y])],
};

// ─── Sphere math ──────────────────────────────────────────────────────────────
function toVec(lat, lon) {
  const a = lat * RAD, o = lon * RAD, c = Math.cos(a);
  return [c * Math.cos(o), c * Math.sin(o), Math.sin(a)];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angleBetween = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));

export function greatCircleKm(a, b) {
  return angleBetween(toVec(a.lat, a.lon), toVec(b.lat, b.lon)) * EARTH_KM;
}

function slerp(a, b, ang, t) {
  if (ang < 1e-6) return a;
  const s = Math.sin(ang), p = Math.sin((1 - t) * ang) / s, q = Math.sin(t * ang) / s;
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

// A flight path: great circle lifted off the surface. Repeat shots between the same pair climb a
// little higher so they stay distinguishable. Bombers climb out, then hold a low cruise.
function makeFlight(from, to, kind, variant = 0) {
  const a = toVec(from.lat, from.lon), b = toVec(to.lat, to.lon);
  const ang = angleBetween(a, b);
  const cruise = kind === "bomber";
  const lift = cruise ? 0.035 : (0.1 + 0.2 * ang) * (1 + 0.22 * variant);
  return { a, b, ang, lift, cruise };
}
function flightPoint(f, t) {
  const p = slerp(f.a, f.b, f.ang, t);
  const r = 1 + f.lift * Math.sin(Math.PI * (f.cruise ? Math.min(t * 5, 0.5) : t));
  return [p[0] * r, p[1] * r, p[2] * r];
}

// ─── Geometry prep ────────────────────────────────────────────────────────────
// Long edges (the 49th parallel, the poles) are subdivided so they curve with the sphere.
// `seam` marks edges that only exist because the source map was cut at the antimeridian.
function prepRing(flat) {
  const lonlat = [], vecs = [], seam = [];
  const n = flat.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = flat[i * 2] / 10, y0 = flat[i * 2 + 1] / 10;
    const x1 = flat[j * 2] / 10, y1 = flat[j * 2 + 1] / 10;
    const isSeam = (Math.abs(x0) > 179.8 && Math.abs(x1) > 179.8) || (y0 < -89.5 || y1 < -89.5);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 3));
    for (let k = 0; k < steps; k++) {
      const x = x0 + ((x1 - x0) * k) / steps, y = y0 + ((y1 - y0) * k) / steps;
      lonlat.push(x, y); vecs.push(toVec(y, x)); seam.push(isSeam);
    }
  }
  return { lonlat, vecs, seam };
}
function ringContains(ring, lon, lat) {
  const p = ring.lonlat;
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > lat) !== (p[j + 1] > lat) &&
        lon < ((p[j] - p[i]) * (lat - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  }
  return inside;
}
const US_RINGS = GEO_US.map(prepRing);
const USSR_RINGS = GEO_USSR.map(prepRing);
const LAYERS = [
  { rings: GEO_OTHER.map(prepRing), fill: "#04240f", stroke: "#0b5a26", width: 0.8 },
  { rings: US_RINGS, fill: "#0a4a1e", stroke: "#00d43a", width: 1.3, glow: "rgba(0,255,65,0.16)" },
  { rings: USSR_RINGS, fill: "#421a33", stroke: "#e2588f", width: 1.3, glow: "rgba(255,102,170,0.16)" },
];

const GRATICULE = [];
for (let lon = -180; lon < 180; lon += 15) {
  const line = [];
  for (let lat = -75; lat <= 75; lat += 3) line.push(toVec(lat, lon));
  GRATICULE.push(line);
}
for (let lat = -75; lat <= 75; lat += 15) {
  const line = [];
  for (let lon = -180; lon <= 180; lon += 3) line.push(toVec(lat, lon));
  GRATICULE.push(line);
}

const STARS = Array.from({ length: 420 }, () => {
  const z = Math.random() * 2 - 1, o = Math.random() * Math.PI * 2, c = Math.sqrt(1 - z * z);
  return { v: [c * Math.cos(o), c * Math.sin(o), z], m: Math.random() };
});

// ─── Strike timing ────────────────────────────────────────────────────────────
const IMPACT_MS = 1500;
const INTERCEPT_T = 0.74;   // fraction of the flight where interceptors meet the missile
const FLAK_T = 0.78;        // where a bomber comes into range of the guns
const AAA_T = 0.93;         // where it goes down, if it does
const FLAK_MS = 620;        // how long one burst hangs in the air
const SHELL_MS = 280;       // how long a shell takes to climb to it

const jitter = (v, by) => v.map(k => k + (Math.random() - 0.5) * 2 * by);

// Flak along the last stretch of a bomber's run. Each burst has its place, its moment and the gun
// that fired it. The last one finds the aircraft if it was shot down.
function makeFlak(flight, outcome) {
  const end = outcome === "shotdown" ? AAA_T : 1, n = 30;
  return Array.from({ length: n }, (_, k) => {
    const born = FLAK_T + ((end - FLAK_T) * (k + 1)) / n;
    const on = outcome === "shotdown" && k === n - 1;
    return {
      born,
      at: on ? flightPoint(flight, born) : jitter(flightPoint(flight, born + 0.03 * Math.random()), 0.034),
      gun: jitter(slerp(flight.a, flight.b, flight.ang, Math.min(1, born + 0.05)), 0.05),
    };
  });
}

// Until it fires, a submarine circles its patrol station: a slow loop about 5° across, so the
// marker never strays far from the position the odds are worked out from.
const PATROL_MS = 48000;
const onPatrol = site => site.kind === "sub" && !site.launched;
function patrolSpot(site, now) {
  const a = (now / PATROL_MS) * 2 * Math.PI + site.lon;   // the longitude just staggers the boats
  return { lat: site.lat + 1.2 * Math.sin(a), lon: site.lon + (2.4 * Math.cos(a)) / Math.cos(site.lat * RAD) };
}

// A submarine's run from its patrol station through sea waypoints to its firing point.
function makeVoyage(from, route, color) {
  const pts = [from, ...route].map(p => toVec(p.lat, p.lon)), marks = [0];
  for (let i = 1; i < pts.length; i++) marks.push(marks[i - 1] + angleBetween(pts[i - 1], pts[i]));
  return { pts, marks, color, shots: 0, start: 150, dur: clamp(1500 + 700 * marks.at(-1), 1800, 3000) };
}
function voyagePoint(v, u) {
  const d = clamp(u, 0, 1) * v.marks.at(-1);
  const i = Math.max(1, v.marks.findIndex(m => m >= d)), leg = v.marks[i] - v.marks[i - 1];
  return slerp(v.pts[i - 1], v.pts[i], leg, leg ? (d - v.marks[i - 1]) / leg : 1);
}

// list: [{ from, to, kind, color, outcome, sourceId, targetId, variant?, interceptors?, route? }]
// `route` is a submarine's sea lane; its missiles leave from the last point on it.
export function scheduleStrikes(list) {
  const gap = clamp(2200 / Math.max(1, list.length), 70, 260);
  const voyages = new Map();
  const strikes = list.map((s, i) => {
    let from = s.from, delay = 250 + i * gap;
    if (s.route) {
      if (!voyages.has(s.sourceId)) voyages.set(s.sourceId, makeVoyage(onPatrol(s.from) ? patrolSpot(s.from, performance.now()) : s.from, s.route, s.color));
      const v = voyages.get(s.sourceId);
      from = s.route.at(-1);
      delay = v.start + v.dur + 200 + 300 * v.shots++;
    }
    const flight = makeFlight(from, s.to, s.kind, s.variant), bomber = s.kind === "bomber";
    return {
      ...s, flight, delay,
      guards: (s.interceptors || []).map(c => toVec(c.lat, c.lon)),
      flak: bomber ? makeFlak(flight, s.outcome) : null,
      dur: bomber ? 4600 : 2500,
    };
  });
  const total = strikes.reduce((m, s) => Math.max(m, s.delay + s.dur), 0) + IMPACT_MS;
  return { strikes, voyages: [...voyages.values()], total };
}

// ─── Renderer ─────────────────────────────────────────────────────────────────
function createGlobe(canvas, callbacks) {
  const ctx = canvas.getContext("2d");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let W = 0, H = 0, R = 1, cx = 0, cy = 0;
  let cam = { lat: 52, lon: -60, zoom: 1 };
  let move = null;            // camera flight in progress
  let sway = 0, drift = 0;    // idle sway in degrees, and how much of it is applied (0 to 1)
  let view = null;            // last requested view, re-fitted on resize
  let userMoved = false;
  let scene = { sites: [], arcs: [] };
  let siteVecs = [];
  let arcFlights = [];
  let battle = null;          // { strikes, voyages, total, loop, start }
  let basis = null;
  let hover = null;
  let missileSpots = [];
  let raf = 0, last = 0;

  // ── Camera ──
  function baseRadius() { return Math.max(40, Math.min(W, H - (view?.padTop || 0)) * 0.43); }
  function setBasis(c) {
    const a = c.lat * RAD, o = c.lon * RAD;
    const sa = Math.sin(a), ca = Math.cos(a), so = Math.sin(o), co = Math.cos(o);
    basis = { e: [-so, co, 0], n: [-sa * co, -sa * so, ca], f: [ca * co, ca * so, sa] };
    R = baseRadius() * c.zoom;
    cx = W / 2;
    cy = H / 2 + (view?.padTop || 0) / 2;
  }
  function project(p) {
    const x = dot(p, basis.e), y = dot(p, basis.n), z = dot(p, basis.f);
    const k = (R * LIMB) / (CAM_D - z);
    const sx = x * k, sy = y * k;
    const above = p[0] * p[0] + p[1] * p[1] + p[2] * p[2] > 1.0001;
    const hidden = z < HORIZON && (!above || sx * sx + sy * sy < R * R);
    return { x: cx + sx, y: cy - sy, hidden };
  }
  // Zoom that brings every point in `fit` inside the canvas from the view's centre.
  function fitZoom(v) {
    if (!v.fit?.length) return v.zoom || 1;
    setBasis({ ...v, zoom: 1 });
    const mx = W * 0.5 - 26, my = (H - (v.padTop || 0)) * 0.5 - 24;
    let z = 6;
    for (const s of v.fit) {
      const p = project(toVec(s.lat, s.lon));
      z = Math.min(z, mx / Math.max(1, Math.abs(p.x - cx)), my / Math.max(1, Math.abs(p.y - cy)));
    }
    // On large screens stop short of filling the pane, so the curve of the planet stays in view.
    const roomy = Math.max(1.35, 430 / baseRadius());
    return clamp(z, 0.7, Math.min(6, roomy));
  }
  function lookAt(v, instant) {
    view = v;
    userMoved = false;
    if (!W) return;
    const to = { lat: v.lat, lon: v.lon, zoom: fitZoom(v) };
    if (instant || calm.matches) { cam = to; move = null; return; }
    const hop = angleBetween(toVec(cam.lat, cam.lon), toVec(to.lat, to.lon));
    const turn = wrapLon(to.lon - cam.lon);
    if (hop < 0.01 && Math.abs(Math.log(to.zoom / cam.zoom)) < 0.02) { cam = to; move = null; return; }
    move = { from: { ...cam }, to, turn, hop, start: performance.now(), dur: 500 + 550 * hop };
  }
  function stepCamera(now, dt) {
    if (move) {
      const t = clamp((now - move.start) / move.dur, 0, 1), e = easeInOut(t);
      const dip = 0.28 * move.hop * Math.sin(Math.PI * e);   // pull back mid-hop so the planet reads
      const z0 = Math.log(move.from.zoom), z1 = Math.log(move.to.zoom);
      cam = {
        lat: move.from.lat + (move.to.lat - move.from.lat) * e,
        lon: move.from.lon + move.turn * e,
        zoom: Math.exp(z0 + (z1 - z0) * e - dip),
      };
      if (t >= 1) move = null;
    } else if (view?.spin && !userMoved && !calm.matches) {
      cam.lon = wrapLon(cam.lon + view.spin * dt);
    }
    // Sway fades in and out, so the globe never jumps when a flight ends or a finger lands.
    const idle = view?.sway && !userMoved && !move && !calm.matches;
    if (idle) sway = view.sway;
    drift = calm.matches ? 0 : drift + ((idle ? 1 : 0) - drift) * Math.min(1, dt * 2.5);
    const k = sway * drift;
    setBasis({ ...cam, lon: cam.lon + k * Math.sin(now / 2600), lat: cam.lat + 0.25 * k * Math.sin(now / 3400) });
  }

  // ── World ──
  function drawSky(now) {
    ctx.fillStyle = "#000500";
    ctx.fillRect(0, 0, W, H);
    const spread = Math.max(W, H) * 0.75;
    for (const s of STARS) {
      const z = dot(s.v, basis.f);
      if (z > -0.15) continue;
      const x = cx + (dot(s.v, basis.e) / -z) * spread, y = cy - (dot(s.v, basis.n) / -z) * spread;
      if (x < 0 || y < 0 || x > W || y > H) continue;
      ctx.globalAlpha = 0.18 + s.m * 0.55 * (0.8 + 0.2 * Math.sin(now / 700 + s.m * 40));
      ctx.fillStyle = s.m > 0.9 ? PALETTE.pale : "#5fae78";
      const r = s.m > 0.92 ? 1.6 : 1;
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;
  }
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  // Extends the path to p, lifting the pen while p is behind the globe. Returns whether it's down.
  function plot(p, pen) {
    if (p.hidden) return false;
    if (pen) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    return true;
  }
  function drawOcean() {
    const halo = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.2);
    halo.addColorStop(0, "rgba(60,255,130,0.5)");
    halo.addColorStop(0.18, "rgba(20,220,90,0.2)");
    halo.addColorStop(1, "rgba(0,120,50,0)");
    ctx.fillStyle = halo;
    circle(cx, cy, R * 1.2); ctx.fill();
    const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R);
    sea.addColorStop(0, "#053a24");
    sea.addColorStop(0.55, "#02200f");
    sea.addColorStop(1, "#000d05");
    ctx.fillStyle = sea;
    circle(cx, cy, R); ctx.fill();
  }
  function drawGraticule() {
    ctx.strokeStyle = "rgba(0,200,80,0.17)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const line of GRATICULE) {
      let pen = false;
      for (const v of line) pen = plot(project(v), pen);
    }
    ctx.stroke();
  }
  // Points past the horizon are pulled onto the limb, walking around it rather than cutting
  // across. That preserves which side of the outline is land unless the outline encloses the
  // point directly behind the globe, in which case the fill inverts and adding the whole disc
  // (even-odd) flips it back.
  function traceFill(ring, anti) {
    const pts = ring.vecs.map(project);
    if (pts.every(p => p.hidden)) return;
    let prev = null;
    const limbAngle = p => Math.atan2(p.y - cy, p.x - cx);
    const put = (x, y, first) => (first ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    const step = (p, first) => {
      if (!p.hidden) { put(p.x, p.y, first); prev = null; return; }
      const a = limbAngle(p);
      if (prev !== null) {
        let d = a - prev;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        const n = Math.floor(Math.abs(d) / 0.08);
        for (let k = 1; k <= n; k++) {
          const b = prev + (d * k) / (n + 1);
          ctx.lineTo(cx + R * Math.cos(b), cy + R * Math.sin(b));
        }
      }
      put(cx + R * Math.cos(a), cy + R * Math.sin(a), first);
      prev = a;
    };
    pts.forEach((p, i) => step(p, i === 0));
    step(pts[0], false);
    ctx.closePath();
    if (ringContains(ring, anti.lon, anti.lat)) {
      ctx.moveTo(cx + R, cy);
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
    }
  }
  function traceCoast(ring) {
    let pen = false;
    const n = ring.vecs.length;
    for (let i = 0; i <= n; i++) pen = plot(project(ring.vecs[i % n]), pen && !ring.seam[(i - 1 + n) % n]);
  }
  function drawLand() {
    const f = basis.f;
    const anti = { lat: Math.asin(clamp(-f[2], -1, 1)) / RAD, lon: Math.atan2(-f[1], -f[0]) / RAD };
    ctx.lineJoin = "round";
    for (const layer of LAYERS) {
      ctx.fillStyle = layer.fill;
      for (const ring of layer.rings) { ctx.beginPath(); traceFill(ring, anti); ctx.fill("evenodd"); }
      ctx.beginPath();
      for (const ring of layer.rings) traceCoast(ring);
      if (layer.glow) { ctx.strokeStyle = layer.glow; ctx.lineWidth = 5; ctx.stroke(); }
      ctx.strokeStyle = layer.stroke; ctx.lineWidth = layer.width; ctx.stroke();
    }
  }
  function drawShade() {
    const dark = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.35, cx, cy, R);
    dark.addColorStop(0, "rgba(0,8,3,0)");
    dark.addColorStop(0.7, "rgba(0,8,3,0.16)");
    dark.addColorStop(1, "rgba(0,8,3,0.62)");
    ctx.fillStyle = dark;
    circle(cx, cy, R); ctx.fill();
    ctx.strokeStyle = "rgba(120,255,170,0.55)";
    ctx.lineWidth = 1.2;
    circle(cx, cy, R); ctx.stroke();
  }

  // ── Flight paths ──
  function strokeSpan(f, t0, t1, surface) {
    const n = Math.max(2, Math.ceil((t1 - t0) * 48));
    let pen = false;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      pen = plot(project(surface ? slerp(f.a, f.b, f.ang, t) : flightPoint(f, t)), pen);
    }
    ctx.stroke();
  }
  function drawTrail(f, t0, t1, color, strength = 1) {
    if (t1 <= t0) return;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.globalAlpha = strength; ctx.lineWidth = 2;
    strokeSpan(f, t0, t1, true);
    const bands = 6;
    ctx.strokeStyle = color;
    for (let b = 0; b < bands; b++) {
      const a = t0 + ((t1 - t0) * b) / bands, z = t0 + ((t1 - t0) * (b + 1)) / bands;
      const glow = (0.3 + (0.7 * (b + 1)) / bands) * strength;
      ctx.globalAlpha = glow * 0.22; ctx.lineWidth = 6; strokeSpan(f, a, z);
      ctx.globalAlpha = glow; ctx.lineWidth = 1.7; strokeSpan(f, a, z);
    }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }
  function glowDot(p, r, color, alpha = 1) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha; ctx.fillStyle = g;
    circle(p.x, p.y, r); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawWarhead(f, t, color) {
    const p = project(flightPoint(f, t));
    if (p.hidden) return p;
    glowDot(p, 11, color, 0.75);
    ctx.fillStyle = PALETTE.pale;
    circle(p.x, p.y, 2.6); ctx.fill();
    return p;
  }

  function drawOrders(now) {
    missileSpots = [];
    const heads = [];
    scene.arcs.forEach((arc, i) => {
      const f = arcFlights[i];
      if (!arc.inbound) {
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = calm.matches ? 0 : -now / 45;
        ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.6; strokeSpan(f, 0, 1, true);
        ctx.strokeStyle = arc.color; ctx.lineWidth = 1.6; strokeSpan(f, 0, 1);
        ctx.setLineDash([]);
        return;
      }
      // Staggered along the path so badges near the pole don't pile up.
      const t = 0.4 + 0.2 * ((i * 0.618) % 1);
      drawTrail(f, 0, t, arc.color, arc.muted ? 0.55 : 0.9);
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = arc.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2;
      strokeSpan(f, t, 1);
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const p = arc.kind === "bomber" ? drawPlane(f, t, arc.color) : drawWarhead(f, t, arc.color);
      if (!p.hidden) heads.push({ arc, p });
    });
    for (const { arc, p } of heads) {
      const by = p.y - 14;
      ctx.fillStyle = PALETTE.ink; ctx.strokeStyle = arc.guards ? PALETTE.hot : arc.color; ctx.lineWidth = 1.4;
      circle(p.x, by, 8.5); ctx.fill(); ctx.stroke();
      text(String(arc.index + 1), p.x, by + 3.5, arc.color, 10, "center");
      if (arc.guards) text(`×${arc.guards}`, p.x + 11, by + 3.5, PALETTE.hot, 10, "left");
      if (!arc.muted) missileSpots.push({ x: p.x, y: by + 5, index: arc.index });
    }
  }

  // ── Sites ──
  function text(str, x, y, color, size, align) {
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,9,0,0.85)"; ctx.lineJoin = "round";
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function poly(x, y, s, pts) {
    ctx.beginPath();
    pts.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * s, y + b * s) : ctx.moveTo(x + a * s, y + b * s)));
    ctx.closePath();
  }
  const unitScale = () => clamp(R / 330, 0.62, 1.2);
  // A unit under way: aircraft turn to their heading, submarines are always seen side on.
  function drawUnit(kind, p, turn, size, color, alpha = 1) {
    if (color) glowDot(p, 15 * size, color, 0.4 * alpha);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(turn);
    ctx.globalAlpha = alpha;
    poly(0, 0, size, UNIT_SHAPES[kind]);
    ctx.fillStyle = PALETTE[kind] || color; ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Points along its flight path. `sink` 0..1 brings it down out of control.
  function drawPlane(f, t, color, alpha = 1, sink = 0) {
    const v = flightPoint(f, t), drop = 1 - (sink * f.lift) / (1 + f.lift);
    const p = project(v.map(k => k * drop)), q = project(flightPoint(f, t + 0.01));
    if (p.hidden) return p;
    const base = project(v);
    drawUnit("bomber", p, Math.atan2(q.y - base.y, q.x - base.x) + Math.PI / 2 + sink * 5, unitScale() * 1.5 * (1 - 0.5 * sink), color, alpha);
    return p;
  }
  function drawSites(now, downed, away) {
    const s = unitScale();
    const pulse = calm.matches ? 0.5 : (Math.sin(now / 260) + 1) / 2;
    const spots = [];
    scene.sites.forEach((site, i) => {
      if (away.has(site.id)) return;
      const p = project(siteVecs[i]);
      if (p.hidden || p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) return;
      const dead = !site.alive || downed.has(site.id);
      spots.push({ site, p, dead });
      const spent = site.launched;
      if (dead) {
        const flicker = calm.matches ? 0.5 : 0.4 + 0.15 * Math.sin(now / 180 + i * 2);
        glowDot(p, 13 * s, "rgba(255,70,30,1)", flicker);
        ctx.strokeStyle = PALETTE.red; ctx.lineWidth = 1.8;
        const d = 4 * s;
        ctx.beginPath(); ctx.moveTo(p.x - d, p.y - d); ctx.lineTo(p.x + d, p.y + d);
        ctx.moveTo(p.x + d, p.y - d); ctx.lineTo(p.x - d, p.y + d); ctx.stroke();
        return;
      }
      ctx.globalAlpha = spent ? 0.5 : 1;
      if (site.kind === "city") {
        const col = PALETTE[site.side];
        glowDot(p, 12 * s, col, 0.38);
        ctx.fillStyle = col; ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
        circle(p.x, p.y, 4.6 * s); ctx.fill(); ctx.stroke();
        for (let k = 0; k < site.interceptors; k++) {
          ctx.fillStyle = PALETTE.pale;
          ctx.fillRect(p.x + (k - (site.interceptors - 1) / 2) * 4.4 * s - 1.2, p.y - 9.5 * s, 2.4, 2.4);
        }
      } else {
        if (onPatrol(site) && !calm.matches) drawWake(site, now);
        ctx.fillStyle = site.kind === "sub" ? PALETTE[site.side] : PALETTE[site.kind + (spent ? "Dim" : "")];
        ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1;
        poly(p.x, p.y, s, UNIT_SHAPES[site.kind]); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (site.targetable) {
        ctx.strokeStyle = PALETTE.red; ctx.globalAlpha = 0.45 + 0.4 * pulse; ctx.lineWidth = 1.4;
        circle(p.x, p.y, 11 * s); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (site.selected) {
        ctx.strokeStyle = PALETTE.hot; ctx.lineWidth = 2;
        circle(p.x, p.y, (12 + 4 * pulse) * s); ctx.stroke();
      }
      if (site.badge > 0) text(`×${site.badge}`, p.x + 9 * s, p.y - 6 * s, PALETTE.hot, 10, "left");
    });
    drawLabels(spots, s);
    return spots;
  }
  function drawWake(site, now) {
    ctx.strokeStyle = PALETTE[site.side]; ctx.lineWidth = 1.3;
    for (let b = 0; b < 4; b++) {
      ctx.globalAlpha = 0.1 * (b + 1);
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i <= 3; i++) {
        const s = patrolSpot(site, now - 9000 * (1 - (b + i / 3) / 4));
        pen = plot(project(toVec(s.lat, s.lon)), pen);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Names appear once zoomed in, biggest cities first, skipping any that would overlap.
  function drawLabels(spots, s) {
    const zoomed = cam.zoom > 1.25;
    const rank = x => (x.site.id === hover || x.site.selected ? 100 : x.site.kind === "city" ? 10 + x.site.pop : 1);
    const taken = spots.map(({ p }) => [p.x - 6 * s, p.y - 6 * s, p.x + 6 * s, p.y + 6 * s]);
    for (const spot of [...spots].sort((a, b) => rank(b) - rank(a))) {
      const { site, p, dead } = spot;
      const must = site.id === hover || site.selected;
      if (!must && !zoomed && !(dead && site.casualties)) continue;
      const label = dead && site.casualties ? `${zoomed ? site.name + " " : ""}−${site.casualties.toFixed(1)}M`
        : must ? `${site.name}${{ silo: " SILO", sub: " SSBN" }[site.kind] || ""}` : site.name;
      const size = R > 420 ? 11 : 9, w = label.length * size * 0.61, gap = 9 * s + 2;
      const slots = [[p.x + gap, p.y + 3], [p.x - gap - w, p.y + 3], [p.x - w / 2, p.y + 16 * s + 3], [p.x - w / 2, p.y - 13 * s]];
      const free = slots.find(([x, y]) => x > 2 && x + w < W - 2 && !taken.some(b => x < b[2] && x + w > b[0] && y - 8 < b[3] && y + 2 > b[1]));
      const at = free || (must ? slots[p.x + gap + w < W ? 0 : 1] : null);
      if (!at) continue;
      taken.push([at[0], at[1] - 8, at[0] + w, at[1] + 2]);
      text(label, at[0], at[1], dead ? "#ff7a6a" : must ? "#ffffff" : PALETTE[site.kind] || PALETTE[site.side], size, "left");
    }
  }

  // ── Battle ──
  function groundRing(center, ang, color, alpha, width) {
    if (alpha <= 0) return;
    const helper = Math.abs(center[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const u0 = cross(center, helper), l = Math.hypot(...u0), u = u0.map(v => v / l), v = cross(center, u);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = width;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= 40; i++) {
      const q = (i / 40) * Math.PI * 2, c = Math.cos(q) * sa, s = Math.sin(q) * sa;
      pen = plot(project([0, 1, 2].map(k => center[k] * ca + u[k] * c + v[k] * s)), pen);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function drawVoyage(v, elapsed) {
    const u = clamp((elapsed - v.start) / v.dur, 0, 1), e = u * u * (3 - 2 * u);
    const p = project(voyagePoint(v, e));
    if (u < 1) {                                // wake, fading astern
      const tail = Math.min(0.22, e);
      for (let b = 0; b < 4; b++) {
        ctx.strokeStyle = "#9fd4ff"; ctx.globalAlpha = 0.16 * (b + 1); ctx.lineWidth = 1 + b * 0.4;
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i <= 8; i++) pen = plot(project(voyagePoint(v, e - tail * (1 - (b + i / 8) / 4))), pen);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (!p.hidden) drawUnit("sub", p, 0, unitScale(), v.color);
  }
  function drawFlak(s, t) {
    s.flak.forEach((b, k) => {
      const age = (t - b.born) * s.dur;
      if (age < -SHELL_MS || age > FLAK_MS) return;
      const at = project(b.at);
      if (at.hidden) return;
      if (age < 0) {                            // tracer on its way up
        const gun = project(b.gun), h = 1 + age / SHELL_MS, tail = Math.max(0, h - 0.4);
        if (gun.hidden) return;
        ctx.strokeStyle = "#ffe08a"; ctx.globalAlpha = 0.95; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(gun.x + (at.x - gun.x) * tail, gun.y + (at.y - gun.y) * tail);
        ctx.lineTo(gun.x + (at.x - gun.x) * h, gun.y + (at.y - gun.y) * h);
        ctx.stroke(); ctx.globalAlpha = 1;
        return;
      }
      const q = age / FLAK_MS, size = unitScale() * (1.4 + 2.6 * Math.sqrt(q) + (k % 3) * 0.5);
      ctx.fillStyle = "#cfc6ae"; ctx.globalAlpha = 0.55 * (1 - q);
      circle(at.x, at.y, size); ctx.fill(); ctx.globalAlpha = 1;
      if (age > 240) return;
      const flash = 1 - age / 240;
      glowDot(at, unitScale() * 13, "rgba(255,190,70,1)", flash);
      ctx.fillStyle = "#fff6d8"; ctx.globalAlpha = flash;
      circle(at.x, at.y, unitScale() * 2.2); ctx.fill(); ctx.globalAlpha = 1;
    });
  }
  // A bomber flies the whole way: contrail, flak near the target, then either the bomb lands and
  // it flies on, or it goes down trailing smoke.
  function drawBomber(s, t, after) {
    const f = s.flight, down = s.outcome === "shotdown", stop = down ? AAA_T : 1;
    const fade = clamp(1 - after / 900, 0, 1);
    if (fade > 0) drawTrail(f, clamp(t - 0.22, 0, stop), Math.min(t, stop), s.color, 0.6 * fade);
    drawFlak(s, t);
    if (after <= 0) { drawPlane(f, t, s.color); return; }
    if (!down) { if (fade > 0) drawPlane(f, t, s.color, fade); return; }
    const fall = after / 1100;
    if (fall >= 1) return;
    for (let k = 5; k > 0; k--) {               // smoke behind the wreck
      const back = fall - k * 0.07;
      if (back <= 0) continue;
      const v = flightPoint(f, stop + 0.035 * back), p = project(v.map(c => c * (1 - (back * f.lift) / (1 + f.lift))));
      if (p.hidden) continue;
      ctx.fillStyle = "#8d8778"; ctx.globalAlpha = 0.4 * (1 - fall);
      circle(p.x, p.y, unitScale() * (1.5 + 0.7 * k)); ctx.fill(); ctx.globalAlpha = 1;
    }
    drawPlane(f, stop + 0.035 * fall, "rgba(255,110,30,1)", 1 - fall * fall, fall);
  }
  function drawBattle(elapsed) {
    for (const v of battle.voyages) drawVoyage(v, elapsed);
    for (const s of battle.strikes) {
      const t = (elapsed - s.delay) / s.dur;
      if (t <= 0) continue;
      const stop = s.outcome === "intercepted" ? INTERCEPT_T : s.outcome === "shotdown" ? AAA_T : 1;
      const after = elapsed - s.delay - stop * s.dur;
      const fade = after > 0 ? clamp(1 - after / 1300, 0, 1) : 1;
      if (s.kind === "bomber") drawBomber(s, t, after);
      else {
        if (fade > 0) drawTrail(s.flight, clamp(t - 0.6, 0, stop), Math.min(t, stop), s.color, fade);
        if (after <= 0) drawWarhead(s.flight, t, s.color);
      }

      // Interceptors climb to the meeting point. If the missile gets through, they fizzle there.
      if (s.guards.length && t > 0.45) {
        const meet = flightPoint(s.flight, INTERCEPT_T);
        const g = clamp((t - 0.45) / (INTERCEPT_T - 0.45), 0, 1);
        const fizz = clamp(1 - (t - INTERCEPT_T) / 0.12, 0, 1);
        if (fizz > 0) for (const c of s.guards) {
          const at = k => project([0, 1, 2].map(i => c[i] + (meet[i] - c[i]) * k));
          const a = at(Math.max(0, g - 0.35)), b = at(g);
          if (a.hidden || b.hidden) continue;
          ctx.strokeStyle = "#7fe9ff"; ctx.globalAlpha = 0.9 * fizz; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
        }
      }
      if (after <= 0) continue;
      const q = after / IMPACT_MS;
      if (stop < 1) {
        const p = project(flightPoint(s.flight, stop));
        const col = s.outcome === "intercepted" ? "#7fe9ff" : PALETTE.amber;
        if (!p.hidden && q < 1) {
          glowDot(p, 8 + 20 * q, col, (1 - q) * 0.95);
          ctx.strokeStyle = col; ctx.globalAlpha = 1 - q; ctx.lineWidth = 1.5;
          circle(p.x, p.y, 4 + 22 * Math.sqrt(q)); ctx.stroke(); ctx.globalAlpha = 1;
        }
        continue;
      }
      const p = project(s.flight.b);
      if (!p.hidden && q < 1) glowDot(p, 14 + 30 * Math.sqrt(q), "rgba(255,240,200,1)", (1 - q) * (1 - q));
      // Two shockwaves that hug the surface, after the awrylabs.com WOPR animation.
      if (q < 1) groundRing(s.flight.b, 0.02 + 0.09 * Math.sqrt(q), s.color, 1 - q, 2.2);
      const q2 = (after - 220) / IMPACT_MS;
      if (q2 > 0 && q2 < 1) groundRing(s.flight.b, 0.02 + 0.15 * Math.sqrt(q2), s.color, 0.7 * (1 - q2), 1.6);
    }
  }

  // Submarines drift, and the orders drawn from them follow.
  function movePatrols(t) {
    scene.sites.forEach((s, i) => {
      if (!onPatrol(s)) return;
      const at = patrolSpot(s, t);
      siteVecs[i] = toVec(at.lat, at.lon);
    });
    scene.arcs.forEach((a, i) => { if (onPatrol(a.from)) arcFlights[i] = makeFlight(patrolSpot(a.from, t), a.to, a.kind, a.variant); });
  }

  // ── Frame ──
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!W) return;
    const busy = move || battle || pointers.size;
    if (!busy && now - last < 32) return;      // idle globe runs at ~30fps to spare the battery
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    stepCamera(now, dt);
    movePatrols(calm.matches ? 0 : now);
    let elapsed = 0;
    const downed = new Set(), away = new Set();   // destroyed so far, and units under way
    if (battle) {
      elapsed = now - battle.start;
      if (battle.loop) elapsed %= battle.total + 600;
      for (const s of battle.strikes) {
        if (s.outcome === "hit" && elapsed > s.delay + s.dur) downed.add(s.targetId);
        if (s.route || (s.kind === "bomber" && elapsed > s.delay)) away.add(s.sourceId);
      }
    }
    drawSky(now); drawOcean(); drawGraticule(); drawLand(); drawShade();
    drawSites(now, downed, away);
    drawOrders(now);
    if (battle) drawBattle(elapsed);
  }

  // ── Input: drag to turn, pinch or wheel to zoom, tap to pick the nearest site ──
  const pointers = new Map();
  let dragDist = 0, pinch = 0;
  const local = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  function pickAt(pt, reach) {
    let best = null, bd = reach;
    const offer = (d, hit) => { if (d < bd) { bd = d; best = hit; } };
    scene.sites.forEach((site, i) => {
      if (!site.pickable) return;
      const p = project(siteVecs[i]);
      if (!p.hidden) offer(Math.hypot(p.x - pt.x, p.y - pt.y), { type: "site", site });
    });
    for (const m of missileSpots) offer(Math.hypot(m.x - pt.x, m.y - pt.y), { type: "missile", index: m.index });
    return best;
  }
  function setZoom(z) { cam.zoom = clamp(z, 0.7, 7); move = null; userMoved = true; }
  function onDown(e) {
    if (e.button) return;                    // right and middle clicks must not pick or fire
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) dragDist = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); dragDist = 99; }
  }
  function onMove(e) {
    const pt = local(e), was = pointers.get(e.pointerId);
    // Still down as far as we know, but no button is: the browser swallowed the release.
    if (was && !e.buttons) { onUp({ pointerId: e.pointerId, type: "pointercancel" }); return; }
    if (!was) {
      let near = 16; hover = null;
      scene.sites.forEach((site, i) => {
        const p = project(siteVecs[i]), d = Math.hypot(p.x - pt.x, p.y - pt.y);
        if (!p.hidden && d < near) { near = d; hover = site.id; }
      });
      canvas.style.cursor = pickAt(pt, 18) ? "pointer" : "grab";
      return;
    }
    pointers.set(e.pointerId, pt);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) setZoom((cam.zoom * d) / pinch);
      pinch = d;
      return;
    }
    const dx = pt.x - was.x, dy = pt.y - was.y;
    dragDist += Math.hypot(dx, dy);
    if (dragDist < 8) return;
    move = null; userMoved = true;
    canvas.style.cursor = "grabbing";
    cam.lon = wrapLon(cam.lon - dx / R / RAD / Math.max(0.3, Math.cos(cam.lat * RAD)));
    cam.lat = clamp(cam.lat + dy / R / RAD, -85, 88);
  }
  function onUp(e) {
    const had = pointers.delete(e.pointerId);
    if (pointers.size) { pinch = 0; return; }   // the remaining pair, if any, starts a fresh pinch
    canvas.style.cursor = "grab";
    if (!had || dragDist >= 8 || e.type === "pointercancel") return;
    const hit = pickAt(local(e), e.pointerType === "mouse" ? 18 : 28);
    if (hit) callbacks.current.onPick?.(hit);
  }
  function onLeave() { hover = null; }
  function onWheel(e) { e.preventDefault(); setZoom(cam.zoom * Math.exp(-e.deltaY * 0.0015)); }
  const listeners = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp, pointerleave: onLeave };
  for (const [k, fn] of Object.entries(listeners)) canvas.addEventListener(k, fn);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  const ro = new ResizeObserver(() => {
    const b = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!b.width || !b.height) return;
    W = b.width; H = b.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (view && !userMoved) lookAt(view, true);
    last = 0;
    cancelAnimationFrame(raf); frame(performance.now());   // resizing cleared the canvas; redraw before it paints
  });
  ro.observe(canvas);
  raf = requestAnimationFrame(frame);

  return {
    lookAt,
    setScene(next) {
      scene = next;
      siteVecs = next.sites.map(s => toVec(s.lat, s.lon));
      arcFlights = next.arcs.map(a => makeFlight(a.from, a.to, a.kind, a.variant));
    },
    setBattle(b, loop) { battle = b && !calm.matches ? { ...b, loop, start: performance.now() } : null; },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect();
      for (const [k, fn] of Object.entries(listeners)) canvas.removeEventListener(k, fn);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
}

// ─── React wrapper ────────────────────────────────────────────────────────────
// `view`   { lat, lon, fit?, padTop?, spin?, sway? }: camera flies there whenever it changes identity.
// `battle` result of scheduleStrikes(), or null. `loop` replays it (intro screen).
export function Globe({ sites, arcs, view, battle, loop = false, onPick, label }) {
  const canvasRef = useRef(null);
  const globeRef = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onPick };

  useEffect(() => {
    globeRef.current = createGlobe(canvasRef.current, callbacks);
    return () => { globeRef.current.destroy(); globeRef.current = null; };
  }, []);
  useEffect(() => { globeRef.current.setScene({ sites, arcs }); }, [sites, arcs]);
  useEffect(() => { globeRef.current.setBattle(battle, loop); }, [battle, loop]);
  useEffect(() => { globeRef.current.lookAt(view); }, [view]);

  return <canvas ref={canvasRef} role="img" aria-label={label}
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none", cursor: "grab" }} />;
}
