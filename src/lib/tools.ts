// Tools: the shared "engine" for the tool pages (/tools/<id>/ and /tools/multiple/).
// - Values are kept in METRIC; what the visitor sees and types follows the Metric / Imperial switch,
//   so switching changes every value on the page, typed ones too.
// - Everything stays in the visitor's own browser (no accounts): typed values, the chosen tools and the
//   units are remembered there, so "Use with other tools" and coming back later keep them.
// - Each tool lists its inputs and results here. A tool that is not listed in TOOLDEFS shows "Coming soon".
//   The final formulas follow the owner's spreadsheet (fish.ods); every tool is checked before it is added.

import { renderSize, tankCalc, SHAPES } from './tool-size';
import { renderSubstrate, subCalc, TYPES as SUBTYPES } from './tool-substrate';
export type Kind = 'len' | 'thick' | 'temp' | 'vol' | 'mass' | 'conc' | 'pow' | 'pct' | 'flow' | 'num';
export type Unit = 'm' | 'i';
type UnitDef = { m: string; i: string; to: (v: number) => number; from: (v: number) => number; dm: number; di: number };
export const UNITS: Record<Kind, UnitDef> = {
  len:   { m: 'cm', i: 'in', to: (v) => v / 2.54, from: (v) => v * 2.54, dm: 1, di: 1 },
  thick: { m: 'mm', i: 'in', to: (v) => v / 25.4, from: (v) => v * 25.4, dm: 0, di: 2 },
  temp:  { m: '°C', i: '°F', to: (v) => (v * 9) / 5 + 32, from: (v) => ((v - 32) * 5) / 9, dm: 1, di: 0 },
  vol:   { m: 'L', i: 'gal', to: (v) => v / 3.78541, from: (v) => v * 3.78541, dm: 1, di: 1 },
  mass:  { m: 'kg', i: 'lb', to: (v) => v * 2.20462, from: (v) => v / 2.20462, dm: 1, di: 0 },
  conc:  { m: 'mg/l', i: 'ppm', to: (v) => v, from: (v) => v, dm: 1, di: 1 },
  pow:   { m: 'W', i: 'W', to: (v) => v, from: (v) => v, dm: 0, di: 0 },
  pct:   { m: '%', i: '%', to: (v) => v, from: (v) => v, dm: 0, di: 0 },
  flow:  { m: 'L/h', i: 'gal/h', to: (v) => v / 3.78541, from: (v) => v * 3.78541, dm: 0, di: 0 },
  num:   { m: '', i: '', to: (v) => v, from: (v) => v, dm: 1, di: 1 },
};

// from: the tool that owns this value (e.g. 'size' for the tank size). When that tool is on the disc too,
// the value is shown read-only here with "from <tool>" and is changed in its own tool.
type Input = { k: string; label: string; kind: Kind };
// unit: an own word after the number (for 'num' results, e.g. "times per hour"); d: decimals for 'num'
type Result = { label: string; value: number | null; kind: Kind; unit?: string; d?: number };
export type ToolDef = {
  inputs: Input[];
  results: (v: Values) => Result[];
  summary: (v: Values, u: Unit) => [string, string, boolean?][]; // the short lines in "Your project": label, value, main result?
  sample?: boolean;   // a SAMPLE for testing: example formulas, not final (shows a note)
};
export type Values = Record<string, number | undefined>;

const has = (...n: (number | undefined)[]) => n.every((x) => typeof x === 'number' && isFinite(x) && x > 0);
// the water volume of the tank (Tank size: shape, glass, water level); other tools use it
export const volume = (v: Values) => { const t = tankCalc(v); return t.water ?? (v.tShape === undefined && has(v.L, v.W, v.H) ? (v.L! * v.W! * v.H!) / 1000 : null); };

