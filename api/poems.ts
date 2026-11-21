import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isAuthenticatedRequest, parseJsonBody } from './_lib/auth.js';

export interface PoemRecord {
  id: string;
  slug: string;
  title: string;
  content: string;
  signature: string;
  excerpt: string;
  featured?: boolean;
  status: 'published' | 'draft' | 'archived';
  publishedAt?: string;
  updatedAt?: string;
}

interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  path: string;
}

class GitHubApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getGitHubConfig(): GitHubConfig | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) return null;

  return {
    token,
    owner: process.env.GITHUB_OWNER?.trim() || 'Rushindra-D',
    repo: process.env.GITHUB_REPO?.trim() || 'personal-website',
    branch: process.env.GITHUB_BRANCH?.trim() || 'main',
    path: process.env.GITHUB_POEMS_PATH?.trim() || 'src/data/poems.json',
  };
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'rishitha-author-portal',
    'Content-Type': 'application/json',
  };
}

function encodeGitHubPath(filePath: string): string {
  return filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function readLocalPoems(): PoemRecord[] {
  try {
    const filePath = path.join(process.cwd(), 'src', 'data', 'poems.json');
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PoemRecord[]) : [];
  } catch {
    return [];
  }
}

async function fetchPoemsFromGitHub(config: GitHubConfig): Promise<{
  poems: PoemRecord[];
  sha?: string;
}> {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodeGitHubPath(config.path)}?ref=${encodeURIComponent(config.branch)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: githubHeaders(config.token),
  });

  if (response.status === 404) {
    return { poems: readLocalPoems(), sha: undefined };
  }

  const data = (await response.json()) as {
    content?: string;
    sha?: string;
    message?: string;
  };

  if (!response.ok) {
    const hint =
      response.status === 401 || response.status === 403
        ? 'Verify GITHUB_TOKEN has "Contents: Read and write" permission for this repository.'
        : data.message || 'GitHub read failed.';
    throw new GitHubApiError(response.status, hint);
  }

  const decoded = data.content
    ? Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8').trim()
    : '[]';

  let parsed: unknown = [];
  try {
    parsed = decoded ? JSON.parse(decoded) : [];
  } catch {
    throw new GitHubApiError(500, 'src/data/poems.json in GitHub is not valid JSON.');
  }

  return {
    poems: Array.isArray(parsed) ? (parsed as PoemRecord[]) : [],
    sha: data.sha,
  };
}

