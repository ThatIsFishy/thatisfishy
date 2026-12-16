// Tools: one simple line drawing per tool (green on the lab pages), keyed by the tool id
// (the file name in src/content/tools). A tool without a drawing gets the plain dossier.
const g = (inner) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
export const TOOL_ICONS = {
  'size': g('<rect x="10" y="20" width="44" height="30" rx="4"/><path d="M10 27h44" stroke-width="1.8"/><path d="M10 57h44M10 54v6M54 54v6"/><path d="M59 20v30M56 20h6M56 50h6"/>'),
  'cycle': g('<circle cx="32" cy="14" r="6"/><circle cx="14" cy="46" r="6"/><circle cx="50" cy="46" r="6"/><path d="M37 18l9 20M44 48H20M18 41l9-20"/><path d="M42 34l4 4 1-5M24 51l-4-3 4-3M23 25l4-4 3 4"/>'),
  'substrate': g('<rect x="10" y="14" width="44" height="38" rx="4"/><path d="M11 42c6-6 12-6 18-2s12 4 24-4" /><path d="M11 50c8-3 18-3 42-2" stroke-width="1.6"/><path d="M22 40v-9M22 34c-3-2-4-5-3-8M22 31c3-1 5-4 5-7" stroke-width="2"/>'),
  'water-change': g('<path d="M14 24h36l-4 30H18z"/><path d="M14 24c2-6 34-6 36 0" /><path d="M32 6c-4 6-7 9-7 13a7 7 0 0 0 14 0c0-4-3-7-7-13z" stroke-width="2.2"/><path d="M20 36h24" stroke-width="1.8"/>'),
  'weight': g('<path d="M22 24h20l8 30H14z"/><circle cx="32" cy="16" r="6"/><text x="32" y="46" text-anchor="middle" font-family="Oswald, sans-serif" font-size="12" font-weight="600" fill="currentColor" stroke="none">kg</text>'),
  'heater': g('<rect x="26" y="6" width="12" height="40" rx="6"/><circle cx="32" cy="50" r="9"/><path d="M32 18v32" stroke-width="3.4"/><path d="M44 16h8M44 24h6M44 32h8" stroke-width="2"/>'),
  'filter': g('<rect x="18" y="10" width="28" height="44" rx="6"/><path d="M24 22h16M24 30h16M24 38h16" stroke-width="1.8"/><path d="M6 20c4-3 8 3 12 0M46 44c4-3 8 3 12 0"/>'),
  'maintenance': g('<rect x="14" y="10" width="36" height="46" rx="4"/><path d="M24 8h16v6H24z"/><path d="M20 26l3 3 5-6M20 38l3 3 5-6M20 50l3 3" stroke-width="2.2"/><path d="M32 27h12M32 39h12M32 51h8" stroke-width="2"/>'),
  'fertiliser': g('<path d="M26 6h12v8l6 8v32a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V22l6-8z"/><path d="M20 30h24" stroke-width="1.8"/><path d="M32 52c-6-4-6-12 0-16 6 4 6 12 0 16zM32 52V40" stroke-width="2"/>'),
  'graphs': g('<path d="M10 8v46h46"/><path d="M16 44l10-12 8 6 10-16 8 6" /><circle cx="26" cy="32" r="2.4" fill="currentColor"/><circle cx="34" cy="38" r="2.4" fill="currentColor"/><circle cx="44" cy="22" r="2.4" fill="currentColor"/>'),
  'shopping': g('<path d="M14 20h36l-3 34H17z"/><path d="M24 24v-8a8 8 0 0 1 16 0v8"/><path d="M24 36h16M24 44h10" stroke-width="2"/>'),
  'species': g('<path d="M8 30c6-9 15-12 24-10 6 1 10 5 12 10-2 5-6 9-12 10-9 2-18-1-24-10z"/><path d="M8 30l-4-5v10z"/><circle cx="34" cy="28" r="1.8" fill="currentColor"/><path d="M50 58V36M50 44c-6-2-8-8-6-14 5 2 7 7 6 14zM50 50c5-2 8-7 7-13-5 2-7 7-7 13z" stroke-width="2.2"/>'),
  'units': g('<path d="M12 22h36l-8-8M52 42H16l8 8"/><text x="12" y="38" font-family="Oswald, sans-serif" font-size="11" fill="currentColor" stroke="none">dGH</text><text x="36" y="38" font-family="Oswald, sans-serif" font-size="11" fill="currentColor" stroke="none">ppm</text>'),
  'co2': g('<circle cx="22" cy="40" r="12"/><circle cx="42" cy="22" r="8"/><circle cx="48" cy="44" r="5"/><text x="13" y="44" font-family="Oswald, sans-serif" font-size="11" fill="currentColor" stroke="none">CO2</text>'),
  'electricity': g('<path d="M24 8v12M40 8v12"/><path d="M18 20h28v10a14 14 0 0 1-28 0z"/><path d="M32 44v12"/><path d="M34 26l-5 8h6l-5 8" stroke-width="2.2"/>'),
};
