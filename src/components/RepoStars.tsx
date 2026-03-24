import { useEffect, useRef, useState } from "react";
import { formatStarCount, parseGithubRepoUrl } from "@/lib/github-repo";
import {
  fetchGithubStarsQueued,
  readCachedGithubStars,
  type GithubStarsFetchResult,
} from "@/lib/github-stars-client";

type Props = {
  serverId: string;
  repoUrl?: string;
  /** Present when the build wrote stars into catalog.json */
  catalogStars?: number;
  /** Notifies parent so "GitHub Stars" sort can use live values */
  onResolved?: (serverId: string, value: number | "missing") => void;
  /** Skip IntersectionObserver — use in modals so stars load immediately */
  eager?: boolean;
};

type Display = number | "missing" | null;

function toDisplay(r: GithubStarsFetchResult): Display {
  if (r === "missing") return "missing";
  if (typeof r === "number") return r;
  return null;
}

/**
 * Shows GitHub star count: from catalog when available, otherwise fetches via REST (queued, cached).
 */
export function RepoStars({
  serverId,
  repoUrl,
  catalogStars,
  onResolved,
  eager = false,
}: Props) {
  const gh = parseGithubRepoUrl(repoUrl);
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  const [display, setDisplay] = useState<Display>(() => {
    if (typeof catalogStars === "number") return catalogStars;
    if (gh && typeof sessionStorage !== "undefined") {
      const c = readCachedGithubStars(gh.owner, gh.repo);
      if (c === "missing") return "missing";
      if (typeof c === "number") return c;
    }
    return null;
  });
  const ref = useRef<HTMLSpanElement>(null);
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (typeof catalogStars === "number") {
      setDisplay(catalogStars);
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        onResolvedRef.current?.(serverId, catalogStars);
      }
      return;
    }
    if (!gh) return;

    const cached = readCachedGithubStars(gh.owner, gh.repo);
    if (cached === "missing") {
      setDisplay("missing");
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        onResolvedRef.current?.(serverId, "missing");
      }
      return;
    }
    if (typeof cached === "number") {
      setDisplay(cached);
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        onResolvedRef.current?.(serverId, cached);
      }
      return;
    }

    if (eager) {
      void fetchGithubStarsQueued(gh.owner, gh.repo).then((r) => {
        const d = toDisplay(r);
        setDisplay(d);
        if (r === "missing") {
          onResolvedRef.current?.(serverId, "missing");
        } else if (typeof r === "number") {
          onResolvedRef.current?.(serverId, r);
        }
      });
      return;
    }

    const el = ref.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        void fetchGithubStarsQueued(gh.owner, gh.repo).then((r) => {
          const d = toDisplay(r);
          setDisplay(d);
          if (r === "missing") {
            onResolvedRef.current?.(serverId, "missing");
          } else if (typeof r === "number") {
            onResolvedRef.current?.(serverId, r);
          }
        });
      },
      { rootMargin: "160px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [serverId, repoUrl, catalogStars, eager, gh?.owner, gh?.repo]);

  if (!gh) return null;

  return (
    <span
      ref={ref}
      className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 font-mono tabular-nums text-ink-muted"
      title="Stars on GitHub"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="shrink-0 text-amber-500 dark:text-amber-400"
        aria-hidden
      >
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
      {display === null ? (
        <span className="min-w-[2ch] text-center opacity-60">…</span>
      ) : display === "missing" ? (
        <span
          className="min-w-[2ch] text-center text-ink-muted"
          title="Repository not found on GitHub"
        >
          —
        </span>
      ) : (
        formatStarCount(display)
      )}
    </span>
  );
}
