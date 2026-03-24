import type { ReactNode } from "react";
import type { McpServer } from "@/lib/schema";
import { categoryLabel } from "@/lib/categories";
import { parseGithubRepoUrl } from "@/lib/github-repo";
import { InstallTabs } from "./InstallTabs";
import { RepoStars } from "./RepoStars";
import { ServerIconFrame } from "./ServerIconFrame";

function TransportBadges({
  transports,
}: {
  transports: McpServer["transports"];
}) {
  return (
    <span className="flex flex-wrap gap-1">
      {transports.map((t) => (
        <span
          key={t}
          className="rounded border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted"
        >
          {t === "sse"
            ? "Legacy SSE"
            : t === "streamable-http"
              ? "streamable-http"
              : t}
        </span>
      ))}
    </span>
  );
}

export type ServerDetailVariant = "modal" | "page";

export type ServerDetailPanelProps = {
  server: McpServer;
  variant: ServerDetailVariant;
  /** `aria-labelledby` target for modal dialogs */
  titleId?: string;
  headerActions?: ReactNode;
  onStarsResolved?: (serverId: string, value: number | "missing") => void;
};

export function ServerDetailPanel({
  server,
  variant,
  titleId,
  headerActions,
  onStarsResolved,
}: ServerDetailPanelProps) {
  const rootClass =
    variant === "modal"
      ? "flex min-h-0 flex-1 flex-col overflow-hidden"
      : "flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl";

  const bodyClass =
    variant === "modal"
      ? "min-h-0 flex-1 overflow-y-auto p-5"
      : "p-5 sm:p-6";

  const TitleTag = variant === "page" ? "h1" : "h2";
  const titleClass =
    variant === "page"
      ? "text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
      : "text-xl font-semibold text-ink";

  return (
    <div className={rootClass}>
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-5">
        <div className="flex min-w-0 gap-4">
          <ServerIconFrame
            iconUrl={server.iconUrl}
            title={server.title}
            size="md"
          />
          <div className="min-w-0">
            <TitleTag id={titleId} className={titleClass}>
              {server.title}
            </TitleTag>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {server.isVerified && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100">
                  Verified
                </span>
              )}
              {server.isOfficial && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-900 dark:bg-blue-900/40 dark:text-blue-100">
                  Official
                </span>
              )}
              <TransportBadges transports={server.transports} />
            </div>
          </div>
        </div>
        {headerActions ? (
          <div className="flex shrink-0 items-center gap-2">{headerActions}</div>
        ) : null}
      </div>

      <div className={bodyClass}>
        <section className="mb-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Summary
          </h3>
          <p className="text-sm leading-relaxed text-ink">{server.description}</p>
        </section>

        <section className="mb-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Links
          </h3>
          <ul className="flex flex-col gap-2 text-sm">
            {server.repoUrl && (
              <li>
                <a
                  href={server.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  Repository
                </a>
              </li>
            )}
            {server.websiteUrl && (
              <li>
                <a
                  href={server.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  Website
                </a>
              </li>
            )}
            {server.registryUrl && (
              <li>
                <a
                  href={server.registryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  MCP registry
                </a>
              </li>
            )}
          </ul>
        </section>

        <section className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <strong className="font-semibold">Safety:</strong> Local MCP servers
          can run code and access files on your machine depending on how you
          configure them. Remote servers may send data to third-party services
          and require credentials. Review the repository and requested
          permissions before installing.
        </section>

        <section className="mb-6">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Install instructions
          </h3>
          <InstallTabs server={server} />
        </section>

        {server.envVars.length > 0 && (
          <section className="mb-6">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
              Required environment variables
            </h3>
            <ul className="list-inside list-disc space-y-1 text-sm text-ink">
              {server.envVars.map((e) => (
                <li key={e.name}>
                  <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-sm">
                    {e.name}
                  </code>
                  {e.description ? ` — ${e.description}` : ""}
                  {e.required ? " (required)" : ""}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mb-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Transport
          </h3>
          <p className="text-sm text-ink">
            {server.transports.join(", ")}
            {server.transports.includes("sse") &&
              server.transports.length === 1 && (
                <span className="ml-2 text-amber-700 dark:text-amber-300">
                  (Legacy SSE is deprecated in newer MCP guidance; prefer
                  streamable HTTP where available.)
                </span>
              )}
          </p>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Metadata
          </h3>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Primary category</dt>
              <dd className="font-medium text-ink">
                {categoryLabel(server.primaryCategory)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Popularity (composite)</dt>
              <dd className="font-medium text-ink">
                {server.popularityScore.toFixed(1)} / 100
              </dd>
            </div>
            {parseGithubRepoUrl(server.repoUrl) && (
              <div>
                <dt className="text-ink-muted">GitHub stars</dt>
                <dd className="pt-0.5">
                  <RepoStars
                    serverId={server.id}
                    repoUrl={server.repoUrl}
                    catalogStars={server.githubStars}
                    onResolved={onStarsResolved}
                    eager
                  />
                </dd>
              </div>
            )}
            <div>
              <dt className="text-ink-muted">Last updated</dt>
              <dd className="font-medium text-ink">
                {server.updatedAt
                  ? new Date(server.updatedAt).toLocaleDateString()
                  : "Unknown"}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Verification</dt>
              <dd className="font-medium text-ink">
                {server.isVerified ? "Verified signal" : "Unverified"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-ink-muted">Tags</dt>
              <dd className="flex flex-wrap gap-1 pt-1">
                {server.tags.length ? (
                  server.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-md bg-surface-muted px-2 py-0.5 text-xs"
                    >
                      {t}
                    </span>
                  ))
                ) : (
                  <span className="text-ink-muted">None</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
