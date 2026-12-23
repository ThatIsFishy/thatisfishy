// Browser tests for the Substrate tool (bags + the main older features).
// Needs a built site with the Tools notice set to "none", served on port 4321. Run: node tests/substrate.mjs
import { chromium } from 'playwright';
const URL = process.env.URL || 'http://localhost:4321/tools/substrate/';
let pass = 0, fail = 0;
const ok = (name, c, info = '') => { if (c) pass++; else fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : '  ' + info}`); };
const browser = await chromium.launch();
for (const [device, opt] of [['computer', { viewport: { width: 1600, height: 1100 } }], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
  const p = await (await browser.newContext(opt)).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(600);
  const t = (n) => `${device}: ${n}`;
  const vals = () => p.evaluate(() => JSON.parse(localStorage.getItem('fishy-tools')).v);
  const bag = async (i) => { const v = await vals(); return Object.fromEntries(['x', 'y', 'l', 'w', 't', 'z', 'a', 'y2', 'n', 'k'].map((k) => [k, v[`bg${i}${k}`] ?? 0])); };
  const depth = p.locator('.ss-layers input[data-kind="len"]').first();
  await depth.fill('5'); await p.waitForTimeout(200);
  const litres = () => p.locator('[data-sout] .sz-main b').innerText();
  const L0 = await litres(); ok(t('layer result shows'), /\d/.test(L0), L0);
  ok(t('10 bags allowed on the test tank'), (await p.locator('[data-bcount]').innerText()) === '0 of 10 bags');
  await p.click('[data-badd]');
  let a = await bag(0); ok(t('new bag: 15 x 10 x 5 on the glass'), a.l === 15 && a.w === 10 && a.t === 5 && a.z === 0, JSON.stringify(a));
  ok(t('results say bags are not counted'), (await p.locator('[data-snotes]').innerText()).includes('not counted'));
  ok(t('litres unchanged by a bag'), (await litres()) === L0);

  // screen point of a place on a drawing element
  const centre = async (sel) => { const l = p.locator(sel).first(); await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const drag = async (sel, dx, dy) => { const [x, y] = await centre(sel); await p.mouse.move(x, y); await p.mouse.down(); for (let s = 1; s <= 6; s++) await p.mouse.move(x + (dx * s) / 6, y + (dy * s) / 6); await p.mouse.up(); await p.waitForTimeout(80); };
  const topBag = (i) => `[data-top] polygon[data-bag="${i}"]`;
  const before = await bag(0); await drag(topBag(0), 30, 20);
  a = await bag(0); ok(t('top view: a bag moves'), a.x > before.x + 1 && a.y > before.y + 1, JSON.stringify([before, a]));
  await drag(topBag(0), -2000, 0); a = await bag(0);
  ok(t('the glass blocks (left)'), Math.abs(a.x - a.l / 2 - 0.6) < 0.1, JSON.stringify(a));
  await drag(topBag(0), -60, 0); ok(t('stays at the glass'), Math.abs((await bag(0)).x - a.x) < 0.05);

  await p.click('[data-bcopy="0"]');
  let b = await bag(1); ok(t('copy is bag B with the same size, on the glass'), b.n === 1 && b.l === a.l && b.w === a.w && b.t === a.t && b.z === 0, JSON.stringify(b));
  // B is beside A (to the right); push it into A
  a = await bag(0);
  await p.locator('[data-thint]').evaluate((e) => (e.textContent = ''));
  const [bx, by] = await centre(topBag(1)); await p.mouse.move(bx, by); await p.mouse.down(); for (let s = 1; s <= 8; s++) await p.mouse.move(bx - 30 * s, by);
  const red = await p.locator('.ss-bag-hit').count(), note = await p.locator('[data-thint]').innerText();
  b = await bag(1); ok(t('bags never go into each other'), b.x - b.l / 2 >= a.x + a.l / 2 - 0.05 || Math.abs(b.y - a.y) >= (a.w + b.w) / 2 - 0.05, JSON.stringify([a, b]));
  await p.mouse.up();

  const setBags = async (list) => { await p.evaluate((list) => { const s = JSON.parse(localStorage.getItem('fishy-tools')); for (const k of Object.keys(s.v)) if (/^bg/.test(k)) delete s.v[k]; s.v.bgN = list.length;
    list.forEach((q, i) => { for (const [k, x] of Object.entries({ n: i, x: 20, y: 15, l: 15, w: 10, t: 5, z: 0, a: 0, y2: 2, ...q })) s.v[`bg${i}${k}`] = x; }); localStorage.setItem('fishy-tools', JSON.stringify(s)); }, list); await p.reload(); await p.waitForTimeout(500); await p.click('[data-bsel="0"]'); };
  await setBags([{ x: 8.1, y: 15 }, { n: 1, x: 24, y: 15 }]); await p.click('[data-bsel="1"]'); a = await bag(0);
  ok(t('only the active bag is open'), (await p.locator('.ss-bag-card .ss-bag-grid').count()) === 1 && (await p.locator('.ss-bag-on').getAttribute('data-bcard')) === '1');
  ok(t('active bag shows its length and width'), (await p.locator('[data-top] .ss-bagsvg .ss-slen:visible').count()) === 2);
  ok(t('help line is about bags'), /bag/i.test(await p.locator('[data-thint]').innerText()) || /touching/.test(await p.locator('[data-thint]').innerText()));
  // side view up and down
  await drag('[data-side] rect[data-bag="1"]', 0, -40); b = await bag(1); ok(t('side view: lift a bag'), b.z > 3, JSON.stringify(b));
  const z = b.z;
  // lifted above A it may pass over it
  if (z >= a.t) { await drag(topBag(1), -300, 0); const b2 = await bag(1); ok(t('a higher bag passes over a lower one'), b2.x < a.x + a.l / 2 + b2.l / 2 - 1, JSON.stringify(b2));
    await drag('[data-side] rect[data-bag="1"]', 0, 400); const b3 = await bag(1); ok(t('lowering stops on the bag below'), Math.abs(b3.z - a.t) < 0.3, JSON.stringify(b3)); }
  // typed values
  const box = (k) => `[data-bf="1:${k}"]`;
  await p.fill(box('z'), '999'); await p.locator(box('z')).blur(); await p.waitForTimeout(100);
  ok(t('a too high bag is refused with a message'), (await p.locator('.ss-bag-on [data-bmsg]').innerText()).includes('stick out'));
  await p.fill(box('z'), '12'); await p.locator(box('z')).blur(); await p.waitForTimeout(100); ok(t('typed bottom height'), (await bag(1)).z === 12);
  // turn and size
  { const q = await bag(1); await drag(topBag(1), q.x < 27 ? 60 : -60, q.y < 17 ? 25 : -25); }   // away from the glass: a bag against it cannot turn
  const turnFrom = (await bag(1)).a; await drag('[data-top] [data-brot="1"]', 40, 10); ok(t('turning'), (await bag(1)).a !== turnFrom, String((await bag(1)).a));
  const l0 = await bag(1); await drag('[data-top] [data-bh="1:2"]', 14, 10); const l1 = await bag(1); ok(t('drag a corner to resize'), l1.l !== l0.l || l1.w !== l0.w, JSON.stringify([l0, l1]));
  // empty
  await p.selectOption('[data-bty="1"]', '-1'); ok(t('empty bag'), (await bag(1)).y2 === -1 && (await p.locator('[data-top] .ss-bag-empty').count()) === 1);
  // lock
  await p.click('[data-bcard="1"] [data-block]'); const k0 = await bag(1); await drag(topBag(1), 50, 30); const k1 = await bag(1); ok(t('a locked bag does not move'), k1.x === k0.x && k1.y === k0.y && k1.k === 1);
  ok(t('bag tabs under both drawings'), (await p.locator('[data-top] .ss-btab').count()) === 2 && (await p.locator('[data-side] .ss-btab').count()) === 2);
  const press = async (sel) => { const [x, y] = await centre(sel); await p.mouse.click(x, y); await p.waitForTimeout(80); };
  await press('[data-top] rect[data-btab="0"]'); ok(t('a tab on the drawing chooses the bag'), (await p.locator('.ss-bag-on').getAttribute('data-bcard')) === '0');
  await press('[data-top] rect[data-btlock="0"]'); let v0 = await vals(); const h0 = await bag(0); await drag(topBag(0), 40, 20); const h1 = await bag(0);
  ok(t('top view lock: no moving there'), v0.bg0kh === 1 && h1.x === h0.x && h1.y === h0.y);
  await drag('[data-side] rect[data-bag="0"]', 0, -30); ok(t('...but the height can still change'), (await bag(0)).z > h0.z);
  await press('[data-side] rect[data-btlock="0"]'); const h2 = await bag(0); await drag('[data-side] rect[data-bag="0"]', 0, -30); ok(t('side view lock: height stays'), (await vals()).bg0kv === 1 && (await bag(0)).z === h2.z);
  await press('[data-top] rect[data-btlock="0"]'); await press('[data-side] rect[data-btlock="0"]'); v0 = await vals(); ok(t('the tabs unlock again'), !v0.bg0kh && !v0.bg0kv);
  // layers again: bags close
  await depth.focus(); await p.waitForTimeout(100); ok(t('choosing a layer closes the bags'), (await p.locator('.ss-bag-on').count()) === 0 && (await p.locator('[data-top] .ss-bagsvg .ss-slen').count()) === 0);
  // snapping option
  ok(t('snapping menu has Bags'), (await p.locator('[data-snapk="zB"]').count()) === 1);
  // fill to the maximum
  for (let i = 0; i < 12; i++) if (await p.locator('[data-badd]').isEnabled()) await p.click('[data-badd]');
  const n = (await vals()).bgN; ok(t('never more than 10 bags'), n === 10, String(n));
  const all = await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('fishy-tools')).v; return Array.from({ length: v.bgN }, (_, i) => ({ x: v[`bg${i}x`], y: v[`bg${i}y`], z: v[`bg${i}z`], l: v[`bg${i}l`], w: v[`bg${i}w`], t: v[`bg${i}t`], a: v[`bg${i}a`] })); });
  const corners = (q) => { const c = Math.cos(q.a * Math.PI / 180), s = Math.sin(q.a * Math.PI / 180); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [q.x + i * q.l / 2 * c - j * q.w / 2 * s, q.y + i * q.l / 2 * s + j * q.w / 2 * c]); };
  const hit = (A, B) => [A, B].every((P) => P.every((a1, i) => { const b1 = P[(i + 1) % 4], nx = b1[1] - a1[1], ny = a1[0] - b1[0], len = Math.hypot(nx, ny), pr = (R) => R.map((r) => (r[0] * nx + r[1] * ny) / len); return Math.min(Math.max(...pr(A)), Math.max(...pr(B))) - Math.max(Math.min(...pr(A)), Math.min(...pr(B))) > 0.05; }));
  let bad = 0; all.forEach((q, i) => all.slice(i + 1).forEach((r) => { if (Math.min(q.z + q.t, r.z + r.t) - Math.max(q.z, r.z) > 0.05 && hit(corners(q), corners(r))) bad++; }));
  ok(t('no two bags inside each other'), bad === 0, String(bad));
  await p.click('[data-bcard="0"] [data-bdel]'); ok(t('delete a bag'), (await vals()).bgN === 9);
  await p.reload(); await p.waitForTimeout(600); ok(t('bags are kept after reload'), (await p.locator('.ss-bag-card').count()) === 9);
  if (process.env.FILES) {   // download, change, upload: layers and bags come back
    const keep = await vals(); const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-download]').first().click()]);
    const path = `/tmp/fishy-${device}.xlsx`; await dl.saveAs(path);
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fishy-tools')); for (const k of Object.keys(s.v)) if (/^(bg|s\d)/.test(k)) delete s.v[k]; s.v.s0d = 1; s.v.sN = 3; localStorage.setItem('fishy-tools', JSON.stringify(s)); });
    await p.reload(); await p.waitForTimeout(500);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-upload]').first().click()]); await fc.setFiles(path); await p.waitForTimeout(900);
    const back = await vals(), diff = Object.keys({ ...keep, ...back }).filter((k) => keep[k] !== back[k]);
    ok(t('upload brings back layers and bags'), diff.length === 0, diff.join(' '));
  }
  // --- 23 Dec ---
  const sv = async () => p.evaluate(() => { const s = document.querySelector('[data-top] svg'), r = s.getBoundingClientRect(); return r.width / s.viewBox.baseVal.width; });
  const reds = () => p.locator('[data-top] .ss-bag-hit').count();
  await setBags([{ x: 20, y: 15 }]);
  { const [x, y] = await centre(topBag(0)); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 500, y - 500, { steps: 10 });
    ok(t('corner of the tank: both glass sides are red'), (await reds()) === 2, String(await reds()));
    await p.mouse.move(x, y, { steps: 10 }); ok(t('moving away removes the red at once'), (await reds()) === 0, String(await reds())); await p.mouse.up(); }
  await setBags([{ x: 8.1, y: 5.6 }]);
  { const before = await bag(0), k = await sv(); await drag('[data-top] [data-bh="0:0"]', -40 * k, 8 * k); const q = await bag(0);
    ok(t('in a corner, resizing still follows in the free direction'), q.w < before.w - 1.5, JSON.stringify(q)); }
  await setBags([{ x: 8.1, y: 15 }, { x: 27, y: 15, n: 1 }]);
  { const k = await sv(), s = await p.evaluate(() => { const s = document.querySelector('[data-top] svg'); return +s.querySelector('polygon[data-bag="1"]').getBBox().width / 15; });
    await drag(topBag(0), 37 * s * k, 0); const q = await bag(0); ok(t('a bag can be moved across another bag'), q.x > 40, JSON.stringify(q));
    await drag(topBag(0), -18 * s * k, 0); const r = await bag(0), o = await bag(1);
    ok(t('let go inside a bag: it goes to a free side'), r.z === 0 && (Math.abs(r.x - o.x) >= 14.95 || Math.abs(r.y - o.y) >= 9.95), JSON.stringify([r, o])); }
  await setBags([{ x: 20, y: 10, l: 53, w: 33, t: 5 }, { n: 1, x: 27, y: 17, l: 53, w: 33, z: 8 }]);
  await setBags([{ x: 27.5, y: 17.5, l: 30, w: 30 }, { n: 1, x: 27.5, y: 17.5, l: 30, w: 30, z: 10 }]);
  ok(t('the open bag box has a down arrow'), (await p.locator('[data-bcard="0"] .ss-caret').innerText()) === '▾' && (await p.locator('[data-bcard="1"] .ss-caret').innerText()) === '▸');
  for (const [k, val] of [['l', '29'], ['t', '4'], ['z', '1']]) { await p.locator('[data-bcard="0"]').evaluate((e) => e.scrollIntoView({ block: 'center' })); const inp = p.locator(`[data-bf="0:${k}"]`);
    await inp.fill(val); const y0 = await p.evaluate(() => scrollY); await inp.press('Enter'); await p.waitForTimeout(150); const y1 = await p.evaluate(() => scrollY); ok(t(`page stays put after changing ${k}`), Math.abs(y1 - y0) < 3, `${y0} -> ${y1}`); }
  await p.click('[data-bcard="0"] [data-block]');
  const bg = await p.locator('[data-bf="0:z"]').evaluate((e) => getComputedStyle(e).backgroundColor), free = await depth.evaluate((e) => getComputedStyle(e).backgroundColor);
  ok(t('a locked box looks locked'), bg !== free, bg);
  await p.locator('[data-lfold="0"] span').click(); ok(t('a click on the layer heading closes the box'), !(await depth.isVisible()));
  await p.click('[data-lfold="0"]'); ok(t('...and opens again'), await depth.isVisible());
  // in every corner of the tank, every corner point can change the length
  await setBags([{ x: 27, y: 17 }]);
  { let stuck = []; const k2 = await sv(); const unit = await p.evaluate(() => document.querySelector('[data-top] svg polygon[data-bag="0"]').getBBox().width / 15);
    for (const [name, cx, cy] of [['back left', -1, -1], ['back right', 1, -1], ['front right', 1, 1], ['front left', -1, 1]]) for (let h = 0; h < 4; h++) {
      await setBags([{ x: 27, y: 17 }]); await drag(topBag(0), cx * 40 * unit * k2, cy * 25 * unit * k2); const a0 = await bag(0), sx = h === 1 || h === 2 ? 1 : -1;
      await drag(`[data-top] [data-bh="0:${h}"]`, (sx === cx ? -cx : sx) * 5 * unit * k2, 0); const z0 = await bag(0); if (Math.abs(z0.l - a0.l) < 3.5) stuck.push(`${name}/${h}: ${a0.l} -> ${z0.l}`); }
    ok(t('length can be changed in all four corners'), stuck.length === 0, stuck.join(', ')); }
  while (await p.locator('[data-bdel]').count()) await p.locator('[data-bdel]').first().click();
  await p.locator('[data-badd]').click(); await p.locator('[data-badd]').click();
  for (let i = 0; i < 7; i++) await p.locator('[data-badd]').click();
  // older features still work
  await p.click('[data-ladd]'); await p.waitForTimeout(150); ok(t('add a layer'), (await p.locator('.ss-layer-card').count()) === 2);
  await p.locator('[data-ldel="1"]').click(); await p.click('[data-view="90"]'); ok(t('turn the side view'), (await p.locator('[data-viewname]').innerText()).includes('right'));
  await p.click('[data-view="0"]');
  while (await p.locator('[data-bdel]').count()) await p.locator('[data-bdel]').first().click();
  ok(t('no bag values left after removing all'), !Object.keys(await vals()).some((k) => k.startsWith('bg')));
  await p.locator('[data-top]').scrollIntoViewIfNeeded(); const c0 = await vals();
  await drag('[data-top] [data-oc="0"]', 30, 20); const c1 = await vals(); ok(t('drag a layer corner'), JSON.stringify(c0) !== JSON.stringify(c1));
  ok(t('no sideways scrolling'), await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  ok(t('no page errors'), errs.length === 0, errs.join(' | '));
  await p.close();
}
{ // Plan a project uses the same card
  const p = await browser.newPage({ viewport: { width: 1600, height: 1100 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL.replace('substrate/', 'multiple/')); await p.waitForTimeout(800);
  ok('Plan a project page opens without errors', errs.length === 0, errs.join(' | '));
  await p.close();
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
