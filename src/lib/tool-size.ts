// Tools: TANK SIZE (his design, 17 Dec). The real water volume of a tank.
// - First the SHAPE (each with a small drawing): Rectangular, Cube, Cylinder, Corner (quarter circle),
//   Corner (five sides), Bow front, Custom (regular or own sides), I know my volume.
// - "My measurements include the glass" (ticked at the start): side glass and bottom glass come off.
// - Empty space above the water (up to the top edge; his name, 17 Dec). Substrate, rocks and wood are NOT here (a separate tool).
// - ESSENTIAL values missing: no result, a message saying what to fill in. OPTIONAL values missing:
//   calculated anyway, with a small note (his rule). The drawings show the visitor's own numbers.
// Everything is kept in metric in st.v (lengths in cm, glass in mm); the shape and the ticks are numbers too
// (t* keys), so they are saved, downloaded and uploaded like every other value.
import { UNITS, show, num, parseNum, fmt, save, type Store, type Values, type Kind, type Unit } from './tools';

export const SHAPES = ['Rectangular', 'Cube', 'Cylinder', 'Corner (round front)', 'Corner (five sides)', 'Bow front', 'Custom', 'I know my volume'] as const;
const ICONS = [
  '<rect x="4" y="8" width="32" height="18" rx="1"/>',
  '<rect x="9" y="5" width="22" height="22" rx="1"/>',
  '<circle cx="20" cy="16" r="12"/>',
  '<path d="M6 5H30A24 24 0 0 1 6 29Z"/>',
  '<path d="M6 5H32V12L13 29H6Z"/>',
  '<path d="M4 6H36V16Q20 30 4 16Z"/>',
  '<path d="M12 4H28L36 16L28 28H12L4 16Z"/>',
  '<path d="M9 5H29L27 29H11Z"/><path d="M29 9Q34 10 33 16Q32 21 28 21"/><path d="M12 11H17M12 16H19M12 21H17"/>',   // a measuring jug
];
const MAXN = 12;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const ok = (x?: number) => typeof x === 'number' && isFinite(x) && x > 0;
const L = (i: number) => String.fromCharCode(65 + i);   // corner letters A, B, C…

export type P = [number, number];
export type Tank = {
  shape: number; glass: boolean; missing: string[]; error?: string; bad: string[]; notes: string[]; short?: number;
  outer?: P[]; inner?: P[]; box?: number; inside?: number; water?: number; weight?: number;
};

// ---------- geometry ----------
export const area = (p: P[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; };
// the shape moved inward by g on every side (each edge moved in, neighbouring edges intersected)
export function inset(poly: P[], g: number): P[] | null {
  if (!(g > 0)) return poly;
  // drop repeated corners (a zero-length side has no direction)
  let p = poly.filter((q, i) => { const r = poly[(i + 1) % poly.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-9; });
  if (area(p) < 0) p = [...p].reverse();   // counter-clockwise in maths terms: the inside is on the left of every side
  const n = p.length;
  const convex = p.every((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; return (q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]) >= -1e-9; });
  if (convex) {
    // a convex tank (all shapes except some custom ones): the inside is what is left after cutting a strip of
    // glass off along every side. Exact, also for curved fronts where small sides disappear.
    let out: P[] = p;
    for (let i = 0; i < n && out.length; i++) {
      const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len, c = (a[0] + nx * g) * nx + (a[1] + ny * g) * ny;   // keep points with (x, y)·n ≥ c
      const side = (q: P) => q[0] * nx + q[1] * ny - c, next: P[] = [];
      out.forEach((q, j) => {
        const r = out[(j + 1) % out.length], sq = side(q), sr = side(r);
        if (sq >= 0) next.push(q);
        if ((sq >= 0) !== (sr >= 0)) { const t = sq / (sq - sr); next.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); }
      });
      out = next;
    }
    return out.length >= 3 && area(out) > 1e-6 ? out : null;   // nothing left: the glass is thicker than the tank
  }
  // a custom tank with an inward corner: every side moved in, neighbouring sides meet again
  const lines: [P, P][] = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const nx = -dy / len * g, ny = dx / len * g;
    lines.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]);
  }
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const [p1, p2] = lines[(i - 1 + n) % n], [p3, p4] = lines[i];
    const d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
    if (Math.abs(d) < 1e-9) { out.push(p3); continue; }
    const t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / d;
    out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
  }
  // every side must still point the same way as before (otherwise the glass has closed it off)
  const okDir = out.every((q, i) => { const r = out[(i + 1) % n], a = p[i], b = p[(i + 1) % n]; return (r[0] - q[0]) * (b[0] - a[0]) + (r[1] - q[1]) * (b[1] - a[1]) > 0; });
  return okDir && area(out) > 1e-6 ? out : null;
}
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps = 40): P[] =>
  Array.from({ length: steps + 1 }, (_, i) => { const t = a0 + ((a1 - a0) * i) / steps; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as P; });