export const TOOLDEFS: Record<string, ToolDef> = {
  // Tank size (his design, 17 Dec): its own card in src/lib/tool-size.ts (shapes, glass, water level, drawing).
  // inputs here only list the main measurements for the download sheet; the card itself is built there.
  size: {
    inputs: [
      { k: 'L', label: 'Length', kind: 'len' },
      { k: 'W', label: 'Width', kind: 'len' },
      { k: 'H', label: 'Height', kind: 'len' },
    ],
    results: (v) => { const t = tankCalc(v); return [
      ...(t.box !== undefined ? [{ label: 'Box volume (outside)', value: t.box, kind: 'vol' as Kind }] : []),
      ...(t.inside !== undefined ? [{ label: 'Inside volume (without the glass)', value: t.inside, kind: 'vol' as Kind }] : []),
      { label: 'Water volume', value: t.water ?? null, kind: 'vol' },
      { label: 'Water weight (about)', value: t.weight ?? null, kind: 'mass' },
    ]; },
    summary: (v, u) => { const t = tankCalc(v); return [
      ['Shape', SHAPES[t.shape] ?? '–'],
      ['Water volume', fmt('vol', t.water ?? null, u), true],
    ]; },
  },
  // Substrate (his design, 17 Dec, step 1): its own card in src/lib/tool-substrate.ts
  substrate: {
    inputs: [],
    results: (v) => { const S = subCalc(v); return S.litres === undefined ? [] : [
      { label: 'Substrate', value: S.litres, kind: 'vol' as Kind }, { label: 'Dry weight (about)', value: S.dry!, kind: 'mass' as Kind }, { label: 'Wet weight (about)', value: S.wet!, kind: 'mass' as Kind },
      ...(S.waterLeft !== undefined ? [{ label: 'Total water in the tank (swimming space + water in the substrate)', value: S.waterLeft, kind: 'vol' as Kind }, { label: 'Swimming space for the fish (about)', value: S.swim!, kind: 'vol' as Kind }] : []),
    ]; },
    summary: (v, u) => { const S = subCalc(v, u); return [
      ['Layers', S.layers.map((L) => SUBTYPES[L.type].name.toLowerCase()).join(', ')],
      ['Substrate', fmt('vol', S.litres ?? null, u), true],
      ['Dry weight', fmt('mass', S.dry ?? null, u)],
    ]; },
  },
  ...SAMPLES(),
};
export const READY = Object.keys(TOOLDEFS);
export const SAMPLE_IDS = READY.filter((id) => TOOLDEFS[id].sample);

