import type { InstallMethod, McpServer } from "./schema";

export type ConfigVariant = "generic" | "cursor" | "claude" | "cli";

function safeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "mcp-server";
}

function primaryInstall(m: InstallMethod | undefined): InstallMethod | null {
  return m ?? null;
}

/** Generic MCP JSON (stdio npm). */
export function renderGenericMcpJson(server: McpServer): string {
  const key = safeKey(server.title);
  const method = primaryInstall(server.installMethods[0]);
  if (!method) {
    return JSON.stringify(
      {
        mcpServers: {
          [key]: {
            command: "npx",
            args: ["-y", "package-from-readme"],
            env: {},
          },
        },
      },
      null,
      2
    );
  }
  if (method.kind === "npm") {
    const args = method.args ?? ["-y", method.packageName];
    const env: Record<string, string> = {};
    for (const e of server.envVars) {
      env[e.name] = e.required ? `YOUR_${e.name}` : "";
    }
    return JSON.stringify(
      {
        mcpServers: {
          [key]: {
            command: method.command ?? "npx",
            args,
            ...(Object.keys(env).length ? { env } : {}),
          },
        },
      },
      null,
      2
    );
  }
  if (method.kind === "python") {
    const cmd = method.tool === "pipx" ? "pipx" : method.tool === "uvx" ? "uvx" : "python";
    const args =
      method.tool === "pipx"
        ? ["run", method.packageName]
        : method.tool === "uvx"
          ? [method.packageName]
          : ["-m", method.packageName];
    return JSON.stringify(
      {
        mcpServers: {
          [key]: { command: cmd, args },
        },
      },
      null,
      2
    );
  }
  if (method.kind === "docker") {
    return JSON.stringify(
      {
        mcpServers: {
          [key]: {
            command: "docker",
            args: ["run", "--rm", "-i", method.image, ...(method.args ?? [])],
          },
        },
      },
      null,
      2
    );
  }
  if (method.kind === "remote") {
    const headers: Record<string, string> = {};
    for (const e of server.envVars) {
      if (/token|key|auth|bearer/i.test(e.name)) {
        headers.Authorization = "Bearer YOUR_TOKEN";
        break;
      }
    }
    return JSON.stringify(
      {
        mcpServers: {
          [key]: {
            url: method.url,
            ...(method.transport === "sse"
              ? { transport: { type: "sse" as const } }
              : {}),
            ...(Object.keys(headers).length ? { headers } : {}),
          },
        },
      },
      null,
      2
    );
  }
  return JSON.stringify(
    {
      mcpServers: {
        [key]: {
          command: method.command,
          args: method.args,
        },
      },
    },
    null,
    2
  );
}

/** Cursor `mcp.json` style (same shape as generic for local stdio). */
export function renderCursorConfig(server: McpServer): string {
  return renderGenericMcpJson(server);
}

/** Claude Desktop config path uses same JSON shape under `mcpServers`. */
export function renderClaudeDesktopConfig(server: McpServer): string {
  return renderGenericMcpJson(server);
}

export function renderCliSnippet(server: McpServer): string {
  const method = primaryInstall(server.installMethods[0]);
  if (method?.kind === "npm") {
    const pkg = method.packageName;
    return `# Example CLI (verify package name in the repository README)\nnpx -y ${pkg}`;
  }
  if (method?.kind === "python") {
    return `${method.tool} ${method.packageName}`;
  }
  if (method?.kind === "docker") {
    return `docker run --rm -i ${method.image}`;
  }
  if (method?.kind === "remote") {
    return `# Remote endpoint\n# ${method.url}`;
  }
  if (method?.kind === "command") {
    return `${method.command} ${method.args.join(" ")}`;
  }
  return server.repoUrl
    ? `git clone ${server.repoUrl}\n# Then follow the project README to install and run the MCP server.`
    : "# See repository documentation for install steps.";
}

export function configLabel(v: ConfigVariant): string {
  switch (v) {
    case "generic":
      return "MCP JSON";
    case "cursor":
      return "Cursor";
    case "claude":
      return "Claude Desktop";
    case "cli":
      return "Command line";
  }
}
