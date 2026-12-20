// Substrate: the MODEL (values, the floor, points and curves along the sides, each layer's thickness, the
// smooth top, the calculation). No drawing and no page code here.
import { UNITS, show, num, type Values, type Unit } from '../tools';
import { tankCalc, type P } from '../tool-size';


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
export const OTHER = TYPES.length - 1;
export const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const ok = (x?: number) => typeof x === 'number' && isFinite(x) && x > 0;
export const has0 = (x?: number) => typeof x === 'number' && isFinite(x) && x >= 0;

// ---------- the floor: corners for "Own shape", the front-to-back direction ----------
export type Floor = { shape: number; inner: P[]; outer: P[]; keys: P[]; names: string[]; walls: string[]; dir: P; lo: number; hi: number; R?: number; c?: P };
export function floorOf(v: Values): Floor | null {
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
  else names = keys.map((_, i) => `Corner ${String.fromCharCode(65 + i)}`);   // like Tank size (A, B, C…)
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
export const inside = (q: P, poly: P[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

// ---------- one layer's thickness at a point (cm) ----------
export type Layer = { i: number; type: number; surf: number; kg: number; gaps: number; missing: string[]; lock: boolean; lockH: boolean; lockV: boolean; smooth: boolean };
// POINTS ALONG A SIDE: s{i}a{j}N = how many; s{i}a{j}n{k} = depth; s{i}a{j}o{k} = the distance from the previous point
// (or from the side's first corner); s{i}a{j}c = 1: the side is curved. Up to 1 point for every 5 cm of the side.
// ONE NUMBERING around a layer (his wish, 19 Dec): 1 = the first corner (back left), then the points along that side,
// then the next corner, and so on. The same numbers are used once the points become corners of the layer shape.
export function ringNo(f: Floor, v: Values, i: number): { corner: number[]; point: number[][] } {
  let n = 0; const corner: number[] = [], point: number[][] = [];
  f.keys.forEach((_, j) => { corner.push(++n); const c = Math.max(0, Math.round(v[`s${i}a${j}N`] ?? 0)); point.push(Array.from({ length: c }, () => ++n)); });
  return { corner, point };
}
export const maxPts = (len: number) => Math.max(0, Math.floor(len / 5));
export const sideLen = (f: Floor, j: number) => { const a = f.keys[j], b = f.keys[(j + 1) % f.keys.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
export function sidePts(v: Values, i: number, j: number): { at: number[]; d: number[]; ok: boolean } {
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
// ONE MODEL (20 Dec): every layer has a layer shape. The tank's corners (on the inside of the glass), its side points
// (with their depth and hill / valley) and a curved front (as a bulge) become the shape's points.
export function toShape(f: Floor, v: Values, i: number) {
  if (f.shape === 2 || readOutline(v, i).corners.length >= 3) return;
  const L0 = layersOf(v)[i], own = Math.round(v[`s${i}s`] ?? 0) === 2, fn0 = L0 && own ? thicknessFn(f, v, L0) : null;
  const n = f.keys.length, ctr: P = [f.inner.reduce((a, q) => a + q[0], 0) / f.inner.length, f.inner.reduce((a, q) => a + q[1], 0) / f.inner.length];
  const K = f.keys.map((q) => intoTank(f, [q[0] + (ctr[0] - q[0]) * 0.001, q[1] + (ctr[1] - q[1]) * 0.001]));   // each tank corner on the inside of the glass
  const corners: P[] = [], depths: (number | undefined)[] = [], sides: OSide[] = [];
  K.forEach((q, j) => { const b = K[(j + 1) % n], len = sideLen(f, j) || 1, inLen = Math.hypot(b[0] - q[0], b[1] - q[1]);
    corners.push(q); depths.push(own ? (has0(v[`s${i}p${j}`]) ? v[`s${i}p${j}`] : fn0 ? Math.max(0, fn0(q)) : undefined) : undefined);
    // a curved glass between two corners: the side bulges out like the glass (and the glass cuts off the rest)
    let bulge = 0; for (let t = 0.1; t < 0.95; t += 0.1) { const m: P = [q[0] + (b[0] - q[0]) * t, q[1] + (b[1] - q[1]) * t]; let nx = b[1] - q[1], ny = -(b[0] - q[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; if ((m[0] - ctr[0]) * nx + (m[1] - ctr[1]) * ny < 0) { nx = -nx; ny = -ny; }
      let lo = 0, hi = 80; for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; if (inside([m[0] + nx * mid, m[1] + ny * mid], f.inner)) lo = mid; else hi = mid; } bulge = Math.max(bulge, lo); }
    const curvedGlass = bulge > 0.8;
    const sp = own ? sidePts(v, i, j) : { at: [], d: [] as number[] }, cuts = [0, ...sp.at, len];
    const gapSide = (g: number): OSide => { const sd: OSide = curvedGlass ? { g: 1, b: Math.round((bulge + 0.6) * 10) / 10 } : {}; if (!own || v[`s${i}a${j}g${g}`] !== 1) return sd;
      const ee = v[`s${i}a${j}e${g}`], ratio = inLen / len; return { ...sd, vv: 1, vh: v[`s${i}a${j}h${g}`] ?? 0, vt: typeof ee === 'number' ? ee * ratio : (cuts[g + 1] - cuts[g]) * ratio / 2 }; };
    sides.push(gapSide(0));
    sp.at.forEach((pos, k) => { const x = pos / len; corners.push([q[0] + (b[0] - q[0]) * x, q[1] + (b[1] - q[1]) * x]); depths.push(sp.d[k]); sides.push(gapSide(k + 1)); });
  });
  setOutline(v, i, corners, sides, depths);
  Object.keys(v).forEach((k) => { if (new RegExp(`^s${i}(a\\d+[Nnohegc]\\d*|p\\d+|m\\d+)$`).test(k)) delete v[k]; });   // the old tank-side values are now in the shape
}
// the most points a layer shape can have: 1 for every 5 cm of half the way around the tank (55 × 35 → 18) (his rule, 20 Dec)
export const maxShapePts = (f: Floor) => { let per = 0; f.keys.forEach((a, z) => { const b = f.keys[(z + 1) % f.keys.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }); return Math.max(3, Math.floor(per / 2 / 5)); };
// where a side of a layer shape lies: on the glass of a wall (its name), or across the tank
export function sideWhere(f: Floor, a: P, b: P, glass = false): string {   // glass: the shape already knows this side lies on the glass (a curved front too)
  const mid: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let best = Infinity, j0 = -1;
  f.keys.forEach((q, j) => { const d = segDist(mid, q, f.keys[(j + 1) % f.keys.length]); if (d < best) { best = d; j0 = j; } });
  let onGlass = glass; f.inner.forEach((p0, z) => { if (segDist(mid, p0, f.inner[(z + 1) % f.inner.length]) < 0.6) onGlass = true; });
  return onGlass && j0 >= 0 ? f.walls[j0] : 'Across the tank';
}
export function migrate(v: Values, f: Floor) {
  const n = Math.max(1, Math.round(v.sN ?? 1));
  for (let i = 0; i < n; i++) { const O = readOutline(v, i); if (O.corners.length < 3) continue; let moved = false;   // outline corners in the glass → onto the inside of the glass
    const cs = O.corners.map((q) => { const q2 = intoTank(f, q); if (q2[0] !== q[0] || q2[1] !== q[1]) moved = true; return q2; }); if (moved) setOutline(v, i, cs, O.sides, O.depths); }
  for (let i = 0; i < n; i++) { if (Math.round(v[`s${i}s`] ?? 0) !== 2 || f.shape === 2) continue; const O = readOutline(v, i); if (O.corners.length < 3 || O.depths.every((x) => typeof x === 'number')) continue;
    const L0 = layersOf(v)[i], vv = { ...v }; delete vv[`s${i}oN`]; const fn = L0 ? thicknessFn(f, vv, L0) : null;   // the surface as it was (from the tank's corners)
    if (fn) O.corners.forEach((q, k) => { if (typeof O.depths[k] !== 'number') v[`s${i}od${k}`] = Math.round(Math.max(0, fn(q)) * 10) / 10; }); }
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { if (v[`s${i}a${j}c`] === undefined) return; const was = v[`s${i}a${j}c`] === 1; delete v[`s${i}a${j}c`];   // the old per-side Curved switch: its gaps become Calm
    if (was) for (let g = 0; g <= Math.round(v[`s${i}a${j}N`] ?? 0); g++) if (!v[`s${i}a${j}g${g}`]) v[`s${i}a${j}g${g}`] = 3; });
  // calm (3) / hill (1) / valley (2) became one Curve with a signed height
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { for (let g = 0; g <= Math.round(v[`s${i}a${j}N`] ?? 0); g++) { const ty = v[`s${i}a${j}g${g}`];
    if (ty === 2) { v[`s${i}a${j}g${g}`] = 1; v[`s${i}a${j}h${g}`] = -(v[`s${i}a${j}h${g}`] ?? 0); } else if (ty === 3) { v[`s${i}a${j}g${g}`] = 1; v[`s${i}a${j}h${g}`] = 0; }
    if (v[`s${i}a${j}g${g}`] === 1 && v[`s${i}a${j}e${g}`] === undefined) { const cuts = [0, ...sidePts(v, i, j).at, sideLen(f, j)]; if (g < cuts.length - 1) v[`s${i}a${j}e${g}`] = Math.round((cuts[g + 1] - cuts[g]) / 2 * 10) / 10; } } });   // its top in the middle
  for (let i = 0; i < n; i++) f.keys.forEach((_, j) => { const m = v[`s${i}m${j}`]; if (m === undefined) return; delete v[`s${i}m${j}`];
    if (has0(m) && !v[`s${i}a${j}N`]) setSide(v, i, j, [Math.round(sideLen(f, j) / 2 * 10) / 10], [m!]); });
  for (let i = 0; i < n; i++) toShape(f, v, i);   // last: everything above is now in the layer shape
}
// a CALM curve through the points of a side (corner, points, corner): it never goes higher or lower than the points
// next to it (monotone). A gap set to Hill or Valley bows up or down by its own height (s{i}a{j}g{gap} = 1 hill / 2 valley,
// s{i}a{j}h{gap} = how much, cm).
export function curveAt(t: number[], y: number[], x: number) {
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
export const gapType = (v: Values, i: number, j: number, g: number) => (v[`s${i}a${j}g${g}`] === 1 ? 1 : 0);
export const num0 = (x?: number) => typeof x === 'number' && isFinite(x);
export const gapTop = (v: Values, i: number, j: number, g: number, a: number, b: number) => { const ee = v[`s${i}a${j}e${g}`]; return a + (num0(ee) ? Math.min(b - a, Math.max(0, ee!)) : (b - a) / 2); };   // cm from the side's start
export function gapCurve(y0: number, y1: number, s: number, p: number, h: number) {   // s, p: 0..1 along the gap
  const yc = y0 + (y1 - y0) * p + h;
  if (s <= p) { const u = s / (p || 1e-9); return y0 + (yc - y0) * (1 - (1 - u) ** 2); }
  const u = (s - p) / (1 - p || 1e-9); return yc + (y1 - yc) * u ** 2;
}
export function ctrlPts(f: Floor, v: Values, i: number, mids = true): { pts: P[]; d: number[] } | null {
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
export function thicknessFn(f: Floor, v: Values, L: Layer): ((q: P) => number) | null {
  const i = L.i, s = L.surf;
  if (s === 2 && f.shape !== 2) { const O = outlineOf(f, v, i); if (O) return O.pd ? interp({ pts: O.poly, d: O.pd }) : null; }   // OWN SHAPE + OUTLINE: the depths sit on the outline's corners (they move with it)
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
  const cp = ctrlPts(f, v, i); if (!cp) return null;
  return interp(cp);
}
export function interp(cp: { pts: P[]; d: number[] }): (q: P) => number {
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
// ---------- LAYER OUTLINES (18 Dec): each layer can cover only part of the floor ----------
// s{i}oN = number of outline corners (none = the whole floor); s{i}ox{k} / s{i}oy{k} = a corner (cm, floor coordinates);
// per edge k (corner k → k+1): s{i}og{k} = 1 curved, s{i}ob{k} = its bulge (cm, + outwards, − inwards), s{i}oe{k} = where
// its top is (cm from corner k; empty = the middle); UP AND DOWN: s{i}ov{k} = 1 a round hill / valley between the two corners,
// s{i}oh{k} = its height (+ hill, − valley, from the straight line between the two depths), s{i}ot{k} = where its top is (cm from corner k);
// s{i}oc{k} = 1 slope (else a cliff), s{i}os{k} = the slope width (cm). The layer is 0 outside its outline and runs
// down to 0 across a slope band inside the outline. An edge on (or outside) the tank wall needs no slope.
export type Outline = { corners: P[]; poly: P[]; pd: number[] | null; edges: { a: number; b: number; from: number; to: number; slope: number; glass: boolean }[] };
export function outlineOf(f: Floor, v: Values, i: number): Outline | null {
  const n = Math.round(v[`s${i}oN`] ?? 0); if (n < 3) return null;
  const corners: P[] = []; for (let k = 0; k < n; k++) { const x = v[`s${i}ox${k}`], y = v[`s${i}oy${k}`]; if (typeof x !== 'number' || typeof y !== 'number') return null; corners.push([x, y]); }
  let cx = 0, cy = 0; corners.forEach((q) => { cx += q[0] / n; cy += q[1] / n; });
  const od = corners.map((_, k) => v[`s${i}od${k}`]), hasD = od.every((x) => typeof x === 'number' && x >= 0);   // depths at the outline corners (s{i}od{k})
  const poly: P[] = [], pd: number[] = [], edges: Outline['edges'] = [];
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % n], from = poly.length, bulge = v[`s${i}og${k}`] === 1 ? v[`s${i}ob${k}`] ?? 0 : 0, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ee = v[`s${i}oe${k}`], pk = typeof ee === 'number' ? Math.min(0.95, Math.max(0.05, ee / len)) : 0.5;   // where the top of the curve is (0..1)
    const bowAt = (t: number) => (t <= pk ? 1 - (1 - t / pk) ** 2 : 1 - ((t - pk) / (1 - pk)) ** 2);   // level at its top, 0 at both corners
    let nx = b[1] - a[1], ny = -(b[0] - a[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cy) * ny < 0) { nx = -nx; ny = -ny; }   // outwards
    const vh = v[`s${i}ov${k}`] === 1 ? v[`s${i}oh${k}`] ?? 0 : 0, vt = v[`s${i}ot${k}`], vp = typeof vt === 'number' ? Math.min(0.95, Math.max(0.05, vt / len)) : 0.5;   // the up-and-down curve
    const steps = bulge || vh ? 24 : 1;
    for (let q = 0; q < steps; q++) { const t = q / steps, bw = bulge * bowAt(t); poly.push([a[0] + (b[0] - a[0]) * t + nx * bw, a[1] + (b[1] - a[1]) * t + ny * bw]);
      if (hasD) pd.push(Math.max(0, vh ? gapCurve(od[k]!, od[(k + 1) % n]!, t, vp, vh) : od[k]! + (od[(k + 1) % n]! - od[k]!) * t)); }
    const mid: P = [a[0] + (b[0] - a[0]) * pk + nx * bulge * 0.98, a[1] + (b[1] - a[1]) * pk + ny * bulge * 0.98];
    const glass = !inside(mid, f.inner) || f.inner.some((p0, z) => { const p1 = f.inner[(z + 1) % f.inner.length]; return segDist(mid, p0, p1) < 0.6; });
    edges.push({ a: k, b: (k + 1) % n, from, to: from + steps, slope: v[`s${i}oc${k}`] === 1 ? Math.max(0.1, v[`s${i}os${k}`] ?? 3) : 0, glass });
  });
  return { corners, poly, pd: hasD ? pd : null, edges };
}
export const segDist = (q: P, a: P, b: P) => { const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-9, t = Math.min(1, Math.max(0, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / L2)); return Math.hypot(q[0] - a[0] - ex * t, q[1] - a[1] - ey * t); };
export function coverageOf(o: Outline | null): ((q: P) => number) | null {   // 1 = full layer, 0 = none
  if (!o) return null;
  const m = o.poly.length;
  return (q) => {
    if (!inside(q, o.poly)) return 0;
    let c = 1;
    for (const e of o.edges) { if (!e.slope) continue;
      for (let z = e.from; z < e.to; z++) { const d = segDist(q, o.poly[z], o.poly[(z + 1) % m]); if (d < e.slope) { const u = d / e.slope; c = Math.min(c, u * u * (3 - 2 * u)); } } }   // a smooth downhill
    return c;
  };
}
// read / write a layer's outline as corners + one set of side settings per side (corner k → k+1)
export type OSide = { g?: number; b?: number; e?: number; c?: number; s?: number; vv?: number; vh?: number; vt?: number };
export function readOutline(v: Values, i: number): { corners: P[]; sides: OSide[]; depths: (number | undefined)[] } {
  const n = Math.round(v[`s${i}oN`] ?? 0), corners: P[] = [], sides: OSide[] = [], depths: (number | undefined)[] = [];
  for (let k = 0; k < n; k++) { corners.push([v[`s${i}ox${k}`] ?? 0, v[`s${i}oy${k}`] ?? 0]); sides.push({ g: v[`s${i}og${k}`], b: v[`s${i}ob${k}`], e: v[`s${i}oe${k}`], c: v[`s${i}oc${k}`], s: v[`s${i}os${k}`], vv: v[`s${i}ov${k}`], vh: v[`s${i}oh${k}`], vt: v[`s${i}ot${k}`] }); depths.push(v[`s${i}od${k}`]); }
  return { corners, sides, depths };
}
export function setOutline(v: Values, i: number, corners: P[] | null, sides: OSide[] = [], depths: (number | undefined)[] = []) {
  Object.keys(v).forEach((k) => { if (new RegExp(`^s${i}o([xygbecsdvht]\\d+|N)$`).test(k)) delete v[k]; });
  if (!corners) return;   // null = the whole floor again
  v[`s${i}oN`] = corners.length;
  corners.forEach((q, k) => { v[`s${i}ox${k}`] = Math.round(q[0] * 10) / 10; v[`s${i}oy${k}`] = Math.round(q[1] * 10) / 10; const sd = sides[k] ?? {};
    if (sd.g === 1) { v[`s${i}og${k}`] = 1; v[`s${i}ob${k}`] = sd.b ?? 0; if (typeof sd.e === 'number') v[`s${i}oe${k}`] = Math.round(sd.e * 10) / 10; } if (sd.c === 1) { v[`s${i}oc${k}`] = 1; v[`s${i}os${k}`] = sd.s ?? 3; }
    if (sd.vv === 1) { v[`s${i}ov${k}`] = 1; v[`s${i}oh${k}`] = sd.vh ?? 0; if (typeof sd.vt === 'number') v[`s${i}ot${k}`] = Math.round(sd.vt * 10) / 10; }
    if (typeof depths[k] === 'number') v[`s${i}od${k}`] = Math.round(depths[k]! * 10) / 10; });
}
// MATCH: which other layers have a side that faces this side (nearly parallel, close by), and copying that side exactly
const sideOf = (O: { corners: P[] }, k: number) => { const a = O.corners[k], b = O.corners[(k + 1) % O.corners.length]; return { a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; };
export function matchCandidates(f: Floor, v: Values, i: number, k: number): { j: number; kk: number; dist: number }[] {
  const O = readOutline(v, i); if (O.corners.length < 3) return []; const me = sideOf(O, k), out: { j: number; kk: number; dist: number }[] = [];
  const n = Math.max(1, Math.round(v.sN ?? 1));
  for (let j = 0; j < n; j++) { if (j === i) continue; const P2 = readOutline(v, j); if (P2.corners.length < 3) continue;
    let best: { j: number; kk: number; dist: number } | null = null;
    P2.corners.forEach((_, kk) => { const o = sideOf(P2, kk), cos = Math.abs(((me.b[0] - me.a[0]) * (o.b[0] - o.a[0]) + (me.b[1] - me.a[1]) * (o.b[1] - o.a[1])) / ((me.len * o.len) || 1)), dist = Math.hypot(me.mid[0] - o.mid[0], me.mid[1] - o.mid[1]);
      if (cos >= Math.cos(Math.PI / 6) && dist <= 10 && (!best || dist < best.dist)) best = { j, kk, dist }; });
    if (best) out.push(best); }
  return out;
}
const crosses = (pts: P[]) => { const n = pts.length, X = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let x = 0; x < n; x++) for (let y = x + 2; y < n; y++) { if (x === 0 && y === n - 1) continue; const a = pts[x], b = pts[(x + 1) % n], c = pts[y], d = pts[(y + 1) % n];
    if (X(a, b, c) * X(a, b, d) < 0 && X(c, d, a) * X(c, d, b) < 0) return true; } return false; };
export function applyMatch(f: Floor, v: Values, i: number, k: number, j: number, kk: number): string | null {
  const O = readOutline(v, i), P2 = readOutline(v, j), n = O.corners.length, me = sideOf(O, k), o = sideOf(P2, kk);
  const same = Math.hypot(me.a[0] - o.a[0], me.a[1] - o.a[1]) + Math.hypot(me.b[0] - o.b[0], me.b[1] - o.b[1]) <= Math.hypot(me.a[0] - o.b[0], me.a[1] - o.b[1]) + Math.hypot(me.b[0] - o.a[0], me.b[1] - o.a[1]);
  const corners = O.corners.map((q) => [...q] as P); corners[k] = [...(same ? o.a : o.b)] as P; corners[(k + 1) % n] = [...(same ? o.b : o.a)] as P;
  const before = JSON.stringify(v); const theirs = P2.sides[kk], side: OSide = { ...O.sides[k] };
  if (theirs.g === 1) { side.g = 1; side.b = -(theirs.b ?? 0); side.e = typeof theirs.e === 'number' ? (same ? theirs.e : o.len - theirs.e) : undefined; } else { side.g = undefined; side.b = undefined; side.e = undefined; }
  const sides = [...O.sides]; sides[k] = side; setOutline(v, i, corners, sides, O.depths);
  const chk = outlineOf(f, v, i); if (!chk || crosses(chk.poly)) { Object.keys(v).forEach((key) => delete v[key]); Object.assign(v, JSON.parse(before)); return 'That match would make the outline cross itself, so I left it as it was.'; }
  return null;
}
// ∥: a side becomes parallel to the nearest glass (it keeps its middle and its length)
export function makeParallel(f: Floor, v: Values, i: number, k: number) {
  const O = readOutline(v, i), n = O.corners.length, me = sideOf(O, k); let best = Infinity, w: P = [1, 0];
  f.inner.forEach((p0, z) => { const p1 = f.inner[(z + 1) % f.inner.length], d = segDist(me.mid, p0, p1), l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (d < best && l > 1) { best = d; w = [(p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l]; } });
  if ((me.b[0] - me.a[0]) * w[0] + (me.b[1] - me.a[1]) * w[1] < 0) w = [-w[0], -w[1]];
  const pr = (q: P): P => { const t = (q[0] - me.mid[0]) * w[0] + (q[1] - me.mid[1]) * w[1]; return [me.mid[0] + w[0] * t, me.mid[1] + w[1] * t]; };   // each corner slides onto the new line (stays where it was along it)
  const corners = O.corners.map((q) => [...q] as P); corners[k] = pr(me.a); corners[(k + 1) % n] = pr(me.b);
  setOutline(v, i, corners, O.sides, O.depths);
}
// the start of an outline: the tank's own corners for a box-shaped tank, otherwise a rectangle around the floor
export function intoTank(f: Floor, q: P): P {   // a point outside the useful area moves onto the inside of the glass
  if (inside(q, f.inner)) return q; let best: P = q, bd = Infinity;
  f.inner.forEach((a, z) => { const b = f.inner[(z + 1) % f.inner.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.min(1, Math.max(0, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))), c: P = [a[0] + ex * t, a[1] + ey * t], d = Math.hypot(c[0] - q[0], c[1] - q[1]); if (d < bd) { bd = d; best = c; } });
  return best;
}
export function startOutline(f: Floor): P[] {
  if (f.shape === 0 || f.shape === 1 || f.shape === 4) return f.inner.map((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100] as P);   // the inside corners of the glass (only the useful area); 20 Dec: also the corner tank with five sides
  if (f.shape === 5) return f.keys.map((q) => { const c = intoTank(f, q); return [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100] as P; });   // 20 Dec: the bow tank starts from its own corners (the middle of the bow is a corner)
  const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}
export function layerFns(f: Floor, v: Values, Ls: Layer[]): (((q: P) => number) | null)[] {
  const raw = Ls.map((Ly) => thicknessFn(f, v, Ly)), out: (((q: P) => number) | null)[] = [];
  const below = (k: number) => (q: P) => { let z = 0; for (let j = 0; j < k; j++) { const fn = out[j]; if (fn) z += Math.max(0, fn(q)); } return z; };
  Ls.forEach((Ly, k) => {
    const cov = coverageOf(outlineOf(f, v, Ly.i));   // the layer's outline (null = the whole floor)
    const fn = raw[k]; if (!fn || !Ly.smooth) { out.push(fn && cov ? (q) => Math.max(0, fn(q)) * cov(q) : fn); return; }
    // SMOOTH TOP (his rule, 18 Dec): the numbers are the HEIGHT OF THE TOP from the glass. The layer fills everything
    // below that height on top of the layers under it; where a lower layer is higher, it simply shows through.
    const b = below(k), top = fn;
    out.push(cov ? (q) => Math.max(0, top(q) - b(q)) * cov(q) : (q) => Math.max(0, top(q) - b(q)));   // (fn = the top height here)
  });
  return out;
}

// ---------- the calculation ----------
export type Sub = {
  tankOk: boolean; floor: Floor | null; layers: (Layer & { litres?: number; dry?: number; wet?: number; maxTop?: number })[];
  missing: string[]; error?: string; bad: string[]; notes: string[]; litres?: number; dry?: number; wet?: number; waterLeft?: number; swim?: number; water?: number; hw?: number; H?: number; gB?: number;
};
// the highest point of all layers together (above the floor glass), on a quick grid: used while dragging
export function topOf(v: Values, f: Floor): number {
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
  // the top of a curved outline side must sit between its two corners
  for (const L of S.layers) { const O = readOutline(v, L.i), n = O.corners.length;
    for (let k = 0; k < n; k++) for (const [on, at, what] of [['og', 'oe', 'bulge (seen from above)'], ['ov', 'ot', 'hill or valley (seen from the side)']] as const) { const ee = v[`s${L.i}${at}${k}`]; if (v[`s${L.i}${on}${k}`] !== 1 || typeof ee !== 'number') continue;
      const A = O.corners[k], B = O.corners[(k + 1) % n], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (ee > 0 && ee < len) continue;
      S.bad = [`s${L.i}${at}${k}`]; S.error = `Layer ${L.i + 1}: the top of the ${what} on side ${((k) + 1)} → ${(((k + 1) % n) + 1)} must sit between its two points: more than 0 and less than ${num(show('len', len, u))} ${UNITS.len[u]}.`; return S; } }
  // the points along a side must fit on that side
  for (const L of S.layers) { if (f.shape === 2 || L.surf !== 2) continue;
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
  const covs = S.layers.map((Ly) => coverageOf(outlineOf(f, v, Ly.i)));   // where each layer lies
  for (let x = x0 + cell / 2; x < x1; x += cell) for (let y = y0 + cell / 2; y < y1; y += cell) {
    if (!inside([x, y], f.inner)) continue;
    let z = 0; cells++;
    fns.forEach((fn, k) => { const th = Math.max(0, fn!([x, y])); vol[k] += th * cell * cell; z += th; top[k] = Math.max(top[k], z); if (S.layers[k].smooth && th <= 0 && (!covs[k] || covs[k]!([x, y]) > 0.5)) bare[k]++; });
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
    S.bad = Object.keys(v).filter((k2) => new RegExp(`^s${i0}([dfbcw]|p\\d+|a\\d+n\\d+|od\\d+)$`).test(k2));
    S.error = `This is an aquarium, not a flower pot: the substrate would stick out of the tank. All layers together can be at most ${num(show('len', inH, u))} ${UNITS.len[u]} high (the "Height" minus the "Bottom glass").`;
  } else
  if (S.hw !== undefined && maxTop > S.hw) S.error = `The substrate reaches higher than the water. Even plants need their heads above the soil: the substrate can be at most ${num(show('len', S.hw, u))} ${UNITS.len[u]} high.`;
  S.layers.forEach((ly, k) => { if (k && ly.smooth && bare[k] > cells * 0.005) S.notes.push(`! Layer ${k} is higher than the smooth top of layer ${k + 1} in places, so it shows through there.`); });
  S.notes.push('The weights and the water in the gaps are averages for each type, so all results are "about".');
  return S;
}