// ----- SAMPLE tools (16 Dec, for testing the frame): EXAMPLE formulas, NOT final. Each one is checked against
// the owner's spreadsheet and a source before it becomes a real tool (then "sample" is removed). -----
function SAMPLES(): Record<string, ToolDef> {
  const size: Input[] = [
    { k: 'L', label: 'Length', kind: 'len' },
    { k: 'W', label: 'Width', kind: 'len' },
    { k: 'H', label: 'Height', kind: 'len' },
  ];
  const r = (label: string, value: number | null, kind: Kind, unit?: string, d?: number): Result => ({ label, value, kind, unit, d });
  const ok = (x: number | null | undefined) => (typeof x === 'number' && isFinite(x) ? x : null);
  const subL = (v: Values) => (has(v.L, v.W, v.subD) ? (v.L! * v.W! * v.subD!) / 1000 : null);
  const glassKg = (v: Values) => (has(v.L, v.W, v.H, v.glass) ? ((2 * v.L! * v.H! + 2 * v.W! * v.H! + v.L! * v.W!) * (v.glass! / 10) * 2.5) / 1000 : null);
  const HEATERS = [25, 50, 75, 100, 150, 200, 300];
  const heatW = (v: Values) => { const L = volume(v); return L != null && typeof v.room === 'number' && typeof v.temp === 'number' ? Math.max(0, (L * (v.temp - v.room)) / 5) : null; };
  const pct = (v: Values) => (has(v.no3, v.no3t) ? Math.max(0, Math.min(100, (1 - v.no3t! / v.no3!) * 100)) : null);
  const kwh = (v: Values) => {
    const e = (w?: number, h?: number) => (typeof w === 'number' && typeof h === 'number' ? (w * h * 30.4) / 1000 : 0);
    const t = e(v.wLight, v.hLight) + e(v.wHeat, v.hHeat) + e(v.wFilter, 24);
    return t > 0 ? t : null;
  };
  return {
    'water-change': { sample: true, inputs: [...size, { k: 'no3', label: 'Nitrate now', kind: 'conc' }, { k: 'no3t', label: 'Nitrate target', kind: 'conc' }],
      results: (v) => { const p = pct(v), L = volume(v); return [r('Change', p, 'pct'), r('That is', p != null && L != null ? (L * p) / 100 : null, 'vol')]; },
      summary: (v, u) => { const p = pct(v), L = volume(v); return [['Nitrate', has(v.no3, v.no3t) ? `${num(v.no3!)} → ${num(v.no3t!)} mg/l` : '–'], ['Change', fmt('vol', p != null && L != null ? (L * p) / 100 : null, u), true]]; } },
    weight: { sample: true, inputs: [...size, { k: 'glass', label: 'Glass thickness', kind: 'thick' }, { k: 'subD', label: 'Substrate depth', kind: 'len' }],
      results: (v) => { const w = volume(v), g = glassKg(v), s = subL(v) ?? 0; return [r('Water', w, 'mass'), r('Glass', g, 'mass'), r('Substrate', subL(v), 'mass'), r('Total', w != null && g != null ? w + g + s : null, 'mass')]; },
      summary: (v, u) => { const w = volume(v), g = glassKg(v); return [['Glass', fmt('thick', v.glass, u)], ['Total weight', fmt('mass', w != null && g != null ? w + g + (subL(v) ?? 0) : null, u), true]]; } },
    heater: { sample: true, inputs: [...size, { k: 'room', label: 'Room temperature (coldest)', kind: 'temp' }, { k: 'temp', label: 'Tank temperature', kind: 'temp' }],
      results: (v) => { const w = heatW(v); return [r('Needed', w, 'pow'), r('Heater to buy', w == null ? null : HEATERS.find((x) => x >= w) ?? 300, 'pow')]; },
      summary: (v, u) => { const w = heatW(v); return [['Room / tank', typeof v.room === 'number' && typeof v.temp === 'number' ? `${num(show('temp', v.room, u))} / ${fmt('temp', v.temp, u)}` : '–'], ['Heater', w == null ? '–' : `${HEATERS.find((x) => x >= w) ?? 300} W`, true]]; } },
    filter: { sample: true, inputs: [...size, { k: 'flow', label: 'Filter flow (from the box)', kind: 'flow' }],
      results: (v) => { const L = volume(v); const t = L && v.flow ? v.flow / L : null; return [r('Turns the water over', t, 'num', 'times per hour'), r('Advice (planted tank)', L ? L * 5 : null, 'flow')]; },
      summary: (v, u) => { const L = volume(v); const t = L && v.flow ? v.flow / L : null; return [['Flow', fmt('flow', v.flow, u)], ['Turnover', t == null ? '–' : `${num(Math.round(t * 10) / 10)} × per hour`, true]]; } },
    units: { sample: true, inputs: [{ k: 'dh', label: 'Hardness (°dH: GH or KH)', kind: 'num' }],
      results: (v) => [r('In ppm (mg/l CaCO₃)', has(v.dh) ? v.dh! * 17.848 : null, 'num', 'ppm', 0), r('In mmol/l', has(v.dh) ? v.dh! * 0.1783 : null, 'num', 'mmol/l', 2)],
      summary: (v) => [['Hardness', has(v.dh) ? `${num(v.dh!)} °dH` : '–'], ['In ppm', has(v.dh) ? `${num(Math.round(v.dh! * 17.848))} ppm` : '–', true]] },
    co2: { sample: true, inputs: [{ k: 'ph', label: 'pH', kind: 'num' }, { k: 'kh', label: 'KH (°dH)', kind: 'num' }],
      results: (v) => { const c = has(v.ph, v.kh) ? 3 * v.kh! * 10 ** (7 - v.ph!) : null; return [r('CO2 (estimate)', ok(c), 'num', 'mg/l', 0), r('Aim for planted tanks', 25, 'num', 'mg/l (about 20 to 30)', 0)]; },
      summary: (v) => { const c = has(v.ph, v.kh) ? 3 * v.kh! * 10 ** (7 - v.ph!) : null; return [['pH / KH', has(v.ph, v.kh) ? `${num(v.ph!)} / ${num(v.kh!)}` : '–'], ['CO2', c == null ? '–' : `${num(Math.round(c))} mg/l`, true]]; } },
    electricity: { sample: true, inputs: [
        { k: 'wLight', label: 'Light (watts)', kind: 'num' }, { k: 'hLight', label: 'Light hours per day', kind: 'num' },
        { k: 'wHeat', label: 'Heater (watts)', kind: 'num' }, { k: 'hHeat', label: 'Heater hours per day (about)', kind: 'num' },
        { k: 'wFilter', label: 'Filter (watts, all day)', kind: 'num' }, { k: 'price', label: 'Price per kWh (your currency)', kind: 'num' }],
      results: (v) => { const k = kwh(v); return [r('Energy per month', k, 'num', 'kWh', 1), r('Cost per month', k != null && has(v.price) ? k * v.price! : null, 'num', '(your currency)', 2)]; },
      summary: (v) => { const k = kwh(v); return [['Per month', k == null ? '–' : `${num(Math.round(k * 10) / 10)} kWh`], ['Cost', k != null && has(v.price) ? num(Math.round(k * v.price! * 100) / 100) : '–', true]]; } },
    fertiliser: { sample: true, inputs: [...size, { k: 'addNo3', label: 'Nitrate to add per dose', kind: 'conc' }],
      results: (v) => { const L = volume(v); const g = L != null && has(v.addNo3) ? (v.addNo3! * L) / 1000 / 0.613 : null; return [r('KNO₃ (potassium nitrate)', g, 'num', 'g per dose', 2)]; },
      summary: (v) => { const L = volume(v); const g = L != null && has(v.addNo3) ? (v.addNo3! * L) / 1000 / 0.613 : null; return [['Nitrate per dose', has(v.addNo3) ? `${num(v.addNo3!)} mg/l` : '–'], ['KNO₃', g == null ? '–' : `${num(Math.round(g * 100) / 100)} g`, true]]; } },
  };
}

