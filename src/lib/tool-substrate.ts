// Tools: SUBSTRATE (his design, 17–18 Dec). Layers from the bottom glass up; each layer has a type and a surface:
// Flat / Even slope / Own shape (cylinder: Flat / centre / wall). Own shape: a depth at every corner, POINTS ALONG
// THE SIDES (1 per 5 cm of a side; depth + place) and per gap Straight ↔ Curve (one round curve, level at its dashed
// top; height + = hill, − = valley). Smooth top (layer 2 up), three locks (card = all, top view = sideways,
// side view = up and down), tabs per layer in both views. Side view: up / down only; top view: sideways only.
// SHAPING IS FROZEN (his rule, 18 Dec); still to come: layer outlines, holes, bags.
// The code is in three parts: substrate/model.ts (values + calculation), substrate/draw.ts (the drawings) and this
// file (the card: boxes, buttons, dragging). Values: see the comments in substrate/model.ts.
import { UNITS, show, num, parseNum, fmt, save, type Store, type Values, type Kind } from './tools';
import { tankCalc, renderSize, SHAPES, type P } from './tool-size';
import { inside, type Floor, type Layer, OTHER, TYPES, esc, floorOf, gapTop, gapType, has0, layersOf, maxPts, migrate, setSide, sideLen, sidePts, subCalc, thicknessFn, topOf, outlineOf, readOutline, setOutline, startOutline, type OSide, matchCandidates, applyMatch, makeParallel, intoTank, ringNo, maxShapePts, sideWhere, toShape } from './substrate/model';
import { LOCK, OPEN, type Side, W, sideSvg, topSvg, viewName, TOPMAP } from './substrate/draw';
import { mountBags, readBags, type BagUI } from './substrate/bags';
export { TYPES, subCalc, layersOf, maxPts, setSide } from './substrate/model';

