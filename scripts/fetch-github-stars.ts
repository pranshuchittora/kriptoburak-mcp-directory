/**
 * Optional build-time GitHub REST enrichment for star/fork counts.
 * Set GITHUB_TOKEN for ~5k req/h; without it, skips (client will fetch lazily).
 */
import type { McpServer } from "../src/lib/schema.ts";
import { parseGithubRepoUrl } from "../src/lib/github-repo.ts";

type RepoApi = { stars: number; forks: number };

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

async function fetchRepo(
  owner: string,
  repo: string,
  token: string
): Promise<RepoApi | null> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "mcp-directory-build",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (res.status === 404) return null;

  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    const waitSec = reset
      ? Math.max(5, parseInt(reset, 10) - Math.floor(Date.now() / 1000) + 2)
      : 60;
    console.warn(
      `[build] GitHub rate limit — waiting ${waitSec}s then retrying ${owner}/${repo}`
    );
    await sleep(waitSec * 1000);
    return fetchRepo(owner, repo, token);
  }

  if (!res.ok) {
    console.warn(`[build] GitHub ${res.status} for ${owner}/${repo}`);
    return null;
  }

  const j = (await res.json()) as {
    stargazers_count?: number;
    forks_count?: number;
  };
  const stars = j.stargazers_count;
  const forks = j.forks_count;
  if (typeof stars !== "number" || !Number.isFinite(stars)) return null;
  return {
    stars,
    forks: typeof forks === "number" && Number.isFinite(forks) ? forks : 0,
  };
}

const CONCURRENCY = 12;

export async function enrichGithubStarsFromApi(
  servers: McpServer[],
  token: string
): Promise<void> {
  const targets = servers.filter((s) => parseGithubRepoUrl(s.repoUrl));
  let cursor = 0;
  let done = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const i = cursor++;
      if (i >= targets.length) return;
      const server = targets[i];
      const gh = parseGithubRepoUrl(server.repoUrl!);
      if (!gh) continue;
      try {
        const data = await fetchRepo(gh.owner, gh.repo, token);
        if (data) {
          server.githubStars = data.stars;
          server.githubForks = data.forks;
        }
      } catch (e) {
        console.warn(`[build] ${gh.owner}/${gh.repo}:`, e);
      }
      done++;
      if (done % 200 === 0) {
        console.log(`[build] GitHub stars: ${done}/${targets.length}`);
      }
    }
  }

  const n = Math.min(CONCURRENCY, Math.max(1, targets.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
}

/** Parse Shields/GitHub-style abbreviated counts: "1.1k", "12", "2.3M". */
export function parseAbbreviatedStarCount(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "");
  const m = s.match(/^([\d.]+)\s*([kKmM]?)$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (!Number.isFinite(n)) return null;
  const suf = (m[2] ?? "").toLowerCase();
  if (suf === "k") n *= 1000;
  else if (suf === "m") n *= 1_000_000;
  return Math.round(n);
}

const SHIELDS_FETCH_TIMEOUT_MS = 12_000;
const SHIELDS_BATCH_SIZE = 20;
const SHIELDS_BATCH_PAUSE_MS = 350;

/**
 * Fetches star counts via shields.io (no GitHub token). Values are rounded (e.g. 1.1k).
 * Batched parallel requests with short pauses between batches.
 */
export async function enrichGithubStarsFromShields(
  servers: McpServer[]
): Promise<void> {
  const targets = servers.filter((s) => parseGithubRepoUrl(s.repoUrl));

  async function fetchOne(server: McpServer): Promise<void> {
    const gh = parseGithubRepoUrl(server.repoUrl!);
    if (!gh) return;
    try {
      const url = `https://img.shields.io/github/stars/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}.json`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), SHIELDS_FETCH_TIMEOUT_MS);
      const res = await fetch(url, {
        headers: { "User-Agent": "mcp-directory-build" },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`[build] Shields ${res.status} ${gh.owner}/${gh.repo}`);
      } else {
        const j = (await res.json()) as { message?: string; value?: string };
        const raw = j.message ?? j.value;
        if (raw) {
          const n = parseAbbreviatedStarCount(String(raw));
          if (n !== null) {
            server.githubStars = n;
          }
        }
      }
    } catch (e) {
      console.warn(`[build] Shields ${gh.owner}/${gh.repo}:`, e);
    }
  }

  for (let i = 0; i < targets.length; i += SHIELDS_BATCH_SIZE) {
    const chunk = targets.slice(i, i + SHIELDS_BATCH_SIZE);
    await Promise.all(chunk.map((s) => fetchOne(s)));
    const done = Math.min(targets.length, i + chunk.length);
    if (done % 200 === 0 || done === targets.length) {
      console.log(`[build] Shields.io stars: ${done}/${targets.length}`);
    }
    if (i + SHIELDS_BATCH_SIZE < targets.length) {
      await sleep(SHIELDS_BATCH_PAUSE_MS);
    }
  }
}