// ----- remembering (the visitor's own browser) -----
// A visitor's note on a tool: own title, text, open/folded on the card and on the whiteboard.
export type Note = { id: string; title: string; text: string; open: boolean; wb: boolean };
// Floating notes (disc page, computers): the stack at the side (above the Tips board) and free stacks on the screen.
export type Float = { side: string[]; groups: { x: number; y: number; ids: string[] }[] };
export type Store = { unit: Unit; v: Values; chosen: string[]; cur: number; name: string; notes: Record<string, Note[]>; float: Float };
const KEY = 'fishy-tools';
// ⚠ TEMPORARY TEST VALUES (his wish, 19 Dec, while he tests Substrate): an empty tank starts as his test tank
// (rectangular 55 × 35 × 35 cm, measured with the glass, side glass 6 mm, bottom glass 10 mm, 2 cm empty space).
// DELETE this block and its two uses below when he says Substrate is done (pre-publish checklist).
const TEST_TANK: Values = { tShape: 0, L: 55, W: 35, H: 35, tGlass: 1, gS: 6, gB: 10, lvl: 2 };
const withTestTank = (v: Values): Values => (['L', 'W', 'H', 'cS', 'cD', 'kA', 'bL', 'tVol', 's1'].some((k) => v[k] !== undefined) ? v : { ...TEST_TANK, ...v });
export const emptyFloat = (): Float => ({ side: [], groups: [] });
export function load(): Store {
  const base: Store = { unit: 'm', v: {}, chosen: [], cur: 0, name: '', notes: {}, float: emptyFloat() };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    const f = s.float && Array.isArray(s.float.side) && Array.isArray(s.float.groups) ? s.float : emptyFloat();
    return { ...base, ...s, v: withTestTank({ ...(s.v || {}) }), chosen: Array.isArray(s.chosen) ? s.chosen : [], name: typeof s.name === 'string' ? s.name : '',
      notes: s.notes && typeof s.notes === 'object' ? s.notes : {}, float: f };
  } catch { return { ...base, v: withTestTank({}) }; }
}
// "Start again": everything goes, except the Metric / Imperial choice
export function reset(st: Store) { const u = st.unit; Object.assign(st, { unit: u, v: withTestTank({}), chosen: [], cur: 0, name: '', notes: {}, float: emptyFloat() }); save(st); }   // ⚠ TEMP test tank
export function save(s: Store) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }

