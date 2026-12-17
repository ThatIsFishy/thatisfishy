// A small TOOL CARD inside an article or a story: {{tool:size}} on its own line (the editor's Insert → Tool
// button writes it). It shows the tool's drawing in a small dossier (like on the Tools page) with only its name
// and "Try it →", and links to the tool. A tool id that does not exist shows nothing.
// When a visitor follows such a link, the tool page offers a floating "← Back to: <this page>" (see Base.astro).
import fs from 'node:fs';
import path from 'node:path';
import { TOOL_ICONS } from './tool-icons.mjs';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function toolTitle(id) {
  try {
    const t = fs.readFileSync(path.join(process.cwd(), 'src/content/tools', `${id}.md`), 'utf8');
    const m = t.match(/^title:\s*['"]?(.+?)['"]?\s*$/m);
    return m ? m[1] : null;
  } catch { return null; }
}
export function toolCard(id) {
  const title = /^[a-z0-9-]+$/.test(id) ? toolTitle(id) : null;
  if (!title) return '';
  return `<a class="toolcard" href="/tools/${id}/" data-pagefind-ignore><span class="tc-back" aria-hidden="true"></span><span class="tc-tab" aria-hidden="true">Tool</span><span class="tc-paper" aria-hidden="true"></span><span class="tc-front"><span class="tc-ic" aria-hidden="true">${TOOL_ICONS[id] ?? ''}</span><span class="tc-label">${esc(title)}</span><span class="tc-try">Try it →</span></span></a>`;
}
// The card also works when {{tool:…}} ended up INSIDE a paragraph (the editor puts it where the cursor is):
// the paragraph is split, the text before and after stay paragraphs, and the card sits between them.
const RE = /\{\{tool:([a-z0-9-]+)\}\}/g;
function splitParagraph(par) {
  const out = []; let cur = [];
  const flush = () => {
    // drop empty text at the edges, keep the rest as a paragraph
    while (cur.length && cur[0].type === 'text' && !cur[0].value.trim()) cur.shift();
    while (cur.length && cur[cur.length - 1].type === 'text' && !cur[cur.length - 1].value.trim()) cur.pop();
    if (cur.length) out.push({ type: 'paragraph', children: cur });
    cur = [];
  };
  for (const c of par.children) {
    if (c.type !== 'text' || !RE.test(c.value)) { cur.push(c); continue; }
    RE.lastIndex = 0; let last = 0, m;
    while ((m = RE.exec(c.value))) {
      if (m.index > last) cur.push({ type: 'text', value: c.value.slice(last, m.index) });
      flush();
      const html = toolCard(m[1]);
      if (html) out.push({ type: 'html', value: html });
      last = m.index + m[0].length;
    }
    if (last < c.value.length) cur.push({ type: 'text', value: c.value.slice(last) });
  }
  flush();
  return out;
}
export default function remarkTools() {
  return (tree) => {
    const walk = (node) => {
      if (!node.children) return;
      node.children = node.children.flatMap((child) => {
        if (child.type === 'paragraph' && child.children?.some((c) => c.type === 'text' && /\{\{tool:[a-z0-9-]+\}\}/.test(c.value))) return splitParagraph(child);
        walk(child);
        return [child];
      });
    };
    walk(tree);
  };
}
