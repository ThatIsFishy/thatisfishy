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
export default function remarkTools() {
  return (tree) => {
    const walk = (node) => {
      if (!node.children) return;
      node.children = node.children.map((child) => {
        if (child.type === 'paragraph' && child.children?.length === 1 && child.children[0].type === 'text') {
          const m = child.children[0].value.trim().match(/^\{\{tool:([a-z0-9-]+)\}\}$/);
          if (m) return { type: 'html', value: toolCard(m[1]) };
        }
        walk(child);
        return child;
      });
    };
    walk(tree);
  };
}
