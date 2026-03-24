/**
 * Privacy-light analytics hook: forwards to dataLayer when present (e.g. GTM).
 * Does not capture secrets or pasted credentials.
 */
export function track(
  event: string,
  payload?: Record<string, string | number | boolean | undefined>
): void {
  if (typeof window === "undefined") return;
  const w = window as Window & {
    dataLayer?: unknown[];
  };
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push({ event, ...payload });
}
