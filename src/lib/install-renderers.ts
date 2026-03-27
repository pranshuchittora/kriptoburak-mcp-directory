import type { InstallMethod, McpServer } from "./schema";

export type ConfigVariant =
  | "cursor"
  | "windsurf"
  | "vscode"
  | "claude"
  | "qcli"
  | "cli";

function safeKey(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "mcp-server"
  );
}

function primaryInstall(m: InstallMethod | undefined): InstallMethod | null {
  return m ?? null;
}

/** Inner map: one entry per server name → MCP server config. */
function buildMcpServerEntries(server: McpServer): Record<string, unknown> {
  const key = safeKey(server.title);
  const method = primaryInstall(server.installMethods[0]);
  if (!method) {
    return {
      [key]: {
        command: "npx",
        args: ["-y", "package-from-readme"],
        env: {},
      },
    };
  }
  if (method.kind === "npm") {
    const args = method.args ?? ["-y", method.packageName];
    const env: Record<string, string> = {};
    for (const e of server.envVars) {
      env[e.name] = e.required ? `YOUR_${e.name}` : "";
    }
    return {
      [key]: {
        command: method.command ?? "npx",
        args,
        ...(Object.keys(env).length ? { env } : {}),
      },
    };
  }
  if (method.kind === "python") {
    const cmd =
      method.tool === "pipx"
        ? "pipx"
        : method.tool === "uvx"
          ? "uvx"
          : "python";
    const args =
      method.tool === "pipx"
        ? ["run", method.packageName]
        : method.tool === "uvx"
          ? [method.packageName]
          : ["-m", method.packageName];
    return {
      [key]: { command: cmd, args },
    };
  }
  if (method.kind === "docker") {
    return {
      [key]: {
        command: "docker",
        args: ["run", "--rm", "-i", method.image, ...(method.args ?? [])],
      },
    };
  }
  if (method.kind === "remote") {
    const headers: Record<string, string> = {};
    for (const e of server.envVars) {
      if (/token|key|auth|bearer/i.test(e.name)) {
        headers.Authorization = "Bearer YOUR_TOKEN";
        break;
      }
    }
    return {
      [key]: {
        url: method.url,
        ...(method.transport === "sse"
          ? { transport: { type: "sse" as const } }
          : {}),
        ...(Object.keys(headers).length ? { headers } : {}),
      },
    };
  }
  return {
    [key]: {
      command: method.command,
      args: method.args,
    },
  };
}

/** MCP JSON with top-level `mcpServers` (Cursor, Windsurf, Claude Desktop, Q CLI, …). */
export function renderGenericMcpJson(server: McpServer): string {
  return JSON.stringify({ mcpServers: buildMcpServerEntries(server) }, null, 2);
}

/** VS Code `.vscode/mcp.json` uses top-level `servers`. */
export function renderVsCodeConfig(server: McpServer): string {
  return JSON.stringify({ servers: buildMcpServerEntries(server) }, null, 2);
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
    case "cursor":
      return "Cursor";
    case "windsurf":
      return "Windsurf";
    case "vscode":
      return "VS Code";
    case "claude":
      return "Claude Desktop";
    case "qcli":
      return "Q CLI";
    case "cli":
      return "Command line";
  }
}
