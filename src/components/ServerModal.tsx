import { useEffect, useId, useRef } from "react";
import { FocusTrap } from "focus-trap-react";
import type { McpServer } from "@/lib/schema";
import { publicUrl } from "@/lib/public-path";
import { ServerDetailPanel } from "./ServerDetailPanel";

type Props = {
  server: McpServer;
  onClose: () => void;
  onStarsResolved?: (serverId: string, value: number | "missing") => void;
};

export function ServerModal({ server, onClose, onStarsResolved }: Props) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <FocusTrap
        focusTrapOptions={{
          initialFocus: () => closeRef.current ?? undefined,
          allowOutsideClick: true,
          fallbackFocus: () => closeRef.current ?? document.body,
        }}
      >
        <div className="relative flex max-h-[min(92vh,900px)] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-xl sm:rounded-2xl">
          <ServerDetailPanel
            variant="modal"
            server={server}
            titleId={titleId}
            onStarsResolved={onStarsResolved}
            headerActions={
              <>
                <a
                  href={publicUrl(`server/${server.slug}`)}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Full page
                </a>
                <button
                  ref={closeRef}
                  type="button"
                  className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  onClick={onClose}
                >
                  Close
                </button>
              </>
            }
          />
        </div>
      </FocusTrap>
    </div>
  );
}