// ----- showing values -----
const round = (x: number, d: number) => { const f = 10 ** d; return Math.round(x * f) / f; };
export function show(kind: Kind, metric: number, unit: Unit) {
  const u = UNITS[kind];
  return unit === 'i' ? round(u.to(metric), u.di) : round(metric, u.dm);
}
// Numbers on screen: a point for decimals and an unbreakable space between thousands: 1 127.5
export function num(n: number) {
  const [i, d] = String(Math.abs(n)).split('.');
  return `${n < 0 ? '−' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')}${d ? '.' + d : ''}`;
}
// What the visitor types (or a text cell in an uploaded file): a point OR a comma for decimals, spaces
// between thousands are fine. 80.5 = 80,5 = eighty and a half; 1 200 = 1200. With both a point and a comma
// (1.200,5 or 1,200.5) the last one is the decimal separator. Anything else is not a number.
export function parseNum(raw: unknown): number | undefined {
  if (typeof raw === 'number') return isFinite(raw) ? raw : undefined;
  let t = String(raw ?? '').replace(/[\s\u00A0\u202F']/g, '');
  if (!t) return undefined;
  const last = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  if (t.includes('.') && t.includes(',')) t = t.slice(0, last).replace(/[.,]/g, '') + '.' + t.slice(last + 1);
  else if ((t.match(/,/g) || []).length === 1) t = t.replace(',', '.');
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return undefined;
  const n = Number(t);
  return isFinite(n) ? n : undefined;
}
export function fmt(kind: Kind, metric: number | null | undefined, unit: Unit) {
  if (metric == null || !isFinite(metric)) return '–';
  const u = UNITS[kind]; const sym = u[unit];
  return `${num(show(kind, metric, unit))}${sym ? (sym === '%' ? '' : '\u00A0') + sym : ''}`;
}
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// The values and results of one tool, built into `box`. onChange runs after every typed change.
export type ToolCtx = { strip?: string; redraw?: () => void };
export function renderTool(box: HTMLElement, id: string, st: Store, name: string, onChange: () => void, numbered = false, ctx: ToolCtx = {}) {
  if (id === 'size') return renderSize(box, st, name, onChange, ctx);   // Tank size has its own card
  if (id === 'substrate') return renderSubstrate(box, st, name, onChange, ctx);
  const t = TOOLDEFS[id];
  if (!t) { box.innerHTML = `${numbered ? '' : `<h2 class="tl-name">${esc(name)}</h2>`}<p class="tl-soon-text">This tool is coming soon.</p>`; return; }
  // (a tool that is coming soon cannot be chosen any more, see "Choose your tools"; this only shows for old saved projects)
  const show1 = (r: Result) => r.value == null || !isFinite(r.value) ? '–' : r.unit != null ? `${num(Math.round(r.value * 10 ** (r.d ?? 1)) / 10 ** (r.d ?? 1))}\u00A0${r.unit}` : fmt(r.kind, r.value, st.unit);
  const results = () => t.results(st.v).map((r) => `<p><span>${esc(r.label)}</span><b>${esc(show1(r))}</b></p>`).join('');
  const sampleNote = t.sample ? '<p class="tl-sample">Sample for testing: example formulas, not final.</p>' : '';
  const inputs = t.inputs.map((i) => {
    const u = UNITS[i.kind][st.unit];
    const val = st.v[i.k];
    const v = `value="${val == null ? '' : num(show(i.kind, val, st.unit))}"`;
    // shared values (his choice, 17 Dec): a value with the same key (length, width, height, substrate depth…) is ONE value;
    // it can be changed in every tool that uses it, and the other tools show the change at once. No "from" label.
    return `<div><label for="in-${i.k}">${esc(i.label)}${u ? ` (${u})` : ''}</label><input id="in-${i.k}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="${i.k}" data-kind="${i.kind}" ${v}></div>`;
  }).join('');
  box.innerHTML = numbered
    ? `${sampleNote}<h2 class="lab-h"><b>1.</b> Your values</h2><div class="icard tl-box"><div class="tl-in">${inputs}</div></div><h2 class="lab-h"><b>2.</b> Results</h2><div class="icard tl-box tl-out" data-out>${results()}</div>`
    : `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2>${sampleNote}<div class="tl-in">${inputs}</div><div class="tl-out" data-out>${results()}</div>`;
  box.querySelectorAll<HTMLInputElement>('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
    const kind = inp.dataset.kind as Kind;
    const n = parseNum(inp.value);
    const bad = inp.value.trim() !== '' && (n == null || n < 0);
    inp.toggleAttribute('aria-invalid', bad);   // shown with a warm border: not a number
    st.v[inp.dataset.k!] = n == null || n < 0 ? undefined : st.unit === 'i' ? UNITS[kind].from(n) : n;
    box.querySelector('[data-out]')!.innerHTML = results();
    save(st); onChange();
  }));
}
