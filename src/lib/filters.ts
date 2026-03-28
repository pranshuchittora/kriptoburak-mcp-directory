import type { McpServer } from "./schema";
import type { UiCategorySlug } from "./schema";
import Fuse from "fuse.js";

export type LiveGithubStars = Record<string, number | "missing">;

/**
 * Descending GitHub star sort: known counts first (live/cache/catalog), then 404/missing,
 * then items still loading or rate-limited (no known count — avoids synthetic fake stars).
 */
/** Repos confirmed 404 / removed — after all real star counts. */
const STARS_SORT_MISSING = -1;
/** No star count yet (fetch pending, 403/429, or not in catalog) — last. */
const STARS_SORT_UNKNOWN = -2;

/** Sort key when only catalog fields exist (no live map). */
export function starsForSort(s: McpServer): number {
  if (typeof s.githubStars === "number") return s.githubStars;
  if (s.repoUrl) return STARS_SORT_UNKNOWN;
  return STARS_SORT_MISSING;
}

export function createStarSortKey(
  live: LiveGithubStars,
): (s: McpServer) => number {
  return (s: McpServer) => {
    const L = live[s.id];
    if (L === "missing") return STARS_SORT_MISSING;
    if (typeof L === "number") return L;
    if (typeof s.githubStars === "number") return s.githubStars;
    if (s.repoUrl) return STARS_SORT_UNKNOWN;
    return STARS_SORT_MISSING;
  };
}

function compareStars(a: McpServer, b: McpServer): number {
  const sa = starsForSort(a);
  const sb = starsForSort(b);
  if (sb !== sa) return sb - sa;
  const fa = a.githubForks ?? 0;
  const fb = b.githubForks ?? 0;
  if (fb !== fa) return fb - fa;
  return comparePopular(a, b);
}

export type SortServersOptions = {
  /** When mode is "stars", use this for ordering (e.g. live API + cache). */
  starSortKey?: (s: McpServer) => number;
};

export type SortMode =
  | "popular"
  | "trending"
  | "updated"
  | "newest"
  | "stars"
  | "verified"
  | "az"
  | "za";

export function sortServers(
  list: McpServer[],
  mode: SortMode,
  options?: SortServersOptions,
): McpServer[] {
  /** Hide broken listings from default Popular ordering (spec 25.2). */
  const filtered =
    mode === "popular" ? list.filter((s) => s.isHealthy !== "broken") : list;

  const copy = [...filtered];
  switch (mode) {
    case "popular":
      copy.sort(comparePopular);
      break;
    case "trending":
      copy.sort(compareTrending);
      break;
    case "updated":
      copy.sort(compareUpdated);
      break;
    case "newest":
      copy.sort(compareNewest);
      break;
    case "stars":
      if (options?.starSortKey) {
        const key = options.starSortKey;
        copy.sort((a, b) => {
          const sa = key(a);
          const sb = key(b);
          if (sb !== sa) return sb - sa;
          const fa = a.githubForks ?? 0;
          const fb = b.githubForks ?? 0;
          if (fb !== fa) return fb - fa;
          return comparePopular(a, b);
        });
      } else {
        copy.sort(compareStars);
      }
      break;
    case "verified":
      copy.sort(compareVerified);
      break;
    case "az":
      copy.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
      );
      break;
    case "za":
      copy.sort((a, b) =>
        b.title.localeCompare(a.title, undefined, { sensitivity: "base" }),
      );
      break;
    default:
      copy.sort(comparePopular);
  }
  return copy;
}