async function putGitHubFile(
  config: GitHubConfig,
  repoPath: string,
  base64Content: string,
  commitMessage: string,
  sha?: string
): Promise<{ commitUrl?: string; commitSha?: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodeGitHubPath(repoPath)}`;

  const payload: Record<string, string> = {
    message: commitMessage,
    content: base64Content,
    branch: config.branch,
  };
  if (sha) {
    payload.sha = sha;
  }

  const response = await fetch(url, {
    method: 'PUT',
    headers: githubHeaders(config.token),
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as {
    message?: string;
    commit?: { html_url?: string; sha?: string };
  };

  if (!response.ok) {
    if (response.status === 409) {
      throw new GitHubApiError(
        409,
        'Conflict: src/data/poems.json was modified by another operation. Please refresh and retry.'
      );
    }
    const hint =
      response.status === 401 || response.status === 403
        ? 'GITHUB_TOKEN does not have write permission to commit to repository.'
        : data.message || 'Failed to commit file to GitHub.';
    throw new GitHubApiError(response.status, hint);
  }

  return {
    commitUrl: data.commit?.html_url,
    commitSha: data.commit?.sha,
  };
}

async function commitPoemsToGitHub(
  config: GitHubConfig,
  poemsList: PoemRecord[],
  sha: string | undefined,
  commitMessage: string
): Promise<{ commitUrl?: string; commitSha?: string }> {
  const encodedContent = Buffer.from(JSON.stringify(poemsList, null, 2) + '\n', 'utf8').toString(
    'base64'
  );
  return putGitHubFile(config, config.path, encodedContent, commitMessage, sha);
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function validateAndNormalizePoem(
  raw: unknown,
  existingPoems: PoemRecord[],
  mode: 'create' | 'update',
  targetId?: string
): { entry?: PoemRecord; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid poem payload.' };
  }

  const input = raw as Record<string, unknown>;
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 200) {
    return { error: 'Please provide a poem title (1 to 200 characters).' };
  }

  const content = typeof input.content === 'string' ? input.content.trim() : '';
  if (!content || content.length < 5) {
    return { error: 'Please provide the poem stanzas/content (at least 5 characters).' };
  }

  const rawSlug = typeof input.slug === 'string' ? sanitizeSlug(input.slug) : '';
  let slug = rawSlug || sanitizeSlug(title) || `poem-${Date.now()}`;

  // Check for slug collisions against existing poems (excluding targetId when updating)
  const takenSlugs = new Set(
    existingPoems
      .filter((p) => !(mode === 'update' && (p.id === targetId || p.slug === targetId)))
      .flatMap((p) => [p.id, p.slug])
  );

  if (takenSlugs.has(slug)) {
    if (mode === 'create') {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    } else {
      return { error: `The URL slug "${slug}" is already in use by another poem.` };
    }
  }

  const id = mode === 'update' && targetId ? targetId : slug;
  const signature =
    typeof input.signature === 'string' && input.signature.trim()
      ? input.signature.trim()
      : '~Rishitha Gorupati';

  const excerpt =
    typeof input.excerpt === 'string' && input.excerpt.trim()
      ? input.excerpt.trim()
      : content.replace(/[\r\n]+/g, ' ').trim().slice(0, 110) + '...';

  const validStatuses = ['published', 'draft', 'archived'] as const;
  const statusInput = typeof input.status === 'string' ? input.status.trim().toLowerCase() : '';
  const status: 'published' | 'draft' | 'archived' = validStatuses.includes(
    statusInput as (typeof validStatuses)[number]
  )
    ? (statusInput as 'published' | 'draft' | 'archived')
    : 'published';

  const existingPoem = existingPoems.find((p) => p.id === id || p.slug === id);
  const now = new Date().toISOString();

  const entry: PoemRecord = {
    id,
    slug,
    title,
    content,
    signature,
    excerpt,
    featured: Boolean(input.featured),
    status,
    publishedAt: existingPoem?.publishedAt || (status === 'published' ? now : undefined),
    updatedAt: now,
  };

  return { entry };
}

async function runWithConflictRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 409) {
      // Retry once after reading latest remote SHA
      return await fn();
    }
    throw err;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const method = (req.method || 'GET').toUpperCase();
  const isAdmin = isAuthenticatedRequest(req);

  // 1. GET POEMS
  if (method === 'GET') {
    const config = getGitHubConfig();

    try {
      let poemsList: PoemRecord[] = [];

      // If admin, fetch latest from GitHub if configured, otherwise local file
      if (isAdmin && config) {
        try {
          const remote = await fetchPoemsFromGitHub(config);
          poemsList = remote.poems;
        } catch {
          poemsList = readLocalPoems();
        }
      } else {
        poemsList = readLocalPoems();
      }

      // If public visitor: return only published poems
      if (!isAdmin) {
        const publicOnly = poemsList.filter(
          (p) => p.status === 'published' || (!p.status && p.status !== 'draft' && p.status !== 'archived')
        );
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
        return res.status(200).json({ poems: publicOnly });
      }

      // If admin: return all poems (published, draft, archived)
      return res.status(200).json({
        poems: poemsList,
        authenticated: true,
      });
    } catch (err) {
      console.error('[Poems API GET Error]', err);
      return res.status(500).json({ error: 'Unable to retrieve poems.' });
    }
  }

  // ALL WRITE/DELETE METHODS REQUIRE AUTHENTICATION
  if (!isAdmin) {
    return res.status(401).json({
      error: 'Your author session has expired. Please log in again to manage poems.',
    });
  }

  const config = getGitHubConfig();
  if (!config) {
    return res.status(500).json({
      error:
        'GITHUB_TOKEN is not configured in environment variables. Add GITHUB_TOKEN to enable permanent publishing.',
    });
  }

  // 2. POST (CREATE OR UPDATE POEM)
  if (method === 'POST') {
    try {
      const body = parseJsonBody(req.body) as {
        poem?: unknown;
        mode?: unknown;
        targetId?: unknown;
      };
      const mode = body.mode === 'update' ? 'update' : 'create';
      const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : undefined;

      const result = await runWithConflictRetry(async () => {
        const { poems: remotePoems, sha } = await fetchPoemsFromGitHub(config);

        const { entry, error } = validateAndNormalizePoem(body.poem, remotePoems, mode, targetId);
        if (error || !entry) {
          throw new GitHubApiError(400, error || 'Invalid poem entry.');
        }

        let updatedPoems: PoemRecord[];
        if (mode === 'update' && targetId) {
          const index = remotePoems.findIndex((p) => p.id === targetId || p.slug === targetId);
          if (index >= 0) {
            updatedPoems = [...remotePoems];
            updatedPoems[index] = entry;
          } else {
            updatedPoems = [entry, ...remotePoems];
          }
        } else {
          updatedPoems = [entry, ...remotePoems];
        }

        const actionLabel =
          mode === 'update'
            ? entry.status === 'archived'
              ? 'archive'
              : entry.status === 'draft'
              ? 'save draft of'
              : 'update'
            : entry.status === 'draft'
            ? 'save draft of'
            : 'publish';

        const safeTitle = entry.title.replace(/[\r\n"]/g, '');
        const commit = await commitPoemsToGitHub(
          config,
          updatedPoems,
          sha,
          `feat(poetry): ${actionLabel} "${safeTitle}" via author portal`
        );

        return {
          entry,
          poems: updatedPoems,
          commitUrl: commit.commitUrl,
          commitSha: commit.commitSha,
        };
      });

      return res.status(200).json({
        success: true,
        poem: result.entry,
        poems: result.poems,
        commitUrl: result.commitUrl,
        commitSha: result.commitSha,
      });
    } catch (err) {
      if (err instanceof GitHubApiError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('[Poems API POST Error]', err);
      return res.status(500).json({
        error: 'Unable to commit poem to GitHub right now. Please try again shortly.',
      });
    }
  }

  // 3. DELETE (ARCHIVE OR PERMANENT DELETE)
  if (method === 'DELETE') {
    try {
      const queryId = typeof req.query?.id === 'string' ? req.query.id : undefined;
      const parsedBody = parseJsonBody(req.body);
      const bodyId = typeof parsedBody.id === 'string' ? parsedBody.id : undefined;
      const idToDelete = (bodyId || queryId || '').trim();
      const permanent = Boolean(parsedBody.permanent || req.query?.permanent === 'true');

      if (!idToDelete) {
        return res.status(400).json({ error: 'Poem ID or slug is required.' });
      }

      const result = await runWithConflictRetry(async () => {
        const { poems: remotePoems, sha } = await fetchPoemsFromGitHub(config);
        const target = remotePoems.find((p) => p.id === idToDelete || p.slug === idToDelete);

        if (!target) {
          return { poems: remotePoems, commitUrl: undefined, commitSha: undefined };
        }

        let updatedPoems: PoemRecord[];
        let actionLabel = '';

        if (permanent) {
          updatedPoems = remotePoems.filter((p) => p.id !== idToDelete && p.slug !== idToDelete);
          actionLabel = 'permanently remove';
        } else {
          // Soft-delete / Archive (recovery path)
          updatedPoems = remotePoems.map((p) =>
            p.id === idToDelete || p.slug === idToDelete
              ? { ...p, status: 'archived', updatedAt: new Date().toISOString() }
              : p
          );
          actionLabel = 'archive';
        }

        const safeTitle = target.title.replace(/[\r\n"]/g, '');
        const commit = await commitPoemsToGitHub(
          config,
          updatedPoems,
          sha,
          `chore(poetry): ${actionLabel} "${safeTitle}" via author portal`
        );

        return {
          poems: updatedPoems,
          commitUrl: commit.commitUrl,
          commitSha: commit.commitSha,
        };
      });

      return res.status(200).json({
        success: true,
        poems: result.poems,
        commitUrl: result.commitUrl,
        commitSha: result.commitSha,
      });
    } catch (err) {
      if (err instanceof GitHubApiError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('[Poems API DELETE Error]', err);
      return res.status(500).json({
        error: 'Unable to update poem in GitHub. Please try again shortly.',
      });
    }
  }

  // 4. PUT (RESTORE ARCHIVED POEM)
  if (method === 'PUT') {
    try {
      const parsedBody = parseJsonBody(req.body);
      const idToRestore = typeof parsedBody.id === 'string' ? parsedBody.id.trim() : '';
      const targetStatus =
        parsedBody.status === 'draft' || parsedBody.status === 'archived'
          ? parsedBody.status
          : 'published';

      if (!idToRestore) {
        return res.status(400).json({ error: 'Poem ID or slug is required to restore.' });
      }

      const result = await runWithConflictRetry(async () => {
        const { poems: remotePoems, sha } = await fetchPoemsFromGitHub(config);
        const target = remotePoems.find((p) => p.id === idToRestore || p.slug === idToRestore);

        if (!target) {
          throw new GitHubApiError(404, 'Poem not found.');
        }

        const updatedPoems = remotePoems.map((p) =>
          p.id === idToRestore || p.slug === idToRestore
            ? {
                ...p,
                status: targetStatus as 'published' | 'draft' | 'archived',
                updatedAt: new Date().toISOString(),
                publishedAt: targetStatus === 'published' ? p.publishedAt || new Date().toISOString() : p.publishedAt,
              }
            : p
        );

        const safeTitle = target.title.replace(/[\r\n"]/g, '');
        const commit = await commitPoemsToGitHub(
          config,
          updatedPoems,
          sha,
          `chore(poetry): restore "${safeTitle}" to ${targetStatus} via author portal`
        );

        return {
          poems: updatedPoems,
          commitUrl: commit.commitUrl,
          commitSha: commit.commitSha,
        };
      });

      return res.status(200).json({
        success: true,
        poems: result.poems,
        commitUrl: result.commitUrl,
        commitSha: result.commitSha,
      });
    } catch (err) {
      if (err instanceof GitHubApiError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('[Poems API PUT Error]', err);
      return res.status(500).json({
        error: 'Unable to restore poem in GitHub. Please try again shortly.',
      });
    }
  }

  res.setHeader('Allow', 'GET, POST, DELETE, PUT');
  return res.status(405).json({ error: 'Method not allowed.' });
}

