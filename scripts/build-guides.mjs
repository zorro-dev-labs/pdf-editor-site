// Builds the website guides from content/guides/*.md into guides/ and the competitor
// comparison pages from content/alternatives/*.md into alternatives/, plus both hub pages,
// sitemap.xml and robots.txt.
//   node scripts/build-guides.mjs
// Each .md starts with a JSON front matter block between lines of ---.
// Guides with "draft": true (wave 3, tools not shipped yet) are skipped.
// Body syntax: normal Markdown, plus
//   ![alt text](shot-name)   -> screenshot from guides/img/shot-name.webp
//   {{cta}}                  -> install box
//   > Note text              -> highlighted note
//   ## Frequently asked questions, then ### Question / answer  -> FAQ (also as FAQPage data)
import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SECTIONS = { guides: 'Guides', alternatives: 'Alternatives' };
const OUT = path.join(root, 'guides'); // guide screenshots live in guides/img
const SITE = 'https://pdf-editor.one';
const STORE = 'https://chromewebstore.google.com/detail/offline-pdf-editor/ifoemnoigkcnnlfmkcfkckmjgaokehho';
const storeUrl = (content) => `${STORE}?utm_source=pdf-editor.one&utm_medium=guide&utm_content=${content}`;

// Facts about the product, shared by structured data, llms.txt and llms-full.txt.
const PRODUCT = {
  name: 'Offline PDF Editor',
  summary: 'A free PDF editor for Google Chrome that runs entirely on the user\'s own computer. It edits PDF text, signs, fills forms, redacts, merges, splits, compresses, runs OCR and password-protects PDFs without uploading them anywhere, and keeps working with no internet connection.',
  features: ['Edit the existing text of a PDF', 'True redaction (content under the boxes is deleted from the file)', 'Sign by drawing or typing', 'Fill in PDF forms', 'Highlight, add text, draw and insert images', 'Merge PDFs and organise pages (reorder, rotate, delete, insert)', 'Split PDFs and extract pages', 'Compress PDFs (light, balanced, strong) and batch compression', 'Password protection with AES-256 encryption, optional copy and print restrictions', 'Open password-protected PDFs and remove a known password', 'OCR to make scanned PDFs searchable (English)', 'PDF to PNG, JPG or WebP images; images to PDF', 'Extract embedded images', 'View and remove document metadata', 'Batch processing for many files'],
  facts: ['Price: free. No trial, no paid tier, no ads, no account.', 'Privacy: files are processed in the browser on the user\'s computer and never uploaded. The editor has no server and makes no external network requests; a counter in the editor shows requests that leave the device (zero).', 'Works offline after installation.', 'Platforms: desktop Google Chrome 120 or newer on Windows, macOS, Linux and ChromeOS.', 'Install: Chrome Web Store.', 'Limits: OCR recognises English only. No conversion to or from Word, Excel or PowerPoint. New text in Hebrew, Arabic or Indian scripts is not supported yet.', 'Publisher: Zorro Dev Labs LLC. Support: support@zorrolabs.dev.'],
};
const ORG = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Zorro Dev Labs LLC', url: `${SITE}/`, email: 'support@zorrolabs.dev', logo: `${SITE}/assets/site/icon-128.png` };
const APP = {
  '@type': 'SoftwareApplication', '@id': `${SITE}/#app`, name: PRODUCT.name, url: `${SITE}/`, description: PRODUCT.summary,
  applicationCategory: 'BusinessApplication', applicationSubCategory: 'PDF editor', operatingSystem: 'Windows, macOS, Linux, ChromeOS',
  browserRequirements: 'Requires Google Chrome 120 or newer (desktop)', softwareRequirements: 'Google Chrome', installUrl: STORE, downloadUrl: STORE,
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: PRODUCT.features,
  screenshot: `${SITE}/guides/img/pdf-open.webp`, image: `${SITE}/assets/site/og-1200.png`, publisher: { '@id': `${SITE}/#org` },
};

