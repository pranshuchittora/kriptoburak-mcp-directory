import { z } from "zod";

export const UI_CATEGORY_SLUGS = [
  "developer-coding",
  "data-search-knowledge",
  "automation-productivity",
  "cloud-infra-ops",
  "business-commercial",
  "design-media-content",
  "aggregator-multi-tool",
  "vertical-specialized",
  "general-utilities",
] as const;

export const uiCategorySlugSchema = z.enum(UI_CATEGORY_SLUGS);

export type UiCategorySlug = z.infer<typeof uiCategorySlugSchema>;

export const transportSchema = z.enum(["stdio", "streamable-http", "sse"]);

export const installMethodSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("npm"),
    packageName: z.string(),
    command: z.string().optional(),
    args: z.array(z.string()).optional(),
  }),
  z.object({
    kind: z.literal("python"),
    packageName: z.string(),
    tool: z.enum(["uvx", "pipx", "pip"]),
  }),
  z.object({
    kind: z.literal("docker"),
    image: z.string(),
    args: z.array(z.string()).optional(),
  }),
  z.object({
    kind: z.literal("remote"),
    url: z.string(),
    transport: z.literal("streamable-http").or(z.literal("sse")),
  }),
  z.object({
    kind: z.literal("command"),
    command: z.string(),
    args: z.array(z.string()),
    cwdHint: z.string().optional(),
  }),
]);

export const envVarSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  required: z.boolean().optional(),
});

export const mcpServerSchema = z.object({
  id: z.string(),
  slug: z.string(),
  canonicalName: z.string(),
  title: z.string(),
  description: z.string(),
  repoUrl: z.string().optional(),
  websiteUrl: z.string().optional(),
  iconUrl: z.string().optional(),
  primaryCategory: uiCategorySlugSchema,
  rawCategories: z.array(z.string()),
  tags: z.array(z.string()),
  transports: z.array(transportSchema),
  installMethods: z.array(installMethodSchema),
  envVars: z.array(envVarSchema),
  isVerified: z.boolean(),
  isOfficial: z.boolean(),
  isHealthy: z.enum(["healthy", "unknown", "broken"]).optional(),
  isInstallable: z.boolean(),
  sourceIds: z.array(z.string()),
  githubStars: z.number().optional(),
  githubForks: z.number().optional(),
  usage30dRank: z.number().optional(),
  weeklyVisitorsEstimate: z.number().optional(),
  updatedAt: z.string().optional(),
  addedAt: z.string().optional(),
  popularityScore: z.number(),
  registryUrl: z.string().optional(),
  sourceProvider: z.string().optional(),
});

export type McpServer = z.infer<typeof mcpServerSchema>;
export type InstallMethod = z.infer<typeof installMethodSchema>;

export const catalogSchema = z.object({
  generatedAt: z.string(),
  totalCount: z.number(),
  servers: z.array(mcpServerSchema),
});

export type CatalogFile = z.infer<typeof catalogSchema>;
