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
type Layer = { i: number; type: number; surf: number; kg: number; gaps: number; missing: string[]; lock: boolean; smooth: boolean };
function ctrlPts(f: Floor, v: Values, i: number, mids = true): { pts: P[]; d: number[] } | null {
  const pts: P[] = [], d: number[] = [];
  const n = f.keys.length;
  for (let j = 0; j < n; j++) {
    const dj = v[`s${i}p${j}`]; if (!has0(dj)) return null;
    pts.push(f.keys[j]); d.push(dj!);
    const mj = v[`s${i}m${j}`];
    if (mids && has0(mj)) { const a = f.keys[j], b = f.keys[(j + 1) % n]; pts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); d.push(mj!); }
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
  const m = cp.pts.length, cx = cp.pts.reduce((a, q) => a + q[0], 0) / m, cy = cp.pts.reduce((a, q) => a + q[1], 0) / m, cd = cp.d.reduce((a, x) => a + x, 0) / m;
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
    return { i, type, surf: Math.round(v[`s${i}s`] ?? 0), kg: type === OTHER && ok(v[`s${i}k`]) ? v[`s${i}k`]! : T.kg, gaps: T.gaps, missing: [], lock: v[`s${i}x`] === 1, smooth: i > 0 && v[`s${i}g`] === 1 };   // s{i}g = 1: smooth top (not on layer 1: the glass is flat)   // s{i}x = 1: the layer is locked (keeps its shape)
  });
}
export function subCalc(v: Values, u: Unit = 'm'): Sub {
  const t = tankCalc(v, u), f = floorOf(v);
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
    S.bad = Object.keys(v).filter((k2) => new RegExp(`^s${i0}([dfbcw]|[pm]\\d+)$`).test(k2));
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
  const f = S.floor!, Hh = 230, pad = 40;
  const pts = f.outer, xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const k = Math.min((W - 2 * pad) / (maxx - minx || 1), (Hh - 2 * pad) / (maxy - miny || 1));
  const ox = (W - (maxx - minx) * k) / 2 - minx * k, oy = (Hh - (maxy - miny) * k) / 2 - miny * k;
  const T = (q: P): P => [ox + q[0] * k, oy + q[1] * k];
  const path = (q: P[]) => 'M' + q.map((p) => T(p).map((c) => c.toFixed(1)).join(' ')).join('L') + 'Z';
  const topL = S.layers[S.layers.length - 1];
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
  const fr = T([C[0] + f.dir[0] * ((f.hi - f.lo) / 2 - 12 / k), C[1] + f.dir[1] * ((f.hi - f.lo) / 2 - 12 / k)]);   // "Front" just inside the front glass
  if (f.shape !== 2) out += `<text x="${fr[0]}" y="${fr[1]}" class="ss-front" text-anchor="middle" dominant-baseline="central">Front</text>`;
  // the depths of the chosen layer at its points
  const L = S.layers[sel]; if (L && f.shape !== 2 && L.surf === 2) {
    f.keys.forEach((q, j) => {
      const p = T(q), d = v[`s${L.i}p${j}`];
      out += `<circle cx="${p[0]}" cy="${p[1]}" r="4" class="ss-pt"/><text x="${p[0]}" y="${p[1] - 9}" class="sz-lab" text-anchor="middle">${has0(d) ? `${num(show('len', d!, u))} ${UNITS.len[u]}` : '?'}</text>`;
      const m = v[`s${L.i}m${j}`]; if (!L.smooth && has0(m)) { const b = f.keys[(j + 1) % f.keys.length], mp = T([(q[0] + b[0]) / 2, (q[1] + b[1]) / 2]); out += `<circle cx="${mp[0]}" cy="${mp[1]}" r="3" class="ss-pt"/><text x="${mp[0]}" y="${mp[1] - 8}" class="sz-lab" text-anchor="middle">${num(show('len', m!, u))} ${UNITS.len[u]}</text>`; }
    });
  }
  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="The substrate seen from above"><defs><marker id="ss-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" class="ss-arrhead"/></marker></defs>${out}</svg>`;
}
// the side view: for each step along the view, what touches the glass on that side (solid) and the highest part of
// each layer further back (pale). The scale is the same from every side, so the tank never changes size while turning.
// HANDLES (round dots) show exactly what can be dragged: a slope's back and front, each corner of an own shape,
// the centre / wall of a cylinder; dragging the layer's top line itself moves the whole layer.
type Handle = { layer: number; keys: string[]; label: string; x: number; y: number };
type Edge = { layer: number; keys: string[]; label: string; a: number; b: number };   // between two handles
type Side = { svg: string; scale: number; handles: Handle[]; edges: Edge[]; maxTop: number; limit: number };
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
  for (let kk = S.layers.length - 1; kk >= 0; kk--) out += band(near[kk], kk, S.layers[kk].lock ? 'ss-layer' : 'ss-layer ss-grab', !S.layers[kk].lock);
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
  const at = (q: P, kk: number, keys: string[], label: string) => { if (!fns[kk] || S.layers[kk].lock) return -1; const uu = q[0] * ax[0] + q[1] * ax[1]; handles.push({ layer: kk, keys, label, x: X(uu), y: Y(zAt(q, kk)) }); return handles.length - 1; };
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
      const n = f.keys.length, ring: { h: number; key: string; name: string; q: P }[] = [];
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
        ring.push({ h: !cSeen ? -1 : at(qi, kk, [`s${i}p${j}`], `Layer ${kk + 1}: ${f.names[j].toLowerCase()}`), key: `s${i}p${j}`, name: f.names[j].toLowerCase(), q: qi });
        if (!Ly.smooth && has0(v[`s${i}m${j}`])) { const b = f.keys[(j + 1) % n], mq: P = [ctr[0] + ((q[0] + b[0]) / 2 - ctr[0]) * 0.97, ctr[1] + ((q[1] + b[1]) / 2 - ctr[1]) * 0.97]; ring.push({ h: !(wallSeen[j] || peeks(mq)) ? -1 : at(mq, kk, [`s${i}m${j}`], `Layer ${kk + 1}: middle of ${/^(Side|Bow)/.test(f.walls[j]) ? '' : 'the '}${f.walls[j].toLowerCase().replace(/^side/, 'side')}`), key: `s${i}m${j}`, name: `the point between`, q: mq }); }
      });
      ring.forEach((r, j) => { const r2 = ring[(j + 1) % ring.length];
        // only the edges you can actually see: the wall they run along faces you (not the back walls, not walls seen edge-on)
        const mx = (r.q[0] + r2.q[0]) / 2 - ctr[0], my = (r.q[1] + r2.q[1]) / 2 - ctr[1];
        let nx = r2.q[1] - r.q[1], ny = -(r2.q[0] - r.q[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
        const seen = nx * toward[0] + ny * toward[1] > 0.08;
        if (seen && r.h >= 0 && r2.h >= 0) edges.push({ layer: kk, keys: [r.key, r2.key], label: `Layer ${kk + 1}: the edge from ${r.name} to ${r2.name}`, a: r.h, b: r2.h }); });
    }
  });
  // a GRAB TAB per layer, outside the tank at the height of the layer's middle: the same size however thin the layer is
  const tabs: { kk: number; y: number }[] = [];
  S.layers.forEach((Ly, kk) => { if (!done[kk]) return; const t = near[kk], below = kk ? near[kk - 1] : t.map(() => gB); let sum = 0, c = 0;
    t.forEach((z, b) => { if (z < 0) return; sum += (z + (below[b] < 0 ? gB : below[b])) / 2; c++; }); if (c) tabs.push({ kk, y: Y(sum / c) }); });
  for (let j = 1; j < tabs.length; j++) if (tabs[j - 1].y - tabs[j].y < 21) tabs[j].y = tabs[j - 1].y - 21;   // never on top of each other
  const tx = right + 62;   // clear of the thickness labels
  tabs.forEach(({ kk, y }) => { const Ly = S.layers[kk], lk = Ly.lock;
    out += `<line x1="${right + 48}" y1="${y.toFixed(1)}" x2="${tx - 11}" y2="${y.toFixed(1)}" class="ss-tabline"/>`;
    out += `<g class="ss-tab${lk ? ' ss-tab-locked' : ''}" ${lk ? '' : `data-drag="${kk}" `}style="--lc:${TYPES[Ly.type].colour};--li:${inkOn(TYPES[Ly.type].colour)}"><title>${lk ? `Layer ${kk + 1} is locked` : `Layer ${kk + 1}: drag up or down to move the whole layer`}</title>`
      + `<rect x="${tx - 11}" y="${(y - 9).toFixed(1)}" width="22" height="18" rx="9" ${lk ? '' : `data-drag="${kk}"`}/>`
      + `<text x="${tx}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" ${lk ? '' : `data-drag="${kk}"`}>${kk + 1}</text>`
      + `</g>`;
    // the lock beside the tab: click to lock / unlock this layer (the same as the button on the layer card)
    const lx = tx + 15, ly = y;
    out += `<g class="ss-tlock${lk ? ' ss-tlock-on' : ''}" data-tlock="${Ly.i}" role="button" tabindex="0" aria-label="${lk ? 'Unlock' : 'Lock'} layer ${kk + 1}"><title>Layer ${kk + 1}: click to ${lk ? 'unlock' : 'lock (keeps its shape)'}</title>`
      + `<rect x="${lx - 1}" y="${(ly - 9).toFixed(1)}" width="14" height="18" class="ss-tlock-hit" data-tlock="${Ly.i}"/>`
      + `<path d="M${lx + 1.5} ${(ly - 1).toFixed(1)}h9v7h-9z" class="ss-tlock-body" data-tlock="${Ly.i}"/>`
      + `<path d="M${lx + 3.5} ${(ly - 1).toFixed(1)}v-2.5a2.5 2.5 0 0 1 5 0${lk ? 'v2.5' : 'v-0.5'}" class="ss-tlock-arc" data-tlock="${Ly.i}"/></g>`; });
  edges.forEach((e, ei) => { const A = handles[e.a], B = handles[e.b]; out += `<line x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}" class="ss-edge" data-edge="${ei}"><title>${esc(e.label)}: drag up or down</title></line>`; });
  // a small dot with a bigger invisible grab area around it
  handles.forEach((h, hi) => { out += `<g class="ss-hg"><circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="4.5" class="ss-handle" style="--lc:${TYPES[S.layers[h.layer].type].colour}"/><circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="8" class="ss-hit" data-handle="${hi}"><title>${esc(h.label)}: drag up or down</title></circle></g>`; });
  return { svg: `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="The substrate seen from the side, ${viewName(view)}" class="ss-side">${out}</svg>`, scale: k, handles, edges, maxTop, limit: H };
}
const viewName = (deg: number) => { const d = ((Math.round(deg) % 360) + 360) % 360; return d < 23 || d >= 338 ? 'from the front' : d < 68 ? 'from the front right' : d < 113 ? 'from the right' : d < 158 ? 'from the back right' : d < 203 ? 'from the back' : d < 248 ? 'from the back left' : d < 293 ? 'from the left' : 'from the front left'; };

