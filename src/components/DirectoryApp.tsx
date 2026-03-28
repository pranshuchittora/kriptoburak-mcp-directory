import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { McpServer } from "@/lib/schema";
import type { UiCategorySlug } from "@/lib/schema";
import {
  createFuseIndex,
  createStarSortKey,
  filterByCategory,
  type SortMode,
  type LiveGithubStars,
  searchServers,
  sortServers,
} from "@/lib/filters";
import { parseGithubRepoUrl } from "@/lib/github-repo";
import {
  fetchGithubStarsQueued,
  readCachedGithubStars,
} from "@/lib/github-stars-client";
import {
  pushServerUrl,
  readUrlState,
  subscribeToPopState,
  writeUrlState,
} from "@/lib/url-state";
import { UI_CATEGORIES, categoryLabel } from "@/lib/categories";
import { track } from "@/lib/analytics";
import { publicUrl } from "@/lib/public-path";
import { ServerTile } from "./ServerTile";
import { ServerModal } from "./ServerModal";
import { GitHubRepoStarButton } from "./GitHubRepoStarButton";
import { ThemeToggle } from "./ThemeToggle";

const BATCH = 48;
const SEARCH_DEBOUNCE_MS = 100;

type Props = {
  initialTop: McpServer[];
};

type CategoryRow = {
  slug: UiCategorySlug | "all";
  label: string;
  count: number;
};

