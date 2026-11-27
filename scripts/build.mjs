import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';

const SITE = 'https://kabakawebstudios.co.ke';
const BRAND = 'KABAKA Web Studio';
const OUT = 'dist';
const PER_PAGE = 12;
const WHATSAPP = 'https://wa.me/254795149469?text=Hi%20KABAKA%2C%20I%27d%20like%20to%20start%20a%20project';
const DEFAULT_IMAGE = `${SITE}/assets/og-cover.jpg`;
const LOGO = `${SITE}/assets/logo.png`;

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
const iso = d => new Date(d).toISOString();
const fmt = d => new Date(d).toLocaleDateString('en-KE', { year:'numeric', month:'long', day:'numeric' });
const abs = u => !u ? null : /^https?:/.test(u) ? u : SITE + (u.startsWith('/') ? u : '/' + u);
const write = (p, c) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, c); };
const maxDate = l => l.filter(Boolean).sort().pop() || null;
const gitDate = f => { try { const o = execSync(`git log -1 --format=%cI -- ${f}`, { encoding:'utf8' }).trim(); return o ? iso(o) : null; } catch { return null; } };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
const SKIP = new Set(['node_modules','.git','.github','.venv',OUT,'scripts','posts','package.json','package-lock.json']);
for (const name of readdirSync('.')) {
  if (SKIP.has(name)) continue;
  if (name === 'assets') {
    const assetsOut = join(OUT, 'assets');
    mkdirSync(assetsOut, { recursive: true });
    for (const asset of readdirSync(name)) {
      if (/\.(mp4|crdownload)$/i.test(asset)) continue;
      cpSync(join(name, asset), join(assetsOut, asset), { recursive: true });
    }
  } else {
    cpSync(name, join(OUT, name), { recursive: true });
  }
}

function renderBody(md) {
  const toc = [];
  let html = marked.parse(md);
  html = html.replace(/<h([23])>(.*?)<\/h\1>/g, (m, l, t) => {
    const text = t.replace(/<[^>]+>/g, '');
    const id = slugify(text);
    if (l === '2') toc.push({ id, text });
    return `<h${l} id="${id}">${t}</h${l}>`;
  });
  html = html.replace(/<img /g, '<img loading="lazy" decoding="async" ');
  return { html, toc };
}

const warn = [];
const all = !existsSync('posts') ? [] : readdirSync('posts').filter(f => f.endsWith('.md')).map(file => {
  const { data, content } = matter(readFileSync(join('posts', file), 'utf8'));
  for (const k of ['title','description','date']) if (!data[k]) throw new Error(`posts/${file}: missing "${k}" in frontmatter`);
  const dl = String(data.description).length;
  const words = content.split(/\s+/).filter(Boolean).length;
  if (String(data.title).length > 60) warn.push(`${file}: title is ${String(data.title).length} chars (aim for 60 or fewer)`);
  if (dl < 110 || dl > 160) warn.push(`${file}: description is ${dl} chars (aim for 110-160)`);
  if (words < 600) warn.push(`${file}: only ${words} words (thin content ranks poorly; aim for 800+)`);
  const { html, toc } = renderBody(content);
  return {
    slug: file.replace(/\.md$/, ''),
    title: data.title, description: data.description,
    date: new Date(data.date), updated: new Date(data.updated || data.date),
    category: data.category || 'Journal', tags: data.tags || [],
    cover: data.cover || null, coverAlt: data.coverAlt || data.title,
    draft: !!data.draft, html, toc, minutes: Math.max(1, Math.round(words / 200))
  };
});
const posts = all.filter(p => !p.draft && p.date <= new Date()).sort((a, b) => b.date - a.date);

const jsonScript = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

