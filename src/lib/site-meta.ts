/** Public site name (meta titles, Open Graph, JSON-LD). */
export const SITE_BRAND = "MCP Servers Directory";

/** Canonical GitHub repository for this site (UI copy, package.json, SEO). */
export const SITE_GITHUB_REPO_URL =
  "https://github.com/khasky/mcp-servers-directory" as const;

export const SITE_GITHUB_REPO = {
  owner: "khasky",
  repo: "mcp-servers-directory",
} as const;

/** iframe src for the official-style GitHub Star + count button (buttons.github.io / ghbtns). */
export function siteGithubStarButtonIframeSrc(): string {
  const p = new URLSearchParams({
    user: SITE_GITHUB_REPO.owner,
    repo: SITE_GITHUB_REPO.repo,
    type: "star",
    count: "true",
    size: "large",
  });
  return `https://ghbtns.com/github-btn.html?${p.toString()}`;
}
