// F9 RSS feed (/rss.xml): the newest articles and stories, for feed reader apps.
// Each post: title, link, date, the introduction and the heading photo (readers come to the site for the rest).
// Pages fully set to a notice ("Nothing here yet") stay out. Made at every publish; no add-on needed.
import { getCollection } from 'astro:content';
import { noticeOf, coverOf, plainText, getLabels, labelsOf } from '../lib/content';
import { SITE_NAME, SITE_URL } from '../consts';

const SLOGAN = 'Beauty goes beyond the aquascape.';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const abs = (p: string) => (/^https?:\/\//.test(p) ? p : SITE_URL + (p.startsWith('/') ? p : '/' + p));
const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' };

export async function GET() {
  const labels = await getLabels();
  const articles = (await getCollection('guides')).filter((e) => !noticeOf(e.data)).map((e) => ({ e, href: `/knowledge-center/${e.id}/`, kind: 'Knowledge Center', tags: labelsOf(e, labels).map((l) => l.data.name) }));
  const stories = (await getCollection('journal')).filter((e) => !noticeOf(e.data)).map((e) => ({ e, href: `/fishy-stories/${e.id}/`, kind: 'Fishy Stories', tags: [] as string[] }));
  const posts = [...articles, ...stories].sort((a, b) => b.e.data.date.valueOf() - a.e.data.date.valueOf());

  const items = posts.map(({ e, href, kind, tags }) => {
    const d = e.data as any;
    const link = SITE_URL + href;
    const intro = plainText(d.intro) || plainText(d.description);
    const cover = coverOf(d);
    const img = cover ? abs(cover.image) : '';
    const ext = img.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
    const html = (img ? `<p><img src="${esc(img)}" alt="${esc(cover!.alt)}" /></p>` : '') + (intro ? `<p>${esc(intro)}</p>` : '') + `<p><a href="${esc(link)}">Read it on ${esc(SITE_NAME)}</a></p>`;
    return [
      '    <item>',
      `      <title>${esc(d.title)}</title>`,
      `      <link>${esc(link)}</link>`,
      `      <guid isPermaLink="true">${esc(link)}</guid>`,
      `      <pubDate>${d.date.toUTCString()}</pubDate>`,
      `      <category>${kind}</category>`,
      ...tags.map((t) => `      <category>${esc(t)}</category>`),
      `      <description>${cdata(html)}</description>`,
      img && MIME[ext] ? `      <enclosure url="${esc(img)}" type="${MIME[ext]}" length="0" />` : '',
      '    </item>',
    ].filter(Boolean).join('\n');
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(SITE_NAME)}</title>
    <link>${SITE_URL}/</link>
    <description>${esc(SLOGAN)}</description>
    <language>en-gb</language>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
${items.join('\n')}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
