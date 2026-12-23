// Tools: Download / Upload with SheetJS (installed from its own website, cdn.sheetjs.com).
// SheetJS is loaded only when the visitor clicks a button, so the pages stay fast.
//
// The downloaded file (fishy-tools.xlsx) opens in Excel and LibreOffice Calc:
//   - sheet "My project": one row per value, readable (Tool, What, Value, Unit), in the visitor's units;
//   - sheet "Notes": the visitor's notes (Tool, Title, Note);
//   - sheet "Data": the same values in metric, the project name and the tools, for the site to read back exactly.
// The file is named after the project ("My 60 L tank" → my-60-l-tank.xlsx; no name → fishy-tools.xlsx).
// Upload reads .xlsx, .ods or .csv. It is forgiving: it uses "Data" when it is there, otherwise the rows of
// "My project" (Tool / What / Value / Unit, units converted), and it says clearly what it used and what not.
import { TOOLDEFS, UNITS, show, save, parseNum, type Store, type Kind, type Note } from './tools';

type Row = { tool: string; what: string; value: number; unit: string };
const UNIT_TO: Record<string, { kind: Kind; imperial: boolean }> = {};
(Object.keys(UNITS) as Kind[]).forEach((k) => {
  const u = UNITS[k];
  if (u.m) UNIT_TO[u.m.toLowerCase()] ??= { kind: k, imperial: false };
  if (u.i && u.i !== u.m) UNIT_TO[u.i.toLowerCase()] ??= { kind: k, imperial: true };
});

// every value of every tool, with the tool and input it belongs to
function allInputs(names: Record<string, string>) {
  const list: { tool: string; toolName: string; k: string; label: string; kind: Kind }[] = [];
  const seen = new Set<string>();
  for (const [id, t] of Object.entries(TOOLDEFS)) for (const i of t.inputs) {
    if (seen.has(i.k)) continue; seen.add(i.k);
    list.push({ tool: id, toolName: names[id] ?? id, k: i.k, label: i.label, kind: i.kind });
  }
  return list;
}

