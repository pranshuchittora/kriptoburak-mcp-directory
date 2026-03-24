import type { AstroIntegration } from "astro";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";

/**
 * Recursively finds all HTML and CSS files in a directory
 */
async function findFiles(
  dir: string,
  extensions: string[],
  fileList: string[] = []
): Promise<string[]> {
  const files = await readdir(dir, { withFileTypes: true });

  for (const file of files) {
    const filePath = join(dir, file.name);

    if (file.isDirectory()) {
      await findFiles(filePath, extensions, fileList);
    } else if (extensions.includes(extname(file.name))) {
      fileList.push(filePath);
    }
  }

  return fileList;
}

/**
 * Renames all data-astro-* attributes to generic data-s-* attributes
 * This preserves CSS scoping functionality while hiding the framework
 */
function rewriteAstroDataAttributes(markup: string): string {
  // Replace data-astro-cid-xxx with data-s-xxx (scoped styles)
  // Replace data-astro-transition-xxx with data-t-xxx (transitions)
  // Replace other data-astro-* with data-c-* (component)
  return markup
    .replace(/data-astro-cid-([a-z0-9-]+)/gi, "data-s-$1")
    .replace(/data-astro-transition-([a-z0-9-]+)/gi, "data-t-$1")
    .replace(/data-astro-([a-z0-9-]+)/gi, "data-c-$1");
}

/**
 * Astro integration to remove data-astro-* attributes from build output
 */
export function removeAstroAttributes(): AstroIntegration {
  return {
    name: "remove-astro-attributes",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        logger.info("Renaming data-astro-* attributes in HTML/CSS files...");

        // Convert URL to proper file path
        const distPath =
          dir.pathname.startsWith("/") && process.platform === "win32"
            ? dir.pathname.slice(1) // Remove leading slash on Windows
            : dir.pathname;

        // Find both HTML and CSS files
        const files = await findFiles(distPath, [".html", ".css"]);
        let processedCount = 0;

        for (const filePath of files) {
          const content = await readFile(filePath, "utf-8");
          const cleaned = rewriteAstroDataAttributes(content);

          if (content !== cleaned) {
            await writeFile(filePath, cleaned, "utf-8");
            processedCount++;
          }
        }

        logger.info(
          `Renamed data-astro-* attributes in ${processedCount} files (HTML + CSS)`
        );
      },
    },
  };
}

export default removeAstroAttributes;
