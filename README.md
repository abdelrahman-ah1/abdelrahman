# Abdelrahman Ahmed Abdelazeez | Portfolio

Live site: https://abdelrahman1.me

Personal portfolio of a full-stack software engineer and Computer Science student at MSA University (Giza, Egypt). English and Arabic, with a light/dark theme.

## What is on the site

- Selected work: Zahra Medical (client website), Dinylo (restaurant POS), IoT predictive maintenance, Huffman coding, 2D arcade game
- Case-study pages: `zahra-medical.html`, `dinylo.html`
- Experience, skills, contact, and a downloadable CV (`Abdelrahman_CV.pdf`)

## Stack

Plain HTML, CSS and JavaScript. No build step. Hosted on GitHub Pages with the custom domain in `CNAME`.

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Layout

- `index.html`: home page (page-specific styles and motion are inline)
- `zahra-medical.html`, `dinylo.html`: case studies
- `ar/`: the Arabic pages, generated (don't edit by hand; see Translations)
- `404.html`: shown by GitHub Pages for missing URLs, in both languages (uses absolute paths)
- `site.css`: shared colours, header, buttons, contact band, footer and case-study layout
- `site.js`: shared light/dark theme toggle and the English/Arabic button
- `cv.html`: web version of the CV (not linked from the site)
- `assets/`: project images and social share cards
- `Abdelrahman_CV.pdf`, `Abdelrahman_CV.docx`: the CV
- `sitemap.xml`, `robots.txt`: search engine files (the sitemap lists both languages)
- `.github/scripts/build-ar.js`: builds `ar/` from the English pages
- `.github/scripts/site-check.js`: the checks CI runs on every push

## Translations

English is written directly in the HTML. Each translatable element carries a key:

- `data-i18n="key"` replaces the text
- `data-i18n-html="key"` replaces the inner HTML (only for strings with inline tags such as `<strong>`)
- `data-i18n-attr="alt:key"` replaces an attribute

The Arabic for those keys lives in `window.SITE_I18N.ar` in a small script near the bottom of each page, together with `docTitle`, `metaDesc` and `ogAlt` for the page title, search description and share-image text.

Each language has its own URL so search engines can index both: English at the root, Arabic under `/ar/`. The Arabic pages are generated:

```sh
node .github/scripts/build-ar.js
```

Run it after changing any English page or Arabic string and commit `ar/` along with your change. It stops with a list if a key has no Arabic. CI fails if the committed `ar/` pages are out of date.

Every page names its other-language version with `<link rel="alternate" hreflang>`, and the sitemap does the same. The language button goes to that page and remembers the choice, so a returning visitor who picked Arabic lands on `/ar/`. Links and URLs stay in the HTML only, so the two languages can't point to different places.

## Contact

abdelrahmanah06@gmail.com
