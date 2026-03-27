/**
 * Build-time catalog: read `data/catalog-source.json`, apply overrides,
 * optional GitHub star enrichment, validate, emit `public/data/catalog.json` + `top.json`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  catalogSchema,
  uiCategorySlugSchema,
  type InstallMethod,
  type McpServer,
} from "../src/lib/schema.ts";
import { parseGithubRepoUrl } from "../src/lib/github-repo.ts";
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

const overridesSchema = z.object({
  hiddenSlugs: z.array(z.string()).default([]),
  delistedIds: z.array(z.string()).default([]),
  titleBySlug: z.record(z.string()).default({}),
  descriptionBySlug: z.record(z.string()).default({}),
  categoryBySlug: z.record(z.string()).default({}),
  suspiciousIds: z.array(z.string()).default([]),
});

function pickUrlFromLooseRemote(x: Record<string, unknown>): string | null {
  const args = x.args;
  if (
    Array.isArray(args) &&
    typeof args[0] === "string" &&
    /^https?:\/\//i.test(args[0])
  ) {
    return args[0];
  }
  const pn = x.packageName;
  if (typeof pn === "string" && /^https?:\/\//i.test(pn)) return pn;
  return null;
}

function inferRemoteTransport(url: string): "sse" | "streamable-http" {
  const u = url.toLowerCase();
  if (u.includes("/sse")) return "sse";
  return "streamable-http";
}

/** Map augmented / external catalog shapes onto `InstallMethod`. */
function normalizeInstallMethod(m: unknown): InstallMethod {
  if (!m || typeof m !== "object" || !("kind" in m)) {
    return {
      kind: "npm",
      packageName: "package-from-readme",
      command: "npx",
      args: ["-y", "package-from-readme"],
    };
  }
  const x = m as Record<string, unknown>;
  const kind = x.kind;

  if (kind === "uvx") {
    const args = Array.isArray(x.args)
      ? x.args.filter((a): a is string => typeof a === "string")
      : [];
    if (args.length >= 2) {
      return { kind: "command", command: "uvx", args };
    }
    const pkg =
      args[0] ||
      (typeof x.packageName === "string"
        ? x.packageName
        : "package-from-readme");
    return { kind: "python", packageName: pkg, tool: "uvx" };
  }

  if (kind === "remote") {
    const urlField = x.url;
    if (typeof urlField === "string" && /^https?:\/\//i.test(urlField)) {
      const tr = x.transport;
      if (tr === "sse" || tr === "streamable-http") {
        return { kind: "remote", url: urlField, transport: tr };
      }
      return {
        kind: "remote",
        url: urlField,
        transport: inferRemoteTransport(urlField),
      };
    }
    const url = pickUrlFromLooseRemote(x);
    if (url) {
      return {
        kind: "remote",
        url,
        transport: inferRemoteTransport(url),
      };
    }
  }

  return m as InstallMethod;
}

function stripNullFields<T extends Record<string, unknown>>(obj: T): T {
  const out = { ...obj };
  for (const k of Object.keys(out)) {
    if (out[k] === null) delete out[k];
  }
  return out;
}

function normalizeRawServer(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const s = stripNullFields(raw);
  if (
    typeof s.popularityScore !== "number" ||
    Number.isNaN(s.popularityScore)
  ) {
    s.popularityScore = 0;
  }
  const ims = s.installMethods;
  if (Array.isArray(ims)) {
    s.installMethods = ims.map(normalizeInstallMethod);
  }
  return s;
}

function normalizeCatalogJsonLoose(parsed: unknown): unknown {
  if (!parsed || typeof parsed !== "object") return parsed;
  const c = parsed as Record<string, unknown>;
  const servers = c.servers;
  if (!Array.isArray(servers)) return parsed;
  return {
    ...c,
    servers: servers.map((row) =>
      row && typeof row === "object"
        ? normalizeRawServer(row as Record<string, unknown>)
        : row,
    ),
  };
}

function applyOverrides(
  server: McpServer,
  ov: z.infer<typeof overridesSchema>,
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

  const sourcePath = path.join(ROOT, "data", "catalog-source.json");
  if (!fs.existsSync(sourcePath)) {
    console.error(
      `[build] Missing ${sourcePath}. Add or restore the catalog source JSON.`,
    );
    process.exit(1);
  }

  const raw = fs.readFileSync(sourcePath, "utf8");
  const parsed = catalogSchema.parse(
    normalizeCatalogJsonLoose(JSON.parse(raw)),
  );

  const overridesPath = path.join(ROOT, "config", "overrides.json");
  const overrides = overridesSchema.parse(
    fs.existsSync(overridesPath)
      ? JSON.parse(fs.readFileSync(overridesPath, "utf8"))
      : {},
  );

  const servers: McpServer[] = [];
  for (const s of parsed.servers) {
    const applied = applyOverrides(s, overrides);
    if (applied) servers.push(applied);
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  const skipShields =
    process.env.SKIP_SHIELDS_STARS === "1" ||
    process.env.SKIP_SHIELDS_STARS === "true";
  const githubTargets = servers.filter((s) =>
    parseGithubRepoUrl(s.repoUrl),
  ).length;

  if (token) {
    console.log("[build] Fetching GitHub star counts via GitHub API (token)…");
    await enrichGithubStarsFromApi(servers, token);
    console.log("[build] GitHub API star enrichment finished.");
  } else if (!skipShields) {
    console.log(
      `[build] No GITHUB_TOKEN — fetching stars via Shields.io (${githubTargets} repos, batched parallel)…`,
    );
    await enrichGithubStarsFromShields(servers);
    console.log("[build] Shields.io star enrichment finished.");
  } else {
    console.warn(
      "[build] SKIP_SHIELDS_STARS set and no token — githubStars left as in source (if any); UI may fetch client-side.",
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
    "utf8",
  );

  const top = { generatedAt, servers: catalog.servers.slice(0, 48) };
  fs.writeFileSync(path.join(outDir, "top.json"), JSON.stringify(top), "utf8");

  console.log(
    `Emitted catalog.json + top.json (${catalog.servers.length} servers) to public/data/`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
