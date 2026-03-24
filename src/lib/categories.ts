import type { UiCategorySlug } from "./schema";

export type CategoryDef = {
  slug: UiCategorySlug;
  label: string;
  shortLabel: string;
};

export const UI_CATEGORIES: CategoryDef[] = [
  { slug: "developer-coding", label: "Developer & Coding", shortLabel: "Dev" },
  {
    slug: "data-search-knowledge",
    label: "Data, Search & Knowledge",
    shortLabel: "Data",
  },
  {
    slug: "automation-productivity",
    label: "Automation & Productivity",
    shortLabel: "Auto",
  },
  {
    slug: "cloud-infra-ops",
    label: "Cloud, Infra & Ops",
    shortLabel: "Infra",
  },
  {
    slug: "business-commercial",
    label: "Business & Commercial",
    shortLabel: "Biz",
  },
  {
    slug: "design-media-content",
    label: "Design, Media & Content",
    shortLabel: "Media",
  },
  {
    slug: "aggregator-multi-tool",
    label: "Aggregator & Multi-tool",
    shortLabel: "Meta",
  },
  {
    slug: "vertical-specialized",
    label: "Vertical / Specialized",
    shortLabel: "Vertical",
  },
  {
    slug: "general-utilities",
    label: "General Utilities",
    shortLabel: "General",
  },
];

/** Maps seed `normalized_category` strings to UI slug */
export const NORMALIZED_TO_SLUG: Record<string, UiCategorySlug> = {
  "Developer & Coding": "developer-coding",
  "Data, Search & Knowledge": "data-search-knowledge",
  "Automation & Productivity": "automation-productivity",
  "Cloud, Infra & Ops": "cloud-infra-ops",
  "Business & Commercial": "business-commercial",
  "Design, Media & Content": "design-media-content",
  "Aggregator & Multi-tool": "aggregator-multi-tool",
  "Vertical / Specialized": "vertical-specialized",
  "General Utilities": "general-utilities",
};

export function resolveCategorySlug(
  normalized: string | undefined
): UiCategorySlug {
  if (!normalized) return "general-utilities";
  const s = NORMALIZED_TO_SLUG[normalized.trim()];
  return s ?? "general-utilities";
}

export function categoryLabel(slug: UiCategorySlug): string {
  return UI_CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}
