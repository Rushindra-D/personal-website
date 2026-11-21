import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { books } from '../src/data/books.js';
import { poems } from '../src/data/poems.js';

interface SitemapUrlEntry {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
  lastmod?: string;
}

interface PublishedJournalRecord {
  slug?: unknown;
  id?: unknown;
  published?: unknown;
  status?: unknown;
  publishedAt?: unknown;
  updatedAt?: unknown;
}

interface PublishedPoemRecord {
  slug?: unknown;
  id?: unknown;
  status?: unknown;
  published?: unknown;
  publishedAt?: unknown;
  updatedAt?: unknown;
}

const CANONICAL_BASE_URL = 'https://www.rishithagorupati.com';

const STATIC_PUBLIC_ROUTES: SitemapUrlEntry[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/poetry', changefreq: 'weekly', priority: '0.9' },
  { path: '/musings', changefreq: 'weekly', priority: '0.9' },
  { path: '/books', changefreq: 'monthly', priority: '0.9' },
  { path: '/achievements', changefreq: 'monthly', priority: '0.7' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.5' },
  { path: '/terms', changefreq: 'monthly', priority: '0.5' },
  { path: '/disclaimer', changefreq: 'monthly', priority: '0.5' },
];

const BUILT_IN_JOURNAL_SLUGS = ['fractals-of-thought'];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveBaseUrl(): string {
  return CANONICAL_BASE_URL;
}

function extractW3cDate(timestamp?: unknown): string | undefined {
  if (typeof timestamp !== 'string') return undefined;
  const match = timestamp.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : undefined;
}

function readPublishedJournalSlugs(): string[] {
  try {
    const filePath = path.join(process.cwd(), 'src', 'data', 'journals.json');
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const slugs: string[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as PublishedJournalRecord;
      if (entry.published === false || entry.status === 'draft') continue;
      const slug =
        typeof entry.slug === 'string' && entry.slug.trim()
          ? entry.slug.trim()
          : typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : '';
      if (slug) slugs.push(slug);
    }
    return slugs;
  } catch {
    return [];
  }
}

function readPublishedPoemEntries(): Array<{ slug: string; lastmod?: string }> {
  try {
    const filePath = path.join(process.cwd(), 'src', 'data', 'poems.json');
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const entries: Array<{ slug: string; lastmod?: string }> = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as PublishedPoemRecord;
      if (entry.status === 'draft' || entry.status === 'archived' || entry.published === false) continue;
      const slug =
        typeof entry.slug === 'string' && entry.slug.trim()
          ? entry.slug.trim()
          : typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : '';
      if (!slug) continue;

      const lastmod = extractW3cDate(entry.updatedAt) || extractW3cDate(entry.publishedAt);
      entries.push({ slug, lastmod });
    }
    return entries;
  } catch {
    return [];
  }
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }

  const baseUrl = resolveBaseUrl();
  const seenPaths = new Set<string>();
  const urls: SitemapUrlEntry[] = [];

  const addEntry = (entry: SitemapUrlEntry) => {
    if (seenPaths.has(entry.path)) return;
    seenPaths.add(entry.path);
    urls.push(entry);
  };

  for (const route of STATIC_PUBLIC_ROUTES) {
    addEntry(route);
  }

  for (const slug of readPublishedJournalSlugs()) {
    addEntry({
      path: `/musings/${encodeURIComponent(slug)}`,
      changefreq: 'monthly',
      priority: '0.8',
    });
  }

  for (const slug of BUILT_IN_JOURNAL_SLUGS) {
    addEntry({
      path: `/musings/${encodeURIComponent(slug)}`,
      changefreq: 'monthly',
      priority: '0.8',
    });
  }

  for (const book of books) {
    if (book.slug) {
      addEntry({
        path: `/books/${encodeURIComponent(book.slug)}`,
        changefreq: 'monthly',
        priority: '0.8',
      });
    }
  }

  const publishedPoems = readPublishedPoemEntries();
  const poemEntriesToInclude =
    publishedPoems.length > 0
      ? publishedPoems
      : poems
          .filter(
            (p) =>
              p.status === 'published' ||
              (!p.status && p.status !== 'draft' && p.status !== 'archived')
          )
          .map((p) => ({
            slug: p.slug,
            lastmod: extractW3cDate((p as any).updatedAt) || extractW3cDate((p as any).publishedAt),
          }))
          .filter((p) => Boolean(p.slug));

  for (const item of poemEntriesToInclude) {
    addEntry({
      path: `/poetry/${encodeURIComponent(item.slug)}`,
      changefreq: 'monthly',
      priority: '0.7',
      lastmod: item.lastmod,
    });
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(
        (entry) =>
          `  <url>\n` +
          `    <loc>${escapeXml(`${baseUrl}${entry.path}`)}</loc>\n` +
          (entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>\n` : '') +
          `    <changefreq>${entry.changefreq}</changefreq>\n` +
          `    <priority>${entry.priority}</priority>\n` +
          `  </url>`
      )
      .join('\n') +
    `\n</urlset>\n`;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');

  if (method === 'HEAD') {
    return res.end();
  }
  return res.end(body);
}