const layout = ({ title, description, canonical, image = DEFAULT_IMAGE, type = 'website', jsonld = [], body, extraHead = '' }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${image}">
<link rel="alternate" type="application/rss+xml" title="${BRAND} Journal" href="${SITE}/blog/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Space+Grotesk:wght@500;600;700&family=Space+Mono:wght@400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/blog.css">
${extraHead}
${jsonld.map(jsonScript).join('\n')}
</head>
<body>
<header class="site-header">
  <a class="logo" href="/">KABAKA</a>
  <nav><a class="hide-sm" href="/#work">Work</a><a class="hide-sm" href="/#pricing">Pricing</a><a href="/blog/">Blog</a><a href="/#contact">Contact</a></nav>
</header>
${body}
<footer class="site-footer">© ${new Date().getFullYear()} ${BRAND} · Nairobi, Kenya · <a href="${WHATSAPP}">WhatsApp</a> · <a href="/blog/feed.xml">RSS</a></footer>
</body>
</html>`;

const card = p => `<a class="card" href="/blog/${p.slug}/">
  ${p.cover ? `<div class="card-img"><img src="${esc(p.cover)}" alt="${esc(p.coverAlt)}" loading="lazy" decoding="async"></div>` : ''}
  <div class="meta">${esc(p.category)} · ${fmt(p.date)}</div>
  <h3>${esc(p.title)}</h3>
  <p>${esc(p.description)}</p>
</a>`;

const cats = new Map();
for (const p of posts) {
  const k = slugify(p.category);
  if (!cats.has(k)) cats.set(k, { name: p.category, items: [] });
  cats.get(k).items.push(p);
}
const catChips = (activeKey = '') => `<div class="chips"><a class="${activeKey === '' ? 'on' : ''}" href="/blog/">All</a>${[...cats.entries()].map(([k, c]) => `<a class="${k === activeKey ? 'on' : ''}" href="/blog/category/${k}/">${esc(c.name)}</a>`).join('')}</div>`;

function listing({ heading, intro, basePath, items, catKey = '', metaTitle }) {
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  for (let i = 1; i <= pages; i++) {
    const slice = items.slice((i - 1) * PER_PAGE, i * PER_PAGE);
    const path = i === 1 ? basePath : `${basePath}page/${i}/`;
    const prev = i === 2 ? basePath : `${basePath}page/${i - 1}/`;
    const pager = pages > 1 ? `<nav class="pager">${i > 1 ? `<a rel="prev" href="${prev}">← Newer</a>` : '<span></span>'}<span>Page ${i} of ${pages}</span>${i < pages ? `<a rel="next" href="${basePath}page/${i + 1}/">Older →</a>` : '<span></span>'}</nav>` : '';
    const jsonld = i === 1 ? [{
      '@context': 'https://schema.org', '@type': 'Blog', name: heading, url: SITE + basePath,
      publisher: { '@type': 'Organization', name: BRAND },
      blogPost: slice.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}/`, datePublished: iso(p.date) }))
    }] : [];
    write(join(OUT, path, 'index.html'), layout({
      title: (metaTitle || heading) + (i > 1 ? ` – Page ${i}` : '') + ` | ${BRAND}`,
      description: intro, canonical: SITE + path, jsonld,
      body: `<main class="wrap"><p class="eyebrow">Journal</p><h1>${esc(heading)}</h1><p class="lede">${esc(intro)}</p>${catChips(catKey)}<div class="grid">${slice.map(card).join('')}</div>${pager}</main>`
    }));
  }
}

listing({
  heading: 'Web design, SEO & automation insights for Kenyan businesses',
  metaTitle: 'Journal: Web Design, SEO & Automation',
  intro: 'Practical guides on websites, search visibility and business automation, written for businesses in Nairobi and across Kenya.',
  basePath: '/blog/', items: posts
});
for (const [k, c] of cats) listing({
  heading: c.name, intro: `${c.name} articles from ${BRAND}: practical guides for businesses in Kenya.`,
  basePath: `/blog/category/${k}/`, items: c.items, catKey: k
});

