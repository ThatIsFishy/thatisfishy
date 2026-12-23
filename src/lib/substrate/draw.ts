// Substrate: the DRAWINGS (seen from above, seen from the side) and what can be grabbed in them.
import { UNITS, show, num, type Values, type Unit } from '../tools';
import { type P } from '../tool-size';
import { type Layer, type Sub, TYPES, esc, gapTop, gapType, has0, inside, layerFns, sideLen, sidePts, outlineOf, coverageOf, type Outline, thicknessFn, ringNo, readOutline } from './model';

// ---------- drawings ----------
export let TOPMAP: { T: (q: P) => P; k: number; inv: (sx: number, sy: number) => P } | null = null;   // the top view's scale (for dragging there; set by topSvg)
export const W = 360;   // drawing width
export const inkOn = (hex: string) => { const n = parseInt(hex.slice(1), 16), l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return l > 150 ? '#2b2420' : '#fff'; };   // dark text on light colours
export const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
export const OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/></svg>';
// the handles of a layer's outline in the top view: corners (squares A, B…; drag anywhere, double-tap = remove),
// sides (double-tap = a new corner), the dashed top of a curved side (drag in or out), the slope line (drag = width)
function outlineHandles(f: Sub['floor'] & object, v: Values, L: Layer, OL: Outline | null, T: (q: P) => P, k: number, u: Unit) {
  if (!OL) return '';
  const lockH = L.lockH, n = OL.corners.length; let o = '';
  const cx = OL.corners.reduce((a2, q) => a2 + q[0], 0) / n, cy = OL.corners.reduce((a2, q) => a2 + q[1], 0) / n;
  OL.edges.forEach((e2, j) => { const A = OL.corners[e2.a], B = OL.corners[e2.b], TA = T(A), TB = T(B);
    // the grab line follows the side, also when it is curved
    if (!lockH) o += `<path d="M${Array.from({ length: e2.to - e2.from + 1 }, (_, z) => T(OL.poly[(e2.from + z) % OL.poly.length]).map((c) => c.toFixed(1)).join(' ')).join('L')}" class="ss-tedge" fill="none" data-oe="${j}"><title>Side ${((e2.a) + 1)}–${((e2.b) + 1)}: drag to move it, double-tap to add a point</title></path>`;
    let nx = B[1] - A[1], ny = -(B[0] - A[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; if (((A[0] + B[0]) / 2 - cx) * nx + ((A[1] + B[1]) / 2 - cy) * ny < 0) { nx = -nx; ny = -ny; }
    const bul = v[`s${L.i}og${j}`] === 1 ? v[`s${L.i}ob${j}`] ?? 0 : 0, sl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ee = v[`s${L.i}oe${j}`], pk = v[`s${L.i}og${j}`] === 1 && typeof ee === 'number' ? Math.min(0.95, Math.max(0.05, ee / sl)) : 0.5;
    const at2 = (t: number, off: number) => T([A[0] + (B[0] - A[0]) * t + nx * off, A[1] + (B[1] - A[1]) * t + ny * off]);
    /* 20 Dec: the hill icon sits a few px outside the dashed line and the bulge icon a few px inside, on the one line */
    const SN = ((): number[] => { const dx = TB[0] - TA[0], dy = TB[1] - TA[1], l = Math.hypot(dx, dy) || 1; let q = [-dy / l, dx / l]; const C = T([cx, cy]), mx = (TA[0] + TB[0]) / 2, my = (TA[1] + TB[1]) / 2; if ((mx - C[0]) * q[0] + (my - C[1]) * q[1] < 0) q = [-q[0], -q[1]]; return q; })();
    const OFF = 4, offsetS = (p: number[], d: number) => [p[0] + SN[0] * d, p[1] + SN[1] * d];
    if (v[`s${L.i}og${j}`] === 1) { const M = offsetS(at2(pk, bul), -OFF);
      o += `<g class="ss-gapdot"><circle cx="${M[0].toFixed(1)}" cy="${M[1].toFixed(1)}" r="4" class="ss-handle"/></g>` + (lockH ? '' : `<circle cx="${M[0].toFixed(1)}" cy="${M[1].toFixed(1)}" r="8" class="ss-hit" data-ob="${j}"><title>The top of the curve: drag in or out, and along the side</title></circle>`); }
    if (v[`s${L.i}ov${j}`] === 1) { const vt = v[`s${L.i}ot${j}`], vp = typeof vt === 'number' ? Math.min(0.95, Math.max(0.05, vt / sl)) : 0.5, hh = v[`s${L.i}oh${j}`] ?? 0;
      const bowAt2 = (t: number) => (t <= pk ? 1 - (1 - t / pk) ** 2 : 1 - ((t - pk) / (1 - pk)) ** 2), V = offsetS(at2(vp, bul * bowAt2(vp)), OFF), up = hh >= 0 ? -1 : 1;
      o += `<path d="M${(V[0] - 5).toFixed(1)} ${(V[1] - up * 3).toFixed(1)}L${(V[0] + 5).toFixed(1)} ${(V[1] - up * 3).toFixed(1)}L${V[0].toFixed(1)} ${(V[1] + up * 5).toFixed(1)}Z" class="ss-vtop"/>`;
      if (!lockH) o += `<circle cx="${V[0].toFixed(1)}" cy="${V[1].toFixed(1)}" r="8" class="ss-hit ss-thit" data-ovt="${j}"><title>The top of the ${hh > 0 ? 'hill' : hh < 0 ? 'valley' : 'curve'} (${num(show('len', hh, u))} ${UNITS.len[u]}): drag along the side</title></circle>`; }
    if (e2.slope && !lockH) { const S2 = at2(pk, bul - e2.slope);
      o += `<circle cx="${S2[0].toFixed(1)}" cy="${S2[1].toFixed(1)}" r="3.5" class="ss-slopedot"/><circle cx="${S2[0].toFixed(1)}" cy="${S2[1].toFixed(1)}" r="8" class="ss-hit" data-os="${j}"><title>Slope width ${num(show('len', e2.slope, u))} ${UNITS.len[u]}: drag in or out</title></circle>`; }
  });
  OL.corners.forEach((q, j) => { const C = T(q), lab = ((j) + 1);
    o += `<rect x="${(C[0] - 4.5).toFixed(1)}" y="${(C[1] - 4.5).toFixed(1)}" width="9" height="9" rx="1.5" class="ss-ocorner" style="--lc:${TYPES[L.type].colour}"/>`;
    o += `<text x="${(C[0] + (C[0] < T([cx, cy])[0] ? -9 : 9)).toFixed(1)}" y="${(C[1] + (C[1] < T([cx, cy])[1] ? -8 : 10)).toFixed(1)}" class="ss-pnum" text-anchor="middle" dominant-baseline="central">${lab}.</text>`;
    if (!lockH) o += `<circle cx="${C[0].toFixed(1)}" cy="${C[1].toFixed(1)}" r="9" class="ss-hit ss-ohit" data-oc="${j}"><title>Corner ${lab}: drag to move, double-tap to remove</title></circle>`; });
  return o;
}
export function topSvg(S: Sub, v: Values, view: number, sel: number, u: Unit, outEdit = false) {
  const f = S.floor!, Hh = 250, pad = 48;   // room around the tank for the measurements
  const pts = f.outer, xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const room = W - pad - 58;   // the right side keeps a column for the layer tabs
  const k = Math.min((room - pad) / (maxx - minx || 1), (Hh - 2 * pad) / (maxy - miny || 1));
  /* 20 Dec: the drawing is moved right (+26) so the length on the left clears the Left name */
  const ox = pad + (room - pad - (maxx - minx) * k) / 2 - minx * k + 26, oy = (Hh - (maxy - miny) * k) / 2 - miny * k;
  const T = (q: P): P => [ox + q[0] * k, oy + q[1] * k];
  const path = (q: P[]) => 'M' + q.map((p) => T(p).map((c) => c.toFixed(1)).join(' ')).join('L') + 'Z';
  const topL = S.layers[Math.min(sel, S.layers.length - 1)] ?? S.layers[S.layers.length - 1];   // the chosen layer (Layer buttons above the drawing)
  TOPMAP = { T, k, inv: (sx: number, sy: number): P => [(sx - ox) / k, (sy - oy) / k] };
  const OL: Outline | null = topL ? outlineOf(f, v, topL.i) : null;
  // WHAT YOU SEE FROM ABOVE: every small square takes the colour of the layer on top there (blending where a thin
  // slope runs over the layer below); where there is no substrate you see the bottom glass (blue)
  const GLASS = '#a9d6ea', hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const fns = layerFns(f, v, S.layers), cols = S.layers.map((Ly) => hex(TYPES[Ly.type].colour)), gl = hex(GLASS);
  const xs2 = f.inner.map((q) => q[0]), ys2 = f.inner.map((q) => q[1]), X0 = Math.min(...xs2), X1 = Math.max(...xs2), Y0 = Math.min(...ys2), Y1 = Math.max(...ys2), cell = 3.5 / k;
  let floor = '';
  for (let y = Y0; y < Y1; y += cell) { let run = '', runX = 0, runW = 0;
    const flush = () => { if (run) floor += `<rect x="${runX.toFixed(1)}" y="${(oy + y * k).toFixed(1)}" width="${(runW + 0.4).toFixed(1)}" height="${(cell * k + 0.4).toFixed(1)}" fill="${run}"/>`; run = ''; };
    for (let x = X0; x < X1; x += cell) { const c: P = [x + cell / 2, y + cell / 2]; let rgb = gl;
      if (inside(c, f.inner)) { let top = -1, th = 0; fns.forEach((fn, kk) => { const t2 = fn ? Math.max(0, fn(c)) : 0; if (t2 > 0.05) { top = kk; th = t2; } });
        if (top >= 0) { const below = (() => { for (let kk = top - 1; kk >= 0; kk--) { const fn = fns[kk]; if (fn && fn(c) > 0.05) return cols[kk]; } return gl; })(), a = Math.min(1, th / 0.6);
          rgb = cols[top].map((ch, z) => Math.round(ch * a + below[z] * (1 - a))); } }
      const colr = `rgb(${rgb.join(',')})`, sx = ox + x * k;
      if (colr === run) runW = sx + cell * k - runX; else { flush(); run = colr; runX = sx; runW = cell * k; } }
    flush(); }
  let out = `<defs><clipPath id="ss-floorclip"><path d="${path(f.inner)}"/></clipPath></defs><path d="${path(f.outer)}" class="sz-outer"/><g clip-path="url(#ss-floorclip)" shape-rendering="crispEdges">${floor}</g>`;
  if (OL) {   // the chosen layer's own outline: a dashed line, and where its slopes start
    const pp = (q: P[]) => 'M' + q.map((p2) => T(p2).map((c) => c.toFixed(1)).join(' ')).join('L') + 'Z';
    out += `<g clip-path="url(#ss-floorclip)">`;
    // 20 Dec: a cylinder's layer fills exactly to its dashed outline (the cells at the edge do not, so the layer's own shape is painted)
    if (f.shape === 2) out += `<path d="${pp(OL.poly)}" fill="${TYPES[topL!.type].colour}"/>`;
    // the dashed line where each slope starts: the side moved inwards by its slope width (inwards from the outline's own
    // turning direction, so it also works for curved and dented outlines)
    const m2 = OL.poly.length; let A2 = 0; for (let z = 0; z < m2; z++) { const a2 = OL.poly[z], b2 = OL.poly[(z + 1) % m2]; A2 += a2[0] * b2[1] - b2[0] * a2[1]; }
    const inward = (a2: P, b2: P): P => { const dx = b2[0] - a2[0], dy = b2[1] - a2[1], l = Math.hypot(dx, dy) || 1; return A2 > 0 ? [-dy / l, dx / l] : [dy / l, -dx / l]; };
    OL.edges.forEach((e2) => { if (!e2.slope) return; const pts2: P[] = [];
      for (let z = e2.from; z <= e2.to; z++) { const q = OL.poly[z % m2], prev = z > e2.from ? OL.poly[(z - 1) % m2] : null, next = z < e2.to ? OL.poly[(z + 1) % m2] : null;
        const n1 = prev ? inward(prev, q) : null, n2 = next ? inward(q, next) : null; let nx = (n1?.[0] ?? 0) + (n2?.[0] ?? 0), ny = (n1?.[1] ?? 0) + (n2?.[1] ?? 0); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        pts2.push(T([q[0] + nx * e2.slope, q[1] + ny * e2.slope])); }
      out += `<path d="M${pts2.map((P3) => P3[0].toFixed(1) + ' ' + P3[1].toFixed(1)).join('L')}" class="ss-slopeline"/>`; });

    out += `</g><path d="${pp(OL.poly)}" class="ss-outline"/>`;
    // 20 Dec: the length of each side, between its two points (the same length the side box shows), just outside the side
    const RL = readOutline(v, topL!.i).corners, nL = RL.length, cen = RL.reduce((acc, q) => [acc[0] + q[0] / nL, acc[1] + q[1] / nL] as P, [0, 0] as P);
    for (let z = 0; z < nL; z++) { const A3 = RL[z], B3 = RL[(z + 1) % nL], mx3 = (A3[0] + B3[0]) / 2, my3 = (A3[1] + B3[1]) / 2;
      const len3 = Math.hypot(B3[0] - A3[0], B3[1] - A3[1]), P3 = T([mx3, my3]), dxo = mx3 - cen[0], dyo = my3 - cen[1], dl3 = Math.hypot(dxo, dyo) || 1;
      const lx3 = P3[0] + (dxo / dl3) * 14, ly3 = P3[1] + (dyo / dl3) * 14;
      out += `<text x="${lx3.toFixed(1)}" y="${ly3.toFixed(1)}" class="sz-lab ss-slen" text-anchor="middle" dominant-baseline="central">${num(show('len', len3, u))} ${UNITS.len[u]}</text>`; }
  }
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
  // the four sides are named at the EDGE of the drawing, in the direction they face (20 Dec, his idea): the front is the
  // way the view is turned now (Front / Right / Back / Left buttons); the names move with the turn
  if (f.shape !== 2) {
    const cs = T([(minx + maxx) / 2, (miny + maxy) / 2]), fd = f.dir, rd: P = [fd[1], -fd[0]], m = 14;
    const edgeAt = (d: P): P => { let t = Infinity; const lim = (c: number, dv: number, lo: number, hi: number) => { if (Math.abs(dv) < 1e-9) return; t = Math.min(t, dv > 0 ? (hi - c) / dv : (lo - c) / dv); };
      lim(cs[0], d[0], m, W - m); lim(cs[1], d[1], m, Hh - m); return [cs[0] + d[0] * t, cs[1] + d[1] * t]; };
    ([['Front', fd], ['Back', [-fd[0], -fd[1]]], ['Right', rd], ['Left', [-rd[0], -rd[1]]]] as [string, P][]).forEach(([nm, d]) => {
      const e = edgeAt(d), anc = Math.abs(d[0]) > Math.abs(d[1]) ? (d[0] > 0 ? 'end' : 'start') : 'middle';
      out += `<text x="${e[0].toFixed(1)}" y="${e[1].toFixed(1)}" class="ss-front ss-edgename" text-anchor="${anc}" dominant-baseline="central">${nm}</text>`; });
  }
  // the chosen layer: depths at its corners; its points along the sides (drag along the side, double-tap = remove),
  // the gaps between them ("20 | 20"); double-tap a side to add a point there
  const L = S.layers[sel]; if (outEdit && L) out += outlineHandles(f, v, L, OL, T, k, u);
  else if (L && OL && OL.pd) {   // an own-shape layer with an outline: its depths are on the outline's corners
    const m = OL.corners.length, ocx = OL.corners.reduce((a2, q) => a2 + q[0], 0) / m, ocy = OL.corners.reduce((a2, q) => a2 + q[1], 0) / m, C0 = T([ocx, ocy]);
    OL.corners.forEach((q, j) => { const A = T(q), dx = A[0] - C0[0], dy = A[1] - C0[1], dl = Math.hypot(dx, dy) || 1, d = v[`s${L.i}od${j}`];
      out += `<circle cx="${A[0].toFixed(1)}" cy="${A[1].toFixed(1)}" r="3.5" class="ss-pt"/><text x="${(A[0] + dx / dl * 14).toFixed(1)}" y="${(A[1] + dy / dl * 11).toFixed(1)}" class="sz-lab" text-anchor="${dx > 1 ? 'start' : dx < -1 ? 'end' : 'middle'}" dominant-baseline="central">${typeof d === 'number' ? `${num(show('len', d, u))} ${UNITS.len[u]}` : '?'}</text>`
        + `<text x="${(A[0] - dx / dl * 12).toFixed(1)}" y="${(A[1] - dy / dl * 10).toFixed(1)}" class="ss-pnum" text-anchor="middle" dominant-baseline="central">${((j) + 1)}.</text>`; }); }   // its letter inside, its depth outside
  else if (L && f.shape !== 2 && L.surf === 2) {
    const n = f.keys.length, cx = f.keys.reduce((a2, q) => a2 + q[0], 0) / n, cy = f.keys.reduce((a2, q) => a2 + q[1], 0) / n, edit = !L.lockH && !L.smooth;
    let pts = '', labs = ''; const RNt = ringNo(f, v, L.i);   // one numbering around the layer
    f.keys.forEach((q, j) => {
      const b = f.keys[(j + 1) % n], A = T(q), B = T(b), len = sideLen(f, j) || 1;
      let nx = B[1] - A[1], ny = -(B[0] - A[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const mid = T([(q[0] + b[0]) / 2, (q[1] + b[1]) / 2]); if ((mid[0] - T([cx, cy])[0]) * nx + (mid[1] - T([cx, cy])[1]) * ny < 0) { nx = -nx; ny = -ny; }   // outward
      if (edit) out += `<line x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}" class="ss-tedge" data-tedge="${j}"><title>${esc(f.walls[j])}: double-tap to add a point</title></line>`;
      const d = v[`s${L.i}p${j}`];
      pts += `<circle cx="${A[0]}" cy="${A[1]}" r="4" class="ss-pt"/>`;
      { const C0 = T([cx, cy]), ddx = C0[0] - A[0], ddy = C0[1] - A[1], dl = Math.hypot(ddx, ddy) || 1;   // the corner's number, inside
        labs += `<text x="${(A[0] + ddx / dl * 13).toFixed(1)}" y="${(A[1] + ddy / dl * 11).toFixed(1)}" class="ss-pnum" text-anchor="middle" dominant-baseline="central">${RNt.corner[j]}.</text>`; }
      { const C0 = T([cx, cy]), ox2 = A[0] - C0[0], oy2 = A[1] - C0[1], ol = Math.hypot(ox2, oy2) || 1, lx2 = A[0] + (ox2 / ol) * 16, ly2 = A[1] + (oy2 / ol) * 12;   // the corner depth: outside the tank
        labs += `<text x="${lx2.toFixed(1)}" y="${ly2.toFixed(1)}" class="sz-lab" text-anchor="${ox2 > 1 ? 'start' : ox2 < -1 ? 'end' : 'middle'}" dominant-baseline="central">${has0(d) ? `${num(show('len', d!, u))} ${UNITS.len[u]}` : '?'}</text>`; }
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
        if (edit) pts += `<circle cx="${pp[0].toFixed(1)}" cy="${pp[1].toFixed(1)}" r="8" class="ss-hit ss-thit" data-tpt="${j}:${k2}"><title>Point ${RNt.point[j][k2]} (${num(show('len', sp.d[k2], u))} ${UNITS.len[u]} deep): drag along the side, double-tap to remove</title></circle>`;
        labs += `<text x="${(pp[0] + nx * 12).toFixed(1)}" y="${(pp[1] + ny * 12).toFixed(1)}" class="sz-lab ss-pdepth" text-anchor="middle" dominant-baseline="central">${num(show('len', sp.d[k2], u))} ${UNITS.len[u]}</text>`;   // depth: outside
        labs += `<text x="${(pp[0] - nx * 11).toFixed(1)}" y="${(pp[1] - ny * 11).toFixed(1)}" class="ss-pnum" text-anchor="middle" dominant-baseline="central">${RNt.point[j][k2]}.</text>`; });   // its number: inside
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
export let SIDEMAP: { X: (u: number) => number; Y: (z: number) => number; k: number; gB: number; ax: P; toward: P } | null = null;   // the side view's scale (for the bags)
// the side view: for each step along the view, what touches the glass on that side (solid) and the highest part of
// each layer further back (pale). The scale is the same from every side, so the tank never changes size while turning.
// HANDLES (round dots) show exactly what can be dragged: a slope's back and front, each corner of an own shape,
// the centre / wall of a cylinder; dragging the layer's top line itself moves the whole layer.
export type Handle = { layer: number; keys: string[]; label: string; x: number; y: number; pt?: { i: number; j: number; k: number }; oc?: { i: number; k: number }; gap?: { i: number; j: number; g: number } };   // pt: a point along a side (can slide)
export type Edge = { layer: number; keys: string[]; label: string; a: number; b: number; side?: { i: number; j: number }; oside?: { i: number; k: number } };   // between two handles
export type Side = { svg: string; scale: number; handles: Handle[]; edges: Edge[]; maxTop: number; limit: number; ax: P; uOf: (sx: number) => number };
export function sideSvg(S: Sub, v: Values, view: number, u: Unit): Side {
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
  SIDEMAP = { X, Y, k, gB, ax, toward };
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
  // the line on top of each layer: only where that layer really lies (not where it is 0 cm and the layer below shows)
  for (let kk = S.layers.length - 1; kk >= 0; kk--) { let seg: string[] = [];
    const flush = () => { if (seg.length > 1) out += `<path d="M${seg.join('L')}" class="ss-topline"/>`; seg = []; };
    near[kk].forEach((z, b) => { const lo = kk ? near[kk - 1][b] : gB; if (z < 0 || z - (lo < 0 ? gB : lo) < 0.05) { flush(); return; } seg.push(`${X(uMin + ((uMax - uMin) * b) / bins).toFixed(1)} ${Y(z).toFixed(1)}`); });
    flush(); }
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
  const covs = S.layers.map((Ly) => coverageOf(outlineOf(f, v, Ly.i)));
  const raws = S.layers.map((Ly) => thicknessFn(f, v, Ly));   // a layer's own surface, also at the very edge of its outline
  const rawZ = (q: P, kk: number) => { const t = Math.max(0, raws[kk]?.(q) ?? 0); return S.layers[kk].smooth ? Math.max(zAt(q, kk - 1), gB + t) : zAt(q, kk - 1) + t; };
  const at = (q: P, kk: number, keys: string[], label: string, raw = false) => { if (!fns[kk] || S.layers[kk].lockV || (!raw && covs[kk] && covs[kk]!(q) <= 0.02)) return -1; const uu = q[0] * ax[0] + q[1] * ax[1]; handles.push({ layer: kk, keys, label, x: X(uu), y: Y(raw ? rawZ(q, kk) : zAt(q, kk)) }); return handles.length - 1; };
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
    const OLk = Ly.surf === 2 ? outlineOf(f, v, i) : null;
    if (OLk && OLk.pd) {   // OWN SHAPE + OUTLINE: the dots sit on the outline's corners (they move with it)
      const m = OLk.corners.length, oc: P = [OLk.corners.reduce((a2, q) => a2 + q[0], 0) / m, OLk.corners.reduce((a2, q) => a2 + q[1], 0) / m], ring: { h: number; key: string; name: string; q: P }[] = [];
      const faces = OLk.corners.map((q, j) => { const r2 = OLk.corners[(j + 1) % m]; let nx = r2[1] - q[1], ny = -(r2[0] - q[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (((q[0] + r2[0]) / 2 - oc[0]) * nx + ((q[1] + r2[1]) / 2 - oc[1]) * ny < 0) { nx = -nx; ny = -ny; } return nx * toward[0] + ny * toward[1] > 0.08; });
      const front2 = near[0].map((_, b) => Math.max(...near.map((a2) => a2[b])));
      const sticks = (q: P) => { const b = Math.round(((q[0] * ax[0] + q[1] * ax[1] - uMin) / (uMax - uMin || 1)) * bins); const fz = front2[Math.max(0, Math.min(bins, b))]; return fz >= 0 && Y(rawZ(q, kk)) < Y(fz) - 5; };
      OLk.corners.forEach((q, j) => { const d = Math.hypot(q[0] - oc[0], q[1] - oc[1]) || 1, qi: P = [q[0] + (oc[0] - q[0]) * Math.min(0.5, 0.3 / d), q[1] + (oc[1] - q[1]) * Math.min(0.5, 0.3 / d)];
        const nm = `point ${((j) + 1)}`, seen = faces[j] || faces[(j + m - 1) % m] || sticks(qi);
        const h0 = seen ? at(qi, kk, [`s${i}od${j}`], `Layer ${kk + 1}: ${nm}`, true) : -1; if (h0 >= 0) handles[h0].oc = { i, k: j };
        ring.push({ h: h0, key: `s${i}od${j}`, name: nm, q: qi }); });
      ring.forEach((r, j) => { const r2 = ring[(j + 1) % m]; if (faces[j] && r.h >= 0 && r2.h >= 0) edges.push({ layer: kk, keys: [r.key, r2.key], label: `Layer ${kk + 1}: the edge from ${r.name} to ${r2.name}`, a: r.h, b: r2.h, oside: { i, k: j } }); });
      // the top of an up-and-down curve on an outline side (dashed dot): up = hill, down = valley
      OLk.corners.forEach((q, j) => { if (v[`s${i}ov${j}`] !== 1) return; const r2 = OLk.corners[(j + 1) % m], len = Math.hypot(r2[0] - q[0], r2[1] - q[1]) || 1, tt = v[`s${i}ot${j}`], x = typeof tt === 'number' ? Math.min(0.95, Math.max(0.05, tt / len)) : 0.5;
        const g: P = [q[0] + (r2[0] - q[0]) * x, q[1] + (r2[1] - q[1]) * x], d = Math.hypot(g[0] - oc[0], g[1] - oc[1]) || 1, gi: P = [g[0] + (oc[0] - g[0]) * Math.min(0.5, 0.3 / d), g[1] + (oc[1] - g[1]) * Math.min(0.5, 0.3 / d)];
        if (!(faces[j] || sticks(gi))) return;
        const h2 = at(gi, kk, [`s${i}oh${j}`], `Layer ${kk + 1}: side ${((j) + 1)}–${(((j + 1) % m) + 1)}, the top of the curve (up = hill, down = valley)`, true);
        if (h2 >= 0) handles[h2].gap = { i, j: -1 - j, g: 0 }; });
      return;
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
      const RNs = ringNo(f, v, i);
      f.keys.forEach((q, j) => {
        const qi: P = [ctr[0] + (q[0] - ctr[0]) * 0.97, ctr[1] + (q[1] - ctr[1]) * 0.97], cSeen = wallSeen[j] || wallSeen[(j + n - 1) % n] || peeks(qi);
        ring.push({ h: !cSeen ? -1 : at(qi, kk, [`s${i}p${j}`], `Layer ${kk + 1}: point ${RNs.corner[j]} (${f.names[j].toLowerCase()})`), key: `s${i}p${j}`, name: `point ${RNs.corner[j]}`, q: qi, j });
        { const b = f.keys[(j + 1) % n], sp = sidePts(v, i, j), len = sideLen(f, j) || 1;
          sp.at.forEach((pos, kq) => { const x = Math.min(0.999, pos / len), mq: P = [ctr[0] + (q[0] + (b[0] - q[0]) * x - ctr[0]) * 0.97, ctr[1] + (q[1] + (b[1] - q[1]) * x - ctr[1]) * 0.97];
            const key = `s${i}a${j}n${kq}`, h = !(wallSeen[j] || peeks(mq)) ? -1 : at(mq, kk, [key], `Layer ${kk + 1}: point ${RNs.point[j][kq]}`);
            if (h >= 0) handles[h].pt = { i, j, k: kq };
            ring.push({ h, key, name: `point ${RNs.point[j][kq]}`, q: mq, j }); });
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
export const viewName = (deg: number) => { const d = ((Math.round(deg) % 360) + 360) % 360; return d < 23 || d >= 338 ? 'from the front' : d < 68 ? 'from the front right' : d < 113 ? 'from the right' : d < 158 ? 'from the back right' : d < 203 ? 'from the back' : d < 248 ? 'from the back left' : d < 293 ? 'from the left' : 'from the front left'; };

