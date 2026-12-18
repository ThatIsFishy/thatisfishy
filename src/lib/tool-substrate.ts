// Tools: SUBSTRATE, step 1 (his design, 17 Dec): layers over the whole floor.
// - The tank comes from Tank size (shared values); "✎ change" opens the Tank size boxes right here.
// - Layers stack from the bottom glass up. Each layer: a type and a surface: Flat / Even slope (front + back) /
//   Own shape (a depth at every corner, optional depths between two corners). Cylinder: Flat / Highest in the
//   centre / Highest at the wall (front + back).
// - Drawings: the floor seen from above, and a SIDE VIEW that turns freely around the tank (drag, like the disc;
//   never from above or below) with quick buttons Front / Right / Back / Left. A layer's top line can be dragged
//   up or down in the side view to set its depth. Every drawing shows the values and the water line.
// - The volume is summed over a fine grid of the floor (works for every shape and surface).
// Steps 2 (drawn areas and empty spots) and 3 (bags) come later.
// All values are numbers in st.v (lengths in cm): sN = number of layers; per layer i: s{i}t type, s{i}s surface,
// s{i}d flat depth, s{i}f / s{i}b front / back, s{i}c / s{i}w centre / wall (cylinder), s{i}p{j} corner depths,
// s{i}m{j} depths between corners, s{i}k own kg per litre.
import { UNITS, show, num, parseNum, fmt, save, type Store, type Values, type Kind, type Unit } from './tools';
import { tankCalc, renderSize, SHAPES, type P } from './tool-size';

// kg per litre (dry, as sold) and the share of a litre that is gaps (water fills them): averages, so "about"
export const TYPES: { name: string; kg: number; gaps: number; colour: string }[] = [
  { name: 'Aqua soil', kg: 0.9, gaps: 0.45, colour: '#5B4636' },
  { name: 'Nutrient-rich soil', kg: 1.0, gaps: 0.45, colour: '#3F3128' },
  { name: 'Lava rock', kg: 0.95, gaps: 0.5, colour: '#8E3B2C' },
  { name: 'Sand', kg: 1.55, gaps: 0.35, colour: '#E3CD98' },
  { name: 'Gravel', kg: 1.6, gaps: 0.38, colour: '#A39E92' },
  { name: 'Pumice', kg: 0.6, gaps: 0.55, colour: '#D9D3C4' },
  { name: 'Expanded clay balls', kg: 0.45, gaps: 0.45, colour: '#B5643A' },
  { name: 'River pebbles', kg: 1.65, gaps: 0.38, colour: '#7D8A86' },
  { name: 'Other (my own)', kg: 1, gaps: 0.4, colour: '#9C8A6A' },
];
const OTHER = TYPES.length - 1;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const ok = (x?: number) => typeof x === 'number' && isFinite(x) && x > 0;
const has0 = (x?: number) => typeof x === 'number' && isFinite(x) && x >= 0;

