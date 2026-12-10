// Site checks run by .github/workflows/site-checks.yml (and runnable locally).
// Usage: start a static server at the repo root, then
//   BASE_URL=http://localhost:8000/ node .github/scripts/site-check.js
// Fails (exit 1) on: JS errors, missing local files, broken internal links,
// sideways scrolling, off-screen theme/language buttons, wrong lang/dir,
// missing or inconsistent SEO tags (canonical, hreflang, title, description,
// structured data), a language button that doesn't lead to the other language,
// and axe accessibility violations.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const base = process.env.BASE_URL || 'http://localhost:8000/';
const site = 'https://abdelrahman1.me/';
const root = path.resolve(__dirname, '..', '..');
const english = ['', 'zahra-medical.html', 'dinylo.html', 'runsight.html'];
const pages = [...english, ...english.map(p => 'ar/' + p), '404.html'];
const sizes = [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', devices['iPhone 13']]];
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);
const isArabic = page => page.startsWith('ar/');

(async () => {
  const browser = await chromium.launch();

  for (const [size, options] of sizes) {
    for (const page of pages) {
      const where = `${page || 'index.html'} [${size}]`;
      const context = await browser.newContext(options);
      const tab = await context.newPage();
      tab.on('pageerror', e => fail(where, `JS error: ${e.message}`));
      tab.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) fail(where, `HTTP ${r.status()} for ${r.url()}`); });
      await tab.goto(base + page, { waitUntil: 'networkidle' });
      if (tab.url() !== base + page) fail(where, `redirected to ${tab.url()}`);

      const state = await tab.evaluate(() => {
        const visible = id => {
          const el = document.getElementById(id);
          if (!el || el.hidden) return true;
          const box = el.getBoundingClientRect();
          return box.width > 0 && box.left >= 0 && box.right <= innerWidth;
        };
        const attr = (sel, a) => { const el = document.querySelector(sel); return el && el.getAttribute(a); };
        return {
          scrollWidth: document.documentElement.scrollWidth,
          width: document.documentElement.clientWidth,
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          buttons: visible('theme') && visible('language'),
          links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
          title: document.title,
          description: attr('meta[name="description"]', 'content'),
          robots: attr('meta[name="robots"]', 'content'),
          canonical: attr('link[rel="canonical"]', 'href'),
          ogUrl: attr('meta[property="og:url"]', 'content'),
          alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => [l.hreflang, l.href])),
          ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent),
        };
      });
      if (state.scrollWidth > state.width) fail(where, `page scrolls sideways (${state.scrollWidth}px wide in a ${state.width}px viewport)`);
      if (!state.buttons) fail(where, 'theme or language button is off-screen');
      const wantDir = isArabic(page) ? 'rtl' : 'ltr';
      if (state.dir !== wantDir) fail(where, `expected dir=${wantDir}, got ${state.dir}`);
      if (!state.lang.startsWith(isArabic(page) ? 'ar' : 'en')) fail(where, `unexpected lang=${state.lang}`);

      if (size === 'desktop') {
        // Internal links must point at files that exist in the repo.
        for (const href of state.links) {
          if (/^(https?:|mailto:|tel:|#)/.test(href)) continue;
          let file = new URL(href, base + page).pathname.replace(/^\//, '');
          if (file === '' || file.endsWith('/')) file += 'index.html';
          if (!fs.existsSync(path.join(root, decodeURIComponent(file)))) fail(where, `broken internal link: ${href}`);
        }

        // Search metadata. Indexable pages need a self-canonical and a full hreflang set.
        if (!state.title) fail(where, 'missing <title>');
        if (state.robots !== 'noindex') {
          const self = site + page;
          const enUrl = site + page.replace(/^ar\//, ''), arUrl = site + 'ar/' + page.replace(/^ar\//, '');
          if (!state.description || state.description.length < 50) fail(where, 'meta description missing or too short');
          if (state.canonical !== self) fail(where, `canonical is ${state.canonical}, expected ${self}`);
          if (state.ogUrl !== self) fail(where, `og:url is ${state.ogUrl}, expected ${self}`);
          const want = { en: enUrl, ar: arUrl, 'x-default': enUrl };
          for (const [l, href] of Object.entries(want)) if (state.alternates[l] !== href) fail(where, `hreflang ${l} is ${state.alternates[l]}, expected ${href}`);
          if (!state.ld.length) fail(where, 'no structured data');
          for (const json of state.ld) { try { JSON.parse(json); } catch (e) { fail(where, `structured data is not valid JSON: ${e.message}`); } }
          const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
          if (!sitemap.includes(`<loc>${self}</loc>`)) fail(where, 'not listed in sitemap.xml');
        }

        await tab.addScriptTag({ content: axeSource });
        const violations = await tab.evaluate(async () =>
          (await axe.run(document, { resultTypes: ['violations'] })).violations
            .map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`));
        violations.forEach(v => fail(where, `axe ${v}`));
      }
      await context.close();
    }
  }

  // The language button leads to the same page in the other language, and the choice sticks.
  for (const page of english) {
    const where = `${page || 'index.html'} [language switch]`;
    const tab = await (await browser.newContext()).newPage();
    await tab.goto(base + page, { waitUntil: 'networkidle' });
    await Promise.all([tab.waitForURL(base + 'ar/' + page), tab.click('#language')]).catch(() => fail(where, `button did not go to ar/${page}`));
    await tab.goto(base + page, { waitUntil: 'networkidle' });
    if (tab.url() !== base + 'ar/' + page) fail(where, 'returning visitor who chose Arabic was not sent to the Arabic page');
    await Promise.all([tab.waitForURL(base + page), tab.click('#language')]).catch(() => fail(where, `button did not go back to ${page || 'index.html'}`));
    await tab.goto(base + page, { waitUntil: 'networkidle' });
    if (tab.url() !== base + page) fail(where, 'English choice was not remembered');
    await tab.context().close();
  }

  await browser.close();
  if (failures.length) {
    console.error(`${failures.length} problem(s):\n- ` + failures.join('\n- '));
    process.exit(1);
  }
  console.log(`All checks passed: ${pages.length} pages x ${sizes.length} sizes, plus language switching.`);
})().catch(e => { console.error(e); process.exit(1); });
