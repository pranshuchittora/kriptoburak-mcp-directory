import { SITE_BRAND, SITE_GITHUB_REPO_URL } from "@/lib/site-meta";
import type { McpServer } from "@/lib/schema";

const DESC_MAX = 158;

export function truncateMetaDescription(text: string, max = DESC_MAX): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > 40 ? cut.slice(0, lastSpace) : cut;
  return `${base}…`;
}

export function serverPageTitle(server: McpServer): string {
  return `${server.title} — MCP server | ${SITE_BRAND}`;
}

export function serverMetaDescription(server: McpServer): string {
  const cat =
    server.tags.length > 0
      ? ` Tags: ${server.tags.slice(0, 8).join(", ")}.`
      : "";
  return truncateMetaDescription(`${server.description}${cat}`);
}

export function serverKeywords(server: McpServer): string {
  const parts = [
    "MCP",
    "Model Context Protocol",
    server.title,
    server.canonicalName,
    ...server.tags.slice(0, 20),
  ];
  return [...new Set(parts.map((p) => p.trim()).filter(Boolean))].join(", ");
}

function siteId(origin: string): string {
  return `${origin.replace(/\/$/, "")}/#website`;
}

function publisherId(origin: string): string {
  return `${origin.replace(/\/$/, "")}/#publisher`;
}

export function buildServerJsonLd(opts: {
  siteOrigin: string;
  pageUrl: string;
  title: string;
  description: string;
  server: McpServer;
}): Record<string, unknown> {
  const origin = opts.siteOrigin.replace(/\/$/, "");
  const canonical = opts.pageUrl.replace(/\/$/, "") || opts.pageUrl;
  const pageUrl = canonical;

  const software: Record<string, unknown> = {
    "@type": "SoftwareApplication",
    "@id": `${pageUrl}#software`,
    name: opts.server.title,
    description: opts.server.description,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Cross-platform",
    url: pageUrl,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  if (opts.server.repoUrl) {
    software.codeRepository = opts.server.repoUrl;
  }
  const sameAs: string[] = [];
  if (opts.server.websiteUrl) sameAs.push(opts.server.websiteUrl);
  if (opts.server.registryUrl) sameAs.push(opts.server.registryUrl);
  if (sameAs.length) software.sameAs = sameAs;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": siteId(origin),
        name: SITE_BRAND,
        url: `${origin}/`,
        publisher: { "@id": publisherId(origin) },
        sameAs: [SITE_GITHUB_REPO_URL],
      },
      {
        "@type": "Organization",
        "@id": publisherId(origin),
        name: "khasky",
        url: "https://github.com/khasky",
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: opts.title,
        description: opts.description,
        isPartOf: { "@id": siteId(origin) },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        mainEntity: { "@id": `${pageUrl}#software` },
      },
      software,
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: SITE_BRAND,
            item: `${origin}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: opts.server.title,
            item: pageUrl,
          },
        ],
      },
    ],
  };
}

export function buildHomeJsonLd(opts: {
  siteOrigin: string;
  pageUrl: string;
  description: string;
}): Record<string, unknown> {
  const origin = opts.siteOrigin.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": siteId(origin),
        name: SITE_BRAND,
        description: opts.description,
        url: opts.pageUrl,
        sameAs: [SITE_GITHUB_REPO_URL],
        publisher: { "@id": publisherId(origin) },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${origin}/?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        "@id": publisherId(origin),
        name: "khasky",
        url: "https://github.com/khasky",
      },
      {
        "@type": "WebPage",
        "@id": `${opts.pageUrl}#webpage`,
        url: opts.pageUrl,
        name: SITE_BRAND,
        description: opts.description,
        isPartOf: { "@id": siteId(origin) },
      },
    ],
  };
}
