const STORAGE_PREFIX = "mcp-gh-stars:";
const CACHE_MISSING = "m";
const USER_AGENT = "mcp-directory/1.0 (client star fetch)";
/** GitHub allows ~60 unauthenticated API calls per IP per hour; space requests out. */
const MIN_MS_BETWEEN_CALLS = 1200;

let queueTail: Promise<void> = Promise.resolve();

export type GithubStarsFetchResult = number | "missing" | null;

function cacheKey(owner: string, repo: string): string {
  return `${STORAGE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}`;
}

/** Read cache without network (for hydrating sort order). */
export function readCachedGithubStars(
  owner: string,
  repo: string
): GithubStarsFetchResult | undefined {
  if (typeof sessionStorage === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(cacheKey(owner, repo));
    if (raw == null) return undefined;
    if (raw === CACHE_MISSING) return "missing";
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(owner: string, repo: string, n: number): void {
  try {
    sessionStorage.setItem(cacheKey(owner, repo), String(n));
  } catch {
    /* quota / private mode */
  }
}

function writeCacheMissing(owner: string, repo: string): void {
  try {
    sessionStorage.setItem(cacheKey(owner, repo), CACHE_MISSING);
  } catch {
    /* ignore */
  }
}

async function fetchStarsOnce(
  owner: string,
  repo: string
): Promise<GithubStarsFetchResult> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": USER_AGENT,
    },
  });
  if (res.status === 404) {
    writeCacheMissing(owner, repo);
    return "missing";
  }
  if (res.status === 403 || res.status === 429) {
    return null;
  }
  if (!res.ok) return null;
  const j = (await res.json()) as { stargazers_count?: number };
  const n = j.stargazers_count;
  if (typeof n === "number" && Number.isFinite(n)) {
    writeCache(owner, repo, n);
    return n;
  }
  return null;
}

/**
 * Serialized fetches to reduce rate-limit errors; uses sessionStorage cache.
 * 404 is cached as "missing" so dead repos do not keep polling.
 */
export function fetchGithubStarsQueued(
  owner: string,
  repo: string
): Promise<GithubStarsFetchResult> {
  const hit = readCachedGithubStars(owner, repo);
  if (hit !== undefined) {
    return Promise.resolve(hit);
  }

  const run = queueTail.then(async () => {
    await new Promise((r) => setTimeout(r, MIN_MS_BETWEEN_CALLS));
    return fetchStarsOnce(owner, repo);
  });

  queueTail = run.then(
    () => {},
    () => {}
  );
  return run;
}