// a custom tank with its own sides: sides s1…sn (A–B, B–C, …, last–A) and the diagonals from A to C, D, …
// The shape is built triangle by triangle around corner A. null = the numbers cannot make a closed shape.
function fan(sides: number[], diag: number[], len: (x: number) => string): { pts: P[] } | { bad: string; keys: string[] } {
  const n = sides.length, pts: P[] = [[0, 0], [sides[0], 0]];
  for (let i = 1; i <= n - 2; i++) {
    const r0 = i + 1 === n - 1 ? sides[n - 1] : diag[i + 1 - 2];   // A → next corner
    const r1 = sides[i];                                           // this corner → next corner
    const a = pts[0], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (r0 + r1 <= d || r0 + d <= r1 || r1 + d <= r0) {
      // the triangle A, this corner, the next corner does not close: the line from A (or the last side) must lie in this range
      const what = i + 1 < n - 1 ? `"Diagonal A–${L(i + 1)}"` : `"Side ${L(n - 1)}–A"`;
      return { keys: [`s${i + 1}`, i + 1 < n - 1 ? `d${i + 1}` : `s${n}`], bad: `You are not alone: I am confused by all these numbers too. Calm down, here is the problem: with "Side ${L(i)}–${L(i + 1)}" as it is, ${what} must be between ${len(Math.abs(d - r1))} and ${len(d + r1)}, otherwise the shape does not close. Check "Side ${L(i)}–${L(i + 1)}" and ${what}.` };
    }
    const x = (d * d + r0 * r0 - r1 * r1) / (2 * d), h = Math.sqrt(Math.max(0, r0 * r0 - x * x));
    const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d;
    pts.push([a[0] + ux * x - uy * h, a[1] + uy * x + ux * h]);   // always on the same side: the shape goes round
  }
  return { pts };
}

