import { useId, useState, type ReactNode } from "react";
import type { McpServer } from "@/lib/schema";
import {
  configLabel,
  renderCliSnippet,
  renderGenericMcpJson,
  renderVsCodeConfig,
  type ConfigVariant,
} from "@/lib/install-renderers";

type Props = {
  server: McpServer;
};

const VARIANTS: ConfigVariant[] = [
  "cursor",
  "windsurf",
  "vscode",
  "claude",
  "qcli",
  "cli",
];

function PathCode({ children }: { children: string }) {
  return (
    <code className="break-all rounded bg-white/70 px-1 py-0.5 font-mono text-[11px] text-ink dark:bg-zinc-900/70 dark:text-zinc-100 sm:text-xs">
      {children}
    </code>
  );
}

function PathLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-1 flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

function ConfigPathHint({ variant }: { variant: ConfigVariant }) {
  if (variant === "cli") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
        role="region"
        aria-label="Command line install notes"
      >
        <p className="font-medium text-ink">Command line</p>
        <p className="mt-1 text-ink-muted">
          No MCP JSON file: use the snippet below in a terminal (for example to
          verify the package before adding it to an editor config).
        </p>
      </div>
    );
  }

  const mcpKeyNote = (
    <p className="mt-1 text-ink-muted">
      Merge into the existing file if needed. Top-level key:{" "}
      <PathCode>mcpServers</PathCode>.
    </p>
  );

  if (variant === "vscode") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
        role="region"
        aria-label="VS Code config paths"
      >
        <p className="font-medium text-ink">Where to put this</p>
        <p className="mt-1 text-ink-muted">
          Top-level key: <PathCode>servers</PathCode> (not{" "}
          <PathCode>mcpServers</PathCode>). Project scope only.
        </p>
        <div className="mt-2 space-y-1">
          <PathLine label="Linux / macOS">
            <PathCode>{"<project_folder>/.vscode/mcp.json"}</PathCode>
          </PathLine>
          <PathLine label="Windows">
            <PathCode>{"<project_folder>\\.vscode\\mcp.json"}</PathCode>
          </PathLine>
        </div>
      </div>
    );
  }

  if (variant === "cursor") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
        role="region"
        aria-label="Cursor config paths"
      >
        <p className="font-medium text-ink">Where to put this</p>
        {mcpKeyNote}
        <div className="mt-3 space-y-3">
          <div>
            <p className="font-medium text-ink">Global</p>
            <PathLine label="Linux / macOS">
              <PathCode>~/.cursor/mcp.json</PathCode>
            </PathLine>
            <PathLine label="Windows">
              <PathCode>%USERPROFILE%\.cursor\mcp.json</PathCode>
            </PathLine>
          </div>
          <div>
            <p className="font-medium text-ink">Project</p>
            <PathLine label="Linux / macOS">
              <PathCode>{"<project_folder>/.cursor/mcp.json"}</PathCode>
            </PathLine>
            <PathLine label="Windows">
              <PathCode>{"<project_folder>\\.cursor\\mcp.json"}</PathCode>
            </PathLine>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "windsurf") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
        role="region"
        aria-label="Windsurf config paths"
      >
        <p className="font-medium text-ink">Where to put this</p>
        {mcpKeyNote}
        <div className="mt-2 space-y-1">
          <p className="font-medium text-ink">Global</p>
          <PathLine label="Linux / macOS">
            <PathCode>~/.codeium/windsurf/mcp_config.json</PathCode>
          </PathLine>
          <PathLine label="Windows">
            <PathCode>%USERPROFILE%\.codeium\windsurf\mcp_config.json</PathCode>
          </PathLine>
        </div>
      </div>
    );
  }

  if (variant === "qcli") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
        role="region"
        aria-label="Amazon Q CLI config paths"
      >
        <p className="font-medium text-ink">Where to put this</p>
        {mcpKeyNote}
        <div className="mt-2 space-y-1">
          <p className="font-medium text-ink">Global</p>
          <PathLine label="Linux / macOS">
            <PathCode>~/.aws/amazonq/mcp.json</PathCode>
          </PathLine>
          <PathLine label="Windows">
            <PathCode>%USERPROFILE%\.aws\amazonq\mcp.json</PathCode>
          </PathLine>
        </div>
      </div>
    );
  }

  /* claude */
  return (
    <div
      className="rounded-lg border border-border bg-surface-muted/80 p-3 text-xs leading-relaxed text-ink"
      role="region"
      aria-label="Claude Desktop config paths"
    >
      <p className="font-medium text-ink">Where to put this</p>
      {mcpKeyNote}
      <div className="mt-2 space-y-1">
        <p className="font-medium text-ink">App config file</p>
        <PathLine label="macOS">
          <PathCode>
            ~/Library/Application Support/Claude/claude_desktop_config.json
          </PathCode>
        </PathLine>
        <PathLine label="Windows">
          <PathCode>%APPDATA%\Claude\claude_desktop_config.json</PathCode>
        </PathLine>
        <PathLine label="Linux">
          <PathCode>~/.config/Claude/claude_desktop_config.json</PathCode>
        </PathLine>
      </div>
    </div>
  );
}

export function InstallTabs({ server }: Props) {
  const panelId = useId();
  const [variant, setVariant] = useState<ConfigVariant>("cursor");
  const [copied, setCopied] = useState(false);

  const code = (() => {
    switch (variant) {
      case "vscode":
        return renderVsCodeConfig(server);
      case "cli":
        return renderCliSnippet(server);
      default:
        return renderGenericMcpJson(server);
    }
  })();

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-3">
      <div
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-muted p-1"
        role="tablist"
        aria-label="Configuration format"
      >
        {VARIANTS.map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            id={`${panelId}-tab-${v}`}
            aria-selected={variant === v}
            aria-controls={`${panelId}-panel`}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              variant === v
                ? "bg-white text-ink shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-ink-muted hover:text-ink"
            }`}
            onClick={() => setVariant(v)}
          >
            {configLabel(v)}
          </button>
        ))}
      </div>

      <div
        id={`${panelId}-panel`}
        role="tabpanel"
        aria-labelledby={`${panelId}-tab-${variant}`}
        className="space-y-2"
      >
        <ConfigPathHint variant={variant} />
        <div className="relative">
          <pre className="max-h-[min(50vh,420px)] overflow-auto rounded-lg border border-border bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-100 dark:bg-zinc-950">
            <code className="whitespace-pre-wrap break-words">{code}</code>
          </pre>
          <button
            type="button"
            onClick={() => void copy()}
            className="absolute right-2 top-2 rounded-md bg-zinc-800 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <p className="text-xs text-ink-muted">
        Replace placeholder values with secrets from your environment. Confirm
        the package name in the repository README; the catalog uses a best-guess{" "}
        <code className="rounded bg-surface-muted px-1">npx -y</code> target
        when registry metadata is not available.
      </p>
    </div>
  );
}
