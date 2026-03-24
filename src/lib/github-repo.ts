/** Parse github.com owner/repo from a repository URL. */
export function parseGithubRepoUrl(
  repoUrl: string | undefined
): { owner: string; repo: string } | null {
  if (!repoUrl) return null;
  try {
    const u = new URL(repoUrl);
    if (!u.hostname.toLowerCase().includes("github.com")) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return {
      owner: parts[0],
      repo: parts[1].replace(/\.git$/i, ""),
    };
  } catch {
    return null;
  }
}

export function formatStarCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
