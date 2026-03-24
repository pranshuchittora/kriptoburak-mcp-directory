import fs from "node:fs";
import path from "node:path";
import { catalogSchema, type McpServer } from "@/lib/schema";

/** Read and validate `public/data/catalog.json` at build time. */
export function loadCatalogServersSync(): McpServer[] {
  const catalogPath = path.join(process.cwd(), "public/data/catalog.json");
  const raw = fs.readFileSync(catalogPath, "utf-8");
  const parsed = catalogSchema.parse(JSON.parse(raw));
  return parsed.servers;
}
