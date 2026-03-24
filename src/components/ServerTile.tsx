import type { McpServer } from "@/lib/schema";
import { publicUrl } from "@/lib/public-path";
import { categoryLabel } from "@/lib/categories";
import { ServerIconFrame } from "./ServerIconFrame";
import { RepoStars } from "./RepoStars";

type Props = {
  server: McpServer;
  onOpen: (slug: string) => void;
  onStarsResolved?: (serverId: string, value: number | "missing") => void;
};

export function ServerTile({ server, onOpen, onStarsResolved }: Props) {
  return (
    <a
      href={publicUrl(`server/${server.slug}`)}
      aria-label={`${server.title}, View setup (opens quick preview)`}
      className="group flex h-full min-h-0 cursor-pointer flex-col rounded-xl border border-border bg-surface p-4 text-inherit no-underline shadow-tile transition-shadow duration-200 hover:shadow-tile-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      onClick={(e) => {
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        ) {
          return;
        }
        e.preventDefault();
        onOpen(server.slug);
      }}
    >
      <div className="mb-3 flex gap-3">
        <ServerIconFrame
          iconUrl={server.iconUrl}
          title={server.title}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-semibold leading-snug text-ink group-hover:text-accent">
            {server.title}
          </h3>
        </div>
      </div>
      <p className="mb-3 line-clamp-2 flex-1 text-sm leading-relaxed text-ink-muted">
        {server.description}
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <span className="inline-flex max-w-full truncate rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted">
          {categoryLabel(server.primaryCategory)}
        </span>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-ink-muted">
        {server.isVerified && (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100">
            Verified
          </span>
        )}
        <RepoStars
          serverId={server.id}
          repoUrl={server.repoUrl}
          catalogStars={server.githubStars}
          onResolved={onStarsResolved}
        />
        <span
          className="ml-auto rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink"
          title="Composite popularity score (browse order), not the same as GitHub stars"
        >
          #{server.popularityScore.toFixed(0)}
        </span>
      </div>
      <div className="mt-3">
        <span className="text-sm font-semibold text-accent group-hover:underline">
          View setup
        </span>
      </div>
    </a>
  );
}