export const fileName = (st: Store) => {
  const slug = st.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'fishy-tools'}.xlsx`;
};
export async function download(st: Store, names: Record<string, string>, toolIds: string[]) {
  const XLSX = await import('xlsx');
  const inputs = allInputs(names).filter((i) => toolIds.includes(i.tool) || st.v[i.k] != null);
  const rows: (string | number)[][] = [['Tool', 'What', 'Value', 'Unit']];
  for (const i of inputs) {
    const v = st.v[i.k];
    rows.push([i.toolName, i.label, v == null ? '' : show(i.kind, v, st.unit), UNITS[i.kind][st.unit]]);
  }
  // the results too, so the file is a complete record (the site works them out again on upload)
  for (const id of toolIds) {
    const t = TOOLDEFS[id]; if (!t) continue;
    for (const r of t.results(st.v)) rows.push([names[id] ?? id, `${r.label} (result)`, r.value == null ? '' : show(r.kind, r.value, st.unit), UNITS[r.kind][st.unit]]);
  }
  const data: (string | number)[][] = [['key', 'metric value'], ['units', st.unit], ['tools', toolIds.join(' ')], ['name', st.name]];
  for (const [k, v] of Object.entries(st.v)) if (typeof v === 'number' && isFinite(v)) data.push([k, v]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 22 }, { wch: 26 }, { wch: 12 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, ws, 'My project');
  const notes: string[][] = [['Tool', 'Title', 'Note']];
  for (const [id, list] of Object.entries(st.notes)) for (const n of list) if (n.title.trim() || n.text.trim()) notes.push([names[id] ?? id, n.title, n.text]);
  const wsn = XLSX.utils.aoa_to_sheet(notes); wsn['!cols'] = [{ wch: 22 }, { wch: 28 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsn, 'Notes');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Data');
  XLSX.writeFile(wb, fileName(st));
}

// Returns a short message for the visitor. Changes st (values, units, tools) when something was read.
export async function upload(file: File, st: Store, names: Record<string, string>): Promise<{ ok: boolean; msg: string; tools?: string[] }> {
  if (file.size > 5 * 1024 * 1024) return { ok: false, msg: 'This file is too big. Please choose a file smaller than 5 MB.' };
  const XLSX = await import('xlsx');
  let wb;
  try { wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); }
  catch { return { ok: false, msg: 'This file could not be read. Please choose an Excel (.xlsx), LibreOffice (.ods) or .csv file.' }; }
  const got: Record<string, number> = {}; let skipped = 0; let tools: string[] | undefined; let unit = st.unit; let name: string | undefined;

  // 1. the "Data" sheet from a file downloaded here: exact metric values
  const data = wb.Sheets['Data'];
  if (data) {
    for (const r of XLSX.utils.sheet_to_json<(string | number)[]>(data, { header: 1 })) {
      const k = String(r[0] ?? '').trim(); const v = r[1];
      if (k === 'units' && (v === 'm' || v === 'i')) unit = v;
      else if (k === 'tools') tools = String(v ?? '').split(/\s+/).filter((id) => id in names);
      else if (k === 'name') name = String(v ?? '').slice(0, 60);
      // our own file: every stored value comes back (also layers and bags; some are below 0, e.g. a valley or a turned bag)
      else if (k !== 'key' && /^[A-Za-z][A-Za-z0-9]{0,15}$/.test(k) && parseNum(v) != null && Math.abs(parseNum(v)!) < 1e6 && (!/(N$)/.test(k) || (parseNum(v)! >= 0 && parseNum(v)! <= 100))) got[k] = parseNum(v)!;
      else if (k && k !== 'key') skipped++;
    }
  } else {
    // 2. any sheet with rows like: Tool | What | Value | Unit (the visitor's own sheet, or an edited "My project")
    const inputs = allInputs(names);
    const sheet = wb.Sheets['My project'] ?? wb.Sheets[wb.SheetNames[0]];
    for (const r of XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 })) {
      const what = String(r[1] ?? '').trim().toLowerCase();
      if (!what || what === 'what' || what.endsWith('(result)')) continue;
      const tool = String(r[0] ?? '').trim().toLowerCase();
      const value = parseNum(r[2]) ?? NaN;
      const unitTxt = String(r[3] ?? '').trim().toLowerCase();
      const inp = inputs.find((i) => i.label.toLowerCase() === what && (!tool || i.toolName.toLowerCase() === tool)) ?? inputs.find((i) => i.label.toLowerCase() === what);
      if (!inp || !isFinite(value) || value < 0) { skipped++; continue; }
      const u = UNIT_TO[unitTxt];
      if (unitTxt && (!u || u.kind !== inp.kind)) { skipped++; continue; }
      got[inp.k] = u?.imperial ? UNITS[inp.kind].from(value) : value;
    }
  }
  // the notes (sheet "Notes": Tool, Title, Note); the tool may be its name or its id
  const newNotes: Record<string, Note[]> = {};
  const ns = wb.Sheets['Notes'];
  if (ns) for (const r of XLSX.utils.sheet_to_json<(string | number)[]>(ns, { header: 1 }).slice(1)) {
    const t = String(r[0] ?? '').trim(); const id = Object.keys(names).find((k) => k === t || names[k].toLowerCase() === t.toLowerCase());
    const title = String(r[1] ?? '').slice(0, 80), text = String(r[2] ?? '').slice(0, 4000);
    if (!id || !(title.trim() || text.trim())) continue;
    (newNotes[id] ??= []).push({ id: Math.random().toString(36).slice(2, 9), title, text, open: false, wb: false });
  }
  const nn = Object.values(newNotes).reduce((a, l) => a + l.length, 0);
  const n = Object.keys(got).length;
  if (!n && !nn) return { ok: false, msg: 'No values in this file fit the tools. Use a file downloaded here, or rows with Tool, What, Value and Unit.' };
  // the file's substrate replaces the one here, so no old layer or bag stays behind
  if (data && Object.keys(got).some((k) => /^(s\d+[a-z]|bg)/.test(k))) Object.keys(st.v).forEach((k) => { if (/^(sN$|s\d+[a-z]|bg)/.test(k)) delete st.v[k]; });
  Object.assign(st.v, got); st.unit = unit; if (name !== undefined) st.name = name;
  if (nn) { st.notes = newNotes; st.float = { side: [], groups: [] }; }
  save(st);
  return { ok: true, msg: `${n} value${n === 1 ? '' : 's'}${nn ? ` and ${nn} note${nn === 1 ? '' : 's'}` : ''} loaded.${skipped ? ` ${skipped} row${skipped === 1 ? ' did' : 's did'} not fit and ${skipped === 1 ? 'was' : 'were'} left out.` : ''}`, tools };
}

// Wires the two buttons (data-upload, data-download), the hidden file input and the message line (data-filemsg).
export function setupFiles(st: Store, names: Record<string, string>, toolIds: () => string[], after: (tools?: string[]) => void) {
  const msg = document.querySelector<HTMLElement>('[data-filemsg]');
  const say = (t: string, ok = true) => { if (msg) { msg.textContent = t; msg.dataset.ok = String(ok); msg.hidden = false; } };
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.xlsx,.xls,.ods,.csv'; input.hidden = true; document.body.appendChild(input);
  document.querySelectorAll<HTMLButtonElement>('[data-upload]').forEach((b) => b.addEventListener('click', () => input.click()));
  input.addEventListener('change', async () => {
    const f = input.files?.[0]; input.value = ''; if (!f) return;
    say('Reading the file…');
    try { const r = await upload(f, st, names); say(r.msg, r.ok); if (r.ok) after(r.tools); }
    catch { say('Something went wrong while reading the file. Please try again.', false); }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-download]').forEach((b) => b.addEventListener('click', async () => {
    try { await download(st, names, toolIds()); say(`Your file is downloaded: ${fileName(st)}. Upload it here later to continue.`); }
    catch { say('The file could not be made. Please try again.', false); }
  }));
}
