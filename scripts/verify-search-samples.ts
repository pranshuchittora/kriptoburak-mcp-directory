/**
 * Quick regression checks for directory search (run after changing filters.ts).
 * Usage: npx tsx scripts/verify-search-samples.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createFuseIndex, searchServers } from "../src/lib/filters.ts";
import type { McpServer } from "../src/lib/schema.ts";

function loadServers(): McpServer[] {
  const p = path.join(process.cwd(), "public/data/catalog.json");
  const raw = fs.readFileSync(p, "utf-8");
  return JSON.parse(raw).servers as McpServer[];
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function main(): void {
  const servers = loadServers();
  const fuse = createFuseIndex(servers);

  const datadog = searchServers("datadog", servers, fuse);
  assert(datadog.length <= 8, `expected few datadog hits, got ${datadog.length}`);
  assert(
    datadog.some((s) => s.canonicalName.includes("traceloop/opentelemetry")),
    "datadog query should include traceloop/opentelemetry-mcp-server"
  );
  assert(
    !datadog.some((s) => s.canonicalName === "Cifero74/mcp-apple-music"),
    "datadog query should not include unrelated Apple Music MCP"
  );

  const empty = searchServers("", servers, fuse);
  assert(empty.length === servers.length, "empty query should return full list");

  const two = searchServers("go", servers, fuse);
  assert(two.length < servers.length, "2-char substring search should filter");

  console.log("verify-search-samples: OK");
}

main();