function comparePopular(a: McpServer, b: McpServer): number {
  if (b.popularityScore !== a.popularityScore) {
    return b.popularityScore - a.popularityScore;
  }
  if (Number(b.isVerified) !== Number(a.isVerified)) {
    return Number(b.isVerified) - Number(a.isVerified);
  }
  if (Number(b.isInstallable) !== Number(a.isInstallable)) {
    return Number(b.isInstallable) - Number(a.isInstallable);
  }
  const ua = a.updatedAt ?? "";
  const ub = b.updatedAt ?? "";
  if (ub !== ua) return ub.localeCompare(ua);
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

function compareTrending(a: McpServer, b: McpServer): number {
  const va = a.weeklyVisitorsEstimate ?? 0;
  const vb = b.weeklyVisitorsEstimate ?? 0;
  if (vb !== va) return vb - va;
  const ra = a.usage30dRank ?? 99999;
  const rb = b.usage30dRank ?? 99999;
  if (ra !== rb) return ra - rb;
  return comparePopular(a, b);
}

function compareUpdated(a: McpServer, b: McpServer): number {
  const ua = a.updatedAt ?? "";
  const ub = b.updatedAt ?? "";
  if (ub !== ua) return ub.localeCompare(ua);
  return comparePopular(a, b);
}

function compareNewest(a: McpServer, b: McpServer): number {
  const aa = a.addedAt ?? "";
  const ab = b.addedAt ?? "";
  if (ab !== aa) return ab.localeCompare(aa);
  return comparePopular(a, b);
}

function compareVerified(a: McpServer, b: McpServer): number {
  if (Number(b.isVerified) !== Number(a.isVerified)) {
    return Number(b.isVerified) - Number(a.isVerified);
  }
  if (Number(b.isOfficial) !== Number(a.isOfficial)) {
    return Number(b.isOfficial) - Number(a.isOfficial);
  }
  return comparePopular(a, b);
}

export function filterByCategory(
  list: McpServer[],
  category: UiCategorySlug | "all",
): McpServer[] {
  if (category === "all") return list;
  return list.filter((s) => s.primaryCategory === category);
}

/** All searchable text for a server (lowercased). */
function serverSearchBlob(s: McpServer): string {
  return [
    s.title,
    s.canonicalName,
    s.description,
    ...s.tags,
    s.slug,
    s.repoUrl ?? "",
  ]
    .join("\n")
    .toLowerCase();
}

/**
 * Strong literal match: full query substring, or (multi-word) every token ≥2 chars appears somewhere.
 */
function literalQueryMatch(blob: string, qLower: string): boolean {
  if (!qLower) return false;
  if (blob.includes(qLower)) return true;
  const words = qLower.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length >= 2 && words.every((w) => blob.includes(w))) return true;
  return false;
}

/**
 * Fuse fuzzy threshold: higher = more permissive (more false positives).
 * Was 0.42 + minMatchCharLength 1 → "datadog" matched weakly on "data", single letters, etc.
 */
const FUSE_THRESHOLD = 0.3;
const FUSE_MIN_MATCH_CHARS = 3;
/** If the query is not a literal hit, require a fairly strong fuzzy score (0 = perfect, 1 = miss). */
const FUSE_SCORE_CUTOFF = 0.33;

export function createFuseIndex(servers: McpServer[]): Fuse<McpServer> {
  return new Fuse(servers, {
    keys: [
      { name: "title", weight: 0.32 },
      { name: "canonicalName", weight: 0.22 },
      { name: "description", weight: 0.2 },
      { name: "tags", weight: 0.12 },
      { name: "slug", weight: 0.06 },
      { name: "repoUrl", weight: 0.08 },
    ],
    threshold: FUSE_THRESHOLD,
    ignoreLocation: true,
    minMatchCharLength: FUSE_MIN_MATCH_CHARS,
  });
}

export function searchServers(
  query: string,
  servers: McpServer[],
  fuse: Fuse<McpServer>,
): McpServer[] {
  const q = query.trim();
  if (!q) return servers;

  const qLower = q.toLowerCase();

  /** Very short queries: substring only (fuzzy is too noisy). */
  if (qLower.length <= 2) {
    return servers.filter((s) => serverSearchBlob(s).includes(qLower));
  }

  const ranked = fuse.search(q, { limit: 5000 });
  const filtered = ranked.filter((r) => {
    const blob = serverSearchBlob(r.item);
    if (literalQueryMatch(blob, qLower)) return true;
    const score = r.score ?? 1;
    return score <= FUSE_SCORE_CUTOFF;
  });
  return filtered.map((r) => r.item);
}
