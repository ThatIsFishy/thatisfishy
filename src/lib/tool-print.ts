// Tools: "Print / save as PDF". Shows a clean sheet of the project on a CLIPBOARD (the top of the sheet under the
// clip), with "Print or save as PDF" and "Close". Printing uses the browser's own print window (where "Save as PDF"
// is one of the printers); ONLY the white sheet is printed, never the clipboard or the page around it.
import { TOOLDEFS, UNITS, fmt, num, show, type Store } from './tools';
import { noteTitle } from './tool-notes';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function sheetHtml(st: Store, names: Record<string, string>, tools: string[]) {
  const parts = tools.map((id) => {
    const t = TOOLDEFS[id];
    const rows = t ? [
      ...t.inputs.map((i) => [i.label, st.v[i.k] == null ? '–' : `${num(show(i.kind, st.v[i.k]!, st.unit))} ${UNITS[i.kind][st.unit]}`.trim(), false] as const),
      ...t.results(st.v).map((r) => [r.label, fmt(r.kind, r.value, st.unit), true] as const),
    ] : [];
    const notes = (st.notes[id] ?? []).filter((n) => n.title.trim() || n.text.trim());
    return `<section class="ps-tool"><h2>${esc(names[id] ?? id)}</h2>${rows.length ? `<table>${rows.map(([a, b, res]) => `<tr class="${res ? 'res' : ''}"><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>` : '<p class="ps-soon">Coming soon</p>'}${notes.map((n) => `<div class="ps-note"><b>✎ ${esc(noteTitle(n))}</b>${n.text.trim() ? `<br>${esc(n.text).replace(/\n/g, '<br>')}` : ''}</div>`).join('')}</section>`;
  }).join('');
  return `<div class="ps-sheet"><header><div><h1>${esc(st.name.trim() || 'My project')}</h1><p>That Is Fishy · Tools · ${today()}</p></div><img src="/logo.svg" alt="" width="58" height="46"></header>${parts || '<p>No tools chosen yet.</p>'}<footer>thatisfishy.com/tools</footer></div>`;
}

export function openPrint(st: Store, names: Record<string, string>, tools: string[]) {
  document.querySelector('.ps-overlay')?.remove();
  const o = document.createElement('div');
  o.className = 'ps-overlay'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Print or save as PDF');
  o.innerHTML = `<div class="ps-inner"><div class="ps-bar"><button type="button" class="btn" data-ps-print>Print or save as PDF</button><button type="button" class="btn alt" data-ps-close>Close</button></div>
    <div class="ps-board"><span class="ps-clip" aria-hidden="true"></span>${sheetHtml(st, names, tools)}</div>
    <p class="ps-hint">In the print window, choose "Save as PDF" as the printer to keep it as a file.</p></div>`;
  document.body.appendChild(o); document.documentElement.classList.add('ps-open');
  const close = () => { o.remove(); document.documentElement.classList.remove('ps-open'); };
  o.querySelector('[data-ps-close]')!.addEventListener('click', close);
  o.querySelector('[data-ps-print]')!.addEventListener('click', () => print());
  o.addEventListener('click', (e) => { if (e.target === o) close(); });
  addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', k); } });
  o.querySelector<HTMLElement>('[data-ps-print]')!.focus();
}
