import type { SortMode } from "./filters";
import type { UiCategorySlug } from "./schema";

export type UrlState = {
  q: string;
  category: UiCategorySlug | "all";
  sort: SortMode;
  server: string | null;
};

const SORT_SET = new Set<SortMode>([
  "popular",
  "trending",
  "updated",
  "newest",
  "stars",
  "verified",
  "az",
  "za",
]);

export function parseSort(raw: string | null): SortMode {
  if (raw && SORT_SET.has(raw as SortMode)) return raw as SortMode;
  return "popular";
}

export function readUrlState(): UrlState {
  if (typeof window === "undefined") {
    return {
      q: "",
      category: "all",
      sort: "popular",
      server: null,
    };
  }
  const p = new URLSearchParams(window.location.search);
  const cat = p.get("category");
  const validCat =
    cat &&
    cat !== "all" &&
    [
      "developer-coding",
      "data-search-knowledge",
      "automation-productivity",
      "cloud-infra-ops",
      "business-commercial",
      "design-media-content",
      "aggregator-multi-tool",
      "vertical-specialized",
      "general-utilities",
    ].includes(cat)
      ? (cat as UiCategorySlug)
      : ("all" as const);

  return {
    q: p.get("q") ?? "",
    category: validCat,
    sort: parseSort(p.get("sort")),
    server: p.get("server"),
  };
}

function paramsFromState(merged: UrlState): URLSearchParams {
  const p = new URLSearchParams();
  if (merged.q.trim()) p.set("q", merged.q.trim());
  if (merged.category !== "all") p.set("category", merged.category);
  if (merged.sort !== "popular") p.set("sort", merged.sort);
  if (merged.server) p.set("server", merged.server);
  return p;
}

export function writeUrlState(next: Partial<UrlState>): void {
  if (typeof window === "undefined") return;
  const cur = readUrlState();
  const merged: UrlState = { ...cur, ...next };
  const qs = paramsFromState(merged).toString();
  const path = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", path);
}

/** Push history entry when opening a modal so Back closes it (spec 11.2). */
export function pushServerUrl(serverSlug: string): void {
  if (typeof window === "undefined") return;
  const cur = readUrlState();
  const merged: UrlState = { ...cur, server: serverSlug };
  const qs = paramsFromState(merged).toString();
  const path = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  window.history.pushState({ mcpModal: true }, "", path);
}

export function subscribeToPopState(cb: () => void): () => void {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
}
