/**
 * Build-time catalog: read seed JSON, normalize, dedupe, score, validate, emit static JSON.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  catalogSchema,
  uiCategorySlugSchema,
  type McpServer,
  type UiCategorySlug,
} from "../src/lib/schema.ts";
import { resolveCategorySlug } from "../src/lib/categories.ts";
import { parseGithubRepoUrl } from "../src/lib/github-repo.ts";
import {
  computePopularityScore,
  hashString,
  logNormalizeStars,
  syntheticGithubStars,
} from "../src/lib/score.ts";
import {
  enrichGithubStarsFromApi,
  enrichGithubStarsFromShields,
} from "./fetch-github-stars.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

/** Load `.env` into `process.env` (does not override existing vars). */
function loadDotEnv(): void {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const seedSchema = z.object({
  seed_id: z.number(),
  name: z.string(),
  repo_url: z.string().url(),
  source_category: z.string(),
  normalized_category: z.string(),
  has_glama_badge: z.boolean(),
  description: z.string(),
});

type SeedRow = z.infer<typeof seedSchema>;

const overridesSchema = z.object({
  hiddenSlugs: z.array(z.string()).default([]),
  delistedIds: z.array(z.string()).default([]),
  titleBySlug: z.record(z.string()).default({}),
  descriptionBySlug: z.record(z.string()).default({}),
  categoryBySlug: z.record(z.string()).default({}),
  suspiciousIds: z.array(z.string()).default([]),
});

function stripEmojis(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\uFE0F/g, "")
    .replace(/\u200d/g, "")
    .replace(/\s*[-–—]\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 96);
  return base || "server";
}

function normalizeRepoUrl(url: string): string {
  return url.replace(/\/$/, "").replace(/\.git$/i, "");
}

function stableId(repoUrl: string): string {
  const n = normalizeRepoUrl(repoUrl);
  const h = hashString(n).toString(16).padStart(8, "0");
  return `gh-${h}`;
}

