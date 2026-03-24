import { useState } from "react";
import type { McpServer } from "@/lib/schema";
import {
  configLabel,
  renderClaudeDesktopConfig,
  renderCliSnippet,
  renderCursorConfig,
  renderGenericMcpJson,
  type ConfigVariant,
} from "@/lib/install-renderers";

type Props = {
  server: McpServer;
};

const VARIANTS: ConfigVariant[] = ["generic", "cursor", "claude", "cli"];

export function InstallTabs({ server }: Props) {
  const [variant, setVariant] = useState<ConfigVariant>("generic");
  const [copied, setCopied] = useState(false);

  const code = (() => {
    switch (variant) {
      case "generic":
        return renderGenericMcpJson(server);
      case "cursor":
        return renderCursorConfig(server);
      case "claude":
        return renderClaudeDesktopConfig(server);
      case "cli":
        return renderCliSnippet(server);
      default:
        return "";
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
            aria-selected={variant === v}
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
      <p className="text-xs text-ink-muted">
        Replace placeholder values with secrets from your environment. Confirm
        the package name in the repository README; the catalog uses a best-guess
        <code className="mx-1 rounded bg-surface-muted px-1">npx -y</code> target
        when registry metadata is not available.
      </p>
    </div>
  );
}
