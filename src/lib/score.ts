/**
 * Composite popularity score (0–100) from normalized subscores in [0,1].
 * Used at build time; same weights as specification section 8.
 */
export function computePopularityScore(signals: {
  usageScore: number;
  githubScore: number;
  freshnessScore: number;
  trustScore: number;
  installCompletenessScore: number;
  qualityScore: number;
}): number {
  const {
    usageScore,
    githubScore,
    freshnessScore,
    trustScore,
    installCompletenessScore,
    qualityScore,
  } = signals;
  const raw =
    0.3 * usageScore +
    0.2 * githubScore +
    0.15 * freshnessScore +
    0.15 * trustScore +
    0.1 * installCompletenessScore +
    0.1 * qualityScore;
  return Math.round(Math.min(100, Math.max(0, raw * 100)) * 10) / 10;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic pseudo GitHub stars for seed data without live API. */
export function syntheticGithubStars(repoUrl: string): number {
  const h = hashString(repoUrl + ":stars");
  return (h % 12000) + 5;
}

export function syntheticForks(repoUrl: string): number {
  const h = hashString(repoUrl + ":forks");
  return h % 900;
}

export function logNormalizeStars(stars: number): number {
  return Math.log1p(stars) / Math.log1p(12000);
}
