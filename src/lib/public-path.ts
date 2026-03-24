/**
 * Root-relative URL under Astro/Vite `base` (e.g. GitHub Pages project site).
 * Normalizes `import.meta.env.BASE_URL` to always end with `/`.
 */
export function publicUrl(path: string): string {
  let base = import.meta.env.BASE_URL;
  if (!base.endsWith("/")) base = `${base}/`;
  const normalized = path.replace(/^\/+/, "");
  if (!normalized) return base;
  return `${base}${normalized}`;
}