// ---------- the floor: corners for "Own shape", the front-to-back direction ----------
type Floor = { shape: number; inner: P[]; outer: P[]; keys: P[]; names: string[]; walls: string[]; dir: P; lo: number; hi: number; R?: number; c?: P };
function floorOf(v: Values): Floor | null {
  const t = tankCalc(v);
  if (!t.outer || !t.inner) return null;
  const o = t.outer, sh = t.shape;
  let keys: P[] = o, names: string[];
  if (sh === 3) keys = [o[0], o[1], o[1 + 20], o[o.length - 1]];
  if (sh === 5) keys = [o[0], o[1], o[2], o[2 + 20], o[o.length - 1]];
  if (sh === 0 || sh === 1) names = ['Back left', 'Back right', 'Front right', 'Front left'];
  else if (sh === 3) names = ['The corner', 'End of the first wall', 'Middle of the curved front', 'End of the second wall'];
  else if (sh === 4) names = ['The corner', 'End of the first wall', 'Front right', 'Front left', 'End of the second wall'];
  else if (sh === 5) names = ['Back left', 'Back right', 'Front right', 'Middle of the bow', 'Front left'];
  else names = keys.map((_, i) => `Corner ${String.fromCharCode(65 + i)}`);
  // the walls between two corners (for the middle points): short names, the fold's title says the rest
  let walls: string[];
  if (sh === 0 || sh === 1) walls = ['Back', 'Right', 'Front', 'Left'];
  else if (sh === 3) walls = ['First wall', 'Front, first half', 'Front, second half', 'Second wall'];
  else if (sh === 4) walls = ['First wall', 'Right short side', 'Front', 'Left short side', 'Second wall'];
  else if (sh === 5) walls = ['Back', 'Right', 'Bow, right half', 'Bow, left half', 'Left'];
  else walls = keys.map((_, i) => `Side ${String.fromCharCode(65 + i)}–${String.fromCharCode(65 + ((i + 1) % keys.length))}`);
  // front-to-back: corner tanks from the corner towards the front glass; the rest from the back wall (y = 0) to the front
  const dir: P = sh === 3 || sh === 4 ? [Math.SQRT1_2, Math.SQRT1_2] : [0, 1];
  const pr = t.inner.map((q) => q[0] * dir[0] + q[1] * dir[1]);   // inside the glass: the typed front / back depth is right against the glass
  const f: Floor = { shape: sh, inner: t.inner, outer: o, keys, names, walls, dir, lo: Math.min(...pr), hi: Math.max(...pr) };
  if (sh === 2) { f.c = [0, 0]; f.R = Math.max(...t.inner.map((q) => Math.hypot(q[0], q[1]))); }
  return f;
}
const inside = (q: P, poly: P[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

// ---------- one layer's thickness at a point (cm) ----------
type Layer = { i: number; type: number; surf: number; kg: number; gaps: number; missing: string[]; lock: boolean; lockH: boolean; lockV: boolean; smooth: boolean };
// POINTS ALONG A SIDE: s{i}a{j}N = how many; s{i}a{j}n{k} = depth; s{i}a{j}o{k} = the distance from the previous point
// (or from the side's first corner); s{i}a{j}c = 1: the side is curved. Up to 1 point for every 5 cm of the side.
export const maxPts = (len: number) => Math.max(0, Math.floor(len / 5));
const sideLen = (f: Floor, j: number) => { const a = f.keys[j], b = f.keys[(j + 1) % f.keys.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
function sidePts(v: Values, i: number, j: number): { at: number[]; d: number[]; ok: boolean } {
  const n = Math.max(0, Math.round(v[`s${i}a${j}N`] ?? 0)), at: number[] = [], d: number[] = []; let pos = 0, good = true;
  for (let k = 0; k < n; k++) { const o = v[`s${i}a${j}o${k}`], dd = v[`s${i}a${j}n${k}`]; if (!ok(o) || !has0(dd)) { good = false; continue; } pos += o!; at.push(pos); d.push(dd!); }
  return { at, d, ok: good };
}
export function setSide(v: Values, i: number, j: number, at: number[], d: number[], len?: number) {   // writes a side's points (sorted by place)
  const old = sidePts(v, i, j).at;
  if (len && old.length === at.length) {   // same points, new places: each curve top keeps its place in proportion to its gap
    const oc = [0, ...old, len], nc = [0, ...[...at].sort((a2, b2) => a2 - b2), len];
    for (let g = 0; g < oc.length - 1; g++) { const ee = v[`s${i}a${j}e${g}`]; if (typeof ee !== 'number') continue; const og = oc[g + 1] - oc[g], ng = nc[g + 1] - nc[g];
      if (og > 0 && ng > 0) v[`s${i}a${j}e${g}`] = Math.round(ee * (ng / og) * 10) / 10; } }
  if (Math.round(v[`s${i}a${j}N`] ?? 0) !== at.length) Object.keys(v).forEach((k) => { if (new RegExp(`^s${i}a${j}[ghe]\\d+$`).test(k)) delete v[k]; });   // new gaps: calm again
  Object.keys(v).forEach((k) => { if (new RegExp(`^s${i}a${j}[no]\\d+$`).test(k)) delete v[k]; });
  const ord = at.map((_, k) => k).sort((a, b) => at[a] - at[b]); let prev = 0;
  ord.forEach((k, r) => { v[`s${i}a${j}o${r}`] = Math.round((at[k] - prev) * 10) / 10; prev += v[`s${i}a${j}o${r}`]!; v[`s${i}a${j}n${r}`] = d[k]; });
  if (ord.length) v[`s${i}a${j}N`] = ord.length; else delete v[`s${i}a${j}N`];
}
// the old single middle point (s{i}m{j}) becomes 1 point in the middle of its side
function migrate(v: Values, f: Floor) {
  const n = Math.max(1, Math.round(v.sN ?? 1));
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { if (v[`s${i}a${j}c`] === undefined) return; const was = v[`s${i}a${j}c`] === 1; delete v[`s${i}a${j}c`];   // the old per-side Curved switch: its gaps become Calm
    if (was) for (let g = 0; g <= Math.round(v[`s${i}a${j}N`] ?? 0); g++) if (!v[`s${i}a${j}g${g}`]) v[`s${i}a${j}g${g}`] = 3; });
  // calm (3) / hill (1) / valley (2) became one Curve with a signed height
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { for (let g = 0; g <= Math.round(v[`s${i}a${j}N`] ?? 0); g++) { const ty = v[`s${i}a${j}g${g}`];
    if (ty === 2) { v[`s${i}a${j}g${g}`] = 1; v[`s${i}a${j}h${g}`] = -(v[`s${i}a${j}h${g}`] ?? 0); } else if (ty === 3) { v[`s${i}a${j}g${g}`] = 1; v[`s${i}a${j}h${g}`] = 0; }
    if (v[`s${i}a${j}g${g}`] === 1 && v[`s${i}a${j}e${g}`] === undefined) { const cuts = [0, ...sidePts(v, i, j).at, sideLen(f, j)]; if (g < cuts.length - 1) v[`s${i}a${j}e${g}`] = Math.round((cuts[g + 1] - cuts[g]) / 2 * 10) / 10; } } });   // its top in the middle
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { const m = v[`s${i}m${j}`]; if (m === undefined) return; delete v[`s${i}m${j}`];
    if (has0(m) && !v[`s${i}a${j}N`]) setSide(v, i, j, [Math.round(sideLen(f, j) / 2 * 10) / 10], [m!]); });
}
// a CALM curve through the points of a side (corner, points, corner): it never goes higher or lower than the points
// next to it (monotone). A gap set to Hill or Valley bows up or down by its own height (s{i}a{j}g{gap} = 1 hill / 2 valley,
// s{i}a{j}h{gap} = how much, cm).
function curveAt(t: number[], y: number[], x: number) {
  const n = t.length; let k = 0; while (k < n - 2 && x > t[k + 1]) k++;
  const del = (q: number) => (y[q + 1] - y[q]) / (t[q + 1] - t[q] || 1e-9);
  const m = (q: number) => { if (q === 0) return del(0); if (q === n - 1) return del(n - 2); const a = del(q - 1), b = del(q); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = t[k + 1] - t[k] || 1e-9, s = (x - t[k]) / h;
  let m0 = m(k), m1 = m(k + 1); const dk = del(k);   // keep the ends from overshooting too
  if (dk === 0) { m0 = 0; m1 = 0; } else { if (m0 / dk > 3) m0 = 3 * dk; if (m1 / dk > 3) m1 = 3 * dk; }
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1, h10 = s ** 3 - 2 * s ** 2 + s, h01 = -2 * s ** 3 + 3 * s ** 2, h11 = s ** 3 - s ** 2;
  return h00 * y[k] + h10 * h * m0 + h01 * y[k + 1] + h11 * h * m1;
}
// a GAP between two points (or a point and a corner) is Straight or a Curve (s{i}a{j}g{gap} = 1). A curve has one top
// (or bottom): s{i}a{j}h{gap} = its height above the straight line between the two points (2 = a hill, -2 = a valley) and
// s{i}a{j}e{gap} = its place, cm from the gap's start. At that top the curve is level (like a line touching a circle);
// from there it bends smoothly down to both points.
const gapType = (v: Values, i: number, j: number, g: number) => (v[`s${i}a${j}g${g}`] === 1 ? 1 : 0);
const num0 = (x?: number) => typeof x === 'number' && isFinite(x);
const gapTop = (v: Values, i: number, j: number, g: number, a: number, b: number) => { const ee = v[`s${i}a${j}e${g}`]; return a + (num0(ee) ? Math.min(b - a, Math.max(0, ee!)) : (b - a) / 2); };   // cm from the side's start
function gapCurve(y0: number, y1: number, s: number, p: number, h: number) {   // s, p: 0..1 along the gap
  const yc = y0 + (y1 - y0) * p + h;
  if (s <= p) { const u = s / (p || 1e-9); return y0 + (yc - y0) * (1 - (1 - u) ** 2); }
  const u = (s - p) / (1 - p || 1e-9); return yc + (y1 - yc) * u ** 2;
}
function ctrlPts(f: Floor, v: Values, i: number, mids = true): { pts: P[]; d: number[] } | null {
  const pts: P[] = [], d: number[] = [];
  const n = f.keys.length;
  for (let j = 0; j < n; j++) { if (!has0(v[`s${i}p${j}`])) return null; }
  for (let j = 0; j < n; j++) {
    const a = f.keys[j], b = f.keys[(j + 1) % n], pa = v[`s${i}p${j}`]!, pb = v[`s${i}p${(j + 1) % n}`]!;
    pts.push(a); d.push(pa);
    if (!mids) continue;
    const sp = sidePts(v, i, j); if (!sp.ok) return null;
    const len = sideLen(f, j) || 1, at = (x: number): P => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x];
    const inside = sp.at.map((x, k) => [Math.min(0.999, x / len), sp.d[k]] as const).filter(([x]) => x > 0);
    const curvy = Array.from({ length: inside.length + 1 }, (_, g) => gapType(v, i, j, g)).some((ty) => ty !== 0);
    if (!inside.length && !curvy) continue;
    if (curvy) {   // straight gaps stay straight; a curve gap follows its own round curve through its top
      const T = [0, ...inside.map(([x]) => x), 1], Y = [pa, ...inside.map(([, y]) => y), pb], smp: [number, number][] = inside.map(([x, y]) => [x, y]);   // the points themselves exactly
      for (let q = 1; q < 96; q++) { const x = q / 96; let g = 0; while (g < T.length - 2 && x > T[g + 1]) g++;
        const gl = T[g + 1] - T[g] || 1e-9, sg = (x - T[g]) / gl;
        let y = Y[g] + (Y[g + 1] - Y[g]) * sg;
        if (gapType(v, i, j, g)) { const hh = v[`s${i}a${j}h${g}`], ee = v[`s${i}a${j}e${g}`], p0 = num0(ee) ? Math.min(0.98, Math.max(0.02, ee! / (gl * len))) : 0.5;
          y = gapCurve(Y[g], Y[g + 1], sg, p0, num0(hh) ? hh! : 0); }
        smp.push([x, Math.max(0, y)]); }
      smp.sort((A, B) => A[0] - B[0]).forEach(([x, y]) => { pts.push(at(x)); d.push(y); });   // in order along the side
    } else inside.forEach(([x, y]) => { pts.push(at(x)); d.push(y); });
  }
  return { pts, d };
}
function thicknessFn(f: Floor, v: Values, L: Layer): ((q: P) => number) | null {
  const i = L.i, s = L.surf;
  if (f.shape === 2) {   // cylinder
    if (s === 0) { const d = v[`s${i}d`]; return has0(d) ? () => d! : null; }
    if (s === 1) { const c = v[`s${i}c`], w = v[`s${i}w`]; if (!has0(c) || !has0(w)) return null; return (q) => w! + (c! - w!) * Math.max(0, 1 - Math.hypot(q[0], q[1]) / f.R!); }
    const fr = v[`s${i}f`], bk = v[`s${i}b`]; if (!has0(fr) || !has0(bk)) return null;
    return (q) => bk! + (fr! - bk!) * ((q[1] + f.R!) / (2 * f.R!));
  }
  if (s === 0) { const d = v[`s${i}d`]; return has0(d) ? () => d! : null; }
  if (s === 1) {
    const fr = v[`s${i}f`], bk = v[`s${i}b`]; if (!has0(fr) || !has0(bk)) return null;
    return (q) => { const t = ((q[0] * f.dir[0] + q[1] * f.dir[1]) - f.lo) / (f.hi - f.lo || 1); return bk! + (fr! - bk!) * Math.min(1, Math.max(0, t)); };
  }
  // own shape: straight lines between the points; inside, triangles towards the middle (the average depth)
  const cp = ctrlPts(f, v, i, !L.smooth); if (!cp) return null;
  return interp(cp);
}
function interp(cp: { pts: P[]; d: number[] }): (q: P) => number {
  // the middle: the shape's own centre (area), and the average depth all along the edge (so many points on one curved
  // side do not pull the middle towards that side)
  const m = cp.pts.length; let A2 = 0, cx = 0, cy = 0, per = 0, cd = 0;
  for (let j = 0; j < m; j++) { const a = cp.pts[j], b = cp.pts[(j + 1) % m], cr = a[0] * b[1] - b[0] * a[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    A2 += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr; per += l; cd += ((cp.d[j] + cp.d[(j + 1) % m]) / 2) * l; }
  if (Math.abs(A2) > 1e-9) { cx /= 3 * A2; cy /= 3 * A2; } else { cx = cp.pts.reduce((a, q) => a + q[0], 0) / m; cy = cp.pts.reduce((a, q) => a + q[1], 0) / m; }
  cd = per ? cd / per : cp.d.reduce((a, x) => a + x, 0) / m;
  return (q) => {
    let best = cd, bestErr = Infinity;
    for (let j = 0; j < m; j++) {
      const a = cp.pts[j], b = cp.pts[(j + 1) % m];
      const det = (a[0] - cx) * (b[1] - cy) - (b[0] - cx) * (a[1] - cy); if (Math.abs(det) < 1e-12) continue;
      const wa = ((q[0] - cx) * (b[1] - cy) - (b[0] - cx) * (q[1] - cy)) / det, wb = ((a[0] - cx) * (q[1] - cy) - (q[0] - cx) * (a[1] - cy)) / det, wc = 1 - wa - wb;
      const err = Math.max(0, -wa) + Math.max(0, -wb) + Math.max(0, -wc);
      if (err < bestErr) { bestErr = err; const A = Math.max(0, wa), B = Math.max(0, wb), C = Math.max(0, wc), S = A + B + C || 1; best = (A * cp.d[j] + B * cp.d[(j + 1) % m] + C * cd) / S; }
      if (err === 0) break;
    }
    return best;
  };
}

// ---------- all layers together: a SMOOTH TOP layer is straight on top, its bottom follows the layer below ----------
export const RAISED: { layer: number; text: string }[] = [];   // the edges a smooth top had to raise (for the notes)
function layerFns(f: Floor, v: Values, Ls: Layer[]): (((q: P) => number) | null)[] {
  RAISED.length = 0;
  const raw = Ls.map((Ly) => thicknessFn(f, v, Ly)), out: (((q: P) => number) | null)[] = [];
  const below = (k: number) => (q: P) => { let z = 0; for (let j = 0; j < k; j++) { const fn = out[j]; if (fn) z += Math.max(0, fn(q)); } return z; };
  const highest = (b: (q: P) => number) => {   // the highest point of the layers below (a quick grid)
    const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = Math.max(x1 - x0, y1 - y0) / 50;
    let top = 0; for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) if (inside([x, y], f.inner)) top = Math.max(top, b([x, y]));
    f.inner.forEach((q) => (top = Math.max(top, b(q)))); return top; };
  Ls.forEach((Ly, k) => {
    const fn = raw[k]; if (!fn || !Ly.smooth) { out.push(fn); return; }
    const b = below(k), i = Ly.i, s = Ly.surf, ctr: P = f.shape === 2 ? [0, 0] : [f.inner.reduce((a, q) => a + q[0], 0) / f.inner.length, f.inner.reduce((a, q) => a + q[1], 0) / f.inner.length];
    let top: (q: P) => number;
    if (s === 0) { const lvl = highest(b) + v[`s${i}d`]!; top = () => lvl; }   // flat: level, the depth counted from the highest point below
    else if (f.shape === 2 && s === 1) {   // cylinder, centre / wall: a straight cone from the centre to the wall
      const ring = Array.from({ length: 16 }, (_, j) => b([Math.cos(j * Math.PI / 8) * f.R! * 0.98, Math.sin(j * Math.PI / 8) * f.R! * 0.98])).reduce((a, x) => a + x, 0) / 16;
      const tc = b([0, 0]) + v[`s${i}c`]!, tw = ring + v[`s${i}w`]!;
      top = (q) => tw + (tc - tw) * Math.max(0, 1 - Math.hypot(q[0], q[1]) / f.R!);
    } else if (s === 1 || f.shape === 2) {   // even slope (and cylinder back / front): a straight slope from the back to the front
      const dir: P = f.shape === 2 ? [0, 1] : f.dir, pr = (q: P) => q[0] * dir[0] + q[1] * dir[1], lo = f.shape === 2 ? -f.R! : f.lo, hi = f.shape === 2 ? f.R! : f.hi, c = pr(ctr);
      const tb = b([ctr[0] + dir[0] * (lo - c) * 0.98, ctr[1] + dir[1] * (lo - c) * 0.98]) + v[`s${i}b`]!, tf = b([ctr[0] + dir[0] * (hi - c) * 0.98, ctr[1] + dir[1] * (hi - c) * 0.98]) + v[`s${i}f`]!;
      top = (q) => { const t = (pr(q) - lo) / (hi - lo || 1); return tb + (tf - tb) * Math.min(1, Math.max(0, t)); };
    } else {   // own shape: the top at each corner = the layer below there + the depth; straight edges between the corners
      const cp = ctrlPts(f, v, i, false)!, n = cp.pts.length, inn = (q: P): P => [ctr[0] + (q[0] - ctr[0]) * 0.97, ctr[1] + (q[1] - ctr[1]) * 0.97];
      const T = cp.pts.map((q, j) => b(inn(q)) + cp.d[j]);
      // a hill of the layer below that reaches an edge RAISES THE WHOLE EDGE (both its corners), so the edge stays straight (0 cm over the hill)
      for (let pass = 0; pass < 3; pass++) for (let j = 0; j < n; j++) {
        const a = cp.pts[j], c2 = cp.pts[(j + 1) % n]; let need = 0;
        for (let t = 0.02; t < 1; t += 0.02) { const q = inn([a[0] + (c2[0] - a[0]) * t, a[1] + (c2[1] - a[1]) * t]); need = Math.max(need, b(q) - (T[j] + (T[(j + 1) % n] - T[j]) * t)); }
        if (need > 0.01) { T[j] += need; T[(j + 1) % n] += need;
          const tx = `${f.names[j].toLowerCase()} to ${f.names[(j + 1) % n].toLowerCase()}`; if (!RAISED.some((r) => r.layer === k && r.text === tx)) RAISED.push({ layer: k, text: tx }); }
      }
      top = interp({ pts: cp.pts, d: T });
    }
    if (s !== 0 && !(f.shape !== 2 && s === 2)) {   // a straight slope or cone: a hill below that reaches it raises the whole surface
      const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = Math.max(x1 - x0, y1 - y0) / 40;
      let need = 0; for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) if (inside([x, y], f.inner)) need = Math.max(need, b([x, y]) - top([x, y]));
      if (need > 0.01) { const t0 = top; top = (q) => t0(q) + need; RAISED.push({ layer: k, text: 'the whole surface' }); }
    }
    out.push((q) => Math.max(0, top(q) - b(q)));
  });
  return out;
}