for (const p of posts) {
  const url = `${SITE}/blog/${p.slug}/`;
  const image = abs(p.cover) || DEFAULT_IMAGE;
  const catKey = slugify(p.category);
  const related = posts.filter(x => x.slug !== p.slug && x.category === p.category).slice(0, 3);
  const jsonld = [
    {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: p.title, description: p.description, image: [image],
      datePublished: iso(p.date), dateModified: iso(p.updated),
      author: { '@type': 'Organization', name: BRAND, url: SITE },
      publisher: { '@type': 'Organization', name: BRAND, logo: { '@type': 'ImageObject', url: LOGO } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': url }, keywords: p.tags.join(', ')
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Journal', item: SITE + '/blog/' },
        { '@type': 'ListItem', position: 3, name: p.title, item: url }
      ]
    }
  ];
  const toc = p.toc.length >= 3
    ? `<nav class="toc"><strong>On this page</strong><ol>${p.toc.map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav>` : '';
  write(join(OUT, 'blog', p.slug, 'index.html'), layout({
    title: `${p.title} | ${BRAND}`, description: p.description, canonical: url, image, type: 'article', jsonld,
    extraHead: `<meta property="article:published_time" content="${iso(p.date)}"><meta property="article:modified_time" content="${iso(p.updated)}"><meta property="article:section" content="${esc(p.category)}">`,
    body: `<main class="wrap article">
<nav class="crumbs"><a href="/">Home</a> / <a href="/blog/">Journal</a> / <a href="/blog/category/${catKey}/">${esc(p.category)}</a></nav>
<p class="eyebrow">${esc(p.category)}</p>
<h1>${esc(p.title)}</h1>
<div class="meta">By ${BRAND} · <time datetime="${iso(p.date)}">${fmt(p.date)}</time>${+p.updated !== +p.date ? ` · Updated <time datetime="${iso(p.updated)}">${fmt(p.updated)}</time>` : ''} · ${p.minutes} min read</div>
${p.cover ? `<img class="cover" src="${esc(p.cover)}" alt="${esc(p.coverAlt)}" fetchpriority="high">` : ''}
${toc}
<div class="prose">${p.html}</div>
<aside class="cta"><h3>Want this done for your business?</h3><p>Tell us what you're building and we'll reply within 24 hours.</p><a class="btn" href="${WHATSAPP}">Chat on WhatsApp</a> <a class="btn ghost" href="/#contact">Start a project</a></aside>
${related.length ? `<section class="related"><h2>Keep reading</h2><div class="grid">${related.map(card).join('')}</div></section>` : ''}
</main>`
  }));
}

const xml = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const urlEntry = ({ loc, lastmod, images = [] }) =>
  `  <url>\n    <loc>${xml(loc)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ''}${images.map(i => `    <image:image><image:loc>${xml(i)}</image:loc></image:image>\n`).join('')}  </url>`;
const urlset = es => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${es.map(urlEntry).join('\n')}\n</urlset>\n`;

const newest = maxDate(posts.map(p => iso(p.updated)));
const pageEntries = [{ loc: SITE + '/', lastmod: gitDate('index.html') }, { loc: SITE + '/blog/', lastmod: newest }];
const blogEntries = [
  ...posts.map(p => ({ loc: `${SITE}/blog/${p.slug}/`, lastmod: iso(p.updated), images: p.cover ? [abs(p.cover)] : [] })),
  ...[...cats.entries()].map(([k, c]) => ({ loc: `${SITE}/blog/category/${k}/`, lastmod: maxDate(c.items.map(p => iso(p.updated))) }))
];
const children = [{ file: 'sitemap-pages.xml', body: urlset(pageEntries), lastmod: maxDate(pageEntries.map(e => e.lastmod)) }];
if (blogEntries.length) children.push({ file: 'sitemap-blog.xml', body: urlset(blogEntries), lastmod: newest });
for (const c of children) write(join(OUT, c.file), c.body);
write(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${children.map(c => `  <sitemap>\n    <loc>${SITE}/${c.file}</loc>\n${c.lastmod ? `    <lastmod>${c.lastmod}</lastmod>\n` : ''}  </sitemap>`).join('\n')}\n</sitemapindex>\n`);

write(join(OUT, 'blog', 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${BRAND} Journal</title><link>${SITE}/blog/</link><description>Web design, SEO and automation insights for Kenyan businesses.</description>\n${posts.slice(0, 30).map(p => `<item><title>${xml(p.title)}</title><link>${SITE}/blog/${p.slug}/</link><guid>${SITE}/blog/${p.slug}/</guid><pubDate>${p.date.toUTCString()}</pubDate><description>${xml(p.description)}</description></item>`).join('\n')}\n</channel></rss>\n`);

console.log(`Built ${posts.length} posts, ${cats.size} categories.`);
if (warn.length) console.log('\nSEO warnings:\n - ' + warn.join('\n - '));