// ---------- the card ----------
type Ctx = { strip?: string; redraw?: () => void };
let VIEW = 0, SEL = 0;   // the side view's angle and the layer shown in the top view (kept while the card is drawn again)
export function renderSubstrate(box: HTMLElement, st: Store, name: string, onChange: () => void, ctx: Ctx = {}) {
  const v = st.v, u = st.unit, lenU = UNITS.len[u];
  const t = tankCalc(v, u), f = floorOf(v), layers = layersOf(v);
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
    else if (f) { const filled = f.keys.filter((_, j) => has0(v[`s${i}m${j}`])).length;
      depth = `<div class="tl-in ss-corners">${f.keys.map((_, j) => field(`s${i}p${j}`, f.names[j])).join('')}</div>` + (L.smooth ? '' : `<details class="ss-mids"${filled ? ' open' : ''}><summary>Depths between two corners <small>(optional${filled ? `, ${filled} filled in` : ''})</small></summary><div class="tl-in ss-corners">${f.keys.map((_, j) => field(`s${i}m${j}`, f.walls[j], 'len', false)).join('')}</div></details>`); }
    const opts = TYPES.map((T, ti) => `<option value="${ti}" ${ti === L.type ? 'selected' : ''}>${esc(T.name)}${ti === OTHER ? '' : ` (about ${num(T.kg)} kg/L)`}</option>`).join('');
    return `<section class="ss-layer-card${L.lock ? ' ss-locked' : ''}" data-sel="${i}" style="--lc:${TYPES[L.type].colour}">
      <header><b>Layer ${i + 1}</b><span>${i === 0 ? 'on the glass' : 'on layer ' + i}</span>
        <span class="sz-tools"><button type="button" class="sz-ic" data-lup="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move layer ${i + 1} down">↓</button><button type="button" class="sz-ic" data-ldown="${i}" ${i === layers.length - 1 ? 'disabled' : ''} aria-label="Move layer ${i + 1} up">↑</button><button type="button" class="sz-ic ss-lock" data-llock="${i}" aria-pressed="${L.lock}" aria-label="${L.lock ? 'Unlock' : 'Lock'} layer ${i + 1}" title="${L.lock ? 'Locked: keeps its shape. Click to unlock.' : 'Lock this layer (it keeps its shape)'}">${L.lock ? LOCK : OPEN}</button><button type="button" class="sz-ic sz-x" data-ldel="${i}" ${layers.length <= 1 ? 'disabled' : ''} aria-label="Remove layer ${i + 1}">×</button></span></header>
      <div class="tl-in ss-typerow"><div><label for="in-s${i}t">Type<span class="sz-star" aria-hidden="true">*</span></label><select id="in-s${i}t" data-type="${i}">${opts}</select></div>${L.type === OTHER ? field(`s${i}k`, 'Weight per litre (from the bag)', 'num') : ''}</div>
      <div class="ss-surf" role="group" aria-label="Surface of layer ${i + 1}">${surfNames.map((s, si) => `<button type="button" class="sz-mini" data-surf="${i}:${si}" aria-pressed="${si === L.surf}" ${L.lock ? 'disabled' : ''}>${s}</button>`).join('')}</div>
      ${i > 0 ? `<button type="button" class="ss-smooth" role="switch" aria-checked="${L.smooth}" data-smooth="${i}" ${L.lock ? 'disabled' : ''}><span class="ss-sw" aria-hidden="true"></span>Smooth top <small>(straight on top; the bottom follows layer ${i})</small></button>` : ''}
      <div class="${!cyl && L.surf === 2 ? 'ss-depths' : 'tl-in'}">${L.lock ? depth.replace(/<input /g, '<input readonly ') : depth}</div>${L.lock ? `<p class="ss-locknote">Locked: this layer keeps its shape. The layers below can still lift it.</p>` : ''}</section>`;
  }).join('');
  const tankLine = f ? `<p class="ss-tank-line">Your tank: <b>${SHAPES[t.shape]}</b>, water <span data-tw>${fmt('vol', t.water ?? null, u)}</span> <span class="ss-from">(from Tank size)</span> <button type="button" class="sz-mini" data-tankedit>✎ change</button></p>`
    : `<p class="ss-tank-line ss-need">First the tank: fill in its shape and size here (it is shared with Tank size).</p>`;
  box.innerHTML = `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2>
    ${tankLine}<div class="ss-tank" data-tank ${f ? 'hidden' : ''}></div>
    <div class="sz-grid"><div class="sz-left"><div class="ss-layers">${layerHtml}</div>
      <button type="button" class="sz-mini" data-ladd>+ Add a layer</button>
      <p class="sz-legend"><span class="sz-star">*</span> Needed for the result.</p></div>
    <div class="sz-right">${f ? `<figure class="sz-draw"><figcaption>Seen from above</figcaption><div data-top></div></figure>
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
    const kind = inp.dataset.kind as Kind, nn = parseNum(inp.value), bad = inp.value.trim() !== '' && (nn == null || nn < 0);
    inp.toggleAttribute('aria-invalid', bad);
    v[inp.dataset.k!] = nn == null || nn < 0 ? undefined : kind === 'num' ? nn : st.unit === 'i' ? UNITS[kind].from(nn) : nn;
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
  box.querySelectorAll<HTMLButtonElement>('[data-smooth]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.smooth!; if (v[`s${i}g`] === 1) delete v[`s${i}g`]; else v[`s${i}g`] = 1; SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-llock]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.llock!; if (v[`s${i}x`] === 1) delete v[`s${i}x`]; else v[`s${i}x`] = 1; SEL = i; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-ldel]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.ldel!; KEYS(i).forEach((k) => delete v[k]); for (let k = i + 1; k < n; k++) moveLayer(k, k - 1); v.sN = n - 1; SEL = 0; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => { VIEW = +b.dataset.view!; update(); }));

  // the side view: drag the empty part sideways = walk around the tank; a DOT = that depth only; an EDGE between two dots =
  // both its corners; the COLOURED LAYER = the whole layer. Nothing can be dragged above the top edge of the tank.
  const sideBox = box.querySelector<HTMLElement>('[data-side]'), hint = box.querySelector<HTMLElement>('[data-shint]');
  if (sideBox) {
    let mode: 'turn' | 'move' | null = null, x0 = 0, y0 = 0, v0 = 0, keys: string[] = [], start: Values = {}, what = '', room = Infinity, fl: Floor | null = null;
    const say = (t: string) => { if (hint) hint.textContent = t; };
    const idle = 'Drag a dot to change that depth, an edge between two dots to move that edge, or a layer (or its number tab on the right) to move the whole layer.';
    const whole = (d: number) => { const Ly = layersOf(v)[d], i = Ly.i; return Object.keys(v).filter((k2) => new RegExp(`^s${i}([dfbcw]|[pm]\\d+)$`).test(k2) && has0(v[k2])); };
    say(idle);
    sideBox.addEventListener('pointerover', (e) => { if (mode || !side) return; const t = e.target as Element, h = t.getAttribute('data-handle'), ed = t.getAttribute('data-edge'), d = t.getAttribute('data-drag');
      if (h !== null) say(`${side.handles[+h].label}: drag up or down.`); else if (ed !== null) say(`${side.edges[+ed].label}: drag up or down.`); else if (d !== null) say(`Layer ${+d + 1}: drag up or down to move the whole layer.`); else if (t.getAttribute('data-tlock') !== null) say(t.closest('g')?.querySelector('title')?.textContent + '.'); else say(idle); });
    const flipLock = (i: number) => { if (v[`s${i}x`] === 1) delete v[`s${i}x`]; else v[`s${i}x`] = 1; SEL = i; anchor = '[data-side]'; rebuild(); };
    sideBox.addEventListener('keydown', (e) => { const l = (e.target as Element).getAttribute?.('data-tlock'); if (l !== null && l !== undefined && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flipLock(+l); } });
    sideBox.addEventListener('pointerdown', (e) => {
      const tgt = e.target as Element; if (!sideBox.querySelector('svg') || !side) return;
      const lockOf = tgt.getAttribute('data-tlock'); if (lockOf !== null) { e.preventDefault(); flipLock(+lockOf); return; }
      x0 = e.clientX; y0 = e.clientY; v0 = VIEW; sideBox.setPointerCapture(e.pointerId); start = { ...v };
      const h = tgt.getAttribute('data-handle'), ed = tgt.getAttribute('data-edge'), d = tgt.getAttribute('data-drag');
      if (h !== null) { keys = side.handles[+h].keys; what = side.handles[+h].label; mode = 'move'; }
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
      const put = (d: number) => keys.forEach((k2) => { if (has0(start[k2])) v[k2] = Math.max(0, Math.floor((start[k2]! + d) * 10) / 10); });
      put(dz); let atTop = false;
      if (dz > 0 && fl && topOf(v, fl) > room + 1e-6) {
        let lo = 0, hi = dz; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; put(mid); if (topOf(v, fl) > room + 1e-6) hi = mid; else lo = mid; }
        put(lo); atTop = true;
      }
      say(atTop ? `Moving: ${what} (this is the top edge of the tank)` : `Moving: ${what}`);
      box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => { const x = v[inp.dataset.k!]; if (keys.includes(inp.dataset.k!) && typeof x === 'number') inp.value = num(show('len', x, st.unit)); });
      update();
    });
    const end = () => { if (mode === 'move') { save(st); onChange(); } mode = null; sideBox.classList.remove('ss-lift', 'ss-turning'); say(idle); };
    sideBox.addEventListener('pointerup', end); sideBox.addEventListener('pointercancel', end);
  }
  update();
}
