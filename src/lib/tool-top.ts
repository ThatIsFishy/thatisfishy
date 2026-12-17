// Tools: the Metric / Imperial switch and the Tips switch (see src/components/ToolTop.astro).
import { load, save, type Store, type Unit } from './tools';
const TIPS_KEY = 'fishy-tools-tips';
export function setupTop(st: Store, onUnit: () => void) {
  const ub = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-unit]'));
  const mark = () => ub.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.unit === st.unit)));
  ub.forEach((b) => b.addEventListener('click', () => { st.unit = b.dataset.unit as Unit; save(st); mark(); onUnit(); }));
  mark();
  // Tips: open or closed, remembered; closing keeps the space empty (see .tl-cols in lab.css)
  const sw = document.querySelector<HTMLButtonElement>('[data-tipswitch]');
  const cols = document.querySelector<HTMLElement>('.tl-cols');
  let open = true;
  try { open = localStorage.getItem(TIPS_KEY) !== 'closed'; } catch {}
  const set = () => { sw?.setAttribute('aria-pressed', String(open)); cols?.classList.toggle('no-tips', !open); };
  sw?.addEventListener('click', () => { open = !open; try { localStorage.setItem(TIPS_KEY, open ? 'open' : 'closed'); } catch {} set(); });
  set();
  requestAnimationFrame(() => requestAnimationFrame(() => sw?.classList.remove('init')));   // no swim on page load
  // Phones and narrow screens (his choice, 17 Dec): no gourami switch; the Tips are a card that folds open and
  // closed with its title bar, closed at the start (lab.css, max-width 70rem)
  document.querySelectorAll<HTMLButtonElement>('[data-tipsbar]').forEach((b) => b.addEventListener('click', () => {
    const t = b.closest('.tips')!; t.classList.toggle('open'); b.setAttribute('aria-expanded', String(t.classList.contains('open')));
  }));
}
export { load };
