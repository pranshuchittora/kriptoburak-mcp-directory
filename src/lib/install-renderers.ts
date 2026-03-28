import type { InstallMethod, McpServer } from "./schema";

export type ConfigVariant =
  | "cursor"
  | "vscode"
  | "claude"
  | "claudeCode"
  | "windsurf"
  | "cli";

/** https://docs.anthropic.com/en/docs/claude-code/mcp */
export const CLAUDE_CODE_MCP_DOCS =
  "https://docs.anthropic.com/en/docs/claude-code/mcp";

/** https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop */
export const CLAUDE_DESKTOP_MCP_HELP =
  "https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop";

function shellToken(s: string): string {
  if (/^[a-zA-Z0-9@./:_+-]+$/.test(s)) return s;
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function claudeCodeEnvFlags(server: McpServer): string {
  const flags = server.envVars
    .filter((e) => e.required)
    .map((e) => `--env ${e.name}=YOUR_${e.name}`);
  return flags.length ? `${flags.join(" ")} ` : "";
}

/**
 * Claude Code CLI (`claude mcp add`). Different product from Claude Desktop:
 * config lives in ~/.claude.json or project `.mcp.json`, not claude_desktop_config.json.
 */
export function renderClaudeCodeMcpAdd(server: McpServer): string {
  const key = safeKey(server.title);
  const method = primaryInstall(server.installMethods[0]);
  const envPre = claudeCodeEnvFlags(server);
  const docLine = `\n# ${CLAUDE_CODE_MCP_DOCS}`;

  if (!method) {
    return (
      `claude mcp add --transport stdio ${envPre}${key} -- npx -y package-from-readme` +
      `\n# Verify the package name in the repository README.${docLine}`
    );
  }

  if (method.kind === "remote") {
    const transport = method.transport === "sse" ? "sse" : "http";
    const urlTok = shellToken(method.url);
    const wantsBearer = server.envVars.some((e) =>
      /token|key|auth|bearer/i.test(e.name),
    );
    if (wantsBearer) {
      return (
        `claude mcp add --transport ${transport} --header "Authorization: Bearer YOUR_TOKEN" ${key} ${urlTok}` +
        docLine
      );
    }
    return `claude mcp add --transport ${transport} ${key} ${urlTok}${docLine}`;
  }

  if (method.kind === "npm") {
    const cmd = method.command ?? "npx";
    const args = method.args ?? ["-y", method.packageName];
    const tail = [cmd, ...args].map(shellToken).join(" ");
    const win = `\n# Native Windows (not WSL), if npx fails: claude mcp add --transport stdio ${envPre}${key} -- cmd /c ${tail}`;
    return (
      `claude mcp add --transport stdio ${envPre}${key} -- ${tail}` +
      win +
      docLine
    );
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
    const tail = [cmd, ...args].map(shellToken).join(" ");
    return `claude mcp add --transport stdio ${envPre}${key} -- ${tail}${docLine}`;
  }

  if (method.kind === "docker") {
    const tail = [
      "docker",
      "run",
      "--rm",
      "-i",
      method.image,
      ...(method.args ?? []),
    ]
      .map(shellToken)
      .join(" ");
    return `claude mcp add --transport stdio ${envPre}${key} -- ${tail}${docLine}`;
  }

  const tail = [method.command, ...method.args].map(shellToken).join(" ");
  return `claude mcp add --transport stdio ${envPre}${key} -- ${tail}${docLine}`;
}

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

/**
 * Single-server transport config for Cursor MCP install deeplinks (`name` query +
 * base64 `config`). Matches the object shape under `mcpServers.<name>` in
 * `mcp.json`. See https://cursor.com/docs/context/mcp/install-links
 */
export function getCursorInstallMcpConfigPayload(server: McpServer): {
  name: string;
  config: Record<string, unknown>;
} {
  const entries = buildMcpServerEntries(server);
  const name = safeKey(server.title);
  return { name, config: entries[name] as Record<string, unknown> };
}

/** MCP JSON with top-level `mcpServers` (Cursor, Windsurf, Claude Desktop, …). */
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
    case "vscode":
      return "VS Code";
    case "claude":
      return "Claude Desktop";
    case "claudeCode":
      return "Claude Code";
    case "windsurf":
      return "Windsurf";
    case "cli":
      return "Command line";
  }
}