// ---------- the calculation ----------
export type Sub = {
  tankOk: boolean; floor: Floor | null; layers: (Layer & { litres?: number; dry?: number; wet?: number; maxTop?: number })[];
  missing: string[]; error?: string; bad: string[]; notes: string[]; litres?: number; dry?: number; wet?: number; waterLeft?: number; swim?: number; water?: number; hw?: number; H?: number; gB?: number;
};
// the highest point of all layers together (above the floor glass), on a quick grid: used while dragging
function topOf(v: Values, f: Floor): number {
  const Ls = layersOf(v), fns = layerFns(f, v, Ls);
  const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = Math.max(x1 - x0, y1 - y0) / 70;
  let top = 0;
  for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) { if (!inside([x, y], f.inner)) continue;
    let z = 0; fns.forEach((fn) => { if (fn) z += Math.max(0, fn([x, y])); }); if (z > top) top = z; }
  // the corners themselves (the grid can miss a sharp peak)
  f.inner.forEach((q) => { const c: P = [q[0] * 0.999 + (x0 + x1) / 2 * 0.001, q[1] * 0.999 + (y0 + y1) / 2 * 0.001]; let z = 0; fns.forEach((fn) => { if (fn) z += Math.max(0, fn(c)); }); if (z > top) top = z; });
  return top;
}
export function layersOf(v: Values): Layer[] {
  const n = Math.max(1, Math.round(v.sN ?? 1));
  return Array.from({ length: n }, (_, i) => {
    const type = Math.min(OTHER, Math.max(0, Math.round(v[`s${i}t`] ?? 0))), T = TYPES[type];
    return { i, type, surf: Math.round(v[`s${i}s`] ?? 0), kg: type === OTHER && ok(v[`s${i}k`]) ? v[`s${i}k`]! : T.kg, gaps: T.gaps, missing: [], lock: v[`s${i}x`] === 1, lockH: v[`s${i}x`] === 1 || v[`s${i}xh`] === 1, lockV: v[`s${i}x`] === 1 || v[`s${i}xv`] === 1, smooth: i > 0 && v[`s${i}g`] === 1 };   // s{i}g = 1: smooth top (not on layer 1: the glass is flat)   // s{i}x = 1: the layer is locked (keeps its shape)
  });
}
export function subCalc(v: Values, u: Unit = 'm'): Sub {
  const t = tankCalc(v, u), f = floorOf(v);
  if (f) migrate(v, f);
  const S: Sub = { tankOk: !!f, floor: f, layers: layersOf(v), missing: [], bad: [], notes: [] };
  if (!f) return S;
  const glass = t.glass, gB = glass ? (v.gB ?? 0) / 10 : 0, H = t.shape === 1 ? v.cS ?? 0 : v.H ?? 0;
  S.H = H; S.gB = gB; S.water = t.water; S.hw = H - gB - Math.max(0, v.lvl ?? 0);
  const fns = S.layers.map((L) => {
    if (L.type === OTHER && !ok(v[`s${L.i}k`])) L.missing.push('its kg per litre');
    const fn = thicknessFn(f, v, L); if (!fn) L.missing.push('its depth');
    return fn;
  });
  const stacked = layerFns(f, v, S.layers); stacked.forEach((fn, k) => (fns[k] = fn));
  S.layers.forEach((L) => { if (L.missing.length) S.missing.push(`layer ${L.i + 1} (${L.missing.join(' and ')})`); });
  if (S.missing.length) return S;
  // the points along a side must fit on that side
  for (const L of S.layers) { if (f.shape === 2 || L.surf !== 2 || L.smooth) continue;
    for (let j = 0; j < f.keys.length; j++) { const sp = sidePts(v, L.i, j), len = sideLen(f, j);
      if (sp.at.length && sp.at[sp.at.length - 1] >= len - 0.05) {
        S.bad = Object.keys(v).filter((k2) => new RegExp(`^s${L.i}a${j}o\\d+$`).test(k2));
        S.error = `Layer ${L.i + 1}: the points on the ${f.walls[j].toLowerCase()} add up to ${num(show('len', sp.at[sp.at.length - 1], u))} ${UNITS.len[u]}, but that side is only ${num(show('len', len, u))} ${UNITS.len[u]} long. A point cannot sit outside the tank.`;
        return S; }
      const cuts = [0, ...sp.at, len];   // the top of a curve must sit between its two points
      for (let g = 0; g < cuts.length - 1; g++) { const ee = v[`s${L.i}a${j}e${g}`]; if (!gapType(v, L.i, j, g) || !num0(ee)) continue;
        const gl = cuts[g + 1] - cuts[g]; if (ee! > 0 && ee! < gl) continue;
        S.bad = [`s${L.i}a${j}e${g}`];
        S.error = `Layer ${L.i + 1}: the top of a curve on the ${f.walls[j].toLowerCase()} must sit between its two points: more than 0 and less than ${num(show('len', gl, u))} ${UNITS.len[u]}. A hill cannot float next to the gap.`;
        return S; } } }
  // the grid: about 40 000 small squares over the floor inside the glass
  const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cell = Math.max(0.2, Math.sqrt(((x1 - x0) * (y1 - y0)) / 40000));
  const vol = S.layers.map(() => 0), top = S.layers.map(() => 0), bare = S.layers.map(() => 0); let cells = 0;
  for (let x = x0 + cell / 2; x < x1; x += cell) for (let y = y0 + cell / 2; y < y1; y += cell) {
    if (!inside([x, y], f.inner)) continue;
    let z = 0; cells++;
    fns.forEach((fn, k) => { const th = Math.max(0, fn!([x, y])); vol[k] += th * cell * cell; z += th; top[k] = Math.max(top[k], z); if (S.layers[k].smooth && th <= 0) bare[k]++; });
  }
  let L = 0, dry = 0, wet = 0, solid = 0;
  S.layers.forEach((ly, k) => {
    const lit = vol[k] / 1000, T = TYPES[ly.type];
    Object.assign(ly, { litres: lit, dry: lit * ly.kg, wet: lit * ly.kg + lit * T.gaps, maxTop: top[k] });
    L += lit; dry += lit * ly.kg; wet += lit * ly.kg + lit * T.gaps; solid += lit * (1 - T.gaps);
  });
  Object.assign(S, { litres: L, dry, wet });
  if (t.water !== undefined) { S.waterLeft = Math.max(0, t.water - solid); S.swim = Math.max(0, t.water - L); }
  const maxTop = Math.max(...top), inH = H - gB;
  if (maxTop > inH + 1e-6) {   // higher than the tank itself: the first layer that sticks out gets its boxes marked
    const k0 = top.findIndex((x) => x > inH + 1e-6), i0 = S.layers[Math.max(0, k0)].i;
    S.bad = Object.keys(v).filter((k2) => new RegExp(`^s${i0}([dfbcw]|p\\d+|a\\d+n\\d+)$`).test(k2));
    S.error = `This is an aquarium, not a flower pot: the substrate would stick out of the tank. All layers together can be at most ${num(show('len', inH, u))} ${UNITS.len[u]} high (the "Height" minus the "Bottom glass").`;
  } else
  if (S.hw !== undefined && maxTop > S.hw) S.error = `The substrate reaches higher than the water. Even plants need their heads above the soil: the substrate can be at most ${num(show('len', S.hw, u))} ${UNITS.len[u]} high.`;
  const raised = [...RAISED];
  S.layers.forEach((ly, k) => { const r = raised.filter((x) => x.layer === k).map((x) => x.text); if (r.length) S.notes.push(`! Layer ${k + 1}: a hill of layer ${k} reaches the smooth top, so ${r[0] === 'the whole surface' ? 'the whole top was' : `the edge${r.length > 1 ? 's' : ''} from ${r.join(', ').replace(/, ([^,]*)$/, ' and $1')} ${r.length > 1 ? 'were' : 'was'}`} raised to go over it.`); });
  S.notes.push('The weights and the water in the gaps are averages for each type, so all results are "about".');
  return S;
}