export function DirectoryApp({ initialTop }: Props) {
  const [catalog, setCatalog] = useState<McpServer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [qInput, setQInput] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [category, setCategory] = useState<UiCategorySlug | "all">("all");
  const [sort, setSort] = useState<SortMode>("popular");
  const [visible, setVisible] = useState(BATCH);
  const [modalSlug, setModalSlug] = useState<string | null>(null);
  const [urlReady, setUrlReady] = useState(false);
  const [liveStarsOverride, setLiveStarsOverride] = useState<LiveGithubStars>(
    () => ({}),
  );
  const searchRef = useRef<HTMLInputElement>(null);

  const fuse = useMemo(() => {
    const list = catalog ?? initialTop;
    return createFuseIndex(list);
  }, [catalog, initialTop]);

  useEffect(() => {
    const t = window.setTimeout(
      () => setQDebounced(qInput),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    const u = readUrlState();
    setQInput(u.q);
    setQDebounced(u.q);
    setCategory(u.category);
    setSort(u.sort);
    setModalSlug(u.server);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    writeUrlState({ q: qDebounced, category, sort });
  }, [urlReady, qDebounced, category, sort]);

  useEffect(() => {
    track("page_view");
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(publicUrl("data/catalog.json"), {
          cache: "force-cache",
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { servers: McpServer[] };
        if (!cancelled) {
          setCatalog(data.servers);
          track("catalog_loaded", { count: data.servers.length });
        }
      } catch {
        if (!cancelled) {
          setLoadError(
            "Could not load full catalog. Showing featured set only.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return subscribeToPopState(() => {
      const u = readUrlState();
      setQInput(u.q);
      setQDebounced(u.q);
      setCategory(u.category);
      setSort(u.sort);
      setModalSlug(u.server);
    });
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const baseList = catalog ?? initialTop;

  const mergedLiveStars = useMemo(() => {
    const fromSession: LiveGithubStars = {};
    if (typeof sessionStorage !== "undefined") {
      for (const s of baseList) {
        const gh = parseGithubRepoUrl(s.repoUrl);
        if (!gh) continue;
        const c = readCachedGithubStars(gh.owner, gh.repo);
        if (c === "missing") fromSession[s.id] = "missing";
        else if (typeof c === "number") fromSession[s.id] = c;
      }
    }
    return { ...fromSession, ...liveStarsOverride };
  }, [baseList, liveStarsOverride]);

  const starSortKeyFn = useMemo(
    () => createStarSortKey(mergedLiveStars),
    [mergedLiveStars],
  );

  const onStarsResolved = useCallback(
    (serverId: string, value: number | "missing") => {
      setLiveStarsOverride((prev) => {
        if (prev[serverId] === value) return prev;
        return { ...prev, [serverId]: value };
      });
    },
    [],
  );

  const searched = useMemo(
    () => searchServers(qDebounced, baseList, fuse),
    [baseList, fuse, qDebounced],
  );

  const catFiltered = useMemo(
    () => filterByCategory(searched, category),
    [searched, category],
  );

  const filtered = useMemo(() => {
    return sortServers(catFiltered, sort, {
      starSortKey: sort === "stars" ? starSortKeyFn : undefined,
    });
  }, [catFiltered, sort, starSortKeyFn]);

  useEffect(() => {
    if (sort !== "stars") return;
    const repoMap = new Map<
      string,
      { owner: string; repo: string; ids: Set<string> }
    >();
    for (const s of catFiltered) {
      const gh = parseGithubRepoUrl(s.repoUrl);
      if (!gh) continue;
      const k = `${gh.owner.toLowerCase()}/${gh.repo.toLowerCase()}`;
      let e = repoMap.get(k);
      if (!e) {
        e = { owner: gh.owner, repo: gh.repo, ids: new Set() };
        repoMap.set(k, e);
      }
      e.ids.add(s.id);
      if (repoMap.size >= 120) break;
    }
    for (const { owner, repo, ids } of repoMap.values()) {
      void fetchGithubStarsQueued(owner, repo).then((r) => {
        if (r === "missing") {
          ids.forEach((id) => onStarsResolved(id, "missing"));
        } else if (typeof r === "number") {
          ids.forEach((id) => onStarsResolved(id, r));
        }
      });
    }
  }, [sort, catFiltered, onStarsResolved]);

  const categoryRows: CategoryRow[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of baseList) {
      counts.set(s.primaryCategory, (counts.get(s.primaryCategory) ?? 0) + 1);
    }
    const rows: CategoryRow[] = [
      { slug: "all", label: "All", count: baseList.length },
    ];
    for (const c of UI_CATEGORIES) {
      rows.push({
        slug: c.slug,
        label: c.label,
        count: counts.get(c.slug) ?? 0,
      });
    }
    return rows;
  }, [baseList]);

  useEffect(() => {
    setVisible(BATCH);
  }, [qDebounced, category, sort]);

  const visibleList = useMemo(
    () => filtered.slice(0, visible),
    [filtered, visible],
  );

  const modalServer = useMemo(() => {
    if (!modalSlug) return null;
    const full = catalog ?? initialTop;
    return full.find((s) => s.slug === modalSlug) ?? null;
  }, [modalSlug, catalog, initialTop]);

  useEffect(() => {
    if (!modalSlug || !catalog) return;
    if (!catalog.find((s) => s.slug === modalSlug)) {
      writeUrlState({ server: null });
      setModalSlug(null);
    }
  }, [modalSlug, catalog]);

  const openModal = useCallback((slug: string) => {
    pushServerUrl(slug);
    setModalSlug(slug);
    track("modal_open", { slug });
  }, []);

  const closeModal = useCallback(() => {
    if (window.history.state?.mcpModal) {
      window.history.back();
    } else {
      writeUrlState({ server: null });
      setModalSlug(null);
    }
  }, []);

  const resetFilters = useCallback(() => {
    setQInput("");
    setQDebounced("");
    setCategory("all");
    setSort("popular");
    writeUrlState({ q: "", category: "all", sort: "popular" });
  }, []);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-20 pt-6 sm:px-6 lg:px-8">
      <header className="mb-10">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="max-w-2xl text-center sm:min-w-0 sm:flex-1 sm:text-left">
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              MCP Servers Directory
            </h1>
            <p className="mx-auto mt-3 text-lg text-ink-muted sm:mx-0">
              Discover, compare, and install MCP servers for coding, automation,
              data, and more.
            </p>
          </div>
          <GitHubRepoStarButton />
        </div>
      </header>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="relative max-w-xl flex-1">
          <label htmlFor="mcp-search" className="sr-only">
            Search MCP servers
          </label>
          <input
            id="mcp-search"
            ref={searchRef}
            type="search"
            autoComplete="off"
            placeholder="Search by name, repo, or topic… (press / to focus)"
            className="w-full rounded-xl border border-border bg-surface py-3 pl-4 pr-24 text-ink shadow-sm placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
          />
          {qInput && (
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-sm text-ink-muted hover:bg-surface-muted hover:text-ink"
              onClick={() => {
                setQInput("");
                setQDebounced("");
              }}
              aria-label="Clear search"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="mcp-sort" className="sr-only">
            Sort results
          </label>
          <select
            id="mcp-sort"
            value={sort}
            onChange={(e) => {
              const v = e.target.value as SortMode;
              setSort(v);
              track("sort_change", { sort: v });
            }}
            className="rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          >
            <option value="popular">Popular</option>
            <option value="trending">Trending</option>
            <option value="updated">Recently Updated</option>
            <option value="newest">Newest Added</option>
            <option value="stars">GitHub Stars</option>
            <option value="verified">Verified First</option>
            <option value="az">A–Z</option>
            <option value="za">Z–A</option>
          </select>
          <ThemeToggle />
        </div>
      </div>

      <p className="mb-3 text-xs text-ink-muted">
        Default order uses a{" "}
        <strong className="font-medium text-ink">
          composite popularity score
        </strong>{" "}
        (not an objective ranking of every MCP server worldwide).
      </p>

      <div className="mb-6">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Category"
        >
          {categoryRows.map((c) => (
            <button
              key={c.slug}
              type="button"
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                category === c.slug
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border bg-surface-muted text-ink hover:border-accent/50"
              }`}
              onClick={() => {
                setCategory(c.slug);
                track("category_select", { category: c.slug });
              }}
            >
              {c.slug === "all" ? "All" : c.label.split("&")[0].trim()}
              <span className="ml-1.5 tabular-nums opacity-80">
                ({c.count})
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <p className="text-sm text-ink-muted">
          <span className="font-semibold text-ink">{filtered.length}</span>{" "}
          result{filtered.length === 1 ? "" : "s"}
          {qDebounced && <span> for &quot;{qDebounced}&quot;</span>}
          {category !== "all" && <span> in {categoryLabel(category)}</span>}
        </p>
        <button
          type="button"
          onClick={resetFilters}
          className="text-sm font-medium text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
        >
          Reset filters
        </button>
      </div>

      {loadError && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          {loadError}
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface-muted px-6 py-16 text-center">
          <p className="text-lg font-medium text-ink">No servers match</p>
          <p className="mt-2 text-sm text-ink-muted">
            Try clearing the search or choosing a different category.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {UI_CATEGORIES.slice(0, 5).map((c) => (
              <button
                key={c.slug}
                type="button"
                className="rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-accent"
                onClick={() => setCategory(c.slug)}
              >
                {c.shortLabel}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleList.map((s) => (
              <ServerTile
                key={s.id}
                server={s}
                onOpen={openModal}
                onStarsResolved={onStarsResolved}
                listSort={sort}
              />
            ))}
          </div>
          {visible < filtered.length && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                className="rounded-xl border border-border bg-surface px-8 py-3 text-sm font-semibold text-ink shadow-sm hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                onClick={() => setVisible((v) => v + BATCH)}
              >
                Load more ({filtered.length - visible} remaining)
              </button>
            </div>
          )}
        </>
      )}

      {modalSlug && !modalServer && catalog === null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="status"
          aria-live="polite"
        >
          <div className="rounded-xl border border-border bg-surface px-6 py-4 text-ink shadow-lg">
            Loading server details…
          </div>
        </div>
      )}

      {modalServer && (
        <ServerModal
          server={modalServer}
          onClose={closeModal}
          onStarsResolved={onStarsResolved}
        />
      )}
    </div>
  );
}