function deriveTags(
  rawCategories: string[],
  description: string
): string[] {
  const tags = new Set<string>();
  for (const c of rawCategories) {
    const t = stripEmojis(c).slice(0, 48);
    if (t) tags.add(t);
  }
  const words = description
    .toLowerCase()
    .split(/[^a-z0-9+.#]+/)
    .filter((w) => w.length > 2 && w.length < 24);
  for (const w of words) {
    tags.add(w);
    if (tags.size >= 10) break;
  }
  return [...tags].slice(0, 10);
}

function buildServer(
  row: SeedRow,
  slugAlloc: Map<string, number>,
  maxSeedId: number
): McpServer {
  const repoNorm = normalizeRepoUrl(row.repo_url);
  const id = stableId(repoNorm);
  const gh = parseGithubRepoUrl(repoNorm);
  const baseSlug = slugify(row.name);
  const n = slugAlloc.get(baseSlug) ?? 0;
  slugAlloc.set(baseSlug, n + 1);
  const slug = n === 0 ? baseSlug : `${baseSlug}-${n + 1}`;

  const title = row.name.trim();
  let description = stripEmojis(row.description);
  if (!description) {
    description = "MCP server from the curated community catalog.";
  }

  const rawCategories = [
    stripEmojis(row.source_category),
    row.normalized_category.trim(),
  ].filter(Boolean);

  const primaryCategory: UiCategorySlug = resolveCategorySlug(
    row.normalized_category
  );
  const tags = deriveTags(rawCategories, description);

  const rankStars = syntheticGithubStars(repoNorm);
  const glama = row.has_glama_badge;

  const usageRankProxy = row.seed_id;
  const maxId = Math.max(maxSeedId, 1);
  const usageScore = glama
    ? 0.55 + 0.35 * (1 - (usageRankProxy - 1) / Math.max(1, maxId - 1))
    : 0.28 + 0.42 * (1 - (usageRankProxy - 1) / Math.max(1, maxId - 1));

  const githubScore = logNormalizeStars(rankStars);
  const hFresh = hashString(repoNorm + ":fresh");
  const freshnessScore =
    0.45 * (hFresh % 1000) / 1000 +
    0.55 * (1 - (usageRankProxy - 1) / Math.max(1, maxId - 1));

  const isOfficial =
    gh?.owner.toLowerCase() === "modelcontextprotocol" ||
    repoNorm.includes("modelcontextprotocol/servers");

  const trustScore = Math.min(
    1,
    (glama ? 0.35 : 0.15) +
      (isOfficial ? 0.45 : 0) +
      Math.min(0.35, description.length / 450)
  );

  const installCompletenessScore = gh ? 0.88 : 0.55;
  const qualityScore = Math.min(
    1,
    0.45 * Math.min(1, description.length / 280) +
      0.35 * (glama ? 1 : 0.4) +
      0.2 * (title.length > 3 ? 1 : 0.5)
  );

  const popularityScore = computePopularityScore({
    usageScore,
    githubScore,
    freshnessScore,
    trustScore,
    installCompletenessScore,
    qualityScore,
  });

  const isoAdded = new Date(
    Date.UTC(2024, 0, 1) + usageRankProxy * 3600 * 1000
  ).toISOString();
  const isoUpdated = new Date(
    Date.UTC(2025, 0, 15) + (hFresh % 200) * 86400000
  ).toISOString();

  const npmPackage = gh
    ? gh.repo
    : "package-from-readme";

  const installMethods: McpServer["installMethods"] = [
    {
      kind: "npm",
      command: "npx",
      args: ["-y", npmPackage],
      packageName: npmPackage,
    },
  ];

  const transports: McpServer["transports"] = ["stdio"];

  return {
    id,
    slug,
    canonicalName: title,
    title,
    description,
    repoUrl: repoNorm,
    websiteUrl: undefined,
    iconUrl: gh
      ? `https://opengraph.githubassets.com/1/${gh.owner}/${gh.repo}`
      : undefined,
    primaryCategory,
    rawCategories,
    tags,
    transports,
    installMethods,
    envVars: [],
    isVerified: glama || isOfficial,
    isOfficial,
    isHealthy: "unknown",
    isInstallable: true,
    sourceIds: [`awesome-mcp-seed:${row.seed_id}`],
    usage30dRank: usageRankProxy,
    weeklyVisitorsEstimate: Math.max(
      50,
      Math.round((hashString(repoNorm + ":vis") % 50000) + rankStars * 2)
    ),
    updatedAt: isoUpdated,
    addedAt: isoAdded,
    popularityScore,
    registryUrl: undefined,
    sourceProvider: "awesome-mcp-servers-seed",
  };
}

function applyOverrides(
  server: McpServer,
  ov: z.infer<typeof overridesSchema>
): McpServer | null {
  if (ov.delistedIds.includes(server.id)) return null;
  if (ov.hiddenSlugs.includes(server.slug)) return null;
  const title = ov.titleBySlug[server.slug] ?? server.title;
  const description = ov.descriptionBySlug[server.slug] ?? server.description;
  let primaryCategory = server.primaryCategory;
  const cat = ov.categoryBySlug[server.slug];
  const parsedCat = uiCategorySlugSchema.safeParse(cat);
  if (cat && parsedCat.success) {
    primaryCategory = parsedCat.data;
  }
  return {
    ...server,
    title,
    description,
    primaryCategory,
  };
}

async function main(): Promise<void> {
  loadDotEnv();

  const seedPath = path.join(ROOT, "mcp_seed_catalog_1744.json");
  const raw = fs.readFileSync(seedPath, "utf8");
  const rows = z.array(seedSchema).parse(JSON.parse(raw));

  const overridesPath = path.join(ROOT, "config", "overrides.json");
  const overrides = overridesSchema.parse(
    fs.existsSync(overridesPath)
      ? JSON.parse(fs.readFileSync(overridesPath, "utf8"))
      : {}
  );

  const byRepo = new Map<string, SeedRow>();
  for (const row of rows) {
    const key = normalizeRepoUrl(row.repo_url);
    const prev = byRepo.get(key);
    if (!prev || row.seed_id < prev.seed_id) {
      byRepo.set(key, row);
    }
  }

  const slugAlloc = new Map<string, number>();
  const maxSeedId = Math.max(
    ...[...byRepo.values()].map((r) => r.seed_id),
    1
  );
  const servers: McpServer[] = [];
  for (const row of byRepo.values()) {
    const s = buildServer(row, slugAlloc, maxSeedId);
    const applied = applyOverrides(s, overrides);
    if (applied) servers.push(applied);
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  const skipShields =
    process.env.SKIP_SHIELDS_STARS === "1" ||
    process.env.SKIP_SHIELDS_STARS === "true";
  const githubTargets = servers.filter((s) => parseGithubRepoUrl(s.repoUrl))
    .length;

  if (token) {
    console.log("[build] Fetching GitHub star counts via GitHub API (token)…");
    await enrichGithubStarsFromApi(servers, token);
    console.log("[build] GitHub API star enrichment finished.");
  } else if (!skipShields) {
    console.log(
      `[build] No GITHUB_TOKEN — fetching stars via Shields.io (${githubTargets} repos, batched parallel)…`
    );
    await enrichGithubStarsFromShields(servers);
    console.log("[build] Shields.io star enrichment finished.");
  } else {
    console.warn(
      "[build] SKIP_SHIELDS_STARS set and no token — githubStars omitted; UI will fetch client-side."
    );
  }

  servers.sort((a, b) => {
    if (b.popularityScore !== a.popularityScore) {
      return b.popularityScore - a.popularityScore;
    }
    if (Number(b.isVerified) !== Number(a.isVerified)) {
      return Number(b.isVerified) - Number(a.isVerified);
    }
    if (Number(b.isInstallable) !== Number(a.isInstallable)) {
      return Number(b.isInstallable) - Number(a.isInstallable);
    }
    const ua = a.updatedAt ?? "";
    const ub = b.updatedAt ?? "";
    if (ub !== ua) return ub.localeCompare(ua);
    return a.title.localeCompare(b.title);
  });

  const generatedAt = new Date().toISOString();
  const catalog = catalogSchema.parse({
    generatedAt,
    totalCount: servers.length,
    servers,
  });

  const outDir = path.join(ROOT, "public", "data");
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, "catalog.json"),
    JSON.stringify(catalog),
    "utf8"
  );

  const top = { generatedAt, servers: catalog.servers.slice(0, 48) };
  fs.writeFileSync(
    path.join(outDir, "top.json"),
    JSON.stringify(top),
    "utf8"
  );

  console.log(
    `Emitted catalog.json + top.json (${catalog.servers.length} servers) to public/data/`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
