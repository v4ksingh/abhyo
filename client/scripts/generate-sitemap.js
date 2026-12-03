/**
 * generate-sitemap.js  (ESM — works with "type": "module" in package.json)
 * Run: node scripts/generate-sitemap.js
 * or:  npm run sitemap
 *
 * Fetches all dynamic slugs from the live API (with full pagination)
 * and writes public/sitemap.xml, public/sitemap-jobs.xml, and public/sitemap-institutes.xml
 */

import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const BASE_URL = (process.env.VITE_CLIENT_URL || 'https://abhyo.com').replace(/\/+$/, '');
const API_URL  = (process.env.VITE_API_URL    || 'https://abhyo.com/server/api').replace(/\/+$/, '');
const PUBLIC_DIR = join(__dirname, '../public');

// Static public routes
const STATIC_ROUTES = [
  { path: '/',                priority: '1.0', changefreq: 'daily' },
  { path: '/tests',           priority: '0.9', changefreq: 'daily' },
  { path: '/exam-series',     priority: '0.9', changefreq: 'daily' },
  { path: '/video-series',    priority: '0.8', changefreq: 'weekly' },
  { path: '/government-jobs', priority: '0.9', changefreq: 'daily' },
  { path: '/olympiad',        priority: '0.9', changefreq: 'daily' },
  { path: '/olympiad/awards', priority: '0.7', changefreq: 'weekly' },
  { path: '/categories',      priority: '0.8', changefreq: 'weekly' },
  { path: '/courses',         priority: '0.8', changefreq: 'weekly' },
  { path: '/institutes',      priority: '0.8', changefreq: 'daily' },
  { path: '/ebooks',          priority: '0.8', changefreq: 'weekly' },
  { path: '/plans',           priority: '0.8', changefreq: 'monthly' },
  { path: '/about',           priority: '0.5', changefreq: 'monthly' },
  { path: '/blog',            priority: '0.8', changefreq: 'weekly' },
  { path: '/contact',         priority: '0.5', changefreq: 'monthly' },
  { path: '/privacy-policy',  priority: '0.3', changefreq: 'yearly' },
  { path: '/terms',           priority: '0.3', changefreq: 'yearly' },
  { path: '/refund-policy',   priority: '0.3', changefreq: 'yearly' },
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchAllPaginated(endpointPath, pageLimit = 50) {
  const all = [];
  let page = 1;
  let totalPages = 1;

  do {
    const sep = endpointPath.includes('?') ? '&' : '?';
    const res = await fetchJson(`${API_URL}${endpointPath}${sep}limit=${pageLimit}&page=${page}`);
    const items = Array.isArray(res.data) ? res.data : [];
    all.push(...items);

    const total = res.total ?? res.pagination?.total ?? items.length;
    totalPages = res.totalPages ?? res.pagination?.totalPages ?? Math.ceil(total / pageLimit) ?? 1;

    if (items.length < pageLimit) break;
    page++;
  } while (page <= totalPages && page <= 50);

  return all;
}

function urlEntry(loc, priority = '0.7', changefreq = 'weekly', lastmod = null) {
  const today = lastmod || new Date().toISOString().split('T')[0];
  return `  <url>
    <loc>${loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

function buildUrlset(entries) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
    http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${entries.join('\n')}
</urlset>
`;
}

function createCollector() {
  const seen = new Set();
  const entries = [];
  const addUrl = (loc, priority = '0.7', changefreq = 'weekly', lastmod = null) => {
    const normalizedLoc = loc === `${BASE_URL}/` ? loc : loc.replace(/\/+$/, '');
    if (!seen.has(normalizedLoc)) {
      seen.add(normalizedLoc);
      entries.push(urlEntry(normalizedLoc, priority, changefreq, lastmod));
    }
  };
  return { entries, addUrl };
}

async function generate() {
  console.log('🗺️  Generating sitemaps for', BASE_URL, 'using API', API_URL);
  const main = createCollector();
  const jobsMap = createCollector();
  const instMap = createCollector();

  // 1. Static routes
  for (const r of STATIC_ROUTES) {
    main.addUrl(`${BASE_URL}${r.path}`, r.priority, r.changefreq);
  }
  jobsMap.addUrl(`${BASE_URL}/government-jobs`, '0.9', 'daily');
  instMap.addUrl(`${BASE_URL}/institutes`, '0.8', 'daily');

  // 2. Government Jobs (paginated across all pages)
  try {
    const jobs = await fetchAllPaginated('/government-jobs', 50);
    console.log(`  → ${jobs.length} government jobs`);
    for (const j of jobs) {
      if (j.slug) {
        const dt = j.updatedAt || j.publishedAt;
        const lastmod = dt ? String(dt).split('T')[0] : null;
        const url = `${BASE_URL}/government-jobs/${j.slug}`;
        main.addUrl(url, '0.8', 'daily', lastmod);
        jobsMap.addUrl(url, '0.8', 'daily', lastmod);
      }
    }
  } catch (e) { console.warn('  ⚠ government-jobs:', e.message); }

  // 3. Institutes (separate /i/:slug pages, paginated)
  try {
    const list = await fetchAllPaginated('/public/institutes', 100);
    console.log(`  → ${list.length} institutes`);
    for (const inst of list) {
      if (inst.slug) {
        const lastmod = inst.updatedAt ? String(inst.updatedAt).split('T')[0] : null;
        const url = `${BASE_URL}/i/${inst.slug}`;
        main.addUrl(url, '0.8', 'weekly', lastmod);
        instMap.addUrl(url, '0.8', 'weekly', lastmod);
      }
    }
  } catch (e) { console.warn('  ⚠ institutes:', e.message); }

  // 4. Exam series
  try {
    const res = await fetchJson(`${API_URL}/exam-series`);
    const series = res.data || [];
    console.log(`  → ${series.length} exam series`);
    for (const s of series) {
      if (s.slug) {
        main.addUrl(`${BASE_URL}/exam-series/${s.slug}`, '0.8', 'weekly', s.updatedAt ? String(s.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ exam-series:', e.message); }

  // 5. Video series
  try {
    const res = await fetchJson(`${API_URL}/video-series`);
    const series = res.data || [];
    console.log(`  → ${series.length} video series`);
    for (const s of series) {
      if (s.slug) {
        main.addUrl(`${BASE_URL}/video-series/${s.slug}`, '0.7', 'weekly', s.updatedAt ? String(s.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ video-series:', e.message); }

  // 6. Courses (paginated)
  try {
    const courses = await fetchAllPaginated('/public/courses', 100);
    console.log(`  → ${courses.length} public courses`);
    for (const c of courses) {
      if (c.slug) {
        main.addUrl(`${BASE_URL}/c/${c.slug}`, '0.8', 'weekly', c.updatedAt ? String(c.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ courses:', e.message); }

  // 7. Olympiads
  try {
    const res = await fetchJson(`${API_URL}/olympiad/public/list`);
    const olympiads = res.data || [];
    console.log(`  → ${olympiads.length} public olympiads`);
    for (const o of olympiads) {
      if (o.slug || o.id) {
        main.addUrl(`${BASE_URL}/olympiad/${o.slug || o.id}`, '0.8', 'daily', o.updatedAt ? String(o.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ olympiads:', e.message); }

  // 8. E-Books (paginated)
  try {
    const ebooks = await fetchAllPaginated('/ebooks/public', 100);
    console.log(`  → ${ebooks.length} public ebooks`);
    for (const eb of ebooks) {
      if (eb.slug) {
        main.addUrl(`${BASE_URL}/ebooks/${eb.slug}`, '0.7', 'weekly', eb.updatedAt ? String(eb.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ ebooks:', e.message); }

  // 9. Blog posts
  try {
    const res = await fetchJson(`${API_URL}/cms/blog`);
    const posts = res.data || [];
    console.log(`  → ${posts.length} blog posts`);
    for (const p of posts) {
      if (p.slug) {
        main.addUrl(`${BASE_URL}/blog/${p.slug}`, '0.7', 'weekly', p.updatedAt ? String(p.updatedAt).split('T')[0] : null);
      }
    }
  } catch (e) { console.warn('  ⚠ blog:', e.message); }

  writeFileSync(join(PUBLIC_DIR, 'sitemap.xml'), buildUrlset(main.entries), 'utf8');
  writeFileSync(join(PUBLIC_DIR, 'sitemap-jobs.xml'), buildUrlset(jobsMap.entries), 'utf8');
  writeFileSync(join(PUBLIC_DIR, 'sitemap-institutes.xml'), buildUrlset(instMap.entries), 'utf8');

  console.log(`✅ sitemap.xml (${main.entries.length} URLs), sitemap-jobs.xml (${jobsMap.entries.length} URLs), sitemap-institutes.xml (${instMap.entries.length} URLs) → ${PUBLIC_DIR}`);
}

generate().catch(err => {
  console.error('❌ Sitemap failed:', err.message);
  process.exit(1);
});
