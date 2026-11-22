import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DataProvider } from '../src/context/DataContext';
import { AppContent } from '../src/App';
import { books } from '../src/data/books';
import { BUILT_IN_MUSINGS } from '../src/data/musings';
import { authorData } from '../src/data/author';

interface RouteMetadata {
  path: string;
  title: string;
  description: string;
  canonicalUrl: string;
  type?: string;
  image?: string;
  jsonLd?: unknown;
}

const CANONICAL_DOMAIN = 'https://www.rishithagorupati.com';
const DEFAULT_IMAGE = `${CANONICAL_DOMAIN}/assets/author/rishitha_portrait.png`;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseIsoDate(rawDate?: string): string | undefined {
  if (!rawDate) return undefined;
  if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) return rawDate.slice(0, 10);
  const months: Record<string, string> = {
    january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
    july: '07', august: '08', september: '09', october: '10', november: '11', december: '12'
  };
  const parts = rawDate.trim().toLowerCase().split(/\s+/);
  if (parts.length === 2 && months[parts[0]] && /^\d{4}$/.test(parts[1])) {
    return `${parts[1]}-${months[parts[0]]}-01`;
  }
  return undefined;
}

async function runPrerender() {
  console.log('--- Starting Phase 2 Build-Time Prerendering ---');
  const projectRoot = process.cwd();
  const distDir = path.join(projectRoot, 'dist');
  const templatePath = path.join(distDir, 'index.html');

  if (!existsSync(templatePath)) {
    throw new Error('dist/index.html not found. Please run "vite build" first.');
  }

  const baseHtml = readFileSync(templatePath, 'utf8');

  // Verify AdSense script is in template
  if (!baseHtml.includes('ca-pub-9311680783065006')) {
    console.warn('[Warning] Google AdSense snippet not found in dist/index.html!');
  }

  // 1. Load Published Central Data
  const poemsPath = path.join(projectRoot, 'src', 'data', 'poems.json');
  const rawPoems = existsSync(poemsPath) ? JSON.parse(readFileSync(poemsPath, 'utf8')) : [];
  const publishedPoems = rawPoems.filter(
    (p: any) => p.status === 'published' || (!p.status && p.status !== 'draft' && p.status !== 'archived')
  );

  const journalsPath = path.join(projectRoot, 'src', 'data', 'journals.json');
  const rawJournals = existsSync(journalsPath) ? JSON.parse(readFileSync(journalsPath, 'utf8')) : [];
  const publishedJournals = rawJournals.filter((j: any) => j.published !== false && j.status !== 'draft');

  const allMusings = [...publishedJournals, ...BUILT_IN_MUSINGS];

  // 2. Build Full Route List
  const routes: RouteMetadata[] = [
    // Static Navigation Pages
    {
      path: '/',
      title: 'Rishitha Gorupati | Author, Poet & Writer',
      description:
        'Official literary portfolio of Rishitha Gorupati, author of That Day is Inevitable. Discover original poetry, contemplative musings, and published books.',
      canonicalUrl: `${CANONICAL_DOMAIN}/`,
      type: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Rishitha Gorupati',
          url: `${CANONICAL_DOMAIN}/`,
          description: 'Official portfolio of author, poet, and writer Rishitha Gorupati.',
          author: {
            '@type': 'Person',
            name: 'Rishitha Gorupati',
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: 'Rishitha Gorupati',
          url: `${CANONICAL_DOMAIN}/`,
          jobTitle: 'Author, Poet & Writer',
          description: authorData.bio,
          sameAs: [authorData.social.linkedin, authorData.social.instagram],
        },
      ],
    },
    {
      path: '/poetry',
      title: 'Poetry Collection | Original Poems by Rishitha Gorupati',
      description:
        'Discover 24 original manuscript poems by author and poet Rishitha Gorupati, exploring thoughts, emotions, distance, silence, and human reflections.',
      canonicalUrl: `${CANONICAL_DOMAIN}/poetry`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Poetry', item: `${CANONICAL_DOMAIN}/poetry` },
        ],
      },
    },
    {
      path: '/musings',
      title: 'Musings & Psychological Reflections | Rishitha Gorupati',
      description:
        'Contemplative essays and psychological inquiries by author Rishitha Gorupati exploring mindfulness, stillness, speech, and original Zentangle practice.',
      canonicalUrl: `${CANONICAL_DOMAIN}/musings`,
      type: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Musings & Psychological Reflections | Rishitha Gorupati',
          description:
            'Contemplative essays and psychological inquiries by author Rishitha Gorupati exploring mindfulness, stillness, speech, and original Zentangle practice.',
          url: `${CANONICAL_DOMAIN}/musings`,
          author: {
            '@type': 'Person',
            name: 'Rishitha Gorupati',
            url: `${CANONICAL_DOMAIN}/`,
          },
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: allMusings.length,
            itemListElement: allMusings.map((m, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: m.title,
              url: `${CANONICAL_DOMAIN}/musings/${m.slug}`,
            })),
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Musings', item: `${CANONICAL_DOMAIN}/musings` },
          ],
        },
      ],
    },
    {
      path: '/books',
      title: 'Books & Publications | Rishitha Gorupati',
      description:
        'Discover That Day is Inevitable and published anthologies by author Rishitha Gorupati, exploring mortality, mindful presence, and philosophical life reflections.',
      canonicalUrl: `${CANONICAL_DOMAIN}/books`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Books', item: `${CANONICAL_DOMAIN}/books` },
        ],
      },
    },
    {
      path: '/achievements',
      title: 'Literary Achievements & Publications | Rishitha Gorupati',
      description:
        'Official certificates of publication, appreciation, and co-authored anthologies presented to author Rishitha Gorupati by recognized literary publishers.',
      canonicalUrl: `${CANONICAL_DOMAIN}/achievements`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Achievements', item: `${CANONICAL_DOMAIN}/achievements` },
        ],
      },
    },
    {
      path: '/about',
      title: 'About Rishitha Gorupati | Author Biography',
      description:
        'Learn about author, poet, and writer Rishitha Gorupati. Discover her background, philosophical reflections, published book That Day is Inevitable, and literary milestones.',
      canonicalUrl: `${CANONICAL_DOMAIN}/about`,
      type: 'profile',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: 'Rishitha Gorupati',
          url: `${CANONICAL_DOMAIN}/`,
          jobTitle: 'Author, Poet & Writer',
          description: authorData.bio,
          sameAs: [authorData.social.linkedin, authorData.social.instagram],
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
            { '@type': 'ListItem', position: 2, name: 'About', item: `${CANONICAL_DOMAIN}/about` },
          ],
        },
      ],
    },
    {
      path: '/contact',
      title: 'Contact Rishitha Gorupati | Author Inquiries',
      description:
        'Get in touch with author and poet Rishitha Gorupati for literary discussions, readings, book reflections on That Day is Inevitable, and collaborations.',
      canonicalUrl: `${CANONICAL_DOMAIN}/contact`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Contact', item: `${CANONICAL_DOMAIN}/contact` },
        ],
      },
    },
    {
      path: '/privacy',
      title: 'Privacy Policy | Rishitha Gorupati',
      description:
        'Comprehensive privacy policy for Rishitha Gorupati\'s official portfolio, covering form inquiries, cookie practices, Google AdSense disclosures, and visitor privacy rights.',
      canonicalUrl: `${CANONICAL_DOMAIN}/privacy`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: `${CANONICAL_DOMAIN}/privacy` },
        ],
      },
    },
    {
      path: '/terms',
      title: 'Terms & Conditions | Rishitha Gorupati',
      description:
        'Terms and conditions governing the use of Rishitha Gorupati\'s official literary portfolio, original poetry copyright, book purchases, and visitor conduct.',
      canonicalUrl: `${CANONICAL_DOMAIN}/terms`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Terms & Conditions', item: `${CANONICAL_DOMAIN}/terms` },
        ],
      },
    },
    {
      path: '/disclaimer',
      title: 'Disclaimer & Copyright Policy | Rishitha Gorupati',
      description:
        'Official disclaimer and copyright policy for Rishitha Gorupati\'s literary writings, psychological reflections, Zentangle sketches, and published book links.',
      canonicalUrl: `${CANONICAL_DOMAIN}/disclaimer`,
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Disclaimer', item: `${CANONICAL_DOMAIN}/disclaimer` },
        ],
      },
    },
  ];

  // 3. Add Published Poems
  for (const poem of publishedPoems) {
    const poemExcerpt =
      poem.excerpt ||
      poem.content.replace(/[\r\n]+/g, ' ').trim().slice(0, 150);

    routes.push({
      path: `/poetry/${poem.slug}`,
      title: `"${poem.title}" — Poem by Rishitha Gorupati`,
      description: `Read the original poem "${poem.title}" by Rishitha Gorupati: ${poemExcerpt}`,
      canonicalUrl: `${CANONICAL_DOMAIN}/poetry/${poem.slug}`,
      type: 'article',
      image: DEFAULT_IMAGE,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          genre: 'Poetry',
          name: poem.title,
          headline: poem.title,
          author: {
            '@type': 'Person',
            name: 'Rishitha Gorupati',
            url: `${CANONICAL_DOMAIN}/`,
          },
          url: `${CANONICAL_DOMAIN}/poetry/${poem.slug}`,
          text: poem.content,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Poetry', item: `${CANONICAL_DOMAIN}/poetry` },
            { '@type': 'ListItem', position: 3, name: poem.title, item: `${CANONICAL_DOMAIN}/poetry/${poem.slug}` },
          ],
        },
      ],
    });
  }

  // 4. Add Published Musings / Journals
  for (const musing of allMusings) {
    const subtitleOrExcerpt = musing.subtitle || musing.excerpt || 'Contemplative essay by Rishitha Gorupati';
    const isoDate = parseIsoDate(musing.date);
    const coverImg = musing.coverImage
      ? musing.coverImage.startsWith('http')
        ? musing.coverImage
        : `${CANONICAL_DOMAIN}${musing.coverImage.startsWith('/') ? '' : '/'}${musing.coverImage}`
      : DEFAULT_IMAGE;

    routes.push({
      path: `/musings/${musing.slug}`,
      title: `"${musing.title}" — Journal by Rishitha Gorupati`,
      description: subtitleOrExcerpt,
      canonicalUrl: `${CANONICAL_DOMAIN}/musings/${musing.slug}`,
      type: 'article',
      image: coverImg,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: musing.title,
          description: subtitleOrExcerpt,
          author: {
            '@type': 'Person',
            name: musing.author || 'Rishitha Gorupati',
            url: `${CANONICAL_DOMAIN}/`,
          },
          datePublished: isoDate || musing.date,
          url: `${CANONICAL_DOMAIN}/musings/${musing.slug}`,
          image: coverImg,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Musings', item: `${CANONICAL_DOMAIN}/musings` },
            { '@type': 'ListItem', position: 3, name: musing.title, item: `${CANONICAL_DOMAIN}/musings/${musing.slug}` },
          ],
        },
      ],
    });
  }

  // 5. Add Books
  for (const book of books) {
    const bookDesc =
      book.subtitle ||
      (book.synopsis && book.synopsis[0]) ||
      'A philosophical reflection on mortality, intentional presence, and purposeful living.';
    const coverImg = book.coverFront
      ? `${CANONICAL_DOMAIN}${book.coverFront.startsWith('/') ? '' : '/'}${book.coverFront}`
      : DEFAULT_IMAGE;

    routes.push({
      path: `/books/${book.slug}`,
      title: `${book.title} | Book by Rishitha Gorupati`,
      description: `${book.title} by Rishitha Gorupati (ISBN: ${book.details?.isbn || '978-93-58136-03-6'}). ${bookDesc}`,
      canonicalUrl: `${CANONICAL_DOMAIN}/books/${book.slug}`,
      type: 'book',
      image: coverImg,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Book',
          name: book.title,
          headline: book.title,
          author: {
            '@type': 'Person',
            name: book.author || 'Rishitha Gorupati',
            url: `${CANONICAL_DOMAIN}/`,
          },
          isbn: book.details?.isbn || '978-93-58136-03-6',
          publisher: {
            '@type': 'Organization',
            name: book.details?.publisher || 'String Production India',
          },
          url: `${CANONICAL_DOMAIN}/books/${book.slug}`,
          image: coverImg,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_DOMAIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Books', item: `${CANONICAL_DOMAIN}/books` },
            { '@type': 'ListItem', position: 3, name: book.title, item: `${CANONICAL_DOMAIN}/books/${book.slug}` },
          ],
        },
      ],
    });
  }

  console.log(`Prerendering ${routes.length} published routes...`);

  let renderedCount = 0;

  for (const route of routes) {
    try {
      // 1. Render Component Tree to HTML
      const bodyHtml = renderToString(
        React.createElement(
          DataProvider,
          null,
          React.createElement(
            MemoryRouter,
            { initialEntries: [route.path] },
            React.createElement(AppContent)
          )
        )
      );

      // 2. Prepare Meta and Canonical Replacements
      const safeTitle = escapeHtml(route.title);
      const safeDesc = escapeHtml(route.description);
      const safeCanonical = escapeHtml(route.canonicalUrl);
      const safeImage = escapeHtml(route.image || DEFAULT_IMAGE);
      const safeType = escapeHtml(route.type || 'website');

      let pageHtml = baseHtml;

      // Replace Title
      pageHtml = pageHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);

      // Replace Description
      pageHtml = pageHtml.replace(
        /<meta\s+name=["']description["'][^>]*>/i,
        `<meta name="description" content="${safeDesc}" />`
      );

      // Replace Canonical
      pageHtml = pageHtml.replace(
        /<link\s+rel=["']canonical["'][^>]*>/i,
        `<link rel="canonical" href="${safeCanonical}" />`
      );

      // Replace Open Graph Tags
      pageHtml = pageHtml.replace(
        /<meta\s+property=["']og:title["'][^>]*>/i,
        `<meta property="og:title" content="${safeTitle}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+property=["']og:description["'][^>]*>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+property=["']og:url["'][^>]*>/i,
        `<meta property="og:url" content="${safeCanonical}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+property=["']og:type["'][^>]*>/i,
        `<meta property="og:type" content="${safeType}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+property=["']og:image["'][^>]*>/i,
        `<meta property="og:image" content="${safeImage}" />`
      );

      // Replace Twitter Tags
      pageHtml = pageHtml.replace(
        /<meta\s+name=["']twitter:title["'][^>]*>/i,
        `<meta name="twitter:title" content="${safeTitle}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+name=["']twitter:description["'][^>]*>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      );
      pageHtml = pageHtml.replace(
        /<meta\s+name=["']twitter:image["'][^>]*>/i,
        `<meta name="twitter:image" content="${safeImage}" />`
      );

      // Inject JSON-LD Structured Data
      if (route.jsonLd) {
        const jsonLdScript = `\n    <script id="seo-json-ld" type="application/ld+json">${JSON.stringify(
          route.jsonLd
        )}</script>`;
        pageHtml = pageHtml.replace('</head>', `${jsonLdScript}\n  </head>`);
      }

      // Inject Pre-rendered Body into #root
      pageHtml = pageHtml.replace(
        '<div id="root"></div>',
        `<div id="root">${bodyHtml}</div>`
      );

      // 3. Write HTML to Dist
      let targetFile: string;
      if (route.path === '/') {
        targetFile = path.join(distDir, 'index.html');
      } else {
        const routeSegments = route.path.replace(/^\/+|\/+$/g, '').split('/');
        const targetDir = path.join(distDir, ...routeSegments);
        mkdirSync(targetDir, { recursive: true });
        targetFile = path.join(targetDir, 'index.html');
      }

      writeFileSync(targetFile, pageHtml, 'utf8');
      renderedCount++;
    } catch (err) {
      console.error(`[Prerender Error] Failed on route "${route.path}":`, err);
    }
  }

  console.log(`[Success] Prerendered ${renderedCount}/${routes.length} static HTML pages into dist/!`);
}

runPrerender().catch((err) => {
  console.error('[Prerender Fatal Error]', err);
  process.exit(1);
});
