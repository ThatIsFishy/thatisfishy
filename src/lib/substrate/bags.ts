// Substrate BAGS (22 Dec, step 1): add, copy, move, turn, resize, block, stack, empty, lock, snapping.
// All of it lives here; tool-substrate.ts only mounts it. Values: bgN = how many; for bag i: bg{i}n (letter),
// bg{i}x / bg{i}y (centre on the floor, cm), bg{i}l / bg{i}w (size), bg{i}t (thickness), bg{i}z (bottom, from the
// glass), bg{i}a (turn, degrees), bg{i}y2 (type: TYPES index, -1 = empty), bg{i}k (locked).
// No gravity: a bag stays where it is. Bags and the glass block each other (they never go into one another).
import { UNITS, show, num, parseNum, save, type Store, type Values } from '../tools';
import { type P } from '../tool-size';
import { type Floor, TYPES, esc, inside, layersOf, layerFns } from './model';
import { TOPMAP, SIDEMAP } from './draw';

export type Bag = { n: number; x: number; y: number; l: number; w: number; t: number; z: number; a: number; ty: number; lock: boolean; lockH: boolean; lockV: boolean; kh?: boolean; kv?: boolean };
const EPS = 0.02, MIN = 2;
const r3 = (x: number) => Math.round(x * 1000) / 1000;   // tested exactly as it is stored
const LAVA = 2;

export const bagName = (n: number) => (n < 26 ? '' : String.fromCharCode(64 + Math.floor(n / 26))) + String.fromCharCode(65 + (n % 26));
export function readBags(v: Values): Bag[] {
  const c = Math.max(0, Math.round(v.bgN ?? 0));
  return Array.from({ length: c }, (_, i) => ({ n: v[`bg${i}n`] ?? i, x: v[`bg${i}x`] ?? 0, y: v[`bg${i}y`] ?? 0, l: v[`bg${i}l`] ?? 15, w: v[`bg${i}w`] ?? 10,
    t: v[`bg${i}t`] ?? 5, z: v[`bg${i}z`] ?? 0, a: v[`bg${i}a`] ?? 0, ty: v[`bg${i}y2`] ?? LAVA, lock: v[`bg${i}k`] === 1, kh: v[`bg${i}kh`] === 1, kv: v[`bg${i}kv`] === 1,
    lockH: v[`bg${i}k`] === 1 || v[`bg${i}kh`] === 1, lockV: v[`bg${i}k`] === 1 || v[`bg${i}kv`] === 1 }));
}
export function writeBags(v: Values, bags: Bag[]) {
  Object.keys(v).forEach((k) => { if (/^bg(N|\d+[a-z]+2?)$/.test(k)) delete v[k]; });
  if (!bags.length) return;
  v.bgN = bags.length;
  const r = r3;
  bags.forEach((b, i) => Object.assign(v, { [`bg${i}n`]: b.n, [`bg${i}x`]: r(b.x), [`bg${i}y`]: r(b.y), [`bg${i}l`]: r(b.l), [`bg${i}w`]: r(b.w), [`bg${i}t`]: r(b.t), [`bg${i}z`]: r(b.z), [`bg${i}a`]: r(b.a), [`bg${i}y2`]: b.ty, ...(b.lock ? { [`bg${i}k`]: 1 } : {}), ...(b.kh ? { [`bg${i}kh`]: 1 } : {}), ...(b.kv ? { [`bg${i}kv`]: 1 } : {}) }));
}

