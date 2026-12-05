import type {
  GitCommitSummary,
  GitContributorStat,
  GitEvolutionData,
  GitFileChurn,
  IngestionNotice,
  RawSourceFile,
} from '../../analysis/types';
import { isAnalyzablePath, MAX_FILE_BYTES } from './zipLoader';

const MAX_GITHUB_FILES = 240;

export interface ParsedGitHubRef {
  owner: string;
  repo: string;
  branch?: string;
}

export function parseGitHubRepoInput(input: string): ParsedGitHubRef | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Allow owner/repo shorthand
  const shorthand = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/);
  if (shorthand) {
    return { owner: shorthand[1], repo: shorthand[2] };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') {
    return null;
  }

  const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }

  let branch: string | undefined;
  if (parts[2] === 'tree' && parts[3]) {
    branch = parts.slice(3).join('/');
  }
  return { owner, repo, branch };
}

function formatRateLimitError(res: Response): string {
  const resetHeader = res.headers.get('X-RateLimit-Reset');
  if (resetHeader) {
    const resetDate = new Date(Number(resetHeader) * 1000);
    return `GitHub anonymous API rate limit reached. Try again after ${resetDate.toLocaleTimeString()}, or upload a ZIP / local folder directly.`;
  }
  return 'GitHub anonymous API rate limit reached (60 req/hr). Upload a ZIP or local folder instead.';
}

async function fetchGitHubJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });

  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get('X-RateLimit-Remaining');
    if (remaining === '0' || res.status === 429) {
      throw new Error(formatRateLimitError(res));
    }
    throw new Error('GitHub access denied (repository may be private or rate-limited).');
  }
  if (res.status === 404) {
    throw new Error('Repository or ref not found on GitHub (note: private repositories require local upload).');
  }
  if (!res.ok) {
    throw new Error(`GitHub API responded with status ${res.status}.`);
  }
  return (await res.json()) as T;
}

