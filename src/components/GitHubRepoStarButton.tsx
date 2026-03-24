import { siteGithubStarButtonIframeSrc } from "@/lib/site-meta";

/**
 * Star button + live count from GitHub, via the embed documented at
 * https://buttons.github.io/ (iframe served from ghbtns.com).
 */
export function GitHubRepoStarButton() {
  return (
    <div className="flex shrink-0 justify-center sm:justify-end">
      <iframe
        title="Star khasky/mcp-servers-directory on GitHub"
        src={siteGithubStarButtonIframeSrc()}
        width={170}
        height={30}
        style={{ border: 0, overflow: "hidden" }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}
