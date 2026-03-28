import type { McpServer } from "./schema";
import { getCursorInstallMcpConfigPayload } from "./install-renderers";

/** Browser bridge page (locale path). Plain `/install-mcp` returns 404 as of 2026. */
const HTTPS_INSTALL = "https://cursor.com/en/install-mcp";
const CURSOR_DEEPLINK = "cursor://anysphere.cursor-deeplink/mcp/install";

function utf8JsonToBase64(json: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(json, "utf-8").toString("base64");
  }
  return btoa(
    encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    ),
  );
}

/**
 * Builds a Cursor MCP install URL. Use `https` for the EN bridge page that
 * redirects into the app; use `cursor` for the raw protocol link.
 */
export function buildCursorInstallMcpUrl(
  server: McpServer,
  kind: "https" | "cursor",
): string {
  const { name, config } = getCursorInstallMcpConfigPayload(server);
  const json = JSON.stringify(config);
  const configB64 = utf8JsonToBase64(json);
  const query = new URLSearchParams({ name, config: configB64 }).toString();
  return kind === "https"
    ? `${HTTPS_INSTALL}?${query}`
    : `${CURSOR_DEEPLINK}?${query}`;
}