export async function fetchGitHubRepository(
  rawInput: string,
  options?: {
    refOverride?: string;
    signal?: AbortSignal;
    onProgress?: (pct: number, detail: string) => void;
  },
): Promise<{
  repoName: string;
  sourceRef: string;
  refSha: string;
  files: RawSourceFile[];
  gitEvolution: GitEvolutionData;
  notice: IngestionNotice;
  recentCommits: GitCommitSummary[];
}> {
  const parsed = parseGitHubRepoInput(rawInput);
  if (!parsed) {
    throw new Error('Enter a valid public GitHub URL (https://github.com/owner/repo) or owner/repo.');
  }

  const { owner, repo } = parsed;
  const signal = options?.signal;
  options?.onProgress?.(4, `Querying ${owner}/${repo} metadata...`);

  const repoMeta = await fetchGitHubJson<{
    default_branch: string;
    private: boolean;
    size: number;
  }>(`https://api.github.com/repos/${owner}/${repo}`, signal);

  const targetRef = options?.refOverride || parsed.branch || repoMeta.default_branch || 'main';

  options?.onProgress?.(10, `Loading repository tree (${targetRef})...`);
  const treeResp = await fetchGitHubJson<{
    sha: string;
    truncated: boolean;
    tree: Array<{ path: string; type: 'blob' | 'tree'; size?: number }>;
  }>(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(targetRef)}?recursive=1`,
    signal,
  );

  const reasons: string[] = [];
  let skippedCount = 0;

  if (treeResp.truncated) {
    reasons.push('GitHub tree API truncated response due to very large repository size.');
  }

  const candidateBlobs = treeResp.tree.filter((item) => {
    if (item.type !== 'blob') return false;
    if (!isAnalyzablePath(item.path)) return false;
    if ((item.size || 0) > MAX_FILE_BYTES) {
      skippedCount++;
      if (!reasons.includes('Skipped oversized files (> 450 KB).')) {
        reasons.push('Skipped oversized files (> 450 KB).');
      }
      return false;
    }
    return true;
  });

  // Prioritize code files (TS/JS/PY) and manifests first
  const priorityScore = (path: string) => {
    if (/\.(ts|tsx|js|jsx|py)$/i.test(path)) return 0;
    if (/(package\.json|tsconfig\.json|pyproject\.toml|requirements\.txt)$/i.test(path)) return 1;
    return 2;
  };
  candidateBlobs.sort((a, b) => priorityScore(a.path) - priorityScore(b.path));

  const selectedBlobs = candidateBlobs.slice(0, MAX_GITHUB_FILES);
  if (candidateBlobs.length > MAX_GITHUB_FILES) {
    skippedCount += candidateBlobs.length - MAX_GITHUB_FILES;
    reasons.push(`Fetched top ${MAX_GITHUB_FILES} files out of ${candidateBlobs.length} analyzable files.`);
  }

  const files: RawSourceFile[] = [];
  const batchSize = 8;
  for (let i = 0; i < selectedBlobs.length; i += batchSize) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const batch = selectedBlobs.slice(i, i + batchSize);
    const fetched = await Promise.all(
      batch.map(async (blob) => {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(targetRef)}/${blob.path
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`;
        try {
          const res = await fetch(rawUrl, { signal });
          if (!res.ok) return null;
          const content = await res.text();
          return { path: blob.path, content, sizeBytes: blob.size || content.length };
        } catch {
          return null;
        }
      }),
    );

    for (const item of fetched) {
      if (item) files.push(item);
      else skippedCount++;
    }

    const pct = 12 + Math.round(((i + batch.length) / Math.max(1, selectedBlobs.length)) * 28);
    options?.onProgress?.(Math.min(40, pct), `Fetched ${files.length}/${selectedBlobs.length} files`);
  }

  if (files.length === 0) {
    throw new Error('No supported source files could be loaded from that GitHub repository.');
  }

  // Fetch commit history best-effort (anonymous rate limits permitting)
  let gitEvolution: GitEvolutionData = {
    available: false,
    source: 'unavailable',
    reason: 'Commit history could not be retrieved within anonymous GitHub API limits.',
    commits: [],
    contributors: [],
    hotFiles: [],
    timelineBuckets: [],
  };
  let recentCommits: GitCommitSummary[] = [];

  try {
    const rawCommits = await fetchGitHubJson<
      Array<{
        sha: string;
        commit: { message: string; author: { name: string; date: string } };
      }>
    >(
      `https://api.github.com/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(targetRef)}&per_page=20`,
      signal,
    );

    recentCommits = rawCommits.map((c) => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: c.commit.message.split('\n')[0],
      author: c.commit.author?.name || 'Unknown',
      date: c.commit.author?.date || '',
    }));

    // Fetch file details for up to 6 recent commits to compute churn without exhausting quota
    const fileCounts = new Map<string, number>();
    const detailedSlice = recentCommits.slice(0, 6);
    await Promise.all(
      detailedSlice.map(async (c) => {
        try {
          const detail = await fetchGitHubJson<{ files?: Array<{ filename: string }> }>(
            `https://api.github.com/repos/${owner}/${repo}/commits/${c.sha}`,
            signal,
          );
          const touched = (detail.files || []).map((f) => f.filename);
          c.filesTouched = touched;
          touched.forEach((p) => fileCounts.set(p, (fileCounts.get(p) || 0) + 1));
        } catch {
          // Ignore single commit detail rate limit
        }
      }),
    );

    const contributorMap = new Map<string, number>();
    const bucketMap = new Map<string, number>();
    for (const c of recentCommits) {
      contributorMap.set(c.author, (contributorMap.get(c.author) || 0) + 1);
      const day = c.date ? c.date.slice(0, 10) : 'Unknown';
      bucketMap.set(day, (bucketMap.get(day) || 0) + 1);
    }

    const contributors: GitContributorStat[] = Array.from(contributorMap.entries())
      .map(([author, commits]) => ({ author, commits }))
      .sort((a, b) => b.commits - a.commits);

    const hotFiles: GitFileChurn[] = Array.from(fileCounts.entries())
      .map(([path, changes]) => ({ path, changes }))
      .sort((a, b) => b.changes - a.changes)
      .slice(0, 12);

    const timelineBuckets = Array.from(bucketMap.entries())
      .map(([label, commits]) => ({ label, commits }))
      .sort((a, b) => a.label.localeCompare(b.label));

    gitEvolution = {
      available: true,
      source: 'github-api',
      repoSlug: `${owner}/${repo}`,
      defaultBranch: targetRef,
      commits: recentCommits,
      contributors,
      hotFiles,
      timelineBuckets,
    };
  } catch {
    // Non-fatal: rest of analysis proceeds
  }

  return {
    repoName: `${owner}/${repo}`,
    sourceRef: `https://github.com/${owner}/${repo}`,
    refSha: treeResp.sha,
    files,
    gitEvolution,
    recentCommits,
    notice: {
      partial: skippedCount > 0 || treeResp.truncated,
      skippedCount,
      reasons,
    },
  };
}