// ---------- the calculation ----------
export function tankCalc(v: Values, u: Unit = 'm'): Tank {
  const r1 = (x: number) => `${num(show('len', x, u))} ${UNITS.len[u]}`;   // a length in the visitor's units, for the messages
  const shape = v.tShape ?? 0, glass = shape !== 7 && v.tGlass !== 0;
  const t: Tank = { shape, glass, missing: [], bad: [], notes: [] };
  const need = (k: string, label: string) => { if (!ok(v[k])) t.missing.push(label); return v[k] ?? 0; };
  if (shape === 7) {
    const vol = need('tVol', 'your volume');
    if (!t.missing.length) { t.water = vol; t.weight = vol; }
    t.notes.push('So you are that confident? I trust you, do not get me wrong, but other tools (for example the substrate tool) may still ask for some measurements of your tank.');
    return t;
  }
  let outer: P[] | undefined;
  let H = 0;
  if (shape === 1) H = need('cS', 'the side');
  if (shape === 0) { const l = need('L', 'length'), w = need('W', 'width'); outer = [[0, 0], [l, 0], [l, w], [0, w]]; }
  if (shape === 1) { const s = v.cS ?? 0; outer = [[0, 0], [s, 0], [s, s], [0, s]]; }
  if (shape === 2) { const d = need('cD', 'diameter'); outer = arc(0, 0, d / 2, d / 2, 0, Math.PI * 2, 72).slice(0, -1); }
  if (shape === 3) { const a = need('kA', 'the first wall side'), b = need('kB', 'the second wall side'); outer = [[0, 0], ...arc(0, 0, a, b, 0, Math.PI / 2, 40)]; }
  if (shape === 4) {
    const a = need('kA', 'the first wall side'), b = need('kB', 'the second wall side'), f = need('kF', 'the front glass');
    if (!t.missing.length) {
      // the two short side panes are taken as the same length s: f² = (a − s)² + (b − s)²
      const disc = (a + b) ** 2 - 2 * (a * a + b * b - f * f), s = disc >= 0 ? ((a + b) - Math.sqrt(disc)) / 2 : -1;
      // with these wall sides the front glass can only be between |a − b| and √(a² + b²) (then the short panes are > 0)
      const fmin = Math.abs(a - b), fmax = Math.sqrt(a * a + b * b);
      if (!(s > 0 && s < Math.min(a, b))) {
        t.bad.push('kF');
        t.error = f >= fmax ? `That is a lot of front glass: it would stick out past the walls. Make the "Front glass" shorter than ${r1(fmax)}.`
          : `Oh, come on… You do not have that much time to mop the floor. The "Front glass" must be longer than ${r1(fmin)} to reach both side panes.`;
      } else { outer = [[0, 0], [a, 0], [a, s], [s, b], [0, b]]; t.short = s; }
    }
  }
  if (shape === 5) {
    const l = need('bL', 'length'), w = need('bW', 'width at the sides'), d = need('bD', 'depth at the middle');
    if (!t.missing.length) {
      if (d <= w) { t.bad.push('bD'); t.error = `That is actually a good idea: a bow bending inward would make you feel like you are inside the aquarium. But not for now, so please make the "Depth at the middle" more than the "Width at the sides" (${r1(w)}).`; }
      else { const h = d - w, R = (h * h + (l / 2) ** 2) / (2 * h), f0 = Math.asin(Math.min(1, l / 2 / R)), cy = d - R;
        outer = [[0, 0], [l, 0], ...Array.from({ length: 41 }, (_, i) => { const f = f0 - (2 * f0 * i) / 40; return [l / 2 + R * Math.sin(f), cy + R * Math.cos(f)] as P; })]; }
    }
  }
  if (shape === 6) {
    const n = Math.min(MAXN, Math.max(3, Math.round(v.tN ?? 5)));
    if (v.tReg !== 0) {
      const s = need('rS', 'the side length');
      if (s > 0) { const R = s / (2 * Math.sin(Math.PI / n)); outer = Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + Math.PI / n + (2 * Math.PI * i) / n; return [R * Math.cos(a), R * Math.sin(a)] as P; }); }
    } else {
      const sides = Array.from({ length: n }, (_, i) => need(`s${i + 1}`, `side ${L(i)}–${L((i + 1) % n)}`));
      const diag = Array.from({ length: n - 3 }, (_, i) => need(`d${i + 2}`, `diagonal A–${L(i + 2)}`));
      if (!t.missing.length) { const r = fan(sides, diag, r1); if ('bad' in r) { t.error = r.bad; t.bad.push(...r.keys); } else outer = r.pts; }
    }
  }
  if (shape !== 1) H = need('H', 'height');
  if (t.missing.length || t.error || !outer) return t;
  // glass and water level (optional: missing = counted as 0, with a note)
  const gS = glass ? (v.gS ?? 0) / 10 : 0, gB = glass ? (v.gB ?? 0) / 10 : 0, lvl = Math.max(0, v.lvl ?? 0);
  if (glass && !ok(v.gS)) t.notes.push('Side glass thickness is missing: the real volume may be a bit smaller.');
  if (glass && !ok(v.gB)) t.notes.push('Bottom glass thickness is missing: the real volume may be a bit smaller.');
  if (typeof v.lvl === 'number' && v.lvl < 0) { t.bad.push('lvl'); t.error = 'Nice try, but the glassless aquarium has not been invented yet. Type 0 if your tank is filled to the very top.'; return t; }   // a small joke (his idea, 17 Dec)
  if (!(typeof v.lvl === 'number' && v.lvl >= 0)) t.notes.push('"Empty space above the water" is missing, so the tank is counted as filled to the top edge: the real water volume may be a bit smaller.');
  const inner = inset(outer, gS), hi = H - gB, hw = hi - lvl;
  if (!inner) {   // the side glass leaves no inside: find the thickest side glass that still fits
    const span = Math.max(...outer.map((q) => q[0])) - Math.min(...outer.map((q) => q[0])) + Math.max(...outer.map((q) => q[1])) - Math.min(...outer.map((q) => q[1]));
    let lo = 0, hi2 = span; for (let k = 0; k < 40; k++) { const m = (lo + hi2) / 2; if (inset(outer, m)) lo = m; else hi2 = m; }
    t.bad.push('gS'); t.error = `Uhh… Fish need some space to swim. The "Side glass" is too thick: it must be thinner than ${num(show('thick', lo * 10, u))} ${UNITS.thick[u]}.`; return t;
  }
  if (hi <= 0) { t.bad.push('gB'); t.error = `This must be a very expensive glass block. Let the fish swim and make the "Bottom glass" thinner than the "Height" (${num(show('thick', H * 10, u))} ${UNITS.thick[u]}).`; return t; }
  if (hw <= 0) { t.bad.push('lvl'); t.error = `This is not how evolution works: fish need water. Add a bit of water: the "Empty space above the water" must be less than ${r1(hi)} (the "Height" minus the "Bottom glass").`; return t; }
  t.outer = outer; t.inner = inner;
  const A0 = Math.abs(area(outer)), A1 = Math.abs(area(inner));
  if (glass) t.box = (A0 * H) / 1000;
  t.inside = (A1 * hi) / 1000; t.water = (A1 * hw) / 1000; t.weight = t.water;   // fresh water: about 1 kg per litre
  return t;
}

