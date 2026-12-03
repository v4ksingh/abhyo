const fs = require('fs');
const os = require('os');
const path = require('path');
const { Op } = require('sequelize');
const {
  ExamSeries, VideoSeries, Course, Institute, Olympiad, EBook, BlogPost, GovernmentJob, SiteSettings,
} = require('../models');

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

function normalizeBaseUrl(baseUrlOverride) {
  const rawBase = baseUrlOverride || process.env.CLIENT_URL || 'https://abhyo.com';
  const first = rawBase.split(',')[0].trim().replace(/\/+$/, '');
  if (!first || first.includes('localhost') || first.includes('127.0.0.1')) {
    return baseUrlOverride ? first : 'https://abhyo.com';
  }
  return first;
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

function wrapUrlset(entries) {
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

function createUrlCollector(baseUrl) {
  const seenUrls = new Set();
  const entries = [];
  const urlList = [];

  const addUrl = (loc, priority = '0.7', changefreq = 'weekly', lastmod = null) => {
    const normalizedLoc = loc === `${baseUrl}/` ? loc : loc.replace(/\/+$/, '');
    if (!seenUrls.has(normalizedLoc)) {
      seenUrls.add(normalizedLoc);
      urlList.push(normalizedLoc);
      entries.push(urlEntry(normalizedLoc, priority, changefreq, lastmod));
      return true;
    }
    return false;
  };

  return { entries, urlList, addUrl };
}

/**
 * Generates dedicated Government Jobs sitemap XML (/sitemap-jobs.xml)
 */
async function generateJobsSitemapXml(baseUrlOverride) {
  const baseUrl = normalizeBaseUrl(baseUrlOverride);
  const { entries, urlList, addUrl } = createUrlCollector(baseUrl);

  addUrl(`${baseUrl}/government-jobs`, '0.9', 'daily');

  try {
    const jobs = await GovernmentJob.findAll({
      where: { status: 'published', slug: { [Op.ne]: null } },
      attributes: ['slug', 'updatedAt', 'publishedAt'],
      order: [['publishedAt', 'DESC'], ['createdAt', 'DESC']],
    });
    for (const j of jobs) {
      if (j.slug) {
        const dt = j.updatedAt || j.publishedAt;
        const lastmod = dt ? new Date(dt).toISOString().split('T')[0] : null;
        addUrl(`${baseUrl}/government-jobs/${j.slug}`, '0.8', 'daily', lastmod);
      }
    }
  } catch (err) {
    console.warn('[Sitemap] GovernmentJob query failed:', err.message);
  }

  return { xml: wrapUrlset(entries), urlList, baseUrl };
}

/**
 * Generates dedicated Institutes sitemap XML (/sitemap-institutes.xml)
 */
async function generateInstitutesSitemapXml(baseUrlOverride) {
  const baseUrl = normalizeBaseUrl(baseUrlOverride);
  const { entries, urlList, addUrl } = createUrlCollector(baseUrl);

  addUrl(`${baseUrl}/institutes`, '0.8', 'daily');

  try {
    const institutes = await Institute.findAll({
      where: {
        status: 'approved',
        isLandingEnabled: true,
        slug: { [Op.ne]: null },
      },
      attributes: ['slug', 'updatedAt'],
      order: [['isFeatured', 'DESC'], ['totalStudents', 'DESC']],
    });
    for (const inst of institutes) {
      if (inst.slug) {
        const lastmod = inst.updatedAt ? new Date(inst.updatedAt).toISOString().split('T')[0] : null;
        addUrl(`${baseUrl}/i/${inst.slug}`, '0.8', 'weekly', lastmod);
      }
    }
  } catch (err) {
    console.warn('[Sitemap] Institute query failed:', err.message);
  }

  return { xml: wrapUrlset(entries), urlList, baseUrl };
}

/**
 * Generates complete site-wide sitemap XML (/sitemap.xml)
 */
async function generateSitemapXml(baseUrlOverride) {
  const baseUrl = normalizeBaseUrl(baseUrlOverride);
  const { entries, urlList, addUrl } = createUrlCollector(baseUrl);

  const breakdown = {
    staticPages: 0,
    governmentJobs: 0,
    institutes: 0,
    examSeries: 0,
    videoSeries: 0,
    courses: 0,
    olympiads: 0,
    ebooks: 0,
    blogs: 0,
  };

  // 1. Static Routes
  for (const r of STATIC_ROUTES) {
    if (addUrl(`${baseUrl}${r.path}`, r.priority, r.changefreq)) {
      breakdown.staticPages++;
    }
  }

  // 2. Government Jobs (Published separate pages)
  try {
    const jobs = await GovernmentJob.findAll({
      where: { status: 'published', slug: { [Op.ne]: null } },
      attributes: ['slug', 'updatedAt', 'publishedAt'],
      order: [['publishedAt', 'DESC'], ['createdAt', 'DESC']],
    });
    for (const j of jobs) {
      if (j.slug) {
        const dt = j.updatedAt || j.publishedAt;
        const lastmod = dt ? new Date(dt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/government-jobs/${j.slug}`, '0.8', 'daily', lastmod)) {
          breakdown.governmentJobs++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] GovernmentJob query failed:', err.message);
  }

  // 3. Institutes (Separate public landing pages /i/:slug)
  try {
    const institutes = await Institute.findAll({
      where: {
        status: 'approved',
        isLandingEnabled: true,
        slug: { [Op.ne]: null },
      },
      attributes: ['slug', 'updatedAt'],
      order: [['isFeatured', 'DESC'], ['totalStudents', 'DESC']],
    });
    for (const inst of institutes) {
      if (inst.slug) {
        const lastmod = inst.updatedAt ? new Date(inst.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/i/${inst.slug}`, '0.8', 'weekly', lastmod)) {
          breakdown.institutes++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] Institute query failed:', err.message);
  }

  // 4. Exam Series
  try {
    const series = await ExamSeries.findAll({
      where: { isActive: true },
      attributes: ['slug', 'updatedAt'],
    });
    for (const s of series) {
      if (s.slug) {
        const lastmod = s.updatedAt ? new Date(s.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/exam-series/${s.slug}`, '0.8', 'weekly', lastmod)) {
          breakdown.examSeries++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] ExamSeries query failed:', err.message);
  }

  // 5. Video Series
  try {
    const vSeries = await VideoSeries.findAll({
      where: { isActive: true },
      attributes: ['slug', 'updatedAt'],
    });
    for (const s of vSeries) {
      if (s.slug) {
        const lastmod = s.updatedAt ? new Date(s.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/video-series/${s.slug}`, '0.7', 'weekly', lastmod)) {
          breakdown.videoSeries++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] VideoSeries query failed:', err.message);
  }

  // 6. Courses
  try {
    const courses = await Course.findAll({
      where: { isPublished: true },
      attributes: ['slug', 'updatedAt'],
    });
    for (const c of courses) {
      if (c.slug) {
        const lastmod = c.updatedAt ? new Date(c.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/c/${c.slug}`, '0.8', 'weekly', lastmod)) {
          breakdown.courses++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] Course query failed:', err.message);
  }

  // 7. Olympiads
  try {
    const olympiads = await Olympiad.findAll({ attributes: ['slug', 'id', 'updatedAt'] });
    for (const o of olympiads) {
      const slugOrId = o.slug || o.id;
      if (slugOrId) {
        const lastmod = o.updatedAt ? new Date(o.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/olympiad/${slugOrId}`, '0.8', 'daily', lastmod)) {
          breakdown.olympiads++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] Olympiad query failed:', err.message);
  }

  // 8. E-Books
  try {
    const ebooks = await EBook.findAll({
      where: { isActive: true },
      attributes: ['slug', 'updatedAt'],
    });
    for (const eb of ebooks) {
      if (eb.slug) {
        const lastmod = eb.updatedAt ? new Date(eb.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/ebooks/${eb.slug}`, '0.7', 'weekly', lastmod)) {
          breakdown.ebooks++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] EBook query failed:', err.message);
  }

  // 9. Blog Posts
  try {
    const posts = await BlogPost.findAll({
      where: { isPublished: true },
      attributes: ['slug', 'updatedAt'],
    });
    for (const p of posts) {
      if (p.slug) {
        const lastmod = p.updatedAt ? new Date(p.updatedAt).toISOString().split('T')[0] : null;
        if (addUrl(`${baseUrl}/blog/${p.slug}`, '0.7', 'weekly', lastmod)) {
          breakdown.blogs++;
        }
      }
    }
  } catch (err) {
    console.warn('[Sitemap] BlogPost query failed:', err.message);
  }

  return { xml: wrapUrlset(entries), urlList, baseUrl, breakdown };
}

function getTargetSitemapDirs() {
  const dirs = new Set();

  // Standard project paths
  const publicDir = path.resolve(__dirname, '../../../client/public');
  if (fs.existsSync(publicDir)) dirs.add(publicDir);

  const distDir = path.resolve(__dirname, '../../../client/dist');
  if (fs.existsSync(distDir)) dirs.add(distDir);

  // Explicit env override
  if (process.env.SITEMAP_OUTPUT_DIR && fs.existsSync(process.env.SITEMAP_OUTPUT_DIR)) {
    dirs.add(path.resolve(process.env.SITEMAP_OUTPUT_DIR));
  }

  // cPanel live webroot detection (only if index.html exists in that folder)
  const webrootCandidates = [
    path.resolve(__dirname, '../../../../public_html'),
    path.resolve(__dirname, '../../../public_html'),
    path.join(os.homedir(), 'public_html'),
    path.join(os.homedir(), 'abhyo.com'),
  ];
  for (const dir of webrootCandidates) {
    try {
      if (fs.existsSync(path.join(dir, 'index.html'))) {
        dirs.add(dir);
      }
    } catch {}
  }

  return Array.from(dirs);
}

function writeSitemapFiles(filesMap) {
  const written = [];
  const targetDirs = getTargetSitemapDirs();

  for (const dir of targetDirs) {
    for (const [filename, xmlContent] of Object.entries(filesMap)) {
      try {
        const outPath = path.join(dir, filename);
        fs.writeFileSync(outPath, xmlContent, 'utf8');
        written.push(outPath);
      } catch (e) {
        console.warn(`[Sitemap] Failed to write ${filename} in ${dir}:`, e.message);
      }
    }
  }

  return written;
}

async function recreateSitemap(baseUrlOverride) {
  const [main, jobs, institutes] = await Promise.all([
    generateSitemapXml(baseUrlOverride),
    generateJobsSitemapXml(baseUrlOverride),
    generateInstitutesSitemapXml(baseUrlOverride),
  ]);

  const writtenFiles = writeSitemapFiles({
    'sitemap.xml': main.xml,
    'sitemap-jobs.xml': jobs.xml,
    'sitemap-institutes.xml': institutes.xml,
  });

  const meta = {
    lastGeneratedAt: new Date().toISOString(),
    urlCount: main.urlList.length,
    baseUrl: main.baseUrl,
    filesWritten: writtenFiles.length,
    breakdown: main.breakdown,
  };

  // Persist to SiteSettings
  try {
    const [row, created] = await SiteSettings.findOrCreate({
      where: { key: 'sitemap_info' },
      defaults: { value: JSON.stringify(meta) },
    });
    if (!created) {
      row.value = JSON.stringify(meta);
      await row.save();
    }
  } catch (err) {
    console.warn('[Sitemap] Failed to save sitemap_info in SiteSettings:', err.message);
  }

  return {
    success: true,
    message: `Sitemaps recreated with ${main.urlList.length} total URLs (${main.breakdown.governmentJobs} Govt Jobs, ${main.breakdown.institutes} Institutes)`,
    data: {
      ...meta,
      sitemapUrl: `${main.baseUrl}/sitemap.xml`,
      jobsSitemapUrl: `${main.baseUrl}/sitemap-jobs.xml`,
      institutesSitemapUrl: `${main.baseUrl}/sitemap-institutes.xml`,
      sampleUrls: main.urlList.slice(0, 10),
    },
  };
}

let refreshTimer = null;
function scheduleSitemapRefresh(baseUrlOverride = null) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    recreateSitemap(baseUrlOverride).catch((err) => {
      console.warn('[Sitemap Auto-Refresh Error]:', err.message);
    });
  }, 1500);
}

async function getSitemapInfo() {
  let meta = null;
  try {
    const row = await SiteSettings.findOne({ where: { key: 'sitemap_info' } });
    if (row && row.value) {
      meta = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
    }
  } catch (e) {
    console.warn('[Sitemap] Error fetching sitemap_info:', e.message);
  }

  const publicPath = path.resolve(__dirname, '../../../client/public/sitemap.xml');
  let fileStats = null;
  let fileUrlCount = 0;
  if (fs.existsSync(publicPath)) {
    try {
      const stats = fs.statSync(publicPath);
      fileStats = { mtime: stats.mtime, size: stats.size };
      const content = fs.readFileSync(publicPath, 'utf8');
      fileUrlCount = (content.match(/<url>/g) || []).length;
    } catch {}
  }

  const baseUrl = normalizeBaseUrl(meta?.baseUrl);

  return {
    success: true,
    data: {
      lastGeneratedAt: meta?.lastGeneratedAt || fileStats?.mtime?.toISOString() || null,
      urlCount: meta?.urlCount || fileUrlCount || 0,
      breakdown: meta?.breakdown || null,
      baseUrl,
      sitemapUrl: `${baseUrl}/sitemap.xml`,
      jobsSitemapUrl: `${baseUrl}/sitemap-jobs.xml`,
      institutesSitemapUrl: `${baseUrl}/sitemap-institutes.xml`,
      robotsUrl: `${baseUrl}/robots.txt`,
      fileExists: !!fileStats,
      fileSize: fileStats?.size || 0,
    },
  };
}

module.exports = {
  generateSitemapXml,
  generateJobsSitemapXml,
  generateInstitutesSitemapXml,
  writeSitemapFiles,
  recreateSitemap,
  scheduleSitemapRefresh,
  getSitemapInfo,
};
