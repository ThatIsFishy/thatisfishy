// Tools: the visitor's own notes.
// - On the tool's card: "✎ Add a note"; each note has its own title (empty = "My note"), the ▾ / ▸ arrow folds it,
//   "Delete note" (bottom right) asks first. On the disc page (computers) also "↗ Pop out" and "⇥ Pin to the side".
// - On the whiteboard (Your project): every note under its tool, each line opens and folds on its own.
// - FLOATING notes (disc page, computers only): sticky notes on top of the page (not the top menu), as narrow as
//   the whiteboard; they stay where they are when the disc turns. Dropped close to other notes they snap into a
//   tidy stack; dropped far away they stay alone. Grabbing a note in a stack takes the notes under it along.
//   At the side, the notes sit above the Tips board and the board slides down under them. "↩" puts a note back
//   on its card; "Put all notes back" asks first. Notes always stay inside the screen. Their places are remembered.
// Everything stays in the visitor's browser; the file (Download) and the printed sheet keep every note with its tool.
import { save, type Note, type Store } from './tools';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const uid = () => Math.random().toString(36).slice(2, 9);
export const noteTitle = (n: Note) => n.title.trim() || 'My note';
export const isFloating = (st: Store, nid: string) => st.float.side.includes(nid) || st.float.groups.some((g) => g.ids.includes(nid));
export function findNote(st: Store, nid: string): { tool: string; note: Note } | null {
  for (const [tool, list] of Object.entries(st.notes)) { const note = list.find((n) => n.id === nid); if (note) return { tool, note }; }
  return null;
}
export function unfloat(st: Store, nid: string) {
  st.float.side = st.float.side.filter((x) => x !== nid);
  st.float.groups = st.float.groups.map((g) => ({ ...g, ids: g.ids.filter((x) => x !== nid) })).filter((g) => g.ids.length);
}
export const anyFloating = (st: Store) => st.float.side.length > 0 || st.float.groups.length > 0;

// ----- the notes on a tool's card -----
type CardOpts = { float?: boolean; onChange: () => void; onFloat?: () => void };
export function renderCardNotes(box: HTMLElement, tool: string, st: Store, o: CardOpts) {
  const list = (st.notes[tool] ??= []);
  box.innerHTML = list.map((n) => {
    const fl = o.float && isFloating(st, n.id);
    return `<div class="tn${n.open && !fl ? '' : ' closed'}" data-nid="${n.id}">
      <div class="tn-top"><button type="button" class="tn-fold" aria-expanded="${n.open && !fl}" aria-label="Open or fold the note">${n.open && !fl ? '▾' : '▸'}</button>
        <input class="tn-title" value="${esc(n.title)}" placeholder="My note" aria-label="Note title" maxlength="80">
        ${fl ? '<span class="tn-acts"><span class="tn-floating">floating</span><button type="button" data-back>↩ Put back</button></span>'
          : o.float ? '<span class="tn-acts"><button type="button" data-pop>↗ Pop out</button><button type="button" data-pin>⇥ Pin to the side</button></span>' : ''}
      </div>
      <div class="tn-body"><textarea aria-label="Note text" maxlength="4000">${esc(n.text)}</textarea>
        <div class="tn-foot"><button type="button" class="tn-del" data-del>Delete note</button></div></div>
    </div>`;
  }).join('');
  const changed = () => { save(st); o.onChange(); };
  box.querySelectorAll<HTMLElement>('.tn').forEach((el) => {
    const n = list.find((x) => x.id === el.dataset.nid)!;
    el.querySelector('.tn-fold')!.addEventListener('click', () => {
      if (o.float && isFloating(st, n.id)) return;
      n.open = !n.open; el.classList.toggle('closed', !n.open);
      const b = el.querySelector('.tn-fold')!; b.textContent = n.open ? '▾' : '▸'; b.setAttribute('aria-expanded', String(n.open)); changed();
    });
    el.querySelector<HTMLInputElement>('.tn-title')!.addEventListener('input', (e) => { n.title = (e.target as HTMLInputElement).value; changed(); });
    el.querySelector('textarea')!.addEventListener('input', (e) => { n.text = (e.target as HTMLTextAreaElement).value; changed(); });
    el.querySelector('[data-del]')!.addEventListener('click', (e) => {
      const foot = (e.currentTarget as HTMLElement).parentElement!;
      foot.innerHTML = '<span class="tn-ask">Delete this note? <button type="button" class="y">Delete</button><button type="button" class="k">Keep it</button></span>';
      foot.querySelector('.y')!.addEventListener('click', () => { st.notes[tool] = list.filter((x) => x !== n); unfloat(st, n.id); changed(); renderCardNotes(box, tool, st, o); o.onFloat?.(); });
      foot.querySelector('.k')!.addEventListener('click', () => { foot.innerHTML = '<button type="button" class="tn-del" data-del>Delete note</button>'; renderCardNotes(box, tool, st, o); });
    });
    el.querySelector('[data-pop]')?.addEventListener('click', () => {
      // pops out next to the disc; the visitor drags it from there
      const r = box.getBoundingClientRect();
      st.float.groups.push({ x: Math.max(16, r.left + 20), y: Math.max(80, Math.min(innerHeight - 200, r.top - 160)), ids: [n.id] });
      changed(); renderCardNotes(box, tool, st, o); o.onFloat?.();
    });
    el.querySelector('[data-pin]')?.addEventListener('click', () => { st.float.side.push(n.id); changed(); renderCardNotes(box, tool, st, o); o.onFloat?.(); });
    el.querySelector('[data-back]')?.addEventListener('click', () => { unfloat(st, n.id); changed(); renderCardNotes(box, tool, st, o); o.onFloat?.(); });
  });
}
export function addNote(st: Store, tool: string) {
  const n: Note = { id: uid(), title: '', text: '', open: true, wb: false };
  (st.notes[tool] ??= []).push(n); save(st);
  return n;
}