// ---------- drawings ----------
const W = 360;   // drawing width
const inkOn = (hex: string) => { const n = parseInt(hex.slice(1), 16), l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return l > 150 ? '#2b2420' : '#fff'; };   // dark text on light colours
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/></svg>';
function topSvg(S: Sub, v: Values, view: number, sel: number, u: Unit) {
  const f = S.floor!, Hh = 250, pad = 48;   // room around the tank for the measurements
  const pts = f.outer, xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const room = W - pad - 58;   // the right side keeps a column for the layer tabs
  const k = Math.min((room - pad) / (maxx - minx || 1), (Hh - 2 * pad) / (maxy - miny || 1));
  const ox = pad + (room - pad - (maxx - minx) * k) / 2 - minx * k, oy = (Hh - (maxy - miny) * k) / 2 - miny * k;
  const T = (q: P): P => [ox + q[0] * k, oy + q[1] * k];
  const path = (q: P[]) => 'M' + q.map((p) => T(p).map((c) => c.toFixed(1)).join(' ')).join('L') + 'Z';
  const topL = S.layers[Math.min(sel, S.layers.length - 1)] ?? S.layers[S.layers.length - 1];   // the chosen layer (Layer buttons above the drawing)
  TOPMAP = { T, k };
  let out = `<path d="${path(f.outer)}" class="sz-outer"/><path d="${path(f.inner)}" fill="${TYPES[topL.type].colour}" opacity=".55" stroke="none"/>`;
  // where the side view looks from: an eye at the edge
  const C: P = [(minx + maxx) / 2, (miny + maxy) / 2], c2 = T(C), a = (view * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a);
  let hit = 0;   // how far the wall is from the middle in this direction (screen pixels)
  const sp = pts.map(T);
  for (let i = 0; i < sp.length; i++) {
    const p1 = sp[i], p2 = sp[(i + 1) % sp.length], ex = p2[0] - p1[0], ey = p2[1] - p1[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const tt = ((p1[0] - c2[0]) * ey - (p1[1] - c2[1]) * ex) / den, uu = ((p1[0] - c2[0]) * dy - (p1[1] - c2[1]) * dx) / den;
    if (tt > 0 && uu >= -1e-9 && uu <= 1 + 1e-9) hit = Math.max(hit, tt);
  }
  const eye: P = [c2[0] + dx * (hit + 16), c2[1] + dy * (hit + 16)];
  out += `<line x1="${eye[0].toFixed(1)}" y1="${eye[1].toFixed(1)}" x2="${(eye[0] - dx * 18).toFixed(1)}" y2="${(eye[1] - dy * 18).toFixed(1)}" class="ss-look" marker-end="url(#ss-arr)"/><circle cx="${eye[0].toFixed(1)}" cy="${eye[1].toFixed(1)}" r="5" class="ss-eye"><title>You look from here</title></circle>`;
  // "Front" at the front
  const fr = T([C[0] + f.dir[0] * ((f.hi - f.lo) / 2 - 40 / k), C[1] + f.dir[1] * ((f.hi - f.lo) / 2 - 40 / k)]);   // "Front" just inside the front glass
  if (f.shape !== 2) out += `<text x="${fr[0]}" y="${fr[1]}" class="ss-front" text-anchor="middle" dominant-baseline="central">Front</text>`;
  // the chosen layer: depths at its corners; its points along the sides (drag along the side, double-tap = remove),
  // the gaps between them ("20 | 20"); double-tap a side to add a point there
  const L = S.layers[sel]; if (L && f.shape !== 2 && L.surf === 2) {
    const n = f.keys.length, cx = f.keys.reduce((a2, q) => a2 + q[0], 0) / n, cy = f.keys.reduce((a2, q) => a2 + q[1], 0) / n, edit = !L.lockH && !L.smooth;
    let pts = '', labs = '';
    f.keys.forEach((q, j) => {
      const b = f.keys[(j + 1) % n], A = T(q), B = T(b), len = sideLen(f, j) || 1;
      let nx = B[1] - A[1], ny = -(B[0] - A[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const mid = T([(q[0] + b[0]) / 2, (q[1] + b[1]) / 2]); if ((mid[0] - T([cx, cy])[0]) * nx + (mid[1] - T([cx, cy])[1]) * ny < 0) { nx = -nx; ny = -ny; }   // outward
      if (edit) out += `<line x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}" class="ss-tedge" data-tedge="${j}"><title>${esc(f.walls[j])}: double-tap to add a point</title></line>`;
      const d = v[`s${L.i}p${j}`];
      pts += `<circle cx="${A[0]}" cy="${A[1]}" r="4" class="ss-pt"/>`;
      { const C0 = T([cx, cy]), ox2 = A[0] - C0[0], oy2 = A[1] - C0[1], ol = Math.hypot(ox2, oy2) || 1, lx2 = A[0] + (ox2 / ol) * 16, ly2 = A[1] + (oy2 / ol) * 12;   // the corner depth: outside the tank
        labs += `<text x="${lx2.toFixed(1)}" y="${ly2.toFixed(1)}" class="sz-lab" text-anchor="${ox2 > 1 ? 'start' : ox2 < -1 ? 'end' : 'middle'}" dominant-baseline="central">${has0(d) ? `${num(show('len', d!, u))} ${UNITS.len[u]}` : '?'}</text>`; }
      if (L.smooth) return;
      const sp = sidePts(v, L.i, j); if (!sp.at.length && !gapType(v, L.i, j, 0)) return;
      const cuts = [0, ...sp.at, len];
      cuts.slice(1).forEach((x, g) => { const m = (cuts[g] + x) / 2 / len, gp: P = [A[0] + (B[0] - A[0]) * m + nx * 26, A[1] + (B[1] - A[1]) * m + ny * 26], ty = gapType(v, L.i, j, g);   // the gaps: the outer row
        labs += `<text x="${gp[0].toFixed(1)}" y="${gp[1].toFixed(1)}" class="ss-gap" text-anchor="middle" dominant-baseline="central">${num(show('len', x - cuts[g], u))} ${UNITS.len[u]} ${!ty ? '–' : (v[`s${L.i}a${j}h${g}`] ?? 0) > 0 ? '∩' : (v[`s${L.i}a${j}h${g}`] ?? 0) < 0 ? '∪' : '~'}</text>`; });
      cuts.slice(1).forEach((c2, g) => { if (!gapType(v, L.i, j, g)) return;   // the top of a curve (dashed dot): drag along the side
        const m = gapTop(v, L.i, j, g, cuts[g], c2) / len, gp2: P = [A[0] + (B[0] - A[0]) * m, A[1] + (B[1] - A[1]) * m], hh = v[`s${L.i}a${j}h${g}`] ?? 0;
        pts += `<g class="ss-gapdot"><circle cx="${gp2[0].toFixed(1)}" cy="${gp2[1].toFixed(1)}" r="4" class="ss-handle"/></g>`;
        if (edit) pts += `<circle cx="${gp2[0].toFixed(1)}" cy="${gp2[1].toFixed(1)}" r="8" class="ss-hit ss-thit" data-tgap="${j}:${g}"><title>The top of the curve (${hh > 0 ? 'hill' : hh < 0 ? 'valley' : 'level'} ${num(show('len', hh, u))} ${UNITS.len[u]}): drag along the side</title></circle>`; });
      sp.at.forEach((x, k2) => { const m = Math.min(0.999, x / len), pp: P = [A[0] + (B[0] - A[0]) * m, A[1] + (B[1] - A[1]) * m];
        pts += `<circle cx="${pp[0].toFixed(1)}" cy="${pp[1].toFixed(1)}" r="4" class="ss-handle" style="--lc:${TYPES[L.type].colour}"/><line x1="${(pp[0] - nx * 5).toFixed(1)}" y1="${(pp[1] - ny * 5).toFixed(1)}" x2="${(pp[0] + nx * 5).toFixed(1)}" y2="${(pp[1] + ny * 5).toFixed(1)}" class="ss-tick"/>`;
        if (edit) pts += `<circle cx="${pp[0].toFixed(1)}" cy="${pp[1].toFixed(1)}" r="8" class="ss-hit ss-thit" data-tpt="${j}:${k2}"><title>${esc(f.walls[j])} point ${k2 + 1} (${num(show('len', sp.d[k2], u))} ${UNITS.len[u]} deep): drag along the side, double-tap to remove</title></circle>`;
        labs += `<text x="${(pp[0] + nx * 12).toFixed(1)}" y="${(pp[1] + ny * 12).toFixed(1)}" class="sz-lab ss-pdepth" text-anchor="middle" dominant-baseline="central">${num(show('len', sp.d[k2], u))} ${UNITS.len[u]}</text>`;   // depth: outside
        labs += `<text x="${(pp[0] - nx * 11).toFixed(1)}" y="${(pp[1] - ny * 11).toFixed(1)}" class="ss-pnum" text-anchor="middle" dominant-baseline="central">${k2 + 1}.</text>`; });   // its number: inside
    });
    out += pts + labs;
  }
  // the LAYER TABS (like the side view): click a number to show that layer; the lock beside it locks sideways movement
  S.layers.forEach((Ly, kk) => {
    const y = Hh - 28 - kk * 24, tx = W - 44, on = kk === sel, lk = Ly.lockH, all = Ly.lock, col = TYPES[Ly.type].colour;
    out += `<g class="ss-tab ss-ttab${on ? '' : ' ss-ttab-off'}" data-tsel="${kk}" style="--lc:${col};--li:${inkOn(col)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="Show layer ${kk + 1} from above"><title>Layer ${kk + 1}${on ? ' (shown)' : ': click to show it from above'}</title>`
      + `<rect x="${tx - 11}" y="${y - 9}" width="22" height="18" rx="9" data-tsel="${kk}"/><text x="${tx}" y="${y}" text-anchor="middle" dominant-baseline="central" data-tsel="${kk}">${kk + 1}</text></g>`;
    const lx = tx + 15;
    out += `<g class="ss-tlock${lk ? ' ss-tlock-on' : ''}${all ? ' ss-tlock-all' : ''}" data-hlock="${Ly.i}" role="button" tabindex="0" aria-label="${lk ? 'Unlock' : 'Lock'} sideways for layer ${kk + 1}"><title>${all ? `Layer ${kk + 1} is locked on its card (everything)` : `Layer ${kk + 1}: click to ${lk ? 'unlock sideways' : 'lock sideways (the points stay in place)'}`}</title>`
      + `<rect x="${lx - 1}" y="${y - 9}" width="14" height="18" class="ss-tlock-hit" data-hlock="${Ly.i}"/><path d="M${lx + 1.5} ${y - 1}h9v7h-9z" class="ss-tlock-body" data-hlock="${Ly.i}"/><path d="M${lx + 3.5} ${y - 1}v-2.5a2.5 2.5 0 0 1 5 0${lk ? 'v2.5' : 'v-0.5'}" class="ss-tlock-arc" data-hlock="${Ly.i}"/></g>`;
  });
  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="The substrate seen from above"><defs><marker id="ss-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" class="ss-arrhead"/></marker></defs>${out}</svg>`;
}
// the side view: for each step along the view, what touches the glass on that side (solid) and the highest part of
// each layer further back (pale). The scale is the same from every side, so the tank never changes size while turning.
// HANDLES (round dots) show exactly what can be dragged: a slope's back and front, each corner of an own shape,
// the centre / wall of a cylinder; dragging the layer's top line itself moves the whole layer.
type Handle = { layer: number; keys: string[]; label: string; x: number; y: number; pt?: { i: number; j: number; k: number }; gap?: { i: number; j: number; g: number } };   // pt: a point along a side (can slide)
type Edge = { layer: number; keys: string[]; label: string; a: number; b: number; side?: { i: number; j: number } };   // between two handles
type Side = { svg: string; scale: number; handles: Handle[]; edges: Edge[]; maxTop: number; limit: number; ax: P; uOf: (sx: number) => number };
function sideSvg(S: Sub, v: Values, view: number, u: Unit): Side {
  const f = S.floor!, H = S.H ?? 0, gB = S.gB ?? 0, padX = 96, padTop = 30, padBot = 44;
  const a = (view * Math.PI) / 180, ax: P = [Math.cos(a), -Math.sin(a)];   // the screen's "right" on the floor
  const pu = f.outer.map((q) => q[0] * ax[0] + q[1] * ax[1]), uMin = Math.min(...pu), uMax = Math.max(...pu);
  // the widest the tank can look from any side (its longest diagonal) sets the scale once
  let span = 0; for (const p of f.outer) for (const q of f.outer) span = Math.max(span, Math.hypot(p[0] - q[0], p[1] - q[1]));
  const k = Math.min((W - 2 * padX) / (span || 1), (300 - padTop - padBot) / (H || 1));
  const Hh = Math.round(padTop + H * k + padBot);   // no empty space above a low tank (the same from every side)
  const X = (uu: number) => W / 2 + (uu - (uMin + uMax) / 2) * k, base = Hh - padBot, Y = (z: number) => base - z * k;
  const L = (x: number) => `${num(show('len', x, u))} ${UNITS.len[u]}`;
  const bins = 90, tops = S.layers.map(() => new Array(bins + 1).fill(-1));
  const near = S.layers.map(() => new Array(bins + 1).fill(-1)), nearD = new Array(bins + 1).fill(-Infinity);
  const toward: P = [Math.sin(a), Math.cos(a)];   // from the tank towards the viewer
  // a layer still missing a depth counts as 0 and is not drawn (the finished layers always show)
  const fns = layerFns(f, v, S.layers), done = fns.map(Boolean);
  const zAt = (q: P, kk: number) => { let z = gB; for (let j = 0; j <= kk; j++) z += fns[j] ? Math.max(0, fns[j]!(q)) : 0; return z; };
  let maxTop = gB;
  const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = Math.max(x1 - x0, y1 - y0) / 160;
  for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) {
    if (!inside([x, y], f.inner)) continue;
    const b = Math.round(((x * ax[0] + y * ax[1] - uMin) / (uMax - uMin || 1)) * bins); let z = gB;
    const zs = fns.map((fn) => (z += fn ? Math.max(0, fn([x, y])) : 0));
    if (z > maxTop) maxTop = z;
    zs.forEach((zz, kk) => { if (done[kk] && zz > tops[kk][b]) tops[kk][b] = zz; });
    const dd = x * toward[0] + y * toward[1];   // the point nearest to the viewer in this column is what touches the glass
    if (dd > nearD[b]) { nearD[b] = dd; zs.forEach((zz, kk) => (near[kk][b] = done[kk] ? zz : -1)); }
  }
  const left = X(uMin), right = X(uMax);
  let out = `<rect x="${left}" y="${Y(H)}" width="${right - left}" height="${H * k}" class="ss-tankbox"/>`;
  if (gB > 0) out += `<rect x="${left}" y="${Y(gB)}" width="${right - left}" height="${gB * k}" class="ss-glass"/>`;
  const wTop = gB + (S.hw ?? 0);
  if (S.hw !== undefined && S.hw > 0) out += `<rect x="${left}" y="${Y(wTop)}" width="${right - left}" height="${S.hw * k}" class="ss-water"/><line x1="${left}" y1="${Y(wTop)}" x2="${right}" y2="${Y(wTop)}" class="ss-wline"/>`;
  // the corners: a thin line from bottom to top; corners facing you pale and solid, corners at the back dashed
  const cxm = f.keys.reduce((s2, q) => s2 + q[0], 0) / f.keys.length, cym = f.keys.reduce((s2, q) => s2 + q[1], 0) / f.keys.length;
  const real = f.keys.map((q, j) => !(f.shape === 3 && j === 2) && !(f.shape === 5 && j === 3));   // the middle of a curved front is no corner
  if (f.shape !== 2) f.keys.forEach((q, j) => { if (!real[j]) return; const xx = X(q[0] * ax[0] + q[1] * ax[1]); if (Math.abs(xx - left) < 1 || Math.abs(xx - right) < 1) return;
    const front = (q[0] - cxm) * toward[0] + (q[1] - cym) * toward[1] > 0;
    out += `<line x1="${xx.toFixed(1)}" y1="${Y(0)}" x2="${xx.toFixed(1)}" y2="${Y(H)}" class="${front ? 'ss-corner' : 'ss-corner ss-corner-back'}"/>`; });
  const prof = (arr: number[]) => arr.map((z, b) => (z < 0 ? null : [X(uMin + ((uMax - uMin) * b) / bins), Y(z)] as P)).filter(Boolean) as P[];
  const band = (arr: number[], kk: number, cls: string, grab: boolean) => { const p = prof(arr); if (p.length < 2) return '';
    return `<path d="M${p[0][0]} ${Y(gB)}L${p.map((q) => q.map((c) => c.toFixed(1)).join(' ')).join('L')}L${p[p.length - 1][0]} ${Y(gB)}Z" fill="${TYPES[S.layers[kk].type].colour}" class="${cls}"${grab ? ` data-drag="${kk}"` : ''}>${grab ? `<title>Layer ${kk + 1}: drag to move the whole layer</title>` : ''}</path>`; };
  for (let kk = S.layers.length - 1; kk >= 0; kk--) out += band(tops[kk], kk, 'ss-layer ss-behind', false);
  for (let kk = S.layers.length - 1; kk >= 0; kk--) out += band(near[kk], kk, S.layers[kk].lockV ? 'ss-layer' : 'ss-layer ss-grab', !S.layers[kk].lockV);
  for (let kk = S.layers.length - 1; kk >= 0; kk--) { const p = prof(near[kk]); if (p.length > 1) out += `<path d="M${p.map((q) => q.map((c) => c.toFixed(1)).join(' ')).join('L')}" class="ss-topline"/>`; }
  // the thickness of every layer at both ends of the view (the unit on the top label)
  const tlabels: { y: number; text: string }[][] = [[], []];   // [left end, right end], from the bottom layer up
  S.layers.forEach((Ly, kk) => {
    if (!done[kk]) return;
    const t = near[kk], below = kk ? near[kk - 1] : t.map(() => gB);
    const ends = [t.findIndex((z) => z >= 0), t.length - 1 - [...t].reverse().findIndex((z) => z >= 0)];
    ends.forEach((b, e) => { if (b < 0 || b >= t.length) return; const lo = below[b] < 0 ? gB : below[b], th = t[b] - lo; if (th <= 0.05) return;
      tlabels[e].push({ y: Y((t[b] + lo) / 2), text: `${num(show('len', th, u))}${kk === S.layers.length - 1 ? ` ${UNITS.len[u]}` : ''}` }); });
  });
  // numbers too close together move apart; a small line points from the layer to its moved number
  tlabels.forEach((ls, e) => { let prev = Infinity;
    ls.forEach((lb) => { const want = lb.y, y = Math.min(want, prev - 13); prev = y; const wall = e ? right : left, sg = e ? 1 : -1, moved = Math.abs(y - want) > 1;
      if (moved) out += `<path d="M${wall + sg * 2} ${want.toFixed(1)}L${wall + sg * 8} ${y.toFixed(1)}" class="ss-lead"/>`;
      out += `<text x="${wall + sg * (moved ? 10 : 4)}" y="${y.toFixed(1)}" class="ss-small" text-anchor="${e ? 'start' : 'end'}" dominant-baseline="central">${lb.text}</text>`; }); });
  // MEASUREMENTS: the height on the left; the water depth and the empty space on the right; every side you see underneath
  const hx = left - 50;   // the height line, clear of the layer labels
  out += `<line x1="${hx}" y1="${Y(0)}" x2="${hx}" y2="${Y(H)}" class="ss-dim"/><line x1="${hx - 4}" y1="${Y(0)}" x2="${hx + 4}" y2="${Y(0)}" class="ss-dim"/><line x1="${hx - 4}" y1="${Y(H)}" x2="${hx + 4}" y2="${Y(H)}" class="ss-dim"/>`;
  out += `<text x="${hx}" y="${Y(H) - 9}" class="ss-small" text-anchor="middle">${L(H)}</text>`;   // the height, above its line (never cut off)
  const names = f.shape === 0 || f.shape === 1 ? ['Length', 'Width', 'Length', 'Width'] : [];
  const sides: { x1: number; x2: number; text: string }[] = [];
  if (f.shape === 2) sides.push({ x1: left, x2: right, text: `Diameter ${L(uMax - uMin)}` });
  else f.keys.forEach((q, j) => {
    const r = f.keys[(j + 1) % f.keys.length], curved = (f.shape === 3 && (j === 1 || j === 2)) || (f.shape === 5 && (j === 2 || j === 3));
    const nx = -(r[1] - q[1]), ny = r[0] - q[0], mx = (q[0] + r[0]) / 2 - cxm, my = (q[1] + r[1]) / 2 - cym, outward = nx * mx + ny * my > 0 ? 1 : -1;
    if ((nx * toward[0] + ny * toward[1]) * outward <= 1e-6) return;   // this side faces away from you
    const xa = X(q[0] * ax[0] + q[1] * ax[1]), xb = X(r[0] * ax[0] + r[1] * ax[1]); if (Math.abs(xb - xa) < 34) return;
    sides.push({ x1: Math.min(xa, xb), x2: Math.max(xa, xb), text: curved ? 'curved front' : `${names[j] ? names[j] + ' ' : ''}${L(Math.hypot(r[0] - q[0], r[1] - q[1]))}` });
  });
  sides.forEach((sd) => { const yy = base + 14;
    out += `<line x1="${sd.x1 + 2}" y1="${yy}" x2="${sd.x2 - 2}" y2="${yy}" class="ss-dim"/><line x1="${sd.x1 + 2}" y1="${yy - 4}" x2="${sd.x1 + 2}" y2="${yy + 4}" class="ss-dim"/><line x1="${sd.x2 - 2}" y1="${yy - 4}" x2="${sd.x2 - 2}" y2="${yy + 4}" class="ss-dim"/>`;
    out += `<text x="${(sd.x1 + sd.x2) / 2}" y="${yy + 13}" class="ss-small" text-anchor="middle">${sd.text}</text>`; });
  // the handles (dots) and the edges between them
  const handles: Handle[] = [], edges: Edge[] = [];
  const at = (q: P, kk: number, keys: string[], label: string) => { if (!fns[kk] || S.layers[kk].lockV) return -1; const uu = q[0] * ax[0] + q[1] * ax[1]; handles.push({ layer: kk, keys, label, x: X(uu), y: Y(zAt(q, kk)) }); return handles.length - 1; };
  const ctr: P = [f.inner.reduce((s2, q) => s2 + q[0], 0) / f.inner.length, f.inner.reduce((s2, q) => s2 + q[1], 0) / f.inner.length];
  S.layers.forEach((Ly, kk) => {
    const i = Ly.i;
    if (f.shape === 2) {
      if (Ly.surf === 1) { at(ctr, kk, [`s${i}c`], `Layer ${kk + 1}: depth in the centre`); const w: P = [ctr[0] + toward[0] * f.R! * 0.98, ctr[1] + toward[1] * f.R! * 0.98]; at(w, kk, [`s${i}w`], `Layer ${kk + 1}: depth at the wall`); }
      if (Ly.surf === 2) { at([0, -f.R! * 0.98], kk, [`s${i}b`], `Layer ${kk + 1}: depth at the back`); at([0, f.R! * 0.98], kk, [`s${i}f`], `Layer ${kk + 1}: depth at the front`); }
      return;
    }
    if (Ly.surf === 1) {
      const pr = (q: P) => q[0] * f.dir[0] + q[1] * f.dir[1], c = pr(ctr);
      at([ctr[0] + f.dir[0] * (f.lo - c) * 0.98, ctr[1] + f.dir[1] * (f.lo - c) * 0.98], kk, [`s${i}b`], `Layer ${kk + 1}: depth at the back`);
      at([ctr[0] + f.dir[0] * (f.hi - c) * 0.98, ctr[1] + f.dir[1] * (f.hi - c) * 0.98], kk, [`s${i}f`], `Layer ${kk + 1}: depth at the front`);
    }
    if (Ly.surf === 2) {
      const n = f.keys.length, ring: { h: number; key: string; name: string; q: P; j?: number }[] = [];
      // only the dots you can actually see: corners and middle points on a wall that faces you
      const wallSeen = f.keys.map((q, j) => { const r2 = f.keys[(j + 1) % n], mx = (q[0] + r2[0]) / 2 - ctr[0], my = (q[1] + r2[1]) / 2 - ctr[1];
        let nx = r2[1] - q[1], ny = -(r2[0] - q[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
        return nx * toward[0] + ny * toward[1] > 0.08; });
      // a point at the back is also seen when it is the top of all layers there and sticks out above the front by more than a dot
      const last = done.lastIndexOf(true), front = near[0].map((_, b) => Math.max(...near.map((a) => a[b])));
      const peeks = (q: P) => { if (zAt(q, last) - zAt(q, kk) > 0.05) return false;
        const b = Math.round(((q[0] * ax[0] + q[1] * ax[1] - uMin) / (uMax - uMin || 1)) * bins); let fz = -1; for (let d = 0; d <= 4 && fz < 0; d++) fz = Math.max(front[Math.max(0, Math.min(bins, b - d))], front[Math.max(0, Math.min(bins, b + d))]);   // the nearest column that has a front
        return fz >= 0 && Y(zAt(q, kk)) < Y(fz) - 5; };   // sticks out by more than a (small) dot
      f.keys.forEach((q, j) => {
        const qi: P = [ctr[0] + (q[0] - ctr[0]) * 0.97, ctr[1] + (q[1] - ctr[1]) * 0.97], cSeen = wallSeen[j] || wallSeen[(j + n - 1) % n] || peeks(qi);
        ring.push({ h: !cSeen ? -1 : at(qi, kk, [`s${i}p${j}`], `Layer ${kk + 1}: ${f.names[j].toLowerCase()}`), key: `s${i}p${j}`, name: f.names[j].toLowerCase(), q: qi, j });
        if (!Ly.smooth) { const b = f.keys[(j + 1) % n], sp = sidePts(v, i, j), len = sideLen(f, j) || 1;
          sp.at.forEach((pos, kq) => { const x = Math.min(0.999, pos / len), mq: P = [ctr[0] + (q[0] + (b[0] - q[0]) * x - ctr[0]) * 0.97, ctr[1] + (q[1] + (b[1] - q[1]) * x - ctr[1]) * 0.97];
            const key = `s${i}a${j}n${kq}`, h = !(wallSeen[j] || peeks(mq)) ? -1 : at(mq, kk, [key], `Layer ${kk + 1}: ${f.walls[j].toLowerCase()} point ${kq + 1}`);
            if (h >= 0) handles[h].pt = { i, j, k: kq };
            ring.push({ h, key, name: `${f.walls[j].toLowerCase()} point ${kq + 1}`, q: mq, j }); });
          { const cuts = [0, ...sp.at, len];   // the TOP of a curve (dashed dot): up = higher hill, down = deeper valley
            cuts.slice(1).forEach((c2, g) => { if (!gapType(v, i, j, g)) return;
              const x = gapTop(v, i, j, g, cuts[g], c2) / len, gq: P = [ctr[0] + (q[0] + (b[0] - q[0]) * x - ctr[0]) * 0.97, ctr[1] + (q[1] + (b[1] - q[1]) * x - ctr[1]) * 0.97];
              if (!(wallSeen[j] || peeks(gq))) return;
              const h2 = at(gq, kk, [`s${i}a${j}h${g}`], `Layer ${kk + 1}: ${f.walls[j].toLowerCase()}, the top of curve ${g + 1} (up = hill, down = valley)`);
              if (h2 >= 0) handles[h2].gap = { i, j, g }; }); } }
      });
      ring.forEach((r, j) => { const r2 = ring[(j + 1) % ring.length];
        // only the edges you can actually see: the wall they run along faces you (not the back walls, not walls seen edge-on)
        const mx = (r.q[0] + r2.q[0]) / 2 - ctr[0], my = (r.q[1] + r2.q[1]) / 2 - ctr[1];
        let nx = r2.q[1] - r.q[1], ny = -(r2.q[0] - r.q[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
        const seen = nx * toward[0] + ny * toward[1] > 0.08;
        if (seen && r.h >= 0 && r2.h >= 0) edges.push({ layer: kk, keys: [r.key, r2.key], label: `Layer ${kk + 1}: the edge from ${r.name} to ${r2.name}`, a: r.h, b: r2.h, side: r.j !== undefined ? { i, j: r.j } : undefined }); });
    }
  });
  // a GRAB TAB per layer, outside the tank at the height of the layer's middle: the same size however thin the layer is
  const tabs: { kk: number; y: number }[] = [];
  S.layers.forEach((Ly, kk) => { if (!done[kk]) return; const t = near[kk], below = kk ? near[kk - 1] : t.map(() => gB); let sum = 0, c = 0;
    t.forEach((z, b) => { if (z < 0) return; sum += (z + (below[b] < 0 ? gB : below[b])) / 2; c++; }); if (c) tabs.push({ kk, y: Y(sum / c) }); });
  for (let j = 1; j < tabs.length; j++) if (tabs[j - 1].y - tabs[j].y < 21) tabs[j].y = tabs[j - 1].y - 21;   // never on top of each other
  const tx = right + 62;   // clear of the thickness labels
  tabs.forEach(({ kk, y }) => { const Ly = S.layers[kk], lk = Ly.lockV, all = Ly.lock;   // the side view lock = up and down
    out += `<line x1="${right + 48}" y1="${y.toFixed(1)}" x2="${tx - 11}" y2="${y.toFixed(1)}" class="ss-tabline"/>`;
    out += `<g class="ss-tab${lk ? ' ss-tab-locked' : ''}" ${lk ? '' : `data-drag="${kk}" `}style="--lc:${TYPES[Ly.type].colour};--li:${inkOn(TYPES[Ly.type].colour)}"><title>${lk ? `Layer ${kk + 1}: up and down is locked` : `Layer ${kk + 1}: drag up or down to move the whole layer`}</title>`
      + `<rect x="${tx - 11}" y="${(y - 9).toFixed(1)}" width="22" height="18" rx="9" ${lk ? '' : `data-drag="${kk}"`}/>`
      + `<text x="${tx}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" ${lk ? '' : `data-drag="${kk}"`}>${kk + 1}</text>`
      + `</g>`;
    // the lock beside the tab: click to lock / unlock this layer (the same as the button on the layer card)
    const lx = tx + 15, ly = y;
    out += `<g class="ss-tlock${lk ? ' ss-tlock-on' : ''}${all ? ' ss-tlock-all' : ''}" data-tlock="${Ly.i}" role="button" tabindex="0" aria-label="${lk ? 'Unlock' : 'Lock'} up and down for layer ${kk + 1}"><title>${all ? `Layer ${kk + 1} is locked on its card (everything)` : `Layer ${kk + 1}: click to ${lk ? 'unlock up and down' : 'lock up and down (no depth changes)'}`}</title>`
      + `<rect x="${lx - 1}" y="${(ly - 9).toFixed(1)}" width="14" height="18" class="ss-tlock-hit" data-tlock="${Ly.i}"/>`
      + `<path d="M${lx + 1.5} ${(ly - 1).toFixed(1)}h9v7h-9z" class="ss-tlock-body" data-tlock="${Ly.i}"/>`
      + `<path d="M${lx + 3.5} ${(ly - 1).toFixed(1)}v-2.5a2.5 2.5 0 0 1 5 0${lk ? 'v2.5' : 'v-0.5'}" class="ss-tlock-arc" data-tlock="${Ly.i}"/></g>`; });
  edges.forEach((e, ei) => { const A = handles[e.a], B = handles[e.b]; out += `<line x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}" class="ss-edge" data-edge="${ei}"><title>${esc(e.label)}: drag up or down</title></line>`; });
  // a small dot with a bigger invisible grab area around it
  handles.forEach((h, hi) => { out += `<g class="ss-hg${h.gap ? ' ss-gapdot' : ''}"><circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="4.5" class="ss-handle" style="--lc:${TYPES[S.layers[h.layer].type].colour}"/><circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="8" class="ss-hit" data-handle="${hi}"><title>${esc(h.label)}: drag up or down</title></circle></g>`; });
  return { svg: `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="The substrate seen from the side, ${viewName(view)}" class="ss-side">${out}</svg>`, scale: k, handles, edges, maxTop, limit: H, ax, uOf: (sx: number) => (sx - W / 2) / k + (uMin + uMax) / 2 };
}
const viewName = (deg: number) => { const d = ((Math.round(deg) % 360) + 360) % 360; return d < 23 || d >= 338 ? 'from the front' : d < 68 ? 'from the front right' : d < 113 ? 'from the right' : d < 158 ? 'from the back right' : d < 203 ? 'from the back' : d < 248 ? 'from the back left' : d < 293 ? 'from the left' : 'from the front left'; };

// ---------- the card ----------
type Ctx = { strip?: string; redraw?: () => void };
let TOPMAP: { T: (q: P) => P; k: number } | null = null;   // the top view's scale (for dragging there)
let VIEW = 0, SEL = 0;
const OPENF = new Set<number>();   // the layers whose "Points along the sides" fold is open (kept while the card is drawn again)   // the side view's angle and the layer shown in the top view (kept while the card is drawn again)
export function renderSubstrate(box: HTMLElement, st: Store, name: string, onChange: () => void, ctx: Ctx = {}) {
  const v = st.v, u = st.unit, lenU = UNITS.len[u];
  const t = tankCalc(v, u), f = floorOf(v); if (f) migrate(v, f);
  const layers = layersOf(v);
  const val = (k: string) => (typeof v[k] === 'number' ? num(show('len', v[k]!, u)) : '');
  const field = (k: string, label: string, kind: Kind = 'len', star = true) => `<div><label for="in-${k}">${esc(label)} (${kind === 'num' ? 'kg/L' : UNITS[kind][u]})${star ? '<span class="sz-star" aria-hidden="true">*</span>' : ''}</label><input id="in-${k}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="${k}" data-kind="${kind}" value="${kind === 'num' ? (typeof v[k] === 'number' ? num(v[k]!) : '') : val(k)}"></div>`;
  const cyl = f?.shape === 2;
  const surfNames = cyl ? ['Flat', 'Highest in the centre', 'Highest at the wall'] : ['Flat', 'Even slope', 'Own shape'];
  const layerHtml = layers.map((L) => {
    const i = L.i;
    let depth = '';
    if (L.surf === 0) depth = field(`s${i}d`, L.smooth ? 'Depth at the highest point below' : 'Depth');
    else if (cyl && L.surf === 1) depth = field(`s${i}w`, 'Depth at the wall') + field(`s${i}c`, 'Depth in the centre');
    else if (L.surf === 1 || (cyl && L.surf === 2)) depth = field(`s${i}b`, 'Depth at the back') + field(`s${i}f`, 'Depth at the front');
    else if (f) {
      // the points along each side: its own group with a Curved switch, a row per point (depth, place, ×) and "+ Add"
      const total = f.keys.reduce((a, _, j) => a + Math.max(0, Math.round(v[`s${i}a${j}N`] ?? 0)), 0);
      const groups = f.keys.map((_, j) => {
        const n = Math.max(0, Math.round(v[`s${i}a${j}N`] ?? 0)), len = sideLen(f, j), mx = maxPts(len), wall = f.walls[j], from = f.names[j].toLowerCase();
        const rows = Array.from({ length: n }, (_, k) => `<div class="ss-prow"><span class="ss-pn">${k + 1}.</span>${field(`s${i}a${j}n${k}`, 'Depth')}${field(`s${i}a${j}o${k}`, k === 0 ? `From ${from}` : `From point ${k}`)}<button type="button" class="sz-ic ss-mid" data-pmid="${i}:${j}:${k}" title="Back to the middle (between its neighbours)" aria-label="Move ${wall.toLowerCase()} point ${k + 1} back to the middle" ${L.lockH ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h7M14 12h7M7 8l-4 4 4 4M17 8l4 4-4 4M12 5v14"/></svg></button><button type="button" class="sz-ic sz-x" data-pdel="${i}:${j}:${k}" aria-label="Remove ${wall.toLowerCase()} point ${k + 1}" ${L.lockV ? 'disabled' : ''}>×</button></div>`).join('');
        const full = n >= mx, ends = [from, ...Array.from({ length: n }, (_, k) => `point ${k + 1}`), f.names[(j + 1) % f.keys.length].toLowerCase()];
        const gaps = `<div class="ss-gaps"><p class="ss-gaptitle">${n ? 'Between the points' : 'Along the side'}</p>${ends.slice(1).map((e2, g) => { const ty = gapType(v, i, j, g);
          return `<div class="ss-grow${ty ? ' ss-grow-c' : ''}"><span class="ss-gname">${esc(ends[g])} → ${esc(e2)}</span><button type="button" class="ss-smooth ss-sc" role="switch" aria-checked="${!!ty}" data-gap="${i}:${j}:${g}" ${L.lockV ? 'disabled' : ''} aria-label="Curve between ${esc(ends[g])} and ${esc(e2)}"><span class="ss-sl">Straight</span><span class="ss-sw" aria-hidden="true"></span><span class="ss-sl">Curve</span></button>${ty ? field(`s${i}a${j}h${g}`, 'Height') + field(`s${i}a${j}e${g}`, `From ${ends[g]}`) + `<button type="button" class="sz-ic ss-mid" data-gmid="${i}:${j}:${g}" title="Back to the middle of the gap" aria-label="Move the top of this curve back to the middle" ${L.lockH ? 'disabled' : ''}><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 12h7M14 12h7M7 8l-4 4 4 4M17 8l4 4-4 4M12 5v14\"/></svg></button>` : ''}</div>`; }).join('')}<p class="ss-gaphelp">Height: 2 = a 2 ${lenU} hill, −2 = a 2 ${lenU} valley (from the straight line between the two points).</p></div>`;
        return `<div class="ss-sgrp"><div class="ss-sghead"><b>${esc(wall)}</b><small>${num(show('len', len, u))} ${lenU}</small>
</div>
          ${rows}${gaps}<button type="button" class="sz-mini ss-padd" data-padd="${i}:${j}" ${full || L.lockH ? 'disabled' : ''}>+ Add a ${esc(wall.toLowerCase())} point</button>${full ? `<small class="ss-full">A ${num(show('len', len, u))} ${lenU} side can have up to ${mx} point${mx === 1 ? '' : 's'} (1 for every ${u === 'i' ? '2 in' : '5 cm'}).</small>` : ''}</div>`;
      }).join('');
      depth = `<div class="tl-in ss-corners">${f.keys.map((_, j) => field(`s${i}p${j}`, f.names[j])).join('')}</div>` + (L.smooth ? '' : `<details class="ss-mids" data-fold="${i}"${total || OPENF.has(i) ? ' open' : ''}><summary>Points along the sides <small>(optional${total ? `, ${total} added` : ''})</small></summary><div class="ss-sgrps">${groups}</div></details>`); }
    const opts = TYPES.map((T, ti) => `<option value="${ti}" ${ti === L.type ? 'selected' : ''}>${esc(T.name)}${ti === OTHER ? '' : ` (about ${num(T.kg)} kg/L)`}</option>`).join('');
    return `<section class="ss-layer-card${L.lock ? ' ss-locked' : ''}" data-sel="${i}" style="--lc:${TYPES[L.type].colour}">
      <header><b>Layer ${i + 1}</b><span>${i === 0 ? 'on the glass' : 'on layer ' + i}</span>
        <span class="sz-tools"><button type="button" class="sz-ic" data-lup="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move layer ${i + 1} down">↓</button><button type="button" class="sz-ic" data-ldown="${i}" ${i === layers.length - 1 ? 'disabled' : ''} aria-label="Move layer ${i + 1} up">↑</button><button type="button" class="sz-ic ss-lock" data-llock="${i}" aria-pressed="${L.lock}" aria-label="${L.lock ? 'Unlock' : 'Lock'} layer ${i + 1}" title="${L.lock ? 'Locked: keeps its shape. Click to unlock.' : 'Lock this layer (it keeps its shape)'}">${L.lock ? LOCK : OPEN}</button><button type="button" class="sz-ic sz-x" data-ldel="${i}" ${layers.length <= 1 ? 'disabled' : ''} aria-label="Remove layer ${i + 1}">×</button></span></header>
      <div class="tl-in ss-typerow"><div><label for="in-s${i}t">Type<span class="sz-star" aria-hidden="true">*</span></label><select id="in-s${i}t" data-type="${i}">${opts}</select></div>${L.type === OTHER ? field(`s${i}k`, 'Weight per litre (from the bag)', 'num') : ''}</div>
      <div class="ss-surf" role="group" aria-label="Surface of layer ${i + 1}">${surfNames.map((s, si) => `<button type="button" class="sz-mini" data-surf="${i}:${si}" aria-pressed="${si === L.surf}" ${L.lockV ? 'disabled' : ''}>${s}</button>`).join('')}</div>
      ${i > 0 ? `<button type="button" class="ss-smooth" role="switch" aria-checked="${L.smooth}" data-smooth="${i}" ${L.lockV ? 'disabled' : ''}><span class="ss-sw" aria-hidden="true"></span>Smooth top <small>(straight on top; the bottom follows layer ${i})</small></button>` : ''}
      <div class="${!cyl && L.surf === 2 ? 'ss-depths' : 'tl-in'}">${depth.replace(/<input id="in-([^"]+)"/g, (m, k2) => ((/a\d+o\d+$/.test(k2) ? L.lockH : L.lockV) ? `${m} readonly` : m))}</div>${L.lock ? `<p class="ss-locknote">Locked: this layer keeps its shape. The layers below can still lift it.</p>` : L.lockV || L.lockH ? `<p class="ss-locknote">${L.lockV ? 'Up and down is locked (side view): the depths stay.' : ''}${L.lockV && L.lockH ? ' ' : ''}${L.lockH ? 'Sideways is locked (top view): the points stay in place.' : ''}</p>` : ''}</section>`;
  }).join('');
  const tankLine = f ? `<p class="ss-tank-line">Your tank: <b>${SHAPES[t.shape]}</b>, water <span data-tw>${fmt('vol', t.water ?? null, u)}</span> <span class="ss-from">(from Tank size)</span> <button type="button" class="sz-mini" data-tankedit>✎ change</button></p>`
    : `<p class="ss-tank-line ss-need">First the tank: fill in its shape and size here (it is shared with Tank size).</p>`;
  box.innerHTML = `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2>
    ${tankLine}<div class="ss-tank" data-tank ${f ? 'hidden' : ''}></div>
    <div class="sz-grid"><div class="sz-left"><div class="ss-layers">${layerHtml}</div>
      <button type="button" class="sz-mini" data-ladd>+ Add a layer</button>
      <p class="sz-legend"><span class="sz-star">*</span> Needed for the result.</p></div>
    <div class="sz-right">${f ? `<figure class="sz-draw"><figcaption>Seen from above</figcaption><div data-top></div><p class="sz-hint" data-thint aria-live="polite"></p></figure>
      <figure class="sz-draw"><figcaption>Seen from the side <span class="ss-viewname" data-viewname></span></figcaption><p class="ss-rotate"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg> Drag to rotate</p><div class="ss-views" role="group" aria-label="Turn the side view">${['Front', 'Right', 'Back', 'Left'].map((n, i) => `<button type="button" class="sz-mini" data-view="${i * 90}">${n}</button>`).join('')}</div><div class="ss-sidebox" data-side></div><p class="sz-hint" data-shint aria-live="polite"></p></figure>` : ''}</div></div>
    <div class="tl-out" data-sout></div><div class="sz-notes" data-snotes></div>`;

  // the tank (Tank size's own boxes, shared values)
  const tankBox = box.querySelector<HTMLElement>('[data-tank]')!;
  const drawTank = () => renderSize(tankBox, st, 'Your tank', () => { update(); onChange(); }, { redraw: () => (ctx.redraw ? ctx.redraw() : renderSubstrate(box, st, name, onChange, ctx)) });
  if (!f) drawTank();
  box.querySelector('[data-tankedit]')?.addEventListener('click', () => { tankBox.hidden = !tankBox.hidden; if (!tankBox.hidden) drawTank(); });

  let side: Side | null = null;
  function update() {
    const uu = st.unit, S = subCalc(v, uu);
    const tw = box.querySelector<HTMLElement>('[data-tw]'); if (tw) tw.textContent = fmt('vol', S.water ?? null, uu);
    const top = box.querySelector<HTMLElement>('[data-top]'); if (top && S.floor) top.innerHTML = topSvg(S, v, VIEW, SEL, uu);
    const sd = box.querySelector<HTMLElement>('[data-side]'); if (sd && S.floor) { side = sideSvg(S, v, VIEW, uu); sd.innerHTML = side.svg; const vn = box.querySelector<HTMLElement>('[data-viewname]'); if (vn) vn.textContent = `(${viewName(VIEW)})`; }
    const out = box.querySelector<HTMLElement>('[data-sout]')!, notes = box.querySelector<HTMLElement>('[data-snotes]')!;
    if (!S.tankOk) { out.innerHTML = '<p class="sz-need">I do not like guessing. Please fill in your tank first.</p>'; notes.innerHTML = ''; return; }
    if (S.missing.length) { out.innerHTML = `<p class="sz-need">I do not like guessing. Please fill in ${S.missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>`; notes.innerHTML = ''; return; }
    const row = (a: string, b: string, main = false) => `<p${main ? ' class="sz-main"' : ''}><span>${a}</span><b>${b}</b></p>`;
    out.innerHTML = (S.layers.length > 1 ? S.layers.map((L) => row(`Layer ${L.i + 1}: ${TYPES[L.type].name.toLowerCase()}`, `${fmt('vol', L.litres!, uu)} · ${fmt('mass', L.dry!, uu)}`)).join('') : '')
      + row('Substrate', fmt('vol', S.litres!, uu), true) + row('Dry weight (about)', fmt('mass', S.dry!, uu)) + row('Wet weight (about)', fmt('mass', S.wet!, uu))
      + (S.waterLeft !== undefined ? row('Total water in the tank (swimming space + water in the substrate)', fmt('vol', S.waterLeft, uu)) + row('Swimming space for the fish (about)', fmt('vol', S.swim!, uu)) : '')
      + (S.error ? `<p class="sz-need sz-err">${esc(S.error)}</p>` : '');
    notes.innerHTML = S.notes.map((x) => `<p>${esc(x)}</p>`).join('');
    box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((i) => i.classList.toggle('sz-bad', S.bad.includes(i.dataset.k!)));
  }

  // events
  // NO JUMPING (his rule): when the card is drawn again (and e.g. the Tank size panel above folds away),
  // the part being worked on stays at the same place on the screen
  let anchor = '.ss-layers';
  const rebuild = () => {
    const before = box.querySelector(anchor)?.getBoundingClientRect().top;
    save(st); ctx.redraw ? ctx.redraw() : renderSubstrate(box, st, name, onChange, ctx); onChange();
    const after = box.querySelector(anchor)?.getBoundingClientRect().top;
    if (before !== undefined && after !== undefined && Math.abs(after - before) > 1) window.scrollBy(0, after - before);
  };
  box.querySelectorAll<HTMLElement>('[data-sel]').forEach((c) => c.addEventListener('pointerdown', () => { anchor = `[data-sel="${c.dataset.sel}"]`; }, true));
  box.querySelectorAll<HTMLElement>('[data-sel]').forEach((c) => c.addEventListener('focusin', () => { anchor = `[data-sel="${c.dataset.sel}"]`; }, true));
  box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => inp.addEventListener('input', () => {
    const kind = inp.dataset.kind as Kind, nn = parseNum(inp.value.replace(/[−–]/g, '-')), signed = /a\d+h\d+$/.test(inp.dataset.k!), bad = inp.value.trim() !== '' && (nn == null || (nn < 0 && !signed));
    inp.toggleAttribute('aria-invalid', bad);
    v[inp.dataset.k!] = nn == null || (nn < 0 && !signed) ? undefined : kind === 'num' ? nn : st.unit === 'i' ? UNITS[kind].from(nn) : nn;
    save(st); update(); onChange();
  }));
  box.querySelectorAll<HTMLElement>('[data-sel]').forEach((s) => s.addEventListener('focusin', () => { const i = +s.dataset.sel!; if (SEL !== i) { SEL = i; update(); } }));
  box.querySelectorAll<HTMLSelectElement>('[data-type]').forEach((s) => s.addEventListener('change', () => { v[`s${s.dataset.type}t`] = +s.value; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-surf]').forEach((b) => b.addEventListener('click', () => { const [i, si] = b.dataset.surf!.split(':').map(Number); v[`s${i}s`] = si; SEL = i; rebuild(); }));
  const n = layers.length, KEYS = (i: number) => Object.keys(v).filter((k) => k.startsWith(`s${i}`) && /^s\d+[a-z]/.test(k) && k.match(/^s(\d+)/)![1] === String(i));
  const moveLayer = (a: number, b: number) => { const A = KEYS(a).map((k) => [k.slice(String(a).length + 1), v[k]] as const), B = KEYS(b).map((k) => [k.slice(String(b).length + 1), v[k]] as const); KEYS(a).forEach((k) => delete v[k]); KEYS(b).forEach((k) => delete v[k]); A.forEach(([r, x]) => (v[`s${b}${r}`] = x)); B.forEach(([r, x]) => (v[`s${a}${r}`] = x)); };
  box.querySelector('[data-ladd]')!.addEventListener('click', () => { v.sN = n + 1; SEL = n; rebuild(); });
  box.querySelectorAll<HTMLButtonElement>('[data-lup]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.lup!; moveLayer(i, i - 1); rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-ldown]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.ldown!; moveLayer(i, i + 1); rebuild(); }));
  // points along a side: add in the middle of the biggest gap (at the depth the layer has there), remove, curved
  const addPoint = (i: number, j: number, at?: number) => { if (!f) return; const sp = sidePts(v, i, j), len = sideLen(f, j);
    if (sp.at.length >= maxPts(len)) return false;
    if (at === undefined) { const cuts = [0, ...sp.at, len]; let best = 0; for (let q = 1; q < cuts.length; q++) if (cuts[q] - cuts[q - 1] > cuts[best + 1] - cuts[best]) best = q - 1; at = (cuts[best] + cuts[best + 1]) / 2; }
    at = Math.round(Math.min(len - 0.5, Math.max(0.5, at)) * 10) / 10; if (sp.at.some((x) => Math.abs(x - at!) < 0.5)) return false;
    const a = f.keys[j], b = f.keys[(j + 1) % f.keys.length], L = layersOf(v)[i], fn = thicknessFn(f, v, L), x = at / (len || 1);
    const c: P = [f.inner.reduce((s2, q) => s2 + q[0], 0) / f.inner.length, f.inner.reduce((s2, q) => s2 + q[1], 0) / f.inner.length];
    const q: P = [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x], qi: P = [c[0] + (q[0] - c[0]) * 0.97, c[1] + (q[1] - c[1]) * 0.97];
    const d = fn ? Math.round(Math.max(0, fn(qi)) * 10) / 10 : 0;
    setSide(v, i, j, [...sp.at, at], [...sp.d, d]); return true; };
  const delPoint = (i: number, j: number, k: number) => { const sp = sidePts(v, i, j); sp.at.splice(k, 1); sp.d.splice(k, 1); setSide(v, i, j, sp.at, sp.d); };
  box.querySelectorAll<HTMLButtonElement>('[data-padd]').forEach((b) => b.addEventListener('click', () => { const [i, j] = b.dataset.padd!.split(':').map(Number); SEL = i; if (addPoint(i, j)) rebuild(); }));
  // ↔ back to the middle: a point halfway between its neighbours (corner or point); a curve top halfway along its gap
  box.querySelectorAll<HTMLButtonElement>('[data-pmid]').forEach((b) => b.addEventListener('click', () => { if (!f) return; const [i, j, k] = b.dataset.pmid!.split(':').map(Number), sp = sidePts(v, i, j), len = sideLen(f, j);
    const prev = k ? sp.at[k - 1] : 0, next = k < sp.at.length - 1 ? sp.at[k + 1] : len, at2 = [...sp.at]; at2[k] = Math.round((prev + next) / 2 * 10) / 10; setSide(v, i, j, at2, sp.d, len); SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-gmid]').forEach((b) => b.addEventListener('click', () => { if (!f) return; const [i, j, g] = b.dataset.gmid!.split(':').map(Number), cuts = [0, ...sidePts(v, i, j).at, sideLen(f, j)];
    v[`s${i}a${j}e${g}`] = Math.round((cuts[g + 1] - cuts[g]) / 2 * 10) / 10; SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-pdel]').forEach((b) => b.addEventListener('click', () => { const [i, j, k] = b.dataset.pdel!.split(':').map(Number); SEL = i; delPoint(i, j, k); rebuild(); }));
  box.querySelectorAll<HTMLDetailsElement>('details[data-fold]').forEach((d) => d.addEventListener('toggle', () => { const i = +d.dataset.fold!; if (d.open) OPENF.add(i); else OPENF.delete(i); }));
  box.querySelectorAll<HTMLButtonElement>('[data-gap]').forEach((b) => b.addEventListener('click', () => { const [i, j, g] = b.dataset.gap!.split(':').map(Number);
    if (v[`s${i}a${j}g${g}`] === 1) { delete v[`s${i}a${j}g${g}`]; delete v[`s${i}a${j}h${g}`]; delete v[`s${i}a${j}e${g}`]; }
    else if (f) { const sp = sidePts(v, i, j), cuts = [0, ...sp.at, sideLen(f, j)]; v[`s${i}a${j}g${g}`] = 1; v[`s${i}a${j}h${g}`] = 2; v[`s${i}a${j}e${g}`] = Math.round((cuts[g + 1] - cuts[g]) / 2 * 10) / 10; }   // a 2 cm hill, its top in the middle
    SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-smooth]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.smooth!; if (v[`s${i}g`] === 1) delete v[`s${i}g`]; else v[`s${i}g`] = 1; SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-llock]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.llock!; if (v[`s${i}x`] === 1) delete v[`s${i}x`]; else v[`s${i}x`] = 1; SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-ldel]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.ldel!; KEYS(i).forEach((k) => delete v[k]); for (let k = i + 1; k < n; k++) moveLayer(k, k - 1); v.sN = n - 1; SEL = 0; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => { VIEW = +b.dataset.view!; update(); }));

  // the side view: drag the empty part sideways = walk around the tank; a DOT = that depth only; an EDGE between two dots =
  // both its corners; the COLOURED LAYER = the whole layer. Nothing can be dragged above the top edge of the tank.
  // the TOP VIEW: drag a point along its side; double-tap a side = a new point, a point = remove it
  const topBox = box.querySelector<HTMLElement>('[data-top]'), thint = box.querySelector<HTMLElement>('[data-thint]');
  const tIdle = 'Drag a point (or the dashed top of a curve) along its side. Double-tap a side to add a point, a point to remove it.';
  if (topBox && f) {
    if (thint) thint.textContent = tIdle;
    let tl: { j: number; k: number; at: number[]; x0: number; y0: number; len: number } | null = null, tT = 0, tX = 0, tY = 0;
    let tg2: { j: number; g: number; a: number; b: number; e0: number; x0: number; y0: number; len: number } | null = null;
    const svgXY = (e: PointerEvent): P => { const r = topBox.querySelector('svg')!.getBoundingClientRect(), sc = W / r.width; return [(e.clientX - r.left) * sc, (e.clientY - r.top) * sc]; };
    topBox.addEventListener('pointerdown', (e) => {
      const tg = e.target as Element, ts = tg.getAttribute('data-tsel'), hl = tg.getAttribute('data-hlock');
      if (ts !== null) { e.preventDefault(); SEL = +ts; update(); return; }
      if (hl !== null) { e.preventDefault(); const i = +hl; if (v[`s${i}x`] === 1) return; if (v[`s${i}xh`] === 1) delete v[`s${i}xh`]; else v[`s${i}xh`] = 1; SEL = i; anchor = '[data-top]'; rebuild(); return; }
      const pt = tg.getAttribute('data-tpt'), ed = tg.getAttribute('data-tedge'), tgp = tg.getAttribute('data-tgap'), Ly = layersOf(v)[SEL];
      if (tgp !== null && Ly) { e.preventDefault(); const [j, g] = tgp.split(':').map(Number), cuts = [0, ...sidePts(v, Ly.i, j).at, sideLen(f, j)];
        tg2 = { j, g, a: cuts[g], b: cuts[g + 1], e0: gapTop(v, Ly.i, j, g, cuts[g], cuts[g + 1]) - cuts[g], x0: e.clientX, y0: e.clientY, len: sideLen(f, j) }; topBox.setPointerCapture(e.pointerId); return; }
      if ((pt === null && ed === null) || !TOPMAP || !Ly) return;
      const now = performance.now(), dbl = now - tT < 380 && Math.hypot(e.clientX - tX, e.clientY - tY) < 14; tT = dbl ? 0 : now; tX = e.clientX; tY = e.clientY;
      e.preventDefault();
      if (pt !== null) { const [j, k] = pt.split(':').map(Number);
        if (dbl) { if (Ly.lockV) { if (thint) thint.textContent = 'Up and down is locked for this layer (side view), so its points cannot be removed.'; return; } delPoint(Ly.i, j, k); anchor = '[data-top]'; rebuild(); return; }
        tl = { j, k, at: sidePts(v, Ly.i, j).at, x0: e.clientX, y0: e.clientY, len: sideLen(f, j) }; topBox.setPointerCapture(e.pointerId); return; }
      if (ed !== null && dbl) { const j = +ed, A = TOPMAP.T(f.keys[j]), B = TOPMAP.T(f.keys[(j + 1) % f.keys.length]), P0 = svgXY(e), ex = B[0] - A[0], ey = B[1] - A[1];
        const tt = Math.min(1, Math.max(0, ((P0[0] - A[0]) * ex + (P0[1] - A[1]) * ey) / (ex * ex + ey * ey || 1)));
        if (addPoint(Ly.i, j, tt * sideLen(f, j))) { anchor = '[data-top]'; rebuild(); } else if (thint) thint.textContent = `No room for another point there (a ${num(show('len', sideLen(f, j), st.unit))} ${UNITS.len[st.unit]} side can have up to ${maxPts(sideLen(f, j))}).`; }
    });
    topBox.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const tg = e.target as Element, ts = tg.getAttribute?.('data-tsel'), hl = tg.getAttribute?.('data-hlock');
      if (ts != null) { e.preventDefault(); SEL = +ts; update(); } else if (hl != null) { e.preventDefault(); const i = +hl; if (v[`s${i}x`] === 1) return; if (v[`s${i}xh`] === 1) delete v[`s${i}xh`]; else v[`s${i}xh`] = 1; SEL = i; anchor = '[data-top]'; rebuild(); } });
    topBox.addEventListener('pointermove', (e) => {
      if (tg2 && TOPMAP) { const Ly = layersOf(v)[SEL], j = tg2.j, A = TOPMAP.T(f.keys[j]), B = TOPMAP.T(f.keys[(j + 1) % f.keys.length]);
        const r = topBox.querySelector('svg')!.getBoundingClientRect(), sc = W / r.width, ex = B[0] - A[0], ey = B[1] - A[1];
        const along = (((e.clientX - tg2.x0) * sc * ex + (e.clientY - tg2.y0) * sc * ey) / (ex * ex + ey * ey || 1)) * tg2.len;
        const ee = Math.min(tg2.b - tg2.a - 0.5, Math.max(0.5, tg2.e0 + along)); v[`s${Ly.i}a${j}e${tg2.g}`] = Math.round(ee * 10) / 10;
        if (thint) thint.textContent = `Moving the top of the curve: ${num(show('len', ee, st.unit))} | ${num(show('len', tg2.b - tg2.a - ee, st.unit))} ${UNITS.len[st.unit]}`;
        const inp = box.querySelector<HTMLInputElement>(`[data-k="s${Ly.i}a${j}e${tg2.g}"]`); if (inp) inp.value = num(show('len', ee, st.unit));
        update(); return; }
      if (!tl || !TOPMAP) return; const Ly = layersOf(v)[SEL], j = tl.j, A = TOPMAP.T(f.keys[j]), B = TOPMAP.T(f.keys[(j + 1) % f.keys.length]);
      const r = topBox.querySelector('svg')!.getBoundingClientRect(), sc = W / r.width, ex = B[0] - A[0], ey = B[1] - A[1];
      const along = (((e.clientX - tl.x0) * sc * ex + (e.clientY - tl.y0) * sc * ey) / (ex * ex + ey * ey || 1)) * tl.len;
      const at2 = [...tl.at], prev = tl.k ? at2[tl.k - 1] : 0, next = tl.k < at2.length - 1 ? at2[tl.k + 1] : tl.len;
      at2[tl.k] = Math.min(next - 0.5, Math.max(prev + 0.5, tl.at[tl.k] + along)); setSide(v, Ly.i, j, at2, sidePts(v, Ly.i, j).d, tl.len);
      const cur = sidePts(v, Ly.i, j).at;
      if (thint) thint.textContent = `Moving: ${f.walls[j].toLowerCase()} point ${tl.k + 1} · ` + [...cur, tl.len].map((x, q) => num(show('len', x - (q ? cur[q - 1] : 0), st.unit))).join(' | ') + ` ${UNITS.len[st.unit]}`;
      box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => { const k2 = inp.dataset.k!, x = v[k2]; if (k2.startsWith(`s${Ly.i}a${j}o`) && typeof x === 'number') inp.value = num(show('len', x, st.unit)); });
      update();
    });
    const tEnd = () => { if (tl || tg2) { save(st); onChange(); } tl = null; tg2 = null; if (thint) thint.textContent = tIdle; };
    topBox.addEventListener('pointerup', tEnd); topBox.addEventListener('pointercancel', tEnd);
  }
  const sideBox = box.querySelector<HTMLElement>('[data-side]'), hint = box.querySelector<HTMLElement>('[data-shint]');
  if (sideBox) {
    let mode: 'turn' | 'move' | null = null, x0 = 0, y0 = 0, v0 = 0, keys: string[] = [], start: Values = {}, what = '', room = Infinity, fl: Floor | null = null;
    let slide: { i: number; j: number; k: number; at: number[]; uA: number; uB: number; len: number } | null = null, lastT = 0, lastX = 0, lastY = 0;
    const say = (t: string) => { if (hint) hint.textContent = t; };
    const idle = 'Drag a dot up or down to change that depth (a dashed dot: up = hill, down = valley), an edge to move that edge, or a layer (or its number tab) to move the whole layer. Double-tap an edge to add a point, a point to remove it.';
    const whole = (d: number) => { const Ly = layersOf(v)[d], i = Ly.i; return Object.keys(v).filter((k2) => new RegExp(`^s${i}([dfbcw]|p\\d+|a\\d+n\\d+)$`).test(k2) && has0(v[k2])); };
    say(idle);
    sideBox.addEventListener('pointerover', (e) => { if (mode || !side) return; const t = e.target as Element, h = t.getAttribute('data-handle'), ed = t.getAttribute('data-edge'), d = t.getAttribute('data-drag');
      if (h !== null) say(`${side.handles[+h].label}: drag up or down.`); else if (ed !== null) say(`${side.edges[+ed].label}: drag up or down.`); else if (d !== null) say(`Layer ${+d + 1}: drag up or down to move the whole layer.`); else if (t.getAttribute('data-tlock') !== null) say(t.closest('g')?.querySelector('title')?.textContent + '.'); else say(idle); });
    const flipLock = (i: number) => { if (v[`s${i}x`] === 1) return; if (v[`s${i}xv`] === 1) delete v[`s${i}xv`]; else v[`s${i}xv`] = 1; SEL = i; anchor = '[data-side]'; rebuild(); };   // up and down only (the card lock wins)
    sideBox.addEventListener('keydown', (e) => { const l = (e.target as Element).getAttribute?.('data-tlock'); if (l !== null && l !== undefined && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flipLock(+l); } });
    sideBox.addEventListener('pointerdown', (e) => {
      const tgt = e.target as Element; if (!sideBox.querySelector('svg') || !side) return;
      const lockOf = tgt.getAttribute('data-tlock'); if (lockOf !== null) { e.preventDefault(); flipLock(+lockOf); return; }
      const h = tgt.getAttribute('data-handle'), ed = tgt.getAttribute('data-edge'), d = tgt.getAttribute('data-drag');
      // DOUBLE TAP: on an edge = a new point there; on a point along a side = remove it
      const now = performance.now(), dbl = now - lastT < 380 && Math.hypot(e.clientX - lastX, e.clientY - lastY) < 14; lastT = dbl ? 0 : now; lastX = e.clientX; lastY = e.clientY;
      if (dbl && f) {
        const H2 = h !== null ? side.handles[+h] : null, E2 = ed !== null ? side.edges[+ed] : null;
        if (H2?.pt) { e.preventDefault(); delPoint(H2.pt.i, H2.pt.j, H2.pt.k); SEL = H2.pt.i; anchor = '[data-side]'; rebuild(); return; }
        if (E2?.side) { const { i, j } = E2.side, A = f.keys[j], B = f.keys[(j + 1) % f.keys.length], uA = A[0] * side.ax[0] + A[1] * side.ax[1], uB = B[0] * side.ax[0] + B[1] * side.ax[1];
          const svg = sideBox.querySelector('svg')!, r = svg.getBoundingClientRect(), uu = side.uOf((e.clientX - r.left) / (r.width / W));
          if (Math.abs(uB - uA) > 1e-6) { e.preventDefault(); const len = sideLen(f, j), tt = Math.min(1, Math.max(0, (uu - uA) / (uB - uA)));
            if (addPoint(i, j, tt * len)) { SEL = i; anchor = '[data-side]'; rebuild(); } else say(`No room for another point there (a ${num(show('len', len, st.unit))} ${UNITS.len[st.unit]} side can have up to ${maxPts(len)}).`); return; } }
      }
      x0 = e.clientX; y0 = e.clientY; v0 = VIEW; sideBox.setPointerCapture(e.pointerId); start = { ...v }; slide = null;
      if (h !== null) { keys = side.handles[+h].keys; what = side.handles[+h].label; mode = 'move'; }   // points move only up and down here; sideways is the top view's job
      else if (ed !== null) { keys = side.edges[+ed].keys; what = side.edges[+ed].label; mode = 'move'; }
      else if (d !== null) { keys = whole(+d); what = `Layer ${+d + 1}, the whole layer`; mode = 'move'; }
      else mode = 'turn';
      room = side.limit - (subCalc(v, st.unit).gB ?? 0);   // the room above the floor glass, up to the top edge
      fl = floorOf(v);
      sideBox.classList.add(mode === 'turn' ? 'ss-turning' : 'ss-lift'); if (mode === 'move') say(`Moving: ${what}`);
      e.preventDefault();
    });
    sideBox.addEventListener('pointermove', (e) => {
      if (!mode) return;
      if (mode === 'turn') { VIEW = v0 - (e.clientX - x0) * 0.6; update(); return; }
      const svg = sideBox.querySelector('svg')!, px = svg.getBoundingClientRect().width / W;
      const dz = -(e.clientY - y0) / px / (side?.scale || 1);
      // the real limit: only stop when the substrate itself would reach the top edge (not earlier because another part is high)
      const put = (d: number) => keys.forEach((k2) => { if (/a\d+h\d+$/.test(k2)) { v[k2] = Math.round(((start[k2] ?? 0) + d) * 10) / 10; return; }   // a curve's height: + hill, - valley
        if (has0(start[k2])) v[k2] = Math.max(0, Math.floor((start[k2]! + d) * 10) / 10); });
      put(dz); let atTop = false;
      if (dz > 0 && fl && topOf(v, fl) > room + 1e-6) {
        let lo = 0, hi = dz; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; put(mid); if (topOf(v, fl) > room + 1e-6) hi = mid; else lo = mid; }
        put(lo); atTop = true;
      }
      // a point along a side also slides sideways (when you see that side well enough)
      let gaps = '';
      if (slide) { const sl = slide, cur = sidePts(v, sl.i, sl.j), at2 = [...sl.at], span = (sl.uB - sl.uA) / (sl.len || 1);
        if (Math.abs(span) > 0.3) { const along = (e.clientX - x0) / px / (side?.scale || 1) / span, prev = sl.k ? at2[sl.k - 1] : 0, next = sl.k < at2.length - 1 ? at2[sl.k + 1] : sl.len;
          at2[sl.k] = Math.min(next - 0.5, Math.max(prev + 0.5, sl.at[sl.k] + along)); setSide(v, sl.i, sl.j, at2, cur.d); }
        const now2 = sidePts(v, sl.i, sl.j).at; gaps = ' · ' + [...now2, sl.len].map((x, q) => num(show('len', x - (q ? now2[q - 1] : 0), st.unit))).join(' | ') + ` ${UNITS.len[st.unit]}`; }
      say((atTop ? `Moving: ${what} (this is the top edge of the tank)` : `Moving: ${what}`) + gaps);
      box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => { const k2 = inp.dataset.k!, x = v[k2]; if ((keys.includes(k2) || (slide && k2.startsWith(`s${slide.i}a${slide.j}o`))) && typeof x === 'number') inp.value = num(show('len', x, st.unit)); });
      update();
    });
    const end = () => { if (mode === 'move') { save(st); onChange(); } mode = null; sideBox.classList.remove('ss-lift', 'ss-turning'); say(idle); };
    sideBox.addEventListener('pointerup', end); sideBox.addEventListener('pointercancel', end);
  }
  update();
}