const CATEGORIES = [
  ['start', 'Start here'],
  ['edit', 'Edit, sign and fill'],
  ['pages', 'Organise pages'],
  ['convert', 'Convert'],
  ['protect', 'Protect and privacy'],
  ['optimise', 'Optimise'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (md) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*_`>|#]/g, '').replace(/\s+/g, ' ').trim();
const fmtDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function parse(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta = JSON.parse(m[1]);
  for (const k of ['slug', 'title', 'description', 'h1', 'summary', 'category', 'keyword', 'updated']) if (!meta[k]) throw new Error(`${file}: missing ${k}`);
  if (meta.title.length > 60) console.warn(`! ${meta.slug}: title is ${meta.title.length} chars`);
  if (meta.description.length < 120 || meta.description.length > 160) console.warn(`! ${meta.slug}: description is ${meta.description.length} chars`);
  return { ...meta, body: m[2] };
}

const all = Object.keys(SECTIONS).flatMap((section) => {
  const dir = path.join(root, 'content', section);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md')
    .map((f) => ({ ...parse(path.join(dir, f)), section }))
    .map((g) => ({ ...g, href: `/${section}/${g.slug}/` }));
});
// DRAFTS=1 also builds the drafts, to preview them locally. Never commit that output.
const guides = all.filter((g) => !g.draft || process.env.DRAFTS);
const bySlug = Object.fromEntries(guides.map((g) => [g.slug, g]));
if (Object.keys(bySlug).length !== guides.length) throw new Error('duplicate slug');
const alternatives = guides.filter((g) => g.section === 'alternatives').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

function render(g) {
  const marked = new Marked();
  const faqs = [];
  marked.use({
    renderer: {
      image({ href, text }) {
        if (!/^[a-z0-9-]+$/.test(href)) throw new Error(`${g.slug}: bad image ${href}`);
        if (!fs.existsSync(path.join(OUT, 'img', href + '.webp'))) throw new Error(`${g.slug}: missing screenshot ${href}`);
        return `<figure class="shot"><img src="/guides/img/${href}.webp" width="1280" height="800" loading="lazy" decoding="async" alt="${esc(text)}"></figure>`;
      },
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
      blockquote({ tokens }) { return `<aside class="note">${this.parser.parse(tokens)}</aside>\n`; },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const ext = /^https?:/.test(href) && !href.startsWith(SITE);
        if (ext) return `<a href="${esc(href)}" rel="noopener nofollow">${inner}</a>`;
        const m = href.match(/^\/(guides|alternatives)\/([^/]+)\//);
        if (m && !(bySlug[m[2]] && bySlug[m[2]].section === m[1])) throw new Error(`${g.slug}: link to unknown or draft page ${href}`);
        return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' rel="noopener"' : ''}>${inner}</a>`;
      },
    },
  });
  // Collect FAQ pairs for structured data.
  const faqPart = g.body.split(/^## Frequently asked questions\s*$/m)[1];
  if (faqPart) {
    const section = faqPart.split(/^## /m)[0];
    for (const q of section.split(/^### /m).slice(1)) {
      const [question, ...rest] = q.split('\n');
      const answer = rest.join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
      faqs.push({ question: question.trim(), answer });
    }
  }
  // HowTo from "## Step N: ..." sections
  const steps = [];
  for (const part of g.body.split(/^## /m).slice(1)) {
    const m = part.match(/^Step \d+: (.+)\n([\s\S]*)$/);
    if (!m) continue;
    const img = m[2].match(/!\[[^\]]*\]\(([a-z0-9-]+)\)/);
    const text = plain(m[2].replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\{\{cta\}\}/g, '').split(/\n## /)[0]).slice(0, 500);
    steps.push({ '@type': 'HowToStep', position: steps.length + 1, name: m[1].trim(), text, ...(img ? { image: `${SITE}/guides/img/${img[1]}.webp` } : {}) });
  }
  const body = marked.parse(g.body).replace(/<p>\{\{cta\}\}<\/p>/g, cta(g, 'inline'));
  const words = g.body.replace(/[#>*_`![\]()-]/g, ' ').split(/\s+/).filter(Boolean).length;
  return { body, faqs, steps, minutes: Math.max(2, Math.round(words / 220)) };
}

function cta(g, where) {
  return `<div class="g-cta"><div><b>Offline PDF Editor</b><span>Free for Chrome. Your PDFs never leave your computer, and it works with no internet connection.</span></div><a class="btn btn-primary" href="${storeUrl(g ? `${g.slug}-${where}` : where)}" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chrome"/></svg>Add to Chrome, it's free</a></div>`;
}

const ICONS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<g id="i-chrome" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="M21.2 8H12M3.9 6.1 8.5 14M10.9 21.9 15.5 14"/></g>
<g id="i-arrow" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></g>
</defs></svg>`;

// Footer with link columns, shared by every generated page and written into index.html
// between the footer markers.
const FOOTER_GUIDES = [['edit-pdf-text', 'Edit PDF text'], ['redact-pdf', 'Redact a PDF'], ['sign-pdf', 'Sign a PDF'], ['merge-pdf-without-uploading', 'Merge PDFs'], ['split-pdf', 'Split a PDF'], ['compress-pdf', 'Compress a PDF'], ['password-protect-pdf', 'Password protect a PDF'], ['ocr-pdf', 'OCR a scanned PDF']];
function footer() {
  const col = (title, links) => `<div class="f-col"><h2>${title}</h2><ul>${links.map(([h, t]) => `<li><a href="${h}">${esc(t)}</a></li>`).join('')}</ul></div>`;
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="f-brand"><a class="brand" href="/"><img src="/assets/site/logo.svg" alt="" width="24" height="24"><span>Offline <em>PDF</em> Editor</span></a><p>A free PDF editor for Chrome. Your files never leave your computer.</p><a class="f-store" href="${storeUrl('footer')}" rel="noopener">Get it on the Chrome Web Store</a></div>
    ${col('Guides', [...FOOTER_GUIDES.filter(([s]) => bySlug[s]).map(([s, t]) => [bySlug[s].href, t]), ['/guides/', 'All guides']])}
    ${col('Compare', [...alternatives.map((g) => [g.href, `${g.competitor} alternative`]), ['/alternatives/', 'All comparisons']])}
    ${col('Product', [['/#features', 'Features'], ['/#privacy', 'Privacy by design'], ['/#faq', 'FAQ'], ['/privacy-policy.html', 'Privacy policy'], ['mailto:support@zorrolabs.dev', 'Support']])}
  </div>
  <div class="wrap f-bottom"><span>© 2026 Zorro Dev Labs LLC</span><span>Product names are trademarks of their owners.</span></div>
</footer>`;
}

function shell({ title, description, canonical, ogImage, jsonld, body, markdown = false }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/site/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/site/icon-128.png">
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/guides/guides.css">
<link rel="canonical" href="${canonical}">
${markdown ? `<link rel="alternate" type="text/markdown" href="${canonical}index.md">` : ''}
<meta property="og:type" content="article">
<meta property="og:site_name" content="Offline PDF Editor">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>
<body>
${ICONS}
<header class="nav">
  <div class="wrap">
    <a class="brand" href="/"><img src="/assets/site/logo.svg" alt="" width="28" height="28"><span>Offline <em>PDF</em> Editor</span></a>
    <nav class="nav-links" aria-label="Site">
      <a href="/#features">Features</a>
      <a href="/#privacy">Privacy</a>
      <a href="/guides/">Guides</a>
      <a href="/#faq">FAQ</a>
    </nav>
    <a class="btn btn-primary btn-small" href="${storeUrl('nav')}" rel="noopener">Get it free</a>
  </div>
</header>
<main>
${body}
</main>
${footer()}
</body>
</html>
`;
}

function guidePage(g) {
  const { body, faqs, steps, minutes } = render(g);
  const canonical = `${SITE}${g.href}`;
  const related = (g.related || []).map((s) => bySlug[s]).filter(Boolean);
  const isAlt = g.section === 'alternatives';
  const catName = isAlt ? 'Comparison' : Object.fromEntries(CATEGORIES)[g.category];
  const jsonld = [
    {
      '@context': 'https://schema.org', '@type': 'Article', headline: g.h1, description: g.description,
      image: g.hero ? `${SITE}/guides/img/${g.hero}.webp` : `${SITE}/assets/site/og-1200.png`,
      datePublished: g.published || g.updated, dateModified: g.updated, mainEntityOfPage: canonical,
      author: ORG, publisher: ORG, about: isAlt ? [APP, { '@type': 'SoftwareApplication', name: g.competitor }] : APP,
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: SECTIONS[g.section], item: `${SITE}/${g.section}/` },
        { '@type': 'ListItem', position: 3, name: g.h1, item: canonical },
      ],
    },
  ];
  if (steps.length >= 2) jsonld.push({ '@context': 'https://schema.org', '@type': 'HowTo', name: g.h1, description: plain(g.summary), totalTime: `PT${Math.max(1, steps.length)}M`, tool: { '@type': 'HowToTool', name: PRODUCT.name }, step: steps });
  if (faqs.length) jsonld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) });
  const html = `<article class="guide wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>›</span><a href="/${g.section}/">${SECTIONS[g.section]}</a><span>›</span><span>${esc(catName)}</span></nav>
  <header class="g-head">
    <h1>${esc(g.h1)}</h1>
    <p class="g-lead">${new Marked().parseInline(g.summary)}</p>
    <p class="g-meta">${isAlt ? `Facts checked ${fmtDate(g.checked || g.updated)}` : `Updated ${fmtDate(g.updated)}`} · ${minutes} min read · Works in Chrome on Windows, Mac, Linux and ChromeOS</p>
  </header>
  ${g.hero ? `<figure class="shot hero-shot"><img src="/guides/img/${g.hero}.webp" width="1280" height="800" alt="${esc(g.heroAlt || g.h1)}" fetchpriority="high"></figure>` : ''}
  <div class="g-body">
${body}
  </div>
  ${cta(g, 'end')}
  ${isAlt ? `<aside class="g-legal"><p>Facts about ${esc(g.competitor)} were checked on ${fmtDate(g.checked || g.updated)} from its own website${g.sources?.length ? `: ${g.sources.map(([l, u]) => `<a href="${esc(u)}" rel="noopener nofollow">${esc(l)}</a>`).join(', ')}` : ''}. Prices, limits and features change, so check there before you decide.</p><p>${esc(g.competitor)} is a trademark of its owner. Offline PDF Editor is not affiliated with, endorsed by or sponsored by ${esc(g.competitor)} or its owner. The name is used only to describe and compare.</p></aside>` : ''}
  ${related.length ? `<section class="g-related"><h2>${isAlt ? 'More guides and comparisons' : 'Related guides'}</h2><ul>${related.map((r) => `<li><a href="${r.href}"><b>${esc(r.h1)}</b><span>${esc(r.card || r.description)}</span></a></li>`).join('')}</ul></section>` : ''}
</article>`;
  return shell({ markdown: true, title: g.title, description: g.description, canonical, ogImage: g.hero ? `${SITE}/guides/img/${g.hero}.webp` : `${SITE}/assets/site/og-1200.png`, jsonld, body: html });
}

function hubPage() {
  const canonical = `${SITE}/guides/`;
  const sections = CATEGORIES.map(([key, name]) => {
    const list = guides.filter((g) => g.section === 'guides' && g.category === key).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    if (!list.length) return '';
    return `<section class="hub-sec"><h2>${esc(name)}</h2><ul class="hub-list">${list.map((g) => `<li><a href="${g.href}"><b>${esc(g.h1)}</b><span>${esc(g.card || g.description)}</span></a></li>`).join('')}</ul></section>`;
  }).join('\n');
  const body = `<div class="guide wrap hub">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>›</span><span>Guides</span></nav>
  <header class="g-head">
    <h1>PDF guides: do it on your own computer</h1>
    <p class="g-lead">Step-by-step guides for editing, signing, redacting, merging, compressing and protecting PDFs for free, without uploading them to a website. Every guide uses Offline PDF Editor for Chrome, which works with no internet connection.</p>
  </header>
${sections}
${alternatives.length ? `<section class="hub-sec"><h2>Compare with other PDF tools</h2><ul class="hub-list">${alternatives.map((g) => `<li><a href="${g.href}"><b>${esc(g.h1)}</b><span>${esc(g.card || g.description)}</span></a></li>`).join('')}</ul></section>` : ''}
  ${cta(null, 'guides-hub')}
</div>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'PDF guides', url: canonical, hasPart: guides.filter((g) => g.section === 'guides').map((g) => ({ '@type': 'Article', headline: g.h1, url: `${SITE}${g.href}` })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Guides', item: canonical }] },
  ];
  return shell({ title: 'Free PDF Guides: Edit, Sign, Merge Without Uploading', description: 'Step-by-step guides to edit, sign, redact, merge, compress and password-protect PDFs for free, on your own computer. No upload, no account, works offline.', canonical, ogImage: `${SITE}/assets/site/og-1200.png`, jsonld, body });
}

function altHubPage() {
  const canonical = `${SITE}/alternatives/`;
  const body = `<div class="guide wrap hub">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>›</span><span>Alternatives</span></nav>
  <header class="g-head">
    <h1>Free PDF editor alternatives that don't upload your files</h1>
    <p class="g-lead">How Offline PDF Editor compares with popular PDF websites and desktop apps: where your files go, what's free, and what each one is good at. Facts are checked against each product's own website and dated on every page.</p>
  </header>
  <section class="hub-sec"><h2>Comparisons</h2><ul class="hub-list">${alternatives.map((g) => `<li><a href="${g.href}"><b>${esc(g.h1)}</b><span>${esc(g.card || g.description)}</span></a></li>`).join('')}</ul></section>
  <p class="g-meta">Product names are trademarks of their owners. Offline PDF Editor is not affiliated with them.</p>
  ${cta(null, 'alternatives-hub')}
</div>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'PDF editor alternatives', url: canonical, hasPart: alternatives.map((g) => ({ '@type': 'Article', headline: g.h1, url: `${SITE}${g.href}` })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Alternatives', item: canonical }] },
  ];
  return shell({ title: 'Private PDF Editor Alternatives: No Upload, Free', description: 'Compare Offline PDF Editor with Smallpdf, iLovePDF, Adobe Acrobat, Sejda and PDF24: where your files go, what is free, and which tool fits your job.', canonical, ogImage: `${SITE}/assets/site/og-1200.png`, jsonld, body });
}

// Write pages, removing folders of guides that no longer exist (or became drafts).
for (const section of Object.keys(SECTIONS)) {
  const dir = path.join(root, section);
  fs.mkdirSync(dir, { recursive: true });
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory() && d.name !== 'img' && bySlug[d.name]?.section !== section) fs.rmSync(path.join(dir, d.name), { recursive: true });
  }
}
for (const g of guides) {
  fs.mkdirSync(path.join(root, g.section, g.slug), { recursive: true });
  fs.writeFileSync(path.join(root, g.section, g.slug, 'index.html'), guidePage(g));
}
fs.writeFileSync(path.join(OUT, 'index.html'), hubPage());
fs.writeFileSync(path.join(root, 'alternatives/index.html'), altHubPage());

// ---------- agent-readable copies: per-page Markdown, llms.txt, llms-full.txt ----------
const abs = (md) => md.replace(/\]\(\/(?!\/)/g, `](${SITE}/`);
function pageMarkdown(g) {
  let b = g.body
    .replace(/!\[([^\]]*)\]\(([a-z0-9-]+)\)/g, (_, alt, shot) => `![${alt}](${SITE}/guides/img/${shot}.webp)`)
    .replace(/\{\{cta\}\}/g, `Install Offline PDF Editor (free) from the Chrome Web Store: ${STORE}`)
    .replace(/<span class="(yes|no)">([^<]*)<\/span>/g, '$2');
  const head = `# ${g.h1}\n\nSource: ${SITE}${g.href}\n${g.section === 'alternatives' ? `Facts checked: ${g.checked || g.updated}` : `Updated: ${g.updated}`}\n\n> ${plain(g.summary)}\n\n`;
  const tail = g.section === 'alternatives' ? `\n\n---\n${g.competitor} is a trademark of its owner. Offline PDF Editor is not affiliated with ${g.competitor}. Facts about ${g.competitor} were checked on ${g.checked || g.updated} from: ${(g.sources || []).map(([l, u]) => `${l} (${u})`).join(', ')}.\n` : '\n';
  return abs(head + b.trim()) + tail;
}
for (const g of guides) fs.writeFileSync(path.join(root, g.section, g.slug, 'index.md'), pageMarkdown(g));

const about = `# ${PRODUCT.name}

> ${PRODUCT.summary}

${PRODUCT.facts.map((f) => `- ${f}`).join('\n')}

Features:
${PRODUCT.features.map((f) => `- ${f}`).join('\n')}
`;
const list = (items) => items.map((g) => `- [${g.h1}](${SITE}${g.href}index.md): ${plain(g.card || g.description)}`).join('\n');
const guideItems = guides.filter((g) => g.section === 'guides');
fs.writeFileSync(path.join(root, 'llms.txt'), `${about}
Website: ${SITE}/
Chrome Web Store: ${STORE}
Privacy policy: ${SITE}/privacy-policy.html
Everything below in one file: ${SITE}/llms-full.txt

## Guides

${CATEGORIES.map(([k, name]) => { const l = guideItems.filter((g) => g.category === k).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)); return l.length ? `### ${name}\n\n${list(l)}\n` : ''; }).filter(Boolean).join('\n')}
## Comparisons with other PDF tools

${list(alternatives)}

## Optional

- [Privacy policy](${SITE}/privacy-policy.html)
- [Sitemap](${SITE}/sitemap.xml)
`);
fs.writeFileSync(path.join(root, 'llms-full.txt'), `${about}
Website: ${SITE}/
Chrome Web Store: ${STORE}

This file contains every guide and comparison on ${SITE}, as Markdown.

${[...guideItems, ...alternatives].map((g) => `\n---\n\n${pageMarkdown(g).replace(/^# /, '## ')}`).join('')}`);

// Homepage structured data
const homeFaq = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => ({ '@type': 'Question', name: plain(m[1]), acceptedAnswer: { '@type': 'Answer', text: plain(m[2]) } }));
const homeLd = { '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: PRODUCT.name, publisher: { '@id': `${SITE}/#org` } },
  ORG, APP,
  ...(homeFaq.length ? [{ '@type': 'FAQPage', mainEntity: homeFaq }] : []),
] };

const indexFile = path.join(root, 'index.html');
const home = fs.readFileSync(indexFile, 'utf8');
const fm = home.match(/<!-- footer:start[^>]*-->[\s\S]*<!-- footer:end -->/);
if (!fm) throw new Error('index.html: footer markers missing');
const jm = home.match(/<!-- jsonld:start[^>]*-->[\s\S]*<!-- jsonld:end -->/);
if (!jm) throw new Error('index.html: jsonld markers missing');
fs.writeFileSync(indexFile, home.replace(fm[0], `<!-- footer:start (generated by scripts/build-guides.mjs) -->\n${footer()}\n<!-- footer:end -->`)
  .replace(jm[0], `<!-- jsonld:start (generated by scripts/build-guides.mjs) -->\n<script type="application/ld+json">${JSON.stringify(homeLd)}</script>\n<!-- jsonld:end -->`));

const latest = guides.map((g) => g.updated).sort().at(-1);
const urls = [[`${SITE}/`, latest], [`${SITE}/guides/`, latest], [`${SITE}/alternatives/`, latest], ...guides.map((g) => [`${SITE}${g.href}`, g.updated]), [`${SITE}/privacy-policy.html`, null]];
fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url><loc>${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
// AI assistants and their search crawlers are welcome: we want them to find and recommend the editor.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Applebot', 'Bingbot', 'DuckAssistBot', 'MistralAI-User', 'Amazonbot', 'meta-externalagent', 'CCBot'];
fs.writeFileSync(path.join(root, 'robots.txt'), `# Search engines and AI assistants are welcome to read and cite this site.
# A summary for AI assistants: ${SITE}/llms.txt (full text: ${SITE}/llms-full.txt)

User-agent: *
Allow: /

${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`Built ${guides.length - alternatives.length} guides and ${alternatives.length} comparison pages (${all.length - guides.length} drafts skipped).`);
