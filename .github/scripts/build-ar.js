// Builds the Arabic pages in /ar/ from the English pages and their Arabic dictionaries.
//   node .github/scripts/build-ar.js
// Run it after changing any English page or Arabic string, and commit the result.
// The site-checks workflow fails if the committed /ar/ pages are out of date.
//
// For every element with data-i18n / data-i18n-html / data-i18n-attr, the Arabic from
// window.SITE_I18N.ar replaces the English. Head metadata, structured data and asset
// paths are rewritten for the /ar/ URL. Links between pages stay relative, so Arabic
// pages link to Arabic pages.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..', '..');
const site = 'https://abdelrahman1.me/';
const pages = { 'index.html': '', 'zahra-medical.html': 'zahra-medical.html', 'dinylo.html': 'dinylo.html', 'runsight.html': 'runsight.html' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => esc(s).replace(/"/g, '&quot;');
const missing = [];

function dictionary(html, file) {
  const m = html.match(/window\.SITE_I18N=([\s\S]*?);\s*<\/script>/);
  if (!m) throw new Error(`${file}: no window.SITE_I18N block`);
  return vm.runInNewContext(`(${m[1]})`).ar;
}

function need(ar, key, file) {
  if (ar[key] == null) { missing.push(`${file}: ${key}`); return null; }
  return ar[key];
}

function setMeta(html, attr, name, value) {
  const re = new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`);
  if (!re.test(html)) throw new Error(`meta ${name} not found`);
  return html.replace(re, `$1${escAttr(value)}$2`);
}

for (const [file, urlPath] of Object.entries(pages)) {
  let html = fs.readFileSync(path.join(root, file), 'utf8');
  const ar = dictionary(html, file);
  const enUrl = site + urlPath, arUrl = site + 'ar/' + urlPath;

  // Text, inner HTML and attributes marked for translation.
  html = html.replace(/(<(\w+)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g,
    (all, open, tag, key, body, close) => { const v = need(ar, key, file); return v == null ? all : open + esc(v) + close; });
  html = html.replace(/(<(\w+)\b[^>]*?\sdata-i18n-html="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g,
    (all, open, tag, key, body, close) => { const v = need(ar, key, file); return v == null ? all : open + v + close; });
  html = html.replace(/<\w+\b[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tagHtml, spec) => {
    for (const pair of spec.split(';')) {
      const [name, key] = pair.split(':').map(x => x.trim());
      const v = need(ar, key, file);
      if (v != null) tagHtml = tagHtml.replace(new RegExp(`(\\s${name}=")[^"]*(")`), `$1${escAttr(v)}$2`);
    }
    return tagHtml;
  });

  // The language button points back to English (site.js sets the same thing at run time).
  html = html.replace(/<button class="chip" id="language"[^>]*>[^<]*<\/button>/,
    '<button class="chip" id="language" type="button" lang="en" aria-label="Read this page in English">English</button>');

  // Document language and direction.
  html = html.replace(/<html lang="en"( dir="ltr")?>/, '<html lang="ar-EG" dir="rtl">');

  // Head metadata for the Arabic URL.
  const title = need(ar, 'docTitle', file), desc = need(ar, 'metaDesc', file), ogAlt = need(ar, 'ogAlt', file);
  html = setMeta(html, 'name', 'description', desc);
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', desc);
  html = setMeta(html, 'property', 'og:url', arUrl);
  html = setMeta(html, 'property', 'og:locale', 'ar_EG');
  html = setMeta(html, 'property', 'og:locale:alternate', 'en_US');
  html = setMeta(html, 'property', 'og:image:alt', ogAlt);
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', desc);
  html = setMeta(html, 'name', 'twitter:image:alt', ogAlt);
  html = html.replace(`<link rel="canonical" href="${enUrl}">`, `<link rel="canonical" href="${arUrl}">`);

  // Structured data: describe this Arabic page and point to the same person.
  const ld = urlPath === ''
    ? { '@context': 'https://schema.org', '@type': 'ProfilePage', url: arUrl, name: title, inLanguage: 'ar', description: desc,
        isPartOf: { '@id': site + '#website' }, mainEntity: { '@id': site + '#person' } }
    : { '@context': 'https://schema.org', '@type': 'TechArticle', headline: need(ar, 'title', file), description: desc, url: arUrl,
        mainEntityOfPage: arUrl, inLanguage: 'ar', author: { '@id': site + '#person' },
        image: (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] };
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);

  // Assets live one level up; page-to-page links stay relative on purpose.
  html = html.replace(/(\s(?:href|src)=")(site\.css|site\.js|assets\/|Abdelrahman_CV\.pdf)/g, '$1../$2');

  html = html.replace('<head>', `<head>\n<!-- Generated from /${file} by .github/scripts/build-ar.js. Edit the English page and its Arabic dictionary, then run the script. -->`);
  fs.mkdirSync(path.join(root, 'ar'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ar', file), html);
}

if (missing.length) {
  console.error('Missing Arabic strings (English was kept):\n- ' + missing.join('\n- '));
  process.exit(1);
}
console.log(`Built ${Object.keys(pages).length} Arabic pages in /ar/.`);