// ---------- the drawing (top view), with the visitor's numbers ----------
type Lab = { a: P; b: P; text: string; dash?: boolean };
function drawSvg(pts: P[], inner: P[] | null, labs: Lab[], corners: boolean, caption: string, howto = false) {
  const W = 340, Hh = 230, pad = 58;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const k = Math.min((W - 2 * pad) / (maxx - minx || 1), (Hh - 2 * pad) / (maxy - miny || 1));
  const ox = (W - (maxx - minx) * k) / 2 - minx * k, oy = (Hh - (maxy - miny) * k) / 2 - miny * k;
  const T = (p: P): P => [ox + p[0] * k, oy + p[1] * k];
  const path = (q: P[]) => 'M' + q.map((p) => T(p).map((c) => c.toFixed(1)).join(' ')).join('L') + 'Z';
  const cx = xs.reduce((s, x) => s + x, 0) / xs.length, cy = ys.reduce((s, y) => s + y, 0) / ys.length, C = T([cx, cy]);
  let out = `<path d="${path(pts)}" class="sz-outer"/>`;
  if (inner && inner !== pts) out += `<path d="${path(inner)}" class="sz-inner"/>`;
  labs.forEach((l, li) => {
    const a = T(l.a), b = T(l.b), f = l.dash ? 0.42 + 0.16 * (li % 3) : 0.5, m: P = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    if (l.dash) out += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="sz-diag"/>`;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if ((m[0] - C[0]) * nx + (m[1] - C[1]) * ny < 0) { nx = -nx; ny = -ny; }   // the label goes outside the shape
    const side = !l.dash && Math.abs(nx) > 0.6;   // a steep side: the text starts beside it, not across it
    const off = l.dash ? 0 : side ? 7 : 14, tx = m[0] + nx * off, ty = m[1] + ny * off;
    const anchor = side ? (nx > 0 ? 'start' : 'end') : 'middle';
    out += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="${l.dash ? 'sz-lab sz-lab-d' : 'sz-lab'}" text-anchor="${anchor}" dominant-baseline="central">${esc(l.text)}</text>`;
  });
  if (corners) pts.forEach((p, i) => {
    const q = T(p); let dx = q[0] - C[0], dy = q[1] - C[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    out += `<text x="${(q[0] + dx * 13).toFixed(1)}" y="${(q[1] + dy * 13).toFixed(1)}" class="sz-corner${howto && i === 0 ? ' sz-a' : ''}" text-anchor="middle" dominant-baseline="central">${L(i)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(caption)}">${out}</svg>`;
}

// ---------- the card ----------
type Ctx = { strip?: string; redraw?: () => void };   // redraw: the page draws the whole card again (with its notes)
export function renderSize(box: HTMLElement, st: Store, name: string, onChange: () => void, ctx: Ctx = {}) {
  const v = st.v, u = st.unit;
  const shape = v.tShape ?? 0, glass = shape !== 7 && v.tGlass !== 0, reg = v.tReg !== 0, n = Math.min(MAXN, Math.max(3, Math.round(v.tN ?? 5)));
  const lenU = UNITS.len[u], thU = UNITS.thick[u];
  const val = (k: string, kind: Kind) => (typeof v[k] === 'number' ? num(show(kind, v[k]!, u)) : '');
  const field = (k: string, label: string, kind: Kind, need = true) => `<div><label for="in-${k}">${esc(label)}${UNITS[kind][u] === 'cm' || UNITS[kind][u] === 'in' ? '' : ` (${UNITS[kind][u]})`}${need ? '<span class="sz-star" aria-hidden="true">*</span>' : ''}</label><input id="in-${k}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="${k}" data-kind="${kind}" value="${val(k, kind)}"></div>`;
  const shapes = SHAPES.map((s, i) => `<button type="button" class="sz-shape" data-shape="${i}" aria-pressed="${i === shape}"><svg viewBox="0 0 40 32" aria-hidden="true">${ICONS[i]}</svg><span>${s}</span></button>`).join('');
  let fields = '', extra = '', sideList = '';
  if (shape === 0) fields = field('L', 'Length', 'len') + field('W', 'Width', 'len') + field('H', 'Height', 'len');
  if (shape === 1) fields = field('cS', 'Side', 'len');
  if (shape === 2) fields = field('cD', 'Diameter', 'len') + field('H', 'Height', 'len');
  if (shape === 3) fields = field('kA', 'First wall side', 'len') + field('kB', 'Second wall side', 'len') + field('H', 'Height', 'len');
  if (shape === 4) fields = field('kA', 'First wall side', 'len') + field('kB', 'Second wall side', 'len') + field('kF', 'Front glass', 'len') + field('H', 'Height', 'len');
  if (shape === 5) fields = field('bL', 'Length', 'len') + field('bW', 'Width at the sides', 'len') + field('bD', 'Depth at the middle', 'len') + field('H', 'Height', 'len');
  if (shape === 6) {
    extra = `<label class="sz-tick"><input type="checkbox" data-reg ${reg ? 'checked' : ''}> All sides are the same length</label>`;
    if (reg) fields = `<div><label for="in-tN">Number of sides<span class="sz-star" aria-hidden="true">*</span></label><input id="in-tN" type="text" inputmode="numeric" data-n value="${n}"></div>` + field('rS', 'Side', 'len') + field('H', 'Height', 'len');
    else {
      // each side: its box, then ↑ / ↓ to move it (written in the wrong order) and × to remove it (his request, 17 Dec)
      const nm = (i: number) => `${L(i)}–${L((i + 1) % n)}`;
      const sideBox = (i: number) => `<div class="sz-side"><label for="in-s${i + 1}">Side ${nm(i)}${lenU === 'cm' || lenU === 'in' ? '' : ` (${lenU})`}<span class="sz-star" aria-hidden="true">*</span></label><div class="sz-row"><input id="in-s${i + 1}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="s${i + 1}" data-kind="len" value="${val(`s${i + 1}`, 'len')}"><span class="sz-tools"><button type="button" class="sz-ic" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move side ${nm(i)} up">↑</button><button type="button" class="sz-ic" data-down="${i}" ${i === n - 1 ? 'disabled' : ''} aria-label="Move side ${nm(i)} down">↓</button><button type="button" class="sz-ic sz-x" data-del="${i}" ${n <= 3 ? 'disabled' : ''} aria-label="Remove side ${nm(i)}">×</button></span></div></div>`;
      sideList = `<div class="sz-sidelist">${Array.from({ length: n }, (_, i) => sideBox(i)).join('')}</div>`;
      fields = Array.from({ length: n - 3 }, (_, i) => field(`d${i + 2}`, `Diagonal A–${L(i + 2)}`, 'len')).join('') + field('H', 'Height', 'len');
      extra += `<div class="sz-sides"><button type="button" class="sz-mini" data-add ${n >= MAXN ? 'disabled' : ''}>+ Add a side</button></div>`;
    }
  }
  if (shape === 7) fields = field('tVol', 'Volume of your tank', 'vol');
  const glassBox = shape === 7 ? '' : `<div class="sz-glass"><label class="sz-tick"><input type="checkbox" data-glass ${glass ? 'checked' : ''}> My measurements include the glass</label>
    ${glass ? `<div class="tl-in">${field('gS', 'Side glass', 'thick', false)}${field('gB', 'Bottom glass', 'thick', false)}</div>` : '<p class="sz-hint">Measured inside the glass: nothing is taken off.</p>'}
    <div class="tl-in sz-lvl">${field('lvl', 'Empty space above the water (up to the top edge)', 'len', false)}</div></div>`;
  const howto = shape === 6 && !reg ? `<p class="sz-howtext">How to measure: measure every side, then put the tape on corner <b>A</b> and measure the diagonals to every corner that is not next to it (the dashed lines). A question mark shows what is still missing.</p>` : '';
  box.innerHTML = `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2>
    <p class="sz-q">Which shape is your tank?</p><div class="sz-shapes" role="group" aria-label="Shape of the tank">${shapes}</div>
    <div class="sz-grid"><div class="sz-left">${extra}${sideList}<div class="tl-in">${fields}</div>${shape === 4 ? '<p class="sz-hint sz-assume">The two short side panes are calculated from the other three measurements and taken as the same length. If they are different, choose Custom.<span data-short></span></p>' : ''}${glassBox}<p class="sz-legend"><span class="sz-star">*</span> Needed for the volume.</p></div>
    <div class="sz-right">${shape === 7 ? '' : `<figure class="sz-draw"><figcaption>Your tank, seen from above</figcaption><div data-draw></div><p class="sz-h" data-h></p><p class="sz-key" data-key hidden><span class="sz-dash" aria-hidden="true"></span> The glass thickness</p>${howto}</figure>`}</div></div>
    <div class="tl-out" data-out></div><div class="sz-notes" data-notes></div>
    <p class="sz-remark">This volume is without substrate, rocks and wood: they take up some of the space too.</p>`;

  const update = () => {
    const uu = st.unit, t = tankCalc(v, uu);
    const L1 = (k: string, label: string) => (ok(v[k]) ? `${num(show('len', v[k]!, uu))} ${UNITS.len[uu]}` : label);
    // the drawing: the visitor's own numbers (or the name of the measurement while it is empty)
    const d = box.querySelector<HTMLElement>('[data-draw]');
    if (d) {
      let pts = t.outer, labs: Lab[] = [], corners = false;
      const sh = shape;
      if (!pts) {   // not complete yet: a neutral example of the shape, so the labels still show where each value goes
        const EX: Values[] = [{ L: 10, W: 5, H: 1 }, { cS: 6 }, { cD: 10, H: 1 }, { kA: 10, kB: 10, H: 1 }, { kA: 10, kB: 10, kF: 9.2, H: 1 }, { bL: 10, bW: 5, bD: 7, H: 1 }, { tN: n, tReg: 1, rS: 5, H: 1 }];
        if (sh === 6 && !reg) pts = Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + Math.PI / n + (2 * Math.PI * i) / n; return [Math.cos(a) * (1 + 0.12 * Math.sin(i * 2.1)), Math.sin(a) * (1 + 0.12 * Math.cos(i * 1.7))] as P; });
        pts = pts ?? tankCalc({ ...EX[sh], tShape: sh, tGlass: 0, lvl: 0 }).outer ?? [[0, 0], [10, 0], [10, 5], [0, 5]];
      }
      const p = pts;
      if (sh === 0) labs = [{ a: p[2], b: p[3], text: L1('L', 'Length') }, { a: p[1], b: p[2], text: L1('W', 'Width') }];
      if (sh === 1) labs = [{ a: p[2], b: p[3], text: L1('cS', 'Side') }];
      if (sh === 2) { const xs = p.map((q) => q[0]); labs = [{ a: [Math.min(...xs), 0], b: [Math.max(...xs), 0], text: L1('cD', 'Diameter'), dash: true }]; }
      if (sh === 3 || sh === 4) { labs = [{ a: p[0], b: p[1], text: L1('kA', 'First wall side') }, { a: p[p.length - 1], b: p[0], text: L1('kB', 'Second wall side') }]; if (sh === 4) labs.push({ a: p[2], b: p[3], text: L1('kF', 'Front glass') }); }
      if (sh === 5) { const mid = p[2 + 20]; labs = [{ a: p[0], b: p[1], text: L1('bL', 'Length') }, { a: p[1], b: p[2], text: L1('bW', 'Width at the sides') }, { a: [mid[0], 0], b: mid, text: L1('bD', 'Depth at the middle'), dash: true }]; }
      if (sh === 6) {
        corners = !reg;
        if (reg) labs = [{ a: p[0], b: p[1], text: L1('rS', 'Side') }];
        else { labs = p.map((q, i) => ({ a: q, b: p[(i + 1) % n], text: L1(`s${i + 1}`, `${L(i)}–${L((i + 1) % n)} ?`) })); for (let i = 2; i <= n - 2; i++) labs.push({ a: p[0], b: p[i], text: L1(`d${i}`, `A–${L(i)} ?`), dash: true }); }
      }
      let pp = p, ii = t.inner && t.outer ? t.inner : null;
      if (sh === 6 && !reg && t.outer) {   // turn the visitor's shape so corner A and side A–B sit like in "How to measure"
        const ex = Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + Math.PI / n + (2 * Math.PI * i) / n; return [Math.cos(a), Math.sin(a)] as P; });
        const want = Math.atan2(ex[1][1] - ex[0][1], ex[1][0] - ex[0][0]), flip = Math.sign(area(ex)) !== Math.sign(area(p));
        const fx = (q: P): P => (flip ? [q[0], -q[1]] : q);
        const q0 = fx(p[0]), q1 = fx(p[1]), rot = want - Math.atan2(q1[1] - q0[1], q1[0] - q0[0]), c = Math.cos(rot), si = Math.sin(rot);
        const tr = (q: P): P => { const r = fx(q); return [r[0] * c - r[1] * si, r[0] * si + r[1] * c]; };
        const map = new Map(p.map((q) => [q, tr(q)] as const));
        pp = p.map(tr); ii = ii ? ii.map(tr) : null;
        labs = labs.map((l) => ({ ...l, a: map.get(l.a) ?? tr(l.a), b: map.get(l.b) ?? tr(l.b) }));
      }
      d.innerHTML = drawSvg(pp, ii, labs, corners, `${SHAPES[sh]} tank seen from above`, corners);
      const hEl = box.querySelector<HTMLElement>('[data-h]')!;
      const hk = sh === 1 ? 'cS' : 'H';
      hEl.textContent = `Height: ${ok(v[hk]) ? `${num(show('len', v[hk]!, uu))} ${UNITS.len[uu]}` : '–'}` + (typeof v.lvl === 'number' && v.lvl > 0 ? ` · empty space above the water: ${num(show('len', v.lvl, uu))} ${UNITS.len[uu]}` : '');
    }
    // the dashed inner line: explained when it shows; the boxes to check: light red
    const key = box.querySelector<HTMLElement>('[data-key]'); if (key) key.hidden = !(t.inner && t.outer && t.glass && ok(v.gS));
    const sh5 = box.querySelector<HTMLElement>('[data-short]'); if (sh5) sh5.textContent = t.short ? ` Calculated short side: about ${num(show('len', t.short, uu))} ${UNITS.len[uu]}.` : '';
    box.querySelectorAll<HTMLInputElement>('[data-k]').forEach((i) => i.classList.toggle('sz-bad', t.bad.includes(i.dataset.k!)));
    // results
    const out = box.querySelector<HTMLElement>('[data-out]')!, notes = box.querySelector<HTMLElement>('[data-notes]')!;
    if (t.missing.length) out.innerHTML = `<p class="sz-need">I do not like guessing. Please fill in ${t.missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} to see the volume.</p>`;
    else if (t.error) out.innerHTML = `<p class="sz-need sz-err">${esc(t.error)}</p>`;
    else out.innerHTML = [
      t.box !== undefined ? `<p><span>Box volume (outside)</span><b>${fmt('vol', t.box, uu)}</b></p>` : '',
      t.inside !== undefined ? `<p><span>Inside volume (without the glass)</span><b>${fmt('vol', t.inside, uu)}</b></p>` : '',
      `<p class="sz-main"><span>Water volume</span><b>${fmt('vol', t.water, uu)}</b></p>`,
      `<p><span>Water weight (about)</span><b>${fmt('mass', t.weight, uu)}</b></p>`,
    ].join('');
    notes.innerHTML = t.missing.length || t.error ? '' : t.notes.map((x) => `<p>${esc(x)}</p>`).join('');
  };

  const rebuild = () => { save(st); if (ctx.redraw) ctx.redraw(); else renderSize(box, st, name, onChange, ctx); onChange(); };
  box.querySelectorAll<HTMLButtonElement>('[data-shape]').forEach((b) => b.addEventListener('click', () => { v.tShape = +b.dataset.shape!; rebuild(); box.querySelector<HTMLButtonElement>(`[data-shape="${b.dataset.shape}"]`)?.focus(); }));
  box.querySelector<HTMLInputElement>('[data-glass]')?.addEventListener('change', (e) => { v.tGlass = (e.target as HTMLInputElement).checked ? 1 : 0; rebuild(); });
  box.querySelector<HTMLInputElement>('[data-reg]')?.addEventListener('change', (e) => { v.tReg = (e.target as HTMLInputElement).checked ? 1 : 0; rebuild(); });
  box.querySelector('[data-add]')?.addEventListener('click', () => { v.tN = Math.min(MAXN, n + 1); rebuild(); });
  // moving or removing a side changes where the corners are, so the diagonals from A to the changed corners are emptied
  // (the drawing then shows them with a question mark, to be measured again)
  const clearLines = (from: number) => { for (let k = Math.max(2, from); k <= MAXN; k++) delete v[`d${k}`]; };
  const swap = (i: number, j: number) => { const a = v[`s${i + 1}`], b = v[`s${j + 1}`]; v[`s${i + 1}`] = b; v[`s${j + 1}`] = a; const c = Math.max(i, j); if (c >= 2 && c <= n - 2) delete v[`d${c}`]; rebuild(); };
  box.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.up!; swap(i - 1, i); box.querySelector<HTMLButtonElement>(`[data-up="${i - 1}"]`)?.focus(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-down]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.down!; swap(i, i + 1); box.querySelector<HTMLButtonElement>(`[data-down="${i + 1}"]`)?.focus(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.del!;
    for (let k = i + 1; k < n; k++) v[`s${k}`] = v[`s${k + 1}`];
    delete v[`s${n}`]; clearLines(i); v.tN = Math.max(3, n - 1); rebuild();
  }));
  box.querySelector<HTMLInputElement>('[data-n]')?.addEventListener('change', (e) => { const x = Math.round(parseNum((e.target as HTMLInputElement).value) ?? 5); v.tN = Math.min(MAXN, Math.max(3, x)); rebuild(); });
  box.querySelectorAll<HTMLInputElement>('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
    const kind = inp.dataset.kind as Kind, raw = inp.value.trim();
    // glass in imperial: fractions like 3/8 or 1 1/4 are fine too
    const fr = kind === 'thick' ? raw.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/) : null;
    const nn = fr ? (+(fr[1] ?? 0) + +fr[2] / +fr[3]) : parseNum(raw);
    const neg = inp.dataset.k === 'lvl';   // a minus water level is kept, so the tool can say what is wrong
    const bad = raw !== '' && (nn == null || (nn < 0 && !neg));
    inp.toggleAttribute('aria-invalid', bad);
    v[inp.dataset.k!] = nn == null || (nn < 0 && !neg) ? undefined : st.unit === 'i' ? UNITS[kind].from(nn) : nn;
    if (inp.dataset.k === 'cS') { v.L = v.W = v.H = v.cS; }   // a cube: the other tools see its length, width and height
    save(st); update(); onChange();
  }));
  update();
}