// ---------- the card ----------
type Ctx = { strip?: string; redraw?: () => void };
let VIEW = 0, SEL = 0;
let OUTEDIT = false;
const UNTOUCHED = new Map<number, string>();   // layer shapes made only by switching Edit layer shape on (removed again if nothing was changed)   // the top view: shape the chosen layer's outline (instead of its depth points)
const OPENO = new Set<number>();   // open "Layer shape" folds
const OPENF = new Set<number>();
const OPENA = new Set<string>();
// the cliff (a straight drop) and the slope (a ramp) as small icons
const HILL_SW = `<svg class="ss-sw-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><polygon points="3,12 13,12 8,5" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="2 1.5"/></svg>`;
const BULGE_SW = `<svg class="ss-sw-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="4" fill="var(--surface)" stroke="var(--water)" stroke-width="2" stroke-dasharray="2 1.5"/></svg>`;
const CLIFF_ICON = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><title>Cliff: the edge drops straight down</title><path d="M2 13h6V3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const SLOPE_ICON = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><title>Slope: the edge runs down gently</title><path d="M2 13L13 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M2 13h11" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".45"/></svg>`;
const TOPO = new Map<string, boolean>();   // Topography folds: open or closed as he left them (default: open when a switch is on)
let preDrag = '';   // the values before a drag: the card is rebuilt only when something moved
const FOLDL = new Set<number>();   // layer boxes folded to their title row
const SHUTF = new Set<number>();   // Side points lists closed by hand (an Own shape list starts open)
let DELASK = '';   // the point waiting for "Delete point N? Yes / No"   // the side rows that are open ("layer:t|o:side")   // the layers whose "Points along the sides" fold is open (kept while the card is drawn again)   // the side view's angle and the layer shown in the top view (kept while the card is drawn again)
export function renderSubstrate(box: HTMLElement, st: Store, name: string, onChange: () => void, ctx: Ctx = {}) {
  const v = st.v, u = st.unit, lenU = UNITS.len[u];
  /* 20 Dec: cm and in are the standard, so a box title shows its unit only for another unit (e.g. mm); the unit is written once in the help text */
  const unitTag = (x: string) => (x === 'cm' || x === 'in' ? '' : ` (${x})`);
  const t = tankCalc(v, u), f = floorOf(v); if (f) { const was = JSON.stringify(v); migrate(v, f); if (JSON.stringify(v) !== was) save(st); }   // keep the converted values
  const layers = layersOf(v);
  const val = (k: string) => (typeof v[k] === 'number' ? num(show('len', v[k]!, u)) : '');
  const field = (k: string, label: string, kind: Kind = 'len', star = true) => `<div><label for="in-${k}">${esc(label)}${unitTag(kind === 'num' ? 'kg/L' : UNITS[kind][u])}${star ? '<span class="sz-star" aria-hidden="true">*</span>' : ''}</label><input id="in-${k}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="${k}" data-kind="${kind}" value="${kind === 'num' ? (typeof v[k] === 'number' ? num(v[k]!) : '') : val(k)}"></div>`;
  const cyl = f?.shape === 2;
  const EDIT = () => OUTEDIT || (!!f && !cyl);   // 20 Dec: shaping in the top view is always on (a cylinder still starts its layer shape with the switch)
  const surfNames = cyl ? ['Flat', 'Highest in the centre', 'Highest at the wall'] : ['Flat', 'Even slope', 'Own shape'];
  // WHERE THE LAYER LIES: its outline in the top view (the whole floor until it is shaped); per side Cliff ↔ Slope (+ width)
  // and Straight ↔ Curve (+ bulge); sides on the glass need no slope
  const CEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h7M14 12h7M7 8l-4 4 4 4M17 8l4 4-4 4M12 5v14"/></svg>';   // the ↔ back-to-the-middle icon
  // a shape corner that sits on a corner of the tank keeps that corner's name ("1 · back left")
  const cornerName = (q: P) => { if (!f) return ''; const z = f.inner.findIndex((c) => Math.hypot(c[0] - q[0], c[1] - q[1]) < 0.3); return z >= 0 && f.inner.length === f.keys.length ? ` · ${f.names[z].toLowerCase()}` : ''; };
  const shapeCorners = (L: typeof layers[number], OL: NonNullable<ReturnType<typeof outlineOf>>) => { const i = L.i; return `<div class="ss-ocgrid">` + OL.corners.map((_, k) => `<div class="ss-occell">${L.surf === 2 && !cyl ? field(`s${i}od${k}`, `${((k) + 1)}${cornerName(OL.corners[k])}${L.smooth ? ', top' : ''}`) : `<b class="ss-pn">${((k) + 1)}</b>`}<button type="button" class="sz-ic ss-mid" data-ocmid="${i}:${k}" title="Back to the middle (between its two neighbours)" aria-label="Move corner ${((k) + 1)} back to the middle" ${L.lockH ? 'disabled' : ''}>${CEN}</button></div>`).join('') + `</div>`; };
  const outlineFold = (L: typeof layers[number], inside = false) => {
    if (!f) return ''; const i = L.i, OL = outlineOf(f, v, i), sw = (k: string, on: boolean, a: string, b: string, lab: string) => `<button type="button" class="ss-smooth ss-sc" role="switch" aria-checked="${on}" ${k} ${L.lockH ? 'disabled' : ''} aria-label="${lab}"><span class="ss-sl">${a}</span><span class="ss-sw" aria-hidden="true"></span><span class="ss-sl">${b}</span></button>`;
    const body = !OL ? `<p class="ss-gaphelp">This layer covers the whole floor.</p><button type="button" class="sz-mini" data-ostart="${i}" ${L.lockH ? 'disabled' : ''}>Edit layer shape</button>`
      : (L.surf === 2 && !cyl ? '' : `<p class="ss-gaptitle">Corners</p>` + `<div class="ss-ocgrid">` + OL.corners.map((_, k) => `<div class="ss-occell">${L.surf === 2 && !cyl ? field(`s${i}od${k}`, `${((k) + 1)}${cornerName(OL.corners[k])}${L.smooth ? ', top' : ''}`) : `<b class="ss-pn">${((k) + 1)}</b>`}<button type="button" class="sz-ic ss-mid" data-ocmid="${i}:${k}" title="Back to the middle (between its two neighbours)" aria-label="Move corner ${((k) + 1)} back to the middle" ${L.lockH ? 'disabled' : ''}>${CEN}</button></div>`).join('') + `</div>`)   // own shape: the corner boxes are the layer's main boxes
        + `<p class="ss-gaphelp">Tap a side to open it. Bulge (seen from above): + outwards, − inwards. Height (seen from the side): + hill, − valley.</p>`
        + OL.edges.map((e2, k) => { const A = ((e2.a) + 1), B = ((e2.b) + 1), slope = v[`s${i}oc${k}`] === 1, curve = v[`s${i}og${k}`] === 1, vcur = v[`s${i}ov${k}`] === 1, cands = e2.glass ? [] : matchCandidates(f, v, i, k), key = `${i}:o:${k}`;
          const hh = v[`s${i}oh${k}`] ?? 0, sum = [e2.glass ? 'on the glass' : slope ? `slope ${num(show('len', v[`s${i}os${k}`] ?? 3, u))} ${lenU}` : 'cliff', curve ? `bulge ${num(show('len', v[`s${i}ob${k}`] ?? 0, u))}` : '', vcur ? (hh > 0 ? `hill ${num(show('len', hh, u))}` : hh < 0 ? `valley ${num(show('len', -hh, u))}` : 'curve') : ''].filter(Boolean).join(' · ');
          const mid = (attr: string, what: string) => `<button type="button" class="sz-ic ss-mid" ${attr} title="${what} back to the middle" aria-label="${what} back to the middle" ${L.lockH ? 'disabled' : ''}>${CEN}</button>`;
          return `<details class="ss-acc" data-acc="${key}"${OPENA.has(key) ? ' open' : ''}><summary><b>Side ${A} → ${B}</b><small>${sum}</small></summary><div class="ss-accbody">
          ${e2.glass ? '' : `<div class="ss-grow${slope ? ' ss-grow-o' : ''}"><span class="ss-gname">Edge</span>${sw(`data-oslope="${i}:${k}"`, slope, 'Cliff', 'Slope', `Slope on side ${A}–${B}`)}${slope ? field(`s${i}os${k}`, 'Slope width') : ''}</div>`}
          <div class="ss-grow${curve ? ' ss-grow-o3' : ''}"><span class="ss-gname">From above</span>${sw(`data-ocurve="${i}:${k}"`, curve, 'Straight', 'Curve', `Curve seen from above on side ${A}–${B}`)}${BULGE_SW}${curve ? field(`s${i}ob${k}`, 'Bulge') + field(`s${i}oe${k}`, `From ${A}`) + mid(`data-oemid="${i}:${k}"`, 'The top of the bulge') : ''}</div>
          ${L.surf === 2 && !cyl ? `<div class="ss-grow${vcur ? ' ss-grow-o3' : ''}"><span class="ss-gname">From the side</span>${sw(`data-ovcurve="${i}:${k}"`, vcur, 'Straight', 'Curve', `Hill or valley on side ${A}–${B}`)}${vcur ? field(`s${i}oh${k}`, 'Height') + field(`s${i}ot${k}`, `From ${A}`) + mid(`data-ovmid="${i}:${k}"`, 'The top of the hill') : ''}</div>` : ''}
          ${L.surf === 2 && !cyl ? `<button type="button" class="sz-mini ss-padd" data-oadd="${i}:${k}" ${L.lockH ? 'disabled' : ''}>+ Add a point</button>` : ''}
          ${e2.glass ? '' : `<div class="ss-otools"><button type="button" class="sz-mini" data-opar="${i}:${k}" ${L.lockH ? 'disabled' : ''} title="Make this side parallel to the nearest glass">∥ Parallel to the glass</button>
          <label class="ss-match">Match with <select data-omatch="${i}:${k}" ${L.lockH || !cands.length ? 'disabled' : ''}>${cands.length ? `<option value="">choose a layer</option>${cands.map((c) => `<option value="${c.j}:${c.kk}">Layer ${c.j + 1} (side ${((c.kk) + 1)}–${(((c.kk + 1) % readOutline(v, c.j).corners.length) + 1)})</option>`).join('')}` : '<option>No layer to match here</option>'}</select></label></div>`}</div></details>`; }).join('')
        + `<button type="button" class="sz-mini ss-padd" data-oreset="${i}" ${L.lockH ? 'disabled' : ''}>↺ Reset layer</button>`;
    if (inside) return body;
    return `<details class="ss-mids" data-ofold="${i}"${OL && OPENO.has(i) ? ' open' : ''}><summary>Layer shape <small>(${OL ? `${OL.corners.length} corners` : 'the whole floor'})</small></summary><div class="ss-sgrps">${body}</div></details>`;
  };
  // THE POINTS OF A LAYER (one list, one model, 20 Dec): every row is a side, from its point to the next point
  const sidesList = (L: typeof layers[number]) => {
    if (!f) return ''; const i = L.i, O = outlineOf(f, v, i); if (!O) return '';   /* 20 Dec fix: a cylinder uses the same side points list */
    const RO = readOutline(v, i), n = O.corners.length, own = L.surf === 2, mx = maxShapePts(f), full = n >= mx, lockH = L.lockH, lockV = L.lockV;
    const seg = (attr: string, on: boolean, a: string, b: string, lock: boolean, lab: string) => `<span class="ss-seg2" role="group" aria-label="${lab}"><button type="button" ${attr}:0" aria-pressed="${!on}" ${lock ? 'disabled' : ''}>${a}</button><button type="button" ${attr}:1" aria-pressed="${on}" ${lock ? 'disabled' : ''}>${b}</button></span>`;
    const mid = (attr: string, what: string, lock: boolean) => `<button type="button" class="sz-ic ss-mid" ${attr} title="${what} back to the middle" aria-label="${what} back to the middle" ${lock ? 'disabled' : ''}>${CEN}</button>`;
    const sm = (k: string, label: string) => field(k, label).replace('<div>', '<div class="ss-f2">');
    const rows = O.edges.map((e2, k) => {
      const A = RO.corners[k], B = RO.corners[(k + 1) % n], len = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = ((k + 1) % n) + 1;
      const vcur = v[`s${i}ov${k}`] === 1, slope = v[`s${i}oc${k}`] === 1, bulge = v[`s${i}og${k}`] === 1, mkey = `${i}:m:${k}`, del = DELASK === `${i}:${k}`;
      const head = `<div class="ss-sh2 ss-name"><b><span class="ss-w1">Side</span> <span class="ss-w2">${k + 1}-${nx}</span></b></div>`;   // sides are named by their points only (20 Dec)
      const lineA = `<div class="ss-la">${own ? sm(`s${i}od${k}`, L.smooth ? `Point ${k + 1} top` : `Point ${k + 1} depth`) : `<span class="ss-nodepth">Point ${k + 1}</span>`}
        <div class="ss-f2"><label for="ol-${i}-${k}">Side ${k + 1}-${nx}${unitTag(lenU)}</label><input id="ol-${i}-${k}" type="text" inputmode="decimal" data-olen="${i}:${k}" value="${num(show('len', len, u))}" ${lockH ? 'readonly' : ''} title="The length of this side: typing it moves point ${k + 1} along the side, point ${nx} stays"></div>
        ${del ? `<span class="ss-ask">Delete point ${k + 1}? <button type="button" class="sz-mini" data-odelyes="${i}:${k}">Yes</button><button type="button" class="sz-mini" data-odelno>No</button></span>`
          : mid(`data-ocmid="${i}:${k}"`, `Point ${k + 1}`, lockH) + `<button type="button" class="sz-ic sz-x" data-odel="${i}:${k}" aria-label="Delete point ${k + 1}" ${lockH || n <= 3 ? 'disabled' : ''}>×</button>`}</div>`;
      const vertical = own ? `<div class="ss-grp"><div class="ss-gh">Vertical</div><div class="ss-lb">${seg(`data-ovset="${i}:${k}`, vcur, '—', '⌒', lockV, `Straight or a hill / valley between ${k + 1} and ${nx}`)}${HILL_SW}${vcur ? sm(`s${i}oh${k}`, 'Height') + sm(`s${i}ot${k}`, `From ${k + 1}`) + mid(`data-ovmid="${i}:${k}"`, 'The top of the hill', lockH) : ''}</div></div>` : '';
      const horizontal = `<div class="ss-grp"><div class="ss-gh">Horizontal</div><div class="ss-hrow"><div class="ss-hc">${seg(`data-ocset="${i}:${k}`, slope, CLIFF_ICON, SLOPE_ICON, lockH, `Cliff or slope between ${k + 1} and ${nx}`)}${slope ? sm(`s${i}os${k}`, 'Width') : ''}</div><div class="ss-hc">${seg(`data-ogset="${i}:${k}`, bulge, '—', '⌒', lockH, `Straight or curved seen from above between ${k + 1} and ${nx}`)}${BULGE_SW}<div class="ss-hb">${bulge ? sm(`s${i}ob${k}`, 'Bulge') + sm(`s${i}oe${k}`, `From ${k + 1}`) + mid(`data-oemid="${i}:${k}"`, 'The top of the bulge', lockH) : ''}</div></div></div></div>`;
      const cands = e2.glass ? [] : matchCandidates(f, v, i, k);
      const pm = e2.glass ? '' : `<div class="ss-lb ss-pm"><button type="button" class="sz-mini" data-opar="${i}:${k}" ${lockH ? 'disabled' : ''}>∥ Parallel to the glass</button><label class="ss-match">Match with <select data-omatch="${i}:${k}" ${lockH || !cands.length ? 'disabled' : ''}>${cands.length ? `<option value="">choose a layer</option>${cands.map((c) => `<option value="${c.j}:${c.kk}">Layer ${c.j + 1} (side ${c.kk + 1} → ${((c.kk + 1) % readOutline(v, c.j).corners.length) + 1})</option>`).join('')}` : '<option>No layer to match here</option>'}</select></label></div>`;
      const tkey = `${i}:${k}`, topoOpen = TOPO.has(tkey) ? TOPO.get(tkey) : (vcur || slope || bulge);
      return `<div class="ss-side2">${head}<div class="ss-body"><div class="ss-row2">${lineA}</div><details class="ss-topo" data-topo="${tkey}"${topoOpen ? ' open' : ''}><summary>Topography</summary>${vertical}${horizontal}</details>${pm}</div></div>`
        // + point sits on the line between this row and the next: the new point goes between point ${k + 1} and point ${nx}
        + `<div class="ss-addline"><button type="button" class="ss-link" data-oadd="${i}:${k}" ${full || lockH ? 'disabled' : ''} title="A new point between ${k + 1} and ${nx}" aria-label="Add a point between ${k + 1} and ${nx}">+ point</button></div>`;
    }).join('');
    return `<details class="ss-mids ss-plist" data-fold="${i}"${OPENF.has(i) || (own && !SHUTF.has(i)) ? ' open' : ''}><summary>Side points <small>(${n} of up to ${mx})</small></summary><div class="ss-sgrps">
      <p class="ss-gaphelp">All lengths are in ${lenU}. Each row is a side, from its point to the next. Height: + hill, − valley. Bulge: + out, − in.</p>
      ${rows}<div class="ss-pfoot"><button type="button" class="sz-mini" data-oreset="${i}" ${lockH ? 'disabled' : ''}>↺ Reset layer</button></div></div></details>`;
  };
  const layerHtml = layers.map((L) => {
    const i = L.i;
    let depth = '';
    const tp = (nm: string) => (L.smooth ? `${nm}, top` : nm);   // a smooth top: the numbers are top heights from the glass
    if (L.surf === 0) depth = field(`s${i}d`, L.smooth ? 'Top height' : 'Depth');
    else if (cyl && L.surf === 1) depth = field(`s${i}w`, L.smooth ? 'Top at the wall' : 'Depth at the wall') + field(`s${i}c`, L.smooth ? 'Top in the centre' : 'Depth in the centre');
    else if (L.surf === 1 || (cyl && L.surf === 2)) depth = field(`s${i}b`, L.smooth ? 'Top at the back' : 'Depth at the back') + field(`s${i}f`, L.smooth ? 'Top at the front' : 'Depth at the front');
    // own shape (not in a cylinder): the depths are on the points of the list below
    const opts = TYPES.map((T, ti) => `<option value="${ti}" ${ti === L.type ? 'selected' : ''}>${esc(T.name)}${ti === OTHER ? '' : ` (about ${num(T.kg)} kg/L)`}</option>`).join('');
    return `<section class="ss-layer-card${FOLDL.has(i) ? ' ss-folded' : ''}${L.lock ? ' ss-locked' : ''}" data-sel="${i}" style="--lc:${TYPES[L.type].colour}">
      <header><button type="button" class="ss-fold" data-lfold="${i}" aria-expanded="${!FOLDL.has(i)}"><i class="ss-caret" aria-hidden="true">${FOLDL.has(i) ? '▸' : '▾'}</i><b>Layer ${i + 1}</b> <span>${i === 0 ? 'on the glass' : 'on layer ' + i}</span></button>
        <span class="sz-tools"><button type="button" class="sz-ic" data-lup="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move layer ${i + 1} down">↓</button><button type="button" class="sz-ic" data-ldown="${i}" ${i === layers.length - 1 ? 'disabled' : ''} aria-label="Move layer ${i + 1} up">↑</button><button type="button" class="sz-ic ss-lock" data-llock="${i}" aria-pressed="${L.lock}" aria-label="${L.lock ? 'Unlock' : 'Lock'} layer ${i + 1}" title="${L.lock ? 'Locked: keeps its shape. Click to unlock.' : 'Lock this layer (it keeps its shape)'}">${L.lock ? LOCK : OPEN}</button><button type="button" class="sz-ic sz-x" data-ldel="${i}" ${layers.length <= 1 ? 'disabled' : ''} aria-label="Remove layer ${i + 1}">×</button></span></header>
      <div class="tl-in ss-typerow"><div><label for="in-s${i}t">Type<span class="sz-star" aria-hidden="true">*</span></label><select id="in-s${i}t" data-type="${i}">${opts}</select></div>${L.type === OTHER ? field(`s${i}k`, 'Weight per litre (from the bag)', 'num') : ''}</div>
      <div class="ss-surf" role="group" aria-label="Surface of layer ${i + 1}">${surfNames.map((s, si) => `<button type="button" class="sz-mini" data-surf="${i}:${si}" aria-pressed="${si === L.surf}" ${L.lockV ? 'disabled' : ''}>${s}</button>`).join('')}</div>
      ${i > 0 ? `<button type="button" class="ss-smooth" role="switch" aria-checked="${L.smooth}" data-smooth="${i}" ${L.lockV ? 'disabled' : ''}><span class="ss-sw" aria-hidden="true"></span>Smooth top <small>(the numbers are the height of the top, from the glass; the layer fills up to it)</small></button>` : ''}
      <div class="${!cyl && L.surf === 2 ? 'ss-depths' : 'tl-in'}">${depth.replace(/<input id="in-([^"]+)"/g, (m, k2) => ((/a\d+o\d+$|o[sbet]\d+$/.test(k2) ? L.lockH : L.lockV) ? `${m} readonly` : m))}</div>${sidesList(L).replace(/<input id="in-([^"]+)"/g, (m, k2) => ((/o[sbe]\d+$/.test(k2) ? L.lockH : L.lockV) ? `${m} readonly` : m))}${L.lock ? `<p class="ss-locknote">Locked: this layer keeps its shape. The layers below can still lift it.</p>` : L.lockV || L.lockH ? `<p class="ss-locknote">${L.lockV ? 'Up and down is locked (side view): the depths stay.' : ''}${L.lockV && L.lockH ? ' ' : ''}${L.lockH ? 'Sideways is locked (top view): the points stay in place.' : ''}</p>` : ''}</section>`;
  }).join('');
  const tankLine = f ? `<p class="ss-tank-line">Your tank: <b>${SHAPES[t.shape]}</b>, water <span data-tw>${fmt('vol', t.water ?? null, u)}</span> <span class="ss-from">(from Tank size)</span> <button type="button" class="sz-mini" data-tankedit>✎ change</button></p>`
    : `<p class="ss-tank-line ss-need">First the tank: fill in its shape and size here (it is shared with Tank size).</p>`;
  box.innerHTML = `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2>
    ${tankLine}<div class="ss-tank" data-tank ${f ? 'hidden' : ''}></div>
    <div class="sz-grid"><div class="sz-left"><div class="ss-layers">${layerHtml}</div>
      <div class="ss-bags" data-bags></div>
      <div class="ss-addrow"><button type="button" class="sz-mini" data-ladd>+ Add a layer</button>${f ? '<button type="button" class="sz-mini" data-badd>+ Add a bag</button><small data-bcount aria-live="polite"></small>' : ''}</div>
      <p class="sz-legend"><span class="sz-star">*</span> Needed for the result.</p></div>
    <div class="sz-right">${f ? `<figure class="sz-draw"><figcaption>Seen from above</figcaption>${cyl ? `<button type="button" class="ss-smooth ss-oswitch" role="switch" aria-checked="${OUTEDIT}" data-outedit><span class="ss-sw" aria-hidden="true"></span>Edit layer shape</button>` : ''}<div class="ss-snaprow"><button type="button" class="ss-smooth" role="switch" aria-checked="${v.zS !== 0}" data-snapall><span class="ss-sw" aria-hidden="true"></span>Snapping</button><details class="ss-snap"><summary aria-label="Snapping options" title="Snapping options"></summary><div class="ss-snapbox">
    ${[['zB', 'Bags', 'bags jump too, by the other ticked boxes'], ['zL', 'Layer to layer', 'a point jumps onto another layer\'s corner or side'], ['zG', 'Glass to layer', 'a point jumps onto the glass'], ['zP', 'Parallel', 'level with the next point, parallel to the glass'], ['zR', '90°', 'a right angle at the point']].map(([k, lab, tip]) => `<label class="sz-tick" title="${tip}"><input type="checkbox" data-snapk="${k}" ${v[k] !== 0 ? 'checked' : ''} ${v.zS === 0 ? 'disabled' : ''}> ${lab}</label>`).join('')}
    <p class="ss-gaphelp">Works while you drag the corners and sides of an outline (within about 1 ${lenU}).</p></div></details></div><div data-top></div><p class="sz-hint" data-thint aria-live="polite"></p></figure>
      <figure class="sz-draw"><figcaption>Seen from the side <span class="ss-viewname" data-viewname></span></figcaption><p class="ss-rotate"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg> Drag to rotate</p><div class="ss-views" role="group" aria-label="Turn the side view">${['Front', 'Right', 'Back', 'Left'].map((n, i) => `<button type="button" class="sz-mini" data-view="${i * 90}">${n}</button>`).join('')}</div><div class="ss-sidebox" data-side></div><p class="sz-hint" data-shint aria-live="polite"></p></figure>` : ''}</div></div>
    <div class="tl-out" data-sout></div><div class="sz-notes" data-snotes></div>`;

  // the tank (Tank size's own boxes, shared values)
  const tankBox = box.querySelector<HTMLElement>('[data-tank]')!;
  const drawTank = () => renderSize(tankBox, st, 'Your tank', () => { update(); onChange(); }, { redraw: () => (ctx.redraw ? ctx.redraw() : renderSubstrate(box, st, name, onChange, ctx)) });
  if (!f) drawTank();
  box.querySelector('[data-tankedit]')?.addEventListener('click', () => { tankBox.hidden = !tankBox.hidden; if (!tankBox.hidden) drawTank(); });

  let side: Side | null = null, bags: BagUI | null = null;
  function update() {
    const uu = st.unit, S = subCalc(v, uu);
    const tw = box.querySelector<HTMLElement>('[data-tw]'); if (tw) tw.textContent = fmt('vol', S.water ?? null, uu);
    const top = box.querySelector<HTMLElement>('[data-top]'); if (top && S.floor) top.innerHTML = topSvg(S, v, VIEW, SEL, uu, EDIT());
    const sd = box.querySelector<HTMLElement>('[data-side]'); if (sd && S.floor) { side = sideSvg(S, v, VIEW, uu); sd.innerHTML = side.svg; const vn = box.querySelector<HTMLElement>('[data-viewname]'); if (vn) vn.textContent = `(${viewName(VIEW)})`; }
    bags?.cards(); bags?.draw();
    const out = box.querySelector<HTMLElement>('[data-sout]')!, notes = box.querySelector<HTMLElement>('[data-snotes]')!;
    if (!S.tankOk) { out.innerHTML = '<p class="sz-need">I do not like guessing. Please fill in your tank first.</p>'; notes.innerHTML = ''; return; }
    if (S.missing.length) { out.innerHTML = `<p class="sz-need">I do not like guessing. Please fill in ${S.missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>`; notes.innerHTML = ''; return; }
    const row = (a: string, b: string, main = false) => `<p${main ? ' class="sz-main"' : ''}><span>${a}</span><b>${b}</b></p>`;
    out.innerHTML = (S.layers.length > 1 ? S.layers.map((L) => row(`Layer ${L.i + 1}: ${TYPES[L.type].name.toLowerCase()}`, `${fmt('vol', L.litres!, uu)} · ${fmt('mass', L.dry!, uu)}`)).join('') : '')
      + row('Substrate', fmt('vol', S.litres!, uu), true) + row('Dry weight (about)', fmt('mass', S.dry!, uu)) + row('Wet weight (about)', fmt('mass', S.wet!, uu))
      + (S.waterLeft !== undefined ? row('Total water in the tank (swimming space + water in the substrate)', fmt('vol', S.waterLeft, uu)) + row('Swimming space for the fish (about)', fmt('vol', S.swim!, uu)) : '')
      + (S.error ? `<p class="sz-need sz-err">${esc(S.error)}</p>` : '');
    notes.innerHTML = [...S.notes, ...(readBags(v).length ? ['! The bags are not counted in these results yet. That comes in a later step.'] : [])].map((x) => `<p>${esc(x)}</p>`).join('');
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
    const kind = inp.dataset.kind as Kind, nn = parseNum(inp.value.replace(/[−–]/g, '-')), signed = /a\d+h\d+$|ob\d+$|oh\d+$/.test(inp.dataset.k!), bad = inp.value.trim() !== '' && (nn == null || (nn < 0 && !signed));
    inp.toggleAttribute('aria-invalid', bad);
    v[inp.dataset.k!] = nn == null || (nn < 0 && !signed) ? undefined : kind === 'num' ? nn : kind === 'len' ? Math.round((st.unit === 'i' ? UNITS[kind].from(nn) : nn) * 10) / 10 : st.unit === 'i' ? UNITS[kind].from(nn) : nn;   /* 20 Dec: lengths keep 1 decimal (1 mm is the finest) */
    save(st); update(); onChange();
  }));
  box.querySelectorAll<HTMLInputElement>('.ss-layers input[data-kind="len"], .ss-layers input[data-olen]').forEach((inp) => inp.addEventListener('input', () => { inp.value = inp.value.replace(/([.,]\d)\d+/, '$1'); }));   /* 20 Dec: 1 decimal at most, as typed */
  box.querySelectorAll<HTMLElement>('[data-sel]').forEach((s) => s.addEventListener('focusin', () => { const i = +s.dataset.sel!; if (SEL !== i) { SEL = i; update(); } }));
  box.querySelectorAll<HTMLSelectElement>('[data-type]').forEach((s) => s.addEventListener('change', () => { v[`s${s.dataset.type}t`] = +s.value; rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-surf]').forEach((b) => b.addEventListener('click', () => { const [i, si] = b.dataset.surf!.split(':').map(Number);
    if (si === 2 && f && !cyl) { const L0 = layersOf(v)[i], fn0 = L0 && L0.surf !== 2 ? thicknessFn(f, v, L0) : null, O = readOutline(v, i);   // Own shape: each point starts at the depth the layer had there
      if (fn0) O.corners.forEach((q, k) => { if (!has0(v[`s${i}od${k}`])) v[`s${i}od${k}`] = Math.round(Math.max(0, fn0(q)) * 10) / 10; }); }
    v[`s${i}s`] = si; SEL = i; rebuild(); }));
  const n = layers.length, KEYS = (i: number) => Object.keys(v).filter((k) => k.startsWith(`s${i}`) && /^s\d+[a-z]/.test(k) && k.match(/^s(\d+)/)![1] === String(i));
  const moveLayer = (a: number, b: number) => { const A = KEYS(a).map((k) => [k.slice(String(a).length + 1), v[k]] as const), B = KEYS(b).map((k) => [k.slice(String(b).length + 1), v[k]] as const); KEYS(a).forEach((k) => delete v[k]); KEYS(b).forEach((k) => delete v[k]); A.forEach(([r, x]) => (v[`s${b}${r}`] = x)); B.forEach(([r, x]) => (v[`s${a}${r}`] = x)); };
  box.querySelectorAll<HTMLButtonElement>('[data-lfold]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.lfold!; if (FOLDL.has(i)) FOLDL.delete(i); else FOLDL.add(i);   /* nothing above moves, so no redraw */
    b.setAttribute('aria-expanded', String(!FOLDL.has(i))); b.querySelector('i')!.textContent = FOLDL.has(i) ? '▸' : '▾'; b.closest('section')!.classList.toggle('ss-folded', FOLDL.has(i)); }));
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
  box.querySelector<HTMLButtonElement>('[data-snapall]')?.addEventListener('click', (e) => { v.zS = v.zS === 0 ? 1 : 0; save(st); const on = v.zS !== 0;   // changed in place: nothing else moves on the page
    (e.currentTarget as HTMLElement).setAttribute('aria-checked', String(on)); const sm = box.querySelector('.ss-snap summary small'); if (sm) sm.textContent = on ? '(on)' : '(off)';
    box.querySelectorAll<HTMLInputElement>('[data-snapk]').forEach((c) => (c.disabled = !on)); });
  box.querySelectorAll<HTMLInputElement>('[data-snapk]').forEach((c) => c.addEventListener('change', () => { v[c.dataset.snapk!] = c.checked ? 1 : 0; save(st); }));
  // SNAPPING while dragging an outline corner: layer to layer, glass, 90°, parallel (in that order); returns the place and why
  const snapPt = (P0: P, i: number, j: number, cs: P[]): [P, string] => {
    if (!f || v.zS === 0) return [P0, '']; const tol = 1, n = cs.length, near2 = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const onSeg = (q: P, a: P, b: P): P => { const ex = b[0] - a[0], ey = b[1] - a[1], t = Math.min(1, Math.max(0, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); return [a[0] + ex * t, a[1] + ey * t]; };
    if (v.zL !== 0) { const N = Math.max(1, Math.round(v.sN ?? 1));
      for (let o = 0; o < N; o++) { if (o === i) continue; const Oo = outlineOf(f, v, o); if (!Oo) continue;
        for (let k = 0; k < Oo.corners.length; k++) if (near2(P0, Oo.corners[k]) < tol) return [[...Oo.corners[k]] as P, `layer ${o + 1}, point ${((k) + 1)}`];
        for (let z = 0; z < Oo.poly.length; z++) { const q = onSeg(P0, Oo.poly[z], Oo.poly[(z + 1) % Oo.poly.length]); if (near2(P0, q) < tol) return [q, `the side of layer ${o + 1}`]; } } }
    if (v.zG !== 0) { for (const q of f.inner) if (near2(P0, q) < tol) return [[...q] as P, 'a glass corner'];
      for (let z = 0; z < f.inner.length; z++) { const q = onSeg(P0, f.inner[z], f.inner[(z + 1) % f.inner.length]); if (near2(P0, q) < tol) return [q, 'the glass']; } }
    const a = cs[(j + n - 1) % n], c = cs[(j + 1) % n];
    if (v.zR !== 0 && j >= 0) { const ux = a[0] - P0[0], uy = a[1] - P0[1], wx = c[0] - P0[0], wy = c[1] - P0[1], ang = Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy) / ((Math.hypot(ux, uy) * Math.hypot(wx, wy)) || 1)))) * 180 / Math.PI;
      if (Math.abs(ang - 90) < 6) { const M: P = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], r = near2(a, c) / 2, d = near2(P0, M) || 1e-9; return [[M[0] + (P0[0] - M[0]) / d * r, M[1] + (P0[1] - M[1]) / d * r], '90°']; } }   // nearly square → exactly square
    if (v.zP !== 0) { const q: P = [...P0] as P; let why = '';
      for (const nb of [a, c]) { if (Math.abs(q[0] - nb[0]) < tol) { q[0] = nb[0]; why = 'parallel'; } if (Math.abs(q[1] - nb[1]) < tol) { q[1] = nb[1]; why = 'parallel'; } }
      if (why) return [q, why]; }
    return [P0, ''];
  };
  // a new corner exactly where you point ON a side (also on a curve); each half keeps its part of the curve
  const insertCorner = (Lo: ReturnType<typeof layersOf>[number], j: number, P0: P) => { if (!f) return; const O = readOutline(v, Lo.i), OLn = outlineOf(f, v, Lo.i)!, ed2 = OLn.edges[j], m3 = OLn.poly.length;
          // a new corner exactly where you tapped ON the side (also on a curve); each half keeps its part of the curve
          let best: P = OLn.poly[ed2.from], bd = Infinity; for (let z = ed2.from; z < ed2.to; z++) { const a3 = OLn.poly[z], b3 = OLn.poly[(z + 1) % m3], ex = b3[0] - a3[0], ey = b3[1] - a3[1], t3 = Math.min(1, Math.max(0, ((P0[0] - a3[0]) * ex + (P0[1] - a3[1]) * ey) / (ex * ex + ey * ey || 1))), q3: P = [a3[0] + ex * t3, a3[1] + ey * t3], d3 = Math.hypot(q3[0] - P0[0], q3[1] - P0[1]); if (d3 < bd) { bd = d3; best = q3; } }
          const A = O.corners[j], B = O.corners[(j + 1) % O.corners.length], fnL = thicknessFn(f, v, Lo), dNew = fnL ? Math.max(0, fnL(best)) : undefined;
          const half = (a3: P, b3: P): OSide => { if (O.sides[j].g !== 1) return { ...O.sides[j], g: undefined, b: undefined, e: undefined };   // the bulge of each half: how far the old curve is from its new straight line
            const mid: P = [(a3[0] + b3[0]) / 2, (a3[1] + b3[1]) / 2]; let nx = b3[1] - a3[1], ny = -(b3[0] - a3[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
            let far = 0; for (let z = ed2.from; z <= ed2.to; z++) { const q3 = OLn.poly[z % m3], along = ((q3[0] - a3[0]) * (b3[0] - a3[0]) + (q3[1] - a3[1]) * (b3[1] - a3[1])) / (nl * nl); if (along < 0.05 || along > 0.95) continue; const off = (q3[0] - mid[0]) * nx + (q3[1] - mid[1]) * ny; if (Math.abs(off) > Math.abs(far)) far = off; }
            const cx3 = O.corners.reduce((a4, q) => a4 + q[0], 0) / O.corners.length, cy3 = O.corners.reduce((a4, q) => a4 + q[1], 0) / O.corners.length, out = (mid[0] - cx3) * nx + (mid[1] - cy3) * ny >= 0 ? 1 : -1;
            return { ...O.sides[j], g: Math.abs(far) > 0.2 ? 1 : undefined, b: Math.round(far * out * 10) / 10, e: undefined }; };
          const s1 = half(A, best), s2 = half(best, B);
          O.corners.splice(j + 1, 0, best); O.sides[j] = s1; O.sides.splice(j + 1, 0, s2); O.depths.splice(j + 1, 0, dNew);
          setOutline(v, Lo.i, O.corners, O.sides, O.depths); };
  // START SHAPING: the outline starts on the inside corners of the glass. An own-shape layer keeps its look: the corners take
  // its corner depths, and its points along the tank sides (with their curves) become corners of the outline
  const ensureOutline = (i: number) => { if (!f || outlineOf(f, v, i)) return; const c0 = startOutline(f), L0 = layersOf(v)[i], fn0 = L0 ? thicknessFn(f, v, L0) : null;
    if (f.shape === 2 && f.R) {   // 20 Dec: a cylinder's new layer is a full circle: 4 corners on the glass, each side curved outwards (his way)
      const R = f.R, rnd = (x: number) => Math.round(x * 100) / 100, cs: P[] = [0, 1, 2, 3].map((k) => [rnd(R * Math.cos(Math.PI / 4 + (k * Math.PI) / 2)), rnd(R * Math.sin(Math.PI / 4 + (k * Math.PI) / 2))] as P);
      const sides: OSide[] = cs.map(() => ({ g: 1, b: rnd(R * (1 - Math.SQRT1_2)), e: rnd((R * Math.SQRT2) / 2) }));
      const deps = fn0 && L0?.surf === 2 ? cs.map((q) => rnd(Math.max(0, fn0(q)))) : [];
      setOutline(v, i, cs, sides, deps); return;
    }
    if (!(L0?.surf === 2 && fn0)) { setOutline(v, i, c0); return; }
    const boxy = (f.shape === 0 || f.shape === 1) && c0.length === f.keys.length, corners: P[] = [], depths: number[] = [], sides: OSide[] = [];
    c0.forEach((q, j) => { const d0 = boxy && has0(v[`s${i}p${j}`]) ? v[`s${i}p${j}`]! : Math.max(0, fn0(q));
      corners.push(q); depths.push(d0);
      if (!boxy) { sides.push({}); return; }
      const sp = sidePts(v, i, j), len = sideLen(f, j) || 1, b = c0[(j + 1) % c0.length], cuts = [0, ...sp.at, len];
      const gapSide = (g: number): OSide => { if (v[`s${i}a${j}g${g}`] !== 1) return {}; const gl = cuts[g + 1] - cuts[g], ee = v[`s${i}a${j}e${g}`], ratio = Math.hypot(b[0] - q[0], b[1] - q[1]) / len;
        return { vv: 1, vh: v[`s${i}a${j}h${g}`] ?? 0, vt: typeof ee === 'number' ? ee * ratio : gl * ratio / 2 }; };
      sides.push(gapSide(0));
      sp.at.forEach((pos, k) => { const x = pos / len; corners.push([q[0] + (b[0] - q[0]) * x, q[1] + (b[1] - q[1]) * x]); depths.push(sp.d[k]); sides.push(gapSide(k + 1)); });
    });
    setOutline(v, i, corners, sides, depths); };
  // just switching Edit layer shape on and off changes nothing: a shape you did not touch is taken away again
  const snapO = (i: number) => JSON.stringify(Object.keys(v).filter((k) => new RegExp(`^s${i}o`).test(k)).sort().map((k) => [k, v[k]]));
  const tryOutline = (i: number) => { if (!f || outlineOf(f, v, i)) return; ensureOutline(i); UNTOUCHED.set(i, snapO(i)); };
  const dropUntouched = (keep = -1) => { UNTOUCHED.forEach((snap, i) => { if (i === keep) return; if (snapO(i) === snap) setOutline(v, i, null); UNTOUCHED.delete(i); }); };
  box.querySelector<HTMLButtonElement>('[data-outedit]')?.addEventListener('click', () => { OUTEDIT = !OUTEDIT; if (cyl) { if (OUTEDIT) { tryOutline(layersOf(v)[SEL]?.i ?? 0); OPENO.add(SEL); } else dropUntouched(); } save(st); anchor = '[data-top]'; rebuild(); });
  box.querySelectorAll<HTMLButtonElement>('[data-ostart]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.ostart!; ensureOutline(i); SEL = i; OUTEDIT = true; OPENO.add(i); rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-oreset]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.oreset!;
    if (f && !cyl) { const L0 = layersOf(v)[i], fn0 = L0 && L0.surf === 2 ? thicknessFn(f, v, L0) : null; if (fn0) f.keys.forEach((q, j) => { v[`s${i}p${j}`] = Math.round(Math.max(0, fn0(intoTank(f, q))) * 10) / 10; }); }
    setOutline(v, i, null); SEL = i; rebuild(); }));
  const flipSide = (attr: string, key: string, valKey: string, start: number) => box.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => b.addEventListener('click', () => {
    const [i, k] = b.getAttribute(attr)!.split(':').map(Number); if (v[`s${i}${key}${k}`] === 1) { delete v[`s${i}${key}${k}`]; delete v[`s${i}${valKey}${k}`]; } else { v[`s${i}${key}${k}`] = 1; v[`s${i}${valKey}${k}`] = start; } SEL = i; OPENO.add(i); rebuild(); }));
  flipSide('data-oslope', 'oc', 'os', 3); flipSide('data-ocurve', 'og', 'ob', 3); flipSide('data-ovcurve', 'ov', 'oh', 2);
  // deleting a point of a layer shape always asks a second time, in the line under the drawing (no pop-up)
  const askDelete = (el: HTMLElement | null, i: number, k: number, after: string) => { if (!el) return; const O = readOutline(v, i);
    if (O.corners.length <= 3) { el.textContent = 'A layer shape needs at least 3 points.'; return; }
    el.innerHTML = `<span class="ss-ask">Delete point ${k + 1} of layer ${i + 1}? <button type="button" class="sz-mini" data-hyes>Yes</button><button type="button" class="sz-mini" data-hno>No</button></span>`;
    el.querySelector('[data-hno]')!.addEventListener('click', () => { el.textContent = ''; anchor = after; rebuild(); });
    el.querySelector('[data-hyes]')!.addEventListener('click', () => { const keep = (_: unknown, z: number) => z !== k; const O2 = readOutline(v, i);
      setOutline(v, i, O2.corners.filter(keep), O2.sides.filter(keep), O2.depths.filter(keep)); SEL = i; anchor = after; rebuild(); }); };
  const sideMid = (i: number, k: number) => { const O = readOutline(v, i), A = O.corners[k], B = O.corners[(k + 1) % O.corners.length]; return Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 * 10) / 10; };
  box.querySelectorAll<HTMLButtonElement>('[data-ovcurve]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.ovcurve!.split(':').map(Number); if (v[`s${i}ov${k}`] !== 1) v[`s${i}ot${k}`] = sideMid(i, k); else delete v[`s${i}ot${k}`]; }, true));
  box.querySelectorAll<HTMLButtonElement>('[data-ovmid]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.ovmid!.split(':').map(Number); v[`s${i}ot${k}`] = sideMid(i, k); SEL = i; OPENO.add(i); rebuild(); }));
  // the side rows: remember which is open, and keep only one open in each list
  box.querySelectorAll<HTMLDetailsElement>('details.ss-acc').forEach((d) => d.addEventListener('toggle', () => { const key = d.dataset.acc!;
    if (d.open) { OPENA.add(key); d.parentElement?.querySelectorAll<HTMLDetailsElement>(':scope > details.ss-acc[open]').forEach((o) => { if (o !== d) { o.open = false; OPENA.delete(o.dataset.acc!); } }); } else OPENA.delete(key); }));
  box.querySelectorAll<HTMLButtonElement>('[data-ocurve]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.ocurve!.split(':').map(Number);   // its top starts in the middle
    if (v[`s${i}og${k}`] !== 1) { const O = readOutline(v, i), A = O.corners[k], B = O.corners[(k + 1) % O.corners.length]; v[`s${i}oe${k}`] = Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 * 10) / 10; } else delete v[`s${i}oe${k}`]; }, true));   // (runs before the switch flips)
  box.querySelectorAll<HTMLButtonElement>('[data-oadd]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.oadd!.split(':').map(Number), O = readOutline(v, i), A = O.corners[k], B = O.corners[(k + 1) % O.corners.length];
    insertCorner(layersOf(v)[i], k, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]); SEL = i; OPENF.add(i); OPENA.add(`${i}:o:${k}`); rebuild(); }));   // a new point in the middle of the side
  box.querySelectorAll<HTMLButtonElement>('[data-ocmid]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.ocmid!.split(':').map(Number), O = readOutline(v, i), n = O.corners.length, a = O.corners[(k + n - 1) % n], c = O.corners[(k + 1) % n];
    O.corners[k] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; setOutline(v, i, O.corners, O.sides, O.depths); SEL = i; OPENO.add(i); rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-oemid]').forEach((b) => b.addEventListener('click', () => { const [i, k] = b.dataset.oemid!.split(':').map(Number), O = readOutline(v, i), A = O.corners[k], B = O.corners[(k + 1) % O.corners.length];
    v[`s${i}oe${k}`] = Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 * 10) / 10; SEL = i; OPENO.add(i); rebuild(); }));
  box.querySelectorAll<HTMLButtonElement>('[data-opar]').forEach((b) => b.addEventListener('click', () => { if (!f) return; const [i, k] = b.dataset.opar!.split(':').map(Number); makeParallel(f, v, i, k); SEL = i; OPENO.add(i); rebuild(); }));
  box.querySelectorAll<HTMLSelectElement>('[data-omatch]').forEach((sel) => sel.addEventListener('change', () => { if (!f || !sel.value) return; const [i, k] = sel.dataset.omatch!.split(':').map(Number), [j, kk] = sel.value.split(':').map(Number);
    const msg = applyMatch(f, v, i, k, j, kk); SEL = i; OPENO.add(i); rebuild(); const h = box.querySelector<HTMLElement>('[data-thint]'); if (h) h.textContent = msg ?? `Side ${((k) + 1)} of layer ${i + 1} now matches layer ${j + 1}.`; }));
  box.querySelectorAll<HTMLDetailsElement>('details[data-ofold]').forEach((d) => d.addEventListener('toggle', () => { const i = +d.dataset.ofold!; if (d.open) OPENO.add(i); else OPENO.delete(i); }));
  box.querySelectorAll<HTMLDetailsElement>('details[data-fold]').forEach((d) => d.addEventListener('toggle', () => { const i = +d.dataset.fold!; if (d.open) { OPENF.add(i); SHUTF.delete(i); } else { OPENF.delete(i); SHUTF.add(i); } }));
  // THE LIST OF SIDES (20 Dec)
  box.querySelectorAll<HTMLDetailsElement>('details[data-topo]').forEach((d) => d.addEventListener('toggle', () => TOPO.set(d.dataset.topo!, d.open)));
  box.querySelectorAll<HTMLDetailsElement>('details[data-more]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) OPENA.add(d.dataset.more!); else OPENA.delete(d.dataset.more!); }));
  const pair = (b: Element, attr: string) => b.getAttribute(attr)!.split(':').map(Number);
  const setPair = (attr: string, key: string, valKey: string, start: (i: number, k: number) => number, extra?: (i: number, k: number, on: boolean) => void) =>
    box.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => b.addEventListener('click', () => { const [i, k, on] = pair(b, attr), was = v[`s${i}${key}${k}`] === 1;
      if (!!on === was) return; if (on) { v[`s${i}${key}${k}`] = 1; v[`s${i}${valKey}${k}`] = start(i, k); } else { delete v[`s${i}${key}${k}`]; delete v[`s${i}${valKey}${k}`]; } extra?.(i, k, !!on);
      SEL = i; OPENF.add(i); anchor = `[${attr}^="${i}:${k}:"]`; rebuild(); }));
  setPair('data-ovset', 'ov', 'oh', () => 2, (i, k, on) => { if (on) v[`s${i}ot${k}`] = sideMid(i, k); else delete v[`s${i}ot${k}`]; });
  setPair('data-ocset', 'oc', 'os', () => 3);
  setPair('data-ogset', 'og', 'ob', () => 3, (i, k, on) => { if (on) v[`s${i}oe${k}`] = sideMid(i, k); else delete v[`s${i}oe${k}`]; });
  // × asks a second time, in its place: "Delete point 2? Yes / No"
  box.querySelectorAll<HTMLButtonElement>('[data-odel]').forEach((b) => b.addEventListener('click', () => { DELASK = b.dataset.odel!; anchor = `[data-odelno]`; rebuild(); }));
  box.querySelector<HTMLButtonElement>('[data-odelno]')?.addEventListener('click', () => { DELASK = ''; rebuild(); });
  box.querySelector<HTMLButtonElement>('[data-odelyes]')?.addEventListener('click', (e) => { const [i, k] = pair(e.currentTarget as Element, 'data-odelyes'); DELASK = '';
    const O = readOutline(v, i); if (O.corners.length <= 3) { rebuild(); return; }
    const keep = (_: unknown, z: number) => z !== k; const sides = O.sides.filter(keep), depths = O.depths.filter(keep);   // the side before it now runs to the next point
    setOutline(v, i, O.corners.filter(keep), sides, depths); SEL = i; rebuild(); });
  // typing a side's length moves its end point along the side (closer to or further from the point before it)
  box.querySelectorAll<HTMLInputElement>('[data-olen]').forEach((inp) => inp.addEventListener('change', () => { if (!f) return; const [i, k] = pair(inp, 'data-olen'), nn = parseNum(inp.value), want = nn == null ? null : Math.round((st.unit === 'i' ? UNITS.len.from(nn) : nn) * 10) / 10;
    const O = readOutline(v, i), n = O.corners.length, A = O.corners[k], b2 = (k + 1) % n, B = O.corners[b2], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (want === null || !(want > 0) || len < 1e-6) { rebuild(); return; }
    // Side x-y: typing its length moves point x (this row's point) along the side, closer to or further from point y, which stays put
    let q: P = [B[0] + (A[0] - B[0]) * want / len, B[1] + (A[1] - B[1]) * want / len]; q = intoTank(f, q);
    O.corners[k] = q; setOutline(v, i, O.corners, O.sides, O.depths); SEL = i; anchor = `[data-olen="${i}:${k}"]`; rebuild(); }));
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
  const tIdle = 'Switch on Edit layer shape to move the points and sides here.';
  const oIdle = 'Drag a point (1, 2…) or a whole side to move it, a dashed dot to curve a side, a white dot to change a slope. Double-tap a side for a new point, a point to remove it.';
  if (topBox && f) {
    if (thint) thint.textContent = EDIT() ? oIdle : tIdle;
    let tl: { j: number; k: number; at: number[]; x0: number; y0: number; len: number } | null = null, tT = 0, tX = 0, tY = 0;
    let tg2: { j: number; g: number; a: number; b: number; e0: number; x0: number; y0: number; len: number } | null = null;
    let tO: { mode: 'corner' | 'bulge' | 'slope' | 'edge' | 'vtop'; j: number; i: number; c0?: P[]; p0?: P } | null = null;
    const svgXY = (e: PointerEvent): P => { const r = topBox.querySelector('svg')!.getBoundingClientRect(), sc = W / r.width; return [(e.clientX - r.left) * sc, (e.clientY - r.top) * sc]; };
    topBox.addEventListener('pointerdown', (e) => {
      const tg = e.target as Element, ts = tg.getAttribute('data-tsel'), hl = tg.getAttribute('data-hlock');
      if (ts !== null) { e.preventDefault(); SEL = +ts; if (EDIT()) { dropUntouched(layersOf(v)[SEL].i); tryOutline(layersOf(v)[SEL].i); OPENO.add(SEL); anchor = '[data-top]'; rebuild(); } else update(); return; }
      if (hl !== null) { e.preventDefault(); const i = +hl; if (v[`s${i}x`] === 1) return; if (v[`s${i}xh`] === 1) delete v[`s${i}xh`]; else v[`s${i}xh`] = 1; SEL = i; anchor = '[data-top]'; rebuild(); return; }
      // 20 Dec: click a layer's edge or inside its shape (not a handle) to edit that layer; its number and lock keep working
      if (TOPMAP && f && !tg.closest('[data-oc],[data-oe],[data-ob],[data-os],[data-ovt],[data-tpt],[data-tedge],[data-tgap],[data-tsel],[data-hlock],[data-drag],[data-padd],[data-pdel]')) {
        const q0 = TOPMAP.inv(...svgXY(e)), tol = 9 / TOPMAP.k, dseg = (p: P, a2: P, b2: P): number => { const dx = b2[0] - a2[0], dy = b2[1] - a2[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a2[0]) * dx + (p[1] - a2[1]) * dy) / l2)); return Math.hypot(p[0] - a2[0] - t * dx, p[1] - a2[1] - t * dy); };
        let pick = -1;
        layersOf(v).forEach((Ly2, kk) => { const O2 = outlineOf(f, v, Ly2.i), poly2 = O2 ? O2.poly : f.inner;   // the layer's own shape, or the whole floor
          let hit = inside(q0, poly2); for (let z = 0; !hit && z < poly2.length; z++) if (dseg(q0, poly2[z], poly2[(z + 1) % poly2.length]) <= tol) hit = true;
          if (hit) pick = kk; });   // the topmost layer under the click (the last one listed)
        if (pick >= 0) { e.preventDefault(); SEL = pick; if (EDIT()) { dropUntouched(layersOf(v)[SEL].i); tryOutline(layersOf(v)[SEL].i); OPENO.add(SEL); anchor = '[data-top]'; rebuild(); } else update(); return; }
      }
      const oc = tg.getAttribute('data-oc'), oe = tg.getAttribute('data-oe'), ob = tg.getAttribute('data-ob'), os = tg.getAttribute('data-os'), ovt = tg.getAttribute('data-ovt');
      if ((oc ?? oe ?? ob ?? os ?? ovt) !== null && TOPMAP) { const Lo = layersOf(v)[SEL]; if (!Lo) return; e.preventDefault();
        const now2 = performance.now(), dbl2 = now2 - tT < 380 && Math.hypot(e.clientX - tX, e.clientY - tY) < 14; tT = dbl2 ? 0 : now2; tX = e.clientX; tY = e.clientY;
        const O = readOutline(v, Lo.i);
        if (oc !== null && dbl2) { void O; askDelete(thint, Lo.i, +oc, '[data-top]'); return; }
        if (oe !== null && !dbl2) { preDrag = JSON.stringify(v), tO = { mode: 'edge', j: +oe, i: Lo.i, c0: O.corners.map((q) => [...q] as P), p0: TOPMAP.inv(...svgXY(e)) }; topBox.setPointerCapture(e.pointerId); return; }   // grab a side: it moves in or out
        if (oe !== null) { if (O.corners.length >= maxShapePts(f)) { if (thint) thint.textContent = `This layer has the most points it can have (${maxShapePts(f)}).`; return; } insertCorner(Lo, +oe, TOPMAP.inv(...svgXY(e))); anchor = '[data-top]'; rebuild(); return; }
        preDrag = JSON.stringify(v), tO = { mode: oc !== null ? 'corner' : ob !== null ? 'bulge' : ovt !== null ? 'vtop' : 'slope', j: +(oc ?? ob ?? ovt ?? os)!, i: Lo.i }; topBox.setPointerCapture(e.pointerId); return; }
      const pt = tg.getAttribute('data-tpt'), ed = tg.getAttribute('data-tedge'), tgp = tg.getAttribute('data-tgap'), Ly = layersOf(v)[SEL];
      if (tgp !== null && Ly) { e.preventDefault(); const [j, g] = tgp.split(':').map(Number), cuts = [0, ...sidePts(v, Ly.i, j).at, sideLen(f, j)];
        preDrag = JSON.stringify(v), tg2 = { j, g, a: cuts[g], b: cuts[g + 1], e0: gapTop(v, Ly.i, j, g, cuts[g], cuts[g + 1]) - cuts[g], x0: e.clientX, y0: e.clientY, len: sideLen(f, j) }; topBox.setPointerCapture(e.pointerId); return; }
      if ((pt === null && ed === null) || !TOPMAP || !Ly) return;
      const now = performance.now(), dbl = now - tT < 380 && Math.hypot(e.clientX - tX, e.clientY - tY) < 14; tT = dbl ? 0 : now; tX = e.clientX; tY = e.clientY;
      e.preventDefault();
      if (pt !== null) { const [j, k] = pt.split(':').map(Number);
        if (dbl) { if (Ly.lockV) { if (thint) thint.textContent = 'Up and down is locked for this layer (side view), so its points cannot be removed.'; return; } delPoint(Ly.i, j, k); anchor = '[data-top]'; rebuild(); return; }
        preDrag = JSON.stringify(v), tl = { j, k, at: sidePts(v, Ly.i, j).at, x0: e.clientX, y0: e.clientY, len: sideLen(f, j) }; topBox.setPointerCapture(e.pointerId); return; }
      if (ed !== null && dbl) { const j = +ed, A = TOPMAP.T(f.keys[j]), B = TOPMAP.T(f.keys[(j + 1) % f.keys.length]), P0 = svgXY(e), ex = B[0] - A[0], ey = B[1] - A[1];
        const tt = Math.min(1, Math.max(0, ((P0[0] - A[0]) * ex + (P0[1] - A[1]) * ey) / (ex * ex + ey * ey || 1)));
        if (addPoint(Ly.i, j, tt * sideLen(f, j))) { anchor = '[data-top]'; rebuild(); } else if (thint) thint.textContent = `No room for another point there (a ${num(show('len', sideLen(f, j), st.unit))} ${UNITS.len[st.unit]} side can have up to ${maxPts(sideLen(f, j))}).`; }
    });
    topBox.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const tg = e.target as Element, ts = tg.getAttribute?.('data-tsel'), hl = tg.getAttribute?.('data-hlock');
      if (ts != null) { e.preventDefault(); SEL = +ts; update(); } else if (hl != null) { e.preventDefault(); const i = +hl; if (v[`s${i}x`] === 1) return; if (v[`s${i}xh`] === 1) delete v[`s${i}xh`]; else v[`s${i}xh`] = 1; SEL = i; anchor = '[data-top]'; rebuild(); } });
    topBox.addEventListener('pointermove', (e) => {
      if (tO && TOPMAP) { const P0 = TOPMAP.inv(...svgXY(e)), O = readOutline(v, tO.i), n = O.corners.length, j = tO.j;
        const xs = f.outer.map((q) => q[0]), ys = f.outer.map((q) => q[1]);
        if (tO.mode === 'edge' && tO.c0 && tO.p0) { const a0 = tO.c0[j], b0 = tO.c0[(j + 1) % n]; let nx = b0[1] - a0[1], ny = -(b0[0] - a0[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const off = (P0[0] - tO.p0[0]) * nx + (P0[1] - tO.p0[1]) * ny, cl = (q: P): P => intoTank(f, q);
          let off2 = off, why2 = ''; for (const c0 of [a0, b0]) { const mv: P = [c0[0] + nx * off, c0[1] + ny * off], [sp, why] = snapPt(mv, tO.i, -1, O.corners); if (why && why !== 'parallel' && why !== '90°') { const adj = (sp[0] - mv[0]) * nx + (sp[1] - mv[1]) * ny; if (!why2 || Math.abs(adj) < Math.abs(off2 - off)) { off2 = off + adj; why2 = why; } } }
          O.corners[j] = cl([a0[0] + nx * off2, a0[1] + ny * off2]); O.corners[(j + 1) % n] = cl([b0[0] + nx * off2, b0[1] + ny * off2]);
          if (thint) thint.textContent = `Side ${((j) + 1)}–${(((j + 1) % n) + 1)} moved ${num(show('len', Math.abs(off2), st.unit))} ${UNITS.len[st.unit]}${why2 ? ` · snapped to ${why2}` : ''}`; }
        else if (tO.mode === 'corner') { const [Ps, why] = snapPt(intoTank(f, P0), tO.i, j, O.corners); O.corners[j] = intoTank(f, Ps);
          if (thint) thint.textContent = `Point ${((j) + 1)}: ${num(show('len', O.corners[j][0], st.unit))} × ${num(show('len', O.corners[j][1], st.unit))} ${UNITS.len[st.unit]} from the back left${why ? ` · snapped to ${why}` : ''}`; }
        else { const A = O.corners[j], B = O.corners[(j + 1) % n], cx = O.corners.reduce((a2, q) => a2 + q[0], 0) / n, cy = O.corners.reduce((a2, q) => a2 + q[1], 0) / n;
          let nx = B[1] - A[1], ny = -(B[0] - A[0]); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; if (((A[0] + B[0]) / 2 - cx) * nx + ((A[1] + B[1]) / 2 - cy) * ny < 0) { nx = -nx; ny = -ny; }
          const off = (P0[0] - (A[0] + B[0]) / 2) * nx + (P0[1] - (A[1] + B[1]) / 2) * ny;   // + outwards
          const sl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, along = ((P0[0] - A[0]) * (B[0] - A[0]) + (P0[1] - A[1]) * (B[1] - A[1])) / sl;
          const offL = (P0[0] - A[0]) * nx + (P0[1] - A[1]) * ny;   // from the straight line between the corners, + outwards
          if (tO.mode === 'vtop') { const t2 = Math.min(sl - 0.5, Math.max(0.5, along)); O.sides[j] = { ...O.sides[j], vv: 1, vt: t2 }; if (thint) thint.textContent = `The top of the curve: ${num(show('len', t2, st.unit))} ${UNITS.len[st.unit]} from ${((j) + 1)}`; }
          else if (tO.mode === 'bulge') { const e3 = Math.min(sl - 0.5, Math.max(0.5, along)); O.sides[j] = { ...O.sides[j], g: 1, b: Math.round(offL * 10) / 10, e: e3 };
            if (thint) thint.textContent = `Bulge ${num(show('len', O.sides[j].b!, st.unit))} ${UNITS.len[st.unit]}, its top ${num(show('len', e3, st.unit))} ${UNITS.len[st.unit]} from ${((j) + 1)}`; }
          else { const bul = O.sides[j].g === 1 ? O.sides[j].b ?? 0 : 0; O.sides[j] = { ...O.sides[j], c: 1, s: Math.round(Math.min(40, Math.max(0.5, bul - offL)) * 10) / 10 }; if (thint) thint.textContent = `Slope width: ${num(show('len', O.sides[j].s!, st.unit))} ${UNITS.len[st.unit]}`; } }
        setOutline(v, tO.i, O.corners, O.sides, O.depths);
        box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => { const x = v[inp.dataset.k!]; if (inp.dataset.k!.startsWith(`s${tO!.i}o`) && typeof x === 'number') inp.value = num(show('len', x, st.unit)); });
        update(); return; }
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
      if (thint) thint.textContent = `Moving: point ${ringNo(f, v, Ly.i).point[j][tl.k]} · ` + [...cur, tl.len].map((x, q) => num(show('len', x - (q ? cur[q - 1] : 0), st.unit))).join(' | ') + ` ${UNITS.len[st.unit]}`;
      box.querySelectorAll<HTMLInputElement>('.ss-layers [data-k]').forEach((inp) => { const k2 = inp.dataset.k!, x = v[k2]; if (k2.startsWith(`s${Ly.i}a${j}o`) && typeof x === 'number') inp.value = num(show('len', x, st.unit)); });
      update();
    });
    const tEnd = () => { if (tl || tg2 || tO) { save(st); onChange(); if (JSON.stringify(v) !== preDrag) rebuild(); } tl = null; /* the boxes show the new numbers; a click alone keeps the card as it is */ tg2 = null; tO = null; if (thint && !thint.querySelector('[data-hyes]')) thint.textContent = EDIT() ? oIdle : tIdle; };   // a waiting "Delete point…?" stays
    topBox.addEventListener('pointerup', tEnd); topBox.addEventListener('pointercancel', tEnd);
  }
  const sideBox = box.querySelector<HTMLElement>('[data-side]'), hint = box.querySelector<HTMLElement>('[data-shint]');
  if (sideBox) {
    let mode: 'turn' | 'move' | null = null, x0 = 0, y0 = 0, v0 = 0, keys: string[] = [], start: Values = {}, what = '', room = Infinity, fl: Floor | null = null;
    let slide: { i: number; j: number; k: number; at: number[]; uA: number; uB: number; len: number } | null = null, lastT = 0, lastX = 0, lastY = 0;
    const say = (t: string) => { if (hint) hint.textContent = t; };
    const idle = 'Drag a dot up or down to change that depth (a dashed dot: up = hill, down = valley), an edge to move that edge, or a layer (or its number tab) to move the whole layer. Double-tap an edge to add a point, a point to remove it.';
    const whole = (d: number) => { const Ly = layersOf(v)[d], i = Ly.i; return Object.keys(v).filter((k2) => new RegExp(`^s${i}([dfbcw]|p\\d+|a\\d+n\\d+|od\\d+)$`).test(k2) && has0(v[k2])); };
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
        if (H2?.oc) { e.preventDefault(); if (layersOf(v)[H2.oc.i]?.lockH) { say('Sideways is locked for this layer (top view), so its points cannot be removed.'); return; } askDelete(hint, H2.oc.i, H2.oc.k, '[data-side]'); return; }
        if (E2?.oside) { const { i, k } = E2.oside, Lo = layersOf(v)[i], O = readOutline(v, i), A = O.corners[k], B = O.corners[(k + 1) % O.corners.length];
          if (Lo && !Lo.lockH) { const uA = A[0] * side.ax[0] + A[1] * side.ax[1], uB = B[0] * side.ax[0] + B[1] * side.ax[1], svg = sideBox.querySelector('svg')!, r = svg.getBoundingClientRect(), uu = side.uOf((e.clientX - r.left) / (r.width / W));
            if (Math.abs(uB - uA) > 1e-6) { e.preventDefault(); if (O.corners.length >= maxShapePts(f)) { say(`This layer has the most points it can have (${maxShapePts(f)}).`); return; }
              const tt = Math.min(0.95, Math.max(0.05, (uu - uA) / (uB - uA))); insertCorner(Lo, k, [A[0] + (B[0] - A[0]) * tt, A[1] + (B[1] - A[1]) * tt]); SEL = i; anchor = '[data-side]'; rebuild(); return; } } }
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
      const put = (d: number) => keys.forEach((k2) => { if (/a\d+h\d+$|oh\d+$/.test(k2)) { v[k2] = Math.round(((start[k2] ?? 0) + d) * 10) / 10; return; }   // a curve's height: + hill, - valley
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
    const end = () => { if (mode === 'move') { save(st); onChange(); } mode = null; sideBox.classList.remove('ss-lift', 'ss-turning'); if (!hint?.querySelector('[data-hyes]')) say(idle); };
    sideBox.addEventListener('pointerup', end); sideBox.addEventListener('pointercancel', end);
  }
  if (f && box.querySelector('[data-badd]')) bags = mountBags({ box, st, f: () => floorOf(v)!, maxH: () => { const t2 = tankCalc(v), H = t2.shape === 1 ? v.cS ?? 0 : v.H ?? 0; return H > 0 ? H - (t2.glass ? (v.gB ?? 0) / 10 : 0) : Infinity; }, onChange: () => { update(); onChange(); } });
  update();
}