// ----- the notes on the whiteboard (under their tool in Your project) -----
export function boardNotesHtml(st: Store, tool: string) {
  return (st.notes[tool] ?? []).filter((n) => n.title.trim() || n.text.trim()).map((n) =>
    `<div class="wbn${n.wb ? ' open' : ''}" data-wbn="${n.id}"><button type="button" class="wbn-line" aria-expanded="${n.wb}">${n.wb ? '▾' : '▸'} ✎ ${esc(noteTitle(n))}</button>${n.wb && n.text.trim() ? `<div class="wbn-text">${esc(n.text).replace(/\n/g, '<br>')}</div>` : ''}</div>`).join('');
}
export function wireBoardNotes(root: HTMLElement, st: Store, redraw: () => void) {
  root.querySelectorAll<HTMLElement>('[data-wbn] .wbn-line').forEach((b) => b.addEventListener('click', () => {
    const f = findNote(st, b.parentElement!.dataset.wbn!); if (!f) return;
    f.note.wb = !f.note.wb; save(st); redraw();
  }));
}

// ----- floating notes (disc page, computers) -----
const SNAP_X = 70, SNAP_Y = 45, W = 256;   // W = as wide as the whiteboard (16rem)
export function floatingAllowed() { return matchMedia('(min-width: 70rem) and (pointer: fine)').matches; }