// ---------- shape ----------
export function bagCorners(b: Bag): P[] {   // back left, back right, front right, front left (before turning)
  const c = Math.cos((b.a * Math.PI) / 180), s = Math.sin((b.a * Math.PI) / 180);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P[]).map(([sx, sy]) => { const dx = (sx * b.l) / 2, dy = (sy * b.w) / 2; return [b.x + dx * c - dy * s, b.y + dx * s + dy * c] as P; });
}
export const floorArea = (f: Floor) => Math.abs(f.inner.reduce((a, q, i) => { const r = f.inner[(i + 1) % f.inner.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
export const maxBags = (f: Floor) => 1 + Math.floor((floorArea(f) + 0.5) / 200);   // his rule: 1, plus 1 for every full 200 cm² of floor
const overlap2 = (A: P[], B: P[]) => [A, B].every((poly) => poly.every((p, i) => {
  const q = poly[(i + 1) % poly.length], nx = q[1] - p[1], ny = p[0] - q[0], len = Math.hypot(nx, ny) || 1;
  const pr = (R: P[]) => R.map((r) => (r[0] * nx + r[1] * ny) / len), a = pr(A), b = pr(B);
  return Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) > EPS;
}));
export const bagsOverlap = (a: Bag, b: Bag) => Math.min(a.z + a.t, b.z + b.t) - Math.max(a.z, b.z) > EPS && overlap2(bagCorners(a), bagCorners(b));
function inGlass(f: Floor, b: Bag): boolean {
  // the same tiny play on every side, whatever the bag's shape: otherwise a bag lying against the glass cannot change its size
  const C = bagCorners({ ...b, l: b.l - 0.12, w: b.w - 0.12 });
  for (let i = 0; i < 4; i++) for (let s = 0; s < 8; s++) {
    const p = C[i], q = C[(i + 1) % 4];
    if (!inside([p[0] + ((q[0] - p[0]) * s) / 8, p[1] + ((q[1] - p[1]) * s) / 8], f.inner)) return false;
  }
  return true;
}
/* what stops this bag here: null = nothing; 'glass', 'top' (above the tank), 'floor', or the number of another bag */
export function blocker(f: Floor, maxH: number, bags: Bag[], i: number, b: Bag): null | 'glass' | 'top' | 'floor' | number {
  if (b.z < 0) return 'floor';
  if (b.z + b.t > maxH + EPS) return 'top';
  if (!inGlass(f, b)) return 'glass';
  const j = bags.findIndex((o, k) => k !== i && bagsOverlap(b, o));
  return j < 0 ? null : j;
}
/* from a to the wanted b in small steps (a fast drag cannot jump over another bag); stops right where it touches */
function walk(a: Bag, want: Bag, test: (x: Bag) => null | string | number, keys: ('x' | 'y' | 'z' | 'a' | 'l' | 'w')[]): [Bag, null | string | number] {
  const bad = test(a); if (bad !== null) { const w = test(want); return w === null ? [want, null] : [a, w]; }   // already in a wrong place (the tank was changed): it may only jump to a free one
  let cur = a, hit: null | string | number = null;
  const size = (k: string) => (k === 'a' ? 1 : 0.25);
  for (let guard = 0; guard < 2000; guard++) {
    const rest = keys.filter((k) => Math.abs(want[k] - cur[k]) > 1e-4);
    if (!rest.length) break;
    const f = Math.min(1, 1 / Math.max(...rest.map((k) => Math.abs(want[k] - cur[k]) / size(k))));
    const step = (ks: typeof keys, part: number) => { const nb = { ...cur }; ks.forEach((k) => (nb[k] = r3(cur[k] + (want[k] - cur[k]) * part))); return nb; };
    let next = step(rest, f); const why = test(next);
    if (why === null) { cur = next; continue; }
    hit = why;
    let lo = 0, hi = f; for (let it = 0; it < 8; it++) { const m = (lo + hi) / 2; if (test(step(rest, m)) === null) lo = m; else hi = m; }
    if (lo > f / 100) cur = step(rest, lo);
    // slide along the other direction, if that one is free
    const free = rest.length > 1 ? rest.find((k) => Math.abs(want[k] - cur[k]) > 0.01 && test(step([k], Math.min(1, size(k) / Math.abs(want[k] - cur[k])))) === null) : undefined;
    if (!free) break;
    cur = step([free], Math.min(1, size(free) / Math.abs(want[free] - cur[free])));
  }
  return [cur, hit];
}
function findSpot(f: Floor, maxH: number, bags: Bag[], b: Bag): Bag | null {
  const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const zs = [0, ...bags.map((o) => o.z + o.t)].sort((p, q) => p - q), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, spots: P[] = [];
  for (let y = y0 + 0.5; y < y1; y += 0.5) for (let x = x0 + 0.5; x < x1; x += 0.5) spots.push([x, y]);
  spots.sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my));   // the middle first, so it can be turned at once
  for (const z of zs) for (const [x, y] of spots) { const c = { ...b, x: r3(x), y: r3(y), z: r3(z) }; if (blocker(f, maxH, bags, -1, c) === null) return c; }
  return null;
}
const nextLetter = (bags: Bag[]) => { let n = 0; while (bags.some((b) => b.n === n)) n++; return n; };

// ---------- the page ----------
let BSEL = -1;   // the chosen bag (-1 = a layer is being worked on)
let FLASH: { i: number; side: boolean; until: number } | null = null;
let MSG = '';
export type BagCtx = { box: HTMLElement; st: Store; f: () => Floor; maxH: () => number; onChange: () => void };
export type BagUI = { draw: () => void; cards: () => void };

export function mountBags(C: BagCtx): BagUI {
  const { box, st } = C, v = st.v;
  const cardBox = box.querySelector<HTMLElement>('[data-bags]')!, addBtn = box.querySelector<HTMLButtonElement>('[data-badd]')!, count = box.querySelector<HTMLElement>('[data-bcount]')!;
  const topBox = box.querySelector<HTMLElement>('[data-top]'), sideBox = box.querySelector<HTMLElement>('[data-side]');
  const thint = box.querySelector<HTMLElement>('[data-thint]'), shint = box.querySelector<HTMLElement>('[data-shint]');
  if (BSEL >= (v.bgN ?? 0)) BSEL = -1;
  const layerHelp = [thint?.textContent ?? '', ''];
  const commit = (bags: Bag[]) => { writeBags(v, bags); save(st); C.onChange(); };
  const L = (x: number) => num(show('len', x, st.unit));
  const unit = () => UNITS.len[st.unit];
  const tag = () => (unit() === 'cm' || unit() === 'in' ? '' : ` (${unit()})`);
  const typeName = (ty: number) => (ty < 0 ? 'empty (a hole)' : TYPES[ty].name.toLowerCase());
  const colour = (ty: number) => (ty < 0 ? '#2f7fb5' : TYPES[ty].colour);
  const lockSvg = (on: boolean) => `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 ${on ? '8 0v4' : '7.8-1.2'}"></path></svg>`;

  function cards() {
    const f = C.f(), bags = readBags(v), max = maxBags(f), had = cardBox.contains(document.activeElement) ? (document.activeElement as HTMLElement).id : '';
    cardBox.innerHTML = bags.map((b, i) => {
      const on = i === BSEL;
      const field = (k: string, label: string, val: number, ro = (k === 'l' || k === 'w' ? b.lockH : b.lockV) ? 'readonly' : '') => `<div><label for="bg-${i}-${k}">${label}${tag()}</label><input id="bg-${i}-${k}" type="text" inputmode="decimal" autocomplete="off" data-bf="${i}:${k}" value="${L(val)}" ${ro}></div>`;
      return `<section class="ss-bag-card${on ? ' ss-bag-on' : ''}" style="--lc:${colour(b.ty)}" data-bcard="${i}">
        <header><button type="button" class="ss-bag-name" data-bsel="${i}" aria-expanded="${on}"><i class="ss-caret" aria-hidden="true">${on ? '▾' : '▸'}</i><b>Bag ${bagName(b.n)}</b> <span>${typeName(b.ty)}</span></button>
        <span class="sz-tools"><button type="button" class="sz-mini" data-bcopy="${i}" ${bags.length >= max ? 'disabled' : ''} title="A new bag with the same values">⧉ Copy</button><button type="button" class="sz-ic ss-lock" data-block="${i}" aria-pressed="${b.lock}" aria-label="${b.lock ? 'Unlock' : 'Lock'} bag ${bagName(b.n)}">${lockSvg(b.lock)}</button><button type="button" class="sz-ic sz-x" data-bdel="${i}" aria-label="Remove bag ${bagName(b.n)}">×</button></span></header>
        ${on ? `<div class="tl-in ss-typerow"><div><label for="bg-${i}-ty">Type</label><select id="bg-${i}-ty" data-bty="${i}">${TYPES.map((t, k) => `<option value="${k}" ${k === b.ty ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="-1" ${b.ty < 0 ? 'selected' : ''}>Empty (a hole)</option></select></div></div>
        <div class="ss-bag-grid">${field('l', 'Length', b.l)}${field('w', 'Width', b.w)}${field('t', 'Thickness', b.t)}${field('z', 'Bottom, from the glass', b.z)}</div>
        ${b.lock ? '<p class="ss-locknote">Locked: this bag keeps its place and shape.</p>' : b.lockH || b.lockV ? `<p class="ss-locknote">${b.lockH && b.lockV ? 'Locked in both drawings.' : b.lockH ? 'Locked in the top view: it cannot be moved, turned or resized.' : 'Locked in the side view: its height stays.'}</p>` : ''}<p class="sz-need" data-bmsg role="alert">${esc(MSG)}</p>` : ''}</section>`;
    }).join('');
    if (had) box.querySelector<HTMLElement>(`#${had}`)?.focus({ preventScroll: true });
    addBtn.disabled = bags.length >= max;
    count.textContent = `${bags.length} of ${max} bags`;
    if (BSEL >= 0 && !layerHelp[1]) layerHelp[1] = shint?.textContent ?? '';
    if (thint) thint.textContent = BSEL >= 0 ? 'Drag a bag to move it, its round dot to turn it, a corner to change its size.' : layerHelp[0];
    if (shint && layerHelp[1]) shint.textContent = BSEL >= 0 ? 'Drag a bag up or down. Bags and the glass stop each other.' : layerHelp[1];
    topBox?.classList.toggle('ss-bagmode', BSEL >= 0); sideBox?.classList.toggle('ss-bagmode', BSEL >= 0);
  }

  const surfaceAt = () => { const f = C.f(), Ls = layersOf(v), fns = layerFns(f, v, Ls); return (q: P) => fns.map((fn) => (fn ? Math.max(0, fn(q)) : 0)); };

  // the bag tabs UNDER each drawing: the letter chooses the bag, the lock beside it locks that view (like the layers)
  const TAB = 44, PER = 8, ROW = 24;
  function tabRows(svg: SVGSVGElement, bags: Bag[], isSide: boolean): string {
    const vb = svg.viewBox.baseVal, base = +(svg.dataset.base ?? (svg.dataset.base = String(vb.height)));
    svg.setAttribute('viewBox', `0 0 ${vb.width} ${base + (bags.length ? Math.ceil(bags.length / PER) * ROW + 4 : 0)}`);
    return bags.map((b, i) => {
      const row = Math.floor(i / PER), inRow = Math.min(PER, bags.length - row * PER), x = vb.width / 2 - (inRow * TAB) / 2 + (i % PER) * TAB + 3, y = base + row * ROW + 13;
      const lk = isSide ? b.lockV : b.lockH, what = isSide ? 'height' : 'place';
      return `<g class="ss-btab${i === BSEL ? ' ss-btab-on' : ''}" style="--lc:${colour(b.ty)}"><g data-btab="${i}" role="button" tabindex="0" aria-pressed="${i === BSEL}" aria-label="Choose bag ${bagName(b.n)}"><rect x="${x}" y="${y - 9}" width="22" height="18" rx="9" data-btab="${i}"/><text x="${x + 11}" y="${y}" text-anchor="middle" dominant-baseline="central" data-btab="${i}">${bagName(b.n)}</text></g>`
        + `<g class="ss-tlock${lk ? ' ss-tlock-on' : ''}${b.lock ? ' ss-tlock-all' : ''}" data-btlock="${i}" role="button" tabindex="0" aria-label="${lk ? 'Unlock' : 'Lock'} the ${what} of bag ${bagName(b.n)}"><title>${b.lock ? `Bag ${bagName(b.n)} is locked on its card (everything)` : `Bag ${bagName(b.n)}: click to ${lk ? 'unlock' : 'lock'} its ${what}`}</title>`
        + `<rect x="${x + 23}" y="${y - 9}" width="15" height="18" class="ss-tlock-hit" data-btlock="${i}"/><path d="M${x + 26} ${y - 1}h9v7h-9z" class="ss-tlock-body" data-btlock="${i}"/><path d="M${x + 28} ${y - 1}v-2.5a2.5 2.5 0 0 1 5 0${lk ? 'v2.5' : 'v-0.5'}" class="ss-tlock-arc" data-btlock="${i}"/></g></g>`;
    }).join('');
  }
  const flip = (i: number, isSide: boolean) => { const bags = readBags(v), b = bags[i]; if (!b || b.lock) return; if (isSide) b.kv = !b.kv; else b.kh = !b.kh; MSG = ''; commit(bags); cards(); draw(); };

  function draw() {
    box.querySelectorAll('.ss-bagsvg').forEach((e) => e.remove());
    const bags = readBags(v);
    box.querySelectorAll<SVGSVGElement>('[data-top] svg, [data-side] svg').forEach((s) => { if (!bags.length && s.dataset.base) tabRows(s, bags, false); });
    if (!bags.length) return;
    const stack = surfaceAt(), NS = 'http://www.w3.org/2000/svg';
    const info = bags.map((b) => { const th = stack([b.x, b.y]); let h = 0, at = -1; th.forEach((t, k) => { if (at < 0 && h + t > b.z + 0.05) at = k; h += t; }); return { surf: h, at }; });
    const order = bags.map((_, i) => i).sort((p, q) => (drag && p === drag.i ? 1 : drag && q === drag.i ? -1 : 0) || bags[p].z + bags[p].t - (bags[q].z + bags[q].t) || (p === BSEL ? 1 : q === BSEL ? -1 : 0));
    const top = topBox?.querySelector('svg');
    if (top && TOPMAP) {
      const T = TOPMAP.T, g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'ss-bagsvg');
      const pts = (b: Bag) => bagCorners(b).map((q) => T(q).map((c) => c.toFixed(1)).join(',')).join(' ');
      let out = '';
      order.forEach((i) => {
        const b = bags[i], on = i === BSEL, covered = b.z + b.t < info[i].surf - 0.05, c = T([b.x, b.y]);
        const Ls = layersOf(v), fill = b.ty >= 0 ? TYPES[b.ty].colour : covered ? 'transparent' : b.z <= 0.05 || info[i].at < 0 ? 'var(--ss-hole)' : TYPES[Ls[info[i].at].type].colour;
        out += `<polygon points="${pts(b)}" class="ss-bag${on ? ' ss-bag-sel' : ''}${covered ? ' ss-bag-covered' : ''}${b.ty < 0 ? ' ss-bag-empty' : ''}${b.lockH ? ' ss-bag-locked' : ''}" fill="${fill}" data-bag="${i}"><title>Bag ${bagName(b.n)}${b.lockH ? ' (locked)' : ': drag to move'}</title></polygon>`
          + `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" class="ss-bag-letter" text-anchor="middle" dominant-baseline="central">${bagName(b.n)}</text>`;
      });
      if (BSEL >= 0 && bags[BSEL]) {
        const b = bags[BSEL], K = bagCorners(b).map(T), c = T([b.x, b.y]);
        // the length and the width once each, on the side that does not lie on another bag
        const others = bags.filter((_, k) => k !== BSEL).map((o) => bagCorners(o).map(T));
        const spot = (k: number): P => { const p = K[k], q = K[(k + 1) % 4], m: P = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = Math.hypot(m[0] - c[0], m[1] - c[1]) || 1; return [m[0] + ((m[0] - c[0]) / d) * (k % 2 ? 15 : 9), m[1] + ((m[1] - c[1]) / d) * 9]; };
        [[2, 0], [1, 3]].forEach((pair) => { const k = pair.find((x) => !others.some((o) => inside(spot(x), o))) ?? pair[0], at = spot(k);
          out += `<text x="${at[0].toFixed(1)}" y="${at[1].toFixed(1)}" class="sz-lab ss-slen ss-bag-len" text-anchor="middle" dominant-baseline="central">${L(k % 2 ? b.w : b.l)} ${unit()}</text>`; });
        if (!b.lockH) {
          const m: P = [(K[0][0] + K[1][0]) / 2, (K[0][1] + K[1][1]) / 2], d = Math.hypot(m[0] - c[0], m[1] - c[1]) || 1, h: P = [m[0] + ((m[0] - c[0]) / d) * 21, m[1] + ((m[1] - c[1]) / d) * 21];
          out += `<line x1="${m[0]}" y1="${m[1]}" x2="${h[0]}" y2="${h[1]}" class="ss-bag-stem"/><circle cx="${h[0]}" cy="${h[1]}" r="4" class="ss-bag-handle"/><circle cx="${h[0]}" cy="${h[1]}" r="11" class="ss-hit" data-brot="${BSEL}"><title>Turn the bag</title></circle>`;
          K.forEach((p, k) => { out += `<rect x="${p[0] - 3.5}" y="${p[1] - 3.5}" width="7" height="7" class="ss-bag-handle"/><circle cx="${p[0]}" cy="${p[1]}" r="9" class="ss-hit" data-bh="${BSEL}:${k}"><title>Drag to change the size</title></circle>`; });
        }
      }
      out += redLines(bags, false, T);
      g.innerHTML = out + tabRows(top, bags, false); top.appendChild(g);
    }
    const sd = sideBox?.querySelector('svg');
    if (sd && SIDEMAP) {
      const { X, Y, ax, toward, gB } = SIDEMAP, g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'ss-bagsvg');
      const near = (b: Bag) => b.x * toward[0] + b.y * toward[1];
      let out = '';
      bags.map((_, i) => i).sort((p, q) => near(bags[p]) - near(bags[q])).forEach((i) => {
        const b = bags[i], us = bagCorners(b).map((q) => q[0] * ax[0] + q[1] * ax[1]), x = X(Math.min(...us)), w = X(Math.max(...us)) - x, y = Y(gB + b.z + b.t), h = Y(gB + b.z) - y, covered = b.z + b.t < info[i].surf - 0.05;
        out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="ss-bag${i === BSEL ? ' ss-bag-sel' : ''}${covered ? ' ss-bag-covered' : ''}${b.ty < 0 ? ' ss-bag-empty' : ''}${b.lockV ? ' ss-bag-locked' : ''}" fill="${b.ty < 0 ? 'var(--ss-hole)' : TYPES[b.ty].colour}" data-bag="${i}"><title>Bag ${bagName(b.n)}${b.lockV ? ' (locked)' : ': drag up or down'}</title></rect>`
          + `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2).toFixed(1)}" class="ss-bag-letter" text-anchor="middle" dominant-baseline="central">${bagName(b.n)}</text>`;
      });
      out += redLines(bags, true, (q) => q);
      g.innerHTML = out + tabRows(sd, bags, true); sd.appendChild(g);
    }
  }

  // ---------- choosing ----------
  const keep = (el: Element | null, fn: () => void) => {   // the page stays put: after a redraw the NEW copy of the box is measured
    const nr = el?.getAttribute('data-bcard'), a = el?.getBoundingClientRect().top; fn();
    const now = nr != null ? box.querySelector(`[data-bcard="${nr}"]`) : el, z = now?.getBoundingClientRect().top;
    if (a !== undefined && z !== undefined && Math.abs(z - a) > 1) window.scrollBy(0, z - a);
  };
  const select = (i: number, anchor: Element | null) => { if (i === BSEL) return; BSEL = i; MSG = ''; keep(anchor, () => { cards(); draw(); }); };

  // ---------- touching: EVERY side that touches the glass or a bag is red for 1 second; parted = gone at once ----------
  let touched = new Set<string>();
  const nameOf = (bags: Bag[], w: string | number) => (w === 'glass' ? 'the glass' : w === 'top' ? 'the top of the tank' : w === 'floor' ? 'the bottom glass' : `Bag ${bagName(bags[w as number].n)}`);
  const segDist = (p: P, a: P, b: P) => { const ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ey * t); };
  const polyDist = (p: P, poly: P[]) => Math.min(...poly.map((a, k) => segDist(p, a, poly[(k + 1) % poly.length])));
  const NEAR = 0.15;
  type Touch = { key: string; with: string | number; line: [P, P] };
  function touching(bags: Bag[], i: number, side: boolean): Touch[] {
    const b = bags[i], out: Touch[] = [], f = C.f();
    if (!b) return out;
    if (side) {
      if (!SIDEMAP) return out;
      const { X, Y, ax, gB } = SIDEMAP, us = bagCorners(b).map((q) => q[0] * ax[0] + q[1] * ax[1]), x0 = X(Math.min(...us)), x1 = X(Math.max(...us));
      const add = (w: string | number, z: number) => out.push({ key: `${z > b.z ? 'top' : 'bottom'}:${w}`, with: w, line: [[x0, Y(gB + z)], [x1, Y(gB + z)]] });
      if (b.z <= 0.05) add('floor', b.z);
      if (b.z + b.t >= C.maxH() - 0.05) add('top', b.z + b.t);
      bags.forEach((o, j) => { if (j === i || !overlap2(bagCorners(b), bagCorners(o))) return;
        if (Math.abs(b.z - (o.z + o.t)) < 0.05) add(j, b.z); else if (Math.abs(o.z - (b.z + b.t)) < 0.05) add(j, b.z + b.t); });
      return out;
    }
    const K = bagCorners(b);
    const against = (w: string | number, poly: P[]) => {
      const sides = [0, 1, 2, 3].filter((k) => { const p = K[k], q = K[(k + 1) % 4];
        for (let t = 0.1; t < 0.91; t += 0.05) if (polyDist([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], poly) < NEAR) return true;
        return poly.some((c) => segDist(c, p, q) < NEAR && Math.hypot(c[0] - p[0], c[1] - p[1]) > 0.4 && Math.hypot(c[0] - q[0], c[1] - q[1]) > 0.4); });
      if (!sides.length) {   // only a corner touches (a turned bag): the side beside that corner which lies closest
        const c = [0, 1, 2, 3].find((k) => polyDist(K[k], poly) < NEAR);
        if (c !== undefined) { const d = (k: number) => polyDist([(K[k][0] + K[(k + 1) % 4][0]) / 2, (K[k][1] + K[(k + 1) % 4][1]) / 2], poly); sides.push(d(c) < d((c + 3) % 4) ? c : (c + 3) % 4); } }
      sides.forEach((k) => out.push({ key: `${k}:${w}`, with: w, line: [K[k], K[(k + 1) % 4]] }));
    };
    against('glass', f.inner);
    bags.forEach((o, j) => { if (j !== i && Math.min(b.z + b.t, o.z + o.t) - Math.max(b.z, o.z) > EPS && !overlap2(K, bagCorners(o))) against(j, bagCorners(o)); });
    return out;
  }
  function feel(bags: Bag[], i: number, why: null | string | number, side: boolean) {
    const now = touching(bags, i, side), fresh = now.some((t) => !touched.has(t.key));
    touched = new Set(now.map((t) => t.key));
    const hint = side ? shint : thint, what = [...new Set([...now.map((t) => t.with), ...(why === null ? [] : [why])])];
    if (hint && what.length && (fresh || why !== null)) hint.textContent = `Bag ${bagName(bags[i].n)} is touching ${what.map((w) => nameOf(bags, w)).join(' and ')}.`;
    if (!fresh) return;
    FLASH = { i, side, until: performance.now() + 1000 };
    setTimeout(() => { if (FLASH && performance.now() >= FLASH.until - 20) { FLASH = null; box.querySelectorAll('.ss-bag-hit').forEach((e) => e.remove()); } }, 1010);
  }
  const redLines = (bags: Bag[], side: boolean, T: (q: P) => P) => (FLASH && FLASH.side === side && performance.now() < FLASH.until
    ? touching(bags, FLASH.i, side).map((t) => { const [p, q] = t.line.map(T); return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" class="ss-bag-hit"/>`; }).join('') : '');

  // ---------- 8: a moved bag may cross other bags; let go inside one = it jumps to the nearest free place ----------
  function settle(bags: Bag[], i: number, start: Bag): [Bag, string] {
    const b = bags[i], f = C.f(), maxH = C.maxH(), test = (x: Bag) => blocker(f, maxH, bags, i, x);
    const under = bags.find((o, j) => j !== i && bagsOverlap(b, o));
    if (!under) return [b, ''];
    const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]), spots: P[] = [];
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.25) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) spots.push([r3(x), r3(y)]);
    spots.sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.y) - Math.hypot(q[0] - b.x, q[1] - b.y));
    const free = (z: number) => { for (const [x, y] of [[b.x, b.y] as P, ...spots]) { const c = { ...b, x, y, z }; if (test(c) === null) return c; } return null; };
    const side = free(b.z);
    if (side) return [walk(side, b, test, ['x', 'y'])[0], `Bag ${bagName(b.n)} moved to the free side.`];
    if (!b.lockV) for (const z of [...new Set(bags.flatMap((o, j) => (j === i ? [] : [r3(o.z + o.t), r3(o.z - b.t)])))].filter((z) => z >= 0).sort((p, q) => Math.abs(p - b.z) - Math.abs(q - b.z))) {
      const c = free(z); if (c) return [c, `No free side: Bag ${bagName(b.n)} went ${z > b.z ? 'on top' : 'underneath'}.`]; }
    return [start, 'There is no free place for it there, so it went back.'];
  }

  // ---------- snapping (the Snapping menu's "Bags" box; the other boxes say what it jumps to) ----------
  const snapping = () => v.zS !== 0 && v.zB !== 0;
  function snapPlace(bags: Bag[], i: number, b: Bag): Bag {
    if (!snapping()) return b;
    const box2 = (x: Bag) => { const K = bagCorners(x); return { x0: Math.min(...K.map((q) => q[0])), x1: Math.max(...K.map((q) => q[0])), y0: Math.min(...K.map((q) => q[1])), y1: Math.max(...K.map((q) => q[1])) }; };
    const m = box2(b), f = C.f(), dx: number[] = [], dy: number[] = [];
    if (v.zG !== 0) { const g = { x0: Math.min(...f.inner.map((q) => q[0])), x1: Math.max(...f.inner.map((q) => q[0])), y0: Math.min(...f.inner.map((q) => q[1])), y1: Math.max(...f.inner.map((q) => q[1])) };
      dx.push(g.x0 - m.x0, g.x1 - m.x1); dy.push(g.y0 - m.y0, g.y1 - m.y1); }
    bags.forEach((o, k) => { if (k === i) return; const n = box2(o);
      if (v.zL !== 0) { dx.push(n.x1 - m.x0, n.x0 - m.x1); dy.push(n.y1 - m.y0, n.y0 - m.y1); }
      if (v.zP !== 0) { dx.push(n.x0 - m.x0, n.x1 - m.x1); dy.push(n.y0 - m.y0, n.y1 - m.y1); } });
    const best = (a: number[]) => a.filter((d) => Math.abs(d) < 1).sort((p, q) => Math.abs(p) - Math.abs(q))[0] ?? 0;
    return { ...b, x: b.x + best(dx), y: b.y + best(dy) };
  }
  function snapTurn(bags: Bag[], i: number, a: number): number {
    if (!snapping()) return a;
    const base = [...(v.zP !== 0 ? [0] : []), ...(v.zR !== 0 ? bags.filter((_, k) => k !== i).map((o) => o.a) : [])];
    for (const r of base) { const near = r + Math.round((a - r) / 90) * 90; if (Math.abs(near - a) < 6) return near; }
    return a;
  }

  // ---------- dragging ----------
  type Drag = { i: number; mode: 'move' | 'turn' | 'size' | 'height'; k: number; start: Bag; p0: P; id: number };
  let drag: Drag | null = null;
  const at = (el: HTMLElement, e: PointerEvent): P => { const s = el.querySelector('svg')!, r = s.getBoundingClientRect(), sc = s.viewBox.baseVal.width / r.width; return [(e.clientX - r.left) * sc, (e.clientY - r.top) * sc]; };
  function down(el: HTMLElement, isSide: boolean, e: PointerEvent) {
    const t = e.target as Element, tl = t.getAttribute('data-btlock'), tb = t.getAttribute('data-btab');
    if (tl !== null || tb !== null) { e.preventDefault(); e.stopImmediatePropagation(); if (tl !== null) flip(+tl, isSide); else select(+tb!, el); return; }
    const hb = t.getAttribute('data-bag'), hr = t.getAttribute('data-brot'), hh = t.getAttribute('data-bh');
    if (hb === null && hr === null && hh === null) { if (BSEL >= 0 && !(isSide && !t.closest('[data-drag],[data-handle],[data-edge],[data-tlock]'))) select(-1, el); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const i = +(hb ?? hr ?? hh!.split(':')[0]), bags = readBags(v), b = bags[i]; if (!b) return;
    select(i, el);
    if (isSide ? b.lockV : b.lockH) { const hint = isSide ? shint : thint; if (hint) hint.textContent = `Bag ${bagName(b.n)} is locked.`; return; }
    const p = at(el, e), p0: P = isSide ? p : TOPMAP!.inv(...p);
    drag = { i, mode: isSide ? 'height' : hr !== null ? 'turn' : hh !== null ? 'size' : 'move', k: hh !== null ? +hh.split(':')[1] : 0, start: b, p0, id: e.pointerId };
    touched = new Set(touching(bags, i, isSide).map((t) => t.key)); el.setPointerCapture(e.pointerId);
  }
  function move(el: HTMLElement, isSide: boolean, e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const f = C.f(), bags = readBags(v), i = drag.i, cur = bags[i], s = drag.start, maxH = C.maxH();
    const test = (x: Bag) => blocker(f, maxH, bags, i, x);
    let res: [Bag, null | string | number];
    if (isSide) {
      if (!SIDEMAP) return;
      let z = Math.round((s.z - (at(el, e)[1] - drag.p0[1]) / SIDEMAP.k) * 2) / 2;
      if (Math.abs(at(el, e)[1] - drag.p0[1]) < 2) z = cur.z;
      res = walk(cur, { ...cur, z }, test, ['z']);
    } else {
      const q = TOPMAP!.inv(...at(el, e));
      if (drag.mode === 'move') {
        const want = { ...cur, x: s.x + q[0] - drag.p0[0], y: s.y + q[1] - drag.p0[1] }, sn = snapPlace(bags, i, want);
        const glass = (x: Bag) => blocker(f, maxH, [], i, x);   // while moving, only the glass stops it
        res = walk(cur, glass(sn) === null ? sn : want, glass, ['x', 'y']);
      } else if (drag.mode === 'turn') {
        let a = snapTurn(bags, i, Math.round((Math.atan2(q[1] - cur.y, q[0] - cur.x) * 180) / Math.PI + 90));
        while (a - cur.a > 180) a -= 360; while (a - cur.a < -180) a += 360;
        res = walk(cur, { ...cur, a }, test, ['a']);
      } else {   // a corner: the opposite corner stays where it is
        const o = bagCorners(s)[(drag.k + 2) % 4], sx = drag.k === 1 || drag.k === 2 ? 1 : -1, sy = drag.k > 1 ? 1 : -1;
        const c = Math.cos((s.a * Math.PI) / 180), sn = Math.sin((s.a * Math.PI) / 180), dx = q[0] - o[0], dy = q[1] - o[1];
        const l = Math.max(MIN, Math.round(sx * (dx * c + dy * sn) * 2) / 2), w = Math.max(MIN, Math.round(sy * (-dx * sn + dy * c) * 2) / 2);
        const make = (nl: number, nw: number): Bag => ({ ...cur, l: r3(nl), w: r3(nw), x: r3(o[0] + ((sx * nl) / 2) * c - ((sy * nw) / 2) * sn), y: r3(o[1] + ((sx * nl) / 2) * sn + ((sy * nw) / 2) * c) });
        let nb = cur, why: null | string | number = test(make(l, w));
        if (why === null) nb = make(l, w);
        else for (const k of ['l', 'w', 'l'] as const) {   // each size goes as far as it can, so the corner keeps following
          const at2 = (val: number) => (k === 'l' ? make(val, nb.w) : make(nb.l, val)), goal = k === 'l' ? l : w;
          if (test(at2(goal)) === null) { nb = at2(goal); continue; }
          let lo = nb[k], hi = goal; for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (test(at2(m)) === null) lo = m; else hi = m; }
          if (test(at2(lo)) === null) nb = at2(lo);
        }
        res = [nb, why];
      }
    }
    const [nb, why] = res;
    bags[i] = nb; writeBags(v, bags);
    feel(bags, i, why, isSide);
    draw();
    cardBox.querySelectorAll<HTMLInputElement>(`[data-bf^="${i}:"]`).forEach((inp) => { inp.value = L(nb[inp.dataset.bf!.split(':')[1] as 'l' | 'w' | 't' | 'z']); });
  }
  const up = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return; e.stopImmediatePropagation();
    const d = drag; drag = null;
    const bags = readBags(v); let note = '';
    if (d.mode === 'move' && bags[d.i]) { const [nb, why] = settle(bags, d.i, d.start); bags[d.i] = nb; writeBags(v, bags); note = why; if (why) { FLASH = null; } }
    save(st); C.onChange(); cards(); draw();
    if (note && thint) thint.textContent = note;
  };
  ([[topBox, false], [sideBox, true]] as [HTMLElement | null, boolean][]).forEach(([el, isSide]) => {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => down(el, isSide, e), true);
    el.addEventListener('pointermove', (e) => move(el, isSide, e), true);
    el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
    el.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target as Element, tl = t.getAttribute('data-btlock'), tb = t.getAttribute('data-btab'); if (tl === null && tb === null) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (tl !== null) flip(+tl, isSide); else select(+tb!, el); }, true);
  });

  // ---------- buttons and boxes ----------
  const change = (i: number, patch: Partial<Bag>, anchor: string) => {
    const f = C.f(), bags = readBags(v), nb = { ...bags[i], ...patch }, was = blocker(f, C.maxH(), bags, i, bags[i]), why = blocker(f, C.maxH(), bags, i, nb);
    if (why !== null && was === null) MSG = `Bag ${bagName(nb.n)} cannot be that way: it would ${why === 'glass' ? 'go into the glass' : why === 'top' ? 'stick out of the tank' : why === 'floor' ? 'go below the bottom glass' : `go into ${nameOf(bags, why)}`}.`;
    else { MSG = ''; bags[i] = nb; commit(bags); }
    keep(box.querySelector(anchor), () => { cards(); draw(); });
  };
  box.querySelector('.sz-grid')!.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-bsel],[data-bcopy],[data-block],[data-bdel],[data-badd]'); if (!t) return;
    const f = C.f(), bags = readBags(v), d = t.dataset;
    if (d.bsel !== undefined) { const i = +d.bsel; if (i === BSEL) { BSEL = -1; keep(t.closest('.sz-left'), () => { cards(); draw(); }); } else select(i, null); return; }
    if (d.block !== undefined) { const i = +d.block; bags[i].lock = !bags[i].lock; MSG = ''; commit(bags); cards(); draw(); return; }
    if (d.bdel !== undefined) { const i = +d.bdel; bags.splice(i, 1); BSEL = BSEL === i ? -1 : BSEL > i ? BSEL - 1 : BSEL; MSG = ''; commit(bags); keep(addBtn, () => { cards(); draw(); }); return; }
    if (bags.length >= maxBags(f)) return;
    const maxH = C.maxH(), n = nextLetter(bags); let nb: Bag | null = null;
    if (d.bcopy !== undefined) {
      const o = bags[+d.bcopy], c = { ...o, n, lock: false }, co = Math.cos((o.a * Math.PI) / 180), sn = Math.sin((o.a * Math.PI) / 180), gl = o.l + 0.1, gw = o.w + 0.1;
      const beside: Bag[] = [[co * gl, sn * gl], [-co * gl, -sn * gl], [-sn * gw, co * gw], [sn * gw, -co * gw]].map(([dx, dy]) => ({ ...c, x: o.x + dx, y: o.y + dy }));
      nb = [...beside, { ...c, z: o.z + o.t }].find((x) => blocker(f, maxH, bags, -1, x) === null) ?? findSpot(f, maxH, bags, c);
    } else {
      const xs = f.inner.map((q) => q[0]), ys = f.inner.map((q) => q[1]);
      const c: Bag = { n, x: 0, y: 0, z: 0, a: 0, ty: LAVA, lock: false, lockH: false, lockV: false, l: Math.min(15, Math.round((Math.max(...xs) - Math.min(...xs)) * 0.45)), w: Math.min(10, Math.round((Math.max(...ys) - Math.min(...ys)) * 0.45)), t: Math.max(1, Math.min(5, Math.floor(maxH))) };
      nb = findSpot(f, maxH, bags, c);
    }
    if (!nb) { count.textContent = 'There is no room for another bag of this size.'; return; }
    bags.push(nb); BSEL = bags.length - 1; MSG = ''; commit(bags);
    keep(d.badd !== undefined ? addBtn : t.closest('[data-bcard]'), () => { cards(); draw(); });
  });
  cardBox.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.bty !== undefined) { const i = +t.dataset.bty; change(i, { ty: +t.value }, `[data-bcard="${i}"]`); return; }
    if (t.dataset.bf === undefined) return;
    const [is, k] = t.dataset.bf.split(':'), i = +is, nn = parseNum(t.value), val = nn == null ? null : Math.round((st.unit === 'i' ? UNITS.len.from(nn) : nn) * 10) / 10;
    if (val === null || val < 0 || (k !== 'z' && val < 1)) { MSG = k === 'z' ? 'Please type 0 or more.' : `Please type at least ${L(1)} ${unit()}.`; cards(); draw(); return; }
    change(i, { [k]: val }, `[data-bcard="${i}"]`);
  });
  // a layer is being worked on: the bags close and keep only their names
  box.querySelector('.ss-layers')?.addEventListener('focusin', () => { if (BSEL >= 0) select(-1, document.activeElement); });
  cards();
  return { draw, cards };
}
