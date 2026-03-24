import { useEffect, useMemo, useState } from "react";

type Size = "sm" | "md";

const frameClass: Record<Size, string> = {
  sm: "h-10 w-10 rounded-lg",
  md: "h-14 w-14 rounded-lg",
};

/** Stable pseudo-random pick for failed image loads (same server = same emoji). */
const FALLBACK_EMOJIS = [
  "🔧",
  "⚙️",
  "📦",
  "🧩",
  "🔌",
  "💡",
  "🛠️",
  "📡",
  "🗃️",
  "🖥️",
  "📋",
  "🔗",
  "✨",
  "🧠",
  "🌐",
  "📝",
  "🎯",
  "🚀",
] as const;

function emojiForStableKey(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (Math.imul(31, h) + key.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(h) % FALLBACK_EMOJIS.length;
  return FALLBACK_EMOJIS[idx];
}

type Props = {
  iconUrl?: string;
  /** Used for the no-URL initial (letter) fallback only */
  title: string;
  size: Size;
};

/**
 * Renders server icon when URL loads; on error (404, etc.) shows a bordered frame with a stable random emoji.
 */
export function ServerIconFrame({ iconUrl, title, size }: Props) {
  const [loadFailed, setLoadFailed] = useState(false);

  const failedEmoji = useMemo(
    () => emojiForStableKey(`${iconUrl ?? ""}|${title}`),
    [iconUrl, title]
  );

  useEffect(() => {
    setLoadFailed(false);
  }, [iconUrl]);

  if (!iconUrl || loadFailed) {
    if (!iconUrl) {
      return (
        <div
          className={`flex shrink-0 items-center justify-center border border-border bg-surface-muted font-bold text-ink-muted ${frameClass[size]} ${
            size === "sm" ? "text-sm" : "text-lg"
          }`}
          aria-hidden
        >
          {title.slice(0, 1).toUpperCase()}
        </div>
      );
    }
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-border bg-surface-muted leading-none ${frameClass[size]} ${
          size === "sm" ? "text-xl" : "text-2xl"
        }`}
        aria-hidden
      >
        {failedEmoji}
      </div>
    );
  }

  return (
    <img
      src={iconUrl}
      alt=""
      width={size === "sm" ? 40 : 56}
      height={size === "sm" ? 40 : 56}
      loading="lazy"
      decoding="async"
      className={`shrink-0 rounded-lg border border-border bg-white object-contain dark:bg-zinc-900 ${frameClass[size]}`}
      onError={() => setLoadFailed(true)}
    />
  );
}