export function setupFloating(o: { st: Store; layer: HTMLElement; side: HTMLElement; sideZone: HTMLElement; tips: HTMLElement; names: Record<string, string>; onChange: () => void }) {
  const { st, layer, side, sideZone, tips } = o;
  const noteHtml = (nid: string) => {
    const f = findNote(st, nid); if (!f) return '';
    const n = f.note;
    return `<div class="fl${n.open ? '' : ' folded'}" data-fl="${nid}"><div class="fl-h"><span class="fl-grip" aria-hidden="true">⋮⋮</span><button type="button" class="fl-fold" aria-expanded="${n.open}">${n.open ? '▾' : '▸'}</button><b>${esc(noteTitle(n))}</b><button type="button" class="fl-back" title="Put back on its card" aria-label="Put back on its card">↩</button></div><span class="fl-tool">From ${esc(o.names[f.tool] ?? f.tool)}</span>${n.text.trim() ? `<div class="fl-t">${esc(n.text).replace(/\n/g, '<br>')}</div>` : ''}</div>`;
  };
  // remove notes that no longer exist, keep everything inside the screen
  const tidy = () => {
    const ok = (id: string) => !!findNote(o.st, id);
    st.float.side = st.float.side.filter(ok);
    st.float.groups = st.float.groups.map((g) => ({ ...g, ids: g.ids.filter(ok) })).filter((g) => g.ids.length);
  };
  // the Tips board slides down / up when the side stack grows or shrinks
  const slideTips = (before: number) => {
    const after = tips.getBoundingClientRect().top;
    if (Math.abs(after - before) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    tips.animate([{ transform: `translateY(${before - after}px)` }, { transform: 'none' }], { duration: 250, easing: 'ease-out' });
  };
  function draw() {
    if (!floatingAllowed()) { layer.innerHTML = ''; side.innerHTML = ''; return; }
    tidy();
    const before = tips.getBoundingClientRect().top;
    side.innerHTML = st.float.side.map(noteHtml).join('');
    slideTips(before);
    layer.innerHTML = st.float.groups.map((g, gi) => `<div class="fl-group" data-g="${gi}" style="left:${g.x}px;top:${g.y}px">${g.ids.map(noteHtml).join('')}</div>`).join('');
    // inside the screen
    layer.querySelectorAll<HTMLElement>('.fl-group').forEach((el, gi) => {
      const g = st.float.groups[gi]; const h = el.offsetHeight;
      const x = Math.min(Math.max(8, g.x), innerWidth - W - 8), y = Math.min(Math.max(70, g.y), Math.max(70, innerHeight - Math.min(h, 120)));
      if (x !== g.x || y !== g.y) { g.x = x; g.y = y; el.style.left = x + 'px'; el.style.top = y + 'px'; }
    });
    wire();
  }
  function wire() {
    document.querySelectorAll<HTMLElement>('[data-fl]').forEach((el) => {
      const nid = el.dataset.fl!;
      el.querySelector('.fl-fold')!.addEventListener('click', () => { const f = findNote(st, nid); if (f) { f.note.open = !f.note.open; save(st); draw(); o.onChange(); } });
      el.querySelector('.fl-back')!.addEventListener('click', () => { unfloat(st, nid); save(st); draw(); o.onChange(); });
      el.querySelector('.fl-h')!.addEventListener('pointerdown', (e) => start(e as PointerEvent, nid));
    });
  }
  // ----- dragging -----
  function start(e: PointerEvent, nid: string) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    // which notes move: this one and the ones under it in its stack
    let ids: string[];
    const si = st.float.side.indexOf(nid);
    if (si >= 0) { ids = st.float.side.slice(si); st.float.side = st.float.side.slice(0, si); }
    else {
      const g = st.float.groups.find((x) => x.ids.includes(nid))!; const k = g.ids.indexOf(nid);
      ids = g.ids.slice(k); g.ids = g.ids.slice(0, k);
      st.float.groups = st.float.groups.filter((x) => x.ids.length);
    }
    const src = document.querySelector<HTMLElement>(`[data-fl="${nid}"]`)!.getBoundingClientRect();
    const dx = e.clientX - src.left, dy = e.clientY - src.top;
    const before = tips.getBoundingClientRect().top;
    const ghost = document.createElement('div'); ghost.className = 'fl-group dragging';
    ghost.innerHTML = ids.map(noteHtml).join(''); ghost.style.left = src.left + 'px'; ghost.style.top = src.top + 'px';
    draw(); layer.appendChild(ghost); slideTips(before);
    const move = (ev: PointerEvent) => { ghost.style.left = ev.clientX - dx + 'px'; ghost.style.top = ev.clientY - dy + 'px'; };
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      const x = ev.clientX - dx, y = ev.clientY - dy; ghost.remove();
      const zone = sideZone.getBoundingClientRect();
      const b4 = tips.getBoundingClientRect().top;
      if (ev.clientX > zone.left - 40 && ev.clientX < zone.right + 40 && ev.clientY > zone.top - 40 && ev.clientY < zone.bottom) st.float.side.push(...ids);   // at the side: joins the stack above the Tips
      else {
        // close to the bottom of another stack: snaps under it; otherwise a new stack of its own
        const near = [...layer.querySelectorAll<HTMLElement>('.fl-group:not(.dragging)')].map((el, gi) => ({ gi, r: el.getBoundingClientRect() }))
          .find(({ r }) => Math.abs(r.left - x) < SNAP_X && Math.abs(r.bottom - y) < SNAP_Y);
        if (near) st.float.groups[near.gi].ids.push(...ids);
        else st.float.groups.push({ x, y, ids });
      }
      save(st); draw(); slideTips(b4); o.onChange();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  addEventListener('resize', draw);
  return { draw };
}
