// Site checks run by .github/workflows/site-checks.yml (and runnable locally).
// Usage: start a static server at the repo root, then
//   BASE_URL=http://localhost:8000/ node .github/scripts/site-check.js
// Fails (exit 1) on: JS errors, missing local files, broken internal links,
// sideways scrolling, off-screen theme/language buttons, links that differ
// between English and Arabic, and axe accessibility violations.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const base = process.env.BASE_URL || 'http://localhost:8000/';
const root = path.resolve(__dirname, '..', '..');
const pages = ['', 'zahra-medical.html', 'dinylo.html', '404.html'];
const sizes = [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', devices['iPhone 13']]];
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

(async () => {
  const browser = await chromium.launch();

  for (const [size, options] of sizes) {
    for (const lang of ['en', 'ar']) {
      for (const page of pages) {
        const where = `${page || 'index.html'} [${size}, ${lang}]`;
        const context = await browser.newContext(options);
        const tab = await context.newPage();
        tab.on('pageerror', e => fail(where, `JS error: ${e.message}`));
        tab.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) fail(where, `HTTP ${r.status()} for ${r.url()}`); });
        await tab.addInitScript(l => localStorage.setItem('language', l), lang);
        await tab.goto(base + page, { waitUntil: 'networkidle' });

        const state = await tab.evaluate(() => {
          const visible = id => {
            const el = document.getElementById(id);
            if (!el) return true;
            const box = el.getBoundingClientRect();
            return box.width > 0 && box.left >= 0 && box.right <= innerWidth;
          };
          return {
            scrollWidth: document.documentElement.scrollWidth,
            width: document.documentElement.clientWidth,
            dir: document.documentElement.dir,
            buttons: visible('theme') && visible('language'),
            links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
          };
        });
        if (state.scrollWidth > state.width) fail(where, `page scrolls sideways (${state.scrollWidth}px wide in a ${state.width}px viewport)`);
        if (!state.buttons) fail(where, 'theme or language button is off-screen');
        if (state.dir !== (lang === 'ar' ? 'rtl' : 'ltr')) fail(where, `expected dir=${lang === 'ar' ? 'rtl' : 'ltr'}, got ${state.dir}`);

        // Internal links must point at files that exist in the repo.
        if (size === 'desktop' && lang === 'en') {
          for (const href of state.links) {
            if (/^(https?:|mailto:|#)/.test(href)) continue;
            const file = href.split('#')[0].replace(/^\//, '') || 'index.html';
            if (!fs.existsSync(path.join(root, file))) fail(where, `broken internal link: ${href}`);
          }
        }

        if (size === 'desktop') {
          await tab.addScriptTag({ content: axeSource });
          const violations = await tab.evaluate(async () =>
            (await axe.run(document, { resultTypes: ['violations'] })).violations
              .map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`));
          violations.forEach(v => fail(where, `axe ${v}`));
        }
        await context.close();
      }
    }
  }

  // Switching language must not change where any link points.
  for (const page of pages) {
    const tab = await (await browser.newContext()).newPage();
    await tab.goto(base + page, { waitUntil: 'networkidle' });
    const hrefs = () => tab.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).join('\n'));
    const english = await hrefs();
    const before = await tab.evaluate(() => document.body.innerText);
    await tab.click('#language');
    if (english !== await hrefs()) fail(page || 'index.html', 'links differ between English and Arabic');
    await tab.click('#language');
    if (before !== await tab.evaluate(() => document.body.innerText)) fail(page || 'index.html', 'English text not restored after switching back from Arabic');
  }

  await browser.close();
  if (failures.length) {
    console.error(`${failures.length} problem(s):\n- ` + failures.join('\n- '));
    process.exit(1);
  }
  console.log(`All checks passed: ${pages.length} pages x ${sizes.length} sizes x 2 languages.`);
})().catch(e => { console.error(e); process.exit(1); });
