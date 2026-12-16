// Tools: the shared "engine" for the tool pages (/tools/<id>/ and /tools/multiple/).
// - Values are kept in METRIC; what the visitor sees and types follows the Metric / Imperial switch,
//   so switching changes every value on the page, typed ones too.
// - Everything stays in the visitor's own browser (no accounts): typed values, the chosen tools and the
//   units are remembered there, so "Use with other tools" and coming back later keep them.
// - Each tool lists its inputs and results here. A tool that is not listed in TOOLDEFS shows "Coming soon".
//   The final formulas follow the owner's spreadsheet (fish.ods); every tool is checked before it is added.

export type Kind = 'len' | 'thick' | 'temp' | 'vol' | 'mass' | 'conc' | 'pow' | 'pct' | 'num';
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
  num:   { m: '', i: '', to: (v) => v, from: (v) => v, dm: 1, di: 1 },
};

// from: the tool that owns this value (e.g. 'size' for the tank size). When that tool is on the disc too,
// the value is shown read-only here with "from <tool>" and is changed in its own tool.
type Input = { k: string; label: string; kind: Kind; from?: string };
type Result = { label: string; value: number | null; kind: Kind };
export type ToolDef = {
  inputs: Input[];
  results: (v: Values) => Result[];
  summary: (v: Values, u: Unit) => [string, string, boolean?][]; // the short lines in "Your project": label, value, main result?
};
export type Values = Record<string, number | undefined>;

const has = (...n: (number | undefined)[]) => n.every((x) => typeof x === 'number' && isFinite(x) && x > 0);
export const volume = (v: Values) => (has(v.L, v.W, v.H) ? (v.L! * v.W! * v.H!) / 1000 : null);

export const TOOLDEFS: Record<string, ToolDef> = {
  // Tank size: the volume from the inside length, width and height.
  size: {
    inputs: [
      { k: 'L', label: 'Length', kind: 'len' },
      { k: 'W', label: 'Width', kind: 'len' },
      { k: 'H', label: 'Height', kind: 'len' },
    ],
    results: (v) => [{ label: 'Volume', value: volume(v), kind: 'vol' }],
    summary: (v, u) => [
      ['Size', has(v.L, v.W, v.H) ? `${num(show('len', v.L!, u))} × ${num(show('len', v.W!, u))} × ${num(show('len', v.H!, u))} ${UNITS.len[u]}` : '–'],
      ['Volume', fmt('vol', volume(v), u), true],
    ],
  },
};
export const READY = Object.keys(TOOLDEFS);

// ----- remembering (the visitor's own browser) -----
// A visitor's note on a tool: own title, text, open/folded on the card and on the whiteboard.
export type Note = { id: string; title: string; text: string; open: boolean; wb: boolean };
// Floating notes (disc page, computers): the stack at the side (above the Tips board) and free stacks on the screen.
export type Float = { side: string[]; groups: { x: number; y: number; ids: string[] }[] };
export type Store = { unit: Unit; v: Values; chosen: string[]; cur: number; name: string; notes: Record<string, Note[]>; float: Float };
const KEY = 'fishy-tools';
export const emptyFloat = (): Float => ({ side: [], groups: [] });
export function load(): Store {
  const base: Store = { unit: 'm', v: {}, chosen: [], cur: 0, name: '', notes: {}, float: emptyFloat() };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    const f = s.float && Array.isArray(s.float.side) && Array.isArray(s.float.groups) ? s.float : emptyFloat();
    return { ...base, ...s, v: { ...(s.v || {}) }, chosen: Array.isArray(s.chosen) ? s.chosen : [], name: typeof s.name === 'string' ? s.name : '',
      notes: s.notes && typeof s.notes === 'object' ? s.notes : {}, float: f };
  } catch { return base; }
}
// "Start again": everything goes, except the Metric / Imperial choice
export function reset(st: Store) { const u = st.unit; Object.assign(st, { unit: u, v: {}, chosen: [], cur: 0, name: '', notes: {}, float: emptyFloat() }); save(st); }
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
export type ToolCtx = { owners?: string[]; names?: Record<string, string>; strip?: string };
export function renderTool(box: HTMLElement, id: string, st: Store, name: string, onChange: () => void, numbered = false, ctx: ToolCtx = {}) {
  const t = TOOLDEFS[id];
  if (!t) { box.innerHTML = `${numbered ? '' : `<h2 class="tl-name">${esc(name)}</h2>`}<p class="tl-soon-text">This tool is coming soon.</p>`; return; }
  // (a tool that is coming soon cannot be chosen any more, see "Choose your tools"; this only shows for old saved projects)
  const results = () => t.results(st.v).map((r) => `<p><span>${esc(r.label)}</span><b>${fmt(r.kind, r.value, st.unit)}</b></p>`).join('');
  const inputs = t.inputs.map((i) => {
    const u = UNITS[i.kind][st.unit];
    const val = st.v[i.k];
    const owned = i.from && i.from !== id && ctx.owners?.includes(i.from);
    const v = `value="${val == null ? '' : num(show(i.kind, val, st.unit))}"`;
    return owned
      ? `<div class="tl-shared"><label for="in-${i.k}">${esc(i.label)}${u ? ` (${u})` : ''}</label><input id="in-${i.k}" type="text" readonly ${v}><button type="button" class="tl-from" data-goto="${i.from}">↗ from ${esc(ctx.names?.[i.from!] ?? i.from!)}</button></div>`
      : `<div><label for="in-${i.k}">${esc(i.label)}${u ? ` (${u})` : ''}</label><input id="in-${i.k}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-k="${i.k}" data-kind="${i.kind}" ${v}></div>`;
  }).join('');
  box.innerHTML = numbered
    ? `<h2 class="lab-h"><b>1.</b> Your values</h2><div class="icard tl-box"><div class="tl-in">${inputs}</div></div><h2 class="lab-h"><b>2.</b> Results</h2><div class="icard tl-box tl-out" data-out>${results()}</div>`
    : `<h2 class="tl-name">${esc(name)}${ctx.strip ?? ''}</h2><div class="tl-in">${inputs}</div><div class="tl-out" data-out>${results()}</div>`;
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
